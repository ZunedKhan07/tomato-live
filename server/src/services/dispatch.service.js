import mongoose from "mongoose";
import { Offer } from "../models/Offer.js";
import { Order } from "../models/Order.js";
import { User } from "../models/User.js";
import { findNearbyRiders } from "./location.service.js";
import {
  enqueueDispatch,
  enqueueExpiry,
  OFFER_TTL_MS,
} from "../queues/dispatch.queue.js";
import { AppError } from "../utils/AppError.js";

const RETRY_COOLDOWN_MS = 120_000;
const hasFreeSlot = { $expr: { $lt: ["$load", "$capacity"] } };
const waiting = (orderId) => ({ _id: orderId, status: "READY", riderId: null });

async function reserveOffer(orderId, riderId) {
  let offer;

  try {
    await mongoose.connection.transaction(async (session) => {
      const order = await Order.findOneAndUpdate(
        waiting(orderId),
        { dispatchStatus: "OFFERED", $inc: { dispatchAttempt: 1 } },
        { returnDocument: "after", session },
      );
      if (!order)
        throw new AppError(409, "ORDER_UNAVAILABLE", "Order not waiting");

      // Reserve the slot now so capacity can never be exceeded
      const rider = await User.updateOne(
        { _id: riderId, role: "rider", ...hasFreeSlot },
        { $inc: { load: 1 } },
        { session },
      );
      if (!rider.modifiedCount)
        throw new AppError(409, "RIDER_FULL", "Rider has no free slot");

      [offer] = await Offer.create(
        [
          {
            orderId,
            riderId,
            attempt: order.dispatchAttempt,
            expiresAt: new Date(Date.now() + OFFER_TTL_MS),
          },
        ],
        { session },
      );
    });
  } catch (err) {
    if (err.code === "RIDER_FULL") return { result: "RIDER_FULL" };
    if (err.code === "ORDER_UNAVAILABLE" || err.code === 11000)
      return { result: "STOP" };
    throw err;
  }

  return { result: "OFFERED", offer };
}

export async function dispatchOrder(orderId, round = 0) {
  const order = await Order.findOne(waiting(orderId));
  if (!order || (await Offer.exists({ orderId, status: "PENDING" }))) return;

  const skipped = await Offer.distinct("riderId", {
    orderId,
    $or: [
      { status: "DECLINED" },
      {
        status: "EXPIRED",
        updatedAt: { $gt: new Date(Date.now() - RETRY_COOLDOWN_MS) },
      },
    ],
  });
  const skip = new Set(skipped.map(String));
  const nearby = (await findNearbyRiders(order.pickup)).filter(
    (id) => !skip.has(id),
  );

  const free = await User.find(
    { _id: { $in: nearby }, role: "rider", ...hasFreeSlot },
    "_id",
  );
  const freeIds = new Set(free.map((u) => String(u._id)));

  for (const riderId of nearby.filter((id) => freeIds.has(id))) {
    const { result, offer } = await reserveOffer(orderId, riderId);
    if (result === "STOP") return;
    if (result === "OFFERED") {
      await enqueueExpiry(offer._id);
      return;
    }
  }

  const exhausted = round >= 10;
  await Order.updateOne(waiting(orderId), {
    dispatchStatus: exhausted ? "UNASSIGNED" : "SEARCHING",
  });
  await enqueueDispatch(orderId, exhausted ? 15_000 : 3_000, round + 1);
}

async function releaseOffer(filter, status) {
  let offer = null;

  await mongoose.connection.transaction(async (session) => {
    offer = await Offer.findOneAndUpdate(
      { ...filter, status: "PENDING" },
      { status },
      { returnDocument: "after", session },
    );
    if (!offer) return;

    await User.updateOne(
      { _id: offer.riderId, load: { $gt: 0 } },
      { $inc: { load: -1 } },
      { session },
    );
    await Order.updateOne(
      waiting(offer.orderId),
      { dispatchStatus: "SEARCHING" },
      { session },
    );
  });

  return offer;
}

export async function expireOffer(offerId) {
  const offer = await releaseOffer({ _id: offerId }, "EXPIRED");
  if (offer) await enqueueDispatch(offer.orderId);
}

export async function declineOffer(riderId, offerId) {
  const offer = await releaseOffer({ _id: offerId, riderId }, "DECLINED");
  if (!offer)
    throw new AppError(409, "OFFER_NOT_PENDING", "Offer is no longer pending");
  await enqueueDispatch(offer.orderId);
}

export const cancelOffers = (orderId) => releaseOffer({ orderId }, "CANCELLED");

export async function acceptOffer(riderId, offerId) {
  const existing = await Offer.findOne({ _id: offerId, riderId });
  if (!existing) throw new AppError(404, "NOT_FOUND", "Offer not found");
  if (existing.status === "ACCEPTED") return Order.findById(existing.orderId);

  let order;
  await mongoose.connection.transaction(async (session) => {
    const offer = await Offer.findOneAndUpdate(
      {
        _id: offerId,
        riderId,
        status: "PENDING",
        expiresAt: { $gt: new Date() },
      },
      { status: "ACCEPTED" },
      { returnDocument: "after", session },
    );
    if (!offer)
      throw new AppError(409, "OFFER_EXPIRED", "Offer expired or closed");

    order = await Order.findOneAndUpdate(
      waiting(offer.orderId),
      { riderId, dispatchStatus: "ASSIGNED" },
      { returnDocument: "after", session },
    );
    if (!order)
      throw new AppError(
        409,
        "ORDER_UNAVAILABLE",
        "Order already taken or cancelled",
      );
  });

  return order;
}

// Recovers offers and orders left behind by a crash or a lost job
export async function sweep() {
  const overdue = await Offer.find(
    { status: "PENDING", expiresAt: { $lt: new Date() } },
    "_id",
  );
  for (const offer of overdue) await expireOffer(offer._id);

  const stuck = await Order.find(
    {
      status: "READY",
      riderId: null,
      dispatchStatus: { $ne: "OFFERED" },
      updatedAt: { $lt: new Date(Date.now() - 60_000) },
    },
    "_id",
  );
  for (const order of stuck) await enqueueDispatch(order._id);
}
