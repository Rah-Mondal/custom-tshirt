'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import { ApiError, apiGet, apiPost, apiPut, errorMessage } from '@/lib/api';
import { Category, PrintArea, Product } from '@/lib/types';
import { ImageUpload } from '@/components/forms/ImageUpload';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { Spinner, Toggle } from '@/components/ui';

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

interface ColorDraft {
  id?: number;
  colorName: string;
  colorHex: string;
  frontImage: string;
  backImage: string;
  isActive: boolean;
}

interface VariantDraft {
  id?: number;
  colorName: string;
  size: string;
  additionalPrice: number;
  stock: number;
  isActive: boolean;
}

const DEFAULT_FRONT: PrintArea = { x: 30, y: 22, width: 40, height: 48 };
const DEFAULT_BACK: PrintArea = { x: 30, y: 20, width: 40, height: 50 };

export function ProductForm({ productId }: { productId?: number }) {
  const router = useRouter();
  const isEdit = Boolean(productId);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Category[]>([]);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [basePrice, setBasePrice] = useState('799');
  const [salePrice, setSalePrice] = useState('');
  const [gender, setGender] = useState('unisex');
  const [fabric, setFabric] = useState('100% Cotton');
  const [fit, setFit] = useState('Regular');
  const [sleeve, setSleeve] = useState('Half');
  const [neck, setNeck] = useState('Round');
  const [gsm, setGsm] = useState('180');
  const [printAreaFront, setPrintAreaFront] = useState<PrintArea>(DEFAULT_FRONT);
  const [printAreaBack, setPrintAreaBack] = useState<PrintArea>(DEFAULT_BACK);
  const [isCustomizable, setIsCustomizable] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  const [colors, setColors] = useState<ColorDraft[]>([
    { colorName: 'White', colorHex: '#FFFFFF', frontImage: '', backImage: '', isActive: true },
  ]);
  const [sizes, setSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [variants, setVariants] = useState<VariantDraft[]>([]);

  const [previewColorIndex, setPreviewColorIndex] = useState(0);
  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front');

  useEffect(() => {
    apiGet<Category[]>('/api/admin/categories')
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (!productId) return;
    apiGet<Product>(`/api/admin/products/${productId}`)
      .then((product) => {
        setName(product.name);
        setSku(product.sku ?? '');
        setDescription(product.description ?? '');
        setCategoryId(product.categoryId ? String(product.categoryId) : '');
        setBasePrice(String(product.basePrice));
        setSalePrice(product.salePrice ? String(product.salePrice) : '');
        setGender(product.gender);
        setFabric(product.fabric ?? '');
        setFit(product.fit ?? '');
        setSleeve(product.sleeve ?? '');
        setNeck(product.neck ?? '');
        setGsm(product.gsm ? String(product.gsm) : '');
        setPrintAreaFront(product.printAreaFront);
        setPrintAreaBack(product.printAreaBack);
        setIsCustomizable(product.isCustomizable);
        setIsActive(product.isActive);
        setIsFeatured(product.isFeatured);

        const colorDrafts: ColorDraft[] = product.colors.map((color) => ({
          id: color.id,
          colorName: color.colorName,
          colorHex: color.colorHex,
          // The API hands back absolute URLs; store the relative path again.
          frontImage: toRelative(color.frontImage),
          backImage: toRelative(color.backImage),
          isActive: color.isActive,
        }));
        setColors(colorDrafts.length ? colorDrafts : colors);

        const usedSizes = [...new Set(product.variants.map((variant) => variant.size))].sort(
          (a, b) => ALL_SIZES.indexOf(a) - ALL_SIZES.indexOf(b),
        );
        setSizes(usedSizes.length ? usedSizes : sizes);

        setVariants(
          product.variants.map((variant) => ({
            id: variant.id,
            colorName:
              product.colors.find((color) => color.id === variant.colorId)?.colorName ?? '',
            size: variant.size,
            additionalPrice: variant.additionalPrice,
            stock: variant.stock,
            isActive: variant.isActive,
          })),
        );
      })
      .catch((err) => toast.error(errorMessage(err, 'Could not load that product')))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  /**
   * Keeps the size matrix in step with the colours and sizes chosen,
   * preserving the stock already typed for combinations that still exist.
   */
  const matrix = useMemo(() => {
    const existing = new Map(variants.map((variant) => [`${variant.colorName}|${variant.size}`, variant]));
    const next: VariantDraft[] = [];
    colors.forEach((color) => {
      sizes.forEach((size) => {
        const key = `${color.colorName}|${size}`;
        next.push(
          existing.get(key) ?? {
            colorName: color.colorName,
            size,
            additionalPrice: size === 'XL' ? 50 : size === 'XXL' || size === '3XL' ? 100 : 0,
            stock: 25,
            isActive: true,
          },
        );
      });
    });
    return next;
  }, [colors, sizes, variants]);

  function setVariantField(colorName: string, size: string, patch: Partial<VariantDraft>) {
    setVariants(() =>
      matrix.map((variant) =>
        variant.colorName === colorName && variant.size === size ? { ...variant, ...patch } : variant,
      ),
    );
  }

  function addColor() {
    setColors((prev) => [
      ...prev,
      { colorName: '', colorHex: '#1F2A44', frontImage: '', backImage: '', isActive: true },
    ]);
  }

  function updateColor(index: number, patch: Partial<ColorDraft>) {
    setColors((prev) => prev.map((color, i) => (i === index ? { ...color, ...patch } : color)));
  }

  function removeColor(index: number) {
    if (colors.length === 1) {
      toast.error('A product needs at least one colour');
      return;
    }
    const removed = colors[index];
    setColors((prev) => prev.filter((_, i) => i !== index));
    setVariants((prev) => prev.filter((variant) => variant.colorName !== removed.colorName));
    setPreviewColorIndex(0);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});

    if (colors.some((color) => !color.colorName.trim())) {
      toast.error('Every colour needs a name');
      return;
    }

    const payload = {
      name,
      sku,
      description,
      categoryId: categoryId ? Number(categoryId) : null,
      basePrice: Number(basePrice),
      salePrice: salePrice ? Number(salePrice) : null,
      gender,
      fabric,
      fit,
      sleeve,
      neck,
      gsm: gsm ? Number(gsm) : null,
      printAreaFront,
      printAreaBack,
      isCustomizable,
      isActive,
      isFeatured,
      colors: colors.map((color, index) => ({
        ...(color.id ? { id: color.id } : {}),
        colorName: color.colorName.trim(),
        colorHex: color.colorHex,
        frontImage: color.frontImage,
        backImage: color.backImage,
        sortOrder: index,
        isActive: color.isActive,
      })),
      variants: matrix.map((variant) => ({
        ...(variant.id ? { id: variant.id } : {}),
        colorName: variant.colorName,
        size: variant.size,
        additionalPrice: variant.additionalPrice,
        stock: variant.stock,
        isActive: variant.isActive,
      })),
    };

    setSaving(true);
    try {
      if (isEdit) {
        await apiPut(`/api/admin/products/${productId}`, payload);
        toast.success('T-shirt updated');
      } else {
        const created = await apiPost<Product>('/api/admin/products', payload);
        toast.success('T-shirt added to the catalog');
        router.push(`/products/${created.id}`);
        return;
      }
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err, 'Could not save this product'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  const previewColor = colors[previewColorIndex] ?? colors[0];

  return (
    <form onSubmit={onSubmit}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/products" className="btn-ghost btn-sm -ml-3">
          <ArrowLeft className="h-3.5 w-3.5" /> T-shirts
        </Link>
        <button type="submit" disabled={saving} className="btn-primary btn-sm">
          {saving ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
          {isEdit ? 'Save changes' : 'Create t-shirt'}
        </button>
      </div>

      <h1 className="mb-6 text-2xl font-bold tracking-tight">
        {isEdit ? name || 'Edit t-shirt' : 'New t-shirt'}
      </h1>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* ------------------------------ basics ----------------------------- */}
          <section className="card p-5">
            <h2 className="mb-4 text-base font-semibold">Basics</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label">Name *</label>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  className="input"
                  placeholder="Classic Round Neck Tee"
                />
                {errors.name && <p className="field-error">{errors.name}</p>}
              </div>
              <div>
                <label className="label">SKU</label>
                <input
                  value={sku}
                  onChange={(event) => setSku(event.target.value)}
                  className="input font-mono"
                  placeholder="TSH-CLS-001"
                />
              </div>
              <div>
                <label className="label">Category</label>
                <select
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  className="input"
                >
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Description</label>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  className="input resize-none"
                  placeholder="Fabric, feel, fit — what makes this tee worth buying."
                />
              </div>
            </div>
          </section>

          {/* ------------------------------ pricing ---------------------------- */}
          <section className="card p-5">
            <h2 className="mb-4 text-base font-semibold">Pricing</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">MRP *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={basePrice}
                  onChange={(event) => setBasePrice(event.target.value)}
                  required
                  className="input"
                />
                {errors.basePrice && <p className="field-error">{errors.basePrice}</p>}
              </div>
              <div>
                <label className="label">Sale price</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={salePrice}
                  onChange={(event) => setSalePrice(event.target.value)}
                  className="input"
                  placeholder="Leave blank for no discount"
                />
                <p className="mt-1 text-[11px] text-ink-faint">
                  Shown struck through next to the MRP when it is lower.
                </p>
              </div>
            </div>
          </section>

          {/* ----------------------------- attributes -------------------------- */}
          <section className="card p-5">
            <h2 className="mb-4 text-base font-semibold">Attributes</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label">Fits</label>
                <select value={gender} onChange={(event) => setGender(event.target.value)} className="input">
                  <option value="unisex">Unisex</option>
                  <option value="men">Men</option>
                  <option value="women">Women</option>
                  <option value="kids">Kids</option>
                </select>
              </div>
              <div>
                <label className="label">Fabric</label>
                <input value={fabric} onChange={(event) => setFabric(event.target.value)} className="input" />
              </div>
              <div>
                <label className="label">Fit</label>
                <input value={fit} onChange={(event) => setFit(event.target.value)} className="input" />
              </div>
              <div>
                <label className="label">Sleeve</label>
                <input value={sleeve} onChange={(event) => setSleeve(event.target.value)} className="input" />
              </div>
              <div>
                <label className="label">Neck</label>
                <input value={neck} onChange={(event) => setNeck(event.target.value)} className="input" />
              </div>
              <div>
                <label className="label">GSM</label>
                <input
                  type="number"
                  min={0}
                  value={gsm}
                  onChange={(event) => setGsm(event.target.value)}
                  className="input"
                />
              </div>
            </div>
          </section>

          {/* ------------------------------ colours ---------------------------- */}
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Colours</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Mockup images are optional — without them the apps draw a tee tinted with the hex.
                </p>
              </div>
              <button type="button" onClick={addColor} className="btn-outline btn-sm">
                <Plus className="h-3.5 w-3.5" /> Add colour
              </button>
            </div>

            <div className="space-y-4">
              {colors.map((color, index) => (
                <div key={index} className="rounded-lg border border-paper-line p-4">
                  <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label">Colour name *</label>
                        <input
                          value={color.colorName}
                          onChange={(event) => updateColor(index, { colorName: event.target.value })}
                          className="input"
                          placeholder="Bottle Green"
                        />
                      </div>
                      <div>
                        <label className="label">Hex</label>
                        <div className="flex gap-2">
                          <input
                            type="color"
                            value={color.colorHex}
                            onChange={(event) => updateColor(index, { colorHex: event.target.value })}
                            className="h-9 w-12 shrink-0 cursor-pointer rounded border border-paper-line"
                          />
                          <input
                            value={color.colorHex}
                            onChange={(event) => updateColor(index, { colorHex: event.target.value })}
                            className="input font-mono uppercase"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-between gap-3">
                        <Toggle
                          checked={color.isActive}
                          onChange={(next) => updateColor(index, { isActive: next })}
                          label="Available"
                        />
                        <button
                          type="button"
                          onClick={() => removeColor(index)}
                          className="btn-danger btn-sm"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <ImageUpload
                        value={color.frontImage || null}
                        onChange={(path) => updateColor(index, { frontImage: path ?? '' })}
                        folder="products"
                        label="Front"
                        aspect="tee"
                        className="w-24"
                      />
                      <ImageUpload
                        value={color.backImage || null}
                        onChange={(path) => updateColor(index, { backImage: path ?? '' })}
                        folder="products"
                        label="Back"
                        aspect="tee"
                        className="w-24"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* --------------------------- sizes & stock -------------------------- */}
          <section className="card p-5">
            <h2 className="mb-1 text-base font-semibold">Sizes &amp; stock</h2>
            <p className="mb-4 text-xs text-ink-muted">
              Pick the sizes you stock, then set quantity per colour.
            </p>

            <div className="mb-5 flex flex-wrap gap-2">
              {ALL_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() =>
                    setSizes((prev) =>
                      prev.includes(size)
                        ? prev.filter((item) => item !== size)
                        : [...prev, size].sort((a, b) => ALL_SIZES.indexOf(a) - ALL_SIZES.indexOf(b)),
                    )
                  }
                  className={clsx(
                    'min-w-[3rem] rounded-lg border px-3 py-2 text-sm font-semibold transition',
                    sizes.includes(size)
                      ? 'border-ink bg-ink text-white'
                      : 'border-paper-line hover:border-ink-faint',
                  )}
                >
                  {size}
                </button>
              ))}
            </div>

            {sizes.length === 0 ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                Pick at least one size — without a size nobody can add this tee to a cart.
              </p>
            ) : (
              <div className="space-y-4">
                {colors.map((color) => (
                  <div key={color.colorName || Math.random()}>
                    <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                      <span
                        className="h-4 w-4 rounded-full border border-paper-line"
                        style={{ backgroundColor: color.colorHex }}
                      />
                      {color.colorName || 'Unnamed colour'}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {sizes.map((size) => {
                        const variant = matrix.find(
                          (item) => item.colorName === color.colorName && item.size === size,
                        );
                        return (
                          <div
                            key={size}
                            className="flex items-center gap-2 rounded-lg border border-paper-line px-3 py-2"
                          >
                            <span className="w-9 shrink-0 text-xs font-bold">{size}</span>
                            <label className="flex-1">
                              <span className="sr-only">Stock for {size}</span>
                              <input
                                type="number"
                                min={0}
                                value={variant?.stock ?? 0}
                                onChange={(event) =>
                                  setVariantField(color.colorName, size, {
                                    stock: Number(event.target.value),
                                  })
                                }
                                className="input !py-1 text-xs"
                                placeholder="Stock"
                              />
                            </label>
                            <label className="w-20 shrink-0">
                              <span className="sr-only">Extra price for {size}</span>
                              <input
                                type="number"
                                min={0}
                                value={variant?.additionalPrice ?? 0}
                                onChange={(event) =>
                                  setVariantField(color.colorName, size, {
                                    additionalPrice: Number(event.target.value),
                                  })
                                }
                                className="input !py-1 text-xs"
                                title="Extra charge for this size"
                                placeholder="+₹"
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ---------------------------- print areas --------------------------- */}
          <section className="card p-5">
            <h2 className="mb-1 text-base font-semibold">Printable area</h2>
            <p className="mb-4 text-xs text-ink-muted">
              Percentages of the mockup. The dashed box in the preview is what customers can print inside.
            </p>

            <div className="grid gap-6 sm:grid-cols-2">
              {([
                ['Front', printAreaFront, setPrintAreaFront],
                ['Back', printAreaBack, setPrintAreaBack],
              ] as const).map(([label, area, setArea]) => (
                <div key={label}>
                  <p className="mb-2 text-sm font-semibold">{label}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {(['x', 'y', 'width', 'height'] as const).map((key) => (
                      <div key={key}>
                        <label className="label capitalize">{key} %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={area[key]}
                          onChange={(event) =>
                            setArea({ ...area, [key]: Number(event.target.value) })
                          }
                          className="input"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* ------------------------------ sidebar ----------------------------- */}
        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <section className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Live preview</h3>
            <div className="overflow-hidden rounded-lg bg-paper-sunk">
              <TshirtCanvas
                colorHex={previewColor?.colorHex ?? '#FFFFFF'}
                side={previewSide}
                printArea={previewSide === 'front' ? printAreaFront : printAreaBack}
                layers={[]}
                mockupUrl={null}
                showPrintArea
              />
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {colors.map((color, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setPreviewColorIndex(index)}
                    title={color.colorName}
                    className={clsx(
                      'h-5 w-5 rounded-full border transition',
                      index === previewColorIndex
                        ? 'border-ink ring-1 ring-ink ring-offset-1'
                        : 'border-paper-line',
                    )}
                    style={{ backgroundColor: color.colorHex }}
                  />
                ))}
              </div>
              <div className="flex rounded-lg bg-paper-sunk p-1">
                {(['front', 'back'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPreviewSide(value)}
                    className={clsx(
                      'rounded px-2.5 py-1 text-[11px] font-semibold capitalize transition',
                      previewSide === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted',
                    )}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="card space-y-4 p-5">
            <h3 className="text-sm font-semibold">Visibility</h3>
            <Toggle
              checked={isActive}
              onChange={setIsActive}
              label="Active"
              description="Visible on the storefront"
            />
            <Toggle
              checked={isCustomizable}
              onChange={setIsCustomizable}
              label="Customisable"
              description="Customers can add their own artwork"
            />
            <Toggle
              checked={isFeatured}
              onChange={setIsFeatured}
              label="Featured"
              description="Highlighted on the home page"
            />
          </section>

          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? <Spinner /> : <Save className="h-4 w-4" />}
            {isEdit ? 'Save changes' : 'Create t-shirt'}
          </button>
        </aside>
      </div>
    </form>
  );
}

/** The API returns absolute URLs; the form must post back the stored path. */
function toRelative(url: string | null): string {
  if (!url) return '';
  const match = /\/(uploads\/.*)$/.exec(url);
  return match ? match[1] : url;
}
