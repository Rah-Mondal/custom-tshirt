'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  AlertTriangle,
  CreditCard,
  FileWarning,
  IndianRupee,
  Package,
  Palette,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import { apiGet, errorMessage } from '@/lib/api';
import { formatMoney, formatMoneyShort, timeAgo, titleCase } from '@/lib/format';
import { DashboardPayload } from '@/lib/types';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { Badge, ErrorState, PageHeader, Spinner, StatTile } from '@/components/ui';

const RANGES = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: '12m', label: '12 months' },
];

export default function DashboardPage() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiGet<DashboardPayload>('/api/admin/dashboard', { query: { range } }));
    } catch (err) {
      setError(errorMessage(err, 'Could not load the dashboard'));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Spinner /> Loading your numbers…
        </div>
      </div>
    );
  }

  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const { stats, series, topProducts, topDesigns, recentOrders, workQueue } = data;
  const queue = stats.actionQueue;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="How the store is doing, and what needs you today."
        action={
          <div className="flex rounded-lg bg-paper-sunk p-1">
            {RANGES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setRange(item.value)}
                className={clsx(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition',
                  range === item.value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        }
      />

      {/* --------------------------- action queue --------------------------- */}
      {(queue.newOrders > 0 || queue.readyToShip > 0 || queue.invoicesPending > 0) && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <QueueCard
            href="/orders?bucket=new"
            icon={<ShoppingCart className="h-4 w-4" />}
            count={queue.newOrders}
            label="New orders to action"
            tone="accent"
          />
          <QueueCard
            href="/orders?status=processing,printing,packed"
            icon={<Truck className="h-4 w-4" />}
            count={queue.readyToShip}
            label="In production / ready to ship"
            tone="info"
          />
          <QueueCard
            href="/orders?hasInvoice=false"
            icon={<FileWarning className="h-4 w-4" />}
            count={queue.invoicesPending}
            label="Invoices not generated"
            tone="warning"
          />
          <QueueCard
            href="/orders?bucket=unpaid"
            icon={<CreditCard className="h-4 w-4" />}
            count={queue.awaitingPayment}
            label="Awaiting payment"
            tone="neutral"
          />
        </div>
      )}

      {/* ------------------------------- stats ------------------------------ */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Revenue"
          value={formatMoneyShort(stats.revenue)}
          change={stats.comparedToPrevious ? stats.revenueChange : undefined}
          sub={stats.comparedToPrevious ? 'vs previous period' : undefined}
          icon={<IndianRupee className="h-4 w-4" />}
          tone="accent"
        />
        <StatTile
          label="Orders"
          value={stats.orders}
          change={stats.comparedToPrevious ? stats.ordersChange : undefined}
          sub={`${stats.unitsSold} tees sold`}
          icon={<ShoppingCart className="h-4 w-4" />}
        />
        <StatTile
          label="Average order"
          value={formatMoney(stats.averageOrderValue)}
          sub={`${stats.uniqueCustomers} customers`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="success"
        />
        <StatTile
          label="Catalog"
          value={stats.catalog.products}
          sub={`${stats.catalog.templates} designs · ${stats.catalog.designs} artworks`}
          icon={<Package className="h-4 w-4" />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* ------------------------------ chart ----------------------------- */}
        <section className="card p-5 lg:col-span-2">
          <h2 className="mb-1 text-base font-semibold">Revenue</h2>
          <p className="mb-4 text-xs text-ink-muted">
            Hover the line to see a specific day. Cancelled and refunded orders are excluded.
          </p>
          <RevenueChart data={series} />
        </section>

        {/* --------------------------- work queue --------------------------- */}
        <section className="card flex flex-col p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Needs attention</h2>
            <Link href="/orders?bucket=active" className="text-xs font-semibold text-accent-600 hover:underline">
              View all
            </Link>
          </div>

          {workQueue.length === 0 ? (
            <p className="flex flex-1 items-center justify-center text-sm text-ink-muted">
              Nothing pending — you are all caught up.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {workQueue.slice(0, 7).map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex items-center gap-3 rounded-lg border border-paper-line p-3 transition hover:border-ink-faint hover:bg-paper-soft"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs font-bold">{order.orderNumber}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {order.customerName} · {timeAgo(order.placedAt)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-bold">{formatMoney(order.grandTotal)}</p>
                      <Badge tone={order.hasInvoice ? 'info' : 'warning'}>
                        {titleCase(order.status)}
                      </Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* --------------------------- recent orders ------------------------ */}
        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Latest orders</h2>
            <Link href="/orders" className="text-xs font-semibold text-accent-600 hover:underline">
              All orders
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">No orders yet.</p>
          ) : (
            <div className="table-wrap !border-0 !shadow-none">
              <table className="table !min-w-0">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-xs font-bold hover:text-accent-600"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-[11px] text-ink-faint">{timeAgo(order.placedAt)}</p>
                      </td>
                      <td className="text-sm">{order.customerName}</td>
                      <td>
                        <Badge
                          tone={
                            order.status === 'delivered'
                              ? 'success'
                              : order.status === 'cancelled'
                                ? 'danger'
                                : order.status === 'pending'
                                  ? 'warning'
                                  : 'info'
                          }
                          dot
                        >
                          {titleCase(order.status)}
                        </Badge>
                      </td>
                      <td className="text-right text-sm font-semibold">{formatMoney(order.grandTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ----------------------------- low stock -------------------------- */}
        <section className="card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> Low stock
          </h2>
          <p className="mb-4 text-xs text-ink-muted">Five or fewer left.</p>

          {stats.lowStock.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">Stock levels are healthy.</p>
          ) : (
            <ul className="space-y-2">
              {stats.lowStock.map((item) => (
                <li
                  key={item.variantId}
                  className="flex items-center justify-between gap-3 rounded-lg bg-paper-sunk px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{item.productName}</p>
                    <p className="text-[11px] text-ink-muted">
                      {[item.colorName, item.size].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Badge tone={item.stock === 0 ? 'danger' : 'warning'}>
                    {item.stock === 0 ? 'Out' : `${item.stock} left`}
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          <Link href="/products" className="btn-outline btn-sm mt-4 w-full">
            Manage stock
          </Link>
        </section>
      </div>

      {/* --------------------------- top performers -------------------------- */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Package className="h-4 w-4 text-ink-muted" /> Best selling t-shirts
          </h2>
          {topProducts.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">No sales yet.</p>
          ) : (
            <ul className="space-y-3">
              {topProducts.map((product, index) => (
                <li key={product.id} className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-paper-sunk text-xs font-bold text-ink-muted">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{product.name}</span>
                    <span className="block text-[11px] text-ink-muted">{product.units} sold</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold">{formatMoney(product.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Palette className="h-4 w-4 text-ink-muted" /> Most used artwork
          </h2>
          {topDesigns.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">No designs used yet.</p>
          ) : (
            <ul className="grid grid-cols-4 gap-3">
              {topDesigns.map((design) => (
                <li key={design.id} className="text-center">
                  <div className="grid aspect-square place-items-center rounded-lg border border-paper-line bg-paper-soft p-2">
                    {design.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={design.image} alt={design.name} className="h-full w-full object-contain" />
                    ) : (
                      <Palette className="h-5 w-5 text-ink-faint" />
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-[11px] font-medium">{design.name}</p>
                  <p className="text-[10px] text-ink-faint">{design.usageCount} uses</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <Link href="/customers" className="card flex items-center gap-3 p-5 transition hover:shadow-lift">
          <Users className="h-5 w-5 text-ink-muted" />
          <div>
            <p className="text-lg font-bold">{stats.catalog.customers}</p>
            <p className="text-xs text-ink-muted">Registered customers</p>
          </div>
        </Link>
        <Link href="/templates" className="card flex items-center gap-3 p-5 transition hover:shadow-lift">
          <Palette className="h-5 w-5 text-ink-muted" />
          <div>
            <p className="text-lg font-bold">{stats.catalog.templates}</p>
            <p className="text-xs text-ink-muted">Published designs</p>
          </div>
        </Link>
        <Link href="/designs" className="card flex items-center gap-3 p-5 transition hover:shadow-lift">
          <Package className="h-5 w-5 text-ink-muted" />
          <div>
            <p className="text-lg font-bold">{stats.catalog.designs}</p>
            <p className="text-xs text-ink-muted">Artworks in the library</p>
          </div>
        </Link>
      </section>
    </>
  );
}

function QueueCard({
  href,
  icon,
  count,
  label,
  tone,
}: {
  href: string;
  icon: React.ReactNode;
  count: number;
  label: string;
  tone: 'accent' | 'info' | 'warning' | 'neutral';
}) {
  const tones = {
    accent: 'border-accent-200 bg-accent-50 text-accent-700',
    info: 'border-sky-200 bg-sky-50 text-sky-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-700',
    neutral: 'border-paper-line bg-paper text-ink-muted',
  }[tone];

  return (
    <Link
      href={href}
      className={clsx('flex items-center gap-3 rounded-xl border p-4 transition hover:shadow-card', tones)}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/70">{icon}</span>
      <div className="min-w-0">
        <p className="text-xl font-bold leading-tight">{count}</p>
        <p className="truncate text-[11px] font-medium">{label}</p>
      </div>
    </Link>
  );
}
