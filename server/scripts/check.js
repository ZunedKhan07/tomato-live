import * as api from "./client.js";
import { env } from "../src/config/env.js";

const BASE = process.env.API_URL || `http://localhost:${env.PORT}`;
const near = api.randomPoint();
const {
  riders: [rider],
  restaurants: [restaurant],
  customers: [customer],
} = await api.createActors(1, 1, 1, near);
const order = await api.createOrder(customer, restaurant, near);
await api.payment(order)();

const stream = await fetch(`${BASE}/api/orders/${order.id}/track`, {
  headers: { Authorization: `Bearer ${customer.token}` },
  signal: AbortSignal.timeout(10_000),
});
const reader = stream.body.getReader();
const show = async () =>
  console.log(new TextDecoder().decode((await reader.read()).value));

await show();
await api.setStatus(order, restaurant, "ACCEPTED");
await show();

const { data } = await api.call("POST", "/api/support/ask", {
  token: customer.token,
  body: { question: "Where is my order?" },
});
console.log(data);
process.exit(0);
