'use client';

import clsx from 'clsx';
import { Check, Package, Printer, ShoppingBag, Truck, Home, Scissors } from 'lucide-react';
import { OrderStatus, TrackingStep } from '@/lib/types';
import { formatDateTime } from '@/lib/format';

const ICONS: Partial<Record<OrderStatus, typeof Check>> = {
  confirmed: ShoppingBag,
  processing: Scissors,
  printing: Printer,
  packed: Package,
  shipped: Truck,
  out_for_delivery: Truck,
  delivered: Home,
};

/** The horizontal stepper on the order and public tracking pages. */
export function OrderTracker({
  steps,
  cancelled,
}: {
  steps: TrackingStep[];
  cancelled?: boolean;
}) {
  if (cancelled) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
        <p className="text-sm font-semibold text-red-700">This order was cancelled</p>
        <p className="mt-1 text-xs text-red-600">
          Any online payment is refunded to the original method within 5–7 working days.
        </p>
      </div>
    );
  }

  const currentIndex = steps.findIndex((step) => step.current);
  const progress =
    currentIndex < 0 ? 0 : (currentIndex / Math.max(steps.length - 1, 1)) * 100;

  return (
    <div className="relative">
      {/* Desktop: horizontal rail */}
      <div className="hidden sm:block">
        <div className="absolute left-0 right-0 top-5 h-0.5 bg-paper-line" />
        <div
          className="absolute left-0 top-5 h-0.5 bg-emerald-500 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
        <ol className="relative flex justify-between">
          {steps.map((step) => {
            const Icon = ICONS[step.status] ?? Check;
            return (
              <li key={step.status} className="flex w-full flex-col items-center text-center">
                <span
                  className={clsx(
                    'grid h-10 w-10 place-items-center rounded-full border-2 bg-paper transition',
                    step.done && 'border-emerald-500 bg-emerald-500 text-white',
                    step.current && 'border-brand-500 bg-brand-500 text-white ring-4 ring-brand-100',
                    !step.done && !step.current && 'border-paper-line text-ink-faint',
                  )}
                >
                  {step.done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span
                  className={clsx(
                    'mt-2 max-w-[8rem] text-[11px] font-semibold leading-tight',
                    step.current ? 'text-ink' : step.done ? 'text-emerald-700' : 'text-ink-faint',
                  )}
                >
                  {step.label}
                </span>
                {step.at && (
                  <span className="mt-0.5 text-[10px] text-ink-faint">{formatDateTime(step.at)}</span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Mobile: vertical rail */}
      <ol className="space-y-0 sm:hidden">
        {steps.map((step, index) => {
          const Icon = ICONS[step.status] ?? Check;
          return (
            <li key={step.status} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={clsx(
                    'grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 bg-paper',
                    step.done && 'border-emerald-500 bg-emerald-500 text-white',
                    step.current && 'border-brand-500 bg-brand-500 text-white',
                    !step.done && !step.current && 'border-paper-line text-ink-faint',
                  )}
                >
                  {step.done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                {index < steps.length - 1 && (
                  <span className={clsx('w-0.5 flex-1', step.done ? 'bg-emerald-500' : 'bg-paper-line')} />
                )}
              </div>
              <div className="pb-6">
                <p
                  className={clsx(
                    'text-sm font-semibold',
                    step.current ? 'text-ink' : step.done ? 'text-emerald-700' : 'text-ink-faint',
                  )}
                >
                  {step.label}
                </p>
                {step.at && <p className="text-[11px] text-ink-faint">{formatDateTime(step.at)}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
