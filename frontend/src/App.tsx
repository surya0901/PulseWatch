import { useEffect, useMemo, useRef, useState } from "react";
import { loadData, local, markReviewed, subscribe } from "./data";
import {
  Dataset,
  Event,
  filterEvents,
  kindLabels,
  metrics,
  severityLabel,
  time,
} from "./domain";
type Page = "Overview" | "Activity" | "Alerts" | "Analytics" | "The model";
const pages: Page[] = [
  "Overview",
  "Activity",
  "Alerts",
  "Analytics",
  "The model",
];
const glyphs = ["◫", "≋", "◇", "▥", "⌘"];
const source = (e: Event) =>
  ({
    login: "sim-auth",
    transaction: "sim-payments",
    api: "sim-gateway",
    system: "sim-worker",
  })[e.type];
const features: Record<string, string> = {
  activity_count: "Events / 5 min",
  failure_ratio: "Failure ratio",
  latency_ms: "Latency (ms)",
  amount_units: "Amount (synthetic units)",
};
export default function App() {
  const [data, setData] = useState<Dataset | null>(null),
    [events, setEvents] = useState<Event[]>([]),
    [page, setPage] = useState<Page>("Overview"),
    [running, setRunning] = useState(false),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    [connection, setConnection] = useState("Connecting");
  const [kind, setKind] = useState("all"),
    [severity, setSeverity] = useState("all"),
    [minutes, setMinutes] = useState(0),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(30),
    [detailOpen, setDetailOpen] = useState(false);
  const [search, setSearch] = useState("");
  const cursor = useRef(60);
  useEffect(() => {
    let active = true;
    setError("");
    loadData()
      .then((d) => {
        if (active) {
          setData(d);
          const initial = local ? d.events : d.events.slice(0, 60);
          setEvents(initial);
          setSelected(
            initial.find((e) => e.severity !== "normal")?.id ||
              initial[0]?.id ||
              null,
          );
          cursor.current = 60;
        }
      })
      .catch(() => {
        if (active)
          setError(
            "We couldn’t load the activity. Check your connection and try again.",
          );
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!data || !running || local) return;
    const timer = setInterval(() => {
      const event = data.events[cursor.current++];
      if (!event) {
        setRunning(false);
        return;
      }
      setEvents((prev) => [...prev, event]);
    }, 1500);
    return () => clearInterval(timer);
  }, [data, running]);
  useEffect(() => {
    if (!local || !data) return;
    return subscribe(
      (event) =>
        setEvents((prev) =>
          [...prev.filter((e) => e.id !== event.id), event]
            .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
            .slice(-500),
        ),
      setConnection,
    );
  }, [data]);
  useEffect(() => setVisible(30), [kind, severity, minutes, page, search]);
  useEffect(() => {
    if (!detailOpen) return;
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailOpen(false);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [detailOpen]);
  const filtered = useMemo(
    () =>
      filterEvents(events, kind, severity, minutes, page === "Alerts").filter(
        (e) =>
          `${e.id} ${e.type} ${e.actor} ${e.title} ${source(e)}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [events, kind, severity, minutes, page, search],
  );
  const stats = metrics(events),
    detail = events.find((e) => e.id === selected),
    attention = events
      .filter((e) => e.severity !== "normal" && !e.reviewed)
      .slice(-4)
      .reverse();
  function select(e: Event) {
    setSelected(e.id);
    setDetailOpen(true);
  }
  function reset() {
    if (!data) return;
    setRunning(false);
    cursor.current = 60;
    setEvents(data.events.slice(0, 60).map((e) => ({ ...e, reviewed: false })));
    setSelected(data.events.find((e) => e.severity !== "normal")?.id || null);
    setDetailOpen(false);
  }
  async function review(e: Event) {
    setBusy(true);
    try {
      await markReviewed(e.id, !e.reviewed);
      setEvents((prev) =>
        prev.map((x) => (x.id === e.id ? { ...x, reviewed: !x.reviewed } : x)),
      );
    } catch {
      setError("The review was not saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <a
          href="#"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            setPage("Overview");
          }}
        >
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <path d="M2 20h8l5-12 7 21 5-9h7" />
          </svg>
          <span>PulseWatch</span>
        </a>
        <nav aria-label="Main navigation">
          {pages.map((name, i) => (
            <button
              key={name}
              aria-current={page === name ? "page" : undefined}
              className={page === name ? "active" : ""}
              onClick={() => {
                setPage(name);
                setDetailOpen(false);
              }}
            >
              <span aria-hidden="true">{glyphs[i]}</span>
              {name}
              {name === "Alerts" && (
                <small>{stats.flagged - stats.reviewed}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="little-orbit" />
          <h3>Activity, in context.</h3>
          <p>
            Simulated events.
            <br />
            Clear explanations.
          </p>
          <div className="mode-caption">
            {local ? "LOCAL SYSTEM" : "BROWSER DEMO"}
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="top-brand">
            <strong>PulseWatch</strong>
            <span className="demo-badge">Demo data</span>
          </div>
          <div className="header-tools">
            <label className="search">
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="Search events"
                placeholder="Search events, sources, or actors…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (page === "The model" || page === "Analytics")
                    setPage("Activity");
                }}
              />
              <button
                aria-label="Clear search"
                onClick={() => setSearch("")}
                hidden={!search}
              >
                ×
              </button>
            </label>
            <span className="top-mode">
              {local ? "Local system · simulated events" : "Browser simulation"}
            </span>
          </div>
        </header>
        <main id="main">
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                {page === "Overview"
                  ? "OVERVIEW"
                  : "PULSEWATCH / " + page.toUpperCase()}
              </p>
              <h1>{page === "Overview" ? "PulseWatch" : page}</h1>
              <p className="subtitle">
                {page === "Overview"
                  ? "Understand unusual activity before it becomes a problem."
                  : page === "Activity"
                    ? "A clear record of what happened, one event at a time."
                    : page === "Alerts"
                      ? "A few things worth a closer look."
                      : page === "Analytics"
                        ? "A quiet summary of the activity you have observed."
                        : "How a pattern becomes a signal."}
              </p>
            </div>
            <span className="status">
              <b
                className={
                  running || (local && connection === "Connected")
                    ? "playing"
                    : ""
                }
              />
              {local
                ? connection
                : running
                  ? "Simulator running"
                  : "Simulator paused"}
            </span>
          </div>
          {error && (
            <div role="alert" className="error">
              {error}{" "}
              <button
                onClick={() => (data ? setError("") : setAttempt((a) => a + 1))}
              >
                {data ? "Dismiss" : "Try again"}
              </button>
            </div>
          )}
          {!data && !error ? (
            <div className="empty" role="status">
              Preparing the sample environment…
            </div>
          ) : (
            data && (
              <>
                {page !== "The model" && (
                  <div className="stats">
                    <Metric
                      label="Events observed"
                      value={stats.observed}
                      note={
                        local
                          ? "Latest 500 stored events"
                          : "In this simulation session"
                      }
                    />
                    <Metric
                      label="Worth a look"
                      value={stats.flagged - stats.reviewed}
                      note="Flagged, not yet reviewed"
                    />
                    <Metric
                      label="Alerts reviewed"
                      value={stats.reviewed}
                      note="Marked by you"
                    />
                    <Metric
                      label="Event types"
                      value={new Set(events.map((e) => e.type)).size}
                      note="Login · transaction · API · system"
                    />
                  </div>
                )}
                {["Overview", "Activity", "Alerts"].includes(page) && (
                  <div
                    className={
                      "feed-layout " + (page === "Overview" ? "with-queue" : "")
                    }
                  >
                    <section className="timeline">
                      <div className="section-label">
                        <div>
                          <h2>
                            {page === "Alerts" ? "Alerts" : "Live activity"}
                          </h2>
                          <p>
                            {filtered.length} matching events · times shown in
                            your timezone
                          </p>
                        </div>
                        {!local && (
                          <div className="playback">
                            <button
                              className="primary"
                              onClick={() => setRunning((v) => !v)}
                              disabled={cursor.current >= data.events.length}
                            >
                              {running ? "Ⅱ Pause" : "▷ Start simulation"}
                            </button>
                            <button
                              aria-label="Reset simulation"
                              title="Reset simulation"
                              className="reset"
                              onClick={reset}
                            >
                              ↺
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="filters">
                        <label>
                          <span>Event type</span>
                          <select
                            aria-label="Event type"
                            value={kind}
                            onChange={(e) => setKind(e.target.value)}
                          >
                            <option value="all">All events</option>
                            {Object.entries(kindLabels).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>Severity</span>
                          <select
                            aria-label="Severity"
                            value={severity}
                            onChange={(e) => setSeverity(e.target.value)}
                          >
                            <option value="all">All severities</option>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="normal">Within baseline</option>
                          </select>
                        </label>
                        <label>
                          <span>Time range</span>
                          <select
                            aria-label="Time range"
                            value={minutes}
                            onChange={(e) => setMinutes(Number(e.target.value))}
                          >
                            <option value="0">All observed</option>
                            <option value="5">Last 5 min</option>
                            <option value="15">Last 15 min</option>
                            <option value="60">Last hour</option>
                          </select>
                        </label>
                      </div>
                      <div className="event-header">
                        <span>TIME</span>
                        <span>EVENT TYPE</span>
                        <span>SOURCE</span>
                        <span>MESSAGE</span>
                        <span>STATUS</span>
                      </div>
                      <div className="event-list">
                        {filtered.slice(0, visible).map((e) => (
                          <button
                            key={e.id}
                            className={
                              "event-row " +
                              (selected === e.id ? "selected" : "")
                            }
                            onClick={() => select(e)}
                          >
                            <div className="event-time">
                              <span className={"event-dot " + e.severity} />
                              <div>
                                <time>{time(e.timestamp)}</time>
                                <small>{kindLabels[e.type]}</small>
                              </div>
                            </div>
                            <span className="type-cell">
                              {kindLabels[e.type]}
                            </span>
                            <span className="source-cell">{source(e)}</span>
                            <div className="event-description">
                              <strong>{e.title}</strong>
                              <small>
                                {e.severity === "normal"
                                  ? "Within the simulated baseline"
                                  : e.reasons[0]}
                              </small>
                            </div>
                            <div className="event-status">
                              {e.reviewed ? (
                                <span className="reviewed">✓ Reviewed</span>
                              ) : (
                                <Badge severity={e.severity} />
                              )}
                              <span aria-hidden="true">↗</span>
                            </div>
                          </button>
                        ))}
                      </div>
                      {!filtered.length && (
                        <div className="empty">
                          <span>—</span>
                          <h3>No events in this view</h3>
                          <p>Try a wider time range or a different filter.</p>
                          <button
                            className="text-button"
                            onClick={() => {
                              setKind("all");
                              setSeverity("all");
                              setMinutes(0);
                            }}
                          >
                            Clear filters
                          </button>
                        </div>
                      )}
                      {filtered.length > visible && (
                        <button
                          className="load-more"
                          onClick={() => setVisible((v) => v + 30)}
                        >
                          Show more events
                        </button>
                      )}
                      <div className="timeline-foot">
                        <span>
                          {local
                            ? "Stored locally in PostgreSQL"
                            : "Sample sequence · " +
                              Math.min(cursor.current, data.events.length) +
                              " / " +
                              data.events.length}
                        </span>
                        <span>
                          {local
                            ? "Notifications via Redis Streams"
                            : cursor.current >= data.events.length
                              ? "Replay complete. Reset to begin again."
                              : "A simulated event every 1.5 seconds"}
                        </span>
                      </div>
                    </section>
                    {page === "Overview" && (
                      <div className="queue">
                        <section className="queue-panel">
                          <div className="section-label">
                            <h2>
                              Open alerts{" "}
                              <small>{stats.flagged - stats.reviewed}</small>
                            </h2>
                            <button
                              className="text-button"
                              onClick={() => setPage("Alerts")}
                            >
                              View all ↗
                            </button>
                          </div>
                          {attention.map((e) => (
                            <button
                              key={e.id}
                              className={"queue-alert " + e.severity}
                              onClick={() => select(e)}
                            >
                              <span className="alert-symbol">!</span>
                              <span>
                                <strong>{e.title}</strong>
                                <small>
                                  {source(e)} · {time(e.timestamp)}
                                </small>
                              </span>
                              <Badge severity={e.severity} />
                            </button>
                          ))}
                          {!attention.length && (
                            <p className="caveat">No alerts awaiting review.</p>
                          )}
                        </section>
                        <section className="queue-panel">
                          <h2>Observed sources</h2>
                          <p className="caveat">Counts in this sample window</p>
                          <dl>
                            {Object.entries(kindLabels).map(([kind, label]) => (
                              <div key={kind}>
                                <dt>{label}</dt>
                                <dd>
                                  {events.filter((e) => e.type === kind).length}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </section>
                      </div>
                    )}
                    <aside
                      className={"detail " + (detailOpen ? "detail-open" : "")}
                      aria-label="Event details"
                    >
                      <div className="detail-heading">
                        <span className="eyebrow">EVENT DETAILS</span>
                        <button
                          className="close-detail"
                          aria-label="Close event details"
                          onClick={() => setDetailOpen(false)}
                        >
                          ×
                        </button>
                      </div>
                      {detail ? (
                        <>
                          <h2>{detail.title}</h2>
                          <div className="detail-meta">
                            <Badge severity={detail.severity} />
                            <time>{time(detail.timestamp)}</time>
                          </div>
                          <div className="score-section">
                            <span>
                              Anomaly score{" "}
                              <strong>{detail.score.toFixed(3)}</strong>
                            </span>
                            <div className="score-track">
                              <i style={{ width: `${detail.score * 100}%` }} />
                              <b
                                style={{
                                  left: `${data.model.threshold * 100}%`,
                                }}
                              />
                            </div>
                            <p>
                              Review threshold {data.model.threshold.toFixed(3)}
                              . Higher is more unusual; this is not a
                              probability.
                            </p>
                          </div>
                          <h3>
                            {detail.severity === "normal"
                              ? "Summary"
                              : "Why this needs attention"}
                          </h3>
                          {detail.reasons.map((r) => (
                            <p className="reason" key={r}>
                              {r}
                            </p>
                          ))}
                          <p className="caveat">
                            These comparisons provide context, not causal
                            explanations of the model.
                          </p>
                          <h3>Signals in this event</h3>
                          <dl>
                            {Object.entries(features).map(([k, v]) => (
                              <div key={k}>
                                <dt>{v}</dt>
                                <dd>{detail.signals[k]}</dd>
                              </div>
                            ))}
                          </dl>
                          <h3>Nearby activity · {detail.actor}</h3>
                          <ul className="history">
                            {events
                              .filter(
                                (e) =>
                                  e.actor === detail.actor &&
                                  Date.parse(e.timestamp) <=
                                    Date.parse(detail.timestamp) &&
                                  e.id !== detail.id,
                              )
                              .slice(-3)
                              .reverse()
                              .map((e) => (
                                <li key={e.id}>
                                  <time>{time(e.timestamp)}</time>
                                  {e.title}
                                </li>
                              ))}
                          </ul>
                          {!events.some(
                            (e) =>
                              e.actor === detail.actor &&
                              Date.parse(e.timestamp) <
                                Date.parse(detail.timestamp),
                          ) && (
                            <p className="caveat">
                              No earlier activity for this sample actor in the
                              loaded window.
                            </p>
                          )}
                          {detail.severity !== "normal" && (
                            <button
                              className="primary review-button"
                              disabled={busy}
                              onClick={() => review(detail)}
                            >
                              {detail.reviewed
                                ? "Reopen alert"
                                : "Acknowledge alert"}
                            </button>
                          )}
                          <p className="detail-foot">
                            Simulated actor. Simulated activity.
                            <br />
                            {local
                              ? "Review status is saved locally."
                              : "Reviews last until reset or refresh."}
                          </p>
                        </>
                      ) : (
                        <div className="empty">
                          Choose an event to see its context.
                        </div>
                      )}
                    </aside>
                  </div>
                )}
                {page === "Analytics" && (
                  <section className="analytics-grid">
                    <div className="panel">
                      <p className="eyebrow">ANOMALY SCORES</p>
                      <h2>The shape of this session</h2>
                      <p className="muted">
                        All {events.length} observed events. No filters applied.
                      </p>
                      <div
                        className="histogram"
                        aria-label="Anomaly score distribution"
                      >
                        {stats.bins.map((v, i) => (
                          <div key={i}>
                            <span>{v || ""}</span>
                            <i
                              style={{
                                height: `${(v / Math.max(...stats.bins, 1)) * 140}px`,
                              }}
                            />
                            <small>{(i / 10).toFixed(1)}</small>
                          </div>
                        ))}
                      </div>
                      <p className="caveat">
                        Each bin spans 0.1 score units. A high score means
                        uncommon relative to the training sample.
                      </p>
                    </div>
                    <div className="panel">
                      <p className="eyebrow">ACTIVITY MIX</p>
                      <h2>Where events come from</h2>
                      <dl className="mix">
                        {Object.entries(kindLabels).map(([k, v]) => (
                          <div key={k}>
                            <dt>{v}</dt>
                            <dd>{events.filter((e) => e.type === k).length}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="caveat">
                        Counts are calculated from the current{" "}
                        {local ? "loaded window" : "simulation session"}, not
                        real visitors or traffic.
                      </p>
                    </div>
                    <div className="panel full">
                      <h2>A review is a human decision</h2>
                      <p>
                        {stats.reviewed} of {stats.flagged} flagged events have
                        been marked reviewed. Reviewing an alert changes its
                        workflow status; it does not establish whether the event
                        was harmful or retrain the model.
                      </p>
                    </div>
                  </section>
                )}
                {page === "The model" && (
                  <section className="model-grid">
                    <article className="panel model-prose">
                      <p className="eyebrow">ISOLATION FOREST</p>
                      <h2>
                        Unusual is worth understanding.
                        <br />
                        It isn’t always wrong.
                      </h2>
                      <p>
                        Isolation Forest makes many random partitions of event
                        signals. Examples that separate from the rest in fewer
                        steps tend to receive higher unusualness scores.
                      </p>
                      <h3>What goes in</h3>
                      <p>
                        Activity count over five minutes, failure ratio,
                        response latency, synthetic transaction amount, and
                        event type. The model never receives names, IP
                        addresses, raw messages, or financial records.
                      </p>
                      <h3>Where the line is drawn</h3>
                      <p>
                        The review threshold is the 97th percentile of scores on
                        a separate normal-simulation calibration set. The 99.5th
                        percentile marks high severity. These are review
                        priorities, not threat assessments.
                      </p>
                      <h3>What the explanation means</h3>
                      <p>
                        We compare event signals with per-type training ranges.
                        This describes what looks unusual; it is not a
                        feature-attribution method and cannot prove why a
                        particular tree voted.
                      </p>
                      <h3>Limits worth keeping in view</h3>
                      <p>
                        Synthetic data is simpler than real activity. Legitimate
                        bursts may be flagged, and harmful behavior that
                        resembles the baseline may pass unnoticed. Thresholds,
                        drift monitoring, representative labeled data, and human
                        review would need further work before any real
                        application.
                      </p>
                      <p className="model-note">
                        {local
                          ? "This local system scores incoming simulated events with Python."
                          : "This browser demo replays pre-scored sample events. It does not run live security monitoring or train a model in your browser."}
                      </p>
                    </article>
                    <aside>
                      <div className="panel">
                        <p className="eyebrow">A REPRODUCIBLE EXPERIMENT</p>
                        <h2>Synthetic holdout</h2>
                        <p className="muted">
                          Measured on generated examples, not real-world
                          security performance.
                        </p>
                        <dl>
                          <div>
                            <dt>Training examples</dt>
                            <dd>{data.model.evaluation.training_events}</dd>
                          </div>
                          <div>
                            <dt>Calibration examples</dt>
                            <dd>{data.model.evaluation.calibration_events}</dd>
                          </div>
                          <div>
                            <dt>Evaluation examples</dt>
                            <dd>{data.model.evaluation.evaluation_events}</dd>
                          </div>
                          <div>
                            <dt>Flagged injected cases</dt>
                            <dd>{data.model.evaluation.true_positives}</dd>
                          </div>
                          <div>
                            <dt>False positives</dt>
                            <dd>{data.model.evaluation.false_positives}</dd>
                          </div>
                          <div>
                            <dt>Missed injected cases</dt>
                            <dd>{data.model.evaluation.false_negatives}</dd>
                          </div>
                        </dl>
                        <p className="caveat">
                          Injected cases use deliberately exaggerated signals.
                          These results do not establish real-world precision or
                          recall.
                        </p>
                      </div>
                      <div className="panel model-version">
                        <span className="eyebrow">MODEL RECORD</span>
                        <p>{data.model.version}</p>
                        <small>
                          scikit-learn {data.model.evaluation.sklearn_version}
                        </small>
                        <details>
                          <summary>Training data fingerprint</summary>
                          <code>{data.model.training_sha256}</code>
                        </details>
                      </div>
                    </aside>
                  </section>
                )}
                <footer>
                  <span>
                    PulseWatch <i>·</i> Event monitoring, with context.
                  </span>
                  <span>
                    Simulated data only <i>·</i>{" "}
                    {local
                      ? "Local demonstration system"
                      : "Preferences stay in memory"}
                  </span>
                </footer>
              </>
            )
          )}
        </main>
      </div>
    </div>
  );
}
function Badge({ severity }: { severity: Event["severity"] }) {
  return <span className={"badge " + severity}>{severityLabel(severity)}</span>;
}
function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value.toLocaleString()}</strong>
      <small>{note}</small>
    </div>
  );
}
