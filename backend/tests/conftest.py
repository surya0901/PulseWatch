import pytest
from app.detection import calibrate, train
from app.storage import Base
from app.synthetic import generate
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@pytest.fixture(scope="session")
def bundle():
    return calibrate(train(generate(800, 41)), generate(300, 42))


@pytest.fixture
def factory():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    yield sessionmaker(engine, expire_on_commit=False)
    engine.dispose()


@pytest.fixture
def event_input():
    from app.schemas import EventInput

    e = generate(6, 44, True)[-1]
    return EventInput.model_validate({k: v for k, v in e.items() if k not in ("injected", "title")})
