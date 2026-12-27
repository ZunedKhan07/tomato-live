import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const point = {
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
};

const orderSchema = new mongoose.Schema(
  {
    customerId: { type: ObjectId, ref: "User", required: true },
    restaurantId: { type: ObjectId, ref: "User", required: true },
    riderId: { type: ObjectId, ref: "User", default: null },
    items: [{ _id: false, name: String, qty: Number, price: Number }],
    total: { type: Number, required: true },
    pickup: point,
    dropoff: point,
    status: {
      type: String,
      enum: [
        "PLACED",
        "ACCEPTED",
        "READY",
        "PICKED_UP",
        "DELIVERED",
        "CANCELLED",
      ],
      default: "PLACED",
    },
    statusAt: {
      ACCEPTED: Date,
      READY: Date,
      PICKED_UP: Date,
      DELIVERED: Date,
      CANCELLED: Date,
    },
    paymentStatus: {
      type: String,
      enum: ["PENDING", "PAID"],
      default: "PENDING",
    },
    dispatchStatus: {
      type: String,
      enum: ["IDLE", "SEARCHING", "OFFERED", "ASSIGNED", "UNASSIGNED"],
      default: "IDLE",
    },
    dispatchAttempt: { type: Number, default: 0 },
    idempotencyKey: { type: String, required: true },
    requestHash: { type: String, required: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.idempotencyKey;
        delete ret.requestHash;
        return ret;
      },
    },
  },
);

orderSchema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ riderId: 1, status: 1 });

export const Order = mongoose.model("Order", orderSchema);
