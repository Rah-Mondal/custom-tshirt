'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Heart, Layers, Minus, Palette, Plus, Shield, Truck } from 'lucide-react';
import { apiPost, errorMessage } from '@/lib/api';
import { Product, Template } from '@/lib/types';
import { ModelPreview, PreviewMode, PreviewModeToggle } from '@/components/tshirt/ModelPreview';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { ColorSwatches, Price, SizePicker, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';

/**
 * A ready-made look. Buying it as-is keeps the template's own artwork;
 * "Customise" hands the same layers to the editor so nothing is lost.
 */
export function TemplateDetail({ template, product }: { template: Template; product: Product }) {
  const router = useRouter();
  const addToCart = useCartStore((state) => state.add);
  const user = useAuthStore((state) => state.user);

  const [colorId, setColorId] = useState<number | null>(template.colorId ?? product.colors[0]?.id ?? null);
  const [size, setSize] = useState<string | null>(null);
  const [view, setView] = useState<PreviewMode>('flat');
  const [quantity, setQuantity] = useState(1);
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [adding, setAdding] = useState(false);

  const color = product.colors.find((item) => item.id === colorId) ?? product.colors[0];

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

  const selectedVariant = product.variants.find((v) => v.colorId === colorId && v.size === size);
  const unitPrice = template.price + (selectedVariant?.additionalPrice ?? 0);

  const backLayers = template.layers.filter((layer) => layer.side === 'back');

  async function handleAdd(buyNow: boolean) {
    if (!size) {
      toast.error('Pick a size first');
      return;
    }
    setAdding(true);
    try {
      await addToCart({
        productId: template.productId,
        size,
        quantity,
        colorId,
        templateId: template.id,
      });
      toast.success('Added to your cart');
      if (buyNow) router.push('/checkout');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not add this to your cart'));
    } finally {
      setAdding(false);
    }
  }

  async function handleWishlist() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/design/${template.slug}`)}`);
      return;
    }
    try {
      await apiPost('/api/account/wishlist', { templateId: template.id });
      toast.success('Saved to your wishlist');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const customiseHref = `/customize?template=${template.slug}${colorId ? `&color=${colorId}` : ''}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span>/</span>
        <Link href="/shop" className="hover:text-ink">
          Ready-made designs
        </Link>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <div>
          <div className="overflow-hidden rounded-2xl border border-paper-line bg-paper-sunk">
            {view === 'model' ? (
              <ModelPreview
                colorHex={color?.colorHex ?? template.colorHex ?? '#FFFFFF'}
                side={side}
                printArea={side === 'front' ? product.printAreaFront : product.printAreaBack}
                layers={template.layers}
                className="max-w-sm"
              />
            ) : (
              <TshirtCanvas
                colorHex={color?.colorHex ?? template.colorHex ?? '#FFFFFF'}
                side={side}
                printArea={side === 'front' ? product.printAreaFront : product.printAreaBack}
                layers={template.layers}
                mockupUrl={side === 'front' ? color?.frontImage : color?.backImage}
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
                  {value === 'back' && backLayers.length === 0 && (
                    <span className="ml-1 text-ink-faint">(plain)</span>
                  )}
                </button>
              ))}
            </div>
            <PreviewModeToggle value={view} onChange={setView} />
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Layers className="h-3.5 w-3.5" />
              {template.layers.length} layer{template.layers.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{template.name}</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Printed on the{' '}
            <Link href={`/product/${template.productSlug}`} className="font-medium text-ink underline-offset-4 hover:underline">
              {template.productName}
            </Link>
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Price value={unitPrice} compareAt={template.compareAtPrice} size="lg" />
            <span className="text-xs text-ink-muted">Inclusive of all taxes</span>
          </div>

          {template.tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {template.tags.map((tag) => (
                <Link key={tag} href={`/shop?search=${encodeURIComponent(tag)}`} className="chip hover:border-ink">
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {product.colors.length > 0 && (
            <div className="mt-7">
              <p className="mb-2.5 text-sm font-semibold">
                Tee colour: <span className="font-normal text-ink-muted">{color?.colorName}</span>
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
                onClick={() => setQuantity((value) => Math.min(10, value + 1))}
                className="grid h-9 w-9 place-items-center rounded-r-full text-ink-muted hover:bg-paper-sunk"
                aria-label="Increase quantity"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => handleAdd(false)} disabled={adding} className="btn-outline flex-1 sm:flex-none">
              {adding ? <Spinner /> : null} Add to cart
            </button>
            <button type="button" onClick={() => handleAdd(true)} disabled={adding} className="btn-primary flex-1 sm:flex-none">
              Buy now
            </button>
            <button type="button" onClick={handleWishlist} className="btn-ghost" aria-label="Save to wishlist">
              <Heart className="h-4 w-4" />
            </button>
          </div>

          {template.isCustomizable && (
            <Link
              href={customiseHref}
              className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-dashed border-brand-300 bg-brand-50 px-5 py-4 transition hover:border-brand-500"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-500 text-white">
                  <Palette className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-brand-900">Not quite right? Edit this design</p>
                  <p className="text-xs text-brand-700">
                    Replace the artwork, move it, resize it, or add your own text.
                  </p>
                </div>
              </div>
              <span className="text-sm font-bold text-brand-700">→</span>
            </Link>
          )}

          <ul className="mt-8 space-y-3 border-t border-paper-line pt-6 text-sm text-ink-muted">
            <li className="flex items-center gap-2.5">
              <Truck className="h-4 w-4 shrink-0 text-ink-faint" /> Printed to order, ships in 2–3 days
            </li>
            <li className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 shrink-0 text-ink-faint" /> Secure payment via Razorpay, or pay on
              delivery
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
