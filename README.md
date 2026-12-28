# Tomato Live

Order dispatch and live tracking backend for a food delivery app.

- **Live URL:** https://tomato-live-jchc.onrender.com
- **API docs:** https://tomato-live-jchc.onrender.com/docs
- **Health:** https://tomato-live-jchc.onrender.com/ready
- **Design notes:** [ARCHITECTURE.md](./ARCHITECTURE.md)

The service runs on a free instance, so the first request after a quiet period can be slow.

**Stack:** Node.js 22, Express 5, MongoDB, Redis, BullMQ, Zod, JWT, Gemini, SSE

## Setup

Needs Node 22, MongoDB with a replica set (Atlas works) and Redis.

```bash
cd server
npm install
cp .env.example .env    # fill in the values
npm run seed            # creates test logins
npm run dev
```

For local databases, run `docker compose up -d` from the repo root.

### `.env.example`

```
PORT=3000
MONGODB_URI=mongodb://localhost:27017/tomato?replicaSet=rs0
REDIS_URL=redis://localhost:6379
JWT_SECRET=replace_with_at_least_32_random_characters
PAYMENT_WEBHOOK_SECRET=whsec_aiopen_r2_test
ENABLE_EVAL=true
SEED_PASSWORD=Test@12345
LOG_LEVEL=info
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3-flash-preview
```

## Test logins

Password for all: `Test@12345`

| Role       | Email               |
| ---------- | ------------------- |
| Customer   | customer@test.com   |
| Restaurant | restaurant@test.com |
| Rider      | rider@test.com      |
| Admin      | admin@test.com      |

## Main endpoints

| Method | Path                                                   | Role                         |
| ------ | ------------------------------------------------------ | ---------------------------- |
| POST   | `/api/auth/register`, `/api/auth/login`                | public                       |
| POST   | `/api/orders` (`Idempotency-Key` header)               | customer                     |
| GET    | `/api/orders/:id`                                      | order participants, admin    |
| POST   | `/api/orders/:id/status`                               | by role and state            |
| GET    | `/api/orders/:id/track` (SSE)                          | order participants, admin    |
| POST   | `/api/payments/webhook`                                | signed                       |
| POST   | `/api/riders/:id/location`                             | rider                        |
| GET    | `/api/riders/:id/offers`                               | rider                        |
| POST   | `/api/riders/:id/offers/:offerId/accept` or `/decline` | rider                        |
| POST   | `/api/support/ask`                                     | customer                     |
| GET    | `/api/support/ops/delays`                              | admin                        |
| POST   | `/api/eval/actors`                                     | only when `ENABLE_EVAL=true` |
| GET    | `/health`, `/ready`                                    | public                       |

Order body:

```json
{
  "restaurant_id": "<id>",
  "items": [{ "name": "Thali", "qty": 1, "price": 200 }],
  "dropoff": { "lat": 26.92, "lng": 75.8 }
}
```

`pickup` is optional and defaults to the restaurant location.

Errors always look like `{ "error": { "code", "message", "details" } }`.

## Tests

Start the server first, then in another terminal (inside `server`):

```bash
npm run smoke       # full order flow
npm test            # dispatch race, capacity, webhook, ping burst
npm run simulate    # 200 orders, 100 riders
```

To run them against the deployment (PowerShell):

```powershell
$env:API_URL="https://tomato-live-jchc.onrender.com"
```

The local `.env` must use the same webhook secret as the deployment.

Last run against the live URL (27 Dec 2026): smoke passed, 4/4 tests passed, simulator delivered 200/200 orders with 0 violations.

## Feature status

| Item                                         | Status                                            |
| -------------------------------------------- | ------------------------------------------------- |
| M1 Auth and roles                            | Done                                              |
| M2 State machine, idempotent create          | Done                                              |
| M3 Rider locations, offline after 60s        | Done                                              |
| M4 Dispatch with 30s offers                  | Done                                              |
| M5 SSE tracking with ETA                     | Done (straight-line estimate)                     |
| M6 Signed, idempotent payment webhook        | Done                                              |
| M7 AI support with tool calls, delay reasons | Done (template fallback if Gemini is unavailable) |
| G1 Race tests                                | Done                                              |
| G2 Simulator                                 | Done                                              |
| Bonus: rate limiting                         | Done (auth, location, support)                    |
| Bonus: batching, surge                       | Not done                                          |

## AI usage log

| Tool       | Used for                                                              |
| ---------- | -------------------------------------------------------------------   |
| Claude     | Breaking down the problem, mental model alignment, and debugging help |
| Gemini API | Runtime: answers in `/api/support/ask`                                |

My part: setup, integrating the files, running tests, fixing configuration and deployment.
