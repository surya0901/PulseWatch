import os
from functools import lru_cache
from pathlib import Path

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


def database_url():
    explicit = os.environ.get("DATABASE_URL")
    if explicit:
        return explicit
    from urllib.parse import quote

    password = (
        Path(os.environ.get("DB_PASSWORD_FILE", "/run/credentials/db_password")).read_text().strip()
    )
    return f"postgresql+psycopg://pulsewatch:{quote(password, safe='')}@db:5432/pulsewatch"


class Base(DeclarativeBase):
    pass


class EventRow(Base):
    __tablename__ = "events"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    timestamp: Mapped[object] = mapped_column(DateTime(timezone=True), index=True)
    type: Mapped[str] = mapped_column(String(20), index=True)
    severity: Mapped[str] = mapped_column(String(10), index=True)
    reviewed: Mapped[bool] = mapped_column(Boolean, default=False)
    payload: Mapped[dict] = mapped_column(JSON)


class Outbox(Base):
    __tablename__ = "outbox"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    payload: Mapped[dict] = mapped_column(JSON)
    sent: Mapped[bool] = mapped_column(Boolean, default=False, index=True)


@lru_cache
def session_factory():
    return sessionmaker(create_engine(database_url(), pool_pre_ping=True), expire_on_commit=False)


def get_session():
    with session_factory()() as session:
        yield session
