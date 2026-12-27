import { randomUUID } from "node:crypto";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";
import { limiter } from "./middlewares/rateLimit.js";
import { notFound, errorHandler } from "./middlewares/error.js";
import healthRoutes from "./routes/health.route.js";
import authRoutes from "./routes/auth.route.js";
import evalRoutes from "./routes/eval.route.js";
import orderRoutes from "./routes/order.route.js";
import paymentRoutes from "./routes/payment.route.js";
import riderRoutes from "./routes/rider.route.js";
import swaggerUi from 'swagger-ui-express';
import supportRoutes from './routes/support.route.js';
import { openapi } from './docs/openapi.js';

export const app = express();
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const id = randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
  }),
);
app.use(helmet());

// Must be mounted before express.json() so webhook signature verification gets raw bytes
app.get("/", (req, res) => res.redirect("/docs"));

app.use("/api/payments", paymentRoutes);
app.use(express.json({ limit: "100kb" }));

app.use(healthRoutes);
app.use("/api/auth", limiter("auth", 30), authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/riders", riderRoutes);
if (env.ENABLE_EVAL === "true") app.use("/api/eval", evalRoutes);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.use('/api/support', supportRoutes);

app.use(notFound);
app.use(errorHandler);
