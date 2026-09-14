import math

from app.detection import score_many, vector
from app.synthetic import generate


def test_reproducible_simulation():
    assert generate(20, 41) == generate(20, 41)
    assert generate(20, 41) != generate(20, 42)


def test_separate_calibration_thresholds(bundle):
    assert 0 < bundle["threshold"] <= bundle["high_threshold"] < 1


def test_injected_patterns_and_finite_scores(bundle):
    result = score_many(bundle, generate(90, 50, True))
    assert all(math.isfinite(e["score"]) and 0 <= e["score"] <= 1 for e in result)
    assert sum(e["severity"] != "normal" for e in result if e["injected"]) >= 8
    assert all(e["reasons"] for e in result)


def test_no_label_leakage():
    e = generate(1, 1)[0]
    v = vector(e)
    e["injected"] = True
    e["actor"] = "sim-actor-99"
    e["id"] = "sim-other"
    assert vector(e) == v


def test_empty_batch(bundle):
    assert score_many(bundle, []) == []
