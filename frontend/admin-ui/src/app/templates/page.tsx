'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Eye, EyeOff, Palette, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { apiDelete, apiList, apiPut, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Template } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { TemplateComposer } from '@/components/templates/TemplateComposer';
import {
  Badge,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Spinner,
} from '@/components/ui';

export default function TemplatesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [composing, setComposing] = useState<{ open: boolean; id?: number }>({ open: false });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiList<Template>('/api/admin/templates', {
        query: { page, limit: 24, search: search || undefined, status, sort: 'curated' },
      });
      setTemplates(result.items);
      setMeta({ total: result.meta.total, totalPages: result.meta.totalPages });
    } catch (err) {
      setError(errorMessage(err, 'Could not load templates'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, status]);

  async function toggle(template: Template, field: 'isActive' | 'isFeatured') {
    try {
      await apiPut(`/api/admin/templates/${template.id}`, { [field]: !template[field] });
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function remove(template: Template) {
    if (!window.confirm(`Delete "${template.name}"?`)) return;
    try {
      await apiDelete(`/api/admin/templates/${template.id}`);
      toast.success('Template removed');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete this template'));
    }
  }

  return (
    <>
      <PageHeader
        title="Ready-made designs"
        subtitle="T-shirt + artwork combos shown on the storefront. Customers can buy them as-is or open them in the editor."
        action={
          <button
            type="button"
            onClick={() => setComposing({ open: true })}
            className="btn-primary btn-sm"
          >
            <Plus className="h-3.5 w-3.5" /> Create design
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, tag or t-shirt…"
            className="input pl-9"
          />
        </div>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="input !w-auto">
          <option value="all">All</option>
          <option value="active">Published</option>
          <option value="inactive">Hidden</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="skeleton aspect-[4/5] rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<Palette className="h-5 w-5" />}
          title="No ready-made designs yet"
          description="Build a few so the storefront home page has something to show."
          action={
            <button type="button" onClick={() => setComposing({ open: true })} className="btn-primary">
              <Plus className="h-4 w-4" /> Create your first design
            </button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {templates.map((template) => (
              <article
                key={template.id}
                className={clsx('card overflow-hidden', !template.isActive && 'opacity-60')}
              >
                <div className="relative bg-paper-sunk">
                  <TshirtCanvas
                    colorHex={template.colorHex ?? '#FFFFFF'}
                    side="front"
                    printArea={template.printAreaFront}
                    layers={template.layers}
                    mockupUrl={template.mockupFront}
                  />
                  {template.isFeatured && (
                    <span className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-amber-400 text-amber-900">
                      <Star className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>

                <div className="p-3">
                  <p className="line-clamp-1 text-sm font-semibold">{template.name}</p>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">
                    {template.productName}
                    {template.colorName ? ` · ${template.colorName}` : ''}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{formatMoney(template.price)}</span>
                    <Badge tone={template.isActive ? 'success' : 'neutral'} dot>
                      {template.isActive ? 'Live' : 'Hidden'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex gap-1 border-t border-paper-line pt-3">
                    <button
                      type="button"
                      onClick={() => setComposing({ open: true, id: template.id })}
                      className="btn-ghost btn-sm flex-1"
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(template, 'isFeatured')}
                      className="btn-ghost btn-sm"
                      title={template.isFeatured ? 'Remove from featured' : 'Feature on home page'}
                    >
                      <Star className={clsx('h-3.5 w-3.5', template.isFeatured && 'fill-amber-400 text-amber-500')} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(template, 'isActive')}
                      className="btn-ghost btn-sm"
                      title={template.isActive ? 'Hide from storefront' : 'Publish'}
                    >
                      {template.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(template)}
                      className="btn-ghost btn-sm !text-red-500 hover:!bg-red-50"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <Pagination page={page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} />
        </>
      )}

      {composing.open && (
        <TemplateComposer
          templateId={composing.id}
          onClose={() => setComposing({ open: false })}
          onSaved={() => {
            setComposing({ open: false });
            load();
          }}
        />
      )}
    </>
  );
}
