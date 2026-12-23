# Verification record

## Interface rewrite, December 23, 2026

| Check | Observed result |
|---|---|
| Frontend Vitest | 17 tests passed: playback, picking and checking an event, single line view, wording against the backend's recorded reasons, beat heights against scores, isolation cuts |
| Production frontend | TypeScript compilation and Vite build passed with `VITE_BASE_PATH=/PulseWatch/` |
| Live mode in the browser | 15 events streamed over a stand-in WebSocket appeared on the strip, and a check sent the expected `PUT` |
| Browser layout | Desktop 1440 × 900 and mobile 390 × 844 inspected, no sideways overflow |

The backend was not changed. The Docker stack was not run again for this rewrite.

## First version

Checks performed on September 13, 2026 (America/New_York).

| Check | Observed result |
|---|---|
| Frontend Vitest | 7 tests passed: simulator start/pause/reset, filters, review/reopen, search/clear, analytics, model disclosure, distribution calculations |
| Production frontend | TypeScript compilation and Vite build passed with `VITE_BASE_PATH=/PulseWatch/` |
| Backend inside Docker | 18 tests passed: model reproducibility, validation, persistence, duplicate handling, outbox retry, API filtering and review behavior |
| Python lint | Ruff configured checks passed |
| Full Compose startup | PostgreSQL, Redis, initialization, API readiness, and frontend started successfully |
| End-to-end local pipeline | `scripts/integration.py` passed against the rebuilt Compose stack |
| Browser layout | Desktop 1440 × 900 and mobile 390 × 844 inspected; mobile document width matched viewport width |

The integration check exercised PostgreSQL ingestion, Isolation Forest scoring, Redis Streams
and WebSocket delivery through Nginx, idempotent retry, review persistence and notifications,
reconnect snapshot recovery, heartbeat, and OpenAPI availability. It leaves marked synthetic
integration events in the local database.

The backend test run emitted two dependency deprecation warnings (Starlette/httpx and AnyIO's
BlockingPortal alias). These did not fail the tests. They are maintenance work, not measured
security findings.

The synthetic model evaluation is recorded separately in [model-report.json](model-report.json).
No real-world accuracy, load capacity, security audit, uptime, or real-user result has been tested.
Browser visual checks are not a comprehensive accessibility or cross-browser audit.

## Public deployment

[GitHub Actions run 34798567559](https://github.com/surya0901/PulseWatch/actions/runs/34798567559)
completed successfully for commit `418a7fb`. The deployed page, JavaScript, stylesheet, favicon,
and sample JSON returned HTTP 200 without authentication at
[the GitHub Pages demo](https://surya0901.github.io/PulseWatch/). The published fixture contains
360 events, all marked simulated. The live interface loaded with its demo label and controls.
Start, pause, and reset were also exercised on the published demo; the sequence advanced from
60 to 77 events while running and reset to its starting sample.
