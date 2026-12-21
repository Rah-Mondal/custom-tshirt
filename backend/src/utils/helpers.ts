import crypto from 'crypto';
import slugify from 'slugify';
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { queryOne } from '../config/db';

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.bcryptRounds);
}

export async function comparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function toSlug(value: string): string {
  return slugify(value, { lower: true, strict: true, trim: true });
}

/** Builds a slug that does not yet exist in `table`. */
export async function uniqueSlug(table: string, value: string, ignoreId?: number): Promise<string> {
  const base = toSlug(value) || crypto.randomBytes(4).toString('hex');
  let candidate = base;
  let counter = 1;
  // Table names here are always internal constants, never user input.
  for (;;) {
    const row = await queryOne<{ id: number }>(
      `SELECT id FROM \`${table}\` WHERE slug = ? ${ignoreId ? 'AND id <> ?' : ''} LIMIT 1`,
      ignoreId ? [candidate, ignoreId] : [candidate],
    );
    if (!row) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/** TV-20261220-8F3A2B — readable, sortable, collision resistant enough. */
export function generateOrderNumber(): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${env.store.orderPrefix}-${stamp}-${random}`;
}

export function money(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function toPaise(rupees: number): number {
  return Math.round(money(rupees) * 100);
}

export function fromPaise(paise: number): number {
  return money(paise / 100);
}

export function formatCurrency(value: number): string {
  return `₹${money(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** mysql2 returns JSON columns already parsed, but strings sneak through on MariaDB. */
export function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value as T;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/** Turn a stored relative path (`uploads/x.png`) into an absolute URL. */
export function absoluteUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith('data:')) return value;
  return `${env.apiPublicUrl}/${String(value).replace(/^\//, '')}`;
}

/** Inverse of `absoluteUrl` — strips our own origin so we store portable paths. */
export function relativeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith(env.apiPublicUrl)) {
    return value.slice(env.apiPublicUrl.length).replace(/^\//, '');
  }
  return value;
}
