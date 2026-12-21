'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { CreditCard, Download, FileText, Package, Truck } from 'lucide-react';
import { API_URL, apiList, errorMessage, tokenStore } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { OrderListItem } from '@/lib/types';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'In progress' },
  { value: 'completed', label: 'Delivered' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function OrdersPage() {
  const router = useRouter();
  const { user, initialising } = useAuthStore();

  const [bucket, setBucket] = useState('all');
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialising && !user) router.replace('/login?next=/orders');
  }, [initialising, user, router]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);
    apiList<OrderListItem>('/api/orders', { query: { bucket, limit: 50 } })
      .then((result) => setOrders(result.items))
      .catch((err) => setError(errorMessage(err, 'Could not load your orders')))
      .finally(() => setLoading(false));
  }, [user, bucket]);

  /** The invoice endpoint needs the bearer token, so fetch it as a blob. */
  async function downloadInvoice(order: OrderListItem) {
    try {
      const response = await fetch(`${API_URL}/api/orders/${order.id}/invoice?download=true`, {
        headers: { Authorization: `Bearer ${tokenStore.access ?? ''}` },
      });
      if (!response.ok) throw new Error('Invoice is not ready yet');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${order.invoiceNumber ?? order.orderNumber}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(errorMessage(err, 'Invoice is not available yet'));
    }
  }

  if (initialising || !user) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader title="My orders" subtitle="Everything you have ordered, newest first." />

      <div className="mt-6 flex flex-wrap gap-2 border-b border-paper-line pb-4">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setBucket(tab.value)}
            className={clsx(
              'rounded-full px-4 py-1.5 text-sm font-semibold transition',
              bucket === tab.value ? 'bg-ink text-white' : 'bg-paper-sunk text-ink-muted hover:text-ink',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="skeleton h-32 rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="No orders here yet"
            description="When you place an order it will show up here with live tracking."
            action={
              <Link href="/shop" className="btn-accent">
                Start shopping
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <article key={order.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Link
                      href={`/orders/${order.orderNumber}`}
                      className="font-mono text-sm font-bold hover:text-brand-600"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="mt-1 text-xs text-ink-muted">
                      Placed {formatDate(order.placedAt)} · {order.itemCount} item
                      {order.itemCount === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-full px-2.5 py-1 text-xs font-semibold text-white"
                      style={{ backgroundColor: order.statusColor }}
                    >
                      {order.statusLabel}
                    </span>
                    {order.paymentStatus === 'pending' && order.status === 'pending' && (
                      <Badge tone="warning">Payment pending</Badge>
                    )}
                    {order.paymentStatus === 'paid' && <Badge tone="success">Paid</Badge>}
                    {order.paymentMethod === 'cod' && order.paymentStatus !== 'paid' && (
                      <Badge tone="info">Cash on delivery</Badge>
                    )}
                  </div>
                </div>

                {order.trackingNumber && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
                    <Truck className="h-3.5 w-3.5" />
                    {order.courierName} · AWB {order.trackingNumber}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-paper-line pt-4">
                  <p className="text-lg font-bold">{formatMoney(order.grandTotal)}</p>

                  <div className="flex flex-wrap gap-2">
                    {order.status === 'pending' && order.paymentStatus !== 'paid' && (
                      <Link href={`/orders/${order.orderNumber}`} className="btn-accent btn-sm">
                        <CreditCard className="h-3.5 w-3.5" /> Complete payment
                      </Link>
                    )}
                    {order.hasInvoice && (
                      <button type="button" onClick={() => downloadInvoice(order)} className="btn-outline btn-sm">
                        <Download className="h-3.5 w-3.5" /> Invoice
                      </button>
                    )}
                    <Link href={`/orders/${order.orderNumber}`} className="btn-outline btn-sm">
                      <FileText className="h-3.5 w-3.5" /> Details
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
