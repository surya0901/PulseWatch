"""Optional simulated producer. Never uses external user or financial data."""

import argparse
import json
import time
import uuid
from datetime import datetime, timezone
from urllib.request import Request, urlopen

from .synthetic import generate


def run(api, count, interval):
    run_id = uuid.uuid4().hex[:12]
    for i, event in enumerate(generate(count, 45, True)):
        clean = {k: v for k, v in event.items() if k not in ("title", "injected")}
        clean["id"] = f"sim-{run_id}-{i}"
        clean["timestamp"] = datetime.now(timezone.utc).isoformat()
        req = Request(
            api + "/api/events",
            data=json.dumps(clean).encode(),
            headers={"Content-Type": "application/json"},
        )
        # Same event ID on retries makes ingestion idempotent.
        for attempt in range(3):
            try:
                with urlopen(req, timeout=10) as response:
                    response.read()
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(1)
        time.sleep(interval)
    print(f"Produced {count} simulated events.")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--api", default="http://api:8000")
    p.add_argument("--count", type=int, default=360)
    p.add_argument("--interval", type=float, default=1.5)
    a = p.parse_args()
    run(a.api, a.count, a.interval)
