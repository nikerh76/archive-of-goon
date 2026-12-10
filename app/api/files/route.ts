// File: app/api/files/route.ts
// Langkah 1 unggahan: membuat catatan file kosong dan mengembalikan fileId.
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/admin";
import { CHUNK_SIZE, MAX_FILE_BYTES } from "@/lib/storage";
import { StoredFile } from "@/models/StoredFile";

export async function POST(req: Request) {
  try {
    if (!isAdminRequest(req)) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    const body = await req.json();
    const size = Number(body.size);
    const chunkCount = Number(body.chunkCount);

    if (!Number.isFinite(size) || size <= 0) {
      return NextResponse.json({ error: "Ukuran file tidak valid." }, { status: 400 });
    }
    if (size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Ukuran file melebihi batas 50 MB." }, { status: 400 });
    }
    if (chunkCount !== Math.ceil(size / CHUNK_SIZE)) {
      return NextResponse.json({ error: "Jumlah potongan file tidak sesuai." }, { status: 400 });
    }

    await connectDB();
    const file = await StoredFile.create({
      name: String(body.name || "file").slice(0, 200),
      mimeType: String(body.mimeType || "application/octet-stream"),
      size,
      chunkCount,
      complete: false,
    });

    return NextResponse.json({ fileId: String(file._id) }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
