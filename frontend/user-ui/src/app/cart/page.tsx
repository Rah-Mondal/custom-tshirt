'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Palette,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { CartItem } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { EmptyState, PageHeader, Spinner } from '@/components/ui';
import { useCartStore } from '@/store/cart';

export default function CartPage() {
  const { cart, loading, pendingItemId, couponCode, couponError } = useCartStore();
  const fetchCart = useCartStore((state) => state.fetch);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const remove = useCartStore((state) => state.remove);
  const applyCoupon = useCartStore((state) => state.applyCoupon);
  const removeCoupon = useCartStore((state) => state.removeCoupon);

  const [code, setCode] = useState('');
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  async function handleApply() {
    if (!code.trim()) return;
    setApplying(true);
    try {
      await applyCoupon(code.trim());
      toast.success('Coupon applied');
      setCode('');
    } catch (error) {
      toast.error(errorMessage(error, 'That coupon could not be applied'));
    } finally {
      setApplying(false);
    }
  }

  async function handleRemoveItem(item: CartItem) {
    try {
      await remove(item.id);
      toast.success('Removed from cart');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  if (loading && !cart) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  const items = cart?.items ?? [];
  const totals = cart?.totals;
  const hasProblem = items.some((item) => !item.inStock || !item.isActive);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Your cart"
        subtitle={items.length ? `${cart?.itemCount} item${cart?.itemCount === 1 ? '' : 's'} ready to go` : undefined}
      />

      {items.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="Your cart is empty"
            description="Find a design you like, or start from a blank tee and make your own."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/shop" className="btn-outline">
                  Browse designs
                </Link>
                <Link href="/customize" className="btn-accent">
                  <Palette className="h-4 w-4" /> Start designing
                </Link>
              </div>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* ------------------------------ items ------------------------------ */}
          <div className="space-y-4">
            {hasProblem && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <p className="text-sm text-amber-900">
                  Some items need attention before you can check out — they are marked below.
                </p>
              </div>
            )}

            {items.map((item) => (
              <article
                key={item.id}
                className={`card flex gap-4 p-4 ${
                  !item.inStock || !item.isActive ? 'border-amber-300 bg-amber-50/40' : ''
                }`}
              >
                <Link
                  href={`/product/${item.productSlug}`}
                  className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-paper-sunk"
                >
                  <TshirtCanvas
                    colorHex={item.colorHex ?? '#FFFFFF'}
                    side="front"
                    printArea={item.printAreaFront}
                    layers={item.layers}
                    mockupUrl={item.mockupFront}
                  />
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/product/${item.productSlug}`}
                        className="line-clamp-1 text-sm font-semibold hover:text-brand-600"
                      >
                        {item.templateName || item.productName}
                      </Link>
                      <p className="mt-1 text-xs text-ink-muted">
                        {[item.colorName, `Size ${item.size}`].filter(Boolean).join(' · ')}
                      </p>
                      {item.isCustomized && (
                        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                          <Palette className="h-3 w-3" /> Custom · {item.layerCount} layer
                          {item.layerCount === 1 ? '' : 's'}
                        </span>
                      )}
                      {!item.isActive && (
                        <p className="mt-2 text-xs font-medium text-amber-700">
                          This t-shirt is no longer available — please remove it.
                        </p>
                      )}
                      {item.isActive && !item.inStock && (
                        <p className="mt-2 text-xs font-medium text-amber-700">
                          Only {item.availableStock} left in this size.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item)}
                      disabled={pendingItemId === item.id}
                      className="rounded-lg p-2 text-ink-faint transition hover:bg-red-50 hover:text-red-600"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center rounded-full border border-paper-line">
                      <button
                        type="button"
                        disabled={pendingItemId === item.id || item.quantity <= 1}
                        onClick={() => setQuantity(item.id, item.quantity - 1)}
                        className="grid h-8 w-8 place-items-center rounded-l-full text-ink-muted hover:bg-paper-sunk disabled:opacity-40"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-9 text-center text-sm font-semibold">
                        {pendingItemId === item.id ? '…' : item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={pendingItemId === item.id || item.quantity >= item.availableStock}
                        onClick={() => setQuantity(item.id, item.quantity + 1)}
                        className="grid h-8 w-8 place-items-center rounded-r-full text-ink-muted hover:bg-paper-sunk disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-bold">{formatMoney(item.lineTotal)}</p>
                      {item.quantity > 1 && (
                        <p className="text-[11px] text-ink-muted">{formatMoney(item.unitPrice)} each</p>
                      )}
                    </div>
                  </div>

                  {item.customizationUuid && (
                    <Link
                      href={`/customize?customization=${item.customizationUuid}`}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                    >
                      <Palette className="h-3 w-3" /> Edit this design
                    </Link>
                  )}
                </div>
              </article>
            ))}

            <Link href="/shop" className="btn-ghost btn-sm">
              ← Keep shopping
            </Link>
          </div>

          {/* ----------------------------- summary ----------------------------- */}
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="card p-5">
              <h2 className="text-base font-semibold">Order summary</h2>

              <div className="mt-5 space-y-3 text-sm">
                <Row label="Subtotal" value={formatMoney(totals?.subtotal ?? 0)} />
                {(totals?.discountTotal ?? 0) > 0 && (
                  <Row
                    label={`Discount${totals?.couponCode ? ` (${totals.couponCode})` : ''}`}
                    value={`− ${formatMoney(totals?.discountTotal ?? 0)}`}
                    tone="positive"
                  />
                )}
                <Row
                  label="Shipping"
                  value={totals?.shippingFee ? formatMoney(totals.shippingFee) : 'FREE'}
                  tone={totals?.shippingFee ? undefined : 'positive'}
                />
                <Row label={`GST (${totals?.taxPercent ?? 0}%)`} value={formatMoney(totals?.taxTotal ?? 0)} />
              </div>

              {(totals?.amountToFreeShipping ?? 0) > 0 && (
                <p className="mt-4 rounded-xl bg-brand-50 px-3 py-2.5 text-xs text-brand-800">
                  Add <strong>{formatMoney(totals!.amountToFreeShipping)}</strong> more to get free shipping.
                </p>
              )}

              <div className="mt-5 flex items-baseline justify-between border-t border-paper-line pt-4">
                <span className="text-base font-semibold">Total</span>
                <span className="text-2xl font-bold">{formatMoney(totals?.grandTotal ?? 0)}</span>
              </div>

              {/* ------------------------------ coupon ----------------------------- */}
              <div className="mt-5 border-t border-paper-line pt-5">
                {totals?.couponCode ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                      <Tag className="h-4 w-4" /> {totals.couponCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCoupon()}
                      className="rounded-full p-1 text-emerald-700 hover:bg-emerald-100"
                      aria-label="Remove coupon"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <label className="label">Have a coupon?</label>
                    <div className="flex gap-2">
                      <input
                        value={code}
                        onChange={(event) => setCode(event.target.value.toUpperCase())}
                        onKeyDown={(event) => event.key === 'Enter' && handleApply()}
                        placeholder="WELCOME10"
                        className="input uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApply}
                        disabled={applying || !code.trim()}
                        className="btn-outline shrink-0"
                      >
                        {applying ? <Spinner /> : 'Apply'}
                      </button>
                    </div>
                    {(couponError || (couponCode && couponError)) && (
                      <p className="field-error">{couponError}</p>
                    )}
                  </>
                )}
              </div>

              <Link
                href="/checkout"
                className={`btn-accent mt-6 w-full ${hasProblem ? 'pointer-events-none opacity-50' : ''}`}
              >
                Proceed to checkout <ArrowRight className="h-4 w-4" />
              </Link>
              <p className="mt-3 text-center text-[11px] text-ink-faint">
                You will sign in on the next step if you have not already.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive';
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-muted">{label}</span>
      <span className={tone === 'positive' ? 'font-medium text-emerald-600' : 'font-medium'}>{value}</span>
    </div>
  );
}
