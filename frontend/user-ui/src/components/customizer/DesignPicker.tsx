'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { Crown, Loader2, Search, Upload, X } from 'lucide-react';
import { API_URL, apiList, errorMessage, tokenStore, getCartSession } from '@/lib/api';
import { Design, DesignCategory } from '@/lib/types';
import { formatMoney } from '@/lib/format';
import { EmptyState } from '@/components/ui';

interface DesignPickerProps {
  onPick: (design: Design) => void;
}

/**
 * The "search for a design and add it to the shirt" panel.
 * Typing filters the whole library by name, tags and category — so "sky"
 * finds artwork tagged `cloud,blue,weather` even if the name says nothing.
 */
export function DesignPicker({ onPick }: DesignPickerProps) {
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<DesignCategory[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [myUploads, setMyUploads] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiList<DesignCategory>('/api/designs/categories')
      .then((result) => setCategories(result.items))
      .catch(() => setCategories([]));

    // Only signed-in shoppers have a saved upload history.
    if (tokenStore.access) {
      apiList<Design>('/api/uploads/my-designs')
        .then((result) => setMyUploads(result.items))
        .catch(() => setMyUploads([]));
    }
  }, []);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      setLoading(true);
      try {
        const result = await apiList<Design>('/api/designs', {
          query: {
            page: nextPage,
            limit: 24,
            search: term || undefined,
            category: category || undefined,
            sort: term ? 'popular' : 'newest',
          },
        });
        setDesigns((prev) => (replace ? result.items : [...prev, ...result.items]));
        setHasMore(result.meta.hasNext);
      } catch (error) {
        toast.error(errorMessage(error, 'Could not load the design library'));
      } finally {
        setLoading(false);
      }
    },
    [term, category],
  );

  // Debounce so typing does not fire a request per keystroke.
  useEffect(() => {
    setPage(1);
    const timer = setTimeout(() => load(1, true), 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function handleUpload(file: File) {
    if (file.size > 8 * 1024 * 1024) {
      toast.error('That file is larger than 8 MB');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('name', file.name.replace(/\.[^.]+$/, ''));

      const headers: Record<string, string> = { 'x-cart-session': getCartSession() };
      const token = tokenStore.access;
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(`${API_URL}/api/uploads/design`, {
        method: 'POST',
        headers,
        body: form,
      });
      const payload = await response.json();
      if (!response.ok || payload.success === false) {
        throw new Error(payload.message || 'Upload failed');
      }

      const design = payload.data as Design;
      setMyUploads((prev) => [design, ...prev]);
      onPick(design);
      toast.success('Your artwork is on the shirt');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not upload that image'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* ------------------------------ upload ----------------------------- */}
      <div className="border-b border-paper-line p-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) handleUpload(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-paper-line bg-paper-soft px-4 py-3.5 text-sm font-semibold text-ink-muted transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-60"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {uploading ? 'Uploading…' : 'Upload your own image'}
        </button>
        <p className="mt-2 text-center text-[11px] text-ink-faint">
          PNG, JPG, WEBP or SVG · up to 8 MB · transparent PNG looks best
        </p>
      </div>

      {/* ------------------------------ search ----------------------------- */}
      <div className="space-y-3 border-b border-paper-line p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search: flower, sky, home, rocket…"
            className="input pl-9 pr-9"
          />
          {term && (
            <button
              type="button"
              onClick={() => setTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-faint hover:bg-paper-sunk"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 scroll-slim">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={clsx(
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition',
              category === '' ? 'bg-ink text-white' : 'bg-paper-sunk text-ink-muted hover:text-ink',
            )}
          >
            All
          </button>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.slug)}
              className={clsx(
                'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition',
                category === item.slug ? 'bg-ink text-white' : 'bg-paper-sunk text-ink-muted hover:text-ink',
              )}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      {/* ------------------------------ results ---------------------------- */}
      <div className="flex-1 overflow-y-auto p-4 scroll-slim">
        {myUploads.length > 0 && !term && !category && (
          <section className="mb-6">
            <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-ink-faint">
              Your uploads
            </h4>
            <div className="grid grid-cols-3 gap-2.5">
              {myUploads.map((design) => (
                <DesignTile key={design.id} design={design} onPick={onPick} />
              ))}
            </div>
          </section>
        )}

        <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-ink-faint">
          {term ? `Results for "${term}"` : 'Design library'}
        </h4>

        {loading && designs.length === 0 ? (
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: 9 }).map((_, index) => (
              <div key={index} className="skeleton aspect-square rounded-xl" />
            ))}
          </div>
        ) : designs.length === 0 ? (
          <EmptyState
            title="Nothing matched"
            description={`No artwork for "${term}". Try another word, or upload your own image above.`}
          />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              {designs.map((design) => (
                <DesignTile key={design.id} design={design} onPick={onPick} />
              ))}
            </div>
            {hasMore && (
              <button
                type="button"
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  load(next, false);
                }}
                disabled={loading}
                className="btn-outline btn-sm mt-4 w-full"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Load more
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function DesignTile({ design, onPick }: { design: Design; onPick: (design: Design) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(design)}
      title={design.name}
      className="group relative flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-paper-line bg-paper-soft p-2 transition hover:border-brand-400 hover:bg-brand-50"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={design.imageUrl}
        alt={design.name}
        className="h-full w-full object-contain transition group-hover:scale-110"
        loading="lazy"
      />
      {design.isPremium && (
        <span
          className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-amber-400 text-amber-900"
          title={`Premium design · +${formatMoney(design.price)}`}
        >
          <Crown className="h-3 w-3" />
        </span>
      )}
    </button>
  );
}
