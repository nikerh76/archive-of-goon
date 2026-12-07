import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Comic } from "@/models/Comic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  const body = await req.json();
  const updated = await Comic.findByIdAndUpdate(id, body, { new: true });
  return NextResponse.json(updated);
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  const comic = await Comic.findById(id);

  if (comic) {
    await fetch(process.env.GAS_WEBAPP_URL!, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "delete",
        fileIds: [comic.coverDriveId, comic.comicDriveId].filter(Boolean),
      }),
    });
    await Comic.findByIdAndDelete(id);
  }

  return NextResponse.json({ success: true });
}