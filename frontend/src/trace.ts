import { Event, at } from "./domain";

/**
 * The geometry of the strip. One large square is a minute across. An event is
 * one heartbeat, and the height of the beat is its score.
 */
export const SQUARE = 40;
export const LEAD_IN = 118;
const PER_MS = SQUARE / 60000;

export const xOf = (ms: number, start: number) =>
  LEAD_IN + Math.round((ms - start) * PER_MS);

/** Normal scores start around 0.41, so 0.4 is a beat of no height. */
export const heightOf = (score: number) => Math.max(3, (score - 0.4) * 262);

/** A heartbeat of height 1, centred on 0: a bump, a spike, a dip and a slower bump. */
function beat(dx: number) {
  const bump = (centre: number, width: number, height: number) =>
    height * Math.exp(-(((dx - centre) / width) ** 2));
  const line = (x0: number, y0: number, x1: number, y1: number) =>
    y0 + ((y1 - y0) * (dx - x0)) / (x1 - x0);
  let y = bump(-10, 2.4, 0.1) + bump(11, 3.6, 0.2);
  if (dx > -4 && dx <= -2) y += line(-4, 0, -2, -0.12);
  else if (dx > -2 && dx <= 0) y += line(-2, -0.12, 0, 1);
  else if (dx > 0 && dx <= 3) y += line(0, 1, 3, -0.3);
  else if (dx > 3 && dx <= 5) y += line(3, -0.3, 5, 0);
  return y;
}

/** One line of the strip as an SVG path, for events that all share that line. */
export function tracePath(
  events: Event[],
  start: number,
  end: number,
  baseline: number,
  seed = 1,
) {
  const width = xOf(end, start) + SQUARE;
  const y = new Float32Array(width + 1);
  // A pen on moving paper is never perfectly still.
  let shake = seed;
  let drift = 0;
  for (let x = 0; x <= width; x++) {
    shake = (shake * 48271) % 2147483647;
    drift = drift * 0.86 + (shake / 2147483647 - 0.5) * 0.42;
    y[x] = drift;
  }
  for (const event of events) {
    const centre = xOf(at(event), start);
    const height = heightOf(event.score);
    for (let dx = -18; dx <= 22; dx++)
      if (centre + dx >= 0 && centre + dx <= width) y[centre + dx] += beat(dx) * height;
  }
  let path = `M0 ${baseline}`;
  for (let x = 1; x <= width; x++) path += `L${x} ${(baseline - y[x]).toFixed(1)}`;
  return path;
}

/** A loop drawn round something by hand: not quite round, and it overshoots where it began. */
export function penLoop(x: number, y: number, rx: number, ry: number, seed: number) {
  let s = (seed * 7919 + 13) % 2147483647;
  const next = () => (s = (s * 48271) % 2147483647) / 2147483647 - 0.5;
  next();
  const begin = -2.1 + next() * 0.7;
  const lean = next() * 0.35;
  const points: [number, number][] = [];
  const steps = 11;
  for (let i = 0; i <= steps; i++) {
    const a = begin + (i / steps) * Math.PI * 2.16;
    const grow = 0.93 + (i / steps) * 0.13 + next() * 0.07;
    const px = Math.cos(a) * rx * grow;
    const py = Math.sin(a) * ry * grow;
    points.push([
      x + px * Math.cos(lean) - py * Math.sin(lean),
      y + px * Math.sin(lean) + py * Math.cos(lean),
    ]);
  }
  // Pass smoothly through every point (Catmull-Rom, written as cubic curves).
  let path = `M${points[0].map((v) => v.toFixed(1))}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const [p1, p2] = [points[i], points[i + 1]];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    path += `C${[...c1, ...c2, ...p2].map((v) => v.toFixed(1)).join(" ")}`;
  }
  return path;
}
