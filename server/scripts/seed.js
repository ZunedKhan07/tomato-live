import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import { User } from "../src/models/User.js";

if (!process.env.SEED_PASSWORD) throw new Error("SEED_PASSWORD missing");
await connectDB();
const passwordHash = await bcrypt.hash(process.env.SEED_PASSWORD, 10);

for (const role of ["customer", "restaurant", "rider", "admin"]) {
  const email = `${role}@test.com`;
  await User.updateOne(
    { email },
    { name: `Test ${role}`, email, role, passwordHash },
    { upsert: true },
  );
}

console.log("Test logins ready");
await mongoose.disconnect();
