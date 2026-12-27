import { createHmac, randomUUID } from "node:crypto";
import { env } from "../src/config/env.js";

const BASE = process.env.API_URL || `http://localhost:${env.PORT}`;
const near = { lat: 26.9124, lng: 75.7873 };

async function call(path, { token, body, headers = {}, method = "POST" } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: typeof body === "string" ? body : body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} ${res.status} ${JSON.stringify(data)}`);
  console.log("OK", method, path);
  return data;
}

const {
  riders: [rider],
  restaurants: [restaurant],
  customers: [customer],
} = await call("/api/eval/actors", {
  body: { riders: 1, restaurants: 1, customers: 1, near },
});

const order = await call("/api/orders", {
  token: customer.token,
  headers: { "Idempotency-Key": randomUUID() },
  body: {
    restaurant_id: restaurant.id,
    items: [{ name: "Thali", qty: 1, price: 200 }],
    dropoff: { lat: 26.92, lng: 75.8 },
  },
});

const event = JSON.stringify({
  id: randomUUID(),
  type: "payment.succeeded",
  data: { order_id: order.id, amount: order.total },
});
const t = Math.floor(Date.now() / 1000);
const v1 = createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
  .update(`${t}.${event}`)
  .digest("hex");
await call("/api/payments/webhook", {
  body: event,
  headers: { "X-Signature": `t=${t},v1=${v1}` },
});

const setStatus = (status, token) =>
  call(`/api/orders/${order.id}/status`, { token, body: { status } });

await setStatus("ACCEPTED", restaurant.token);
await call(`/api/riders/${rider.id}/location`, {
  token: rider.token,
  body: near,
});
await setStatus("READY", restaurant.token);

let offer;
for (let i = 0; i < 20 && !offer; i++) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const { offers } = await call(`/api/riders/${rider.id}/offers`, {
    token: rider.token,
    method: "GET",
  });
  offer = offers.find((o) => o.order_id === order.id);
}
if (!offer) throw new Error("No offer received");

await call(`/api/riders/${rider.id}/offers/${offer.offer_id}/accept`, {
  token: rider.token,
});
await setStatus("PICKED_UP", rider.token);
await setStatus("DELIVERED", rider.token);
console.log("Full flow passed");
