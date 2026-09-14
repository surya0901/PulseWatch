"""Only artificial events. No real accounts, money, IP addresses, or records."""

from datetime import datetime, timedelta, timezone

import numpy as np

from .detection import TYPES

TITLES = {
    "login": "Account sign-in",
    "transaction": "Sample transfer",
    "api": "API request",
    "system": "Service check",
}


def generate(count, seed, injected=False):
    rng = np.random.default_rng(seed)
    start = datetime(2026, 1, 15, 9, 0, tzinfo=timezone.utc)
    events = []
    for i in range(count):
        kind = TYPES[int(rng.integers(4))]
        signals = {
            "activity_count": int(rng.poisson(12 if kind == "api" else 4) + 1),
            "failure_ratio": round(float(rng.beta(1, 28)), 3),
            "latency_ms": round(float(rng.lognormal(4.7 if kind == "api" else 4, 0.35)), 1),
            "amount_units": round(float(rng.lognormal(3.8, 0.45)), 2)
            if kind == "transaction"
            else 0.0,
        }
        unusual = injected and i % 9 == 5
        if unusual:
            if kind == "login":
                signals.update(activity_count=64, failure_ratio=0.85)
            elif kind == "api":
                signals.update(activity_count=130, latency_ms=2800)
            elif kind == "transaction":
                signals.update(activity_count=35, amount_units=1800)
            else:
                signals.update(failure_ratio=0.92, latency_ms=4200)
        events.append(
            {
                "id": f"sim-{seed}-{i:05}",
                "timestamp": (start + timedelta(seconds=i * 25)).isoformat(),
                "type": kind,
                "actor": f"sim-actor-{int(rng.integers(1, 13)):02}",
                "title": TITLES[kind],
                "signals": signals,
                "simulated": True,
                "injected": unusual,
            }
        )
    return events
