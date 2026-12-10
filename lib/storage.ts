// File: lib/storage.ts
// Konstanta penyimpanan file di MongoDB (aman dipakai di browser maupun server).

// Ukuran tiap potongan (chunk). Harus di bawah batas 4,5 MB body request milik Vercel.
export const CHUNK_SIZE = 3 * 1024 * 1024; // 3 MB

// Batas ukuran file komik (.cbz / .zip)
export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

// Batas ukuran gambar cover
export const MAX_COVER_BYTES = 4 * 1024 * 1024; // 4 MB
