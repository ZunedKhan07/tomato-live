import { fileURLToPath } from "node:url";
import { Worker } from "bullmq";
import "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { redis } from "../config/redis.js";
import { QUEUE_NAME } from "../queues/dispatch.queue.js";
import {
  dispatchOrder,
  expireOffer,
  sweep,
} from "../services/dispatch.service.js";
import { logger } from "../utils/logger.js";

const handlers = {
  dispatch: ({ orderId, round }) => dispatchOrder(orderId, round),
  expire: ({ offerId }) => expireOffer(offerId),
  sweep: () => sweep(),
};

export async function startWorker() {
  await connectDB();

  const worker = new Worker(
    QUEUE_NAME,
    (job) => {
      const handler = handlers[job.name];
      if (!handler) {
        throw new Error(`Unknown job name: ${job.name}`);
      }
      return handler(job.data);
    },
    {
      connection: redis,
      concurrency: 10,
    },
  );

  worker.on("failed", (job, err) =>
    logger.error({ err, jobId: job?.id, data: job?.data }, "job failed"),
  );
  worker.on("error", (err) => logger.error({ err }, "worker error"));

  const shutdown = async (signal) => {
    logger.info({ signal }, "shutting down worker");
    await worker.close();
    await disconnectDB();
    process.exit(0);
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  return worker;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  startWorker().catch((err) => {
    logger.error({ err }, "worker failed to start");
    process.exit(1);
  });
}
