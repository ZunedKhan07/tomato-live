import Redis from "ioredis";
import { env } from "./env.js";

// BullMQ worker ko maxRetriesPerRequest: null chahiye
export const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
redis.on("error", (err) => console.error("Redis error:", err.message));
