import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

export const auth =
  (...roles) =>
  (req, res, next) => {
    const [type, token] = (req.headers.authorization || "").split(" ");
    if (type !== "Bearer" || !token)
      throw new AppError(401, "UNAUTHORIZED", "Token missing");

    try {
      const payload = jwt.verify(token, env.JWT_SECRET);
      req.user = { id: payload.sub, role: payload.role };
    } catch {
      throw new AppError(401, "UNAUTHORIZED", "Invalid or expired token");
    }

    if (roles.length && !roles.includes(req.user.role))
      throw new AppError(403, "FORBIDDEN", "Not allowed for your role");
    next();
  };
