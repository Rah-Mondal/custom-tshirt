'use client';

import { useMemo, useState } from 'react';
import { formatMoney, formatMoneyShort } from '@/lib/format';

interface Point {
  date: string;
  revenue: number;
  orders: number;
}

/**
 * A dependency-free SVG area chart. Keeping it hand-rolled avoids pulling a
 * charting library into the bundle for one graph, and it scales with the card.
 */
export function RevenueChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);

  const { path, areaPath, max, ticks } = useMemo(() => {
    const width = 100;
    const height = 100;
    const maxValue = Math.max(...data.map((point) => point.revenue), 1);

    const xFor = (index: number) =>
      data.length <= 1 ? 0 : (index / (data.length - 1)) * width;
    const yFor = (value: number) => height - (value / maxValue) * height;

    const points = data.map((point, index) => `${xFor(index)},${yFor(point.revenue)}`);
    const line = points.length ? `M${points.join(' L')}` : '';
    const area = points.length
      ? `${line} L${width},${height} L0,${height} Z`
      : '';

    // Four horizontal guide lines.
    const tickValues = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
      y: height - fraction * height,
      value: maxValue * fraction,
    }));

    return { path: line, areaPath: area, max: maxValue, ticks: tickValues };
  }, [data]);

  if (!data.length) {
    return (
      <div className="grid h-56 place-items-center text-sm text-ink-muted">No sales data yet</div>
    );
  }

  const active = hover !== null ? data[hover] : null;

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {active ? new Date(active.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Peak day'}
          </p>
          <p className="text-xl font-bold">
            {formatMoney(active ? active.revenue : max)}
            {active && (
              <span className="ml-2 text-xs font-medium text-ink-muted">
                · {active.orders} order{active.orders === 1 ? '' : 's'}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="relative h-56">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366F1" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((tick) => (
            <line
              key={tick.y}
              x1="0"
              x2="100"
              y1={tick.y}
              y2={tick.y}
              stroke="#E2E8F0"
              strokeWidth="0.3"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {areaPath && <path d={areaPath} fill="url(#revenueFill)" />}
          {path && (
            <path
              d={path}
              fill="none"
              stroke="#6366F1"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Invisible hit areas give every point a comfortable hover target. */}
          {data.map((point, index) => {
            const x = data.length <= 1 ? 0 : (index / (data.length - 1)) * 100;
            const y = 100 - (point.revenue / max) * 100;
            return (
              <g key={point.date}>
                <rect
                  x={x - 100 / data.length / 2}
                  y={0}
                  width={100 / data.length}
                  height={100}
                  fill="transparent"
                  onMouseEnter={() => setHover(index)}
                />
                {hover === index && (
                  <>
                    <line
                      x1={x}
                      x2={x}
                      y1={0}
                      y2={100}
                      stroke="#94A3B8"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle cx={x} cy={y} r="4" fill="#6366F1" vectorEffect="non-scaling-stroke" />
                  </>
                )}
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute -left-1 top-0 flex h-full flex-col justify-between text-[10px] text-ink-faint">
          <span>{formatMoneyShort(max)}</span>
          <span>{formatMoneyShort(max / 2)}</span>
          <span>0</span>
        </div>
      </div>

      <div className="mt-2 flex justify-between text-[11px] text-ink-faint">
        <span>{new Date(data[0].date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
        <span>
          {new Date(data[data.length - 1].date).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
          })}
        </span>
      </div>
    </div>
  );
}
