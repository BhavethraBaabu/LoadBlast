# LoadBlast Frontend

Next.js + TypeScript dashboard. Day 1 ships a single health-check page
that confirms the deployed frontend can reach the deployed backend; the
real load-test dashboard (config form, live chart, percentile cards)
gets built on Day 4.

## Local development

```bash
cd frontend
npm install
```

Create `.env.local`:
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Then:
```bash
npm run dev
```

Visit http://localhost:3000 — with the backend running locally too
(`uvicorn app.main:app --reload --port 8000` from `backend/`), you
should see a green "online" status pulled live from the backend.

## Deploying to Vercel

1. Push this repo to GitHub (same repo as the backend is fine — Vercel
   lets you set a root directory).
2. Go to [vercel.com/new](https://vercel.com/new), import your repo.
3. When prompted for **Root Directory**, set it to `frontend`.
4. Framework preset should auto-detect as **Next.js** — leave build/output
   settings as default.
5. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_API_URL` = your Render backend URL, e.g.
     `https://loadblast-backend.onrender.com`
   (no trailing slash)
6. Click **Deploy**.
7. Once live, copy your Vercel URL (e.g. `https://loadblast.vercel.app`)
   and set it as `FRONTEND_ORIGIN` in your Render backend's environment
   variables (see `backend/README.md` step 7) so CORS allows it.

## Stop-gate for Day 1

Both deployed:
- Visiting the live Vercel URL shows **backend: online** (green), not
  "unreachable" (red).
- If it shows red, check (in order): is the Render service awake (free
  tier sleeps after 15min — visit `/health` directly first), is
  `NEXT_PUBLIC_API_URL` set correctly in Vercel, is `FRONTEND_ORIGIN` set
  correctly in Render to match your exact Vercel URL (no trailing
  slash, exact scheme).

## What's here so far

| File | Purpose |
|---|---|
| `app/page.tsx` | Day 4 dashboard — config form, live chart, percentile cards |
| `app/status/page.tsx` | Day 1 standalone health-check page (useful for debugging deploys) |
| `hooks/useLoadTestSocket.ts` | WebSocket lifecycle + typed reducer for incoming messages |
| `components/TestConfigForm.tsx` | URL/method/concurrency/duration inputs with client-side validation |
| `components/LiveMetricsChart.tsx` | Real-time RPS + p90 latency line chart (recharts) |
| `components/PercentileCards.tsx` | p50/p90/p99/error rate/active-requests at-a-glance cards |
| `components/TestStatusBar.tsx` | Lifecycle badge (pending/running/completed/stopped/error) + stop button |
| `components/SummaryCard.tsx` | Final stats shown when a test reaches a terminal state |
| `lib/api.ts` | Fetch wrapper for the backend (health, create/stop/get test) |
| `types/loadtest.ts` | TypeScript types mirroring `backend/app/models.py` exactly |

## Day 4 stop-gate

With the backend running (locally or deployed) and `NEXT_PUBLIC_API_URL`
pointed at it:

1. Visit `/` — you should see the config form on the left, empty state
   on the right.
2. Submit the default config (`https://httpbin.org/get`, 20 concurrency,
   10s duration). The right panel should immediately show a `pending`→
   `running` badge, then live-updating stat cards and a chart within
   ~1 second.
3. Click **stop test** mid-run — the badge should transition to
   `stopped` and the chart/cards should freeze at that point, not keep
   climbing.
4. Let a test run to completion — a summary card should appear with
   final totals, and a **start a new test** button should reset the
   form.

If the chart never appears: open browser devtools → Network → WS tab,
confirm a WebSocket connection to `/ws/tests/{id}` shows status 101 and
incoming frames. If it shows no connection at all, check
`NEXT_PUBLIC_API_URL` doesn't have a typo and matches your backend's
actual scheme (`ws://` is derived automatically from `http://`/`https://`
in `lib/api.ts::wsUrlForTest`).
