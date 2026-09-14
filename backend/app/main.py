import asyncio
import json
import logging
import os
from contextlib import asynccontextmanager, suppress

from fastapi import Depends, FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from redis.asyncio import Redis as AsyncRedis
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from .schemas import EventInput, ReviewInput
from .service import as_event, ingest, model_bundle, model_metadata, publish_pending
from .storage import EventRow, Outbox, get_session, session_factory

log = logging.getLogger("pulsewatch")
REDIS_URL = os.environ.get("REDIS_URL", "redis://redis:6379/0")
ORIGINS = os.environ.get(
    "ALLOWED_ORIGINS",
    "http://localhost:3001,http://127.0.0.1:3001,http://localhost:5174,http://127.0.0.1:5174",
).split(",")


async def publisher():
    redis = Redis.from_url(REDIS_URL, socket_timeout=3, socket_connect_timeout=3)
    try:
        while True:
            try:
                await asyncio.to_thread(publish_pending, session_factory(), redis)
            except Exception:
                log.warning("Notification delivery delayed; outbox retained for retry")
            await asyncio.sleep(0.5)
    finally:
        redis.close()


@asynccontextmanager
async def lifespan(app):
    model_bundle()
    task = asyncio.create_task(publisher())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task


app = FastAPI(
    title="PulseWatch local API",
    version="1.0.0",
    description="Simulated event monitoring for local development. Not a production security service.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def origin_guard(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method in ("POST", "PUT", "DELETE") and origin and origin not in ORIGINS:
        from fastapi.responses import JSONResponse

        return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
    return await call_next(request)


@app.get("/api/health")
def health(session=Depends(get_session)):
    try:
        session.execute(text("SELECT 1"))
        model_bundle()
        with Redis.from_url(REDIS_URL, socket_timeout=2, socket_connect_timeout=2) as redis:
            redis.ping()
    except Exception:
        raise HTTPException(503, "A local dependency is not ready")
    return {"status": "ready", "data_mode": "simulated"}


@app.get("/api/model")
def model():
    return model_metadata()


@app.get("/api/events")
def events(
    limit: int = Query(100, ge=1, le=500),
    kind: str | None = Query(None, pattern="^(login|transaction|api|system)$"),
    severity: str | None = Query(None, pattern="^(normal|medium|high)$"),
    session=Depends(get_session),
):
    query = select(EventRow)
    if kind:
        query = query.where(EventRow.type == kind)
    if severity:
        query = query.where(EventRow.severity == severity)
    return [
        as_event(row)
        for row in session.scalars(
            query.order_by(EventRow.timestamp.desc(), EventRow.id).limit(limit)
        ).all()
    ][::-1]


@app.get("/api/events/{event_id}")
def event_detail(event_id: str, session=Depends(get_session)):
    row = session.get(EventRow, event_id)
    if not row:
        raise HTTPException(404, "Event not found")
    return as_event(row)


@app.post("/api/events")
def create_event(event: EventInput, session=Depends(get_session)):
    try:
        result, created = ingest(session, event)
        session.commit()
    except (ValueError, IntegrityError):
        session.rollback()
        raise HTTPException(
            409,
            "Event ID already exists with conflicting data, or concurrent request; retry identical input",
        )
    return {"created": created, "event": result}


@app.put("/api/events/{event_id}/review")
def review(event_id: str, data: ReviewInput, session=Depends(get_session)):
    row = session.scalar(select(EventRow).where(EventRow.id == event_id).with_for_update())
    if not row:
        raise HTTPException(404, "Event not found")
    if row.severity == "normal":
        raise HTTPException(409, "Only flagged events can be reviewed")
    row.reviewed = data.reviewed
    result = as_event(row)
    session.add(Outbox(payload={"kind": "review", "event": result}))
    session.commit()
    return result


@app.websocket("/ws/events")
async def websocket_events(socket: WebSocket):
    if socket.headers.get("origin") not in ORIGINS:
        await socket.close(code=1008)
        return
    redis = AsyncRedis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=3)
    try:
        tail = await redis.xrevrange("pulsewatch:events", count=1)
        cursor = tail[0][0] if tail else "0-0"
        await socket.accept()
        while True:
            streams = await redis.xread({"pulsewatch:events": cursor}, count=100, block=1000)
            if not streams:
                await socket.send_json({"kind": "heartbeat"})
            for _, messages in streams:
                for message_id, fields in messages:
                    cursor = message_id
                    await socket.send_json(json.loads(fields["data"]))
    except (WebSocketDisconnect, RuntimeError):
        pass
    except Exception:
        with suppress(Exception):
            await socket.close(code=1011)
    finally:
        await redis.aclose()
