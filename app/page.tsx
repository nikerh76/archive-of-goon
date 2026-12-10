"use client";

import React, { useState, useEffect, useMemo } from "react";
import JSZip from "jszip";
import { CHUNK_SIZE, MAX_FILE_BYTES, MAX_COVER_BYTES } from "@/lib/storage";

interface ComicItem {
  _id: string;
  code: string;
  title: string;
  category: "Manga" | "Manhwa" | "Manhua";
  synopsis: string;
  authors?: string[];
  tags: string[];
  coverUrl: string;
  comicFileUrl?: string; // data lama (Google Drive)
  comicFileId?: string;
  comicFileName?: string;
  comicFileSize?: number;
  comicChunkCount?: number;
  isFavorite: boolean;
}

const DEFAULT_GENRES = [
  "action", "adventure", "comedy", "cooking", "drama", "dungeon",
  "fantasy", "fluff", "full color", "future plans", "happy story",
  "historical", "horror", "isekai", "long strip", "magic",
  "married", "martial arts", "murim", "mutual respect", "mystery",
  "overpowered mc", "psychological", "pure love", "regression",
  "reincarnation", "romance", "school life", "sci-fi", "slice of life",
  "supernatural", "sweet", "system", "thriller", "true love",
  "vanilla", "wholesome"
];

const DEFAULT_AUTHORS = ["unknown"];

// Mengunggah file ke MongoDB dengan memotongnya menjadi bagian 3 MB (melewati batas 4,5 MB Vercel)
async function uploadFileInChunks(
  file: File,
  token: string,
  onProgress?: (done: number, total: number) => void
): Promise<string> {
  const chunkCount = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));

  const initRes = await fetch("/api/files", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-secret": token },
    body: JSON.stringify({
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      chunkCount,
    }),
  });
  const init = await initRes.json().catch(() => ({}));
  if (!initRes.ok) throw new Error(init.error || "Gagal memulai unggahan file.");
  const fileId: string = init.fileId;

  try {
    for (let i = 0; i < chunkCount; i++) {
      const blob = file.slice(i * CHUNK_SIZE, Math.min(file.size, (i + 1) * CHUNK_SIZE));
      let ok = false;
      let lastError = "";

      for (let attempt = 0; attempt < 3 && !ok; attempt++) {
        try {
          const res = await fetch(`/api/files/${fileId}?index=${i}`, {
            method: "PUT",
            headers: { "Content-Type": "application/octet-stream", "x-admin-secret": token },
            body: blob,
          });
          if (res.ok) {
            ok = true;
          } else {
            const d = await res.json().catch(() => ({}));
            lastError = d.error || `HTTP ${res.status}`;
            if (res.status === 400 || res.status === 401) break; // percuma diulang
          }
        } catch (e: any) {
          lastError = e.message || "koneksi terputus";
        }
      }

      if (!ok) throw new Error(`Gagal mengunggah bagian ${i + 1}/${chunkCount}: ${lastError}`);
      onProgress?.(i + 1, chunkCount);
    }

    const fin = await fetch(`/api/files/${fileId}`, {
      method: "POST",
      headers: { "x-admin-secret": token },
    });
    const finData = await fin.json().catch(() => ({}));
    if (!fin.ok) throw new Error(finData.error || "Gagal menyelesaikan unggahan.");
    return fileId;
  } catch (err) {
    // Bersihkan potongan yang sudah terlanjur terunggah
    await fetch(`/api/files/${fileId}`, {
      method: "DELETE",
      headers: { "x-admin-secret": token },
    }).catch(() => {});
    throw err;
  }
}

async function deleteStoredFile(fileId: string, token: string) {
  await fetch(`/api/files/${fileId}`, {
    method: "DELETE",
    headers: { "x-admin-secret": token },
  }).catch(() => {});
}

export default function HomePage() {
  const [comics, setComics] = useState<ComicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Role & Admin Auth State
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminToken, setAdminToken] = useState("");
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [verifyingLogin, setVerifyingLogin] = useState(false);

  // Reader local favorites
  const [localFavIds, setLocalFavIds] = useState<string[]>([]);

  // Navigation & Filters
  const [view, setView] = useState<"home" | "favorites" | "tags" | "authors">("home");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeAuthor, setActiveAuthor] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Tags & Authors directory sort state
  const [tagSort, setTagSort] = useState<"popular" | "az">("popular");
  const [selectedLetter, setSelectedLetter] = useState<string>("ALL");
  const [authorSort, setAuthorSort] = useState<"popular" | "az">("popular");
  const [selectedAuthorLetter, setSelectedAuthorLetter] = useState<string>("ALL");

  // Modals
  const [detailComic, setDetailComic] = useState<ComicItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingComic, setEditingComic] = useState<ComicItem | null>(null);

  // Form fields, Genre & Author management
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<"Manga" | "Manhwa" | "Manhua">("Manga");
  const [synopsis, setSynopsis] = useState("");

  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customGenres, setCustomGenres] = useState<string[]>([]);
  const [hiddenGenres, setHiddenGenres] = useState<string[]>([]);
  const [showAddGenre, setShowAddGenre] = useState(false);
  const [newGenreName, setNewGenreName] = useState("");

  const [selectedAuthors, setSelectedAuthors] = useState<string[]>([]);
  const [customAuthors, setCustomAuthors] = useState<string[]>([]);
  const [hiddenAuthors, setHiddenAuthors] = useState<string[]>([]);
  const [showAddAuthor, setShowAddAuthor] = useState(false);
  const [newAuthorName, setNewAuthorName] = useState("");

  // File uploads
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [comicFile, setComicFile] = useState<File | null>(null);
  const [uploadNote, setUploadNote] = useState("Upload .cbz/.zip untuk otomatis mengisi judul & genre.");

  // Reader state
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerTitle, setReaderTitle] = useState("");
  const [readerPages, setReaderPages] = useState<string[]>([]);
  const [readerMode, setReaderMode] = useState<"webtoon" | "rtl">("webtoon");
  const [pageIdx, setPageIdx] = useState(0);
  const [readerDimmer, setReaderDimmer] = useState<number>(92);

  async function fetchComics() {
    setLoading(true);
    try {
      const res = await fetch("/api/comics");
      const data = await res.json();
      if (Array.isArray(data)) setComics(data);
    } catch (err) {
      console.error("Gagal memuat komik:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchComics();

    try {
      const savedFavs = localStorage.getItem("aog_reader_favs");
      if (savedFavs) setLocalFavIds(JSON.parse(savedFavs));

      const savedCustom = localStorage.getItem("aog_custom_genres");
      const savedHidden = localStorage.getItem("aog_hidden_genres");
      if (savedCustom) setCustomGenres(JSON.parse(savedCustom));
      if (savedHidden) setHiddenGenres(JSON.parse(savedHidden));

      const savedCustomAuthors = localStorage.getItem("aog_custom_authors");
      const savedHiddenAuthors = localStorage.getItem("aog_hidden_authors");
      if (savedCustomAuthors) setCustomAuthors(JSON.parse(savedCustomAuthors));
      if (savedHiddenAuthors) setHiddenAuthors(JSON.parse(savedHiddenAuthors));
    } catch {}

    const isAdminUrl =
      typeof window !== "undefined" && window.location.search.includes("admin=1");

    if (!isAdminUrl) {
      sessionStorage.removeItem("aog_admin_secret");
      setAdminToken("");
      setIsAdmin(false);
      return;
    }

    const savedAdminSecret = sessionStorage.getItem("aog_admin_secret");
    if (savedAdminSecret) {
      setAdminToken(savedAdminSecret);
      setIsAdmin(true);
    } else {
      setLoginModalOpen(true);
    }
  }, []);

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setVerifyingLogin(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        sessionStorage.setItem("aog_admin_secret", passwordInput);
        setAdminToken(passwordInput);
        setIsAdmin(true);
        setLoginModalOpen(false);
        setPasswordInput("");
      } else {
        setLoginError(data.error || "Password salah.");
      }
    } catch {
      setLoginError("Gagal terhubung ke server.");
    } finally {
      setVerifyingLogin(false);
    }
  }

  function handleAdminLogout() {
    sessionStorage.removeItem("aog_admin_secret");
    setAdminToken("");
    setIsAdmin(false);
    setFormOpen(false);
  }

  function isComicFavorited(comicId: string) {
    return localFavIds.includes(comicId);
  }

  function handleToggleFavorite(c: ComicItem) {
    const exists = localFavIds.includes(c._id);
    const updated = exists
      ? localFavIds.filter((id) => id !== c._id)
      : [...localFavIds, c._id];
    setLocalFavIds(updated);
    localStorage.setItem("aog_reader_favs", JSON.stringify(updated));
  }

  const allGenres = useMemo(() => {
    const hiddenSet = new Set(hiddenGenres.map((h) => h.toLowerCase()));
    const set = new Set<string>();
    [...DEFAULT_GENRES, ...customGenres].forEach((g) => {
      const clean = g.toLowerCase();
      if (!hiddenSet.has(clean)) set.add(clean);
    });
    comics.forEach((c) =>
      c.tags?.forEach((t) => {
        const clean = t.toLowerCase();
        if (!hiddenSet.has(clean)) set.add(clean);
      })
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [comics, customGenres, hiddenGenres]);

  const allAuthors = useMemo(() => {
    const hiddenSet = new Set(hiddenAuthors.map((h) => h.toLowerCase()));
    const set = new Set<string>();
    [...DEFAULT_AUTHORS, ...customAuthors].forEach((a) => {
      const clean = a.toLowerCase();
      if (!hiddenSet.has(clean)) set.add(clean);
    });
    comics.forEach((c) =>
      c.authors?.forEach((a) => {
        const clean = a.toLowerCase();
        if (!hiddenSet.has(clean)) set.add(clean);
      })
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [comics, customAuthors, hiddenAuthors]);

  const filteredComics = useMemo(() => {
    return comics.filter((c) => {
      if (view === "favorites" && !localFavIds.includes(c._id)) return false;
      if (categoryFilter !== "ALL" && c.category !== categoryFilter) return false;
      if (activeTag && !c.tags.map((t) => t.toLowerCase()).includes(activeTag.toLowerCase())) return false;
      if (
        activeAuthor &&
        !(c.authors || []).map((a) => a.toLowerCase()).includes(activeAuthor.toLowerCase())
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchCode = c.code.includes(q.replace("#", ""));
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchTag = c.tags.some((t) => t.toLowerCase().includes(q));
        const matchAuthor = (c.authors || []).some((a) => a.toLowerCase().includes(q));
        return matchCode || matchTitle || matchTag || matchAuthor;
      }
      return true;
    });
  }, [comics, view, localFavIds, categoryFilter, activeTag, activeAuthor, searchQuery]);

  const tagStats = useMemo(() => {
    const counts: Record<string, number> = {};
    comics.forEach((c) => {
      c.tags?.forEach((t) => {
        const clean = t.trim().toLowerCase();
        if (clean) counts[clean] = (counts[clean] || 0) + 1;
      });
    });
    let entries = Object.entries(counts);
    if (tagSort === "popular") {
      entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    } else {
      entries.sort((a, b) => a[0].localeCompare(b[0]));
      if (selectedLetter !== "ALL") {
        entries = entries.filter(([name]) => {
          const first = name.charAt(0).toUpperCase();
          return selectedLetter === "#" ? !/[A-Z]/.test(first) : first === selectedLetter;
        });
      }
    }
    return entries;
  }, [comics, tagSort, selectedLetter]);

  const authorStats = useMemo(() => {
    const counts: Record<string, number> = {};
    comics.forEach((c) => {
      (c.authors || []).forEach((a) => {
        const clean = a.trim().toLowerCase();
        if (clean) counts[clean] = (counts[clean] || 0) + 1;
      });
    });
    let entries = Object.entries(counts);
    if (authorSort === "popular") {
      entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    } else {
      entries.sort((a, b) => a[0].localeCompare(b[0]));
      if (selectedAuthorLetter !== "ALL") {
        entries = entries.filter(([name]) => {
          const first = name.charAt(0).toUpperCase();
          return selectedAuthorLetter === "#" ? !/[A-Z]/.test(first) : first === selectedAuthorLetter;
        });
      }
    }
    return entries;
  }, [comics, authorSort, selectedAuthorLetter]);

  function generateCode() {
    let candidate = "";
    do {
      candidate = Math.floor(100000 + Math.random() * 900000).toString();
    } while (comics.some((c) => c.code === candidate));
    return candidate;
  }

  function openCreateModal() {
    if (!isAdmin) return;
    setEditingComic(null);
    setCode(generateCode());
    setTitle("");
    setCategory("Manga");
    setSynopsis("");
    setSelectedTags([]);
    setSelectedAuthors([]);
    setCoverFile(null);
    setComicFile(null);
    setShowAddGenre(false);
    setShowAddAuthor(false);
    setUploadNote("Upload .cbz/.zip untuk otomatis mengisi judul & genre.");
    setFormOpen(true);
  }

  function openEditModal(c: ComicItem) {
    if (!isAdmin) return;
    setDetailComic(null);
    setEditingComic(c);
    setCode(c.code);
    setTitle(c.title);
    setCategory(c.category);
    setSynopsis(c.synopsis);
    setSelectedTags(c.tags || []);
    setSelectedAuthors(c.authors || []);
    setCoverFile(null);
    setComicFile(null);
    setShowAddGenre(false);
    setShowAddAuthor(false);
    setFormOpen(true);
  }

  function toggleTagSelection(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function handleAddNewGenre() {
    const val = newGenreName.trim().toLowerCase();
    if (!val) return;
    const nextHidden = hiddenGenres.filter((h) => h !== val);
    setHiddenGenres(nextHidden);
    localStorage.setItem("aog_hidden_genres", JSON.stringify(nextHidden));

    if (!allGenres.includes(val)) {
      const nextCustom = Array.from(new Set([...customGenres, val]));
      setCustomGenres(nextCustom);
      localStorage.setItem("aog_custom_genres", JSON.stringify(nextCustom));
    }
    if (!selectedTags.includes(val)) setSelectedTags((prev) => [...prev, val]);
    setNewGenreName("");
    setShowAddGenre(false);
  }

  function handleRemoveGenre(genreToRemove: string) {
    const val = genreToRemove.toLowerCase();
    const nextHidden = Array.from(new Set([...hiddenGenres, val]));
    const nextCustom = customGenres.filter((g) => g !== val);
    setHiddenGenres(nextHidden);
    setCustomGenres(nextCustom);
    setSelectedTags((prev) => prev.filter((t) => t !== val));
    localStorage.setItem("aog_hidden_genres", JSON.stringify(nextHidden));
    localStorage.setItem("aog_custom_genres", JSON.stringify(nextCustom));
  }

  function toggleAuthorSelection(author: string) {
    setSelectedAuthors((prev) =>
      prev.includes(author) ? prev.filter((a) => a !== author) : [...prev, author]
    );
  }

  function handleAddNewAuthor() {
    const val = newAuthorName.trim().toLowerCase();
    if (!val) return;
    const nextHidden = hiddenAuthors.filter((h) => h !== val);
    setHiddenAuthors(nextHidden);
    localStorage.setItem("aog_hidden_authors", JSON.stringify(nextHidden));

    if (!allAuthors.includes(val)) {
      const nextCustom = Array.from(new Set([...customAuthors, val]));
      setCustomAuthors(nextCustom);
      localStorage.setItem("aog_custom_authors", JSON.stringify(nextCustom));
    }
    if (!selectedAuthors.includes(val)) setSelectedAuthors((prev) => [...prev, val]);
    setNewAuthorName("");
    setShowAddAuthor(false);
  }

  function handleRemoveAuthor(authorToRemove: string) {
    const val = authorToRemove.toLowerCase();
    const nextHidden = Array.from(new Set([...hiddenAuthors, val]));
    const nextCustom = customAuthors.filter((a) => a !== val);
    setHiddenAuthors(nextHidden);
    setCustomAuthors(nextCustom);
    setSelectedAuthors((prev) => prev.filter((a) => a !== val));
    localStorage.setItem("aog_hidden_authors", JSON.stringify(nextHidden));
    localStorage.setItem("aog_custom_authors", JSON.stringify(nextCustom));
  }

  function handleCoverChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setCoverFile(null);
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      alert("Ukuran cover maksimal 4 MB.");
      e.target.value = "";
      setCoverFile(null);
      return;
    }
    setCoverFile(file);
  }

  function handleComicFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setComicFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      alert("Ukuran file komik maksimal 50 MB.");
      e.target.value = "";
      setComicFile(null);
      setUploadNote("Upload .cbz/.zip untuk otomatis mengisi judul & genre.");
      return;
    }
    setComicFile(file);

    const raw = file.name.replace(/\.(cbz|zip)$/i, "");
    const authorMatch = raw.match(/^\(([^)]+)\)/);
    const tagMatches = [...raw.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim().toLowerCase());
    const cleanTitle = raw
      .replace(/^\([^)]+\)/, "")
      .replace(/\[[^\]]+\]/g, "")
      .replace(/[_-]+/g, " ")
      .trim();

    if (cleanTitle && !title) setTitle(cleanTitle);
    if (authorMatch && authorMatch[1]) {
      const detectedAuthor = authorMatch[1].trim().toLowerCase();
      setCustomAuthors((prev) => Array.from(new Set([...prev, detectedAuthor])));
      setSelectedAuthors((prev) => Array.from(new Set([...prev, detectedAuthor])));
    }
    if (/manhwa|webtoon/i.test(raw)) setCategory("Manhwa");
    else if (/manhua/i.test(raw)) setCategory("Manhua");

    if (tagMatches.length) {
      setCustomGenres((prev) => Array.from(new Set([...prev, ...tagMatches])));
      setSelectedTags((prev) => Array.from(new Set([...prev, ...tagMatches])));
    }

    setUploadNote(`Siap diunggah: ${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)`);
  }

  async function handleSaveComic(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      const payloadAuthors = selectedAuthors.length ? selectedAuthors : ["unknown"];
      const payloadTags = selectedTags.length ? selectedTags : ["general"];

      if (editingComic) {
        const res = await fetch(`/api/comics/${editingComic._id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-admin-secret": adminToken,
          },
          body: JSON.stringify({
            code,
            title,
            category,
            synopsis,
            authors: payloadAuthors,
            tags: payloadTags,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Gagal memperbarui komik.");
        }
      } else {
        const uploadedIds: string[] = [];
        try {
          let coverUrl = "";
          let coverFileId = "";
          let comicFileId = "";

          // 1. Unggah cover ke MongoDB
          if (coverFile) {
            setUploadNote("Mengunggah cover...");
            coverFileId = await uploadFileInChunks(coverFile, adminToken);
            uploadedIds.push(coverFileId);
            coverUrl = `/api/files/${coverFileId}`;
          }

          // 2. Unggah file komik (.cbz/.zip) ke MongoDB, dipotong per 3 MB
          if (comicFile) {
            comicFileId = await uploadFileInChunks(comicFile, adminToken, (done, total) => {
              setUploadNote(`Mengunggah ${comicFile.name}: bagian ${done}/${total} (${Math.round((done / total) * 100)}%)`);
            });
            uploadedIds.push(comicFileId);
          }

          // 3. Simpan metadata ke MongoDB
          setUploadNote("Menyimpan metadata ke database...");
          const res = await fetch("/api/comics", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-admin-secret": adminToken,
            },
            body: JSON.stringify({
              code,
              title,
              category,
              synopsis,
              authors: payloadAuthors,
              tags: payloadTags,
              coverUrl,
              coverFileId,
              comicFileId,
              comicFileName: comicFile?.name || "",
              comicFileSize: comicFile?.size || 0,
              comicChunkCount: comicFile ? Math.max(1, Math.ceil(comicFile.size / CHUNK_SIZE)) : 0,
            }),
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || "Gagal menyimpan metadata komik.");
          }
        } catch (err) {
          // Jika gagal di tengah jalan, hapus file yang sudah terlanjur terunggah
          for (const fid of uploadedIds) await deleteStoredFile(fid, adminToken);
          throw err;
        }
      }
      setFormOpen(false);
      await fetchComics();
    } catch (err: any) {
      alert(err.message || "Gagal menyimpan komik.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteComic(id: string) {
    if (!isAdmin) return;
    if (!confirm("Hapus komik ini beserta filenya dari database?")) return;
    const res = await fetch(`/api/comics/${id}`, {
      method: "DELETE",
      headers: { "x-admin-secret": adminToken },
    });
    if (!res.ok) {
      alert("Gagal menghapus: Sesi admin tidak valid.");
      return;
    }
    setDetailComic(null);
    await fetchComics();
  }

  async function openReader(c: ComicItem) {
    setDetailComic(null);
    setReaderTitle(`[#${c.code}] ${c.title}`);
    setReaderMode(c.category === "Manga" ? "rtl" : "webtoon");
    setPageIdx(0);
    setReaderPages([c.coverUrl]);
    setReaderOpen(true);

    try {
      let blob: Blob | null = null;

      if (c.comicFileId) {
        // File di MongoDB: unduh per potongan lalu gabungkan
        const total = c.comicChunkCount || 1;
        const parts: BlobPart[] = [];
        for (let i = 0; i < total; i++) {
          const res = await fetch(`/api/files/${c.comicFileId}?chunk=${i}`);
          if (!res.ok) throw new Error(`Gagal mengunduh bagian ${i + 1}/${total}`);
          parts.push(await res.arrayBuffer());
        }
        blob = new Blob(parts);
      } else if (c.comicFileUrl) {
        // Data lama (Google Drive)
        const res = await fetch(c.comicFileUrl);
        blob = await res.blob();
      }

      if (blob) {
        const zip = await JSZip.loadAsync(blob);
        const entries = Object.values(zip.files)
          .filter((f) => !f.dir && /\.(jpe?g|png|webp)$/i.test(f.name))
          .sort((a, b) => a.name.localeCompare(b.name));
        const urls: string[] = [];
        for (const entry of entries) {
          const imgBlob = await entry.async("blob");
          urls.push(URL.createObjectURL(imgBlob));
        }
        if (urls.length > 0) setReaderPages(urls);
      }
    } catch (err) {
      console.error("Gagal memuat arsip komik:", err);
    }
  }

  return (
    <>
      {/* NAVBAR */}
      <header className="bg-[#131722] border-b border-[#1e2638] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button onClick={() => setView("home")} className="flex items-center gap-1.5 shrink-0 group">
            <i className="fa-solid fa-landmark text-[#d4af37] text-base sm:text-lg" />
            <span className="font-bold text-[#f4efe6] tracking-wide text-sm sm:text-base uppercase flex items-baseline gap-1.5">
              <span>Archive of</span>
              <span
                style={{ fontFamily: "var(--font-display), serif" }}
                className="text-[#d4af37] group-hover:text-[#e3c565] text-sm sm:text-base font-normal tracking-wider drop-shadow-[0_2px_6px_rgba(212,175,55,0.45)] transition"
              >
                Alexandria
              </span>
            </span>
          </button>

          <div className="flex-1 max-w-xl flex items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (/^#?\d{6}$/.test(val.trim())) {
                  const found = comics.find((c) => c.code === val.trim().replace("#", ""));
                  if (found) setDetailComic(found);
                } else if (view === "tags" || view === "authors") {
                  setView("home");
                }
              }}
              placeholder="Cari judul, kode 6 digit, author, atau tag..."
              className="w-full h-9 px-3 bg-[#1a2131] text-[#f4efe6] placeholder-[#9f917a] text-sm rounded-l border border-[#242d42] focus:outline-none focus:border-[#d4af37]"
            />
            <button className="h-9 px-4 bg-[#1f6f78] hover:bg-[#17565f] text-[#f9f7f3] rounded-r flex items-center justify-center transition">
              <i className="fa-solid fa-magnifying-glass text-sm" />
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#d8d1c2]">
            <button
              onClick={() => {
                if (comics.length) setDetailComic(comics[Math.floor(Math.random() * comics.length)]);
              }}
              className="hover:text-[#e3c565] transition"
            >
              Random
            </button>
            <button
              onClick={() => setView("authors")}
              className={`transition ${view === "authors" ? "text-[#e3c565] font-semibold" : "hover:text-[#e3c565]"}`}
            >
              Authors
            </button>
            <button
              onClick={() => setView("tags")}
              className={`transition ${view === "tags" ? "text-[#e3c565] font-semibold" : "hover:text-[#e3c565]"}`}
            >
              Tags
            </button>
            <button
              onClick={() => setView("favorites")}
              className={`flex items-center gap-1.5 transition ${
                view === "favorites" ? "text-[#e3c565] font-semibold" : "hover:text-[#e3c565]"
              }`}
            >
              <i className="fa-solid fa-heart text-[#d4af37]" /> Favorites
            </button>

            {isAdmin && (
              <div className="flex items-center gap-2 pl-3 border-l border-[#242d42]">
                <button
                  onClick={openCreateModal}
                  className="bg-[#1f6f78] hover:bg-[#17565f] text-[#f9f7f3] px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <i className="fa-solid fa-plus" /> Upload Komik
                </button>
                <button
                  onClick={handleAdminLogout}
                  title="Keluar dari Mode Admin"
                  className="bg-[#1c2334] hover:bg-[#242e44] text-[#b6a88c] hover:text-white px-2.5 py-1.5 rounded text-xs border border-[#242d42]"
                >
                  <i className="fa-solid fa-right-from-bracket" />
                </button>
              </div>
            )}
          </nav>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden w-9 h-9 bg-[#1a2131] border border-[#242d42] rounded flex items-center justify-center text-[#ebe2d1]"
          >
            <i className="fa-solid fa-bars" />
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#111620] border-b border-[#1e2638] px-4 py-5 flex flex-col items-center gap-3 text-sm">
            <div className="text-sm font-bold uppercase tracking-wider text-[#f4efe6] mb-1 flex items-baseline gap-1.5">
              <span>Archive of</span>
              <span
                style={{ fontFamily: "var(--font-display), serif" }}
                className="text-[#d4af37] font-normal text-sm tracking-wider"
              >
                Alexandria
              </span>
            </div>
            <button
              onClick={() => {
                if (comics.length) setDetailComic(comics[Math.floor(Math.random() * comics.length)]);
                setMobileMenuOpen(false);
              }}
              className="w-full max-w-xs py-2 text-center text-[#ebe2d1] hover:text-white"
            >
              Random
            </button>
            <button
              onClick={() => { setView("home"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center font-semibold bg-[#1f6f78] text-[#f9f7f3]"
            >
              Koleksi
            </button>
            <button
              onClick={() => { setView("authors"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center text-[#ebe2d1] hover:bg-[#1a2131]"
            >
              Authors
            </button>
            <button
              onClick={() => { setView("tags"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center text-[#ebe2d1] hover:bg-[#1a2131]"
            >
              Tags
            </button>
            <button
              onClick={() => { setView("favorites"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center text-[#ebe2d1] hover:bg-[#1a2131]"
            >
              Favorites
            </button>

            {isAdmin && (
              <>
                <button
                  onClick={() => { openCreateModal(); setMobileMenuOpen(false); }}
                  className="w-full max-w-xs py-2.5 rounded bg-[#2a5c4b] hover:bg-[#326e5a] text-[#f4efe6] font-semibold"
                >
                  + Upload Komik Baru
                </button>
                <button
                  onClick={() => { handleAdminLogout(); setMobileMenuOpen(false); }}
                  className="w-full max-w-xs py-2 rounded bg-[#1c2334] text-[#b6a88c] text-xs"
                >
                  Keluar Mode Admin
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* MAIN */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6">
        {view !== "tags" && view !== "authors" ? (
          <>
            {view === "home" && !searchQuery.trim() && !activeTag && !activeAuthor && categoryFilter === "ALL" && (
              <section className="relative overflow-hidden mb-6 rounded border border-[#d4af37]/30 bg-gradient-to-b from-[#16203a] to-[#0e1424] px-4 py-8 sm:py-10 text-center">
                <div className="text-[#d4af37] text-[10px] sm:text-xs tracking-[0.35em] uppercase mb-2">
                  Bayt al-Hikmah &middot; Mouseion
                </div>
                <h1
                  style={{ fontFamily: "var(--font-display), serif" }}
                  className="text-2xl sm:text-4xl font-bold text-[#f3e7c9] tracking-wide"
                >
                  Archive of Alexandria
                </h1>
                <div className="flex items-center justify-center gap-3 my-3 text-[#d4af37]">
                  <span className="h-px w-12 sm:w-20 bg-[#d4af37]/50" />
                  <i className="fa-solid fa-scroll" />
                  <span className="h-px w-12 sm:w-20 bg-[#d4af37]/50" />
                </div>
                <p className="max-w-xl mx-auto text-xs sm:text-sm text-[#c9bd9f] leading-relaxed">
                  Himpunan kisah dari timur dan barat, dijaga seperti gulungan di Perpustakaan Alexandria
                  dan naskah di Rumah Kebijaksanaan Baghdad.
                </p>
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#1d2435]">
              <div className="flex items-center gap-2 flex-wrap">
                {["ALL", "Manga", "Manhwa", "Manhua"].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded text-xs font-semibold transition ${
                      categoryFilter === cat
                        ? "bg-[#1f6f78] text-[#f9f7f3]"
                        : "bg-[#171d2b] text-[#c9bfab] hover:bg-[#1e2638]"
                    }`}
                  >
                    {cat === "ALL" ? "Semua" : cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {activeAuthor && (
                  <div className="flex items-center gap-2 text-xs bg-[#171d2b] border border-[#242d42] px-3 py-1 rounded">
                    <span className="text-[#ebe2d1]">
                      <i className="fa-solid fa-pen-nib text-[#ecd283] mr-1" /> Author: {activeAuthor}
                    </span>
                    <button onClick={() => setActiveAuthor(null)} className="text-[#e3c565] font-bold">
                      Reset
                    </button>
                  </div>
                )}

                {activeTag && (
                  <div className="flex items-center gap-2 text-xs bg-[#171d2b] border border-[#242d42] px-3 py-1 rounded">
                    <span className="text-[#ebe2d1]">Tag: {activeTag}</span>
                    <button onClick={() => setActiveTag(null)} className="text-[#e3c565] font-bold">
                      Reset
                    </button>
                  </div>
                )}
              </div>

              <div className="text-xs text-[#b6a88c]">
                Total: <span className="text-[#f4efe6] font-bold">{filteredComics.length}</span> judul
              </div>
            </div>

            {loading ? (
              <div className="text-center py-20 text-[#b6a88c] text-sm">Memuat koleksi...</div>
            ) : filteredComics.length === 0 ? (
              <div className="text-center py-20 text-[#b6a88c] text-sm">
                {view === "favorites"
                  ? "Belum ada komik yang ditandai sebagai favorit."
                  : "Belum ada komik dalam daftar ini."}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                {filteredComics.map((c) => (
                  <div
                    key={c._id}
                    onClick={() => setDetailComic(c)}
                    className="group bg-[#141925] border border-[#1e2638] hover:border-[#d4af37]/80 rounded overflow-hidden cursor-pointer flex flex-col transition"
                  >
                    <div className="relative aspect-[2/3] bg-[#0f131d] overflow-hidden">
                      <img
                        src={c.coverUrl}
                        alt={c.title}
                        className="w-full h-full object-cover brightness-95 group-hover:brightness-100 group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-2 left-2 bg-[#0e1119]/85 text-[#ecd283] font-mono text-[11px] font-bold px-2 py-0.5 rounded border border-[#242d42]">
                        #{c.code}
                      </span>
                      <span className="absolute top-2 right-2 bg-[#1f6f78]/90 text-[#f9f7f3] text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                        {c.category}
                      </span>
                      {isComicFavorited(c._id) && (
                        <span className="absolute bottom-2 right-2 bg-[#0e1119]/80 text-[#d4af37] w-6 h-6 rounded-full flex items-center justify-center text-xs">
                          <i className="fa-solid fa-heart" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-xs sm:text-sm font-semibold text-[#efe8db] group-hover:text-[#ecd283] line-clamp-2 mb-1 leading-snug">
                          {c.title}
                        </h3>
                        {c.authors && c.authors.length > 0 && (
                          <p className="text-[11px] text-[#b6a88c] truncate mb-1.5">
                            <i className="fa-solid fa-pen-nib text-[9px] mr-1 text-[#d4af37]" />
                            {c.authors.join(", ")}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {c.tags.slice(0, 3).map((t) => (
                          <span key={t} className="text-[10px] bg-[#1b2232] text-[#b9ac91] px-1.5 py-0.5 rounded">
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : view === "tags" ? (
          <div>
            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#f4efe6] mb-4">Tags</h1>
              <div className="inline-flex rounded overflow-hidden border border-[#242d42]">
                <button
                  onClick={() => setTagSort("popular")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    tagSort === "popular" ? "bg-[#1d2537] text-[#f4efe6]" : "bg-[#131722] text-[#ac9d7e]"
                  }`}
                >
                  Popular
                </button>
                <button
                  onClick={() => setTagSort("az")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    tagSort === "az" ? "bg-[#1d2537] text-[#f4efe6]" : "bg-[#131722] text-[#ac9d7e]"
                  }`}
                >
                  A-Z
                </button>
              </div>
            </div>

            {tagSort === "az" && (
              <div className="flex flex-wrap justify-center gap-2 mb-6 text-xs font-bold text-[#b6a88c]">
                {["ALL", "#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")].map((l) => (
                  <button
                    key={l}
                    onClick={() => setSelectedLetter(l)}
                    className={`px-2 py-0.5 rounded transition ${
                      selectedLetter === l ? "bg-[#1f6f78] text-[#f9f7f3]" : "hover:text-[#f4efe6]"
                    }`}
                  >
                    {l === "ALL" ? "Semua" : l}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
              {tagStats.map(([name, count]) => (
                <button
                  key={name}
                  onClick={() => { setActiveTag(name); setView("home"); }}
                  className="flex items-center justify-between bg-[#171d2b] hover:bg-[#1e2638] border border-[#1f283a] rounded overflow-hidden text-left transition"
                >
                  <span className="px-3 py-1.5 text-xs sm:text-sm text-[#ebe2d1] font-medium truncate">{name}</span>
                  <span className="px-2.5 py-1.5 bg-[#111620] text-[#b6a88c] text-xs font-mono border-l border-[#1f283a]">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#f4efe6] mb-4">Authors</h1>
              <div className="inline-flex rounded overflow-hidden border border-[#242d42]">
                <button
                  onClick={() => setAuthorSort("popular")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    authorSort === "popular" ? "bg-[#1d2537] text-[#f4efe6]" : "bg-[#131722] text-[#ac9d7e]"
                  }`}
                >
                  Popular
                </button>
                <button
                  onClick={() => setAuthorSort("az")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    authorSort === "az" ? "bg-[#1d2537] text-[#f4efe6]" : "bg-[#131722] text-[#ac9d7e]"
                  }`}
                >
                  A-Z
                </button>
              </div>
            </div>

            {authorSort === "az" && (
              <div className="flex flex-wrap justify-center gap-2 mb-6 text-xs font-bold text-[#b6a88c]">
                {["ALL", "#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")].map((l) => (
                  <button
                    key={l}
                    onClick={() => setSelectedAuthorLetter(l)}
                    className={`px-2 py-0.5 rounded transition ${
                      selectedAuthorLetter === l ? "bg-[#1f6f78] text-[#f9f7f3]" : "hover:text-[#f4efe6]"
                    }`}
                  >
                    {l === "ALL" ? "Semua" : l}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
              {authorStats.map(([name, count]) => (
                <button
                  key={name}
                  onClick={() => { setActiveAuthor(name); setView("home"); }}
                  className="flex items-center justify-between bg-[#171d2b] hover:bg-[#1e2638] border border-[#1f283a] rounded overflow-hidden text-left transition"
                >
                  <span className="px-3 py-1.5 text-xs sm:text-sm text-[#ebe2d1] font-medium truncate">{name}</span>
                  <span className="px-2.5 py-1.5 bg-[#111620] text-[#b6a88c] text-xs font-mono border-l border-[#1f283a]">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#1a2131] bg-[#0f131d] py-4 px-3 sm:px-6 text-xs text-[#897c64]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span>Archive of Alexandria &copy; 2026</span>
          {isAdmin ? (
            <span className="text-emerald-400/90 font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Admin Aktif
            </span>
          ) : (
            <button
              onClick={() => {
                setLoginError("");
                setLoginModalOpen(true);
              }}
              title="Masuk sebagai Admin"
              className="text-[#6b604e] hover:text-[#b6a88c] transition p-1"
            >
              <i className="fa-solid fa-lock text-[11px]" />
            </button>
          )}
        </div>
      </footer>

      {/* MODAL LOGIN ADMIN */}
      {loginModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#080a0f]/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#141925] border border-[#21293d] rounded-lg max-w-sm w-full overflow-hidden">
            <div className="flex justify-between items-center px-4 py-3 bg-[#10141e] border-b border-[#1e2638]">
              <h3 className="font-bold text-[#f4efe6] text-sm flex items-center gap-2">
                <i className="fa-solid fa-shield-halved text-[#d4af37]" /> Verifikasi Admin
              </h3>
              <button onClick={() => setLoginModalOpen(false)} className="text-[#b6a88c] hover:text-white text-lg px-1">
                &times;
              </button>
            </div>
            <form onSubmit={handleAdminLogin} className="p-4 space-y-3 text-sm">
              <div>
                <label className="block text-xs text-[#bdb199] mb-1">Masukkan Password Admin</label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  required
                  autoFocus
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-[#1a2131] border border-[#242d42] rounded text-[#f4efe6] focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              {loginError && <p className="text-xs text-rose-400">{loginError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(false)}
                  className="px-3.5 py-1.5 rounded bg-[#1c2334] text-xs text-[#c9bfab]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={verifyingLogin}
                  className="px-4 py-1.5 rounded bg-[#1f6f78] hover:bg-[#17565f] text-xs text-white font-semibold disabled:opacity-50"
                >
                  {verifyingLogin ? "Memeriksa..." : "Masuk Admin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETAIL */}
      {detailComic && (
        <div className="fixed inset-0 z-50 bg-[#080a0f]/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-[#141925] border border-[#21293d] rounded-lg max-w-3xl w-full overflow-hidden my-auto">
            <div className="flex justify-between items-center px-4 py-3 bg-[#10141e] border-b border-[#1e2638]">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(detailComic.code);
                  alert(`Kode ${detailComic.code} disalin!`);
                }}
                className="bg-[#1b2232] text-[#ecd283] font-mono font-bold text-xs px-2.5 py-1 rounded border border-[#242d42]"
              >
                #{detailComic.code} <i className="fa-regular fa-copy ml-1" />
              </button>
              <button onClick={() => setDetailComic(null)} className="text-[#b6a88c] hover:text-[#f4efe6] text-lg px-2">
                &times;
              </button>
            </div>
            <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
              <img
                src={detailComic.coverUrl}
                alt={detailComic.title}
                className="w-full aspect-[2/3] object-cover rounded border border-[#242d42] brightness-95"
              />
              <div className="sm:col-span-2 flex flex-col justify-between">
                <div>
                  <span className="inline-block text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-[#1f6f78]/20 text-[#ecd283] mb-2">
                    {detailComic.category}
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-[#f4efe6] mb-2 leading-snug">{detailComic.title}</h2>
                  <p className="text-xs sm:text-sm text-[#ccc3b0] leading-relaxed mb-4">
                    {detailComic.synopsis || "Belum ada sinopsis."}
                  </p>

                  {detailComic.authors && detailComic.authors.length > 0 && (
                    <div className="mb-3">
                      <span className="text-[11px] text-[#ac9d7e] font-semibold uppercase tracking-wider block mb-1">
                        Authors:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {detailComic.authors.map((a) => (
                          <button
                            key={a}
                            onClick={() => { setDetailComic(null); setActiveAuthor(a); setView("home"); }}
                            className="px-2.5 py-0.5 rounded bg-[#1b2232] hover:bg-[#1f6f78] text-[#ecd283] hover:text-white border border-[#242d42] text-xs font-medium transition"
                          >
                            <i className="fa-solid fa-pen-nib text-[10px] mr-1" /> {a}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mb-4">
                    <span className="text-[11px] text-[#ac9d7e] font-semibold uppercase tracking-wider block mb-1">
                      Tags:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {detailComic.tags.map((t) => (
                        <button
                          key={t}
                          onClick={() => { setDetailComic(null); setActiveTag(t); setView("home"); }}
                          className="px-2 py-0.5 rounded bg-[#1b2232] hover:bg-[#1f6f78] text-[#e0dace] hover:text-white text-xs transition"
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1e2638] flex flex-wrap gap-2">
                  <button
                    onClick={() => openReader(detailComic)}
                    className="flex-1 bg-[#1f6f78] hover:bg-[#17565f] text-[#f9f7f3] font-semibold text-xs sm:text-sm py-2.5 px-4 rounded transition"
                  >
                    <i className="fa-solid fa-book-open mr-1.5" /> Baca Sekarang
                  </button>
                  <button
                    onClick={() => handleToggleFavorite(detailComic)}
                    title="Simpan ke Favorit"
                    className={`px-3.5 py-2.5 rounded text-xs sm:text-sm transition ${
                      isComicFavorited(detailComic._id) ? "bg-[#1f6f78] text-white" : "bg-[#1b2232] text-[#d8d1c2]"
                    }`}
                  >
                    <i className="fa-solid fa-heart" />
                  </button>

                  {isAdmin && (
                    <>
                      <button
                        onClick={() => openEditModal(detailComic)}
                        className="bg-amber-500/15 text-amber-300 border border-amber-500/30 px-3.5 py-2.5 rounded text-xs sm:text-sm"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteComic(detailComic._id)}
                        className="bg-rose-500/15 text-rose-300 border border-rose-500/30 px-3.5 py-2.5 rounded text-xs sm:text-sm"
                      >
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ADMIN FORM */}
      {isAdmin && formOpen && (
        <div className="fixed inset-0 z-50 bg-[#080a0f]/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-[#141925] border border-[#21293d] rounded-lg max-w-2xl w-full overflow-hidden my-auto">
            <div className="flex justify-between items-center px-4 py-3 bg-[#10141e] border-b border-[#1e2638]">
              <h3 className="font-bold text-[#f4efe6] text-sm sm:text-base flex items-baseline gap-1.5">
                <span>{editingComic ? "Edit Komik — Archive of" : "Tambah Komik Baru — Archive of"}</span>
                <span
                  style={{ fontFamily: "var(--font-display), serif" }}
                  className="text-[#d4af37] font-normal tracking-wider"
                >
                  Alexandria
                </span>
              </h3>
              <button onClick={() => setFormOpen(false)} className="text-[#b6a88c] hover:text-[#f4efe6] text-lg px-2">
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveComic} className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
              {!editingComic && (
                <div className="p-3 rounded border border-dashed border-[#29334b] bg-[#0f131d]">
                  <label className="block text-[#ebe2d1] font-semibold mb-1.5">
                    Upload File Komik (.cbz / .zip) - Disimpan di MongoDB (maks. 50 MB)
                  </label>
                  <div className="border border-[#242d42] bg-[#1a2131] rounded p-1.5">
                    <input
                      type="file"
                      accept=".cbz,.zip"
                      onChange={handleComicFileChange}
                      className="block w-full text-xs text-[#c9bfab] file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-[#1f6f78] hover:file:bg-[#17565f] file:text-[#f9f7f3] file:font-medium cursor-pointer"
                    />
                  </div>
                  <p className="text-[11px] text-[#b6a88c] mt-1.5">{uploadNote}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#bdb199] mb-1">Kode 6 Digit</label>
                  <div className="flex">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={6}
                      required
                      className="w-full px-3 py-2 bg-[#1a2131] border border-[#242d42] rounded-l text-[#f4efe6] font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setCode(generateCode())}
                      className="px-2.5 bg-[#222b3f] border-y border-r border-[#242d42] rounded-r text-[#ebe2d1]"
                    >
                      <i className="fa-solid fa-dice" />
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[#bdb199] mb-1">Judul Komik *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[#1a2131] border border-[#242d42] rounded text-[#f4efe6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#bdb199] mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3 py-2 bg-[#1a2131] border border-[#242d42] rounded text-[#f4efe6]"
                  >
                    <option value="Manga">Manga (Jepang - RTL)</option>
                    <option value="Manhwa">Manhwa (Korea - Webtoon)</option>
                    <option value="Manhua">Manhua (China - Webtoon)</option>
                  </select>
                </div>
                {!editingComic && (
                  <div>
                    <label className="block text-[#bdb199] mb-1">Cover Gambar</label>
                    <div className="border border-[#242d42] bg-[#1a2131] rounded p-1">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCoverChange}
                        className="block w-full text-xs text-[#c9bfab] file:mr-2.5 file:py-1.5 file:px-3 file:rounded file:border file:border-[#2e3a56] file:bg-[#222b3f] hover:file:bg-[#29334c] file:text-[#f4efe6] file:font-medium cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* AUTHORS */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-[#bdb199]">
                    Pilih Author (klik nama untuk memilih, klik <span className="text-rose-400">×</span> untuk menghapus)
                  </label>
                  {!showAddAuthor ? (
                    <button
                      type="button"
                      onClick={() => setShowAddAuthor(true)}
                      className="px-2.5 py-1 rounded bg-[#1a2131] hover:bg-[#212a3e] border border-[#242d42] text-xs text-[#ecd283] font-semibold flex items-center gap-1"
                    >
                      <i className="fa-solid fa-plus text-[10px]" /> tambahkan author
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newAuthorName}
                        onChange={(e) => setNewAuthorName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddNewAuthor();
                          }
                        }}
                        placeholder="Nama author baru..."
                        className="px-2.5 py-1 bg-[#1a2131] border border-[#2d3853] rounded text-xs text-[#f4efe6] w-36"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewAuthor}
                        className="px-2.5 py-1 rounded bg-[#1f6f78] text-[#f9f7f3] text-xs font-semibold"
                      >
                        Tambah
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddAuthor(false)}
                        className="px-2 py-1 rounded bg-[#1d2537] text-[#b6a88c] text-xs"
                      >
                        &times;
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-2.5 bg-[#0f131d] border border-[#1f283a] rounded max-h-28 overflow-y-auto flex flex-wrap gap-1.5">
                  {allAuthors.map((a) => {
                    const active = selectedAuthors.includes(a);
                    return (
                      <div
                        key={a}
                        className={`inline-flex items-center rounded text-xs font-medium border transition overflow-hidden ${
                          active
                            ? "bg-[#1f6f78] text-[#f9f7f3] border-[#d4af37]"
                            : "bg-[#191f2e] hover:bg-[#21293c] text-[#d8d1c2] border-[#222b40]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleAuthorSelection(a)}
                          className="pl-2.5 pr-1.5 py-1 flex items-center gap-1.5"
                        >
                          {active && <i className="fa-solid fa-check text-[10px]" />}
                          <span>{a}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveAuthor(a);
                          }}
                          title={`Hapus author "${a}"`}
                          className={`px-1.5 py-1 text-[11px] leading-none transition ${
                            active
                              ? "text-white/80 hover:text-white hover:bg-black/20"
                              : "text-[#988970] hover:text-rose-400 hover:bg-rose-500/15"
                          }`}
                        >
                          &times;
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TAGS */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-[#bdb199]">
                    Pilih Tags / Genre (klik nama untuk memilih, klik <span className="text-rose-400">×</span> untuk menghapus)
                  </label>
                  {!showAddGenre ? (
                    <button
                      type="button"
                      onClick={() => setShowAddGenre(true)}
                      className="px-2.5 py-1 rounded bg-[#1a2131] hover:bg-[#212a3e] border border-[#242d42] text-xs text-[#ecd283] font-semibold flex items-center gap-1"
                    >
                      <i className="fa-solid fa-plus text-[10px]" /> tambahkan genre
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newGenreName}
                        onChange={(e) => setNewGenreName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddNewGenre();
                          }
                        }}
                        placeholder="Nama genre baru..."
                        className="px-2.5 py-1 bg-[#1a2131] border border-[#2d3853] rounded text-xs text-[#f4efe6] w-36"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewGenre}
                        className="px-2.5 py-1 rounded bg-[#1f6f78] text-[#f9f7f3] text-xs font-semibold"
                      >
                        Tambah
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddGenre(false)}
                        className="px-2 py-1 rounded bg-[#1d2537] text-[#b6a88c] text-xs"
                      >
                        &times;
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-2.5 bg-[#0f131d] border border-[#1f283a] rounded max-h-36 overflow-y-auto flex flex-wrap gap-1.5">
                  {allGenres.map((g) => {
                    const active = selectedTags.includes(g);
                    return (
                      <div
                        key={g}
                        className={`inline-flex items-center rounded text-xs font-medium border transition overflow-hidden ${
                          active
                            ? "bg-[#1f6f78] text-[#f9f7f3] border-[#d4af37]"
                            : "bg-[#191f2e] hover:bg-[#21293c] text-[#d8d1c2] border-[#222b40]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleTagSelection(g)}
                          className="pl-2.5 pr-1.5 py-1 flex items-center gap-1.5"
                        >
                          {active && <i className="fa-solid fa-check text-[10px]" />}
                          <span>{g}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveGenre(g);
                          }}
                          title={`Hapus genre "${g}"`}
                          className={`px-1.5 py-1 text-[11px] leading-none transition ${
                            active
                              ? "text-white/80 hover:text-white hover:bg-black/20"
                              : "text-[#988970] hover:text-rose-400 hover:bg-rose-500/15"
                          }`}
                        >
                          &times;
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[#bdb199] mb-1">Sinopsis</label>
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  className="w-full px-3 py-2 bg-[#1a2131] border border-[#242d42] rounded text-[#f4efe6]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#1e2638]">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded bg-[#1c2334] text-[#c9bfab]">
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded bg-[#1f6f78] hover:bg-[#17565f] text-[#f9f7f3] font-semibold disabled:opacity-50"
                >
                  {saving ? "Mengunggah & Menyimpan..." : "Simpan Komik"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL READER */}
      {readerOpen && (
        <div className="fixed inset-0 z-50 bg-[#0a0d13] flex flex-col">
          <div className="h-12 bg-[#111620] border-b border-[#1d2435] px-3 sm:px-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={() => setReaderOpen(false)} className="text-[#d8d1c2] hover:text-white text-sm shrink-0">
                <i className="fa-solid fa-arrow-left mr-1" /> Kembali
              </button>
              <span className="text-xs sm:text-sm font-semibold text-[#f4efe6] truncate">{readerTitle}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className="hidden sm:flex items-center gap-1.5 bg-[#191f2e] px-2.5 py-1 rounded border border-[#222b40]"
                title="Redupkan cahaya gambar saat membaca di ruang gelap"
              >
                <i className="fa-solid fa-moon text-[11px] text-[#ecd283]" />
                <input
                  type="range"
                  min={65}
                  max={100}
                  value={readerDimmer}
                  onChange={(e) => setReaderDimmer(Number(e.target.value))}
                  className="w-16 accent-[#d4af37] cursor-pointer"
                />
                <span className="text-[10px] text-[#b6a88c] font-mono w-7">{readerDimmer}%</span>
              </div>

              <button
                onClick={() => setReaderMode(readerMode === "webtoon" ? "rtl" : "webtoon")}
                className="px-2.5 py-1 rounded bg-[#1a2131] border border-[#242d42] text-xs text-[#ebe2d1]"
              >
                {readerMode === "webtoon" ? "Webtoon" : "Manga (RTL)"}
              </button>
              <span className="text-xs text-[#b6a88c] font-mono">
                {readerMode === "webtoon" ? `${readerPages.length} Hal` : `${pageIdx + 1}/${readerPages.length}`}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col items-center p-2 sm:p-4 bg-[#0a0d13]">
            {readerMode === "webtoon" ? (
              readerPages.map((src, idx) => (
                <img
                  key={idx}
                  src={src}
                  alt={`Hal ${idx + 1}`}
                  style={{ filter: `brightness(${readerDimmer}%)` }}
                  className="max-w-2xl w-full block transition-[filter] duration-150"
                />
              ))
            ) : (
              <img
                src={readerPages[pageIdx]}
                alt={`Hal ${pageIdx + 1}`}
                style={{ filter: `brightness(${readerDimmer}%)` }}
                onClick={() => pageIdx < readerPages.length - 1 && setPageIdx(pageIdx + 1)}
                className="max-h-[82vh] w-auto object-contain cursor-pointer transition-[filter] duration-150"
              />
            )}
          </div>

          {readerMode === "rtl" && (
            <div className="h-12 bg-[#111620] border-t border-[#1d2435] px-4 flex items-center justify-center gap-6">
              <button
                onClick={() => pageIdx < readerPages.length - 1 && setPageIdx(pageIdx + 1)}
                className="px-4 py-1.5 bg-[#1a2131] hover:bg-[#1f6f78] text-[#f4efe6] rounded text-xs font-semibold transition"
              >
                <i className="fa-solid fa-chevron-left mr-1" /> Halaman Berikutnya (RTL)
              </button>
              <button
                onClick={() => pageIdx > 0 && setPageIdx(pageIdx - 1)}
                className="px-4 py-1.5 bg-[#1a2131] text-[#f4efe6] rounded text-xs font-semibold"
              >
                Sebelumnya <i className="fa-solid fa-chevron-right ml-1" />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}