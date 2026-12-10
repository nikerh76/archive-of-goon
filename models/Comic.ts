// File: models/Comic.ts
import mongoose, { Schema, Model } from "mongoose";

const ComicSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    category: { type: String, enum: ["Manga", "Manhwa", "Manhua"], default: "Manga" },
    synopsis: { type: String, default: "" },
    authors: { type: [String], index: true, default: [] }, // sebelumnya hilang: author tidak tersimpan
    tags: { type: [String], index: true, default: [] },

    // File disimpan di MongoDB (koleksi StoredFile + FileChunk)
    coverUrl: { type: String, required: true },
    coverFileId: { type: String, default: "" },
    comicFileId: { type: String, default: "" },
    comicFileName: { type: String, default: "" },
    comicFileSize: { type: Number, default: 0 },
    comicChunkCount: { type: Number, default: 0 },

    // Field lama (Google Drive), dipertahankan agar data lama tetap terbaca
    coverDriveId: { type: String, default: "" },
    comicFileUrl: { type: String, default: "" },
    comicDriveId: { type: String, default: "" },

    isFavorite: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Comic: Model<any> =
  (mongoose.models.Comic as Model<any>) || mongoose.model<any>("Comic", ComicSchema);
