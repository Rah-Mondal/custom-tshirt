import { NextFunction, Request, Response } from 'express';
import { queryOne } from '../config/db';
import { UserRow } from '../types/models';
import { ApiError } from '../utils/ApiError';
import { UserRole, verifyAccessToken } from '../utils/jwt';

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return (req as Request & { cookies?: Record<string, string> }).cookies?.accessToken ?? null;
}

/** Requires a valid access token and an active account. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req);
    if (!token) throw ApiError.unauthorized();

    const payload = verifyAccessToken(token);
    const user = await queryOne<UserRow>(
      'SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
      [payload.sub],
    );
    if (!user) throw ApiError.unauthorized('Account no longer exists');
    if (!user.is_active) throw ApiError.forbidden('Your account has been disabled');

    req.user = { id: user.id, email: user.email, role: user.role, name: user.name };
    next();
  } catch (error) {
    next(error);
  }
}

/** Attaches `req.user` when a token is present, but never rejects. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const payload = verifyAccessToken(token);
    const user = await queryOne<UserRow>(
      'SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
      [payload.sub],
    );
    if (user && user.is_active) {
      req.user = { id: user.id, email: user.email, role: user.role, name: user.name };
    }
  } catch {
    /* an invalid token simply means "guest" here */
  }
  next();
}

/** Restricts a route to the given roles. Use after `requireAuth`. */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('This area is restricted to store staff'));
    }
    next();
  };
}

export const requireAdmin = [requireAuth, requireRole('admin', 'staff')];
export const requireSuperAdmin = [requireAuth, requireRole('admin')];
