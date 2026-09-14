from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Signals(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    activity_count: int = Field(ge=0, le=100000)
    failure_ratio: float = Field(ge=0, le=1)
    latency_ms: float = Field(ge=0, le=3600000)
    amount_units: float = Field(ge=0, le=100000000)


class EventInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(pattern=r"^sim-[a-zA-Z0-9-]{1,70}$")
    timestamp: datetime
    type: Literal["login", "transaction", "api", "system"]
    actor: str = Field(pattern=r"^sim-actor-[0-9]{2}$")
    signals: Signals
    simulated: Literal[True]

    @field_validator("timestamp")
    @classmethod
    def aware(cls, value):
        if value.tzinfo is None:
            raise ValueError("Timestamp must include a timezone")
        return value.astimezone(timezone.utc)


class ReviewInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reviewed: bool
