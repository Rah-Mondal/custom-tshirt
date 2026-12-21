'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  ArrowLeft,
  Ban,
  Check,
  Download,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Phone,
  Printer,
  RefreshCcw,
  Save,
  Truck,
  User,
} from 'lucide-react';
import {
  apiGet,
  apiPatch,
  apiPost,
  downloadFile,
  errorMessage,
  openFileInTab,
} from '@/lib/api';
import { formatDate, formatDateInput, formatDateTime, formatMoney, titleCase } from '@/lib/format';
import { Order, OrderStatus } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { Badge, ErrorState, Modal, Spinner } from '@/components/ui';

const COURIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'Ecom Express', 'India Post', 'Shadowfax', 'XpressBees'];

export default function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<'front' | 'back'>('front');

  const [statusModal, setStatusModal] = useState<OrderStatus | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusLocation, setStatusLocation] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);

  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [estimatedDelivery, setEstimatedDelivery] = useState('');
  const [adminNote, setAdminNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiGet<Order>(`/api/admin/orders/${id}`);
      setOrder(result);
      setCourierName(result.tracking.courierName ?? '');
      setTrackingNumber(result.tracking.trackingNumber ?? '');
      setTrackingUrl(result.tracking.trackingUrl ?? '');
      setEstimatedDelivery(formatDateInput(result.tracking.estimatedDelivery));
      setAdminNote(result.adminNote ?? '');
    } catch (err) {
      setError(errorMessage(err, 'Could not load that order'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function applyStatus() {
    if (!statusModal || !order) return;
    setBusy(true);
    try {
      const updated = await apiPatch<Order>(`/api/admin/orders/${order.id}/status`, {
        status: statusModal,
        message: statusMessage || undefined,
        location: statusLocation || undefined,
        notifyCustomer,
      });
      setOrder(updated);
      toast.success(`Order marked as ${updated.statusLabel.toLowerCase()}`);
      setStatusModal(null);
      setStatusMessage('');
      setStatusLocation('');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the status'));
    } finally {
      setBusy(false);
    }
  }

  async function saveTracking(markShipped: boolean) {
    if (!order) return;
    setBusy(true);
    try {
      const updated = await apiPatch<Order>(`/api/admin/orders/${order.id}/tracking`, {
        courierName,
        trackingNumber,
        trackingUrl,
        estimatedDelivery,
        markShipped,
      });
      setOrder(updated);
      toast.success(markShipped ? 'Marked as shipped and customer notified' : 'Tracking saved');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save tracking'));
    } finally {
      setBusy(false);
    }
  }

  async function saveNote() {
    if (!order) return;
    setBusy(true);
    try {
      await apiPatch(`/api/admin/orders/${order.id}/note`, { adminNote });
      toast.success('Internal note saved');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function generateInvoice(force = false) {
    if (!order) return;
    setBusy(true);
    try {
      const result = await apiPost<{ invoiceNumber: string; regenerated: boolean }>(
        `/api/admin/orders/${order.id}/invoice`,
        { force },
      );
      toast.success(
        result.regenerated
          ? `Invoice ${result.invoiceNumber} generated`
          : `Invoice ${result.invoiceNumber} already exists`,
      );
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not generate the invoice'));
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!order) return;
    const reason = window.prompt('Why is this order being cancelled?');
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    try {
      const updated = await apiPost<Order>(`/api/admin/orders/${order.id}/cancel`, {
        reason: reason.trim(),
      });
      setOrder(updated);
      toast.success('Order cancelled and stock returned');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not cancel this order'));
    } finally {
      setBusy(false);
    }
  }

  async function refund() {
    if (!order) return;
    if (!window.confirm(`Refund ${formatMoney(order.grandTotal)} to the customer?`)) return;
    setBusy(true);
    try {
      const result = await apiPost<{ amount: number }>(`/api/admin/orders/${order.id}/refund`, {});
      toast.success(`Refund of ${formatMoney(result.amount)} initiated`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Refund failed'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <>
        <ErrorState message={error ?? 'Order not found'} onRetry={load} />
        <div className="mt-5 text-center">
          <Link href="/orders" className="btn-outline">
            Back to orders
          </Link>
        </div>
      </>
    );
  }

  const address = order.shippingAddress;
  const customised = order.items.filter((item) => item.isCustomized);

  return (
    <>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/orders" className="btn-ghost btn-sm -ml-3">
          <ArrowLeft className="h-3.5 w-3.5" /> All orders
        </Link>

        <div className="flex flex-wrap gap-2">
          {order.hasInvoice ? (
            <>
              <button
                type="button"
                onClick={() =>
                  openFileInTab(`/api/admin/orders/${order.id}/invoice`).catch((err) =>
                    toast.error(errorMessage(err)),
                  )
                }
                className="btn-primary btn-sm"
              >
                <Printer className="h-3.5 w-3.5" /> Print label &amp; invoice
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `/api/admin/orders/${order.id}/invoice?download=true`,
                    `${order.invoiceNumber ?? order.orderNumber}.pdf`,
                  ).catch((err) => toast.error(errorMessage(err)))
                }
                className="btn-outline btn-sm"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </button>
              <button
                type="button"
                onClick={() => generateInvoice(true)}
                disabled={busy}
                className="btn-outline btn-sm"
                title="Re-render the PDF (keeps the same invoice number)"
              >
                <RefreshCcw className="h-3.5 w-3.5" /> Regenerate
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => generateInvoice(false)}
              disabled={busy || order.status === 'pending'}
              title={
                order.status === 'pending'
                  ? 'The order must be paid or confirmed before an invoice can be raised'
                  : undefined
              }
              className="btn-primary btn-sm"
            >
              {busy ? <Spinner className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
              Generate invoice &amp; label
            </button>
          )}
        </div>
      </div>

      {/* ------------------------------ header ------------------------------ */}
      <div className="card mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-mono text-xl font-bold">{order.orderNumber}</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Placed {formatDateTime(order.placedAt)} · {order.itemCount} item
              {order.itemCount === 1 ? '' : 's'}
              {order.invoiceNumber && (
                <>
                  {' · Invoice '}
                  <span className="font-mono font-semibold text-ink">{order.invoiceNumber}</span>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1.5 text-xs font-semibold text-white"
              style={{ backgroundColor: order.statusColor }}
            >
              {order.statusLabel}
            </span>
            <Badge tone={order.paymentStatus === 'paid' ? 'success' : 'warning'}>
              {order.paymentStatus} · {order.paymentMethod === 'cod' ? 'COD' : 'Online'}
            </Badge>
          </div>
        </div>

        {/* --------------------------- status actions -------------------------- */}
        {order.nextStatuses.length > 0 && (
          <div className="no-print mt-5 border-t border-paper-line pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Move this order to
            </p>
            <div className="flex flex-wrap gap-2">
              {order.nextStatuses
                .filter((status) => status !== 'cancelled' && status !== 'refunded')
                .map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => {
                      setStatusModal(status);
                      setStatusMessage('');
                      setStatusLocation('');
                      setNotifyCustomer(true);
                    }}
                    className="btn-outline btn-sm"
                  >
                    <Check className="h-3.5 w-3.5" /> {titleCase(status)}
                  </button>
                ))}
              {order.canCancel && (
                <button type="button" onClick={cancelOrder} disabled={busy} className="btn-danger btn-sm">
                  <Ban className="h-3.5 w-3.5" /> Cancel order
                </button>
              )}
              {order.paymentStatus === 'paid' && order.paymentMethod === 'razorpay' && (
                <button type="button" onClick={refund} disabled={busy} className="btn-danger btn-sm">
                  <RefreshCcw className="h-3.5 w-3.5" /> Refund
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* ------------------------------ items ----------------------------- */}
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Items to print</h2>
              <div className="flex rounded-lg bg-paper-sunk p-1">
                {(['front', 'back'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSide(value)}
                    className={clsx(
                      'rounded-md px-3 py-1 text-xs font-semibold capitalize transition',
                      side === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {order.items.map((item) => {
                const layers = side === 'front' ? item.frontLayers : item.backLayers;
                return (
                  <article key={item.id} className="flex gap-4 rounded-lg border border-paper-line p-4">
                    <div className="h-32 w-28 shrink-0 overflow-hidden rounded-lg bg-paper-sunk">
                      <TshirtCanvas
                        colorHex={item.colorHex ?? '#FFFFFF'}
                        side={side}
                        printArea={side === 'front' ? item.printAreaFront : item.printAreaBack}
                        layers={item.layers}
                        showPrintArea
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">{item.productName}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {[item.colorName, `Size ${item.size}`, item.productSku]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold">{formatMoney(item.lineTotal)}</p>
                          <p className="text-[11px] text-ink-faint">
                            {item.quantity} × {formatMoney(item.unitPrice)}
                          </p>
                        </div>
                      </div>

                      {item.isCustomized ? (
                        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2.5">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                            Custom print — {side}
                          </p>
                          {layers.length === 0 ? (
                            <p className="mt-1 text-xs text-amber-900">Nothing printed on this side.</p>
                          ) : (
                            <ul className="mt-1.5 space-y-1 text-xs text-amber-900">
                              {layers.map((layer) => (
                                <li key={layer.id}>
                                  {layer.type === 'text' ? (
                                    <>
                                      Text “{layer.text}” · {layer.fontSize ?? 12}% ·{' '}
                                      <span className="font-mono">{layer.color}</span>
                                    </>
                                  ) : (
                                    <>Artwork #{layer.designId ?? '—'}</>
                                  )}
                                  {' · '}
                                  at {Math.round(layer.x)}%,{Math.round(layer.y)}% · {Math.round(layer.width)}%
                                  wide · {Math.round(layer.rotation)}°
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ) : (
                        <Badge tone="neutral">Stock item — no printing</Badge>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {customised.length > 0 && (
              <p className="mt-4 rounded-lg bg-paper-sunk px-3 py-2.5 text-xs text-ink-muted">
                Positions are percentages of the printable area shown by the dashed box, so they scale to
                any print size.
              </p>
            )}
          </section>

          {/* ----------------------------- tracking --------------------------- */}
          <section className="card no-print p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
              <Truck className="h-4 w-4 text-ink-muted" /> Delivery tracking
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Courier</label>
                <input
                  list="couriers"
                  value={courierName}
                  onChange={(event) => setCourierName(event.target.value)}
                  placeholder="Delhivery, Blue Dart…"
                  className="input"
                />
                <datalist id="couriers">
                  {COURIERS.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="label">AWB / tracking number</label>
                <input
                  value={trackingNumber}
                  onChange={(event) => setTrackingNumber(event.target.value)}
                  placeholder="e.g. 1234567890"
                  className="input font-mono"
                />
              </div>
              <div>
                <label className="label">Tracking URL</label>
                <input
                  value={trackingUrl}
                  onChange={(event) => setTrackingUrl(event.target.value)}
                  placeholder="https://courier.com/track/…"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Estimated delivery</label>
                <input
                  type="date"
                  value={estimatedDelivery}
                  onChange={(event) => setEstimatedDelivery(event.target.value)}
                  className="input"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => saveTracking(false)} disabled={busy} className="btn-outline btn-sm">
                <Save className="h-3.5 w-3.5" /> Save tracking
              </button>
              {order.nextStatuses.includes('shipped') && (
                <button
                  type="button"
                  onClick={() => saveTracking(true)}
                  disabled={busy || !courierName}
                  className="btn-primary btn-sm"
                >
                  <Truck className="h-3.5 w-3.5" /> Save &amp; mark shipped
                </button>
              )}
              {order.tracking.trackingUrl && (
                <a
                  href={order.tracking.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost btn-sm"
                >
                  Open courier page <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </section>

          {/* ----------------------------- timeline --------------------------- */}
          <section className="card p-5">
            <h2 className="mb-4 text-base font-semibold">History</h2>
            <ul className="space-y-4">
              {order.timeline
                .slice()
                .reverse()
                .map((entry, index) => (
                  <li key={index} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-paper-line" />
                    <div className="text-sm">
                      <p className="font-medium">{entry.title}</p>
                      {entry.message && <p className="text-ink-muted">{entry.message}</p>}
                      <p className="mt-0.5 text-[11px] text-ink-faint">
                        {formatDateTime(entry.createdAt)}
                        {entry.location ? ` · ${entry.location}` : ''}
                        {entry.changedBy ? ` · by ${entry.changedBy}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        </div>

        {/* ------------------------------ sidebar ----------------------------- */}
        <aside className="space-y-5">
          <section className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <User className="h-4 w-4 text-ink-muted" /> Customer
            </h3>
            <p className="text-sm font-medium">{order.customer.name}</p>
            <a
              href={`mailto:${order.customer.email}`}
              className="mt-2 flex items-center gap-2 text-sm text-ink-muted hover:text-ink"
            >
              <Mail className="h-3.5 w-3.5" /> {order.customer.email}
            </a>
            <a
              href={`tel:${order.customer.phone}`}
              className="mt-1 flex items-center gap-2 text-sm text-ink-muted hover:text-ink"
            >
              <Phone className="h-3.5 w-3.5" /> {order.customer.phone}
            </a>
            {order.userId && (
              <Link
                href={`/customers/${order.userId}`}
                className="mt-3 inline-block text-xs font-semibold text-accent-600 hover:underline"
              >
                View customer profile →
              </Link>
            )}
          </section>

          <section className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-ink-muted" /> Shipping address
            </h3>
            <p className="text-sm font-medium">{address.fullName}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
            </p>
            <p className="text-sm text-ink-muted">
              {address.city}, {address.state}
            </p>
            <p className="mt-1 font-mono text-sm font-semibold">{address.pincode}</p>
            <p className="mt-1 text-sm text-ink-muted">{address.phone}</p>
          </section>

          <section className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Payment</h3>
            <dl className="space-y-2 text-sm">
              <Row label="Subtotal" value={formatMoney(order.subtotal)} />
              {order.discountTotal > 0 && (
                <Row
                  label={`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`}
                  value={`− ${formatMoney(order.discountTotal)}`}
                />
              )}
              <Row label="Shipping" value={order.shippingFee ? formatMoney(order.shippingFee) : 'Free'} />
              <Row label="Tax" value={formatMoney(order.taxTotal)} />
            </dl>
            <div className="mt-3 flex items-baseline justify-between border-t border-paper-line pt-3">
              <span className="font-semibold">Total</span>
              <span className="text-xl font-bold">{formatMoney(order.grandTotal)}</span>
            </div>
            {order.paymentMethod === 'cod' && order.paymentStatus !== 'paid' && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                Collect {formatMoney(order.grandTotal)} on delivery
              </p>
            )}
          </section>

          {order.customerNote && (
            <section className="card p-5">
              <h3 className="mb-2 text-sm font-semibold">Customer note</h3>
              <p className="text-sm text-ink-muted">{order.customerNote}</p>
            </section>
          )}

          <section className="card no-print p-5">
            <h3 className="mb-2 text-sm font-semibold">Internal note</h3>
            <p className="mb-2 text-xs text-ink-faint">Staff only — the customer never sees this.</p>
            <textarea
              value={adminNote}
              onChange={(event) => setAdminNote(event.target.value)}
              rows={3}
              maxLength={500}
              className="input resize-none"
              placeholder="Print notes, courier remarks, follow-ups…"
            />
            <button type="button" onClick={saveNote} disabled={busy} className="btn-outline btn-sm mt-2 w-full">
              <Save className="h-3.5 w-3.5" /> Save note
            </button>
          </section>

          {order.cancelReason && (
            <section className="rounded-xl border border-red-200 bg-red-50 p-5">
              <h3 className="text-sm font-semibold text-red-800">Cancellation reason</h3>
              <p className="mt-1.5 text-sm text-red-700">{order.cancelReason}</p>
            </section>
          )}
        </aside>
      </div>

      {/* --------------------------- status modal --------------------------- */}
      <Modal
        open={statusModal !== null}
        onClose={() => setStatusModal(null)}
        title={`Move to “${statusModal ? titleCase(statusModal) : ''}”`}
        description="The customer sees this message on their tracking page."
        footer={
          <>
            <button type="button" onClick={() => setStatusModal(null)} className="btn-outline">
              Cancel
            </button>
            <button type="button" onClick={applyStatus} disabled={busy} className="btn-primary">
              {busy ? <Spinner /> : <Check className="h-4 w-4" />} Confirm
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Message (optional)</label>
            <textarea
              value={statusMessage}
              onChange={(event) => setStatusMessage(event.target.value)}
              rows={3}
              maxLength={400}
              placeholder="Leave blank to use the default wording for this status."
              className="input resize-none"
            />
          </div>
          <div>
            <label className="label">Location (optional)</label>
            <input
              value={statusLocation}
              onChange={(event) => setStatusLocation(event.target.value)}
              placeholder="e.g. Kolkata hub"
              className="input"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={notifyCustomer}
              onChange={(event) => setNotifyCustomer(event.target.checked)}
              className="h-4 w-4 accent-accent-600"
            />
            Notify the customer
          </label>
        </div>
      </Modal>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
