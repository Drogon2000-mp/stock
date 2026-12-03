import mongoose from "mongoose";

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    console.error("❌ FATAL: MONGO_URI environment variable is not set");
    console.error("Please set MONGO_URI in your .env file or environment variables");
    return;
  }

  const options = {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  };

  let attempt = 0;
  const maxAttempts = 10;
  let delay = 2000; // Start at 2 seconds
  const maxDelay = 30000; // Cap at 30 seconds

  const connect = async () => {
    attempt++;
    try {
      const conn = await mongoose.connect(process.env.MONGO_URI, options);
      console.log(`✅ MongoDB connected: ${conn.connection.host}`);
      
      // Connection event listeners
      mongoose.connection.on("disconnected", () => {
        console.warn("⚠️  MongoDB disconnected");
      });

      mongoose.connection.on("reconnected", () => {
        console.log("✅ MongoDB reconnected");
      });

      mongoose.connection.on("error", (err) => {
        console.error(`❌ MongoDB connection error: ${err.message}`);
      });

      return conn;
    } catch (error) {
      console.error(`❌ MongoDB connection attempt ${attempt}/${maxAttempts} failed: ${error.message}`);

      if (attempt >= maxAttempts) {
        console.error(`❌ Could not connect to MongoDB after ${maxAttempts} attempts. Continuing without database...`);
        return;
      }

      console.log(`⏳ Retrying in ${delay / 1000}s...`);
      await new Promise((resolve) => setTimeout(resolve, delay));

      // Exponential backoff with cap
      delay = Math.min(delay * 2, maxDelay);
      return connect();
    }
  };

  return connect();
};

export default connectDB;
