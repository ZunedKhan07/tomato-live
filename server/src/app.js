import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import authRoutes from "./routes/auth.routes.js";
import evalRoutes from "./routes/eval.routes.js";
import { notFound, errorHandler } from "./middlewares/error.js";

export const app = express();

app.use(helmet());
// NOTE: payment webhook route isse UPAR lagega (raw body chahiye)
app.use(express.json({ limit: "100kb" }));

app.get("/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
if (env.ENABLE_EVAL === "true") app.use("/api/eval", evalRoutes);

app.use(notFound);
app.use(errorHandler);
