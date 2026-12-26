import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const offerSchema = new mongoose.Schema(
  {
    orderId: { type: ObjectId, ref: "Order", required: true },
    riderId: { type: ObjectId, ref: "User", required: true },
    attempt: { type: Number, required: true },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED"],
      default: "PENDING",
    },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// Only one pending offer per order
offerSchema.index(
  { orderId: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" } },
);
offerSchema.index({ riderId: 1, status: 1 });

export const Offer = mongoose.model("Offer", offerSchema);
