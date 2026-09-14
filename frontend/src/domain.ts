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
export const kindLabels: Record<Kind, string> = {
  login: "Login",
  transaction: "Transaction",
  api: "API",
  system: "System",
};
export const severityLabel = (s: Severity) =>
  s === "normal" ? "Within baseline" : s === "medium" ? "Medium" : "High";
export function filterEvents(
  events: Event[],
  kind: string,
  severity: string,
  minutes: number,
  alerts = false,
) {
  const latest = Math.max(...events.map((e) => Date.parse(e.timestamp)), 0);
  return events
    .filter(
      (e) =>
        (kind === "all" || e.type === kind) &&
        (severity === "all" || e.severity === severity) &&
        (!minutes || Date.parse(e.timestamp) >= latest - minutes * 60000) &&
        (!alerts || e.severity !== "normal"),
    )
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
}
export function metrics(events: Event[]) {
  return {
    observed: events.length,
    flagged: events.filter((e) => e.severity !== "normal").length,
    reviewed: events.filter((e) => e.severity !== "normal" && e.reviewed)
      .length,
    bins: Array.from(
      { length: 10 },
      (_, i) =>
        events.filter((e) => Math.min(9, Math.floor(e.score * 10)) === i)
          .length,
    ),
  };
}
export const time = (s: string) =>
  new Date(s).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
