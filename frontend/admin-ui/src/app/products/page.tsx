'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Pencil, Plus, Search, Shirt, Trash2 } from 'lucide-react';
import { apiDelete, apiList, apiPatch, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Product } from '@/lib/types';
import {
  Badge,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  TableSkeleton,
} from '@/components/ui';

export default function ProductsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiList<Product>('/api/admin/products', {
        query: { page, limit: 20, search: search || undefined, status, sort: 'newest' },
      });
      setProducts(result.items);
      setMeta({ total: result.meta.total, totalPages: result.meta.totalPages });
    } catch (err) {
      setError(errorMessage(err, 'Could not load the catalog'));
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

  async function remove(product: Product) {
    if (!window.confirm(`Delete "${product.name}"? Products used in past orders are deactivated instead.`)) {
      return;
    }
    try {
      await apiDelete(`/api/admin/products/${product.id}`);
      toast.success('Removed from the catalog');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete this product'));
    }
  }

  async function updateStock(variantId: number, stock: number) {
    try {
      await apiPatch(`/api/admin/variants/${variantId}/stock`, { stock });
      toast.success('Stock updated');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update stock'));
    }
  }

  return (
    <>
      <PageHeader
        title="T-shirts"
        subtitle="The blanks customers buy and customise. Colours, sizes and stock live here."
        action={
          <Link href="/products/new" className="btn-primary btn-sm">
            <Plus className="h-3.5 w-3.5" /> Add t-shirt
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or SKU…"
            className="input pl-9"
          />
        </div>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="input !w-auto">
          <option value="all">All products</option>
          <option value="active">Active only</option>
          <option value="inactive">Inactive only</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Shirt className="h-5 w-5" />}
          title="No t-shirts yet"
          description="Add your first blank so customers have something to design on."
          action={
            <Link href="/products/new" className="btn-primary">
              <Plus className="h-4 w-4" /> Add your first t-shirt
            </Link>
          }
        />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Colours</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <>
                    <tr key={product.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span
                            className="h-10 w-9 shrink-0 rounded border border-paper-line"
                            style={{ backgroundColor: product.colors[0]?.colorHex ?? '#fff' }}
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/products/${product.id}`}
                              className="block truncate text-sm font-semibold hover:text-accent-600"
                            >
                              {product.name}
                            </Link>
                            <p className="truncate text-[11px] text-ink-faint">
                              {product.sku ?? '—'} · {product.gender} · {product.soldCount} sold
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="text-sm text-ink-muted">{product.categoryName ?? '—'}</td>
                      <td>
                        <p className="text-sm font-semibold">{formatMoney(product.effectivePrice)}</p>
                        {product.salePrice && (
                          <p className="text-[11px] text-ink-faint line-through">
                            {formatMoney(product.basePrice)}
                          </p>
                        )}
                      </td>
                      <td>
                        <div className="flex gap-1">
                          {product.colors.slice(0, 5).map((color) => (
                            <span
                              key={color.id}
                              title={color.colorName}
                              className="h-4 w-4 rounded-full border border-paper-line"
                              style={{ backgroundColor: color.colorHex }}
                            />
                          ))}
                          {product.colors.length > 5 && (
                            <span className="text-[11px] text-ink-faint">+{product.colors.length - 5}</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setExpanded(expanded === product.id ? null : product.id)}
                          className={clsx(
                            'text-sm font-semibold hover:underline',
                            product.totalStock === 0
                              ? 'text-red-600'
                              : product.totalStock < 20
                                ? 'text-amber-600'
                                : 'text-ink',
                          )}
                        >
                          {product.totalStock} units
                        </button>
                      </td>
                      <td>
                        <div className="flex flex-col gap-1">
                          <Badge tone={product.isActive ? 'success' : 'neutral'} dot>
                            {product.isActive ? 'Active' : 'Hidden'}
                          </Badge>
                          {product.isFeatured && <Badge tone="accent">Featured</Badge>}
                        </div>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Link
                            href={`/products/${product.id}`}
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-paper-sunk hover:text-ink"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => remove(product)}
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {expanded === product.id && (
                      <tr key={`${product.id}-stock`}>
                        <td colSpan={7} className="bg-paper-soft">
                          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-ink-muted">
                            Stock by colour and size — edit inline
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {product.variants.map((variant) => {
                              const color = product.colors.find((item) => item.id === variant.colorId);
                              return (
                                <label
                                  key={variant.id}
                                  className="flex items-center gap-2 rounded-lg border border-paper-line bg-paper px-3 py-2"
                                >
                                  <span
                                    className="h-4 w-4 shrink-0 rounded-full border border-paper-line"
                                    style={{ backgroundColor: color?.colorHex ?? '#fff' }}
                                    title={color?.colorName}
                                  />
                                  <span className="w-10 shrink-0 text-xs font-semibold">{variant.size}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    defaultValue={variant.stock}
                                    onBlur={(event) => {
                                      const next = Number(event.target.value);
                                      if (next !== variant.stock) updateStock(variant.id, next);
                                    }}
                                    className="input !py-1 text-xs"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination page={page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} />
        </>
      )}
    </>
  );
}
