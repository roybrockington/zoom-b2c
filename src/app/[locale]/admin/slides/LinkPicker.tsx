"use client";

import { useEffect, useId, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

export type LinkType = "category" | "product";

type Target = { slug: string; name: string; detail: string | null; is_active: boolean };

/**
 * Search-and-pick a product or category for a slide link.
 * Stores the English slug; the public slides API translates it per locale.
 */
export default function LinkPicker({
  type,
  slug,
  name,
  token,
  inputClass,
  onChange,
}: {
  type: LinkType;
  slug: string;
  name: string | null;
  token: string | null;
  inputClass: string;
  onChange: (slug: string, name: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Target[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [searchError, setSearchError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, []);

  function search(q: string, delay = 250) {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      const id = ++requestId.current;
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(
          `${API}/api/admin/hero-slides/link-targets?type=${type}&q=${encodeURIComponent(q.trim())}`,
          { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } },
        );
        if (!res.ok) throw new Error();
        const data: Target[] = await res.json();
        if (id !== requestId.current) return; // a newer search has started
        setResults(data);
        setHighlight(data.length ? 0 : -1);
        setOpen(true);
      } catch {
        if (id === requestId.current) setSearchError("Search failed.");
      } finally {
        if (id === requestId.current) setSearching(false);
      }
    }, delay);
  }

  function pick(t: Target) {
    onChange(t.slug, t.name);
    setQuery("");
    setResults([]);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { setOpen(false); return; }
    if (!open || !results.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && highlight >= 0) { e.preventDefault(); pick(results[highlight]); }
  }

  const noun = type === "product" ? "product" : "category";

  // A target is chosen: show it, with a way to change it
  if (slug) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
        <div className="min-w-0 flex-1">
          {name ? (
            <p className="truncate text-sm font-medium text-zinc-900 dark:text-white">{name}</p>
          ) : (
            <p className="truncate text-sm font-medium text-red-600 dark:text-red-400">This {noun} no longer exists</p>
          )}
          <p className="truncate font-mono text-xs text-zinc-400">{slug}</p>
        </div>
        <button
          type="button"
          onClick={() => { onChange("", null); search("", 0); }}
          className="shrink-0 text-xs text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        className={inputClass}
        value={query}
        onChange={(e) => { setQuery(e.target.value); search(e.target.value); }}
        onFocus={() => search(query, 0)}
        onKeyDown={handleKeyDown}
        placeholder={type === "product" ? "Search products by name or SKU…" : "Search categories…"}
        autoComplete="off"
      />
      {searching && <p className="mt-1 text-xs text-zinc-400">Searching…</p>}
      {searchError && <p className="mt-1 text-xs text-red-500">{searchError}</p>}
      {open && !searching && (
        <ul id={listboxId} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
          {results.length === 0 ? (
            <li className="px-4 py-2.5 text-sm text-zinc-400">No {noun} found.</li>
          ) : (
            results.map((t, i) => (
              <li key={t.slug} role="option" aria-selected={i === highlight}>
                <button
                  type="button"
                  onMouseDown={() => pick(t)}
                  onMouseEnter={() => setHighlight(i)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm transition ${i === highlight ? "bg-zinc-100 dark:bg-zinc-800" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-zinc-900 dark:text-white">
                      {t.name}
                      {!t.is_active && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">Inactive</span>}
                    </span>
                    <span className="block truncate font-mono text-xs text-zinc-400">{t.slug}</span>
                  </span>
                  {t.detail && <span className="shrink-0 font-mono text-xs text-zinc-400">{t.detail}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
