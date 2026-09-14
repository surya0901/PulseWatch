import pytest
from app import service
from app.main import app
from app.storage import get_session
from fastapi.testclient import TestClient


@pytest.fixture
def client(factory, bundle, monkeypatch):
    monkeypatch.setattr(service, "model_bundle", lambda: bundle)

    def sessions():
        with factory() as s:
            yield s

    app.dependency_overrides[get_session] = sessions
    # No context manager: unit tests deliberately omit network-backed lifespan.
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_create_read_filter_review(client, event_input):
    r = client.post("/api/events", json=event_input.model_dump(mode="json"))
    assert r.status_code == 200
    assert r.json()["event"]["severity"] != "normal"
    assert len(client.get("/api/events", params={"kind": event_input.type}).json()) == 1
    assert client.put(f"/api/events/{event_input.id}/review", json={"reviewed": True}).json()[
        "reviewed"
    ]
    assert client.get(f"/api/events/{event_input.id}").json()["reviewed"]
    assert not client.post("/api/events", json=event_input.model_dump(mode="json")).json()[
        "created"
    ]


def test_missing(client):
    assert client.get("/api/events/sim-missing").status_code == 404


def test_reject_wrong_origin(client, event_input):
    assert (
        client.post(
            "/api/events",
            json=event_input.model_dump(mode="json"),
            headers={"Origin": "https://unrelated.example"},
        ).status_code
        == 403
    )


@pytest.mark.parametrize(
    "patch",
    [
        {"simulated": False},
        {"actor": "person@example.com"},
        {"timestamp": "2026-01-01T00:00:00"},
        {"email": "private@example.com"},
        {"signals": {"activity_count": -1, "failure_ratio": 2, "latency_ms": 1, "amount_units": 0}},
    ],
)
def test_reject_invalid_or_unexpected_fields(client, event_input, patch):
    payload = event_input.model_dump(mode="json")
    payload.update(patch)
    assert client.post("/api/events", json=payload).status_code == 422


def test_bounds(client):
    assert client.get("/api/events?limit=100000").status_code == 422
    assert client.get("/api/events?severity=critical").status_code == 422
