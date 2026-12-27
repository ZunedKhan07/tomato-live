# Architecture

One deployable Node.js process: API, dispatch worker and SSE gateway, in separate modules.

```mermaid
flowchart LR
  C[Customer / Restaurant / Rider] --> API[Express API]
  P[Mock payment] -->|signed webhook| API
  API --> DB[(MongoDB)]
  API -->|pings| GEO[(Redis GEO)]
  API -->|READY order| Q[BullMQ queue]
  Q --> W[Dispatch worker]
  W --> DB
  W --> GEO
  API -->|publish| PS[Redis Pub/Sub]
  PS --> SSE[SSE gateway] --> C
  API -->|tool calls| G[Gemini]
```

## Order flow

`PLACED → ACCEPTED → READY → PICKED_UP → DELIVERED`

- A restaurant can accept only after the payment webhook marks the order `PAID`.
- A customer can cancel while `PLACED`. The restaurant or admin can cancel before pickup.
- Payment and dispatch are separate fields, so the public status stays simple.

## Data model

| Collection | Key fields | Guarantee |
|---|---|---|
| User | role, capacity, load, location | unique email |
| Order | customer, restaurant, rider, status, paymentStatus, dispatchStatus, statusAt | unique `(customerId, idempotencyKey)` |
| Offer | order, rider, status, expiresAt | only one `PENDING` offer per order |
| PaymentEvent | eventId, orderId, result | unique `eventId` |

Redis: `riders:geo` (positions), `riders:seen` (last ping time), BullMQ keys, rate limit counters.

## Dispatch and double assignment

1. `READY` adds a job to the queue. Nothing is dispatched inside the HTTP request.
2. The worker picks the nearest online rider within 5 km who has a free slot.
3. In one MongoDB transaction it claims the order, increments the rider's `load` only if `load < capacity`, and creates the offer.
4. A delayed job expires the offer after 30 seconds and the next rider is tried.
5. Accept is a transaction that requires the offer to be `PENDING` and unexpired, and the order to have no rider.

So two riders cannot get one order (one pending offer, conditional update) and a rider cannot exceed capacity (the slot is reserved at offer time).

**Late accept:** the offer is no longer pending or has passed `expiresAt`, so the API returns `409`. A repeated accept of an already accepted offer returns the order.

**No rider free:** the job is retried. After 10 rounds the order is marked `UNASSIGNED` and retried every 15 seconds. A rider whose offer expired is skipped for 2 minutes.

**Recovery:** a sweep job every 10 seconds expires overdue offers and requeues stuck orders.

## Location writes

Each ping does one Redis `MULTI` (`GEOADD` and `ZADD`), so only the latest position is kept. It then reads the rider's active orders from MongoDB (indexed on `riderId, status`) to publish tracking events. Riders silent for 60 seconds are removed before the next nearest-rider search.

To scale: cache each rider's active orders in Redis, batch pings, split GEO keys by zone, and run more API and worker instances.

## Payment webhook

HMAC-SHA256 over `<t>.<raw body>` with a constant-time compare and a 5 minute timestamp window. The order update is conditional on `PENDING`, and a repeated event ID is reported as a duplicate without changing state.

## AI support

Gemini calls `getOrderDetails`, `getRiderLocation` and `getDelayHistory`. The server chooses the order from the logged-in customer, so the model cannot read another customer's data. Delay reasons come from code rules, not the model. If Gemini fails, a template answer is built from the same data.

## Trade-offs and limits

- API and worker share one process: simple to deploy, but they scale together.
- ETA is straight-line distance at 20 km/h, with no traffic or road data.
- There is no menu service, so item prices come from the client.
- No refunds when a paid order is cancelled.
- A rider who goes offline after accepting is not automatically reassigned.
- Tracking events are published after the database commit and can be lost if the process dies in between. Reconnecting gives a fresh snapshot.
- The free Redis plan uses `volatile-lru`; production should use `noeviction`.
- The eval endpoint creates users without login and must stay off outside testing.