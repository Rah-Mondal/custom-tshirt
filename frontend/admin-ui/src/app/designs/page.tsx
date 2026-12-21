'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Crown, ImageIcon, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { ApiError, apiDelete, apiGet, apiList, apiPost, apiPut, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Design, DesignCategory } from '@/lib/types';
import { ImageUpload, uploadFiles } from '@/components/forms/ImageUpload';
import {
  Badge,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Pagination,
  Spinner,
  Toggle,
} from '@/components/ui';

interface DesignDraft {
  id?: number;
  name: string;
  categoryId: string;
  imageUrl: string;
  tags: string;
  price: string;
  isPremium: boolean;
  isActive: boolean;
}

const EMPTY: DesignDraft = {
  name: '',
  categoryId: '',
  imageUrl: '',
  tags: '',
  price: '0',
  isPremium: false,
  isActive: true,
};

export default function DesignsPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [source, setSource] = useState('library');
  const [page, setPage] = useState(1);

  const [designs, setDesigns] = useState<Design[]>([]);
  const [categories, setCategories] = useState<DesignCategory[]>([]);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState<DesignDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkRef = useRef<HTMLInputElement>(null);

  const loadCategories = useCallback(() => {
    apiGet<DesignCategory[]>('/api/admin/design-categories')
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiList<Design>('/api/admin/designs', {
        query: {
          page,
          limit: 36,
          search: search || undefined,
          category: category || undefined,
          source,
          status: 'all',
          sort: 'newest',
        },
      });
      setDesigns(result.items);
      setMeta({ total: result.meta.total, totalPages: result.meta.totalPages });
    } catch (err) {
      setError(errorMessage(err, 'Could not load the design library'));
    } finally {
      setLoading(false);
    }
  }, [page, search, category, source]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, category, source]);

  async function save() {
    if (!draft) return;
    if (!draft.imageUrl) {
      toast.error('Upload the artwork first');
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const payload = {
        name: draft.name,
        categoryId: draft.categoryId ? Number(draft.categoryId) : null,
        imageUrl: draft.imageUrl,
        tags: draft.tags,
        price: Number(draft.price || 0),
        isPremium: draft.isPremium,
        isActive: draft.isActive,
      };
      if (draft.id) await apiPut(`/api/admin/designs/${draft.id}`, payload);
      else await apiPost('/api/admin/designs', payload);

      toast.success(draft.id ? 'Design updated' : 'Design added to the library');
      setDraft(null);
      await load();
      loadCategories();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err, 'Could not save this design'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(design: Design) {
    if (!window.confirm(`Delete "${design.name}" from the library?`)) return;
    try {
      await apiDelete(`/api/admin/designs/${design.id}`);
      toast.success('Design removed');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete this design'));
    }
  }

  /** Drop a folder of artwork in at once; the filename becomes the name. */
  async function bulkUpload(files: FileList | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;

    setBulkBusy(true);
    try {
      const uploaded = await uploadFiles(list, 'designs');
      await apiPost(
        '/api/admin/designs/bulk',
        uploaded.map((file) => {
          const name = file.originalName.replace(/\.[^.]+$/, '');
          return {
            name,
            imageUrl: file.path,
            tags: name.toLowerCase().replace(/[^a-z0-9]+/g, ','),
            price: 0,
            isPremium: false,
            isActive: true,
            categoryId: category ? categories.find((c) => c.slug === category)?.id ?? null : null,
          };
        }),
      );
      toast.success(`${uploaded.length} design(s) added`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Bulk upload failed'));
    } finally {
      setBulkBusy(false);
      if (bulkRef.current) bulkRef.current.value = '';
    }
  }

  return (
    <>
      <PageHeader
        title="Design library"
        subtitle="Artwork customers search for and place on their t-shirts."
        action={
          <>
            <input
              ref={bulkRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(event) => bulkUpload(event.target.files)}
            />
            <button
              type="button"
              onClick={() => bulkRef.current?.click()}
              disabled={bulkBusy}
              className="btn-outline btn-sm"
            >
              {bulkBusy ? <Spinner className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
              Bulk upload
            </button>
            <button type="button" onClick={() => setDraft({ ...EMPTY })} className="btn-primary btn-sm">
              <Plus className="h-3.5 w-3.5" /> Add design
            </button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or tag…"
            className="input pl-9"
          />
        </div>
        <select value={category} onChange={(event) => setCategory(event.target.value)} className="input !w-auto">
          <option value="">All categories</option>
          {categories.map((item) => (
            <option key={item.id} value={item.slug}>
              {item.name} ({item.designCount})
            </option>
          ))}
        </select>
        <select value={source} onChange={(event) => setSource(event.target.value)} className="input !w-auto">
          <option value="library">Curated library</option>
          <option value="user_upload">Customer uploads</option>
          <option value="all">Everything</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 18 }).map((_, index) => (
            <div key={index} className="skeleton aspect-square rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : designs.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="h-5 w-5" />}
          title="No designs here"
          description="Upload artwork so customers have something to put on their tees."
          action={
            <button type="button" onClick={() => setDraft({ ...EMPTY })} className="btn-primary">
              <Plus className="h-4 w-4" /> Add your first design
            </button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {designs.map((design) => (
              <article
                key={design.id}
                className={clsx('card group overflow-hidden', !design.isActive && 'opacity-60')}
              >
                <div className="relative grid aspect-square place-items-center bg-paper-soft p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={design.imageUrl}
                    alt={design.name}
                    className="h-full w-full object-contain"
                    loading="lazy"
                  />
                  {design.isPremium && (
                    <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-amber-400 text-amber-900">
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-gradient-to-t from-ink/70 to-transparent p-2 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          id: design.id,
                          name: design.name,
                          categoryId: design.categoryId ? String(design.categoryId) : '',
                          imageUrl: toRelative(design.imageUrl),
                          tags: design.tags.join(','),
                          price: String(design.price),
                          isPremium: design.isPremium,
                          isActive: design.isActive,
                        })
                      }
                      className="grid h-7 w-7 place-items-center rounded-lg bg-white text-ink hover:bg-paper-sunk"
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(design)}
                      className="grid h-7 w-7 place-items-center rounded-lg bg-white text-red-600 hover:bg-red-50"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-2.5">
                  <p className="line-clamp-1 text-xs font-semibold">{design.name}</p>
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span className="text-[10px] text-ink-faint">{design.usageCount} uses</span>
                    {design.price > 0 ? (
                      <Badge tone="warning">+{formatMoney(design.price)}</Badge>
                    ) : (
                      <span className="text-[10px] text-ink-faint">Free</span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <Pagination page={page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} />
        </>
      )}

      {/* ------------------------------ editor ------------------------------ */}
      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit design' : 'Add design'}
        description="Tags are what the customer's search box matches against — be generous."
        footer={
          <>
            <button type="button" onClick={() => setDraft(null)} className="btn-outline">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-primary">
              {saving ? <Spinner /> : null} {draft?.id ? 'Save changes' : 'Add design'}
            </button>
          </>
        }
      >
        {draft && (
          <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
            <ImageUpload
              value={draft.imageUrl || null}
              onChange={(path) => setDraft({ ...draft, imageUrl: path ?? '' })}
              folder="designs"
              label="Artwork *"
              hint="Transparent PNG or SVG works best"
            />

            <div className="space-y-4">
              <div>
                <label className="label">Name *</label>
                <input
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  className="input"
                  placeholder="Hibiscus Bloom"
                />
                {errors.name && <p className="field-error">{errors.name}</p>}
              </div>

              <div>
                <label className="label">Category</label>
                <select
                  value={draft.categoryId}
                  onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}
                  className="input"
                >
                  <option value="">No category</option>
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Search tags</label>
                <input
                  value={draft.tags}
                  onChange={(event) => setDraft({ ...draft, tags: event.target.value })}
                  className="input"
                  placeholder="flower,floral,red,nature,bloom"
                />
                <p className="mt-1 text-[11px] text-ink-faint">
                  Comma separated. Add synonyms customers might type.
                </p>
              </div>

              <div>
                <label className="label">Add-on price</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                  className="input"
                />
                <p className="mt-1 text-[11px] text-ink-faint">
                  Charged on top of the t-shirt when this artwork is used. 0 = free.
                </p>
              </div>

              <Toggle
                checked={draft.isPremium}
                onChange={(next) => setDraft({ ...draft, isPremium: next })}
                label="Premium"
                description="Shows a crown badge in the customiser"
              />
              <Toggle
                checked={draft.isActive}
                onChange={(next) => setDraft({ ...draft, isActive: next })}
                label="Active"
                description="Available in the design search"
              />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function toRelative(url: string): string {
  const match = /\/(uploads\/.*)$/.exec(url);
  return match ? match[1] : url;
}
