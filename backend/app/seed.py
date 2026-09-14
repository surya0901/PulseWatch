from .schemas import EventInput
from .service import ingest
from .storage import session_factory
from .synthetic import generate


def seed():
    with session_factory()() as session:
        for event in generate(60, 44, True):
            clean = {k: v for k, v in event.items() if k not in ("injected", "title")}
            ingest(session, EventInput.model_validate(clean))
        session.commit()
    print("60 simulated seed events ready; repeat initialization preserves reviews.")


if __name__ == "__main__":
    seed()
