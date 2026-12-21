'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Search, Trash2 } from 'lucide-react';
import { apiGet, apiList, apiPost, apiPut, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Design, DesignLayer, Product, Template } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { Modal, Spinner, Toggle } from '@/components/ui';

function newId() {
  return `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Builds a "ready-made design": pick a blank, a colourway, then drop artwork
 * on and position it. Geometry is a percentage of the print area, exactly
 * matching what the storefront customiser produces.
 */
export function TemplateComposer({
  templateId,
  onClose,
  onSaved,
}: {
  templateId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [colorId, setColorId] = useState<number | null>(null);
  const [side, setSide] = useState<'front' | 'back'>('front');

  const [name, setName] = useState('');
  const [tags, setTags] = useState('');
  const [extraPrice, setExtraPrice] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  const [layers, setLayers] = useState<DesignLayer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [designSearch, setDesignSearch] = useState('');
  const [designs, setDesigns] = useState<Design[]>([]);
  const [designsLoading, setDesignsLoading] = useState(false);

  /* ------------------------------ loading ------------------------------ */

  useEffect(() => {
    (async () => {
      try {
        const catalog = await apiList<Product>('/api/admin/products', {
          query: { limit: 50, status: 'active', sort: 'newest' },
        });
        setProducts(catalog.items);

        if (templateId) {
          const template = await apiGet<Template>(`/api/admin/templates/${templateId}`);
          const fullProduct =
            catalog.items.find((item) => item.id === template.productId) ??
            (await apiGet<Product>(`/api/admin/products/${template.productId}`));

          setProduct(fullProduct);
          setColorId(template.colorId ?? fullProduct.colors[0]?.id ?? null);
          setName(template.name);
          setTags(template.tags.join(','));
          setExtraPrice(String(template.extraPrice));
          setIsActive(template.isActive);
          setIsFeatured(template.isFeatured);
          setLayers(template.layers.map((layer) => ({ ...layer, id: layer.id || newId() })));
        } else {
          const first = catalog.items[0] ?? null;
          setProduct(first);
          setColorId(first?.colors[0]?.id ?? null);
        }
      } catch (err) {
        toast.error(errorMessage(err, 'Could not open the composer'));
      } finally {
        setLoading(false);
      }
    })();
  }, [templateId]);

  const loadDesigns = useCallback(async () => {
    setDesignsLoading(true);
    try {
      const result = await apiList<Design>('/api/admin/designs', {
        query: { limit: 30, search: designSearch || undefined, source: 'library', status: 'active' },
      });
      setDesigns(result.items);
    } catch {
      setDesigns([]);
    } finally {
      setDesignsLoading(false);
    }
  }, [designSearch]);

  useEffect(() => {
    const timer = setTimeout(loadDesigns, 250);
    return () => clearTimeout(timer);
  }, [loadDesigns]);

  /* ------------------------------ editing ------------------------------ */

  const selected = useMemo(
    () => layers.find((layer) => layer.id === selectedId) ?? null,
    [layers, selectedId],
  );

  function addDesign(design: Design) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const ratio = image.naturalHeight / image.naturalWidth || 1;
      const width = ratio > 1.6 ? 38 : 50;
      const layer: DesignLayer = {
        id: newId(),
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
        zIndex: Math.max(0, ...layers.map((item) => item.zIndex)) + 1,
      };
      setLayers((prev) => [...prev, layer]);
      setSelectedId(layer.id);
      if (!name) setName(`${design.name} ${product?.name ?? ''}`.trim());
    };
    image.onerror = () => toast.error('That artwork could not be loaded');
    image.src = design.imageUrl;
  }

  function update(id: string, patch: Partial<DesignLayer>) {
    setLayers((prev) => prev.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)));
  }

  function remove(id: string) {
    setLayers((prev) => prev.filter((layer) => layer.id !== id));
    setSelectedId((current) => (current === id ? null : current));
  }

  function reorder(id: string, direction: 'up' | 'down') {
    setLayers((prev) => {
      const target = prev.find((layer) => layer.id === id);
      if (!target) return prev;
      const siblings = prev
        .filter((layer) => layer.side === target.side)
        .sort((a, b) => a.zIndex - b.zIndex);
      const index = siblings.findIndex((layer) => layer.id === id);
      const swap = direction === 'up' ? siblings[index + 1] : siblings[index - 1];
      if (!swap) return prev;
      return prev.map((layer) => {
        if (layer.id === target.id) return { ...layer, zIndex: swap.zIndex };
        if (layer.id === swap.id) return { ...layer, zIndex: target.zIndex };
        return layer;
      });
    });
  }

  async function save() {
    if (!product) return;
    if (!name.trim()) {
      toast.error('Give this design a name');
      return;
    }
    if (!layers.length) {
      toast.error('Add at least one piece of artwork');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        productId: product.id,
        colorId,
        // Stored relative so the record survives a domain change.
        designData: {
          layers: layers.map((layer) => ({
            ...layer,
            src: layer.src ? toRelative(layer.src) : undefined,
          })),
        },
        extraPrice: Number(extraPrice || 0),
        tags,
        isFeatured,
        isActive,
      };

      if (templateId) await apiPut(`/api/admin/templates/${templateId}`, payload);
      else await apiPost('/api/admin/templates', payload);

      toast.success(templateId ? 'Design updated' : 'Design published');
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save this design'));
    } finally {
      setSaving(false);
    }
  }

  const color = product?.colors.find((item) => item.id === colorId) ?? product?.colors[0] ?? null;
  const printArea = side === 'front' ? product?.printAreaFront : product?.printAreaBack;
  const sideLayers = layers
    .filter((layer) => layer.side === side)
    .sort((a, b) => b.zIndex - a.zIndex);

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={templateId ? 'Edit ready-made design' : 'Create a ready-made design'}
      description="Pick a t-shirt, place the artwork, and publish it to the storefront."
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-outline">
            Cancel
          </button>
          <button type="button" onClick={save} disabled={saving || loading} className="btn-primary">
            {saving ? <Spinner /> : null} {templateId ? 'Save changes' : 'Publish design'}
          </button>
        </>
      }
    >
      {loading ? (
        <div className="grid h-64 place-items-center">
          <Spinner className="h-6 w-6 text-ink-muted" />
        </div>
      ) : !product ? (
        <p className="py-10 text-center text-sm text-ink-muted">
          Add an active t-shirt to the catalog first — a ready-made design needs a blank to sit on.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
          {/* ---------------------------- artwork ---------------------------- */}
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-faint">Artwork</h3>
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
              <input
                value={designSearch}
                onChange={(event) => setDesignSearch(event.target.value)}
                placeholder="Search the library…"
                className="input !py-1.5 pl-8 text-xs"
              />
            </div>

            <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto scroll-slim">
              {designsLoading
                ? Array.from({ length: 9 }).map((_, index) => (
                    <div key={index} className="skeleton aspect-square rounded-lg" />
                  ))
                : designs.map((design) => (
                    <button
                      key={design.id}
                      type="button"
                      onClick={() => addDesign(design)}
                      title={design.name}
                      className="grid aspect-square place-items-center rounded-lg border border-paper-line bg-paper-soft p-1.5 transition hover:border-accent-500 hover:bg-accent-50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={design.imageUrl} alt={design.name} className="h-full w-full object-contain" />
                    </button>
                  ))}
            </div>
            {!designsLoading && designs.length === 0 && (
              <p className="mt-3 text-xs text-ink-muted">No artwork matched that search.</p>
            )}
          </section>

          {/* ---------------------------- preview ---------------------------- */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex rounded-lg bg-paper-sunk p-1">
                {(['front', 'back'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setSide(value);
                      setSelectedId(null);
                    }}
                    className={clsx(
                      'rounded px-3 py-1 text-xs font-semibold capitalize transition',
                      side === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted',
                    )}
                  >
                    {value} ({layers.filter((layer) => layer.side === value).length})
                  </button>
                ))}
              </div>
              <div className="flex gap-1">
                {product.colors.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setColorId(item.id)}
                    title={item.colorName}
                    className={clsx(
                      'h-5 w-5 rounded-full border transition',
                      colorId === item.id
                        ? 'border-ink ring-1 ring-ink ring-offset-1'
                        : 'border-paper-line',
                    )}
                    style={{ backgroundColor: item.colorHex }}
                  />
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-lg bg-paper-sunk">
              <TshirtCanvas
                colorHex={color?.colorHex ?? '#FFFFFF'}
                side={side}
                printArea={printArea ?? { x: 30, y: 22, width: 40, height: 48 }}
                layers={layers}
                mockupUrl={side === 'front' ? color?.frontImage : color?.backImage}
                showPrintArea
              />
            </div>

            {selected ? (
              <div className="mt-4 space-y-3 rounded-lg border border-paper-line p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-faint">
                  Position the selected layer
                </p>
                {([
                  ['x', 'Horizontal', -20, 120],
                  ['y', 'Vertical', -20, 120],
                  ['width', 'Size', 5, 130],
                  ['rotation', 'Rotation', -180, 180],
                ] as const).map(([key, label, min, max]) => (
                  <div key={key}>
                    <label className="flex items-center justify-between text-[11px] font-medium text-ink-muted">
                      {label}
                      <span>{Math.round(selected[key] as number)}</span>
                    </label>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={selected[key] as number}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        if (key === 'width') {
                          const ratio = selected.height / selected.width || 1;
                          update(selected.id, { width: value, height: value * ratio });
                        } else {
                          update(selected.id, { [key]: value });
                        }
                      }}
                      className="w-full accent-accent-600"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-paper-sunk px-3 py-2.5 text-xs text-ink-muted">
                Click a layer on the right to move, resize or rotate it.
              </p>
            )}
          </section>

          {/* ---------------------------- settings ---------------------------- */}
          <section className="space-y-4">
            <div>
              <label className="label">Design name *</label>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="input"
                placeholder="Hibiscus Classic Tee"
              />
            </div>

            <div>
              <label className="label">T-shirt</label>
              <select
                value={product.id}
                onChange={(event) => {
                  const next = products.find((item) => item.id === Number(event.target.value));
                  if (next) {
                    setProduct(next);
                    setColorId(next.colors[0]?.id ?? null);
                  }
                }}
                className="input"
              >
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {formatMoney(item.effectivePrice)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Tags</label>
              <input
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                className="input"
                placeholder="flower,floral,white"
              />
            </div>

            <div>
              <label className="label">Artwork surcharge</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={extraPrice}
                onChange={(event) => setExtraPrice(event.target.value)}
                className="input"
              />
              <p className="mt-1 text-[11px] text-ink-faint">
                Added to the t-shirt price. Sells at{' '}
                <strong>{formatMoney(product.effectivePrice + Number(extraPrice || 0))}</strong>
              </p>
            </div>

            <Toggle checked={isActive} onChange={setIsActive} label="Published" />
            <Toggle checked={isFeatured} onChange={setIsFeatured} label="Feature on home page" />

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-faint">
                {side} layers
              </p>
              {sideLayers.length === 0 ? (
                <p className="text-xs text-ink-muted">Nothing on this side yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {sideLayers.map((layer, index) => (
                    <li key={layer.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(layer.id)}
                        className={clsx(
                          'flex w-full items-center gap-2 rounded-lg border p-2 text-left transition',
                          selectedId === layer.id
                            ? 'border-accent-500 bg-accent-50'
                            : 'border-paper-line hover:border-ink-faint',
                        )}
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded bg-paper-sunk">
                          {layer.src && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={layer.src} alt="" className="h-full w-full object-contain p-0.5" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs">
                          Artwork #{layer.designId ?? '—'}
                        </span>
                        <span className="flex shrink-0 gap-0.5">
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              event.stopPropagation();
                              reorder(layer.id, 'up');
                            }}
                            onKeyDown={(event) => event.key === 'Enter' && reorder(layer.id, 'up')}
                            className={clsx(
                              'grid h-6 w-6 place-items-center rounded text-ink-muted hover:bg-paper-sunk',
                              index === 0 && 'pointer-events-none opacity-30',
                            )}
                          >
                            <ArrowUp className="h-3 w-3" />
                          </span>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              event.stopPropagation();
                              reorder(layer.id, 'down');
                            }}
                            onKeyDown={(event) => event.key === 'Enter' && reorder(layer.id, 'down')}
                            className={clsx(
                              'grid h-6 w-6 place-items-center rounded text-ink-muted hover:bg-paper-sunk',
                              index === sideLayers.length - 1 && 'pointer-events-none opacity-30',
                            )}
                          >
                            <ArrowDown className="h-3 w-3" />
                          </span>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              event.stopPropagation();
                              remove(layer.id);
                            }}
                            onKeyDown={(event) => event.key === 'Enter' && remove(layer.id)}
                            className="grid h-6 w-6 place-items-center rounded text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
    </Modal>
  );
}

function toRelative(url: string): string {
  const match = /\/(uploads\/.*)$/.exec(url);
  return match ? match[1] : url;
}
