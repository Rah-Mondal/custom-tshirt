'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowLeft, Mail, MapPin, Phone, ShieldOff, ShieldCheck } from 'lucide-react';
import { apiGet, apiPatch, errorMessage } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney, titleCase } from '@/lib/format';
import { OrderListItem } from '@/lib/types';
import { Badge, ErrorState, PageHeader, Spinner } from '@/components/ui';

interface CustomerDetail {
  user: {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    role: string;
    is_active: number;
    created_at: string;
    last_login_at: string | null;
  };
  addresses: Array<{
    id: number;
    label: string;
    full_name: string;
    phone: string;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    pincode: string;
    is_default: number;
  }>;
  orders: OrderListItem[];
}

export default function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiGet<CustomerDetail>(`/api/admin/customers/${id}`));
    } catch (err) {
      setError(errorMessage(err, 'Could not load this customer'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive() {
    if (!data) return;
    const next = !data.user.is_active;
    if (
      !next &&
      !window.confirm('Disable this account? They will not be able to sign in or place orders.')
    ) {
      return;
    }
    setBusy(true);
    try {
      await apiPatch(`/api/admin/customers/${id}/status`, { isActive: next });
      toast.success(next ? 'Account re-enabled' : 'Account disabled');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Only an admin can change account status'));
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

  if (error || !data) {
    return (
      <>
        <ErrorState message={error ?? 'Customer not found'} onRetry={load} />
        <div className="mt-5 text-center">
          <Link href="/customers" className="btn-outline">
            Back to customers
          </Link>
        </div>
      </>
    );
  }

  const { user, addresses, orders } = data;
  const totalSpent = orders
    .filter((order) => !['cancelled', 'refunded'].includes(order.status))
    .reduce((sum, order) => sum + order.grandTotal, 0);

  return (
    <>
      <Link href="/customers" className="btn-ghost btn-sm -ml-3 mb-4">
        <ArrowLeft className="h-3.5 w-3.5" /> Customers
      </Link>

      <PageHeader
        title={user.name}
        subtitle={`Joined ${formatDate(user.created_at)}${
          user.last_login_at ? ` · last signed in ${formatDateTime(user.last_login_at)}` : ''
        }`}
        action={
          <button
            type="button"
            onClick={toggleActive}
            disabled={busy}
            className={user.is_active ? 'btn-danger btn-sm' : 'btn-primary btn-sm'}
          >
            {user.is_active ? (
              <>
                <ShieldOff className="h-3.5 w-3.5" /> Disable account
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" /> Re-enable account
              </>
            )}
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Orders</p>
          <p className="mt-2 text-2xl font-bold">{orders.length}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Lifetime value</p>
          <p className="mt-2 text-2xl font-bold">{formatMoney(totalSpent)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</p>
          <p className="mt-2">
            <Badge tone={user.is_active ? 'success' : 'danger'} dot>
              {user.is_active ? 'Active' : 'Disabled'}
            </Badge>
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="card p-5">
          <h2 className="mb-4 text-base font-semibold">Order history</h2>
          {orders.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">No orders placed yet.</p>
          ) : (
            <div className="table-wrap !border-0 !shadow-none">
              <table className="table !min-w-0">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-xs font-bold hover:text-accent-600"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-[11px] text-ink-faint">{formatDate(order.placedAt)}</p>
                      </td>
                      <td>
                        <span
                          className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: order.statusColor }}
                        >
                          {titleCase(order.status)}
                        </span>
                      </td>
                      <td>
                        <Badge tone={order.paymentStatus === 'paid' ? 'success' : 'warning'}>
                          {order.paymentStatus}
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

        <aside className="space-y-5">
          <section className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Contact</h3>
            <a
              href={`mailto:${user.email}`}
              className="flex items-center gap-2 text-sm text-ink-muted hover:text-ink"
            >
              <Mail className="h-3.5 w-3.5" /> {user.email}
            </a>
            {user.phone && (
              <a
                href={`tel:${user.phone}`}
                className="mt-1.5 flex items-center gap-2 text-sm text-ink-muted hover:text-ink"
              >
                <Phone className="h-3.5 w-3.5" /> {user.phone}
              </a>
            )}
          </section>

          <section className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-ink-muted" /> Saved addresses
            </h3>
            {addresses.length === 0 ? (
              <p className="text-sm text-ink-muted">No addresses saved.</p>
            ) : (
              <ul className="space-y-3">
                {addresses.map((address) => (
                  <li key={address.id} className="rounded-lg border border-paper-line p-3 text-sm">
                    <p className="flex items-center gap-2 font-medium">
                      {address.full_name}
                      <span className="rounded-full bg-paper-sunk px-2 py-0.5 text-[10px]">
                        {address.label}
                      </span>
                      {Boolean(address.is_default) && (
                        <span className="text-[10px] font-bold uppercase text-emerald-600">Default</span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {address.city}, {address.state} — {address.pincode}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">{address.phone}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
