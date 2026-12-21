'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { ApiError, apiGet, apiPost, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { openRazorpayCheckout } from '@/lib/razorpay';
import { Address, AddressInput, CheckoutSession, Order, PaymentConfig } from '@/lib/types';
import { AddressFields, EMPTY_ADDRESS } from '@/components/forms/AddressFields';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { EmptyState, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';

type Method = 'razorpay' | 'cod';

export default function CheckoutPage() {
  const router = useRouter();
  const { user, addresses, initialising } = useAuthStore();
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const { cart, couponCode } = useCartStore();
  const fetchCart = useCartStore((state) => state.fetch);

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [newAddress, setNewAddress] = useState<AddressInput>({ ...EMPTY_ADDRESS });
  const [addingAddress, setAddingAddress] = useState(false);
  const [method, setMethod] = useState<Method>('razorpay');
  const [note, setNote] = useState('');
  const [placing, setPlacing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Checkout is the point where an account becomes necessary.
  useEffect(() => {
    if (!initialising && !user) router.replace('/login?next=/checkout');
  }, [initialising, user, router]);

  useEffect(() => {
    fetchCart({ silent: true });
    apiGet<PaymentConfig>('/api/payments/config', { anonymous: true })
      .then((result) => {
        setConfig(result);
        if (!result.razorpayEnabled && result.codEnabled) setMethod('cod');
      })
      .catch(() => setConfig(null));
  }, [fetchCart]);

  useEffect(() => {
    if (addresses.length && addressId === null) {
      const preferred = addresses.find((item) => item.is_default) ?? addresses[0];
      setAddressId(preferred.id);
      setAddingAddress(false);
    }
    if (!addresses.length) setAddingAddress(true);
  }, [addresses, addressId]);

  const items = cart?.items ?? [];
  const totals = cart?.totals;
  const codFee = method === 'cod' ? config?.codFee ?? 0 : 0;
  const payable = (totals?.grandTotal ?? 0) + codFee;

  const blockers = useMemo(() => {
    const list: string[] = [];
    if (items.some((item) => !item.isActive)) list.push('Remove unavailable items from your cart.');
    if (items.some((item) => !item.inStock)) list.push('Some items exceed the stock available.');
    return list;
  }, [items]);

  async function saveNewAddress(): Promise<number | null> {
    try {
      const saved = await apiPost<Address>('/api/addresses', newAddress);
      await refreshProfile();
      setAddressId(saved.id);
      setAddingAddress(false);
      return saved.id;
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(errorMessage(error, 'Please check the address fields'));
      return null;
    }
  }

  async function placeOrder() {
    if (blockers.length) {
      toast.error(blockers[0]);
      return;
    }

    setErrors({});
    setPlacing(true);
    try {
      let shippingAddressId = addressId;
      if (addingAddress || !shippingAddressId) {
        shippingAddressId = await saveNewAddress();
        if (!shippingAddressId) {
          setPlacing(false);
          return;
        }
      }

      const result = await apiPost<{
        order: Order;
        payment: CheckoutSession | null;
        requiresPayment: boolean;
      }>('/api/orders', {
        addressId: shippingAddressId,
        paymentMethod: method,
        couponCode: couponCode || undefined,
        customerNote: note || undefined,
      });

      // Cash on delivery is confirmed server-side straight away.
      if (!result.requiresPayment || !result.payment) {
        await fetchCart({ silent: true });
        toast.success('Order placed!');
        router.push(`/orders/${result.order.orderNumber}?placed=1`);
        return;
      }

      await openRazorpayCheckout(result.payment, {
        onSuccess: async (response) => {
          const verifying = toast.loading('Confirming your payment…');
          try {
            await apiPost('/api/payments/verify', response);
            toast.dismiss(verifying);
            toast.success('Payment received — your order is confirmed!');
            await fetchCart({ silent: true });
            router.push(`/orders/${result.order.orderNumber}?placed=1`);
          } catch (error) {
            toast.dismiss(verifying);
            toast.error(errorMessage(error, 'We could not verify that payment'));
            router.push(`/orders/${result.order.orderNumber}`);
          } finally {
            setPlacing(false);
          }
        },
        onDismiss: () => {
          setPlacing(false);
          toast('Payment cancelled. Your order is saved — you can pay from My orders.', { icon: '🛒' });
          router.push(`/orders/${result.order.orderNumber}`);
        },
        onFailure: async (reason) => {
          setPlacing(false);
          await apiPost('/api/payments/failed', {
            razorpay_order_id: result.payment!.razorpayOrderId,
            code: reason.code,
            description: reason.description,
          }).catch(() => undefined);
          toast.error(reason.description || 'The payment did not go through');
          router.push(`/orders/${result.order.orderNumber}`);
        },
      });
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(errorMessage(error, 'Could not place your order'));
      setPlacing(false);
    }
  }

  if (initialising || !user) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="Nothing to check out"
          description="Your cart is empty — add a tee and come back."
          action={
            <Link href="/shop" className="btn-accent">
              Browse designs
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold tracking-tight">Checkout</h1>
      <p className="mt-1.5 text-sm text-ink-muted">
        One last look, then we start printing.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {/* --------------------------- address --------------------------- */}
          <section className="card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <MapPin className="h-4 w-4 text-ink-muted" /> Delivery address
              </h2>
              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAddingAddress((value) => !value);
                    if (!addingAddress) {
                      setNewAddress({
                        ...EMPTY_ADDRESS,
                        fullName: user.name,
                        phone: user.phone ?? '',
                        isDefault: false,
                      });
                    }
                  }}
                  className="btn-ghost btn-sm"
                >
                  {addingAddress ? 'Use a saved address' : (
                    <>
                      <Plus className="h-3.5 w-3.5" /> New address
                    </>
                  )}
                </button>
              )}
            </div>

            {!addingAddress ? (
              <div className="mt-5 space-y-3">
                {addresses.map((address) => (
                  <label
                    key={address.id}
                    className={clsx(
                      'flex cursor-pointer gap-3 rounded-xl border p-4 transition',
                      addressId === address.id
                        ? 'border-ink bg-paper-sunk'
                        : 'border-paper-line hover:border-ink-faint',
                    )}
                  >
                    <input
                      type="radio"
                      name="address"
                      checked={addressId === address.id}
                      onChange={() => setAddressId(address.id)}
                      className="mt-1 h-4 w-4 accent-ink"
                    />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {address.full_name}
                        <span className="chip !py-0.5 text-[10px]">{address.label}</span>
                        {Boolean(address.is_default) && (
                          <span className="text-[10px] font-semibold uppercase text-emerald-600">
                            Default
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-ink-muted">
                        {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
                      </p>
                      <p className="text-ink-muted">
                        {address.city}, {address.state} — {address.pincode}
                      </p>
                      <p className="mt-1 text-ink-muted">{address.phone}</p>
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <div className="mt-5">
                <AddressFields value={newAddress} onChange={setNewAddress} errors={errors} />
              </div>
            )}
          </section>

          {/* --------------------------- payment --------------------------- */}
          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <CreditCard className="h-4 w-4 text-ink-muted" /> Payment method
            </h2>

            <div className="mt-5 space-y-3">
              <label
                className={clsx(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition',
                  method === 'razorpay' ? 'border-ink bg-paper-sunk' : 'border-paper-line hover:border-ink-faint',
                  config && !config.razorpayEnabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <input
                  type="radio"
                  name="method"
                  checked={method === 'razorpay'}
                  disabled={Boolean(config && !config.razorpayEnabled)}
                  onChange={() => setMethod('razorpay')}
                  className="mt-1 h-4 w-4 accent-ink"
                />
                <div className="flex-1 text-sm">
                  <p className="font-semibold">Pay online</p>
                  <p className="mt-0.5 text-ink-muted">
                    UPI, cards, net banking and wallets via Razorpay.
                  </p>
                  {config && !config.razorpayEnabled && (
                    <p className="mt-1.5 text-xs font-medium text-amber-700">
                      Online payments are not configured yet — add your Razorpay keys to backend/.env.
                    </p>
                  )}
                </div>
                <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-500" />
              </label>

              {config?.codEnabled && (
                <label
                  className={clsx(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition',
                    method === 'cod' ? 'border-ink bg-paper-sunk' : 'border-paper-line hover:border-ink-faint',
                  )}
                >
                  <input
                    type="radio"
                    name="method"
                    checked={method === 'cod'}
                    onChange={() => setMethod('cod')}
                    className="mt-1 h-4 w-4 accent-ink"
                  />
                  <div className="flex-1 text-sm">
                    <p className="font-semibold">Cash on delivery</p>
                    <p className="mt-0.5 text-ink-muted">
                      Pay the delivery agent when your parcel arrives.
                      {config.codFee > 0 && ` A ${formatMoney(config.codFee)} handling fee applies.`}
                    </p>
                  </div>
                  <Banknote className="h-5 w-5 shrink-0 text-ink-faint" />
                </label>
              )}
            </div>

            <div className="mt-5">
              <label className="label">Anything we should know? (optional)</label>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Delivery instructions, gift note, print preferences…"
                className="input resize-none"
              />
            </div>
          </section>
        </div>

        {/* ---------------------------- summary ---------------------------- */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="card p-5">
            <h2 className="text-base font-semibold">Your order</h2>

            <ul className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1 scroll-slim">
              {items.map((item) => (
                <li key={item.id} className="flex gap-3">
                  <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-paper-sunk">
                    <TshirtCanvas
                      colorHex={item.colorHex ?? '#FFFFFF'}
                      side="front"
                      printArea={item.printAreaFront}
                      layers={item.layers}
                      mockupUrl={item.mockupFront}
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="line-clamp-1 font-medium">{item.templateName || item.productName}</p>
                    <p className="text-xs text-ink-muted">
                      {[item.colorName, item.size].filter(Boolean).join(' · ')} × {item.quantity}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold">{formatMoney(item.lineTotal)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 space-y-2.5 border-t border-paper-line pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-muted">Subtotal</span>
                <span className="font-medium">{formatMoney(totals?.subtotal ?? 0)}</span>
              </div>
              {(totals?.discountTotal ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">Discount ({totals?.couponCode})</span>
                  <span className="font-medium text-emerald-600">
                    − {formatMoney(totals?.discountTotal ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-ink-muted">Shipping</span>
                <span className="font-medium">
                  {totals?.shippingFee ? formatMoney(totals.shippingFee) : 'FREE'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">GST ({totals?.taxPercent ?? 0}%)</span>
                <span className="font-medium">{formatMoney(totals?.taxTotal ?? 0)}</span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">COD handling</span>
                  <span className="font-medium">{formatMoney(codFee)}</span>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-baseline justify-between border-t border-paper-line pt-4">
              <span className="text-base font-semibold">To pay</span>
              <span className="text-2xl font-bold">{formatMoney(payable)}</span>
            </div>

            {blockers.length > 0 && (
              <ul className="mt-4 space-y-1.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                {blockers.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={placeOrder}
              disabled={placing || blockers.length > 0}
              className="btn-accent mt-5 w-full"
            >
              {placing ? <Spinner /> : <Lock className="h-4 w-4" />}
              {method === 'cod' ? 'Place order' : `Pay ${formatMoney(payable)}`}
            </button>

            <ul className="mt-4 space-y-1.5 text-[11px] text-ink-faint">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3" /> Your card details never touch our servers
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3" /> Order confirmation and tracking by email
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
