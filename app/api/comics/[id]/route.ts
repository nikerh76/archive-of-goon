import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Comic } from "@/models/Comic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const secret = String(req.headers.get("x-admin-secret") ?? "").trim();
    const envSecret = String(process.env.ADMIN_SECRET ?? "").trim();

    if (!envSecret || secret !== envSecret) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    await connectDB();
    const { id } = await params;
    const body = await req.json();
    const updated = await Comic.findByIdAndUpdate(id, body, { new: true });
    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const secret = String(req.headers.get("x-admin-secret") ?? "").trim();
    const envSecret = String(process.env.ADMIN_SECRET ?? "").trim();

    if (!envSecret || secret !== envSecret) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    await connectDB();
    const { id } = await params;
    const comic = await Comic.findById(id);

    if (comic) {
      const fileIds = [comic.coverDriveId, comic.comicDriveId].filter(Boolean);
      if (fileIds.length > 0 && process.env.GAS_WEBAPP_URL) {
        await fetch(process.env.GAS_WEBAPP_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "delete",
            fileIds,
          }),
        });
      }
      await Comic.findByIdAndDelete(id);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}