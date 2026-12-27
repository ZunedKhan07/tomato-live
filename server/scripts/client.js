import { createHmac, randomUUID } from "node:crypto";
import { env } from "../src/config/env.js";

const BASE = process.env.API_URL || `http://localhost:${env.PORT}`;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const randomPoint = () => ({
  lat: 10 + Math.random() * 20,
  lng: 70 + Math.random() * 15,
});

export async function call(method, path, { token, body, headers } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: typeof body === "string" ? body : body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

export const createActors = async (
  riders,
  restaurants,
  customers,
  near,
  rider_capacity = 2,
) =>
  (
    await call("POST", "/api/eval/actors", {
      body: { riders, restaurants, customers, near, rider_capacity },
    })
  ).data;

export const createOrder = async (customer, restaurant, dropoff) =>
  (
    await call("POST", "/api/orders", {
      token: customer.token,
      headers: { "Idempotency-Key": randomUUID() },
      body: {
        restaurant_id: restaurant.id,
        items: [{ name: "Thali", qty: 1, price: 200 }],
        dropoff,
      },
    })
  ).data;

export function payment(order, secret = env.PAYMENT_WEBHOOK_SECRET) {
  const body = JSON.stringify({
    id: randomUUID(),
    type: "payment.succeeded",
    data: { order_id: order.id, amount: order.total },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");

  return () =>
    call("POST", "/api/payments/webhook", {
      body,
      headers: { "X-Signature": `t=${t},v1=${v1}` },
    });
}

export const setStatus = (order, actor, status) =>
  call("POST", `/api/orders/${order.id}/status`, {
    token: actor.token,
    body: { status },
  });
