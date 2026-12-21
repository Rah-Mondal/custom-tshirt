'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Download,
  FileText,
  Filter,
  Printer,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { apiGet, apiList, apiPost, downloadFile, errorMessage, openFileInTab } from '@/lib/api';
import { formatDate, formatMoney, timeAgo } from '@/lib/format';
import { OrderCounts, OrderListItem } from '@/lib/types';
import {
  Badge,
  EmptyState,
  ErrorState,
  Pagination,
  PageHeader,
  Spinner,
  TableSkeleton,
} from '@/components/ui';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'active', label: 'In progress' },
  { value: 'completed', label: 'Delivered' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'cancelled', label: 'Cancelled' },
];

function OrdersBrowser() {
  const router = useRouter();
  const params = useSearchParams();

  const [bucket, setBucket] = useState(params.get('bucket') ?? 'all');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [paymentStatus, setPaymentStatus] = useState(params.get('paymentStatus') ?? '');
  const [hasInvoice, setHasInvoice] = useState(params.get('hasInvoice') ?? '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [counts, setCounts] = useState<OrderCounts | null>(null);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const query = {
    bucket: bucket !== 'all' ? bucket : undefined,
    search: search || undefined,
    status: status || undefined,
    paymentStatus: paymentStatus || undefined,
    hasInvoice: hasInvoice || undefined,
    from: from || undefined,
    to: to || undefined,
    sort,
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiList<OrderListItem>('/api/admin/orders', {
        query: { ...query, page, limit: 25 },
      });
      setOrders(result.items);
      setMeta({ total: result.meta.total, totalPages: result.meta.totalPages });
      setSelected([]);
    } catch (err) {
      setError(errorMessage(err, 'Could not load orders'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket, search, status, paymentStatus, hasInvoice, from, to, sort, page]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    apiGet<OrderCounts>('/api/admin/orders/counts').then(setCounts).catch(() => undefined);
  }, [bucket]);

  useEffect(() => {
    setPage(1);
  }, [bucket, search, status, paymentStatus, hasInvoice, from, to, sort]);

  // Keep the URL shareable so a filtered view can be bookmarked.
  useEffect(() => {
    const next = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value && value !== 'newest') next.set(key, String(value));
    });
    const qs = next.toString();
    router.replace(qs ? `/orders?${qs}` : '/orders', { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket, search, status, paymentStatus, hasInvoice, from, to, sort]);

  async function exportCsv() {
    try {
      await downloadFile(
        `/api/admin/orders/export?${new URLSearchParams(
          Object.entries(query).filter(([, v]) => v) as [string, string][],
        )}`,
        `orders-${Date.now()}.csv`,
      );
      toast.success('Export downloaded');
    } catch (err) {
      toast.error(errorMessage(err, 'Export failed'));
    }
  }

  async function bulkInvoices() {
    if (!selected.length) return;
    setBulkBusy(true);
    try {
      const results = await apiPost<Array<{ ok: boolean; error?: string }>>(
        '/api/admin/orders/invoices/bulk',
        { orderIds: selected },
      );
      const ok = results.filter((item) => item.ok).length;
      const failed = results.length - ok;
      toast.success(`${ok} invoice(s) ready${failed ? `, ${failed} skipped` : ''}`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not generate invoices'));
    } finally {
      setBulkBusy(false);
    }
  }

  function toggleAll() {
    setSelected((prev) => (prev.length === orders.length ? [] : orders.map((order) => order.id)));
  }

  const activeFilters = [status, paymentStatus, hasInvoice, from, to].filter(Boolean).length;

  function clearFilters() {
    setStatus('');
    setPaymentStatus('');
    setHasInvoice('');
    setFrom('');
    setTo('');
  }

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Every order, with invoices, status changes and delivery tracking."
        action={
          <>
            <button type="button" onClick={exportCsv} className="btn-outline btn-sm">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              className="btn-outline btn-sm"
            >
              <Filter className="h-3.5 w-3.5" /> Filters
              {activeFilters > 0 && (
                <span className="grid h-4 w-4 place-items-center rounded-full bg-ink text-[10px] text-white">
                  {activeFilters}
                </span>
              )}
            </button>
          </>
        }
      />

      {/* ------------------------------- tabs ------------------------------- */}
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const count = counts?.[tab.value as keyof OrderCounts];
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setBucket(tab.value)}
              className={clsx(
                'flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition',
                bucket === tab.value ? 'bg-ink text-white' : 'bg-paper text-ink-muted hover:text-ink',
              )}
            >
              {tab.label}
              {count !== undefined && (
                <span
                  className={clsx(
                    'rounded-full px-1.5 text-[10px] font-bold',
                    bucket === tab.value ? 'bg-white/20' : 'bg-paper-sunk',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ------------------------------ search ------------------------------ */}
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Order number, customer, email, phone, AWB…"
            className="input pl-9"
          />
        </div>
        <select value={sort} onChange={(event) => setSort(event.target.value)} className="input !w-auto">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="total_desc">Highest value</option>
          <option value="total_asc">Lowest value</option>
        </select>
      </div>

      {filtersOpen && (
        <div className="mb-4 grid gap-4 rounded-xl border border-paper-line bg-paper p-5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="label">Order status</label>
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="input">
              <option value="">Any</option>
              {[
                'pending', 'confirmed', 'processing', 'printing', 'packed',
                'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded',
              ].map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Payment</label>
            <select
              value={paymentStatus}
              onChange={(event) => setPaymentStatus(event.target.value)}
              className="input"
            >
              <option value="">Any</option>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
          <div>
            <label className="label">Invoice</label>
            <select
              value={hasInvoice}
              onChange={(event) => setHasInvoice(event.target.value)}
              className="input"
            >
              <option value="">Any</option>
              <option value="true">Generated</option>
              <option value="false">Not generated</option>
            </select>
          </div>
          <div>
            <label className="label">From</label>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="input" />
          </div>
          <div>
            <label className="label">To</label>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="input" />
          </div>
          {activeFilters > 0 && (
            <button type="button" onClick={clearFilters} className="btn-ghost btn-sm justify-self-start">
              <X className="h-3.5 w-3.5" /> Clear filters
            </button>
          )}
        </div>
      )}

      {/* ----------------------------- bulk bar ----------------------------- */}
      {selected.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3">
          <p className="text-sm font-semibold text-accent-800">
            {selected.length} order{selected.length === 1 ? '' : 's'} selected
          </p>
          <button
            type="button"
            onClick={bulkInvoices}
            disabled={bulkBusy}
            className="btn-accent btn-sm ml-auto"
          >
            {bulkBusy ? <Spinner className="h-3.5 w-3.5" /> : <Printer className="h-3.5 w-3.5" />}
            Generate invoices &amp; labels
          </button>
          <button type="button" onClick={() => setSelected([])} className="btn-ghost btn-sm">
            Clear
          </button>
        </div>
      )}

      {/* ------------------------------ table ------------------------------- */}
      {loading ? (
        <TableSkeleton rows={8} cols={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-5 w-5" />}
          title="No orders match this view"
          description="Try a different tab, or clear the filters."
        />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-10">
                    <input
                      type="checkbox"
                      checked={selected.length === orders.length && orders.length > 0}
                      onChange={toggleAll}
                      className="h-4 w-4 accent-accent-600"
                      aria-label="Select all"
                    />
                  </th>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Ship to</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.includes(order.id)}
                        onChange={() =>
                          setSelected((prev) =>
                            prev.includes(order.id)
                              ? prev.filter((id) => id !== order.id)
                              : [...prev, order.id],
                          )
                        }
                        className="h-4 w-4 accent-accent-600"
                        aria-label={`Select ${order.orderNumber}`}
                      />
                    </td>
                    <td>
                      <Link
                        href={`/orders/${order.id}`}
                        className="font-mono text-xs font-bold hover:text-accent-600"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="text-[11px] text-ink-faint" title={formatDate(order.placedAt)}>
                        {timeAgo(order.placedAt)} · {order.itemCount} item
                        {order.itemCount === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td>
                      <p className="text-sm font-medium">{order.customerName}</p>
                      <p className="text-[11px] text-ink-faint">{order.customerPhone}</p>
                    </td>
                    <td className="text-xs text-ink-muted">
                      {order.city}, {order.state}
                      <br />
                      <span className="font-mono">{order.pincode}</span>
                    </td>
                    <td>
                      <Badge
                        tone={
                          order.paymentStatus === 'paid'
                            ? 'success'
                            : order.paymentStatus === 'failed'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {order.paymentStatus}
                      </Badge>
                      <p className="mt-1 text-[10px] uppercase text-ink-faint">
                        {order.paymentMethod === 'cod' ? 'COD' : 'Online'}
                      </p>
                    </td>
                    <td>
                      <span
                        className="inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold text-white"
                        style={{ backgroundColor: order.statusColor }}
                      >
                        {order.statusLabel}
                      </span>
                      {order.trackingNumber && (
                        <p className="mt-1 font-mono text-[10px] text-ink-faint">{order.trackingNumber}</p>
                      )}
                    </td>
                    <td className="text-right text-sm font-bold">{formatMoney(order.grandTotal)}</td>
                    <td>
                      <div className="flex justify-end gap-1">
                        {order.hasInvoice ? (
                          <button
                            type="button"
                            title="Open invoice / label"
                            onClick={() =>
                              openFileInTab(`/api/admin/orders/${order.id}/invoice`).catch((err) =>
                                toast.error(errorMessage(err)),
                              )
                            }
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-paper-sunk hover:text-ink"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        ) : null}
                        <Link
                          href={`/orders/${order.id}`}
                          title="Open order"
                          className="rounded-lg p-1.5 text-ink-muted hover:bg-paper-sunk hover:text-ink"
                        >
                          <FileText className="h-4 w-4" />
                        </Link>
                      </div>
                    </td>
                  </tr>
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

export default function OrdersPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <OrdersBrowser />
    </Suspense>
  );
}
