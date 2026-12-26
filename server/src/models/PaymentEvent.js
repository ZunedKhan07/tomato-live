import mongoose from "mongoose";

const paymentEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    result: { type: String, enum: ["APPLIED", "IGNORED"], required: true },
  },
  { timestamps: true },
);

export const PaymentEvent = mongoose.model("PaymentEvent", paymentEventSchema);
