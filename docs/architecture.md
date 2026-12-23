# Architecture

## Public browser demo

The Vite static build fetches `BASE_URL + data/demo.json`. This contains a model report and
360 scored, clearly synthetic events. `useRecording.ts` keeps one clock, the moment the pen has
reached, and moves it every frame: quickly over the first 60 events, then at about 34 seconds of
recording per second. An event counts as seen once the pen has passed it. Pause stops the clock;
Start over rewinds it and clears reviews, and so does a refresh. There is no browser persistence,
telemetry SDK, service account, or secret. GitHub hosting request logs are outside the frontend's
control.

The four traces are drawn once as SVG paths for the whole recording. While it plays, only a clip
rectangle, the pen and the scroll position change, and they bypass React, so a frame costs the same
at event 10 and at event 350. The clock lives in a ref for the same reason. React renders only when
an event is passed, picked or checked.

Against the local system the same clock follows the newest event the server has sent.

## Full local flow

1. A marked synthetic producer POSTs a bounded Pydantic event schema to FastAPI.
2. An existing ID with matching input is an idempotent retry. Conflicting input is rejected.
3. The trusted local Isolation Forest artifact scores the numeric signals and one-hot event type.
4. One PostgreSQL transaction writes the scored event and pending outbox notification.
5. A background publisher locks unsent outbox rows, writes JSON to a Redis Stream, and marks
   them sent. Redis errors leave unsent records available for retry.
6. A WebSocket reads stream messages after its starting tail cursor and sends event/review
   payloads. The UI replaces existing records by event ID and retains its latest 500 by event time.
7. On reconnect, the frontend fetches the REST history snapshot. Reviews are stored in
   PostgreSQL and also sent through the outbox.

A crash after Redis accepts a message but before the database transaction commits can produce
a duplicate on retry. Delivery is at least once, not exactly once. A concurrent identical first
insert may return HTTP 409 and can be retried with the same event ID. Notification storage is
bounded to approximately 10,000 stream entries. REST recovery retrieves only the latest 500
events; it is not unlimited replay. Slow consumers and extensive history need more work.

## Local boundaries

Compose publishes only frontend `127.0.0.1:3001` and API `127.0.0.1:8001`. PostgreSQL and
Redis are on the Compose network. A one-shot initializer generates a database password in a
named volume; no password is committed. Redis has no authentication inside this local network.
The API has no user login or per-user authorization. Allowed origins restrict browser writes
and WebSocket origins, but non-browser local callers can still use the API.

All profiles share review state in local mode. No claim of production isolation, regulatory
compliance, secure multi-tenancy, or audited privacy is made. No arbitrary payload/free-text
fields are accepted, but synthetic-label validation cannot establish the provenance of arbitrary
external callers. Use only the included synthetic data.

## Operations and tradeoffs

Alembic tracks schema changes. Initialization is idempotent for seed IDs and preserves reviews.
Training is small enough to run at startup; production would use versioned, separately deployed
artifacts. Model scoring is synchronous inside FastAPI's worker thread; the outbox publisher
runs separately from request commits. An ingestion remains stored when delivery is delayed.

A local demonstration uses one API process; row locks permit cooperating publishers, but
high-throughput scaling has not been benchmarked. PostgreSQL events and sent outbox rows
currently have no retention job. Source and public sample artifacts are versioned; secrets and
joblib files are ignored. GitHub Actions deploys only the frontend, never the backend or database.

Future improvements include a bounded request body/rate policy, retention and compaction,
authenticated access, persistent notification cursors, deduplication/version ordering across
clients, origin-specific production configuration, and monitoring for publication backlog.
