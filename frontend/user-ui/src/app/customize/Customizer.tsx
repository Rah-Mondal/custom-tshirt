'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Image as ImageIcon,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Type,
} from 'lucide-react';
import { apiGet, apiList, apiPost, errorMessage } from '@/lib/api';
import { Customization, Design, DesignLayer, Product, Template } from '@/lib/types';
import { formatMoney } from '@/lib/format';
import { CanvasStage } from '@/components/customizer/CanvasStage';
import { ModelPreview, PreviewMode, PreviewModeToggle } from '@/components/tshirt/ModelPreview';
import { DesignPicker } from '@/components/customizer/DesignPicker';
import { LayerList } from '@/components/customizer/LayerList';
import { TextPanel } from '@/components/customizer/TextPanel';
import { ColorSwatches, ErrorState, SizePicker, Spinner } from '@/components/ui';
import { useCartStore } from '@/store/cart';

type Tab = 'designs' | 'text' | 'layers' | 'product';

const TABS: Array<{ id: Tab; label: string; icon: typeof ImageIcon }> = [
  { id: 'designs', label: 'Artwork', icon: ImageIcon },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'layers', label: 'Layers', icon: Layers },
  { id: 'product', label: 'T-shirt', icon: Shirt },
];

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

function newLayerId() {
  return `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function Customizer() {
  const router = useRouter();
  const params = useSearchParams();
  const addToCart = useCartStore((state) => state.add);

  const [product, setProduct] = useState<Product | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [templateId, setTemplateId] = useState<number | null>(null);

  const [layers, setLayers] = useState<DesignLayer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [colorId, setColorId] = useState<number | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [tab, setTab] = useState<Tab>('designs');
  const [view, setView] = useState<PreviewMode>('flat');

  const [extraPrice, setExtraPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** Snapshots for undo. Capped so a long session cannot grow unbounded. */
  const history = useRef<DesignLayer[][]>([]);

  const pushHistory = useCallback((snapshot: DesignLayer[]) => {
    history.current.push(snapshot);
    if (history.current.length > 50) history.current.shift();
  }, []);

  /* ------------------------------ loading ------------------------------ */

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const templateSlug = params.get('template');
        const customizationUuid = params.get('customization');
        const productSlug = params.get('product');
        const colorParam = params.get('color');

        let loadedProduct: Product | null = null;
        let loadedLayers: DesignLayer[] = [];
        let loadedColorId: number | null = colorParam ? Number(colorParam) : null;
        let loadedTemplateId: number | null = null;

        if (templateSlug) {
          const template = await apiGet<Template>(`/api/templates/${templateSlug}`);
          loadedProduct = await apiGet<Product>(`/api/products/${template.productId}`);
          loadedLayers = template.layers.map((layer) => ({ ...layer, id: layer.id || newLayerId() }));
          loadedColorId = loadedColorId ?? template.colorId;
          loadedTemplateId = template.id;
        } else if (customizationUuid) {
          const saved = await apiGet<Customization>(`/api/customizations/${customizationUuid}`);
          loadedProduct = await apiGet<Product>(`/api/products/${saved.productId}`);
          loadedLayers = saved.layers.map((layer) => ({ ...layer, id: layer.id || newLayerId() }));
          loadedColorId = loadedColorId ?? saved.colorId;
          loadedTemplateId = saved.templateId;
        } else if (productSlug) {
          loadedProduct = await apiGet<Product>(`/api/products/${productSlug}`);
        } else {
          // No starting point given — open the first customisable tee.
          const list = await apiList<Product>('/api/products', {
            query: { limit: 1, customizable: 'true', sort: 'popular' },
          });
          loadedProduct = list.items[0] ?? null;
          if (!loadedProduct) {
            throw new Error('No customisable t-shirts have been published yet.');
          }
        }

        // Arriving from the design library — drop that artwork straight on.
        const designParam = params.get('design');
        if (designParam) {
          const design = await apiGet<Design>(`/api/designs/${designParam}`).catch(() => null);
          if (design) {
            loadedLayers = [
              ...loadedLayers,
              {
                id: newLayerId(),
                type: 'image',
                side: 'front',
                designId: design.id,
                src: design.imageUrl,
                x: 50,
                y: 45,
                width: 48,
                height: 48,
                rotation: 0,
                opacity: 1,
                zIndex: loadedLayers.length + 1,
              },
            ];
          }
        }

        const catalog = await apiList<Product>('/api/products', {
          query: { limit: 24, customizable: 'true', sort: 'popular' },
        });

        if (cancelled) return;
        setProduct(loadedProduct);
        setAllProducts(catalog.items);
        setLayers(loadedLayers);
        setTemplateId(loadedTemplateId);
        setColorId(
          loadedColorId && loadedProduct?.colors.some((c) => c.id === loadedColorId)
            ? loadedColorId
            : loadedProduct?.colors[0]?.id ?? null,
        );
      } catch (error) {
        if (!cancelled) setLoadError(errorMessage(error, 'Could not open the editor'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [params]);

  /* ------------------------------ pricing ------------------------------ */

  // Ask the server what the artwork adds, so the price shown is the price charged.
  useEffect(() => {
    if (!layers.length) {
      setExtraPrice(0);
      return;
    }
    const timer = setTimeout(() => {
      apiPost<{ extraPrice: number }>('/api/customizations/quote', { designData: { layers } })
        .then((result) => setExtraPrice(result.extraPrice))
        .catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [layers]);

  /* ----------------------------- derived ------------------------------- */

  const color = product?.colors.find((item) => item.id === colorId) ?? product?.colors[0] ?? null;

  const stockBySize = useMemo(() => {
    const map: Record<string, number> = {};
    product?.variants
      .filter((variant) => variant.isActive && (colorId === null || variant.colorId === colorId))
      .forEach((variant) => {
        map[variant.size] = (map[variant.size] ?? 0) + variant.stock;
      });
    return map;
  }, [product, colorId]);

  const sizes = useMemo(
    () => Object.keys(stockBySize).sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b)),
    [stockBySize],
  );

  const selectedVariant = product?.variants.find((v) => v.colorId === colorId && v.size === size);
  const unitPrice = (product?.effectivePrice ?? 0) + (selectedVariant?.additionalPrice ?? 0) + extraPrice;
  const selectedLayer = layers.find((layer) => layer.id === selectedId) ?? null;
  const frontCount = layers.filter((l) => l.side === 'front').length;
  const backCount = layers.filter((l) => l.side === 'back').length;

  /* ---------------------------- layer edits ---------------------------- */

  const updateLayer = useCallback((id: string, patch: Partial<DesignLayer>) => {
    setLayers((prev) => prev.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)));
  }, []);

  const deleteLayer = useCallback(
    (id: string) => {
      setLayers((prev) => {
        pushHistory(prev);
        return prev.filter((layer) => layer.id !== id);
      });
      setSelectedId((current) => (current === id ? null : current));
    },
    [pushHistory],
  );

  const duplicateLayer = useCallback(
    (id: string) => {
      setLayers((prev) => {
        const source = prev.find((layer) => layer.id === id);
        if (!source) return prev;
        pushHistory(prev);
        const copy: DesignLayer = {
          ...source,
          id: newLayerId(),
          x: Math.min(source.x + 6, 110),
          y: Math.min(source.y + 6, 110),
          zIndex: Math.max(...prev.map((l) => l.zIndex), 0) + 1,
        };
        return [...prev, copy];
      });
    },
    [pushHistory],
  );

  const reorderLayer = useCallback((id: string, direction: 'up' | 'down') => {
    setLayers((prev) => {
      const target = prev.find((layer) => layer.id === id);
      if (!target) return prev;
      const siblings = prev
        .filter((layer) => layer.side === target.side)
        .sort((a, b) => a.zIndex - b.zIndex);
      const index = siblings.findIndex((layer) => layer.id === id);
      const swapWith = direction === 'up' ? siblings[index + 1] : siblings[index - 1];
      if (!swapWith) return prev;
      return prev.map((layer) => {
        if (layer.id === target.id) return { ...layer, zIndex: swapWith.zIndex };
        if (layer.id === swapWith.id) return { ...layer, zIndex: target.zIndex };
        return layer;
      });
    });
  }, []);

  const addDesignLayer = useCallback(
    (design: Design) => {
      // Load the file first so the layer keeps the artwork's real aspect ratio.
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        const ratio = image.naturalHeight / image.naturalWidth || 1;
        const width = ratio > 1.6 ? 38 : 52;
        setLayers((prev) => {
          pushHistory(prev);
          const layer: DesignLayer = {
            id: newLayerId(),
            type: 'image',
            side,
            designId: design.id,
            src: design.imageUrl,
            x: 50,
            y: 45,
            width,
            height: width * ratio,
            rotation: 0,
            opacity: 1,
            zIndex: Math.max(...prev.map((l) => l.zIndex), 0) + 1,
          };
          setSelectedId(layer.id);
          return [...prev, layer];
        });
      };
      image.onerror = () => toast.error('That design could not be loaded');
      image.src = design.imageUrl;
    },
    [side, pushHistory],
  );

  const addTextLayer = useCallback(
    (text: string, style: Partial<DesignLayer>) => {
      setLayers((prev) => {
        pushHistory(prev);
        const layer: DesignLayer = {
          id: newLayerId(),
          type: 'text',
          side,
          text,
          x: 50,
          y: 45,
          width: 80,
          height: 20,
          rotation: 0,
          opacity: 1,
          zIndex: Math.max(...prev.map((l) => l.zIndex), 0) + 1,
          fontFamily: style.fontFamily ?? 'Impact, "Arial Black", sans-serif',
          fontSize: 12,
          fontWeight: '700',
          fontStyle: 'normal',
          color: style.color ?? '#111827',
          align: style.align ?? 'center',
          letterSpacing: 0,
        };
        setSelectedId(layer.id);
        return [...prev, layer];
      });
      setTab('layers');
    },
    [side, pushHistory],
  );

  function undo() {
    const previous = history.current.pop();
    if (!previous) {
      toast('Nothing left to undo');
      return;
    }
    setLayers(previous);
    setSelectedId(null);
  }

  function clearSide() {
    setLayers((prev) => {
      pushHistory(prev);
      return prev.filter((layer) => layer.side !== side);
    });
    setSelectedId(null);
  }

  // Delete / Backspace removes the selected layer when not typing in a field.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        deleteLayer(selectedId);
      }
      if (event.key === 'Escape') setSelectedId(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, deleteLayer]);

  /* ------------------------------- save -------------------------------- */

  async function handleAddToCart() {
    if (!product) return;
    if (!layers.length) {
      toast.error('Add at least one design or some text first');
      return;
    }
    if (!size) {
      toast.error('Pick a size');
      setTab('product');
      return;
    }

    setSaving(true);
    try {
      const saved = await apiPost<Customization>('/api/customizations', {
        productId: product.id,
        colorId,
        templateId,
        name: `${product.name} — my design`,
        designData: { layers },
      });

      await addToCart({
        productId: product.id,
        size,
        quantity,
        colorId,
        customizationUuid: saved.uuid,
      });

      toast.success('Your design is in the cart');
      router.push('/cart');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save your design'));
    } finally {
      setSaving(false);
    }
  }

  async function switchProduct(nextProduct: Product) {
    setProduct(nextProduct);
    setColorId(nextProduct.colors[0]?.id ?? null);
    setSize(null);
    setTemplateId(null);
  }

  /* ------------------------------ render ------------------------------- */

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Spinner /> Loading the editor…
        </div>
      </div>
    );
  }

  if (loadError || !product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <ErrorState message={loadError ?? 'Could not open the editor'} />
        <div className="mt-6 text-center">
          <Link href="/shop" className="btn-outline">
            Browse t-shirts instead
          </Link>
        </div>
      </div>
    );
  }

  const printArea = side === 'front' ? product.printAreaFront : product.printAreaBack;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Design your t-shirt
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {product.name}
            {color ? ` · ${color.colorName}` : ''} · drag, resize and rotate anything you add.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={undo} className="btn-outline btn-sm">
            <RotateCcw className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={clearSide}
            disabled={!layers.some((l) => l.side === side)}
            className="btn-outline btn-sm"
          >
            Clear {side}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* ------------------------------ stage ----------------------------- */}
        <div className="order-2 lg:order-1">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-paper-line px-4 py-3">
              <div className="flex rounded-full bg-paper-sunk p-1">
                {(['front', 'back'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setSide(value);
                      setSelectedId(null);
                    }}
                    className={clsx(
                      'rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition',
                      side === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    {value}
                    <span className="ml-1.5 text-ink-faint">
                      {value === 'front' ? frontCount : backCount}
                    </span>
                  </button>
                ))}
              </div>
              <PreviewModeToggle
                value={view}
                onChange={(mode) => {
                  setView(mode);
                  setSelectedId(null);
                }}
              />
            </div>

            <div className="bg-paper-sunk p-4 sm:p-8">
              <div className="mx-auto max-w-lg">
                {view === 'model' ? (
                  <ModelPreview
                    colorHex={color?.colorHex ?? '#FFFFFF'}
                    side={side}
                    printArea={printArea}
                    layers={layers}
                    className="max-w-sm"
                  />
                ) : (
                <CanvasStage
                  colorHex={color?.colorHex ?? '#FFFFFF'}
                  mockupUrl={side === 'front' ? color?.frontImage : color?.backImage}
                  side={side}
                  printArea={printArea}
                  layers={layers}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onChange={updateLayer}
                  onDelete={deleteLayer}
                  onCommit={() => undefined}
                />
                )}
              </div>
            </div>
          </div>

          {layers.length === 0 && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-dashed border-brand-300 bg-brand-50 p-4">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-500" />
              <p className="text-sm text-brand-900">
                Nothing on the shirt yet. Search the artwork library on the right — try{' '}
                <strong>flower</strong>, <strong>sky</strong> or <strong>home</strong> — or upload your own
                image.
              </p>
            </div>
          )}
        </div>

        {/* ------------------------------ panel ----------------------------- */}
        <div className="order-1 lg:order-2">
          <div className="card flex h-[640px] flex-col overflow-hidden lg:sticky lg:top-20">
            <div className="flex border-b border-paper-line">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={clsx(
                    'flex flex-1 flex-col items-center gap-1 py-3 text-[11px] font-semibold transition',
                    tab === item.id
                      ? 'border-b-2 border-ink text-ink'
                      : 'border-b-2 border-transparent text-ink-muted hover:text-ink',
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1">
              {tab === 'designs' && <DesignPicker onPick={addDesignLayer} />}

              {tab === 'text' && (
                <TextPanel
                  selected={selectedLayer}
                  onAdd={addTextLayer}
                  onChange={(patch) => selectedId && updateLayer(selectedId, patch)}
                />
              )}

              {tab === 'layers' && (
                <LayerList
                  layers={layers}
                  side={side}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onChange={updateLayer}
                  onDelete={deleteLayer}
                  onDuplicate={duplicateLayer}
                  onReorder={reorderLayer}
                />
              )}

              {tab === 'product' && (
                <div className="h-full overflow-y-auto p-4 scroll-slim">
                  <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-ink-faint">
                    Colour
                  </h4>
                  <ColorSwatches
                    colors={product.colors}
                    selectedId={colorId}
                    onSelect={(id) => {
                      setColorId(id);
                      setSize(null);
                    }}
                  />
                  <p className="mt-2 text-xs text-ink-muted">{color?.colorName}</p>

                  <h4 className="mb-2.5 mt-6 text-xs font-bold uppercase tracking-wider text-ink-faint">
                    Size
                  </h4>
                  <SizePicker sizes={sizes} selected={size} onSelect={setSize} stockBySize={stockBySize} />
                  {size && selectedVariant && (
                    <p className="mt-2 text-xs text-ink-muted">
                      {selectedVariant.stock > 0
                        ? `${selectedVariant.stock} in stock`
                        : 'That size is sold out'}
                    </p>
                  )}

                  <h4 className="mb-2.5 mt-6 text-xs font-bold uppercase tracking-wider text-ink-faint">
                    Change the t-shirt
                  </h4>
                  <div className="space-y-2">
                    {allProducts.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => switchProduct(item)}
                        className={clsx(
                          'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition',
                          item.id === product.id
                            ? 'border-ink bg-paper-sunk'
                            : 'border-paper-line hover:border-ink-faint',
                        )}
                      >
                        <span
                          className="h-9 w-9 shrink-0 rounded-lg border border-paper-line"
                          style={{ backgroundColor: item.colors[0]?.colorHex ?? '#fff' }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{item.name}</span>
                          <span className="block text-[11px] text-ink-muted">
                            {[item.fit, item.fabric].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold">
                          {formatMoney(item.effectivePrice)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] text-ink-faint">
                    Switching the tee keeps your artwork — only the blank underneath changes.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------ summary ----------------------------- */}
      <div className="sticky bottom-0 z-30 mt-6 border-t border-paper-line bg-paper/95 py-4 backdrop-blur">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-xs text-ink-muted">
              {layers.length} layer{layers.length === 1 ? '' : 's'}
              {extraPrice > 0 && ` · includes ${formatMoney(extraPrice)} artwork`}
            </p>
            <p className="text-2xl font-bold">{formatMoney(unitPrice * quantity)}</p>
          </div>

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

          {!size && (
            <button type="button" onClick={() => setTab('product')} className="btn-outline">
              Choose a size
            </button>
          )}

          <button
            type="button"
            onClick={handleAddToCart}
            disabled={saving || !layers.length}
            className="btn-accent ml-auto min-w-[12rem]"
          >
            {saving ? <Spinner /> : <ShoppingBag className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Add to cart'}
          </button>
        </div>
      </div>
    </div>
  );
}
