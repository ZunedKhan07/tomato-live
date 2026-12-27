import { Router } from "express";
import { z } from "zod";
import { auth } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { limiter } from "../middlewares/rateLimit.js";
import { Offer } from "../models/Offer.js";
import { saveLocation } from "../services/location.service.js";
import { acceptOffer, declineOffer } from "../services/dispatch.service.js";
import { AppError } from "../utils/AppError.js";
import {
  publishRiderLocation,
  publishOrderEvent,
} from "../services/events.service.js";

const router = Router();

const locationSchema = z.object({
  lat: z.number().min(-85).max(85),
  lng: z.number().min(-180).max(180),
});

const self = (req, res, next) => {
  if (req.params.id !== req.user.id)
    throw new AppError(403, "FORBIDDEN", "Not your account");
  next();
};
const rider = [auth("rider"), self];

router.post(
  "/:id/location",
  rider,
  limiter("location", 60),
  validate(locationSchema),
  async (req, res) => {
    await saveLocation(req.user.id, req.body);
    await publishRiderLocation(req.user.id, req.body);
    res.json({ ok: true });
  },
);

router.get("/:id/offers", rider, async (req, res) => {
  const offers = await Offer.find({
    riderId: req.user.id,
    status: "PENDING",
    expiresAt: { $gt: new Date() },
  });

  res.json({
    offers: offers.map((o) => ({
      offer_id: String(o._id),
      order_id: String(o.orderId),
    })),
  });
});

router.post("/:id/offers/:offerId/accept", rider, async (req, res) => {
  const order = await acceptOffer(req.user.id, req.params.offerId);
  await publishOrderEvent(order.id, "status", {
    status: order.status,
    rider_id: req.user.id,
  });
  res.json(order);
});

router.post("/:id/offers/:offerId/decline", rider, async (req, res) => {
  await declineOffer(req.user.id, req.params.offerId);
  res.json({ ok: true });
});

export default router;
