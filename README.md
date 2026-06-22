# LoadBlast

Browser-based load testing platform. Configure a target URL, concurrency,
and duration; watch live RPS, latency percentiles (p50/p90/p99), and
error rate stream to a dashboard over a WebSocket while an asyncio
request engine drives the load.

**Stack:** FastAPI · asyncio · WebSockets · Next.js · TypeScript

## What's built (Days 1–4 of the 5-day plan)

- **Day 1** — Project skeleton, deployed backend (Render) + frontend
  (Vercel), CORS-connected. See `backend/README.md` and
  `frontend/README.md`.
- **Day 2** — Core asyncio load generator (`backend/app/load_generator.py`)
  with semaphore-bound concurrency, linear ramp-up, graceful
  cancellation, and a `MetricsAggregator` (`backend/app/metrics.py`)
  computing correct p50/p90/p99 via nearest-rank percentiles. Verified
  standalone via `backend/app/run_test.py` (no API/UI involved) — run it
  yourself, see `backend/README.md`.
- **Day 3** — REST + WebSocket API (`backend/app/routes.py`,
  `backend/app/state.py`) wrapping the Day 2 engine: `POST /tests`
  starts a test as a background asyncio task and returns immediately,
  `WS /ws/tests/{id}` streams live `MetricSnapshot` messages every
  500ms, `POST /tests/{id}/stop` cancels gracefully, `GET /tests/{id}`
  returns current/final status. Verified end-to-end with a real
  WebSocket client.
- **Day 4** — Live dashboard (`frontend/app/page.tsx`): a config form
  with client-side validation, a `useLoadTestSocket` hook managing the
  WebSocket connection via a single typed reducer, a real-time RPS +
  p90 latency chart (recharts), percentile/error/active-request stat
  cards, a lifecycle status bar with a stop button, and a completion
  summary card. Field contract between frontend types and backend
  output verified against a live WebSocket stream — see
  `frontend/README.md`'s Day 4 stop-gate section.

Day 5 (ramp-up UI polish if not already covered, final README pass,
interview dry run) is the last remaining step — see the PRD for the
Day 5 prompt.

## Architecture

```
Browser (Next.js)  <-- WebSocket -->  FastAPI backend  -->  asyncio request pool  -->  target URL
        |                                    |
   REST calls                          in-memory session
  (create/stop/get)                      store + metrics
```

Single-process by design: the load generator runs inside the FastAPI
process itself, bounded by `asyncio.Semaphore`, rather than coordinating
separate worker processes. This was a deliberate scope decision for a
5-day build — see `PRD Section 3.2` for the full reasoning, since it
tends to come up in interviews.

## Quickstart (local)

Terminal 1 — backend:
```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Terminal 2 — frontend:
```bash
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
npm run dev
```

Visit http://localhost:3000.

## Verifying the core engine directly (Day 2 stop-gate)

```bash
cd backend
python -m app.run_test --url https://httpbin.org/delay/1 --concurrency 50 --duration 10
```

## Project layout

```
loadblast/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, /health
│   │   ├── models.py          # Pydantic models + SSRF guard
│   │   ├── metrics.py         # Percentile math
│   │   ├── load_generator.py  # asyncio semaphore-bound engine
│   │   ├── run_test.py        # standalone CLI test (Day 2 stop-gate)
│   │   ├── state.py           # in-memory session store + ws connections
│   │   └── routes.py          # REST + WebSocket routes
│   ├── requirements.txt
│   ├── render.yaml
│   └── README.md
└── frontend/
    ├── app/
    │   ├── page.tsx             # Day 4 dashboard (main entry point)
    │   ├── status/page.tsx      # Day 1 standalone health-check page
    │   ├── layout.tsx
    │   └── globals.css
    ├── hooks/
    │   └── useLoadTestSocket.ts # WebSocket lifecycle + typed reducer
    ├── components/
    │   ├── TestConfigForm.tsx
    │   ├── LiveMetricsChart.tsx
    │   ├── PercentileCards.tsx
    │   ├── TestStatusBar.tsx
    │   └── SummaryCard.tsx
    ├── lib/api.ts                # backend fetch wrapper
    ├── types/loadtest.ts         # TS types mirroring backend models
    ├── package.json
    └── README.md
```
