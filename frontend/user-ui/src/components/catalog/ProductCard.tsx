'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Palette } from 'lucide-react';
import { Product } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { Price } from '@/components/ui';

/** A blank tee on the catalog grid, with a live colour preview on hover. */
export function ProductCard({ product }: { product: Product }) {
  const [colorIndex, setColorIndex] = useState(0);
  const color = product.colors[colorIndex];
  const outOfStock = product.totalStock <= 0;

  return (
    <article className="group card overflow-hidden transition hover:shadow-lift">
      <Link href={`/product/${product.slug}`} className="block">
        <div className="relative bg-paper-sunk">
          <TshirtCanvas
            colorHex={color?.colorHex ?? '#FFFFFF'}
            side="front"
            printArea={product.printAreaFront}
            layers={[]}
            mockupUrl={color?.frontImage}
            className="transition duration-300 group-hover:scale-[1.03]"
          />
          {product.discountPercent > 0 && (
            <span className="absolute left-3 top-3 rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-bold text-white">
              {product.discountPercent}% OFF
            </span>
          )}
          {outOfStock && (
            <span className="absolute right-3 top-3 rounded-full bg-ink/90 px-2.5 py-1 text-[11px] font-bold text-white">
              Sold out
            </span>
          )}
        </div>
      </Link>

      <div className="space-y-2.5 p-4">
        <Link href={`/product/${product.slug}`}>
          <h3 className="line-clamp-1 text-sm font-semibold transition group-hover:text-brand-600">
            {product.name}
          </h3>
        </Link>
        <p className="line-clamp-1 text-xs capitalize text-ink-muted">
          {[product.fabric, product.fit, product.gender].filter(Boolean).join(' · ')}
        </p>

        {product.colors.length > 1 && (
          <div className="flex gap-1.5">
            {product.colors.slice(0, 6).map((item, index) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setColorIndex(index)}
                onFocus={() => setColorIndex(index)}
                onClick={() => setColorIndex(index)}
                title={item.colorName}
                aria-label={`Preview ${item.colorName}`}
                className={`h-4 w-4 rounded-full border transition ${
                  index === colorIndex ? 'border-ink ring-1 ring-ink ring-offset-1' : 'border-paper-line'
                }`}
                style={{ backgroundColor: item.colorHex }}
              />
            ))}
            {product.colors.length > 6 && (
              <span className="text-[11px] text-ink-faint">+{product.colors.length - 6}</span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Price value={product.effectivePrice} compareAt={product.salePrice ? product.basePrice : null} size="sm" />
          {product.isCustomizable && (
            <Link
              href={`/customize?product=${product.slug}`}
              className="inline-flex items-center gap-1 rounded-full border border-paper-line px-2.5 py-1 text-[11px] font-semibold text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Palette className="h-3 w-3" /> Design
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
