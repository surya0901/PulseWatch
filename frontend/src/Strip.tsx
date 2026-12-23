import { memo, MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Event, Kind, LINES, at, clock, flagged } from "./domain";
import { LEAD_IN, SQUARE, heightOf, penLoop, tracePath, xOf } from "./trace";
import { penNote } from "./words";

const LANE = 122;
const BASE = 98;
const FOOT = 34;
const HEIGHT = LANE * LINES.length + FOOT;
const laneOf = (kind: Kind) => LINES.findIndex((l) => l.kind === kind);
const baseline = (kind: Kind) => laneOf(kind) * LANE + BASE;

/** The four ink lines. They cover the whole recording and never change while it plays: a clip hides the part not drawn yet. */
const Ink = memo(function Ink({ events, start, end, only }: { events: Event[]; start: number; end: number; only: Kind | null }) {
  const paths = useMemo(
    () =>
      LINES.map(({ kind }, i) => ({
        kind,
        d: tracePath(events.filter((e) => e.type === kind), start, end, baseline(kind), 101 + i * 37),
      })),
    [events, start, end],
  );
  return (
    <>
      {paths.map(({ kind, d }) => (
        <path key={kind} className="ink" d={d} data-dim={only && only !== kind ? "" : undefined} />
      ))}
    </>
  );
});

/** What a person with a ballpoint adds: a loop round the beat, a few words, and a tick once it has been checked. */
const Mark = memo(function Mark({ event, x, note, dim, onPick }: { event: Event; x: number; note: boolean; dim: boolean; onPick: (e: Event) => void }) {
  const tall = heightOf(event.score);
  const base = baseline(event.type);
  const seed = Math.round(event.score * 1e6);
  const loop = penLoop(x + 1, base - tall / 2 + 3, 17, tall / 2 + 11, seed);
  const lean = ((seed % 9) - 5) * 0.8;
  const says = penNote(event);
  return (
    <g
      className="mark"
      role="button"
      tabIndex={0}
      aria-label={`${event.title} at ${clock(at(event), true)}, ${says}${event.reviewed ? ", checked" : ""}`}
      data-dim={dim ? "" : undefined}
      data-done={event.reviewed ? "" : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onPick(event);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onPick(event);
      }}
    >
      <ellipse cx={x} cy={base - tall / 2} rx="24" ry={tall / 2 + 16} fill="transparent" />
      <path className="loop" pathLength={1} d={loop} />
      {note && (
        <text x={x + 25} y={base - tall + 9} transform={`rotate(${lean} ${x + 25} ${base - tall})`}>
          {says}
        </text>
      )}
      {event.reviewed && <path className="tick" pathLength={1} d={`M${x + 13} ${base + 9}l6 8l15 -21`} />}
    </g>
  );
});

type Props = {
  /** Everything that will be drawn, and the part the pen has reached. */
  all: Event[];
  events: Event[];
  now: MutableRefObject<number>;
  onFrame: MutableRefObject<() => void>;
  threshold: number;
  selected: Event | undefined;
  picked: boolean;
  onPick: (e: Event) => void;
  only: Kind | null;
  onOnly: (k: Kind | null) => void;
};

export function Strip({ all, events, now, onFrame, threshold, selected, picked, onPick, only, onOnly }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const clip = useRef<SVGRectElement>(null);
  const nibs = useRef<SVGGElement>(null);
  const [following, setFollowing] = useState(true);
  const follow = useRef(true);
  follow.current = following;

  const start = useMemo(() => Math.floor(at(all[0]) / 60000) * 60000, [all]);
  const end = at(all[all.length - 1]);
  const width = xOf(end, start) + 420;

  // Runs every frame. Moves the clip, the pen and the paper without going through React.
  const paint = useCallback(() => {
    const x = LEAD_IN + ((now.current - start) / 60000) * SQUARE;
    clip.current?.setAttribute("width", String(Math.max(0, x)));
    nibs.current?.setAttribute("transform", `translate(${x.toFixed(1)} 0)`);
    const box = scroller.current;
    if (box && follow.current) box.scrollLeft = Math.max(0, x - box.clientWidth * 0.8);
  }, [now, start]);
  useEffect(() => {
    onFrame.current = paint;
    paint();
  }, [onFrame, paint]);

  // Bring a picked beat into view when it was chosen from the list.
  useEffect(() => {
    if (!picked || !selected || !scroller.current) return;
    const box = scroller.current;
    const x = xOf(at(selected), start);
    // Now, not on the next render, or the pen would pull the paper back for one more frame.
    follow.current = false;
    setFollowing(false);
    if (x < box.scrollLeft + 60 || x > box.scrollLeft + box.clientWidth - 140)
      box.scrollTo?.({ left: x - box.clientWidth * 0.45, behavior: "smooth" });
  }, [picked, selected?.id, start]);
  useEffect(() => {
    if (!picked) setFollowing(true);
  }, [picked]);

  const marks = useMemo(() => {
    const list = events.filter(flagged);
    return list.map((event) => {
      const x = xOf(at(event), start);
      // Leave the words off when the next loop on this line would sit on top of them.
      const crowded = list.some((o) => o.type === event.type && o !== event && at(o) > at(event) && xOf(at(o), start) - x < 120);
      return { event, x, note: !crowded };
    });
  }, [events, start]);

  const times = useMemo(() => {
    const list = [];
    for (let t = Math.ceil(start / 300000) * 300000; t < end + 300000; t += 300000) list.push(t);
    return list;
  }, [start, end]);

  function pickNearest(e: React.MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    const lane = LINES[Math.floor((e.clientY - box.top) / LANE)];
    if (!lane) return;
    let best: Event | undefined;
    let gap = 26;
    for (const event of events) {
      if (event.type !== lane.kind) continue;
      const d = Math.abs(xOf(at(event), start) - x);
      if (d < gap) [best, gap] = [event, d];
    }
    if (best) onPick(best);
  }

  const lift = heightOf(threshold);
  return (
    <section className="strip" aria-label="The recording">
      <div
        className="paper"
        ref={scroller}
        onPointerDown={() => setFollowing(false)}
        onWheel={(e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && setFollowing(false)}
      >
        <svg width={width} height={HEIGHT} onClick={pickNearest}>
          <clipPath id="drawn">
            <rect ref={clip} x="0" y="0" width="0" height={HEIGHT} />
          </clipPath>
          {selected && (
            <path
              className="highlighter"
              key={selected.id}
              d={`M${xOf(at(selected), start) - 21} ${baseline(selected.type) - heightOf(selected.score) / 2 + 2}h44`}
              strokeWidth={heightOf(selected.score) + 26}
              pathLength={1}
            />
          )}
          {/* The square step at the start of a real strip shows what one unit looks like. Here it shows how tall a beat has to be. */}
          {LINES.map(({ kind }) => (
            <path key={kind} className="ink step" d={`M52 ${baseline(kind)}h12v${-lift}h20v${lift}h12`} data-dim={only && only !== kind ? "" : undefined} />
          ))}
          <text className="hint" x="93" y={BASE - lift - 5} transform={`rotate(-3 93 ${BASE - lift})`}>
            taller than this gets circled
          </text>
          <g clipPath="url(#drawn)">
            <Ink events={all} start={start} end={end} only={only} />
          </g>
          <g ref={nibs}>
            {LINES.map(({ kind }) => (
              <circle key={kind} className="nib" cx="0" cy={baseline(kind)} r="3" data-dim={only && only !== kind ? "" : undefined} />
            ))}
          </g>
          {marks.map(({ event, x, note }) => (
            <Mark key={event.id} event={event} x={x} note={note} dim={Boolean(only && only !== event.type)} onPick={onPick} />
          ))}
          {times.map((t) => (
            <text key={t} className="time" x={LEAD_IN + ((t - start) / 60000) * SQUARE + 5} y={HEIGHT - 12}>
              {clock(t)}
            </text>
          ))}
        </svg>
      </div>
      <div className="lanes">
        {LINES.map(({ kind, name }, i) => (
          <button key={kind} style={{ top: i * LANE + BASE + 5 }} aria-pressed={only === kind} data-dim={only && only !== kind ? "" : undefined} onClick={() => onOnly(only === kind ? null : kind)}>
            {name}
          </button>
        ))}
      </div>
      {!following && (
        <button className="live" onClick={() => setFollowing(true)}>
          Back to the pen
        </button>
      )}
    </section>
  );
}
