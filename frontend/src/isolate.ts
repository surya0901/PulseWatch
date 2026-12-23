/**
 * The idea behind an isolation forest, on two signals so it can be drawn.
 *
 * Pick a signal at random, cut it at a random value, keep the side with the
 * point you care about, and repeat until that point is alone. Strange points
 * are alone quickly. The real model does this with 160 trees and every signal.
 */
export type Point = [number, number];
export type Cut = { axis: 0 | 1; value: number; box: Box };
/** Smallest and largest value still in play, for each signal. */
export type Box = [[number, number], [number, number]];

const extent = (points: Point[], axis: 0 | 1): [number, number] => {
  let low = Infinity;
  let high = -Infinity;
  for (const p of points) {
    if (p[axis] < low) low = p[axis];
    if (p[axis] > high) high = p[axis];
  }
  return [low, high];
};

export function isolate(
  points: Point[],
  target: Point,
  random: () => number,
  limit = 24,
): Cut[] {
  let left = points.includes(target) ? points : [...points, target];
  let box: Box = [extent(left, 0), extent(left, 1)];
  const cuts: Cut[] = [];
  while (left.length > 1 && cuts.length < limit) {
    let axis: 0 | 1 = random() < 0.5 ? 0 : 1;
    let [low, high] = extent(left, axis);
    if (low === high) {
      axis = axis ? 0 : 1;
      [low, high] = extent(left, axis);
      if (low === high) break;
    }
    const value = low + (high - low) * random();
    const above = target[axis] > value;
    left = left.filter((p) => p[axis] > value === above);
    box = box.map((range, i) =>
      i !== axis ? range : above ? [value, range[1]] : [range[0], value],
    ) as Box;
    cuts.push({ axis, value, box });
  }
  return cuts;
}

export function averageCuts(
  points: Point[],
  target: Point,
  random: () => number,
  runs = 300,
) {
  let total = 0;
  for (let i = 0; i < runs; i++) total += isolate(points, target, random).length;
  return total / runs;
}

/** Small seeded random source, so a drawing can be repeated. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
