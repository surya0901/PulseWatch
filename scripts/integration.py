"""Run against the Compose stack. Creates only marked synthetic test events."""

import asyncio
import json
import uuid
from datetime import datetime, timezone
from urllib.request import Request, urlopen

import websockets

BASE = "http://127.0.0.1:3001"


def request(path, payload=None, method=None):
    req = Request(
        BASE + path,
        data=json.dumps(payload).encode() if payload else None,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    with urlopen(req, timeout=10) as r:
        return json.load(r)


async def main():
    assert request("/api/health")["status"] == "ready"
    model = request("/api/model")
    assert model["threshold"] > 0
    event = {
        "id": "sim-integration-" + uuid.uuid4().hex,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "type": "api",
        "actor": "sim-actor-99",
        "simulated": True,
        "signals": {
            "activity_count": 130,
            "failure_ratio": 0.9,
            "latency_ms": 3000,
            "amount_units": 0,
        },
    }
    async with websockets.connect(
        "ws://127.0.0.1:3001/ws/events", origin=BASE, open_timeout=10
    ) as ws:
        response = await asyncio.to_thread(request, "/api/events", event)
        assert response["created"] and response["event"]["severity"] != "normal"

        async def matching(reviewed=None):
            while True:
                data = json.loads(await ws.recv())
                if data.get("event", {}).get("id") == event["id"] and (
                    reviewed is None or data["event"]["reviewed"] == reviewed
                ):
                    return data

        msg = await asyncio.wait_for(matching(), 10)
        assert msg["event"]["score"] == response["event"]["score"]
        assert not (await asyncio.to_thread(request, "/api/events", event))["created"]
        review = await asyncio.to_thread(
            request, "/api/events/" + event["id"] + "/review", {"reviewed": True}, "PUT"
        )
        assert review["reviewed"]
        await asyncio.wait_for(matching(True), 10)
    assert request("/api/events/" + event["id"])["reviewed"]
    # A fresh WebSocket plus REST snapshot recovers missed history.
    async with websockets.connect("ws://127.0.0.1:3001/ws/events", origin=BASE) as ws:
        assert any(
            e["id"] == event["id"] and e["reviewed"] for e in request("/api/events?limit=500")
        )
        heartbeat = json.loads(await asyncio.wait_for(ws.recv(), 5))
        assert heartbeat["kind"] == "heartbeat"
    schema = request("/openapi.json")
    assert "/api/events" in schema["paths"]
    print(
        "PASS: PostgreSQL ingestion, scoring, Redis/WebSocket event delivery, idempotent retry, review persistence, review notification, reconnect snapshot, heartbeat, OpenAPI."
    )


if __name__ == "__main__":
    asyncio.run(main())
