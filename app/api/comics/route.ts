// File: app/api/comics/route.ts
import { NextResponse, connection } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { isAdminRequest } from "@/lib/admin";
import { Comic } from "@/models/Comic";

export async function GET() {
  await connection(); // pastikan daftar komik selalu diambil terbaru, bukan di-cache saat build
  await connectDB();
  const comics = await Comic.find().sort({ createdAt: -1 }).lean();
  return NextResponse.json(comics);
}

export async function POST(req: Request) {
  try {
    if (!isAdminRequest(req)) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    await connectDB();
    const body = await req.json();

    const created = await Comic.create({
      code: body.code,
      title: body.title,
      category: body.category,
      synopsis: body.synopsis,
      authors: body.authors || [],
      tags: body.tags,
      coverUrl: body.coverUrl || `https://placehold.co/400x600/0e1424/d4af37?text=%23${body.code}`,
      coverFileId: body.coverFileId || "",
      comicFileId: body.comicFileId || "",
      comicFileName: body.comicFileName || "",
      comicFileSize: Number(body.comicFileSize) || 0,
      comicChunkCount: Number(body.comicChunkCount) || 0,
      isFavorite: false,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
