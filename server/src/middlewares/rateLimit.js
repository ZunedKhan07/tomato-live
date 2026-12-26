import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { RedisStore } from "rate-limit-redis";
import { redis } from "../config/redis.js";

export const limiter = (name, limit, windowMs = 60_000) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    passOnStoreError: true, // for api security if redis is down
    keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip),
    store: new RedisStore({
      prefix: `rl:${name}:`,
      sendCommand: (...args) => redis.call(...args),
    }),
    message: { error: { code: "RATE_LIMITED", message: "Too many requests" } },
  });
