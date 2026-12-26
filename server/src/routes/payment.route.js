import express, { Router } from "express";
import { z } from "zod";
import {
  verifySignature,
  processPayment,
} from "../services/payment.service.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

const eventSchema = z.object({
  id: z.string().min(1),
  type: z.literal("payment.succeeded"),
  data: z.object({
    order_id: z.string().regex(/^[a-f\d]{24}$/i),
    amount: z.number().positive(),
  }),
});

router.post(
  "/webhook",
  express.raw({ type: "application/json", limit: "100kb" }),
  
  async (req, res) => {
    if (!Buffer.isBuffer(req.body))
      throw new AppError(400, "INVALID_BODY", "JSON body required");
    verifySignature(req.body, req.get("X-Signature"));

    const event = eventSchema.parse(JSON.parse(req.body.toString("utf8")));
    res.json({ received: true, ...(await processPayment(event)) });
  },
);

export default router;
