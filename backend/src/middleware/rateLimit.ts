import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const skip = () => !env.isProd && process.env.DISABLE_RATE_LIMIT === 'true';

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  message: { success: false, message: 'Too many requests, please slow down', code: 'RATE_LIMITED' },
});

export const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  message: {
    success: false,
    message: 'Too many attempts. Please try again in a few minutes.',
    code: 'RATE_LIMITED',
  },
});

export const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  message: { success: false, message: 'Too many uploads, please wait a moment', code: 'RATE_LIMITED' },
});
