import { useEffect, useMemo, useRef, useState } from "react";
import { Event, Kind, flagged } from "./domain";
import { averageCuts, isolate, Point, seeded } from "./isolate";

const AXES: Record<Kind, [string, string, string, string]> = {
  login: ["activity_count", "failure_ratio", "tries in five minutes", "share that failed"],
  transaction: ["activity_count", "amount_units", "payments in five minutes", "amount"],
  api: ["activity_count", "latency_ms", "calls in five minutes", "time taken"],
  system: ["failure_ratio", "latency_ms", "share that failed", "time taken"],
};
const SIZE = 340;
const PAD = 20;
const MOST = 16;

function Panel({ pool, target, seed, go, across, up, title }: { pool: Point[]; target: Point; seed: number; go: boolean; across: string; up: string; title: string }) {
  const points = useMemo(() => (pool.includes(target) ? pool : [...pool, target]), [pool, target]);
  const cuts = useMemo(() => isolate(points, target, seeded(seed), 40), [points, target, seed]);
  // Square roots spread the crowded corner out. Straight cuts stay straight, so nothing about them changes.
  const scale = useMemo(() => {
    const top = [0, 1].map((a) => Math.sqrt(Math.max(...points.map((p) => p[a]))) || 1);
    return (v: number, axis: number) => {
      const t = Math.sqrt(Math.max(0, v)) / top[axis];
      return axis ? SIZE - PAD - t * (SIZE - 2 * PAD) : PAD + t * (SIZE - 2 * PAD);
    };
  }, [points]);
  const shown = cuts.slice(0, MOST);
  const pace = Math.min(0.5, 3 / shown.length);
  const boxes = shown.map((cut) => {
    const { box } = cut;
    return { x0: scale(box[0][0], 0), x1: scale(box[0][1], 0), y0: scale(box[1][1], 1), y1: scale(box[1][0], 1) };
  });
  const whole = { x0: 0, x1: SIZE, y0: 0, y1: SIZE };
  const [tx, ty] = [scale(target[0], 0), scale(target[1], 1)];
  return (
    <figure>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} key={`${seed}${go}`} data-go={go ? "" : undefined} role="img" aria-label={`${title}: alone after ${cuts.length} cuts`}>
        {points.map((p, i) => p !== target && <circle key={i} className="dot" cx={scale(p[0], 0)} cy={scale(p[1], 1)} r="3" />)}
        {shown.map((cut, i) => {
          const before = i ? boxes[i - 1] : whole;
          const line = scale(cut.value, cut.axis);
          const kept = boxes[i];
          const delay = { animationDelay: `${0.3 + i * pace}s` };
          // The side that was thrown away.
          const gone = cut.axis
            ? kept.y0 < line - 0.01
              ? [before.x0, line, before.x1 - before.x0, before.y1 - line]
              : [before.x0, before.y0, before.x1 - before.x0, line - before.y0]
            : kept.x1 > line + 0.01
              ? [before.x0, before.y0, line - before.x0, before.y1 - before.y0]
              : [line, before.y0, before.x1 - line, before.y1 - before.y0];
          return (
            <g key={i}>
              <rect className="gone" style={delay} x={gone[0]} y={gone[1]} width={Math.max(0, gone[2])} height={Math.max(0, gone[3])} />
              <path className="cut" style={delay} pathLength={1} d={cut.axis ? `M${before.x0} ${line}H${before.x1}` : `M${line} ${before.y0}V${before.y1}`} />
            </g>
          );
        })}
        <circle className="target" cx={tx} cy={ty} r="4.5" />
        <circle className="target-ring" cx={tx} cy={ty} r="11" />
      </svg>
      <span className="across">{across}</span>
      <span className="up">{up}</span>
      <figcaption>
        {title}
        <b className="pen">
          {cuts.length === 1 ? "one cut and it is alone" : `alone after ${cuts.length} cuts`}
        </b>
      </figcaption>
    </figure>
  );
}

/** Shows why a strange event is easy to pick out, using this recording's own events. */
export function Cuts({ all, subject }: { all: Event[]; subject: Event }) {
  const [seed, setSeed] = useState(4);
  const [go, setGo] = useState(false);
  const box = useRef<HTMLElement>(null);
  const [a, b, across, up] = AXES[subject.type];

  const { pool, strange, plain } = useMemo(() => {
    const normal = all.filter((e) => e.type === subject.type && !flagged(e));
    const pool = normal.map((e): Point => [e.signals[a], e.signals[b]]);
    // A thoroughly ordinary event: nine in ten score higher.
    const dull = [...normal].sort((x, y) => x.score - y.score)[Math.floor(normal.length * 0.1)];
    return { pool, strange: [subject.signals[a], subject.signals[b]] as Point, plain: pool[normal.indexOf(dull)] };
  }, [all, subject.id, a, b]);

  const [few, many] = useMemo(
    () => [averageCuts(pool, strange, seeded(1)), averageCuts(pool, plain, seeded(2))],
    [pool, strange, plain],
  );

  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return setGo(true);
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && setGo(true), { threshold: 0.45 });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);

  if (!plain) return null;
  return (
    <section className="how" ref={box}>
      <div className="how-words">
        <h2>How it picks them</h2>
        <p>
          It cuts the events apart at random, over and over, and counts how long each one takes to end up alone. An odd
          one is alone almost at once. An ordinary one is hidden in the crowd.
        </p>
        <p>
          Cut these {pool.length + 1} events 300 times and the circled one takes {few.toFixed(1)} on average. The ordinary
          one takes {many.toFixed(1)}. That is an isolation forest. The real one grows 160 trees on every signal at once.
        </p>
        <button onClick={() => { setGo(true); setSeed((s) => s + 1); }}>Cut again</button>
      </div>
      <div className="figures">
        <Panel pool={pool} target={strange} seed={seed} go={go} across={across} up={up} title="The circled one" />
        <Panel pool={pool} target={plain} seed={seed + 500} go={go} across={across} up={up} title="An ordinary one" />
      </div>
    </section>
  );
}
