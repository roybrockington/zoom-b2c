"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useAuth } from "../../../components/AuthContext";
import LinkPicker from "./LinkPicker";

const API = process.env.NEXT_PUBLIC_API_URL;

// Must match the backend rule and the next/image remotePatterns in next.config.ts
const IMAGE_URL_PATTERN = /^https:\/\/[a-z0-9-]+\.sound-service\.eu\/\S+$/i;

// Must match HeroSlideController::uploadImage (no SVG; 4 MB)
const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];
const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

type Slide = {
  id: number;
  heading: string;
  subheading: string | null;
  image_url: string;
  link_type: "category" | "product";
  link_slug: string;
  /** Name of the linked product/category; null if it no longer exists (the slide is then not shown). */
  link_name: string | null;
  sort_order: number;
  is_active: boolean;
};

type FormState = {
  heading: string;
  subheading: string;
  image_url: string;
  link_type: "category" | "product";
  link_slug: string;
  link_name: string | null;
  is_active: boolean;
};

const emptyForm = (): FormState => ({
  heading: "", subheading: "", image_url: "", link_type: "category", link_slug: "", link_name: null, is_active: true,
});

async function errorMessage(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  return (Object.values(data?.errors ?? {}) as string[][])?.[0]?.[0] ?? data?.message ?? fallback;
}

export default function AdminSlidesPage() {
  const { token } = useAuth();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<FormState>(emptyForm());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };

  useEffect(() => {
    if (!token) return;
    fetch(`${API}/api/admin/hero-slides`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setSlides)
      .catch(() => setError("Failed to load slides."))
      .finally(() => setLoading(false));
  }, [token]);

  function set<K extends keyof FormState>(key: K, val: FormState[K]) {
    setForm((f) => ({ ...f, [key]: val }));
  }

  function startEdit(slide: Slide) {
    setEditingId(slide.id);
    setFormError(null);
    setForm({
      heading: slide.heading,
      subheading: slide.subheading ?? "",
      image_url: slide.image_url,
      link_type: slide.link_type,
      link_slug: slide.link_slug,
      link_name: slide.link_name,
      is_active: slide.is_active,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setFormError(null);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ""; // allow re-selecting the same file after an error
    if (!file) return;
    setFormError(null);
    if (!UPLOAD_TYPES.includes(file.type)) {
      setFormError("Please choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > UPLOAD_MAX_BYTES) {
      setFormError(`That image is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 4 MB.`);
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("image", file);
      const res = await fetch(`${API}/api/admin/hero-slides/image`, {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        body,
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Image upload failed."));
      const { url } = await res.json();
      set("image_url", url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!form.link_slug) {
      setFormError(`Choose a ${form.link_type} for the slide to link to.`);
      return;
    }
    if (!IMAGE_URL_PATTERN.test(form.image_url.trim())) {
      setFormError("The image must be an https URL on a sound-service.eu host.");
      return;
    }
    setSaving(true);
    try {
      const body = JSON.stringify({
        link_type: form.link_type,
        is_active: form.is_active,
        heading: form.heading.trim(),
        subheading: form.subheading.trim() || null,
        image_url: form.image_url.trim(),
        link_slug: form.link_slug.trim(),
      });
      const res = await fetch(
        editingId ? `${API}/api/admin/hero-slides/${editingId}` : `${API}/api/admin/hero-slides`,
        { method: editingId ? "PUT" : "POST", headers, body },
      );
      if (!res.ok) throw new Error(await errorMessage(res, "Failed to save slide."));
      const saved: Slide = await res.json();
      setSlides((prev) => (editingId ? prev.map((s) => (s.id === saved.id ? saved : s)) : [...prev, saved]));
      cancelEdit();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save slide.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(slide: Slide) {
    if (!confirm(`Delete the slide "${slide.heading}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/admin/hero-slides/${slide.id}`, { method: "DELETE", headers });
      if (!res.ok) throw new Error(await errorMessage(res, "Failed to delete slide."));
      setSlides((prev) => prev.filter((s) => s.id !== slide.id));
      if (editingId === slide.id) cancelEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete slide.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(slide: Slide) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/admin/hero-slides/${slide.id}`, {
        method: "PUT", headers, body: JSON.stringify({ is_active: !slide.is_active }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Failed to update slide."));
      const saved: Slide = await res.json();
      setSlides((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update slide.");
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    const previous = slides;
    const reordered = [...slides];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setSlides(reordered); // optimistic
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/admin/hero-slides/order`, {
        method: "PUT", headers, body: JSON.stringify({ ids: reordered.map((s) => s.id) }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Failed to save the new order."));
      setSlides(await res.json());
    } catch (err) {
      setSlides(previous);
      setError(err instanceof Error ? err.message : "Failed to save the new order.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:focus:border-zinc-500";
  const labelClass = "mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400";
  const smallBtn = "rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800";

  const previewOk = IMAGE_URL_PATTERN.test(form.image_url.trim());
  const activeCount = slides.filter((s) => s.is_active).length;

  if (loading) return <p className="text-sm text-zinc-400">Loading…</p>;

  return (
    <div className="flex flex-col gap-8">

      {/* Add / edit form */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-5 text-base font-semibold text-zinc-900 dark:text-white">
          {editingId ? "Edit Slide" : "New Slide"}
        </h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <div>
              <label className={labelClass}>Heading</label>
              <input required maxLength={255} className={inputClass} value={form.heading} onChange={(e) => set("heading", e.target.value)} placeholder="ESSENTIAL SERIES" />
            </div>
            <div>
              <label className={labelClass}>Subheading (optional)</label>
              <input maxLength={255} className={inputClass} value={form.subheading} onChange={(e) => set("subheading", e.target.value)} placeholder="32-Bit-Float" />
            </div>
            <div>
              <label className={labelClass}>Image</label>
              <div className="flex gap-2">
                <input required type="url" maxLength={500} className={inputClass} value={form.image_url} onChange={(e) => set("image_url", e.target.value)} placeholder="Upload an image, or paste an https://…sound-service.eu URL" />
                <label className={`shrink-0 cursor-pointer rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                  {uploading ? "Uploading…" : "Upload…"}
                  <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={handleUpload} />
                </label>
              </div>
              <p className="mt-1 text-xs text-zinc-400">JPG, PNG or WebP, max 4 MB. Wide images (around 1920×560) suit the slider best.</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Links to</label>
                <select
                  className={inputClass}
                  value={form.link_type}
                  onChange={(e) => setForm((f) => ({ ...f, link_type: e.target.value as FormState["link_type"], link_slug: "", link_name: null }))}
                >
                  <option value="category">Category</option>
                  <option value="product">Product</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className={labelClass}>{form.link_type === "product" ? "Product" : "Category"}</label>
                <LinkPicker
                  key={form.link_type}
                  type={form.link_type}
                  slug={form.link_slug}
                  name={form.link_name}
                  token={token}
                  inputClass={inputClass}
                  onChange={(slug, name) => setForm((f) => ({ ...f, link_slug: slug, link_name: name }))}
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} className="rounded" />
              Show on homepage
            </label>

            {formError && <p className="text-sm text-red-500">{formError}</p>}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving || uploading}
                className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                {saving ? "Saving…" : editingId ? "Save Changes" : "Add Slide"}
              </button>
              {editingId && (
                <button type="button" onClick={cancelEdit} className="rounded-full px-4 py-2 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
                  Cancel
                </button>
              )}
            </div>
          </div>

          {/* Live preview */}
          <div>
            <p className={labelClass}>Preview</p>
            <div className="relative aspect-[16/7] w-full overflow-hidden rounded-xl bg-zinc-900">
              {previewOk && (
                <Image src={form.image_url.trim()} alt="" fill className="object-cover" sizes="(min-width: 1024px) 40vw, 100vw" />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
              <div className="absolute inset-0 flex flex-col justify-center px-5">
                {form.subheading && <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-300">{form.subheading}</p>}
                <p className="text-lg font-bold leading-tight text-white">{form.heading || "Heading"}</p>
                <span className="mt-3 inline-block w-fit rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-zinc-900">Show More</span>
              </div>
              {!previewOk && (
                <p className="absolute bottom-2 right-3 text-[10px] text-zinc-400">Image preview appears once a valid URL is entered</p>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Slide list */}
      <div>
        <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-white">
          Slides <span className="ml-1 text-sm font-normal text-zinc-400">({activeCount} shown of {slides.length})</span>
        </h2>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">{error}</p>}
        {slides.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-400">No slides yet — the homepage slider is hidden until one is added.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {slides.map((slide, i) => (
              <li
                key={slide.id}
                className={`flex items-center gap-4 rounded-xl border bg-white p-3 dark:bg-zinc-950 ${
                  editingId === slide.id ? "border-zinc-900 dark:border-white" : "border-zinc-200 dark:border-zinc-800"
                } ${slide.is_active ? "" : "opacity-60"}`}
              >
                <span className="w-5 text-center text-sm font-semibold text-zinc-400">{i + 1}</span>
                <div className="relative h-14 w-32 shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                  <Image src={slide.image_url} alt="" fill className="object-cover" sizes="128px" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                    {slide.heading}
                    {!slide.is_active && <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-zinc-500 dark:bg-zinc-800">Hidden</span>}
                  </p>
                  {slide.subheading && <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{slide.subheading}</p>}
                  {slide.link_name ? (
                    <p className="truncate text-xs text-zinc-400">
                      {slide.link_type === "product" ? "Product" : "Category"}: {slide.link_name}
                    </p>
                  ) : (
                    <p className="truncate text-xs text-red-500">
                      Linked {slide.link_type} &ldquo;{slide.link_slug}&rdquo; no longer exists — not shown on the homepage
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move "${slide.heading}" up`} className={smallBtn}>↑</button>
                  <button type="button" disabled={busy || i === slides.length - 1} onClick={() => move(i, 1)} aria-label={`Move "${slide.heading}" down`} className={smallBtn}>↓</button>
                  <button type="button" disabled={busy} onClick={() => toggleActive(slide)} className={smallBtn}>{slide.is_active ? "Hide" : "Show"}</button>
                  <button type="button" disabled={busy} onClick={() => startEdit(slide)} className={smallBtn}>Edit</button>
                  <button type="button" disabled={busy} onClick={() => handleDelete(slide)} className={`${smallBtn} hover:border-red-300 hover:text-red-500`}>Delete</button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
