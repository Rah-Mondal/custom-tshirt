import { Request, Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { calculateTotals, findValidCoupon } from '../../services/pricing';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { ok } from '../../utils/response';
import * as service from './cart.service';
import { CartOwner } from './cart.service';

const router = Router();
router.use(optionalAuth);

/**
 * Signed-in shoppers use their account cart; guests send a UUID in the
 * `x-cart-session` header, which the storefront keeps in localStorage.
 */
function owner(req: Request): CartOwner {
  if (req.user) return { userId: req.user.id };
  const sessionId = String(req.headers['x-cart-session'] || '').trim();
  if (!sessionId) {
    throw ApiError.badRequest('Missing cart session. Refresh the page and try again.');
  }
  return { sessionId };
}

const addSchema = z.object({
  productId: z.coerce.number().int().positive(),
  size: z.string().trim().min(1).max(12),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  colorId: z.coerce.number().int().positive().nullable().optional(),
  customizationUuid: z.string().uuid().nullable().optional(),
  templateId: z.coerce.number().int().positive().nullable().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const coupon = req.query.coupon ? String(req.query.coupon) : null;
    return ok(res, await service.getCart(owner(req), { couponCode: coupon }));
  }),
);

router.post(
  '/items',
  validateBody(addSchema),
  asyncHandler(async (req, res) => ok(res, await service.addItem(owner(req), req.body), 'Added to cart')),
);

router.patch(
  '/items/:id',
  validateBody(z.object({ quantity: z.coerce.number().int().min(0).max(20) })),
  asyncHandler(async (req, res) =>
    ok(
      res,
      await service.updateItemQuantity(owner(req), Number(req.params.id), req.body.quantity),
      'Cart updated',
    ),
  ),
);

router.delete(
  '/items/:id',
  asyncHandler(async (req, res) =>
    ok(res, await service.removeItem(owner(req), Number(req.params.id)), 'Item removed'),
  ),
);

router.delete(
  '/',
  asyncHandler(async (req, res) => {
    await service.clearCart(owner(req));
    return ok(res, await service.getCart(owner(req)), 'Cart cleared');
  }),
);

/** Moves a guest cart onto the account right after sign-in / sign-up. */
router.post(
  '/merge',
  requireAuth,
  validateBody(z.object({ sessionId: z.string().uuid() })),
  asyncHandler(async (req, res) =>
    ok(res, await service.mergeGuestCart(req.body.sessionId, req.user!.id), 'Your cart is ready'),
  ),
);

/** Validates a coupon against the live cart without storing it anywhere. */
router.post(
  '/coupon',
  validateBody(z.object({ code: z.string().trim().min(1).max(40) })),
  asyncHandler(async (req, res) => {
    const cart = await service.getCart(owner(req));
    const { coupon, message } = await findValidCoupon(
      req.body.code,
      cart.totals.subtotal,
      req.user?.id ?? null,
    );
    if (!coupon) throw ApiError.badRequest(message || 'That coupon code is not valid');

    const totals = await calculateTotals({
      subtotal: cart.totals.subtotal,
      couponCode: coupon.code,
      userId: req.user?.id ?? null,
    });
    return ok(
      res,
      { coupon: { code: coupon.code, description: coupon.description }, totals },
      `Coupon ${coupon.code} applied`,
    );
  }),
);

export default router;
