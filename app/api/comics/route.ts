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

    const created = await Comic.create({
      code: body.code,
      title: body.title,
      category: body.category,
      synopsis: body.synopsis,
      authors: body.authors || [],
      tags: body.tags,
      coverUrl: body.coverUrl || `https://placehold.co/400x600/1f1f1f/c93b5b?text=%23${body.code}`,
      coverDriveId: body.coverDriveId || "",
      comicFileUrl: body.comicFileUrl || "",
      comicDriveId: body.comicDriveId || "",
      isFavorite: false,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}