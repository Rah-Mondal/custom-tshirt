import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error';
import { apiLimiter } from './middleware/rateLimit';
import { INVOICE_ROOT, UPLOAD_ROOT, ensureStorageDirs } from './middleware/upload';
import routes from './routes';

export function createApp(): Express {
  const app = express();

  ensureStorageDirs();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // Uploaded artwork is loaded cross-origin by both front-ends.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Server-to-server calls and curl have no Origin header.
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin) || !env.isProd) return callback(null, true);
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    }),
  );

  /**
   * The Razorpay webhook signature is computed over the exact request bytes,
   * so this one route keeps its raw body while everything else gets JSON.
   */
  app.use('/api/payments/webhook', express.raw({ type: '*/*', limit: '2mb' }), (req, _res, next) => {
    if (Buffer.isBuffer(req.body)) {
      req.rawBody = req.body;
      try {
        req.body = JSON.parse(req.body.toString('utf8'));
      } catch {
        req.body = {};
      }
    }
    next();
  });

  // Canvas previews arrive as base64 PNGs, hence the generous limit.
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: true, limit: '12mb' }));
  app.use(cookieParser());
  app.use(compression());
  app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // Static files: product shots, design artwork, canvas previews.
  app.use(`/${env.uploadDir}`, express.static(UPLOAD_ROOT, { maxAge: env.isProd ? '30d' : 0 }));
  app.use(`/${env.invoiceDir}`, express.static(INVOICE_ROOT, { maxAge: 0, index: false, dotfiles: 'deny' }));

  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      status: 'ok',
      uptime: Math.round(process.uptime()),
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', apiLimiter, routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
