import { redis } from "../config/redis.js";
import { getOrder } from "../services/order.service.js";
import { getRiderLocation } from "../services/events.service.js";
import { etaMinutes } from "../services/eta.service.js";
import { logger } from "../utils/logger.js";

const clients = new Map();
const subscriber = redis.duplicate();
const FINAL = ["DELIVERED", "CANCELLED"];

const send = (res, type, data) =>
  res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);

subscriber.on("error", (err) => logger.error({ err }, "subscriber error"));
subscriber.on("pmessage", (pattern, channel, message) => {
  const orderId = channel.split(":")[1];
  const { type, data } = JSON.parse(message);

  for (const res of clients.get(orderId) ?? []) {
    send(res, type, data);
    if (FINAL.includes(data.status)) res.end();
  }
});
await subscriber.psubscribe("order:*:events");

export async function trackOrder(req, res) {
  const order = await getOrder(req.params.id, req.user);
  const location = await getRiderLocation(order.riderId);

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  send(res, "snapshot", {
    order_id: order.id,
    status: order.status,
    rider_location: location,
    eta_minutes: etaMinutes(order, location),
  });
  if (FINAL.includes(order.status)) return res.end();

  const set = clients.get(order.id) ?? new Set();
  clients.set(order.id, set.add(res));
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);

  res.on("close", () => {
    clearInterval(heartbeat);
    set.delete(res);
    if (!set.size) clients.delete(order.id);
  });
}

export async function closeTracking() {
  for (const set of clients.values()) for (const res of set) res.end();
  await subscriber.quit();
}
