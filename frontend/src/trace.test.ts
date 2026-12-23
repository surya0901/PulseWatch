import { expect, it } from "vitest";
import { Dataset, at, flagged } from "./domain";
import { SQUARE, heightOf, penLoop, tracePath, xOf } from "./trace";
import fixture from "../public/data/demo.json";
const { events, model } = fixture as unknown as Dataset;
const start = at(events[0]);

const heights = (d: string) =>
  new Map([...d.matchAll(/L(\d+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));

it("moves one large square per minute", () => {
  expect(xOf(start + 60000, start) - xOf(start, start)).toBe(SQUARE);
});

it("draws every beat as tall as its score", () => {
  const line = events.filter((e) => e.type === "system");
  const y = heights(tracePath(line, start, at(events[359]), 92));
  // Check beats that stand on their own, away from the tail of another one.
  const alone = line.filter((e) => line.every((o) => o === e || Math.abs(at(o) - at(e)) > 70000));
  expect(alone.length).toBeGreaterThan(5);
  for (const e of alone) expect(92 - y.get(xOf(at(e), start))!).toBeCloseTo(heightOf(e.score), -0.5);
});

it("makes every circled beat taller than the step that marks the limit", () => {
  for (const e of events) expect(heightOf(e.score) >= heightOf(model.threshold)).toBe(flagged(e));
});

it("draws the same loop for the same beat", () => {
  expect(penLoop(10, 10, 17, 40, 5)).toBe(penLoop(10, 10, 17, 40, 5));
  expect(penLoop(10, 10, 17, 40, 5)).not.toBe(penLoop(10, 10, 17, 40, 6));
});
