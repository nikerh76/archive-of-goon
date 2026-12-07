import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Comic } from "@/models/Comic";

export async function GET() {
  await connectDB();
  const comics = await Comic.find().sort({ createdAt: -1 }).lean();
  return NextResponse.json(comics);
}

export async function POST(req: Request) {
  try {
    const secret = String(req.headers.get("x-admin-secret") ?? "").trim();
    const envSecret = String(process.env.ADMIN_SECRET ?? "").trim();

    if (!envSecret || secret !== envSecret) {
      return NextResponse.json({ error: "Akses ditolak: Token admin tidak cocok." }, { status: 401 });
    }

    await connectDB();
    const body = await req.json();

    let coverUrl = body.coverUrl || "";
    let coverDriveId = "";
    let comicFileUrl = "";
    let comicDriveId = "";

    if (body.coverBase64) {
      const resCover = await fetch(process.env.GAS_WEBAPP_URL!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upload",
          category: "Covers",
          fileName: `${body.code}_cover.jpg`,
          mimeType: body.coverMime || "image/jpeg",
          base64Data: body.coverBase64,
        }),
      });
      const dataCover = await resCover.json();
      if (dataCover.success) {
        coverUrl = dataCover.viewUrl;
        coverDriveId = dataCover.fileId;
      }
    }

    if (body.comicBase64) {
      const resComic = await fetch(process.env.GAS_WEBAPP_URL!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upload",
          category: body.category,
          fileName: `${body.code}_${body.comicFileName || "comic.cbz"}`,
          mimeType: body.comicMime || "application/zip",
          base64Data: body.comicBase64,
        }),
      });
      const dataComic = await resComic.json();
      if (dataComic.success) {
        comicFileUrl = dataComic.downloadUrl;
        comicDriveId = dataComic.fileId;
      }
    }

    const created = await Comic.create({
      code: body.code,
      title: body.title,
      category: body.category,
      synopsis: body.synopsis,
      authors: body.authors || [],
      tags: body.tags,
      coverUrl: coverUrl || `https://placehold.co/400x600/1f1f1f/c93b5b?text=%23${body.code}`,
      coverDriveId,
      comicFileUrl,
      comicDriveId,
      isFavorite: false,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}