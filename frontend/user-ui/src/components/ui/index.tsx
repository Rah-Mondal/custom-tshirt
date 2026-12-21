'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { AlertCircle, Loader2, PackageOpen } from 'lucide-react';
import { ReactNode } from 'react';
import { formatMoney } from '@/lib/format';

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('h-4 w-4 animate-spin', className)} />;
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  href,
  linkLabel = 'View all',
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && (
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-brand-600">{eyebrow}</p>
        )}
        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="text-sm font-semibold text-ink underline-offset-4 hover:underline">
          {linkLabel} →
        </Link>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-paper-line bg-paper px-6 py-16 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-paper-sunk text-ink-muted">
        {icon ?? <PackageOpen className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center">
      <AlertCircle className="mb-3 h-6 w-6 text-red-500" />
      <p className="max-w-md text-sm font-medium text-red-700">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-outline btn-sm mt-5">
          Try again
        </button>
      )}
    </div>
  );
}

export function Price({
  value,
  compareAt,
  size = 'md',
}: {
  value: number;
  compareAt?: number | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: { now: 'text-sm font-semibold', was: 'text-xs' },
    md: { now: 'text-base font-bold', was: 'text-sm' },
    lg: { now: 'text-2xl font-bold', was: 'text-base' },
  }[size];

  const showCompare = compareAt != null && compareAt > value;
  const off = showCompare ? Math.round(((compareAt! - value) / compareAt!) * 100) : 0;

  return (
    <span className="inline-flex flex-wrap items-baseline gap-2">
      <span className={sizes.now}>{formatMoney(value)}</span>
      {showCompare && (
        <>
          <span className={clsx('text-ink-faint line-through', sizes.was)}>{formatMoney(compareAt!)}</span>
          <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand-700">
            {off}% off
          </span>
        </>
      )}
    </span>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';
}) {
  const tones = {
    neutral: 'bg-paper-sunk text-ink-muted',
    success: 'bg-emerald-50 text-emerald-700',
    warning: 'bg-amber-50 text-amber-700',
    danger: 'bg-red-50 text-red-700',
    info: 'bg-sky-50 text-sky-700',
    brand: 'bg-brand-50 text-brand-700',
  }[tone];

  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold', tones)}>
      {children}
    </span>
  );
}

export function CardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-[5/6] w-full" />
      <div className="space-y-2 p-4">
        <div className="skeleton h-4 w-3/4 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
        <div className="skeleton h-4 w-1/3 rounded" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

/** Colour swatch row used on product and customiser pages. */
export function ColorSwatches({
  colors,
  selectedId,
  onSelect,
  size = 'md',
}: {
  colors: Array<{ id: number; colorName: string; colorHex: string }>;
  selectedId: number | null;
  onSelect: (id: number) => void;
  size?: 'sm' | 'md';
}) {
  const dimension = size === 'sm' ? 'h-6 w-6' : 'h-9 w-9';
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((color) => (
        <button
          key={color.id}
          type="button"
          onClick={() => onSelect(color.id)}
          title={color.colorName}
          aria-label={color.colorName}
          aria-pressed={selectedId === color.id}
          className={clsx(
            dimension,
            'rounded-full border transition',
            selectedId === color.id
              ? 'border-ink ring-2 ring-ink ring-offset-2'
              : 'border-paper-line hover:border-ink-faint',
          )}
          style={{ backgroundColor: color.colorHex }}
        />
      ))}
    </div>
  );
}

export function SizePicker({
  sizes,
  selected,
  onSelect,
  stockBySize,
}: {
  sizes: string[];
  selected: string | null;
  onSelect: (size: string) => void;
  stockBySize?: Record<string, number>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {sizes.map((size) => {
        const stock = stockBySize?.[size];
        const soldOut = stock !== undefined && stock <= 0;
        return (
          <button
            key={size}
            type="button"
            disabled={soldOut}
            onClick={() => onSelect(size)}
            className={clsx(
              'relative min-w-[3rem] rounded-xl border px-3 py-2 text-sm font-semibold transition',
              soldOut && 'cursor-not-allowed border-paper-line text-ink-faint line-through opacity-60',
              !soldOut && selected === size && 'border-ink bg-ink text-white',
              !soldOut && selected !== size && 'border-paper-line hover:border-ink',
            )}
          >
            {size}
          </button>
        );
      })}
    </div>
  );
}
