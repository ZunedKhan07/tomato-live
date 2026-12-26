import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, lowercase: true, unique: true, sparse: true },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ['customer', 'restaurant', 'rider', 'admin'], required: true },
    capacity: { type: Number, default: 2 },
    load: { type: Number, default: 0, min: 0 },
    location: { lat: Number, lng: Number }, // restaurant ka pickup point
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);