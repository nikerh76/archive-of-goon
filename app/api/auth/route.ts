import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { password } = await req.json();
    const validSecret = process.env.ADMIN_SECRET;

    if (!validSecret || password !== validSecret) {
      return NextResponse.json({ success: false, error: "Password admin salah" }, { status: 401 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Terjadi kesalahan" }, { status: 500 });
  }
}