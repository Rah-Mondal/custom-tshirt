'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Shapes, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from '@/lib/api';
import { Category, DesignCategory } from '@/lib/types';
import { ImageUpload } from '@/components/forms/ImageUpload';
import { Badge, EmptyState, Modal, PageHeader, Spinner, Toggle } from '@/components/ui';

type Tab = 'products' | 'designs';

interface Draft {
  id?: number;
  name: string;
  description: string;
  imageUrl: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
}

const EMPTY: Draft = {
  name: '',
  description: '',
  imageUrl: '',
  icon: '',
  sortOrder: 0,
  isActive: true,
};

export default function CategoriesPage() {
  const [tab, setTab] = useState<Tab>('products');
  const [productCategories, setProductCategories] = useState<Category[]>([]);
  const [designCategories, setDesignCategories] = useState<DesignCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [products, designs] = await Promise.all([
        apiGet<Category[]>('/api/admin/categories'),
        apiGet<DesignCategory[]>('/api/admin/design-categories'),
      ]);
      setProductCategories(products);
      setDesignCategories(designs);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load categories'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const endpoint = tab === 'products' ? '/api/admin/categories' : '/api/admin/design-categories';

  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error('Give the category a name');
      return;
    }

    setSaving(true);
    try {
      const payload =
        tab === 'products'
          ? {
              name: draft.name,
              description: draft.description,
              imageUrl: draft.imageUrl,
              sortOrder: draft.sortOrder,
              isActive: draft.isActive,
            }
          : {
              name: draft.name,
              icon: draft.icon,
              imageUrl: draft.imageUrl,
              sortOrder: draft.sortOrder,
              isActive: draft.isActive,
            };

      if (draft.id) await apiPut(`${endpoint}/${draft.id}`, payload);
      else await apiPost(endpoint, payload);

      toast.success(draft.id ? 'Category updated' : 'Category created');
      setDraft(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save this category'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number, name: string) {
    if (!window.confirm(`Delete "${name}"? Items in it are kept but become uncategorised.`)) return;
    try {
      await apiDelete(`${endpoint}/${id}`);
      toast.success('Category removed');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete this category'));
    }
  }

  const rows =
    tab === 'products'
      ? productCategories.map((item) => ({
          id: item.id,
          name: item.name,
          slug: item.slug,
          meta: `${item.product_count} product${item.product_count === 1 ? '' : 's'}`,
          image: item.image_url,
          active: Boolean(item.is_active),
          sortOrder: item.sort_order,
          description: item.description ?? '',
          icon: '',
        }))
      : designCategories.map((item) => ({
          id: item.id,
          name: item.name,
          slug: item.slug,
          meta: `${item.designCount} design${item.designCount === 1 ? '' : 's'}`,
          image: item.imageUrl,
          active: item.isActive,
          sortOrder: item.sortOrder,
          description: '',
          icon: item.icon ?? '',
        }));

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="How t-shirts and artwork are grouped for browsing and searching."
        action={
          <button type="button" onClick={() => setDraft({ ...EMPTY })} className="btn-primary btn-sm">
            <Plus className="h-3.5 w-3.5" /> Add category
          </button>
        }
      />

      <div className="mb-5 flex gap-2">
        {([
          ['products', 'T-shirt categories'],
          ['designs', 'Design categories'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === value ? 'bg-ink text-white' : 'bg-paper text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skeleton h-28 rounded-xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Shapes className="h-5 w-5" />}
          title="No categories yet"
          description="Categories make browsing and the design search far easier."
          action={
            <button type="button" onClick={() => setDraft({ ...EMPTY })} className="btn-primary">
              <Plus className="h-4 w-4" /> Add a category
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <article key={row.id} className="card flex items-center gap-4 p-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-paper-sunk">
                {row.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={row.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Shapes className="h-5 w-5 text-ink-faint" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{row.name}</p>
                <p className="truncate font-mono text-[11px] text-ink-faint">{row.slug}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[11px] text-ink-muted">{row.meta}</span>
                  <Badge tone={row.active ? 'success' : 'neutral'} dot>
                    {row.active ? 'Active' : 'Hidden'}
                  </Badge>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      id: row.id,
                      name: row.name,
                      description: row.description,
                      imageUrl: toRelative(row.image),
                      icon: row.icon,
                      sortOrder: row.sortOrder,
                      isActive: row.active,
                    })
                  }
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-paper-sunk hover:text-ink"
                  title="Edit"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(row.id, row.name)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit category' : 'New category'}
        footer={
          <>
            <button type="button" onClick={() => setDraft(null)} className="btn-outline">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-primary">
              {saving ? <Spinner /> : null} Save
            </button>
          </>
        }
      >
        {draft && (
          <div className="space-y-4">
            <div>
              <label className="label">Name *</label>
              <input
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                className="input"
                placeholder={tab === 'products' ? 'Oversized' : 'Nature'}
              />
            </div>

            {tab === 'products' ? (
              <div>
                <label className="label">Description</label>
                <textarea
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  rows={2}
                  className="input resize-none"
                />
              </div>
            ) : (
              <div>
                <label className="label">Icon name</label>
                <input
                  value={draft.icon}
                  onChange={(event) => setDraft({ ...draft, icon: event.target.value })}
                  className="input"
                  placeholder="leaf, rocket, paw…"
                />
              </div>
            )}

            <ImageUpload
              value={draft.imageUrl || null}
              onChange={(path) => setDraft({ ...draft, imageUrl: path ?? '' })}
              folder="categories"
              label="Image"
              className="max-w-[12rem]"
            />

            <div>
              <label className="label">Sort order</label>
              <input
                type="number"
                value={draft.sortOrder}
                onChange={(event) => setDraft({ ...draft, sortOrder: Number(event.target.value) })}
                className="input"
              />
              <p className="mt-1 text-[11px] text-ink-faint">Lower numbers appear first.</p>
            </div>

            <Toggle
              checked={draft.isActive}
              onChange={(next) => setDraft({ ...draft, isActive: next })}
              label="Active"
              description="Visible on the storefront"
            />
          </div>
        )}
      </Modal>
    </>
  );
}

function toRelative(url: string | null): string {
  if (!url) return '';
  const match = /\/(uploads\/.*)$/.exec(url);
  return match ? match[1] : url;
}
