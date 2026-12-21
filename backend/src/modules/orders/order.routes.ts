import fs from 'fs';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validateBody, validateQuery } from '../../middleware/validate';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { created, ok, paginated } from '../../utils/response';
import { createCheckoutSession } from '../payments/payment.service';
import { getInvoiceFile } from './invoice.service';
import { ORDER_STATUS_LIST } from './order.constants';
import { cancelOrderSchema, checkoutSchema, orderQuerySchema } from './order.schema';
import * as service from './order.service';

const router = Router();

/* ------------------------- public (no account) ------------------------- */

/** Status vocabulary — lets both UIs render labels without hard-coding them. */
router.get(
  '/statuses',
  asyncHandler(async (_req, res) =>
    ok(
      res,
      ORDER_STATUS_LIST.map((status) => ({
        value: status.value,
        label: status.label,
        customerTitle: status.customerTitle,
        description: status.description,
        color: status.color,
        next: status.next,
      })),
    ),
  ),
);

/** Public order tracking — order number plus the email or phone on the order. */
router.get(
  '/track/:orderNumber',
  asyncHandler(async (req, res) => {
    const contact = req.query.contact ? String(req.query.contact) : undefined;
    return ok(res, await service.trackByNumber(req.params.orderNumber, contact));
  }),
);

/* ---------------------------- authenticated ---------------------------- */

router.use(requireAuth);

/** Places the order and, for online payments, hands back a Razorpay session. */
router.post(
  '/',
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    const { order, requiresPayment } = await service.createOrderFromCart(req.user!.id, req.body);

    const payment = requiresPayment ? await createCheckoutSession(order.id, req.user!.id) : null;

    return created(
      res,
      { order, payment, requiresPayment },
      requiresPayment ? 'Order created — complete the payment to confirm it.' : 'Order placed!',
    );
  }),
);

router.get(
  '/',
  validateQuery(orderQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await service.listOrders(req.query as never, { userId: req.user!.id });
    return paginated(res, items, meta);
  }),
);

/**
 * Invoice PDF. Declared before `/:identifier` so the id is not swallowed by
 * the catch-all order lookup.
 */
router.get(
  '/:id/invoice',
  asyncHandler(async (req, res) => {
    const orderId = Number(req.params.id);
    const isStaff = req.user!.role !== 'user';
    // Throws 403 if the order belongs to someone else.
    const order = await service.getOrder(orderId, {
      userId: isStaff ? undefined : req.user!.id,
      adminView: isStaff,
    });

    const { filePath, fileName } = await getInvoiceFile(order.id);
    if (!fs.existsSync(filePath)) throw ApiError.notFound('Invoice file is missing');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === 'true' ? 'attachment' : 'inline'}; filename="${fileName}"`,
    );
    fs.createReadStream(filePath).pipe(res);
  }),
);

router.post(
  '/:id/cancel',
  validateBody(cancelOrderSchema),
  asyncHandler(async (req, res) =>
    ok(
      res,
      await service.cancelOrder(Number(req.params.id), req.body.reason, { userId: req.user!.id }),
      'Your order has been cancelled',
    ),
  ),
);

/** Reopens checkout for an order whose payment failed or was abandoned. */
router.post(
  '/:id/retry-payment',
  asyncHandler(async (req, res) =>
    ok(res, await createCheckoutSession(Number(req.params.id), req.user!.id), 'Payment session ready'),
  ),
);

router.get(
  '/:identifier',
  asyncHandler(async (req, res) =>
    ok(res, await service.getOrder(req.params.identifier, { userId: req.user!.id })),
  ),
);

export default router;
