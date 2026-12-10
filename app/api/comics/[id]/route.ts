// File: app/api/comics/[id]/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/admin";
import { Comic } from "@/models/Comic";
import { StoredFile, FileChunk } from "@/models/StoredFile";

const ALLOWED_FIELDS = ["code", "title", "category", "synopsis", "authors", "tags", "isFavorite"];

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!isAdminRequest(req)) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    await connectDB();
    const { id } = await params;
    const body = await req.json();

    // Hanya field yang diizinkan yang boleh diubah
    const update: Record<string, unknown> = {};
    for (const key of ALLOWED_FIELDS) {
      if (key in body) update[key] = body[key];
    }

    const updated = await Comic.findByIdAndUpdate(id, update, { new: true });
    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!isAdminRequest(req)) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    await connectDB();
    const { id } = await params;
    const comic = await Comic.findById(id);

    if (comic) {
      // Hapus file cover & komik yang tersimpan di MongoDB
      const fileIds = [comic.coverFileId, comic.comicFileId].filter(Boolean);
      if (fileIds.length > 0) {
        await FileChunk.deleteMany({ fileId: { $in: fileIds } });
        await StoredFile.deleteMany({ _id: { $in: fileIds } });
      }

      // Data lama (Google Drive), jika masih ada dan GAS_WEBAPP_URL masih diatur
      const driveIds = [comic.coverDriveId, comic.comicDriveId].filter(Boolean);
      if (driveIds.length > 0 && process.env.GAS_WEBAPP_URL) {
        await fetch(process.env.GAS_WEBAPP_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete", fileIds: driveIds }),
        }).catch(() => {});
      }

      await Comic.findByIdAndDelete(id);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
