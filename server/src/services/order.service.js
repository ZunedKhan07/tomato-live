import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { Order } from "../models/Order.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { cancelOffers } from "./dispatch.service.js";
import { enqueueDispatch } from "../queues/dispatch.queue.js";
import { publishOrderEvent } from "./events.service.js";

const TRANSITIONS = {
  PLACED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["READY", "CANCELLED"],
  READY: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

const ROLE_TARGETS = {
  customer: ["CANCELLED"],
  restaurant: ["ACCEPTED", "READY", "CANCELLED"],
  rider: ["PICKED_UP", "DELIVERED"],
  admin: ["ACCEPTED", "READY", "PICKED_UP", "DELIVERED", "CANCELLED"],
};

const OWNER_FIELD = {
  customer: "customerId",
  restaurant: "restaurantId",
  rider: "riderId",
};

const assertAccess = (order, user) => {
  if (
    user.role !== "admin" &&
    String(order[OWNER_FIELD[user.role]]) !== user.id
  ) {
    throw new AppError(403, "FORBIDDEN", "Not your order");
  }
};

export async function getOrder(id, user) {
  const order = await Order.findById(id);
  if (!order) throw new AppError(404, "NOT_FOUND", "Order not found");
  assertAccess(order, user);
  return order;
}

export async function createOrder(customerId, key, data) {
  const requestHash = createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex");

  const replay = (order) => {
    if (order.requestHash !== requestHash) {
      throw new AppError(
        422,
        "IDEMPOTENCY_MISMATCH",
        "Key already used with a different body",
      );
    }
    return { order, created: false };
  };

  const existing = await Order.findOne({ customerId, idempotencyKey: key });
  if (existing) return replay(existing);

  const restaurant = await User.findOne({
    _id: data.restaurant_id,
    role: "restaurant",
  });
  if (!restaurant) throw new AppError(404, "NOT_FOUND", "Restaurant not found");

  const pickup =
    data.pickup ??
    (restaurant.location?.lat != null ? restaurant.location : null);
  if (!pickup)
    throw new AppError(400, "VALIDATION_ERROR", "pickup is required");

  const paise = data.items.reduce(
    (sum, i) => sum + Math.round(i.price * 100) * i.qty,
    0,
  );

  try {
    const order = await Order.create({
      customerId,
      restaurantId: restaurant._id,
      items: data.items,
      total: paise / 100,
      pickup,
      dropoff: data.dropoff,
      idempotencyKey: key,
      requestHash,
    });
    return { order, created: true };
  } catch (err) {
    if (err.code === 11000) {
      return replay(await Order.findOne({ customerId, idempotencyKey: key }));
    }
    throw err;
  }
}

export async function changeStatus(orderId, to, user) {
  const order = await getOrder(orderId, user);

  if (!ROLE_TARGETS[user.role].includes(to)) {
    throw new AppError(403, "FORBIDDEN", `${user.role} cannot set ${to}`);
  }
  if (!TRANSITIONS[order.status].includes(to)) {
    throw new AppError(
      409,
      "ILLEGAL_TRANSITION",
      `${order.status} -> ${to} not allowed`,
    );
  }
  if (user.role === "customer" && order.status !== "PLACED") {
    throw new AppError(409, "CANNOT_CANCEL", "Order already accepted");
  }
  if (to === "ACCEPTED" && order.paymentStatus !== "PAID") {
    throw new AppError(409, "PAYMENT_PENDING", "Payment not received");
  }
  if (to === "PICKED_UP" && !order.riderId) {
    throw new AppError(409, "NO_RIDER", "No rider assigned");
  }

  let updated;

  await mongoose.connection.transaction(async (session) => {
    updated = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status, riderId: order.riderId },
      { status: to, [`statusAt.${to}`]: new Date() },
      { returnDocument: "after", session },
    );
    if (!updated) throw new AppError(409, "CONFLICT", "Order changed, retry");

    if (["DELIVERED", "CANCELLED"].includes(to) && updated.riderId) {
      await User.updateOne(
        { _id: updated.riderId, load: { $gt: 0 } },
        { $inc: { load: -1 } },
        { session },
      );
    }
  });

  if (to === "READY") await enqueueDispatch(updated._id);
  if (to === "CANCELLED") await cancelOffers(updated._id);

  await publishOrderEvent(updated._id, "status", { status: to });

  return updated;
}
