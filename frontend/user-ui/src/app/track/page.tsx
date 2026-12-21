'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, PackageSearch, Truck } from 'lucide-react';
import { apiGet, errorMessage } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { PublicTracking } from '@/lib/types';
import { OrderTracker } from '@/components/orders/OrderTracker';
import { PageHeader, Spinner } from '@/components/ui';

/**
 * Tracking without an account: the order number plus the email or phone used
 * on the order. The contact check stops anyone from browsing other people's
 * orders by guessing numbers.
 */
export default function TrackPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [contact, setContact] = useState('');
  const [result, setResult] = useState<PublicTracking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiGet<PublicTracking>(
        `/api/orders/track/${encodeURIComponent(orderNumber.trim())}`,
        { anonymous: true, query: { contact: contact.trim() || undefined } },
      );
      setResult(data);
    } catch (err) {
      setError(errorMessage(err, 'We could not find that order'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Track your order"
        subtitle="Enter your order number and the email or phone you used — no sign-in needed."
      />

      <form onSubmit={onSubmit} className="card mt-8 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Order number *</label>
            <input
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value.toUpperCase())}
              required
              placeholder="TV-20261220-8F3A2B"
              className="input font-mono uppercase"
            />
          </div>
          <div>
            <label className="label">Email or phone</label>
            <input
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="you@example.com"
              className="input"
            />
          </div>
        </div>
        <button type="submit" disabled={loading || !orderNumber.trim()} className="btn-primary mt-5 w-full sm:w-auto">
          {loading ? <Spinner /> : <PackageSearch className="h-4 w-4" />} Track order
        </button>
        <p className="mt-3 text-xs text-ink-faint">
          Your order number is in the confirmation email, and on your invoice.
        </p>
      </form>

      {error && (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
          <p className="text-sm font-medium text-red-700">{error}</p>
          <p className="mt-2 text-xs text-red-600">
            Signed in?{' '}
            <Link href="/orders" className="font-semibold underline">
              See all your orders
            </Link>
          </p>
        </div>
      )}

      {result && (
        <div className="mt-8 space-y-6">
          <div className="card p-6">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-lg font-bold">{result.orderNumber}</p>
                <p className="mt-1 text-sm text-ink-muted">
                  Placed {formatDate(result.placedAt)} · shipping to {result.shipTo.city},{' '}
                  {result.shipTo.state} {result.shipTo.pincode}
                </p>
              </div>
              <span className="rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white">
                {result.statusLabel}
              </span>
            </div>

            <OrderTracker
              steps={result.steps}
              cancelled={['cancelled', 'returned', 'refunded'].includes(result.status)}
            />

            {result.trackingNumber && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper-sunk p-4">
                <span className="flex items-center gap-2.5 text-sm">
                  <Truck className="h-4 w-4 text-ink-muted" />
                  <strong>{result.courierName ?? 'Courier'}</strong> · AWB{' '}
                  <span className="font-mono">{result.trackingNumber}</span>
                </span>
                {result.trackingUrl && (
                  <a href={result.trackingUrl} target="_blank" rel="noreferrer" className="btn-outline btn-sm">
                    Courier site <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}

            {result.estimatedDelivery && result.status !== 'delivered' && (
              <p className="mt-4 text-sm text-ink-muted">
                Estimated delivery:{' '}
                <strong className="text-ink">{formatDate(result.estimatedDelivery)}</strong>
              </p>
            )}
          </div>

          <div className="card p-6">
            <h3 className="text-sm font-semibold">
              In this parcel ({result.itemCount} item{result.itemCount === 1 ? '' : 's'})
            </h3>
            <ul className="mt-4 space-y-2.5">
              {result.items.map((item, index) => (
                <li key={index} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    {item.productName}
                    <span className="text-ink-muted">
                      {' '}
                      · {[item.colorName, item.size].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-ink-muted">× {item.quantity}</span>
                </li>
              ))}
            </ul>
          </div>

          {result.timeline.length > 0 && (
            <div className="card p-6">
              <h3 className="text-sm font-semibold">History</h3>
              <ul className="mt-4 space-y-3">
                {result.timeline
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}
