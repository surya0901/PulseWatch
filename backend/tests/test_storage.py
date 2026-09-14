import pytest
from app.service import ingest, publish_pending
from app.storage import EventRow, Outbox
from sqlalchemy import func, select


def test_ingestion_atomic_and_idempotent(factory, event_input, bundle):
    with factory() as s:
        event, created = ingest(s, event_input, bundle)
        assert created
        s.commit()
        again, created = ingest(s, event_input, bundle)
        assert not created
        assert again["score"] == event["score"]
        assert s.scalar(select(func.count()).select_from(EventRow)) == 1
        assert s.scalar(select(func.count()).select_from(Outbox)) == 1


def test_rollback_removes_event_and_notification(factory, event_input, bundle):
    with factory() as s:
        ingest(s, event_input, bundle)
        s.rollback()
    with factory() as s:
        assert s.scalar(select(func.count()).select_from(EventRow)) == 0
        assert s.scalar(select(func.count()).select_from(Outbox)) == 0


def test_conflicting_retry_rejected(factory, event_input, bundle):
    with factory() as s:
        ingest(s, event_input, bundle)
        s.commit()
        event_input.actor = "sim-actor-99"
        with pytest.raises(ValueError):
            ingest(s, event_input, bundle)


def test_redis_failure_preserves_pending_outbox(factory, event_input, bundle):
    with factory() as s:
        ingest(s, event_input, bundle)
        s.commit()

    class Failing:
        def xadd(self, *args, **kwargs):
            raise ConnectionError("redis unavailable")

    with pytest.raises(ConnectionError):
        publish_pending(factory, Failing())
    with factory() as s:
        assert not s.scalar(select(Outbox)).sent

    class Working:
        def __init__(self):
            self.messages = []

        def xadd(self, *args, **kwargs):
            self.messages.append(args)
            return "1-0"

    redis = Working()
    assert publish_pending(factory, redis) == 1
    assert publish_pending(factory, redis) == 0
    assert len(redis.messages) == 1
