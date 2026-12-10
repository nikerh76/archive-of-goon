// File: lib/mongodb.ts
import mongoose from "mongoose";

let cached = (global as any).mongoose || { conn: null, promise: null };

export async function connectDB() {
  const MONGODB_URI = process.env.MONGODB_URI;
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI belum dikonfigurasi di Environment Variables.");
  }

  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, { bufferCommands: false });
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    // Jika koneksi gagal, reset agar percobaan berikutnya mencoba lagi
    cached.promise = null;
    throw err;
  }

  (global as any).mongoose = cached;
  return cached.conn;
}
