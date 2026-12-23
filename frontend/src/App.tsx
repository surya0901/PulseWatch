import { useRef, useState } from "react";
import { Cuts } from "./Cuts";
import { local } from "./data";
import { Event, Kind, LINES, at, clock, flagged } from "./domain";
import { Strip } from "./Strip";
import { useRecording } from "./useRecording";
import { outOfRange, penNote, readings, sentences } from "./words";

const FEW = 7;

export default function App() {
  const tape = useRecording();
  const { data, events } = tape;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [only, setOnly] = useState<Kind | null>(null);
  const [wide, setWide] = useState(false);
  const reading = useRef<HTMLElement>(null);

  const odd = events.filter(flagged);
  const picked = events.find((e) => e.id === pickedId);
  // Until someone picks a beat, talk about the newest strange one.
  const selected = picked ?? odd[odd.length - 1];
  const listed = odd.filter((e) => !only || e.type === only).reverse();
  const unchecked = odd.filter((e) => !e.reviewed).length;

  function pickFromList(e: Event) {
    setPickedId(e.id);
    // On a phone the reading sits above the list, so go and show it.
    const box = reading.current?.getBoundingClientRect();
    if (box && box.top < 0) reading.current?.scrollIntoView({ behavior: "smooth" });
  }

  if (tape.error && !data)
    return (
      <main className="alone">
        <p role="alert">{tape.error}</p>
        <button onClick={tape.retry}>Try again</button>
      </main>
    );
  if (!data) return <main className="alone" aria-busy="true" />;

  const test = data.model.evaluation;
  return (
    <>
      <header>
        <strong>PulseWatch</strong>
        <div className="controls">
          {local ? (
            <span role="status">{tape.connection}</span>
          ) : (
            <>
              {!tape.finished && <button onClick={tape.toggle}>{tape.running ? "Pause" : "Play"}</button>}
              <button
                onClick={() => {
                  setPickedId(null);
                  tape.restart();
                }}
              >
                Start over
              </button>
            </>
          )}
          <a href="https://github.com/surya0901/PulseWatch">Code</a>
        </div>
      </header>

      <main>
        <h1>
          <span>
            <b>{events.length}</b> {events.length === 1 ? "event" : "events"} so far.
          </span>{" "}
          <span>
            <b>{odd.length}</b> {odd.length === 1 ? "looks" : "look"} off.
          </span>
        </h1>

        {(local ? events : data.events).length > 0 && (
          <Strip
            all={local ? events : data.events}
            events={events}
            now={tape.now}
            onFrame={tape.onFrame}
            threshold={data.model.threshold}
            selected={selected}
            picked={Boolean(picked)}
            onPick={(e: Event) => setPickedId(e.id)}
            only={only}
            onOnly={setOnly}
          />
        )}

        {tape.error && (
          <p className="slip" role="alert">
            {tape.error} <button onClick={tape.retry}>OK</button>
          </p>
        )}

        <div className="desk">
          <section className="reading" ref={reading} aria-label="Selected event" aria-live={picked ? "polite" : "off"}>
            {selected && (
              <div key={selected.id}>
                <p className="when">
                  {selected.title}, {clock(at(selected), true)}
                </p>
                {sentences(selected).map((line) => (
                  <p className="says" key={line}>
                    {line}
                  </p>
                ))}
                <dl>
                  {readings(selected).map((r) => {
                    const top = Math.max(r.value, r.high) * 1.04 || 1;
                    return (
                      <div key={r.name} data-over={r.value > r.high ? "" : undefined}>
                        <dt>{r.name}</dt>
                        <dd>
                          <i>
                            <u style={{ left: `${(r.low / top) * 100}%`, right: `${100 - (r.high / top) * 100}%` }} />
                            <s style={{ left: `${(r.value / top) * 100}%` }} />
                          </i>
                          {r.text}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                <p className="score">
                  The pink bar is where normal ones land. Score {selected.score.toFixed(3)}, and anything over{" "}
                  {data.model.threshold.toFixed(3)} gets circled.
                </p>
                {flagged(selected) && (
                  <button
                    className="check"
                    onClick={() => {
                      setPickedId(selected.id);
                      tape.review(selected);
                    }}
                  >
                    {selected.reviewed ? "Checked. Undo?" : "Mark as checked"}
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="log" aria-label="Circled events">
            <h2>
              {only ? `Circled in ${LINES.find((l) => l.kind === only)!.name.replace(/^[LPS]/, (c) => c.toLowerCase())}` : "Circled"}
              <small>{unchecked ? `${unchecked} to check` : odd.length ? "all checked" : ""}</small>
            </h2>
            <ol>
              {listed.slice(0, wide ? undefined : FEW).map((e) => (
                <li key={e.id}>
                  <button aria-current={selected?.id === e.id} onClick={() => pickFromList(e)}>
                    <time>{clock(at(e), true)}</time>
                    <span>{e.title}</span>
                    <em>{outOfRange(e).length ? penNote(e) : "odd mix"}</em>
                    {e.reviewed && (
                      <svg viewBox="0 0 24 20" aria-label="Checked">
                        <path d="M2 11l6 7L22 2" />
                      </svg>
                    )}
                  </button>
                </li>
              ))}
            </ol>
            {!listed.length && <p className="nothing">Nothing yet.</p>}
            {listed.length > FEW && (
              <button onClick={() => setWide((w) => !w)}>{wide ? "Show fewer" : `Show all ${listed.length}`}</button>
            )}
          </section>
        </div>

        {odd.length > 0 && <Cuts all={local ? events : data.events} subject={selected && flagged(selected) ? selected : odd[odd.length - 1]} />}

        <section className="honest">
          <h2>Does it work?</h2>
          <p>
            Tested on {test.evaluation_events} made up events with{" "}
            {test.true_positives + test.false_negatives} problems planted in them, it caught{" "}
            {test.false_negatives ? test.true_positives : `all ${test.true_positives}`} and wrongly circled{" "}
            {test.false_positives}.
          </p>
          <p>
            That is an easy exam. The planted problems are loud, and real systems are messier. A circle means look at
            this, not that something bad happened.
          </p>
        </section>
      </main>

      <footer>
        <p>Everything here is simulated. There are no real people, payments or logins.</p>
        <p>
          {data.model.version}, scikit-learn {test.sklearn_version}
        </p>
      </footer>
    </>
  );
}
