'use client';

import Link from 'next/link';
import { Suspense, use, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  MapPin,
  Package,
  Palette,
  Truck,
  XCircle,
} from 'lucide-react';
import { API_URL, apiGet, apiPost, errorMessage, tokenStore } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { openRazorpayCheckout } from '@/lib/razorpay';
import { CheckoutSession, Order } from '@/lib/types';
import { OrderTracker } from '@/components/orders/OrderTracker';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { Badge, ErrorState, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

function OrderView({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { user, initialising } = useAuthStore();
  const justPlaced = params.get('placed') === '1';

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<'front' | 'back'>('front');

  useEffect(() => {
    if (!initialising && !user) {
      router.replace(`/login?next=${encodeURIComponent(`/orders/${orderNumber}`)}`);
    }
  }, [initialising, user, router, orderNumber]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOrder(await apiGet<Order>(`/api/orders/${orderNumber}`));
    } catch (err) {
      setError(errorMessage(err, 'Could not load that order'));
    } finally {
      setLoading(false);
    }
  }, [orderNumber]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function retryPayment() {
    if (!order) return;
    setBusy(true);
    try {
      const session = await apiPost<CheckoutSession>(`/api/orders/${order.id}/retry-payment`);
      await openRazorpayCheckout(session, {
        onSuccess: async (response) => {
          try {
            await apiPost('/api/payments/verify', response);
            toast.success('Payment received — your order is confirmed!');
            await load();
          } catch (err) {
            toast.error(errorMessage(err, 'We could not verify that payment'));
          } finally {
            setBusy(false);
          }
        },
        onDismiss: () => setBusy(false),
        onFailure: (reason) => {
          setBusy(false);
          toast.error(reason.description || 'The payment did not go through');
        },
      });
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!order) return;
    const reason = window.prompt('Tell us why you are cancelling (this helps us improve):');
    if (!reason || reason.trim().length < 3) return;

    setBusy(true);
    try {
      await apiPost(`/api/orders/${order.id}/cancel`, { reason: reason.trim() });
      toast.success('Order cancelled');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not cancel this order'));
    } finally {
      setBusy(false);
    }
  }

  async function downloadInvoice() {
    if (!order) return;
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
      toast.error(errorMessage(err, 'Invoice is not available yet'));
    }
  }

  if (initialising || loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <ErrorState message={error ?? 'Order not found'} onRetry={load} />
        <div className="mt-6 text-center">
          <Link href="/orders" className="btn-outline">
            Back to my orders
          </Link>
        </div>
      </div>
    );
  }

  const awaitingPayment = order.status === 'pending' && order.paymentStatus !== 'paid';
  const address = order.shippingAddress;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/orders" className="btn-ghost btn-sm -ml-3 mb-5">
        <ArrowLeft className="h-3.5 w-3.5" /> My orders
      </Link>

      {justPlaced && !awaitingPayment && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold text-emerald-900">Thank you — your order is confirmed!</p>
            <p className="mt-1 text-sm text-emerald-700">
              We have started on it. You will get updates here and by email as it moves along.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono text-2xl font-bold tracking-tight">{order.orderNumber}</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Placed {formatDateTime(order.placedAt)} · {order.itemCount} item
            {order.itemCount === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-white"
            style={{ backgroundColor: order.statusColor }}
          >
            {order.statusLabel}
          </span>
          {order.paymentStatus === 'paid' ? (
            <Badge tone="success">Paid</Badge>
          ) : order.paymentMethod === 'cod' ? (
            <Badge tone="info">Pay on delivery</Badge>
          ) : (
            <Badge tone="warning">Payment pending</Badge>
          )}
        </div>
      </div>

      {awaitingPayment && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div>
            <p className="font-semibold text-amber-900">This order is not paid yet</p>
            <p className="mt-1 text-sm text-amber-700">
              We hold it for you — finish the payment and we will start printing.
            </p>
          </div>
          <button type="button" onClick={retryPayment} disabled={busy} className="btn-accent">
            {busy ? <Spinner /> : <CreditCard className="h-4 w-4" />} Pay {formatMoney(order.grandTotal)}
          </button>
        </div>
      )}

      {/* ------------------------------ tracking ----------------------------- */}
      <section className="card mt-8 p-6">
        <h2 className="mb-6 text-base font-semibold">Order progress</h2>
        <OrderTracker
          steps={order.trackingSteps}
          cancelled={['cancelled', 'returned', 'refunded'].includes(order.status)}
        />

        {order.tracking.trackingNumber && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper-sunk p-4">
            <div className="flex items-center gap-2.5 text-sm">
              <Truck className="h-4 w-4 text-ink-muted" />
              <span>
                <strong>{order.tracking.courierName ?? 'Courier'}</strong> · AWB{' '}
                <span className="font-mono">{order.tracking.trackingNumber}</span>
              </span>
            </div>
            {order.tracking.trackingUrl && (
              <a
                href={order.tracking.trackingUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-outline btn-sm"
              >
                Track with courier <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {order.tracking.estimatedDelivery && order.status !== 'delivered' && (
          <p className="mt-4 text-sm text-ink-muted">
            Estimated delivery: <strong className="text-ink">{formatDate(order.tracking.estimatedDelivery)}</strong>
          </p>
        )}

        {order.timeline.length > 0 && (
          <details className="mt-6 border-t border-paper-line pt-4">
            <summary className="cursor-pointer text-sm font-semibold text-ink-muted hover:text-ink">
              Full history ({order.timeline.length})
            </summary>
            <ul className="mt-4 space-y-3">
              {order.timeline
                .slice()
                .reverse()
                .map((entry, index) => (
                  <li key={index} className="flex gap-3 text-sm">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-paper-line" />
                    <div>
                      <p className="font-medium">{entry.title}</p>
                      {entry.message && <p className="text-ink-muted">{entry.message}</p>}
                      <p className="mt-0.5 text-[11px] text-ink-faint">
                        {formatDateTime(entry.createdAt)}
                        {entry.location ? ` · ${entry.location}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
            </ul>
          </details>
        )}
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ------------------------------- items ------------------------------ */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">What you ordered</h2>
            <div className="flex rounded-full bg-paper-sunk p-1">
              {(['front', 'back'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSide(value)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                    side === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {order.items.map((item) => (
              <article key={item.id} className="card flex gap-4 p-4">
                <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-paper-sunk">
                  <TshirtCanvas
                    colorHex={item.colorHex ?? '#FFFFFF'}
                    side={side}
                    printArea={side === 'front' ? item.printAreaFront : item.printAreaBack}
                    layers={item.layers}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{item.productName}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {[item.colorName, `Size ${item.size}`].filter(Boolean).join(' · ')} × {item.quantity}
                  </p>
                  {item.isCustomized && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                      <Palette className="h-3 w-3" /> Custom print
                    </span>
                  )}
                  <p className="mt-3 text-sm font-bold">{formatMoney(item.lineTotal)}</p>
                </div>
              </article>
            ))}
          </div>

          {order.customerNote && (
            <div className="mt-4 rounded-xl bg-paper-sunk p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Your note</p>
              <p className="mt-1.5 text-ink">{order.customerNote}</p>
            </div>
          )}
        </section>

        {/* ------------------------------ summary ----------------------------- */}
        <aside className="space-y-5">
          <div className="card p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-ink-muted" /> Delivering to
            </h3>
            <p className="text-sm font-medium">{address.fullName}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
            </p>
            <p className="text-sm text-ink-muted">
              {address.city}, {address.state} — {address.pincode}
            </p>
            <p className="mt-1.5 text-sm text-ink-muted">{address.phone}</p>
          </div>

          <div className="card p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Package className="h-4 w-4 text-ink-muted" /> Payment summary
            </h3>
            <dl className="space-y-2.5 text-sm">
              <Row label="Subtotal" value={formatMoney(order.subtotal)} />
              {order.discountTotal > 0 && (
                <Row
                  label={`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`}
                  value={`− ${formatMoney(order.discountTotal)}`}
                  positive
                />
              )}
              <Row label="Shipping" value={order.shippingFee ? formatMoney(order.shippingFee) : 'FREE'} />
              <Row label="GST" value={formatMoney(order.taxTotal)} />
            </dl>
            <div className="mt-4 flex items-baseline justify-between border-t border-paper-line pt-3">
              <span className="font-semibold">Total</span>
              <span className="text-xl font-bold">{formatMoney(order.grandTotal)}</span>
            </div>
            <p className="mt-2 text-xs text-ink-muted">
              {order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Paid online via Razorpay'}
            </p>
          </div>

          <div className="space-y-2">
            {order.hasInvoice && (
              <button type="button" onClick={downloadInvoice} className="btn-outline w-full">
                <Download className="h-4 w-4" /> Download invoice
              </button>
            )}
            {order.canCancel && (
              <button
                type="button"
                onClick={cancelOrder}
                disabled={busy}
                className="btn w-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
              >
                <XCircle className="h-4 w-4" /> Cancel order
              </button>
            )}
          </div>

          {order.cancelReason && (
            <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
              <p className="text-xs font-semibold uppercase tracking-wide">Cancellation reason</p>
              <p className="mt-1">{order.cancelReason}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={positive ? 'font-medium text-emerald-600' : 'font-medium'}>{value}</dd>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = use(params);
  return (
    <Suspense fallback={<div className="grid min-h-[50vh] place-items-center"><Spinner /></div>}>
      <OrderView orderNumber={orderNumber} />
    </Suspense>
  );
}
