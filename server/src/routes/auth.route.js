import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User } from "../models/User.js";
import { validate } from "../middlewares/validate.js";
import { auth } from "../middlewares/auth.js";
import { signToken } from "../services/token.service.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().toLowerCase(),
  password: z.string().min(8).max(72),
  role: z.enum(["customer", "restaurant", "rider"]), // admin khud register nahi kar sakta
});
const loginSchema = z.object({
  email: z.email().toLowerCase(),
  password: z.string().min(1),
});

const publicUser = (u) => ({ id: String(u._id), name: u.name, role: u.role });

router.post("/register", validate(registerSchema), async (req, res) => {
  const { password, ...data } = req.body;
  const user = await User.create({
    ...data,
    passwordHash: await bcrypt.hash(password, 10),
  });
  res.status(201).json({ user: publicUser(user), token: signToken(user) });
});

router.post("/login", validate(loginSchema), async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select(
    "+passwordHash",
  );
  const ok =
    user?.passwordHash &&
    (await bcrypt.compare(req.body.password, user.passwordHash));
  if (!ok)
    throw new AppError(401, "INVALID_CREDENTIALS", "Wrong email or password");
  res.json({ user: publicUser(user), token: signToken(user) });
});

router.get("/me", auth(), async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new AppError(404, "NOT_FOUND", "User not found");
  res.json({ user: publicUser(user) });
});

export default router;
