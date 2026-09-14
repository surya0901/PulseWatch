import { expect, it } from "vitest";
import { filterEvents, metrics, Dataset } from "./domain";
import fixture from "../public/data/demo.json";
const events = (fixture as Dataset).events;
it("combines type, severity and time filters relative to latest event", () => {
  const target = [...events].reverse().find((e) => e.severity === "high")!;
  const window = events.filter(
    (e) => Date.parse(e.timestamp) <= Date.parse(target.timestamp),
  );
  const out = filterEvents(window, target.type, "high", 15);
  expect(out.length).toBeGreaterThan(0);
  out.forEach((e) => {
    expect(e.type).toBe(target.type);
    expect(e.severity).toBe("high");
    expect(
      Date.parse(target.timestamp) - Date.parse(e.timestamp),
    ).toBeLessThanOrEqual(900000);
  });
});
it("bins cover every observed event and reviewed counts exclude normal events", () => {
  const m = metrics(events);
  expect(m.bins.reduce((a, b) => a + b, 0)).toBe(events.length);
  expect(m.reviewed).toBe(0);
  expect(m.flagged).toBe(events.filter((e) => e.severity !== "normal").length);
});
