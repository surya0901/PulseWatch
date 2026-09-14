import json
import os
from functools import lru_cache
from pathlib import Path

import joblib
from sqlalchemy import select

from .detection import score_many
from .storage import EventRow, Outbox
from .synthetic import TITLES


@lru_cache
def model_bundle():
    # Only load a locally generated trusted artifact, never an uploaded pickle.
    return joblib.load(Path(os.environ.get("ARTIFACT_DIR", "/artifacts")) / "model.joblib")


@lru_cache
def model_metadata():
    return json.loads(
        (Path(os.environ.get("ARTIFACT_DIR", "/artifacts")) / "model.json").read_text()
    )


def as_event(row):
    return {**row.payload, "reviewed": row.reviewed}


def ingest(session, event, bundle=None):
    payload = event.model_dump(mode="json")
    existing = session.get(EventRow, event.id)
    if existing:
        # Retries must not silently overwrite a different observation.
        for key in ["actor", "type", "signals", "simulated"]:
            if existing.payload[key] != payload[key]:
                raise ValueError("Event ID already belongs to different data")
        from datetime import datetime

        if datetime.fromisoformat(existing.payload["timestamp"]) != event.timestamp:
            raise ValueError("Event ID already belongs to different data")
        return as_event(existing), False
    scored = score_many(bundle or model_bundle(), [{**payload, "title": TITLES[event.type]}])[0]
    row = EventRow(
        id=event.id,
        timestamp=event.timestamp,
        type=event.type,
        severity=scored["severity"],
        payload=scored,
        reviewed=False,
    )
    session.add(row)
    session.add(Outbox(payload={"kind": "event", "event": scored}))
    session.flush()
    return scored, True


def publish_pending(factory, redis):
    count = 0
    with factory() as session:
        # A single publisher is used by default; row locks support multiple processes.
        rows = session.scalars(
            select(Outbox)
            .where(Outbox.sent.is_(False))
            .order_by(Outbox.id)
            .limit(100)
            .with_for_update(skip_locked=True)
        ).all()
        for row in rows:
            redis.xadd(
                "pulsewatch:events",
                {"data": json.dumps(row.payload)},
                maxlen=10000,
                approximate=True,
            )
            row.sent = True
            count += 1
        session.commit()
    return count
