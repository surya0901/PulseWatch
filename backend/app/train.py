import argparse
import hashlib
import json
from pathlib import Path

import joblib
import sklearn

from .detection import FEATURES, calibrate, score_many, train
from .synthetic import generate


def build(output, frontend=None):
    training, calibration, evaluation = (
        generate(3000, 41),
        generate(1000, 42),
        generate(900, 43, True),
    )
    bundle = calibrate(train(training), calibration)
    scored = score_many(bundle, evaluation)
    tp = sum(e["injected"] and e["severity"] != "normal" for e in scored)
    fp = sum(not e["injected"] and e["severity"] != "normal" for e in scored)
    fn = sum(e["injected"] and e["severity"] == "normal" for e in scored)
    tn = len(scored) - tp - fp - fn
    report = {
        "label": "Synthetic holdout evaluation — not real-world detection performance",
        "training_events": len(training),
        "calibration_events": len(calibration),
        "evaluation_events": len(evaluation),
        "seeds": [41, 42, 43],
        "true_positives": tp,
        "false_positives": fp,
        "false_negatives": fn,
        "true_negatives": tn,
        "precision": tp / (tp + fp) if tp + fp else None,
        "recall": tp / (tp + fn) if tp + fn else None,
        "false_positive_rate": fp / (fp + tn),
        "sklearn_version": sklearn.__version__,
    }
    model_info = {
        "version": "iforest-synthetic-v1",
        "threshold": bundle["threshold"],
        "high_threshold": bundle["high_threshold"],
        "features": FEATURES,
        "evaluation": report,
        "training_sha256": hashlib.sha256(
            json.dumps(training, sort_keys=True).encode()
        ).hexdigest(),
    }
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, output / "model.joblib")
    (output / "model.json").write_text(json.dumps(model_info, indent=2))
    sample = score_many(bundle, generate(360, 44, True))
    if frontend:
        dest = Path(frontend)
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "demo.json").write_text(
            json.dumps({"model": model_info, "events": sample}, separators=(",", ":"))
        )
    print(json.dumps(report, indent=2))
    return model_info


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--output", default="artifacts")
    p.add_argument("--frontend")
    args = p.parse_args()
    build(args.output, args.frontend)
