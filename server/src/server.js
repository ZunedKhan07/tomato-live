import mongoose from "mongoose";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { redis } from "./config/redis.js";
import { dispatchQueue, scheduleSweep } from "./queues/dispatch.queue.js";
import { startWorker } from "./workers/dispatch.worker.js";
import { logger } from "./utils/logger.js";

await connectDB();
await scheduleSweep();
const worker = startWorker();
const server = app.listen(env.PORT, () =>
  logger.info({ port: env.PORT }, "server started"),
);

let closing = false;

async function shutdown(signal) {
  if (closing) return;
  closing = true;
  logger.info({ signal }, "shutting down");
  setTimeout(() => process.exit(1), 10_000).unref();

  const closed = new Promise((resolve) => server.close(resolve));
  setTimeout(() => server.closeAllConnections(), 5_000).unref();
  await closed;

  await worker.close();
  await dispatchQueue.close();
  await mongoose.disconnect();
  await redis.quit();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
