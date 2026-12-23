export type Kind = "login" | "transaction" | "api" | "system";
export type Severity = "normal" | "medium" | "high";
export type Event = {
  id: string;
  timestamp: string;
  type: Kind;
  actor: string;
  title: string;
  simulated: true;
  signals: Record<string, number>;
  score: number;
  severity: Severity;
  reasons: string[];
  reviewed: boolean;
  model_version: string;
  baseline: { low: number[]; high: number[] };
};
export type Model = {
  version: string;
  threshold: number;
  high_threshold: number;
  training_sha256: string;
  features: string[];
  evaluation: {
    label: string;
    training_events: number;
    calibration_events: number;
    evaluation_events: number;
    true_positives: number;
    false_positives: number;
    false_negatives: number;
    true_negatives: number;
    precision: number;
    recall: number;
    false_positive_rate: number;
    sklearn_version: string;
  };
};
export type Dataset = { events: Event[]; model: Model };

/** The four lines on the strip, top to bottom. */
export const LINES: { kind: Kind; name: string }[] = [
  { kind: "login", name: "Logins" },
  { kind: "transaction", name: "Payments" },
  { kind: "api", name: "API" },
  { kind: "system", name: "System" },
];

export const flagged = (e: Event) => e.severity !== "normal";

export const at = (e: Event) => Date.parse(e.timestamp);

export const clock = (ms: number, seconds = false) =>
  new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
    hour12: false,
  });
