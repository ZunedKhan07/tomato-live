import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { Order } from "../models/Order.js";
import { PaymentEvent } from "../models/PaymentEvent.js";
import { AppError } from "../utils/AppError.js";

export function verifySignature(rawBody, header = "") {
  const match = /^t=(\d+),v1=([a-f\d]{64})$/i.exec(header);
  const invalid = () =>
    new AppError(401, "INVALID_SIGNATURE", "Signature verification failed");
  if (!match) throw invalid();

  const [, t, v1] = match;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) throw invalid();

  const expected = createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
    .update(`${t}.`)
    .update(rawBody)
    .digest();

  if (!timingSafeEqual(expected, Buffer.from(v1, "hex"))) throw invalid();
}

export async function processPayment({ id, data }) {
  if (await PaymentEvent.exists({ eventId: id })) return { duplicate: true };

  const order = await Order.findById(data.order_id);
  if (!order) throw new AppError(404, "NOT_FOUND", "Order not found");

  if (Math.round(data.amount * 100) !== Math.round(order.total * 100))
    throw new AppError(
      400,
      "AMOUNT_MISMATCH",
      "Amount does not match order total",
    );

  const paid = await Order.updateOne(
    { _id: order._id, status: "PLACED", paymentStatus: "PENDING" },
    { paymentStatus: "PAID" },
  );

  try {
    await PaymentEvent.create({
      eventId: id,
      orderId: order._id,
      result: paid.modifiedCount ? "APPLIED" : "IGNORED",
    });
  } catch (err) {
    if (err.code === 11000) return { duplicate: true };
    throw err;
  }
  return { duplicate: false };
}
