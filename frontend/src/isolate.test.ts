import { expect, it } from "vitest";
import { averageCuts, isolate, Point, seeded } from "./isolate";

const next = seeded(9);
const crowd: Point[] = Array.from({ length: 80 }, () => [next() * 10, next() * 10]);
const stranger: Point = [130, 2800];

it("stops when the point is the only one left", () => {
  const cuts = isolate(crowd, crowd[3], seeded(1), 200);
  const { box } = cuts[cuts.length - 1];
  const left = crowd.filter((p) => p.every((v, i) => v >= box[i][0] && v <= box[i][1]));
  expect(left).toEqual([crowd[3]]);
});

it("never cuts away the point it is looking for", () => {
  for (const { box } of isolate(crowd, stranger, seeded(2)))
    stranger.forEach((v, i) => {
      expect(v).toBeGreaterThanOrEqual(box[i][0]);
      expect(v).toBeLessThanOrEqual(box[i][1]);
    });
});

it("finds a stranger in far fewer cuts than a face in the crowd", () => {
  const few = averageCuts(crowd, stranger, seeded(3));
  const many = averageCuts(crowd, crowd[3], seeded(3));
  expect(few).toBeLessThan(2);
  expect(many).toBeGreaterThan(few * 3);
});

it("gives up instead of looping when two points are identical", () => {
  expect(isolate([[1, 1], [1, 1]], [1, 1], seeded(4)).length).toBe(0);
});
