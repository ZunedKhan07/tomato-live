import { Router } from "express";
import { z } from "zod";
import { User } from "../models/User.js";
import { validate } from "../middlewares/validate.js";
import { signToken } from "../services/token.service.js";

const router = Router();
const count = z.number().int().min(0).max(500);

const schema = z.object({
  riders: count,
  restaurants: count,
  customers: count,
  near: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  rider_capacity: z.number().int().min(1).max(10).default(2),
});

const make = (role, n, extra = {}) =>
  User.insertMany(
    Array.from({ length: n }, (_, i) => ({
      name: `eval-${role}-${i + 1}`,
      role,
      ...extra,
    })),
  );

const withToken = (u) => ({ id: String(u._id), token: signToken(u) });

router.post("/actors", validate(schema), async (req, res) => {
  const { riders, restaurants, customers, rider_capacity, near } = req.body;
  const [r, rs, c] = await Promise.all([
    make("rider", riders, { capacity: rider_capacity }),
    make("restaurant", restaurants, { location: near }),
    make("customer", customers),
  ]);
  res.status(201).json({
    riders: r.map((u) => ({ ...withToken(u), capacity: u.capacity })),
    restaurants: rs.map((u) => ({ ...withToken(u), location: u.location })),
    customers: c.map(withToken),
  });
});

export default router;
