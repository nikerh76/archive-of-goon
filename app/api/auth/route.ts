import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const inputPassword = String(body.password ?? body.secret ?? "").trim();
    const envSecret = String(process.env.ADMIN_SECRET ?? "").trim();

    if (!envSecret) {
      return NextResponse.json(
        { error: "ADMIN_SECRET belum dikonfigurasi di server." },
        { status: 500 }
      );
    }

    if (inputPassword === envSecret) {
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Password salah." }, { status: 401 });
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
}