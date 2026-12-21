export const CURRENCY_SYMBOL = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || '₹';
export const STORE_NAME = process.env.NEXT_PUBLIC_STORE_NAME || 'Teeverse';

export function formatMoney(value: number | string | null | undefined, decimals = false): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return `${CURRENCY_SYMBOL}0`;
  return `${CURRENCY_SYMBOL}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: decimals ? 2 : amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Compact money for dashboard tiles: ₹1.2L, ₹45.3K. */
export function formatMoneyShort(value: number): string {
  const amount = Number(value ?? 0);
  if (amount >= 10_000_000) return `${CURRENCY_SYMBOL}${(amount / 10_000_000).toFixed(2)}Cr`;
  if (amount >= 100_000) return `${CURRENCY_SYMBOL}${(amount / 100_000).toFixed(2)}L`;
  if (amount >= 1_000) return `${CURRENCY_SYMBOL}${(amount / 1_000).toFixed(1)}K`;
  return formatMoney(amount);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDateInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function timeAgo(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return 'just now';

  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, secondsInUnit] of units) {
    if (seconds >= secondsInUnit) {
      return formatter.format(-Math.floor(seconds / secondsInUnit), unit);
    }
  }
  return 'just now';
}

export function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (['delivered', 'paid'].includes(status)) return 'success';
  if (['pending', 'processing', 'printing'].includes(status)) return 'warning';
  if (['cancelled', 'failed', 'returned', 'refunded'].includes(status)) return 'danger';
  if (['confirmed', 'packed', 'shipped', 'out_for_delivery'].includes(status)) return 'info';
  return 'neutral';
}

export function titleCase(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function contrastText(hex: string | null | undefined): string {
  if (!hex) return '#0F172A';
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#0F172A' : '#FFFFFF';
}
