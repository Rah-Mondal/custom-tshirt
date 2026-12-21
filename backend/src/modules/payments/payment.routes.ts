import { Request, Router } from 'express';
import { env } from '../../config/env';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { verifyWebhookSignature } from '../../services/razorpay';
import { asyncHandler } from '../../utils/asyncHandler';
import { ok } from '../../utils/response';
import { paymentFailedSchema, verifyPaymentSchema } from '../orders/order.schema';
import * as service from './payment.service';

const router = Router();

/** Tells the storefront which payment methods are usable before checkout renders. */
router.get(
  '/config',
  asyncHandler(async (_req, res) =>
    ok(res, {
      razorpayEnabled: env.razorpay.enabled,
      razorpayKeyId: env.razorpay.keyId || null,
      codEnabled: env.pricing.enableCod,
      codFee: env.pricing.codFee,
      currency: env.currency,
    }),
  ),
);

/**
 * Razorpay webhook. Mounted with a raw body parser in app.ts so the HMAC is
 * computed over the exact bytes Razorpay signed.
 *
 * Dashboard > Settings > Webhooks:
 *   URL    {API_PUBLIC_URL}/api/payments/webhook
 *   Events payment.captured, payment.failed, refund.processed
 *
 * Declared before `/:orderId/session` so it is never shadowed by that route.
 */
router.post(
  '/webhook',
  asyncHandler(async (req: Request, res) => {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

    if (env.razorpay.webhookSecret) {
      if (!signature || !verifyWebhookSignature(raw, signature)) {
        // 400 makes Razorpay retry, and surfaces a wrong secret quickly.
        return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
      }
    } else {
      console.warn(
        '[razorpay] webhook received but RAZORPAY_WEBHOOK_SECRET is not set — skipping verification',
      );
    }

    const body =
      req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)
        ? (req.body as Record<string, unknown>)
        : (JSON.parse(raw.toString('utf8')) as Record<string, unknown>);

    await service.handleWebhookEvent(
      String(body.event ?? ''),
      (body.payload as Record<string, unknown>) ?? {},
    );

    // Always 200 once handled so Razorpay stops retrying.
    return res.status(200).json({ success: true });
  }),
);

router.post(
  '/verify',
  requireAuth,
  validateBody(verifyPaymentSchema),
  asyncHandler(async (req, res) =>
    ok(res, await service.verifyAndCapture(req.body), 'Payment successful. Your order is confirmed!'),
  ),
);

router.post(
  '/failed',
  requireAuth,
  validateBody(paymentFailedSchema),
  asyncHandler(async (req, res) => {
    await service.recordFailure(req.body);
    return ok(res, null, 'Payment was not completed. You can retry from your orders page.');
  }),
);

/** Opens (or reopens) the Razorpay checkout for an order. */
router.post(
  '/:orderId/session',
  requireAuth,
  asyncHandler(async (req, res) =>
    ok(res, await service.createCheckoutSession(Number(req.params.orderId), req.user!.id)),
  ),
);

export default router;
