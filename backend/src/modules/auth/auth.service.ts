import crypto from 'crypto';
import { PoolConnection, execute, insert, query, queryOne, transaction } from '../../config/db';
import { env } from '../../config/env';
import { AddressRow, UserRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { comparePassword, hashPassword, randomToken } from '../../utils/helpers';
import { UserRole, signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { AddressInput, LoginInput, RegisterInput } from './auth.schema';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    avatarUrl: row.avatar_url ?? null,
    createdAt: row.created_at,
  };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function refreshExpiryDate(): Date {
  const match = /^(\d+)([smhd])$/.exec(env.jwt.refreshExpiresIn);
  const multipliers: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  const ms = match ? Number(match[1]) * multipliers[match[2]] : 30 * 86_400_000;
  return new Date(Date.now() + ms);
}

async function issueTokens(
  user: UserRow,
  meta: { userAgent?: string; ip?: string } = {},
): Promise<AuthResult> {
  const payload = { sub: user.id, email: user.email, role: user.role };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  await execute(
    `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [
      user.id,
      hashToken(refreshToken),
      meta.userAgent?.slice(0, 255) ?? null,
      meta.ip?.slice(0, 64) ?? null,
      refreshExpiryDate(),
    ],
  );

  await execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

  return { user: toPublicUser(user), accessToken, refreshToken };
}

async function insertAddress(
  conn: PoolConnection,
  userId: number,
  address: AddressInput,
): Promise<number> {
  if (address.isDefault) {
    await execute('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId], conn);
  }
  return insert(
    `INSERT INTO addresses
      (user_id, label, full_name, phone, alternate_phone, line1, line2, landmark, city, state, pincode, country, is_default)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      userId,
      address.label || 'Home',
      address.fullName,
      address.phone,
      address.alternatePhone || null,
      address.line1,
      address.line2 || null,
      address.landmark || null,
      address.city,
      address.state,
      address.pincode,
      address.country || 'India',
      address.isDefault ? 1 : 0,
    ],
    conn,
  );
}

export async function register(
  input: RegisterInput,
  meta: { userAgent?: string; ip?: string } = {},
): Promise<AuthResult> {
  const existing = await queryOne<UserRow>('SELECT id FROM users WHERE email = ? LIMIT 1', [input.email]);
  if (existing) {
    throw ApiError.conflict('An account with this email already exists. Try signing in instead.');
  }

  const passwordHash = await hashPassword(input.password);

  const userId = await transaction(async (conn) => {
    const newId = await insert(
      `INSERT INTO users (name, email, phone, password_hash, role) VALUES (?,?,?,?, 'user')`,
      [input.name, input.email, input.phone, passwordHash],
      conn,
    );
    if (input.address) {
      // The first address a shopper adds is always their default.
      await insertAddress(conn, newId, { ...input.address, isDefault: true });
    }
    return newId;
  });

  const user = await queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  if (!user) throw ApiError.internal('Account could not be created');
  return issueTokens(user, meta);
}

export async function login(
  input: LoginInput,
  options: { allowedRoles?: UserRole[]; userAgent?: string; ip?: string } = {},
): Promise<AuthResult> {
  const user = await queryOne<UserRow>('SELECT * FROM users WHERE email = ? LIMIT 1', [input.email]);
  // The same message either way, so this cannot be used to enumerate accounts.
  const invalid = ApiError.unauthorized('Email or password is incorrect');
  if (!user) throw invalid;

  const matches = await comparePassword(input.password, user.password_hash);
  if (!matches) throw invalid;
  if (!user.is_active) throw ApiError.forbidden('Your account has been disabled. Contact support.');

  if (options.allowedRoles && !options.allowedRoles.includes(user.role)) {
    throw ApiError.forbidden('This account does not have access to the admin panel');
  }

  return issueTokens(user, { userAgent: options.userAgent, ip: options.ip });
}

export async function refresh(token: string): Promise<AuthResult> {
  const payload = verifyRefreshToken(token);
  const stored = await queryOne<{ id: number; revoked_at: Date | null; expires_at: Date }>(
    'SELECT id, revoked_at, expires_at FROM refresh_tokens WHERE token_hash = ? LIMIT 1',
    [hashToken(token)],
  );
  if (!stored || stored.revoked_at || new Date(stored.expires_at) < new Date()) {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }

  const user = await queryOne<UserRow>('SELECT * FROM users WHERE id = ? LIMIT 1', [payload.sub]);
  if (!user || !user.is_active) throw ApiError.unauthorized('Your session is no longer valid');

  // Rotate: the presented token is retired and a fresh pair is issued.
  await execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [stored.id]);
  return issueTokens(user);
}

export async function logout(token?: string, userId?: number): Promise<void> {
  if (token) {
    await execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ?', [hashToken(token)]);
    return;
  }
  if (userId) {
    await execute(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
      [userId],
    );
  }
}

export async function getProfile(userId: number): Promise<PublicUser & { addresses: AddressRow[] }> {
  const user = await queryOne<UserRow>('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
  if (!user) throw ApiError.notFound('Account not found');
  const addresses = await query<AddressRow>(
    'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
    [userId],
  );
  return { ...toPublicUser(user), addresses };
}

export async function changePassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await queryOne<UserRow>('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
  if (!user) throw ApiError.notFound('Account not found');

  const matches = await comparePassword(currentPassword, user.password_hash);
  if (!matches) throw ApiError.badRequest('Your current password is incorrect');

  await execute('UPDATE users SET password_hash = ? WHERE id = ?', [
    await hashPassword(newPassword),
    userId,
  ]);
  // Force every other device to sign in again.
  await execute(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
    [userId],
  );
}

export async function createPasswordReset(email: string): Promise<string | null> {
  const user = await queryOne<UserRow>('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (!user) return null;

  const token = randomToken(32);
  await execute(
    'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?, DATE_ADD(NOW(), INTERVAL 1 HOUR))',
    [user.id, hashToken(token)],
  );
  return token;
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const row = await queryOne<{ id: number; user_id: number; expires_at: Date; used_at: Date | null }>(
    'SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ? LIMIT 1',
    [hashToken(token)],
  );
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) {
    throw ApiError.badRequest('This reset link is invalid or has expired');
  }

  const newHash = await hashPassword(password);
  await transaction(async (conn) => {
    await execute('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, row.user_id], conn);
    await execute('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [row.id], conn);
    await execute(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
      [row.user_id],
      conn,
    );
  });
}

export async function updateProfile(
  userId: number,
  payload: { name?: string; phone?: string; avatarUrl?: string },
): Promise<PublicUser> {
  const fields: string[] = [];
  const values: unknown[] = [];
  if (payload.name !== undefined) {
    fields.push('name = ?');
    values.push(payload.name);
  }
  if (payload.phone !== undefined) {
    fields.push('phone = ?');
    values.push(payload.phone);
  }
  if (payload.avatarUrl !== undefined) {
    fields.push('avatar_url = ?');
    values.push(payload.avatarUrl || null);
  }
  if (fields.length) {
    values.push(userId);
    await execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
  }
  const user = await queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  if (!user) throw ApiError.notFound('Account not found');
  return toPublicUser(user);
}
