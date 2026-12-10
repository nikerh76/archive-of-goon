// File: app/api/files/[id]/route.ts
// GET    : ambil file (utuh = untuk cover, atau ?chunk=N = satu potongan untuk file komik)
// PUT    : unggah satu potongan (?index=N)
// POST   : tandai unggahan selesai (memeriksa semua potongan sudah ada)
// DELETE : hapus file beserta semua potongannya
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/admin";
import { CHUNK_SIZE } from "@/lib/storage";
import { StoredFile, FileChunk } from "@/models/StoredFile";

type Ctx = { params: Promise<{ id: string }> };

const denied = () =>
  NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
const notFound = () => NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });

export async function GET(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return notFound();

    await connectDB();
    const file = await StoredFile.findById(id).lean();
    if (!file || !file.complete) return notFound();

    const chunkParam = new URL(req.url).searchParams.get("chunk");

    // Mode potongan: dipakai pembaca komik untuk mengunduh file besar bagian demi bagian
    if (chunkParam !== null) {
      const index = Number(chunkParam);
      if (!Number.isInteger(index) || index < 0 || index >= file.chunkCount) {
        return NextResponse.json({ error: "Nomor potongan tidak valid." }, { status: 400 });
      }
      const chunk = await FileChunk.findOne({ fileId: id, index });
      if (!chunk) return notFound();
      return new Response(new Uint8Array(chunk.data), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }

    // Mode utuh (dialirkan): dipakai untuk gambar cover
    let i = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (i >= file.chunkCount) {
          controller.close();
          return;
        }
        const chunk = await FileChunk.findOne({ fileId: id, index: i });
        if (!chunk) {
          controller.error(new Error("Potongan file hilang."));
          return;
        }
        controller.enqueue(new Uint8Array(chunk.data));
        i++;
      },
    });

    const isImage = String(file.mimeType || "").startsWith("image/");
    return new Response(stream, {
      headers: {
        "Content-Type": isImage ? file.mimeType : "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: Ctx) {
  try {
    if (!isAdminRequest(req)) return denied();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return notFound();

    const index = Number(new URL(req.url).searchParams.get("index"));

    await connectDB();
    const file = await StoredFile.findById(id);
    if (!file) return notFound();
    if (file.complete) {
      return NextResponse.json({ error: "File sudah selesai diunggah." }, { status: 409 });
    }
    if (!Number.isInteger(index) || index < 0 || index >= file.chunkCount) {
      return NextResponse.json({ error: "Nomor potongan tidak valid." }, { status: 400 });
    }

    const buf = Buffer.from(await req.arrayBuffer());
    const expectedLength =
      index === file.chunkCount - 1 ? file.size - CHUNK_SIZE * (file.chunkCount - 1) : CHUNK_SIZE;
    if (buf.length !== expectedLength) {
      return NextResponse.json({ error: "Ukuran potongan tidak sesuai." }, { status: 400 });
    }

    await FileChunk.updateOne({ fileId: id, index }, { $set: { data: buf } }, { upsert: true });
    return NextResponse.json({ ok: true, index });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    if (!isAdminRequest(req)) return denied();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return notFound();

    await connectDB();
    const file = await StoredFile.findById(id);
    if (!file) return notFound();

    const count = await FileChunk.countDocuments({ fileId: id });
    if (count !== file.chunkCount) {
      return NextResponse.json(
        { error: `Potongan belum lengkap (${count}/${file.chunkCount}).` },
        { status: 400 }
      );
    }

    file.complete = true;
    await file.save();
    return NextResponse.json({
      fileId: String(file._id),
      name: file.name,
      size: file.size,
      chunkCount: file.chunkCount,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    if (!isAdminRequest(req)) return denied();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return notFound();

    await connectDB();
    await FileChunk.deleteMany({ fileId: id });
    await StoredFile.findByIdAndDelete(id);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
