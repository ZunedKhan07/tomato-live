import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, lowercase: true, unique: true, sparse: true },
    passwordHash: { type: String, select: false },
    role: {
      type: String,
      enum: ["customer", "restaurant", "rider", "admin"],
      required: true,
    },
    capacity: { type: Number, default: 2 }, // only for rider
    load: { type: Number, default: 0 }, // now available order count
  },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);
