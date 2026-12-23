import { useCallback, useEffect, useRef, useState } from "react";
import { loadData, local, markReviewed, subscribe } from "./data";
import { Dataset, Event, at } from "./domain";

/** Events already on the paper when the page opens. */
export const OPENING = 60;
/** Seconds of recording drawn per second while it runs. Events are 25 seconds apart. */
const SPEED = 34;
const OPENING_MS = 2400;

const calm = () =>
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Loads the events and moves the pen along them. In the browser demo the pen
 * replays a stored recording. Against the local system it follows whatever the
 * server sends. `now` is the moment the pen has reached, kept in a ref because
 * it changes every frame and only the strip needs to know.
 */
export function useRecording() {
  const [data, setData] = useState<Dataset | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [running, setRunning] = useState(false);
  const [connection, setConnection] = useState("Connecting");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const now = useRef(0);
  const onFrame = useRef<() => void>(() => {});
  const count = useRef(0);

  const rewind = useCallback((from: Dataset, still: boolean) => {
    const start = at(from.events[0]);
    now.current = still ? at(from.events[OPENING - 1]) + 9000 : start - 20000;
    count.current = still ? OPENING : 0;
    setEvents(still ? from.events.slice(0, OPENING) : []);
    setRunning(!still);
  }, []);

  useEffect(() => {
    let active = true;
    setError("");
    loadData()
      .then((d) => {
        if (!active) return;
        setData(d);
        if (local) {
          setEvents(d.events);
          now.current = d.events.length ? at(d.events[d.events.length - 1]) + 9000 : 0;
        } else rewind(d, calm());
      })
      .catch(() => {
        if (active) setError("The recording did not load. Check your connection and try again.");
      });
    return () => {
      active = false;
    };
  }, [attempt, rewind]);

  useEffect(() => {
    if (!local || !data) return;
    return subscribe(
      (event) =>
        setEvents((old) =>
          [...old.filter((e) => e.id !== event.id), event]
            .sort((a, b) => at(a) - at(b))
            .slice(-500),
        ),
      setConnection,
    );
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const all = data.events;
    const opening = local ? 0 : at(all[OPENING - 1]);
    const finish = local ? 0 : at(all[all.length - 1]) + 15000;
    let previous = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const passed = Math.min(80, Math.max(0, time - previous));
      previous = time;
      if (local) {
        const goal = events.length ? at(events[events.length - 1]) + 9000 : 0;
        const gap = goal - now.current;
        now.current = Math.abs(gap) > 600000 ? goal : now.current + gap * Math.min(1, passed / 350);
      } else if (running) {
        const left = opening - now.current;
        const quick = (opening - at(all[0])) / OPENING_MS;
        // Draw the opening stretch fast, then settle into a steady pace.
        const pace = left > 0 ? Math.max(SPEED, quick * Math.min(1, 0.12 + left / 500000)) : SPEED;
        now.current = Math.min(finish, now.current + passed * pace);
        const before = count.current;
        while (count.current < all.length && at(all[count.current]) <= now.current - 4000) count.current++;
        if (count.current !== before) {
          const fresh = all.slice(before, count.current);
          setEvents((old) => [...old, ...fresh]);
        }
        if (now.current >= finish) setRunning(false);
      }
      onFrame.current();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // In demo mode the loop reads events through `count`, so new events must not restart it.
  }, [data, running, local ? events : null]);

  const review = useCallback(async (event: Event) => {
    try {
      await markReviewed(event.id, !event.reviewed);
      setEvents((old) =>
        old.map((e) => (e.id === event.id ? { ...e, reviewed: !e.reviewed } : e)),
      );
    } catch {
      setError("That did not save. Please try again.");
    }
  }, []);

  const finished = Boolean(data) && !local && events.length === data?.events.length;

  return {
    data,
    events,
    running,
    finished,
    connection,
    error,
    now,
    onFrame,
    review,
    toggle: () => setRunning((r) => !r),
    restart: () => data && rewind(data, calm()),
    retry: () => (data ? setError("") : setAttempt((n) => n + 1)),
  };
}
