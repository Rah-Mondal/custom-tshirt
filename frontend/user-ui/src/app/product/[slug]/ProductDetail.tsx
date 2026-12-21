'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Check, Heart, Minus, Palette, Plus, Shield, Truck } from 'lucide-react';
import { errorMessage, apiPost } from '@/lib/api';
import { Product, Template } from '@/lib/types';
import { ModelPreview, PreviewMode, PreviewModeToggle } from '@/components/tshirt/ModelPreview';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { TemplateCard } from '@/components/catalog/TemplateCard';
import { ColorSwatches, Price, SectionHeading, SizePicker, Spinner } from '@/components/ui';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';

export function ProductDetail({ product, related }: { product: Product; related: Template[] }) {
  const router = useRouter();
  const addToCart = useCartStore((state) => state.add);
  const user = useAuthStore((state) => state.user);

  const [colorId, setColorId] = useState<number | null>(product.colors[0]?.id ?? null);
  const [size, setSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [view, setView] = useState<PreviewMode>('flat');
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  const color = product.colors.find((item) => item.id === colorId) ?? product.colors[0];

  /** Stock for the chosen colour, keyed by size. */
  const stockBySize = useMemo(() => {
    const map: Record<string, number> = {};
    product.variants
      .filter((variant) => variant.isActive && (colorId === null || variant.colorId === colorId))
      .forEach((variant) => {
        map[variant.size] = (map[variant.size] ?? 0) + variant.stock;
      });
    return map;
  }, [product.variants, colorId]);

  const sizes = useMemo(() => {
    const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
    return Object.keys(stockBySize).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }, [stockBySize]);

  const selectedVariant = product.variants.find(
    (variant) => variant.colorId === colorId && variant.size === size,
  );
  const unitPrice = product.effectivePrice + (selectedVariant?.additionalPrice ?? 0);
  const maxQty = Math.min(selectedVariant?.stock ?? 10, 10);

  async function handleAdd(buyNow: boolean) {
    if (!size) {
      toast.error('Pick a size first');
      return;
    }
    setAdding(true);
    try {
      await addToCart({ productId: product.id, size, quantity, colorId });
      toast.success(`${product.name} added to your cart`);
      if (buyNow) router.push('/checkout');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not add this to your cart'));
    } finally {
      setAdding(false);
    }
  }

  async function handleWishlist() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/product/${product.slug}`)}`);
      return;
    }
    setSaving(true);
    try {
      await apiPost('/api/account/wishlist', { productId: product.id });
      toast.success('Saved to your wishlist');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const customiseHref = `/customize?product=${product.slug}${colorId ? `&color=${colorId}` : ''}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span>/</span>
        <Link href="/shop?tab=blanks" className="hover:text-ink">
          T-shirts
        </Link>
        {product.categoryName && (
          <>
            <span>/</span>
            <span>{product.categoryName}</span>
          </>
        )}
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        {/* ------------------------------ preview ------------------------------ */}
        <div>
          <div className="overflow-hidden rounded-2xl border border-paper-line bg-paper-sunk">
            {view === 'model' ? (
              <ModelPreview
                colorHex={color?.colorHex ?? '#FFFFFF'}
                side={side}
                printArea={side === 'front' ? product.printAreaFront : product.printAreaBack}
                layers={[]}
                className="max-w-sm"
              />
            ) : (
              <TshirtCanvas
                colorHex={color?.colorHex ?? '#FFFFFF'}
                side={side}
                printArea={side === 'front' ? product.printAreaFront : product.printAreaBack}
                layers={[]}
                mockupUrl={side === 'front' ? color?.frontImage : color?.backImage}
                showPrintArea
              />
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex rounded-full bg-paper-sunk p-1">
              {(['front', 'back'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSide(value)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${
                    side === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
            <PreviewModeToggle value={view} onChange={setView} />
          </div>
        </div>

        {/* ------------------------------- buy box ------------------------------ */}
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{product.name}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Price
              value={unitPrice}
              compareAt={product.salePrice ? product.basePrice + (selectedVariant?.additionalPrice ?? 0) : null}
              size="lg"
            />
            <span className="text-xs text-ink-muted">Inclusive of all taxes</span>
          </div>

          {product.description && (
            <p className="mt-5 text-sm leading-relaxed text-ink-muted">{product.description}</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {[
              product.fabric,
              product.fit && `${product.fit} fit`,
              product.sleeve && `${product.sleeve} sleeve`,
              product.neck && `${product.neck} neck`,
              product.gsm && `${product.gsm} GSM`,
            ]
              .filter(Boolean)
              .map((item) => (
                <span key={String(item)} className="chip">
                  {item}
                </span>
              ))}
          </div>

          {product.colors.length > 0 && (
            <div className="mt-7">
              <p className="mb-2.5 text-sm font-semibold">
                Colour: <span className="font-normal text-ink-muted">{color?.colorName}</span>
              </p>
              <ColorSwatches
                colors={product.colors}
                selectedId={colorId}
                onSelect={(id) => {
                  setColorId(id);
                  setSize(null);
                }}
              />
            </div>
          )}

          <div className="mt-7">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-sm font-semibold">Size</p>
              {size && selectedVariant && (
                <p className="text-xs text-ink-muted">
                  {selectedVariant.stock > 0 ? `${selectedVariant.stock} in stock` : 'Out of stock'}
                </p>
              )}
            </div>
            <SizePicker sizes={sizes} selected={size} onSelect={setSize} stockBySize={stockBySize} />
          </div>

          <div className="mt-7 flex items-center gap-4">
            <p className="text-sm font-semibold">Quantity</p>
            <div className="flex items-center rounded-full border border-paper-line">
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                className="grid h-9 w-9 place-items-center rounded-l-full text-ink-muted hover:bg-paper-sunk"
                aria-label="Decrease quantity"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.min(maxQty, value + 1))}
                className="grid h-9 w-9 place-items-center rounded-r-full text-ink-muted hover:bg-paper-sunk"
                aria-label="Increase quantity"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleAdd(false)}
              disabled={adding}
              className="btn-outline flex-1 sm:flex-none"
            >
              {adding ? <Spinner /> : null} Add to cart
            </button>
            <button
              type="button"
              onClick={() => handleAdd(true)}
              disabled={adding}
              className="btn-primary flex-1 sm:flex-none"
            >
              Buy now
            </button>
            <button
              type="button"
              onClick={handleWishlist}
              disabled={saving}
              className="btn-ghost"
              aria-label="Save to wishlist"
            >
              <Heart className="h-4 w-4" />
            </button>
          </div>

          {product.isCustomizable && (
            <Link
              href={customiseHref}
              className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-dashed border-brand-300 bg-brand-50 px-5 py-4 transition hover:border-brand-500"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-500 text-white">
                  <Palette className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-brand-900">Make it yours</p>
                  <p className="text-xs text-brand-700">
                    Add artwork, text and photos — front and back.
                  </p>
                </div>
              </div>
              <span className="text-sm font-bold text-brand-700">→</span>
            </Link>
          )}

          <ul className="mt-8 space-y-3 border-t border-paper-line pt-6 text-sm text-ink-muted">
            <li className="flex items-center gap-2.5">
              <Truck className="h-4 w-4 shrink-0 text-ink-faint" /> Free shipping on orders over ₹999
            </li>
            <li className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 shrink-0 text-ink-faint" /> Secure payment via Razorpay, or pay on
              delivery
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 shrink-0 text-ink-faint" /> Pre-shrunk, azo-free inks, machine
              washable
            </li>
          </ul>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-20">
          <SectionHeading
            eyebrow="Same tee, different artwork"
            title="Ready-made looks on this style"
            subtitle="Grab one as is, or open it in the editor and tweak it."
          />
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {related.slice(0, 4).map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
