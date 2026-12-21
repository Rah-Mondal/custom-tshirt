'use client';

import Link from 'next/link';
import { Palette } from 'lucide-react';
import { Template } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';
import { Price } from '@/components/ui';

/**
 * One ready-made look on the storefront grid: the tee plus its artwork,
 * rendered from the saved layers rather than a flat photo, so the same card
 * stays accurate even after an admin edits the design.
 */
export function TemplateCard({ template }: { template: Template }) {
  return (
    <article className="group card overflow-hidden transition hover:shadow-lift">
      <Link href={`/design/${template.slug}`} className="block">
        <div className="relative bg-paper-sunk">
          <TshirtCanvas
            colorHex={template.colorHex ?? '#FFFFFF'}
            side="front"
            printArea={template.printAreaFront}
            layers={template.layers}
            mockupUrl={template.mockupFront}
            className="transition duration-300 group-hover:scale-[1.03]"
          />
          {template.compareAtPrice && (
            <span className="absolute left-3 top-3 rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-bold text-white">
              SALE
            </span>
          )}
        </div>
      </Link>

      <div className="space-y-2 p-4">
        <Link href={`/design/${template.slug}`}>
          <h3 className="line-clamp-1 text-sm font-semibold transition group-hover:text-brand-600">
            {template.name}
          </h3>
        </Link>
        <p className="line-clamp-1 text-xs text-ink-muted">
          {template.productName}
          {template.colorName ? ` · ${template.colorName}` : ''}
        </p>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Price value={template.price} compareAt={template.compareAtPrice} size="sm" />
          {template.isCustomizable && (
            <Link
              href={`/customize?template=${template.slug}`}
              className="inline-flex items-center gap-1 rounded-full border border-paper-line px-2.5 py-1 text-[11px] font-semibold text-ink-muted transition hover:border-ink hover:text-ink"
              title="Open this design in the editor"
            >
              <Palette className="h-3 w-3" /> Customise
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
