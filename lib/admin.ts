// File: lib/admin.ts
// Pemeriksaan token admin (dipakai oleh semua API yang mengubah data).
import { timingSafeEqual } from "crypto";

export function isAdminRequest(req: Request): boolean {
  const secret = String(req.headers.get("x-admin-secret") ?? "").trim();
  const envSecret = String(process.env.ADMIN_SECRET ?? "").trim();
  if (!envSecret || !secret) return false;

  const a = Buffer.from(secret);
  const b = Buffer.from(envSecret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
