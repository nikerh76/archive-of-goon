// File: models/StoredFile.ts
// File besar dipecah menjadi potongan (chunk) 3 MB. Metadata di StoredFile, isi di FileChunk.
import mongoose, { Schema, Model } from "mongoose";

const StoredFileSchema = new Schema(
  {
    name: { type: String, default: "file" },
    mimeType: { type: String, default: "application/octet-stream" },
    size: { type: Number, required: true },
    chunkCount: { type: Number, required: true },
    complete: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const FileChunkSchema = new Schema({
  fileId: { type: String, required: true },
  index: { type: Number, required: true },
  data: { type: Buffer, required: true },
});
FileChunkSchema.index({ fileId: 1, index: 1 }, { unique: true });

export const StoredFile: Model<any> =
  (mongoose.models.StoredFile as Model<any>) ||
  mongoose.model<any>("StoredFile", StoredFileSchema);

export const FileChunk: Model<any> =
  (mongoose.models.FileChunk as Model<any>) ||
  mongoose.model<any>("FileChunk", FileChunkSchema);
