import mongoose from "mongoose";
import dns from "node:dns";

// Forces Node.js to use Google DNS for SRV lookup
dns.setServers(["8.8.8.8", "8.8.4.4"]);

let pendingConnection = null;

export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (pendingConnection) {
    return pendingConnection;
  }

  pendingConnection = (async () => {
    try {
      const connectionInstance = await mongoose.connect(
        process.env.MONGODB_URI,
      );
      console.log(
        `\n ✅ MongoDB connected !! DB HOST: ${connectionInstance.connection.host}\n`,
      );
      return connectionInstance.connection;
    } catch (error) {
      console.log("MongoDB connection Failed:", error);
      process.exit(1);
    } finally {
      pendingConnection = null;
    }
  })();

  return pendingConnection;
};

export const disconnectDB = async () => {
  pendingConnection = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
