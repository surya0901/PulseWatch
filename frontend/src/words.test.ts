import { expect, it } from "vitest";
import { Dataset, flagged } from "./domain";
import { outOfRange, penNote, readings, sentences } from "./words";
import fixture from "../public/data/demo.json";
const { events } = fixture as unknown as Dataset;

it("says what was odd and what is normal", () => {
  const slow = events.find((e) => e.type === "api" && e.signals.latency_ms === 2800)!;
  expect(sentences(slow)).toEqual([
    "This API request took 2,800 ms. Normally it is under 266 ms.",
    "There were 130 API requests in five minutes. 22 is normally a lot.",
  ]);
  expect(penNote(slow)).toBe("2,800 ms");
});

it("agrees with the reasons the backend recorded", () => {
  // The backend names a signal in `reasons` when it passes the 99th percentile. Same test, two languages.
  for (const e of events.filter(flagged)) {
    const named = e.reasons.filter((r) => r.includes("99th percentile")).length;
    expect(outOfRange(e).length).toBe(named);
  }
});

it("admits it when no single number is out of range", () => {
  const mix = events.find((e) => flagged(e) && !outOfRange(e).length)!;
  expect(sentences(mix)[0]).toMatch(/combination/);
  expect(penNote(mix)).toBe("odd mix");
});

it("leaves out signals that do not apply to an event", () => {
  const login = events.find((e) => e.type === "login")!;
  expect(readings(login).map((r) => r.name)).not.toContain("Amount");
});
