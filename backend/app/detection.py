"""Reproducible synthetic detector; score is unusualness, not threat probability."""

import numpy as np
from sklearn.ensemble import IsolationForest

FEATURES = ["activity_count", "failure_ratio", "latency_ms", "amount_units"]
LABELS = ["activity in five minutes", "failure ratio", "response latency", "synthetic amount"]
TYPES = ["login", "transaction", "api", "system"]


def vector(event):
    return [float(event["signals"][key]) for key in FEATURES] + [
        float(event["type"] == kind) for kind in TYPES
    ]


def train(events):
    x = np.array([vector(e) for e in events])
    model = IsolationForest(n_estimators=160, contamination="auto", random_state=41, n_jobs=1).fit(
        x
    )
    baselines = {}
    for kind in TYPES:
        rows = np.array([vector(e)[:4] for e in events if e["type"] == kind])
        baselines[kind] = {
            "low": np.quantile(rows, 0.01, axis=0).tolist(),
            "high": np.quantile(rows, 0.99, axis=0).tolist(),
        }
    return {"model": model, "baselines": baselines}


def calibrate(bundle, events):
    scores = -bundle["model"].score_samples([vector(e) for e in events])
    bundle["threshold"] = float(np.quantile(scores, 0.97))
    bundle["high_threshold"] = float(np.quantile(scores, 0.995))
    return bundle


def score_many(bundle, events):
    if not events:
        return []
    scores = -bundle["model"].score_samples([vector(e) for e in events])
    result = []
    for event, value in zip(events, scores, strict=True):
        severity = (
            "high"
            if value >= bundle["high_threshold"]
            else "medium"
            if value >= bundle["threshold"]
            else "normal"
        )
        baseline = bundle["baselines"][event["type"]]
        deviations = []
        for i, key in enumerate(FEATURES):
            actual, upper = event["signals"][key], baseline["high"][i]
            if actual > upper:
                text = f"{LABELS[i].capitalize()} is {actual:g}; the simulated baseline’s 99th percentile is {upper:.2f}."
                deviations.append((actual / max(upper, 0.01), text))
        reasons = [text for _, text in sorted(deviations, reverse=True)[:2]]
        if severity != "normal" and not reasons:
            reasons = [
                "This combination of signals is unusual relative to the simulated training examples, even though no single signal exceeds its baseline range."
            ]
        if severity == "normal":
            reasons = ["The combined signals fall below the configured review threshold."]
        result.append(
            {
                **event,
                "score": round(float(value), 6),
                "severity": severity,
                "reasons": reasons,
                "baseline": baseline,
                "reviewed": False,
                "model_version": "iforest-synthetic-v1",
            }
        )
    return result
