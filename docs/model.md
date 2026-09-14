# Model approach

PulseWatch uses scikit-learn Isolation Forest with 160 trees, `random_state=41`, and
`contamination=auto`. The displayed score is **negative `score_samples`**: a larger number
is more unusual. It is not calibrated as a probability of harm.

## Features

The ordered numeric inputs are five-minute activity count, failure ratio, latency in milliseconds,
and synthetic amount units, followed by four one-hot event-type indicators. No actor ID,
timestamp, injected-case label, event ID, free text, or review status enters the model.
Transaction amount is zero for the other event types. The simulated producer supplies summary
signals; this project does not compute a rolling window from raw external logs.

## Generation and splits

`app.synthetic` generates data from seeded distributions. Seed 41 generates 3,000 normal
training examples; seed 42 generates 1,000 normal calibration examples; seed 43 generates
900 holdout examples, with every ninth example at a fixed offset deliberately perturbed.
Seed 44 creates the 360-event browser fixture and first 60 local seed records. The optional
local stream uses seed 45 with new synthetic IDs and current timestamps.

Calibration uses the 97th percentile of normal calibration scores for medium review priority
and the 99.5th percentile for high. No holdout labels select or optimize these thresholds.
Lower thresholds increase review volume and usually false positives. Higher thresholds may
miss subtler unusual cases. Severity is a prioritization heuristic, not incident confidence.

## Evaluation

The measured confusion matrix, denominators, versions, and seeds are in `model-report.json`.
Its injected cases are exaggerated and follow the same handcrafted generator family as the
training data. A high recall on this exercise says little about generalization. Normal-generated
events that are flagged count as false positives under this synthetic labeling scheme.
No real personal or security dataset is used. No deployment, live-user, latency, or real-world
accuracy result is inferred from these numbers.

## Explanations

For context, compare each signal with its event type's training 99th percentile. Surface up to
two above-range signals, ordered by their ratio to that baseline. When no single signal is
above-range, explain that the combination is unusual. These comparisons are **not** tree
attributions or proof of causality. Low values may also affect model scores even though the
current explanation helper only lists high-side deviations. The event details show all inputs.

## Lifecycle

The model is regenerated during local initialization from deterministic data with locked
scikit-learn dependencies. Existing event scores retain their stored version and are not silently
rescored. The browser fixture is regenerated explicitly through the documented command.
The training dataset fingerprint aids reproduction; it is not a security attestation.

There is no drift adaptation, retraining from reviews, attack taxonomy, or audited detection
policy. Before a real use case, define acceptable false-positive costs, representative evaluation
data, access controls, retention, human escalation, and a model version rollout process.
