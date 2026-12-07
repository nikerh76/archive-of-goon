import mongoose, { Schema, Model } from "mongoose";

const ComicSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    category: { type: String, enum: ["Manga", "Manhwa", "Manhua"], default: "Manga" },
    synopsis: { type: String, default: "" },
    tags: { type: [String], index: true, default: [] },
    coverUrl: { type: String, required: true },
    coverDriveId: { type: String, default: "" },
    comicFileUrl: { type: String, default: "" },
    comicDriveId: { type: String, default: "" },
    isFavorite: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Comic: Model<any> =
  (mongoose.models.Comic as Model<any>) || mongoose.model<any>("Comic", ComicSchema);