import { Queue } from "bullmq";
import { redis } from "../config/redis.js";

export const QUEUE_NAME = "dispatch";
export const OFFER_TTL_MS = 30_000;

export const dispatchQueue = new Queue(QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: true,
    removeOnFail: 100,
  },
});

export const enqueueDispatch = (orderId, delay = 0, round = 0) =>
  dispatchQueue.add("dispatch", { orderId: String(orderId), round }, { delay });

export const enqueueExpiry = (offerId) =>
  dispatchQueue.add(
    "expire",
    { offerId: String(offerId) },
    { delay: OFFER_TTL_MS },
  );

export const scheduleSweep = () =>
  dispatchQueue.upsertJobScheduler(
    "sweep",
    { every: 10_000 },
    { name: "sweep" },
  );
