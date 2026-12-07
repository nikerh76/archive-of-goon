"use client";

import React, { useState, useEffect, useMemo } from "react";
import JSZip from "jszip";

interface ComicItem {
  _id: string;
  code: string;
  title: string;
  category: "Manga" | "Manhwa" | "Manhua";
  synopsis: string;
  authors?: string[];
  tags: string[];
  coverUrl: string;
  comicFileUrl?: string;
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
  const [coverBase64, setCoverBase64] = useState("");
  const [coverMime, setCoverMime] = useState("image/jpeg");
  const [comicBase64, setComicBase64] = useState("");
  const [comicFileName, setComicFileName] = useState("");
  const [comicMime, setComicMime] = useState("application/zip");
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
    setCoverBase64("");
    setComicBase64("");
    setComicFileName("");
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
    setCoverBase64("");
    setComicBase64("");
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

  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = reader.result as string;
        resolve(res.split(",")[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function handleCoverChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverMime(file.type || "image/jpeg");
    const b64 = await fileToBase64(file);
    setCoverBase64(b64);
  }

  async function handleComicFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setComicFileName(file.name);
    setComicMime(file.type || "application/zip");
    setUploadNote(`Memproses ${file.name}...`);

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

    const b64 = await fileToBase64(file);
    setComicBase64(b64);
    setUploadNote(`Siap diunggah ke Google Drive: ${file.name}`);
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
        const gasUrl = process.env.NEXT_PUBLIC_GAS_WEBAPP_URL;
        let coverUrl = "";
        let coverDriveId = "";
        let comicFileUrl = "";
        let comicDriveId = "";

        // 1. Upload Cover langsung ke Google Drive (Bypass Vercel 4.5MB limit)
        if (coverBase64) {
          if (!gasUrl) throw new Error("NEXT_PUBLIC_GAS_WEBAPP_URL belum diatur.");
          setUploadNote("Mengunggah cover ke Google Drive...");
          const resCover = await fetch(gasUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "upload",
              category: "Covers",
              fileName: `${code}_cover.jpg`,
              mimeType: coverMime || "image/jpeg",
              base64Data: coverBase64,
            }),
          });
          const dataCover = await resCover.json();
          if (!dataCover.success) throw new Error(dataCover.error || "Gagal unggah cover ke Drive.");
          coverUrl = dataCover.viewUrl;
          coverDriveId = dataCover.fileId;
        }

        // 2. Upload .cbz/.zip ukuran besar langsung ke Google Drive
        if (comicBase64) {
          if (!gasUrl) throw new Error("NEXT_PUBLIC_GAS_WEBAPP_URL belum diatur.");
          setUploadNote(`Mengunggah ${comicFileName} ke Google Drive (mohon tunggu)...`);
          const resComic = await fetch(gasUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "upload",
              category,
              fileName: `${code}_${comicFileName || "comic.cbz"}`,
              mimeType: comicMime || "application/zip",
              base64Data: comicBase64,
            }),
          });
          const dataComic = await resComic.json();
          if (!dataComic.success) throw new Error(dataComic.error || "Gagal unggah file komik ke Drive.");
          comicFileUrl = dataComic.downloadUrl;
          comicDriveId = dataComic.fileId;
        }

        // 3. Simpan URL & metadata ringan ke MongoDB via Vercel API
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
            coverDriveId,
            comicFileUrl,
            comicDriveId,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Gagal menyimpan metadata komik.");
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
    if (!confirm("Hapus komik ini dari MongoDB dan Google Drive?")) return;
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

    if (c.comicFileUrl) {
      try {
        const res = await fetch(c.comicFileUrl);
        const blob = await res.blob();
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
      } catch (err) {
        console.error("Gagal mengekstrak arsip komik:", err);
      }
    }
  }

  return (
    <>
      {/* NAVBAR */}
      <header className="bg-[#18181d] border-b border-[#27272f] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button onClick={() => setView("home")} className="flex items-center gap-1.5 shrink-0 group">
            <span className="font-bold text-[#eaeaf0] tracking-wide text-sm sm:text-base uppercase flex items-baseline gap-1.5">
              <span>Archive of</span>
              <span
                style={{ fontFamily: "var(--font-slimy), cursive" }}
                className="text-[#c93b5b] group-hover:text-[#e05876] text-sm sm:text-base font-normal tracking-wider drop-shadow-[0_2px_6px_rgba(201,59,91,0.45)] transition"
              >
                Goon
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
              className="w-full h-9 px-3 bg-[#222229] text-[#eaeaf0] placeholder-[#858594] text-sm rounded-l border border-[#2e2e38] focus:outline-none focus:border-[#c93b5b]"
            />
            <button className="h-9 px-4 bg-[#c93b5b] hover:bg-[#b3304d] text-[#f5f5f7] rounded-r flex items-center justify-center transition">
              <i className="fa-solid fa-magnifying-glass text-sm" />
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#c8c8d2]">
            <button
              onClick={() => {
                if (comics.length) setDetailComic(comics[Math.floor(Math.random() * comics.length)]);
              }}
              className="hover:text-[#e05876] transition"
            >
              Random
            </button>
            <button
              onClick={() => setView("authors")}
              className={`transition ${view === "authors" ? "text-[#e05876] font-semibold" : "hover:text-[#e05876]"}`}
            >
              Authors
            </button>
            <button
              onClick={() => setView("tags")}
              className={`transition ${view === "tags" ? "text-[#e05876] font-semibold" : "hover:text-[#e05876]"}`}
            >
              Tags
            </button>
            <button
              onClick={() => setView("favorites")}
              className={`flex items-center gap-1.5 transition ${
                view === "favorites" ? "text-[#e05876] font-semibold" : "hover:text-[#e05876]"
              }`}
            >
              <i className="fa-solid fa-heart text-[#c93b5b]" /> Favorites
            </button>

            {isAdmin && (
              <div className="flex items-center gap-2 pl-3 border-l border-[#2e2e38]">
                <button
                  onClick={openCreateModal}
                  className="bg-[#c93b5b] hover:bg-[#b3304d] text-[#f5f5f7] px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <i className="fa-solid fa-plus" /> Upload Komik
                </button>
                <button
                  onClick={handleAdminLogout}
                  title="Keluar dari Mode Admin"
                  className="bg-[#24242c] hover:bg-[#2f2f39] text-[#9a9aa8] hover:text-white px-2.5 py-1.5 rounded text-xs border border-[#2e2e38]"
                >
                  <i className="fa-solid fa-right-from-bracket" />
                </button>
              </div>
            )}
          </nav>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden w-9 h-9 bg-[#222229] border border-[#2e2e38] rounded flex items-center justify-center text-[#dcdce0]"
          >
            <i className="fa-solid fa-bars" />
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#16161b] border-b border-[#27272f] px-4 py-5 flex flex-col items-center gap-3 text-sm">
            <div className="text-sm font-bold uppercase tracking-wider text-[#eaeaf0] mb-1 flex items-baseline gap-1.5">
              <span>Archive of</span>
              <span
                style={{ fontFamily: "var(--font-slimy), cursive" }}
                className="text-[#c93b5b] font-normal text-sm tracking-wider"
              >
                Goon
              </span>
            </div>
            <button
              onClick={() => {
                if (comics.length) setDetailComic(comics[Math.floor(Math.random() * comics.length)]);
                setMobileMenuOpen(false);
              }}
              className="w-full max-w-xs py-2 text-center text-[#dcdce0] hover:text-white"
            >
              Random
            </button>
            <button
              onClick={() => { setView("home"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center font-semibold bg-[#c93b5b] text-[#f5f5f7]"
            >
              Koleksi
            </button>
            <button
              onClick={() => { setView("authors"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center text-[#dcdce0] hover:bg-[#222229]"
            >
              Authors
            </button>
            <button
              onClick={() => { setView("tags"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center text-[#dcdce0] hover:bg-[#222229]"
            >
              Tags
            </button>
            <button
              onClick={() => { setView("favorites"); setMobileMenuOpen(false); }}
              className="w-full max-w-xs py-2.5 rounded text-center text-[#dcdce0] hover:bg-[#222229]"
            >
              Favorites
            </button>

            {isAdmin && (
              <>
                <button
                  onClick={() => { openCreateModal(); setMobileMenuOpen(false); }}
                  className="w-full max-w-xs py-2.5 rounded bg-[#2a5c4b] hover:bg-[#326e5a] text-[#e6f4ef] font-semibold"
                >
                  + Upload Komik Baru
                </button>
                <button
                  onClick={() => { handleAdminLogout(); setMobileMenuOpen(false); }}
                  className="w-full max-w-xs py-2 rounded bg-[#24242c] text-[#9a9aa8] text-xs"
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
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#25252d]">
              <div className="flex items-center gap-2 flex-wrap">
                {["ALL", "Manga", "Manhwa", "Manhua"].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded text-xs font-semibold transition ${
                      categoryFilter === cat
                        ? "bg-[#c93b5b] text-[#f5f5f7]"
                        : "bg-[#1e1e24] text-[#b4b4c0] hover:bg-[#27272f]"
                    }`}
                  >
                    {cat === "ALL" ? "Semua" : cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {activeAuthor && (
                  <div className="flex items-center gap-2 text-xs bg-[#1e1e24] border border-[#2e2e38] px-3 py-1 rounded">
                    <span className="text-[#dcdce0]">
                      <i className="fa-solid fa-pen-nib text-[#e86b86] mr-1" /> Author: {activeAuthor}
                    </span>
                    <button onClick={() => setActiveAuthor(null)} className="text-[#e05876] font-bold">
                      Reset
                    </button>
                  </div>
                )}

                {activeTag && (
                  <div className="flex items-center gap-2 text-xs bg-[#1e1e24] border border-[#2e2e38] px-3 py-1 rounded">
                    <span className="text-[#dcdce0]">Tag: {activeTag}</span>
                    <button onClick={() => setActiveTag(null)} className="text-[#e05876] font-bold">
                      Reset
                    </button>
                  </div>
                )}
              </div>

              <div className="text-xs text-[#9a9aa8]">
                Total: <span className="text-[#eaeaf0] font-bold">{filteredComics.length}</span> judul
              </div>
            </div>

            {loading ? (
              <div className="text-center py-20 text-[#9a9aa8] text-sm">Memuat koleksi...</div>
            ) : filteredComics.length === 0 ? (
              <div className="text-center py-20 text-[#9a9aa8] text-sm">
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
                    className="group bg-[#1a1a1f] border border-[#27272f] hover:border-[#c93b5b]/80 rounded overflow-hidden cursor-pointer flex flex-col transition"
                  >
                    <div className="relative aspect-[2/3] bg-[#141418] overflow-hidden">
                      <img
                        src={c.coverUrl}
                        alt={c.title}
                        className="w-full h-full object-cover brightness-95 group-hover:brightness-100 group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-2 left-2 bg-[#121215]/85 text-[#e86b86] font-mono text-[11px] font-bold px-2 py-0.5 rounded border border-[#2e2e38]">
                        #{c.code}
                      </span>
                      <span className="absolute top-2 right-2 bg-[#c93b5b]/90 text-[#f5f5f7] text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                        {c.category}
                      </span>
                      {isComicFavorited(c._id) && (
                        <span className="absolute bottom-2 right-2 bg-[#121215]/80 text-[#c93b5b] w-6 h-6 rounded-full flex items-center justify-center text-xs">
                          <i className="fa-solid fa-heart" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-xs sm:text-sm font-semibold text-[#e2e2e8] group-hover:text-[#e86b86] line-clamp-2 mb-1 leading-snug">
                          {c.title}
                        </h3>
                        {c.authors && c.authors.length > 0 && (
                          <p className="text-[11px] text-[#9a9aa8] truncate mb-1.5">
                            <i className="fa-solid fa-pen-nib text-[9px] mr-1 text-[#c93b5b]" />
                            {c.authors.join(", ")}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {c.tags.slice(0, 3).map((t) => (
                          <span key={t} className="text-[10px] bg-[#23232a] text-[#9e9eac] px-1.5 py-0.5 rounded">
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
              <h1 className="text-2xl sm:text-3xl font-bold text-[#eaeaf0] mb-4">Tags</h1>
              <div className="inline-flex rounded overflow-hidden border border-[#2e2e38]">
                <button
                  onClick={() => setTagSort("popular")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    tagSort === "popular" ? "bg-[#26262e] text-[#eaeaf0]" : "bg-[#18181d] text-[#8e8e9c]"
                  }`}
                >
                  Popular
                </button>
                <button
                  onClick={() => setTagSort("az")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    tagSort === "az" ? "bg-[#26262e] text-[#eaeaf0]" : "bg-[#18181d] text-[#8e8e9c]"
                  }`}
                >
                  A-Z
                </button>
              </div>
            </div>

            {tagSort === "az" && (
              <div className="flex flex-wrap justify-center gap-2 mb-6 text-xs font-bold text-[#9a9aa8]">
                {["ALL", "#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")].map((l) => (
                  <button
                    key={l}
                    onClick={() => setSelectedLetter(l)}
                    className={`px-2 py-0.5 rounded transition ${
                      selectedLetter === l ? "bg-[#c93b5b] text-[#f5f5f7]" : "hover:text-[#eaeaf0]"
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
                  className="flex items-center justify-between bg-[#1e1e24] hover:bg-[#27272f] border border-[#282832] rounded overflow-hidden text-left transition"
                >
                  <span className="px-3 py-1.5 text-xs sm:text-sm text-[#dcdce0] font-medium truncate">{name}</span>
                  <span className="px-2.5 py-1.5 bg-[#16161b] text-[#9a9aa8] text-xs font-mono border-l border-[#282832]">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#eaeaf0] mb-4">Authors</h1>
              <div className="inline-flex rounded overflow-hidden border border-[#2e2e38]">
                <button
                  onClick={() => setAuthorSort("popular")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    authorSort === "popular" ? "bg-[#26262e] text-[#eaeaf0]" : "bg-[#18181d] text-[#8e8e9c]"
                  }`}
                >
                  Popular
                </button>
                <button
                  onClick={() => setAuthorSort("az")}
                  className={`px-4 py-1.5 text-xs sm:text-sm font-semibold transition ${
                    authorSort === "az" ? "bg-[#26262e] text-[#eaeaf0]" : "bg-[#18181d] text-[#8e8e9c]"
                  }`}
                >
                  A-Z
                </button>
              </div>
            </div>

            {authorSort === "az" && (
              <div className="flex flex-wrap justify-center gap-2 mb-6 text-xs font-bold text-[#9a9aa8]">
                {["ALL", "#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")].map((l) => (
                  <button
                    key={l}
                    onClick={() => setSelectedAuthorLetter(l)}
                    className={`px-2 py-0.5 rounded transition ${
                      selectedAuthorLetter === l ? "bg-[#c93b5b] text-[#f5f5f7]" : "hover:text-[#eaeaf0]"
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
                  className="flex items-center justify-between bg-[#1e1e24] hover:bg-[#27272f] border border-[#282832] rounded overflow-hidden text-left transition"
                >
                  <span className="px-3 py-1.5 text-xs sm:text-sm text-[#dcdce0] font-medium truncate">{name}</span>
                  <span className="px-2.5 py-1.5 bg-[#16161b] text-[#9a9aa8] text-xs font-mono border-l border-[#282832]">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#222229] bg-[#141418] py-4 px-3 sm:px-6 text-xs text-[#6f6f7e]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span>Archive of Goon &copy; 2026</span>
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
              className="text-[#555564] hover:text-[#9a9aa8] transition p-1"
            >
              <i className="fa-solid fa-lock text-[11px]" />
            </button>
          )}
        </div>
      </footer>

      {/* MODAL LOGIN ADMIN */}
      {loginModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0a0a0d]/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#1a1a1f] border border-[#2a2a34] rounded-lg max-w-sm w-full overflow-hidden">
            <div className="flex justify-between items-center px-4 py-3 bg-[#151519] border-b border-[#27272f]">
              <h3 className="font-bold text-[#eaeaf0] text-sm flex items-center gap-2">
                <i className="fa-solid fa-shield-halved text-[#c93b5b]" /> Verifikasi Admin
              </h3>
              <button onClick={() => setLoginModalOpen(false)} className="text-[#9a9aa8] hover:text-white text-lg px-1">
                &times;
              </button>
            </div>
            <form onSubmit={handleAdminLogin} className="p-4 space-y-3 text-sm">
              <div>
                <label className="block text-xs text-[#a4a4b2] mb-1">Masukkan Password Admin</label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  required
                  autoFocus
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-[#222229] border border-[#2e2e38] rounded text-[#eaeaf0] focus:outline-none focus:border-[#c93b5b]"
                />
              </div>
              {loginError && <p className="text-xs text-rose-400">{loginError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(false)}
                  className="px-3.5 py-1.5 rounded bg-[#24242c] text-xs text-[#b4b4c0]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={verifyingLogin}
                  className="px-4 py-1.5 rounded bg-[#c93b5b] hover:bg-[#b3304d] text-xs text-white font-semibold disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 bg-[#0a0a0d]/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-[#1a1a1f] border border-[#2a2a34] rounded-lg max-w-3xl w-full overflow-hidden my-auto">
            <div className="flex justify-between items-center px-4 py-3 bg-[#151519] border-b border-[#27272f]">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(detailComic.code);
                  alert(`Kode ${detailComic.code} disalin!`);
                }}
                className="bg-[#23232a] text-[#e86b86] font-mono font-bold text-xs px-2.5 py-1 rounded border border-[#2e2e38]"
              >
                #{detailComic.code} <i className="fa-regular fa-copy ml-1" />
              </button>
              <button onClick={() => setDetailComic(null)} className="text-[#9a9aa8] hover:text-[#eaeaf0] text-lg px-2">
                &times;
              </button>
            </div>
            <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
              <img
                src={detailComic.coverUrl}
                alt={detailComic.title}
                className="w-full aspect-[2/3] object-cover rounded border border-[#2e2e38] brightness-95"
              />
              <div className="sm:col-span-2 flex flex-col justify-between">
                <div>
                  <span className="inline-block text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-[#c93b5b]/20 text-[#e86b86] mb-2">
                    {detailComic.category}
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-[#eaeaf0] mb-2 leading-snug">{detailComic.title}</h2>
                  <p className="text-xs sm:text-sm text-[#b8b8c4] leading-relaxed mb-4">
                    {detailComic.synopsis || "Belum ada sinopsis."}
                  </p>

                  {detailComic.authors && detailComic.authors.length > 0 && (
                    <div className="mb-3">
                      <span className="text-[11px] text-[#8e8e9c] font-semibold uppercase tracking-wider block mb-1">
                        Authors:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {detailComic.authors.map((a) => (
                          <button
                            key={a}
                            onClick={() => { setDetailComic(null); setActiveAuthor(a); setView("home"); }}
                            className="px-2.5 py-0.5 rounded bg-[#23232a] hover:bg-[#c93b5b] text-[#e86b86] hover:text-white border border-[#2e2e38] text-xs font-medium transition"
                          >
                            <i className="fa-solid fa-pen-nib text-[10px] mr-1" /> {a}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mb-4">
                    <span className="text-[11px] text-[#8e8e9c] font-semibold uppercase tracking-wider block mb-1">
                      Tags:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {detailComic.tags.map((t) => (
                        <button
                          key={t}
                          onClick={() => { setDetailComic(null); setActiveTag(t); setView("home"); }}
                          className="px-2 py-0.5 rounded bg-[#23232a] hover:bg-[#c93b5b] text-[#d2d2dc] hover:text-white text-xs transition"
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#27272f] flex flex-wrap gap-2">
                  <button
                    onClick={() => openReader(detailComic)}
                    className="flex-1 bg-[#c93b5b] hover:bg-[#b3304d] text-[#f5f5f7] font-semibold text-xs sm:text-sm py-2.5 px-4 rounded transition"
                  >
                    <i className="fa-solid fa-book-open mr-1.5" /> Baca Sekarang
                  </button>
                  <button
                    onClick={() => handleToggleFavorite(detailComic)}
                    title="Simpan ke Favorit"
                    className={`px-3.5 py-2.5 rounded text-xs sm:text-sm transition ${
                      isComicFavorited(detailComic._id) ? "bg-[#c93b5b] text-white" : "bg-[#23232a] text-[#c8c8d2]"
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
        <div className="fixed inset-0 z-50 bg-[#0a0a0d]/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-[#1a1a1f] border border-[#2a2a34] rounded-lg max-w-2xl w-full overflow-hidden my-auto">
            <div className="flex justify-between items-center px-4 py-3 bg-[#151519] border-b border-[#27272f]">
              <h3 className="font-bold text-[#eaeaf0] text-sm sm:text-base flex items-baseline gap-1.5">
                <span>{editingComic ? "Edit Komik — Archive of" : "Tambah Komik Baru — Archive of"}</span>
                <span
                  style={{ fontFamily: "var(--font-slimy), cursive" }}
                  className="text-[#c93b5b] font-normal tracking-wider"
                >
                  Goon
                </span>
              </h3>
              <button onClick={() => setFormOpen(false)} className="text-[#9a9aa8] hover:text-[#eaeaf0] text-lg px-2">
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveComic} className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
              {!editingComic && (
                <div className="p-3 rounded border border-dashed border-[#343440] bg-[#141418]">
                  <label className="block text-[#dcdce0] font-semibold mb-1.5">
                    Upload File Komik (.cbz / .zip) - Otomatis ke Google Drive
                  </label>
                  <div className="border border-[#2e2e38] bg-[#222229] rounded p-1.5">
                    <input
                      type="file"
                      accept=".cbz,.zip"
                      onChange={handleComicFileChange}
                      className="block w-full text-xs text-[#b4b4c0] file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-[#c93b5b] hover:file:bg-[#b3304d] file:text-[#f5f5f7] file:font-medium cursor-pointer"
                    />
                  </div>
                  <p className="text-[11px] text-[#9a9aa8] mt-1.5">{uploadNote}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#a4a4b2] mb-1">Kode 6 Digit</label>
                  <div className="flex">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={6}
                      required
                      className="w-full px-3 py-2 bg-[#222229] border border-[#2e2e38] rounded-l text-[#eaeaf0] font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setCode(generateCode())}
                      className="px-2.5 bg-[#2c2c35] border-y border-r border-[#2e2e38] rounded-r text-[#dcdce0]"
                    >
                      <i className="fa-solid fa-dice" />
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[#a4a4b2] mb-1">Judul Komik *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[#222229] border border-[#2e2e38] rounded text-[#eaeaf0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#a4a4b2] mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3 py-2 bg-[#222229] border border-[#2e2e38] rounded text-[#eaeaf0]"
                  >
                    <option value="Manga">Manga (Jepang - RTL)</option>
                    <option value="Manhwa">Manhwa (Korea - Webtoon)</option>
                    <option value="Manhua">Manhua (China - Webtoon)</option>
                  </select>
                </div>
                {!editingComic && (
                  <div>
                    <label className="block text-[#a4a4b2] mb-1">Cover Gambar</label>
                    <div className="border border-[#2e2e38] bg-[#222229] rounded p-1">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCoverChange}
                        className="block w-full text-xs text-[#b4b4c0] file:mr-2.5 file:py-1.5 file:px-3 file:rounded file:border file:border-[#3c3c48] file:bg-[#2c2c35] hover:file:bg-[#353540] file:text-[#eaeaf0] file:font-medium cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* AUTHORS */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-[#a4a4b2]">
                    Pilih Author (klik nama untuk memilih, klik <span className="text-rose-400">×</span> untuk menghapus)
                  </label>
                  {!showAddAuthor ? (
                    <button
                      type="button"
                      onClick={() => setShowAddAuthor(true)}
                      className="px-2.5 py-1 rounded bg-[#222229] hover:bg-[#2b2b34] border border-[#2e2e38] text-xs text-[#e86b86] font-semibold flex items-center gap-1"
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
                        className="px-2.5 py-1 bg-[#222229] border border-[#3a3a46] rounded text-xs text-[#eaeaf0] w-36"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewAuthor}
                        className="px-2.5 py-1 rounded bg-[#c93b5b] text-[#f5f5f7] text-xs font-semibold"
                      >
                        Tambah
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddAuthor(false)}
                        className="px-2 py-1 rounded bg-[#26262e] text-[#9a9aa8] text-xs"
                      >
                        &times;
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-2.5 bg-[#141418] border border-[#282832] rounded max-h-28 overflow-y-auto flex flex-wrap gap-1.5">
                  {allAuthors.map((a) => {
                    const active = selectedAuthors.includes(a);
                    return (
                      <div
                        key={a}
                        className={`inline-flex items-center rounded text-xs font-medium border transition overflow-hidden ${
                          active
                            ? "bg-[#c93b5b] text-[#f5f5f7] border-[#c93b5b]"
                            : "bg-[#202027] hover:bg-[#2a2a33] text-[#c8c8d2] border-[#2c2c36]"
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
                              : "text-[#7c7c8c] hover:text-rose-400 hover:bg-rose-500/15"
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
                  <label className="text-[#a4a4b2]">
                    Pilih Tags / Genre (klik nama untuk memilih, klik <span className="text-rose-400">×</span> untuk menghapus)
                  </label>
                  {!showAddGenre ? (
                    <button
                      type="button"
                      onClick={() => setShowAddGenre(true)}
                      className="px-2.5 py-1 rounded bg-[#222229] hover:bg-[#2b2b34] border border-[#2e2e38] text-xs text-[#e86b86] font-semibold flex items-center gap-1"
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
                        className="px-2.5 py-1 bg-[#222229] border border-[#3a3a46] rounded text-xs text-[#eaeaf0] w-36"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewGenre}
                        className="px-2.5 py-1 rounded bg-[#c93b5b] text-[#f5f5f7] text-xs font-semibold"
                      >
                        Tambah
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddGenre(false)}
                        className="px-2 py-1 rounded bg-[#26262e] text-[#9a9aa8] text-xs"
                      >
                        &times;
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-2.5 bg-[#141418] border border-[#282832] rounded max-h-36 overflow-y-auto flex flex-wrap gap-1.5">
                  {allGenres.map((g) => {
                    const active = selectedTags.includes(g);
                    return (
                      <div
                        key={g}
                        className={`inline-flex items-center rounded text-xs font-medium border transition overflow-hidden ${
                          active
                            ? "bg-[#c93b5b] text-[#f5f5f7] border-[#c93b5b]"
                            : "bg-[#202027] hover:bg-[#2a2a33] text-[#c8c8d2] border-[#2c2c36]"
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
                              : "text-[#7c7c8c] hover:text-rose-400 hover:bg-rose-500/15"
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
                <label className="block text-[#a4a4b2] mb-1">Sinopsis</label>
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  className="w-full px-3 py-2 bg-[#222229] border border-[#2e2e38] rounded text-[#eaeaf0]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#27272f]">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded bg-[#24242c] text-[#b4b4c0]">
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded bg-[#c93b5b] hover:bg-[#b3304d] text-[#f5f5f7] font-semibold disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 bg-[#0d0d10] flex flex-col">
          <div className="h-12 bg-[#16161b] border-b border-[#25252d] px-3 sm:px-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={() => setReaderOpen(false)} className="text-[#c8c8d2] hover:text-white text-sm shrink-0">
                <i className="fa-solid fa-arrow-left mr-1" /> Kembali
              </button>
              <span className="text-xs sm:text-sm font-semibold text-[#eaeaf0] truncate">{readerTitle}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className="hidden sm:flex items-center gap-1.5 bg-[#202027] px-2.5 py-1 rounded border border-[#2c2c36]"
                title="Redupkan cahaya gambar saat membaca di ruang gelap"
              >
                <i className="fa-solid fa-moon text-[11px] text-[#e86b86]" />
                <input
                  type="range"
                  min={65}
                  max={100}
                  value={readerDimmer}
                  onChange={(e) => setReaderDimmer(Number(e.target.value))}
                  className="w-16 accent-[#c93b5b] cursor-pointer"
                />
                <span className="text-[10px] text-[#9a9aa8] font-mono w-7">{readerDimmer}%</span>
              </div>

              <button
                onClick={() => setReaderMode(readerMode === "webtoon" ? "rtl" : "webtoon")}
                className="px-2.5 py-1 rounded bg-[#222229] border border-[#2e2e38] text-xs text-[#dcdce0]"
              >
                {readerMode === "webtoon" ? "Webtoon" : "Manga (RTL)"}
              </button>
              <span className="text-xs text-[#9a9aa8] font-mono">
                {readerMode === "webtoon" ? `${readerPages.length} Hal` : `${pageIdx + 1}/${readerPages.length}`}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col items-center p-2 sm:p-4 bg-[#0d0d10]">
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
            <div className="h-12 bg-[#16161b] border-t border-[#25252d] px-4 flex items-center justify-center gap-6">
              <button
                onClick={() => pageIdx < readerPages.length - 1 && setPageIdx(pageIdx + 1)}
                className="px-4 py-1.5 bg-[#222229] hover:bg-[#c93b5b] text-[#eaeaf0] rounded text-xs font-semibold transition"
              >
                <i className="fa-solid fa-chevron-left mr-1" /> Halaman Berikutnya (RTL)
              </button>
              <button
                onClick={() => pageIdx > 0 && setPageIdx(pageIdx - 1)}
                className="px-4 py-1.5 bg-[#222229] text-[#eaeaf0] rounded text-xs font-semibold"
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