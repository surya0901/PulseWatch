import { Event, Kind, flagged } from "./domain";

/** Turns an event's numbers into sentences a person would say out loud. */

type Signal = {
  key: string;
  name: string;
  show: (v: number) => string;
  /** Written in pen next to the circle, so it has to be tiny. */
  note: (v: number) => string;
  said: (one: string, many: string, v: string, usual: string) => string;
};

const round = (v: number) =>
  Math.round(v).toLocaleString("en-US", { maximumFractionDigits: 0 });
const percent = (v: number) => `${Math.round(v * 100)}%`;

// The order matters: it is the order of the numbers in event.baseline, and
// the first one that is out of range is the one that gets written in pen.
export const SIGNALS: Signal[] = [
  {
    key: "activity_count",
    name: "In five minutes",
    show: round,
    note: (v) => `${round(v)} in 5 min`,
    said: (_, many, v, usual) =>
      `There were ${v} ${many} in five minutes. ${usual} is normally a lot.`,
  },
  {
    key: "failure_ratio",
    name: "Failed",
    show: percent,
    note: (v) => `${percent(v)} failed`,
    said: (_, many, v, usual) =>
      `${v} of ${many} failed. Normally it is under ${usual}.`,
  },
  {
    key: "latency_ms",
    name: "Time taken",
    show: (v) => `${round(v)} ms`,
    note: (v) => `${round(v)} ms`,
    said: (one, _, v, usual) =>
      `This ${one} took ${v}. Normally it is under ${usual}.`,
  },
  {
    key: "amount_units",
    name: "Amount",
    show: round,
    note: (v) => `${round(v)} units`,
    said: (one, _, v, usual) =>
      `This ${one} moved ${v} units. Normally it is under ${usual}.`,
  },
];

const WHAT: Record<Kind, [one: string, many: string]> = {
  login: ["sign in", "sign ins"],
  transaction: ["transfer", "transfers"],
  api: ["API request", "API requests"],
  system: ["system check", "system checks"],
};

const usual = (event: Event, i: number) => event.baseline.high[i];
const LOUDEST = ["amount_units", "latency_ms", "failure_ratio", "activity_count"];

/** Signals above the range that 99 in 100 normal events stay inside, most telling first. */
export function outOfRange(event: Event) {
  return SIGNALS.map((signal, i) => ({ signal, i }))
    .filter(({ signal, i }) => event.signals[signal.key] > usual(event, i))
    .sort(
      (a, b) => LOUDEST.indexOf(a.signal.key) - LOUDEST.indexOf(b.signal.key),
    );
}

export function penNote(event: Event) {
  const [worst] = outOfRange(event);
  return worst ? worst.signal.note(event.signals[worst.signal.key]) : "odd mix";
}

export function sentences(event: Event) {
  const out = outOfRange(event);
  const [one, many] = WHAT[event.type];
  if (!flagged(event)) return [`Nothing unusual about this ${one}.`];
  if (!out.length)
    return [
      `No single number is out of range for this ${one}. It is the combination that is rare.`,
    ];
  return out.map(({ signal, i }) =>
    signal.said(
      one,
      many,
      signal.show(event.signals[signal.key]),
      signal.show(usual(event, i)),
    ),
  );
}

/** What each signal was, and the range normal events stay in, for the small gauges. */
export const readings = (event: Event) =>
  SIGNALS.map((signal, i) => ({
    name: signal.name,
    value: event.signals[signal.key],
    text: signal.show(event.signals[signal.key]),
    low: event.baseline.low[i],
    high: event.baseline.high[i],
  })).filter((r) => r.high > 0);
