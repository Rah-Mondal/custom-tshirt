import { Request, Response } from 'express';
import { env } from '../../config/env';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { created, ok } from '../../utils/response';
import * as authService from './auth.service';

function requestMeta(req: Request) {
  return { userAgent: req.headers['user-agent'], ip: req.ip };
}

/**
 * Tokens also go into httpOnly cookies, which is convenient when both apps are
 * served from one domain. The two Next.js apps use the Bearer header instead.
 */
function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const base = {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? ('none' as const) : ('lax' as const),
    path: '/',
  };
  res.cookie('accessToken', accessToken, { ...base, maxAge: 24 * 60 * 60 * 1000 });
  res.cookie('refreshToken', refreshToken, { ...base, maxAge: 30 * 24 * 60 * 60 * 1000 });
}

function clearAuthCookies(res: Response) {
  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/' });
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.register(req.body, requestMeta(req));
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return created(res, result, 'Welcome aboard! Your account is ready.');
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body, requestMeta(req));
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return ok(res, result, `Welcome back, ${result.user.name.split(' ')[0]}!`);
});

/** Same credentials check, but refuses accounts without a staff/admin role. */
export const adminLogin = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body, {
    ...requestMeta(req),
    allowedRoles: ['admin', 'staff'],
  });
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return ok(res, result, `Signed in as ${result.user.role}`);
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const token: string | undefined = req.body?.refreshToken || req.cookies?.refreshToken;
  if (!token) throw ApiError.unauthorized('No refresh token supplied');
  const result = await authService.refresh(token);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return ok(res, result, 'Session refreshed');
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token: string | undefined = req.body?.refreshToken || req.cookies?.refreshToken;
  await authService.logout(token, req.user?.id);
  clearAuthCookies(res);
  return ok(res, null, 'Signed out');
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  return ok(res, await authService.getProfile(req.user!.id));
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  return ok(res, await authService.updateProfile(req.user!.id, req.body), 'Profile updated');
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
  return ok(res, null, 'Password changed. Please sign in again on your other devices.');
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const token = await authService.createPasswordReset(req.body.email);
  const resetUrl = token ? `${env.userAppUrl}/reset-password?token=${token}` : null;

  if (resetUrl && !env.isProd) {
    console.info(`[auth] Password reset link for ${req.body.email}: ${resetUrl}`);
  }

  // Always the same answer, whether or not the address exists.
  return ok(
    res,
    // In development the link is returned so you can test without a mail server.
    env.isProd ? null : { resetUrl },
    'If an account exists for that email, a reset link is on its way.',
  );
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.resetPassword(req.body.token, req.body.password);
  return ok(res, null, 'Password updated. You can sign in now.');
});
