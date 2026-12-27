import { Router } from "express";
import { z } from "zod";
import { auth } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import {
  createOrder,
  getOrder,
  changeStatus,
} from "../services/order.service.js";
import { AppError } from "../utils/AppError.js";
import { trackOrder } from "../realtime/tracking.sse.js";

const router = Router();

const point = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const createSchema = z.object({
  restaurant_id: z.string().regex(/^[a-f\d]{24}$/i),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        qty: z.number().int().min(1),
        price: z.number().positive(),
      }),
    )
    .min(1),
  pickup: point.optional(),
  dropoff: point,
});
const statusSchema = z.object({
  status: z.enum(["ACCEPTED", "READY", "PICKED_UP", "DELIVERED", "CANCELLED"]),
});

router.post("/", auth("customer"), validate(createSchema), async (req, res) => {
  const key = req.get("Idempotency-Key");
  if (!key || key.length > 128)
    throw new AppError(
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "Valid Idempotency-Key header required",
    );

  const { order, created } = await createOrder(req.user.id, key, req.body);
  res.status(created ? 201 : 200).json(order);
});

router.get("/:id", auth(), async (req, res) => {
  res.json(await getOrder(req.params.id, req.user));
});

router.post("/:id/status", auth(), validate(statusSchema), async (req, res) => {
  res.json(await changeStatus(req.params.id, req.body.status, req.user));
});

router.get("/:id/track", auth(), trackOrder);

export default router;
