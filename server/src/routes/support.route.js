import { Router } from "express";
import { z } from "zod";
import { auth } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { limiter } from "../middlewares/rateLimit.js";
import { ask, opsDelays } from "../services/support.service.js";

const router = Router();

const askSchema = z.object({
  question: z.string().trim().min(3).max(500),
  order_id: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .optional(),
});

router.post(
  "/ask",
  auth("customer"),
  limiter("support", 20),
  validate(askSchema),
  async (req, res) => {
    res.json(await ask(req.user.id, req.body));
  },
);

router.get("/ops/delays", auth("admin"), async (req, res) => {
  res.json({ delays: await opsDelays() });
});

export default router;
