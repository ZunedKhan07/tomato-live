import { redis } from "../config/redis.js";
import { Order } from "../models/Order.js";
import { etaMinutes } from "./eta.service.js";

export const publishOrderEvent = (orderId, type, data) =>
  redis.publish(`order:${orderId}:events`, JSON.stringify({ type, data }));

export async function getRiderLocation(riderId) {
  if (!riderId) return null;
  const [position] = await redis.geopos("riders:geo", String(riderId));
  return position
    ? { lat: Number(position[1]), lng: Number(position[0]) }
    : null;
}

export async function publishRiderLocation(riderId, location) {
  const orders = await Order.find({
    riderId,
    status: { $in: ["ACCEPTED", "READY", "PICKED_UP"] },
  });

  await Promise.all(
    orders.map((order) =>
      publishOrderEvent(order._id, "location", {
        rider_location: location,
        eta_minutes: etaMinutes(order, location),
      }),
    ),
  );
}
