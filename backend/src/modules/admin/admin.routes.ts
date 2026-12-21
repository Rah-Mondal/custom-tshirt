import fs from 'fs';
import { Router } from 'express';
import { z } from 'zod';
import { execute, insert, query, queryOne } from '../../config/db';
import { requireAdmin, requireSuperAdmin } from '../../middleware/auth';
import { validateBody, validateQuery } from '../../middleware/validate';
import { listNotifications, markAllRead, markRead } from '../../services/notifications';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { formatCurrency, hashPassword, money } from '../../utils/helpers';
import { buildPaginationMeta, created, noContent, ok, paginated } from '../../utils/response';
import { getPrintSheet } from '../customization/customization.service';
import { generateInvoice, getInvoiceFile } from '../orders/invoice.service';
import {
  adminNoteSchema,
  cancelOrderSchema,
  orderQuerySchema,
  trackingSchema,
  updateStatusSchema,
} from '../orders/order.schema';
import * as orderService from '../orders/order.service';
import { refundOrder } from '../payments/payment.service';
import * as dashboard from './dashboard.service';

const router = Router();
router.use(requireAdmin);

/* ------------------------------ dashboard ------------------------------ */

const rangeSchema = z.object({
  range: z.enum(['7d', '30d', '90d', '12m', 'all']).default('30d'),
});

router.get(
  '/dashboard',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { range } = req.query as unknown as z.infer<typeof rangeSchema>;
    const [stats, series, topProducts, topDesigns, recentOrders, workQueue] = await Promise.all([
      dashboard.getStats(range),
      dashboard.getRevenueSeries(range),
      dashboard.getTopProducts(),
      dashboard.getTopDesigns(),
      dashboard.getRecentOrders(),
      dashboard.getWorkQueue(),
    ]);
    return ok(res, { stats, series, topProducts, topDesigns, recentOrders, workQueue });
  }),
);

/* -------------------------------- orders ------------------------------- */

/** Counts behind the order-list tabs. Declared before `/orders/:id`. */
router.get(
  '/orders/counts',
  asyncHandler(async (_req, res) => {
    const row = await queryOne<Record<string, number>>(
      `SELECT
        (SELECT COUNT(*) FROM orders) AS all_orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'confirmed') AS new_orders,
        (SELECT COUNT(*) FROM orders
          WHERE status IN ('processing','printing','packed','shipped','out_for_delivery')) AS active_orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'delivered') AS completed_orders,
        (SELECT COUNT(*) FROM orders WHERE status IN ('cancelled','returned','refunded')) AS cancelled_orders,
        (SELECT COUNT(*) FROM orders WHERE payment_status = 'pending') AS unpaid_orders`,
    );
    return ok(res, {
      all: Number(row?.all_orders ?? 0),
      new: Number(row?.new_orders ?? 0),
      active: Number(row?.active_orders ?? 0),
      completed: Number(row?.completed_orders ?? 0),
      cancelled: Number(row?.cancelled_orders ?? 0),
      unpaid: Number(row?.unpaid_orders ?? 0),
    });
  }),
);

/** CSV export honouring the same filters as the list. */
router.get(
  '/orders/export',
  validateQuery(orderQuerySchema),
  asyncHandler(async (req, res) => {
    const params = { ...(req.query as object), page: 1, limit: 1000 } as never;
    const { items } = await orderService.listOrders(params);

    const header = [
      'Order number', 'Placed at', 'Customer', 'Email', 'Phone', 'City', 'State', 'Pincode',
      'Items', 'Total', 'Payment method', 'Payment status', 'Order status', 'Invoice', 'Courier', 'AWB',
    ];
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [header.map(escape).join(',')];

    items.forEach((order) => {
      lines.push(
        [
          order.orderNumber,
          new Date(order.placedAt).toISOString(),
          order.customerName,
          order.customerEmail,
          order.customerPhone,
          order.city,
          order.state,
          order.pincode,
          order.itemCount,
          order.grandTotal,
          order.paymentMethod,
          order.paymentStatus,
          order.status,
          order.invoiceNumber ?? '',
          order.courierName ?? '',
          order.trackingNumber ?? '',
        ]
          .map(escape)
          .join(','),
      );
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="orders-${Date.now()}.csv"`);
    // BOM so Excel opens the UTF-8 correctly.
    return res.send('﻿' + lines.join('\n'));
  }),
);

/** Bulk-generate labels before a courier pickup. */
router.post(
  '/orders/invoices/bulk',
  validateBody(z.object({ orderIds: z.array(z.coerce.number().int().positive()).min(1).max(100) })),
  asyncHandler(async (req, res) => {
    const results: Array<{ orderId: number; ok: boolean; invoiceNumber?: string; error?: string }> = [];
    for (const orderId of req.body.orderIds) {
      try {
        const result = await generateInvoice(orderId);
        results.push({ orderId, ok: true, invoiceNumber: result.invoiceNumber });
      } catch (error) {
        results.push({ orderId, ok: false, error: (error as Error).message });
      }
    }
    return ok(res, results, `${results.filter((r) => r.ok).length} invoice(s) ready`);
  }),
);

router.get(
  '/orders',
  validateQuery(orderQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await orderService.listOrders(req.query as never);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/orders/:id',
  asyncHandler(async (req, res) =>
    ok(res, await orderService.getOrder(Number(req.params.id), { adminView: true })),
  ),
);

/** Full artwork placement for the print team. */
router.get(
  '/orders/:id/print-sheet',
  asyncHandler(async (req, res) => {
    const order = await orderService.getOrder(Number(req.params.id), { adminView: true });
    const sheets = await Promise.all(
      order.items.filter((item) => item.customizationId).map((item) => getPrintSheet(item.customizationId!)),
    );
    return ok(res, { order, sheets });
  }),
);

/** Generates the invoice + shipping label PDF (idempotent unless `force`). */
router.post(
  '/orders/:id/invoice',
  asyncHandler(async (req, res) => {
    const result = await generateInvoice(Number(req.params.id), req.body?.force === true);
    return created(
      res,
      {
        invoiceNumber: result.invoiceNumber,
        downloadUrl: `/api/admin/orders/${req.params.id}/invoice`,
        regenerated: result.regenerated,
      },
      result.regenerated ? 'Invoice generated' : 'Invoice already exists',
    );
  }),
);

/** Streams the PDF — open in a new tab to print, or add ?download=true. */
router.get(
  '/orders/:id/invoice',
  asyncHandler(async (req, res) => {
    const { filePath, fileName } = await getInvoiceFile(Number(req.params.id));
    if (!fs.existsSync(filePath)) throw ApiError.notFound('Invoice file is missing');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === 'true' ? 'attachment' : 'inline'}; filename="${fileName}"`,
    );
    fs.createReadStream(filePath).pipe(res);
  }),
);

router.patch(
  '/orders/:id/status',
  validateBody(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const order = await orderService.updateOrderStatus(Number(req.params.id), req.body, req.user!.id);
    return ok(res, order, `Order marked as ${order.statusLabel.toLowerCase()}`);
  }),
);

router.patch(
  '/orders/:id/tracking',
  validateBody(trackingSchema),
  asyncHandler(async (req, res) =>
    ok(
      res,
      await orderService.updateTracking(Number(req.params.id), req.body, req.user!.id),
      'Tracking details saved',
    ),
  ),
);

router.patch(
  '/orders/:id/note',
  validateBody(adminNoteSchema),
  asyncHandler(async (req, res) => {
    await orderService.setAdminNote(Number(req.params.id), req.body.adminNote);
    return ok(res, null, 'Note saved');
  }),
);

router.post(
  '/orders/:id/cancel',
  validateBody(cancelOrderSchema),
  asyncHandler(async (req, res) =>
    ok(
      res,
      await orderService.cancelOrder(Number(req.params.id), req.body.reason, { adminId: req.user!.id }),
      'Order cancelled',
    ),
  ),
);

router.post(
  '/orders/:id/refund',
  validateBody(z.object({ amount: z.coerce.number().min(0).optional() })),
  asyncHandler(async (req, res) => {
    const result = await refundOrder(Number(req.params.id), req.body.amount);
    return ok(res, result, `Refund of ${formatCurrency(result.amount)} initiated`);
  }),
);

/* ----------------------------- notifications --------------------------- */

router.get(
  '/notifications',
  asyncHandler(async (req, res) =>
    ok(
      res,
      await listNotifications({
        audience: 'admin',
        unreadOnly: req.query.unread === 'true',
        limit: Number(req.query.limit) || 50,
      }),
    ),
  ),
);

router.post(
  '/notifications/read',
  validateBody(z.object({ ids: z.array(z.coerce.number().int().positive()).min(1) })),
  asyncHandler(async (req, res) => {
    await markRead(req.body.ids, 'admin');
    return ok(res, null, 'Marked as read');
  }),
);

router.post(
  '/notifications/read-all',
  asyncHandler(async (_req, res) => {
    await markAllRead('admin');
    return ok(res, null, 'All caught up');
  }),
);

/* ------------------------------- customers ----------------------------- */

router.get(
  '/customers',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = req.query.search ? `%${String(req.query.search)}%` : null;

    const where = ["u.role = 'user'"];
    const values: unknown[] = [];
    if (search) {
      where.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
      values.push(search, search, search);
    }

    const [{ total }] = await query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM users u WHERE ${where.join(' AND ')}`,
      values,
    );

    const rows = await query<{
      id: number;
      name: string;
      email: string;
      phone: string | null;
      is_active: number;
      created_at: Date;
      order_count: number;
      total_spent: number;
      last_order: Date | null;
    }>(
      `SELECT u.id, u.name, u.email, u.phone, u.is_active, u.created_at,
              COUNT(o.id) AS order_count,
              COALESCE(SUM(CASE WHEN o.status NOT IN ('cancelled','refunded')
                                THEN o.grand_total ELSE 0 END),0) AS total_spent,
              MAX(o.placed_at) AS last_order
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       WHERE ${where.join(' AND ')}
       GROUP BY u.id, u.name, u.email, u.phone, u.is_active, u.created_at
       ORDER BY total_spent DESC, u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...values, limit, (page - 1) * limit],
    );

    return paginated(
      res,
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        isActive: Boolean(row.is_active),
        joinedAt: row.created_at,
        orderCount: Number(row.order_count),
        totalSpent: money(Number(row.total_spent)),
        lastOrderAt: row.last_order,
      })),
      buildPaginationMeta(page, limit, Number(total)),
    );
  }),
);

router.get(
  '/customers/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const user = await queryOne(
      'SELECT id, name, email, phone, role, is_active, created_at, last_login_at FROM users WHERE id = ?',
      [id],
    );
    if (!user) throw ApiError.notFound('Customer not found');

    const [addresses, orders] = await Promise.all([
      query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC', [id]),
      orderService.listOrders({ page: 1, limit: 20, sort: 'newest' } as never, { userId: id }),
    ]);

    return ok(res, { user, addresses, orders: orders.items });
  }),
);

router.patch(
  '/customers/:id/status',
  requireSuperAdmin,
  validateBody(z.object({ isActive: z.boolean() })),
  asyncHandler(async (req, res) => {
    await execute("UPDATE users SET is_active = ? WHERE id = ? AND role = 'user'", [
      req.body.isActive ? 1 : 0,
      Number(req.params.id),
    ]);
    return ok(res, null, req.body.isActive ? 'Customer re-enabled' : 'Customer disabled');
  }),
);

/* -------------------------------- staff -------------------------------- */

router.get(
  '/staff',
  requireSuperAdmin,
  asyncHandler(async (_req, res) =>
    ok(
      res,
      await query(
        `SELECT id, name, email, phone, role, is_active, created_at, last_login_at
         FROM users WHERE role IN ('admin','staff') ORDER BY id`,
      ),
    ),
  ),
);

router.post(
  '/staff',
  requireSuperAdmin,
  validateBody(
    z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email(),
      phone: z.string().trim().max(20).optional().or(z.literal('')),
      password: z.string().min(8).max(72),
      role: z.enum(['admin', 'staff']).default('staff'),
    }),
  ),
  asyncHandler(async (req, res) => {
    const exists = await queryOne('SELECT id FROM users WHERE email = ?', [req.body.email]);
    if (exists) throw ApiError.conflict('A user with that email already exists');

    const id = await insert(
      'INSERT INTO users (name, email, phone, password_hash, role, email_verified) VALUES (?,?,?,?,?,1)',
      [
        req.body.name,
        req.body.email,
        req.body.phone || null,
        await hashPassword(req.body.password),
        req.body.role,
      ],
    );
    return created(
      res,
      await queryOne('SELECT id, name, email, role, is_active FROM users WHERE id = ?', [id]),
      'Team member added',
    );
  }),
);

/* ------------------------------- coupons ------------------------------- */

const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(255).optional().or(z.literal('')),
  discountType: z.enum(['percent', 'fixed']).default('percent'),
  discountValue: z.coerce.number().min(0),
  minOrderValue: z.coerce.number().min(0).default(0),
  maxDiscount: z.coerce.number().min(0).nullable().optional(),
  usageLimit: z.coerce.number().int().min(0).nullable().optional(),
  perUserLimit: z.coerce.number().int().min(0).default(1),
  startsAt: z.string().max(30).optional().or(z.literal('')),
  expiresAt: z.string().max(30).optional().or(z.literal('')),
  isActive: z.boolean().default(true),
});

router.get(
  '/coupons',
  asyncHandler(async (_req, res) => ok(res, await query('SELECT * FROM coupons ORDER BY id DESC'))),
);

router.post(
  '/coupons',
  validateBody(couponSchema),
  asyncHandler(async (req, res) => {
    const id = await insert(
      `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_value,
                            max_discount, usage_limit, per_user_limit, starts_at, expires_at, is_active)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        req.body.code,
        req.body.description || null,
        req.body.discountType,
        req.body.discountValue,
        req.body.minOrderValue,
        req.body.maxDiscount ?? null,
        req.body.usageLimit ?? null,
        req.body.perUserLimit,
        req.body.startsAt || null,
        req.body.expiresAt || null,
        req.body.isActive ? 1 : 0,
      ],
    );
    return created(res, await queryOne('SELECT * FROM coupons WHERE id = ?', [id]), 'Coupon created');
  }),
);

router.put(
  '/coupons/:id',
  validateBody(couponSchema.partial()),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const map: Record<string, unknown> = {
      code: req.body.code,
      description: req.body.description === '' ? null : req.body.description,
      discount_type: req.body.discountType,
      discount_value: req.body.discountValue,
      min_order_value: req.body.minOrderValue,
      max_discount: req.body.maxDiscount === undefined ? undefined : req.body.maxDiscount,
      usage_limit: req.body.usageLimit === undefined ? undefined : req.body.usageLimit,
      per_user_limit: req.body.perUserLimit,
      starts_at: req.body.startsAt === '' ? null : req.body.startsAt,
      expires_at: req.body.expiresAt === '' ? null : req.body.expiresAt,
      is_active: req.body.isActive === undefined ? undefined : req.body.isActive ? 1 : 0,
    };
    const entries = Object.entries(map).filter(([, v]) => v !== undefined);
    if (entries.length) {
      await execute(
        `UPDATE coupons SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
        [...entries.map(([, v]) => v), id],
      );
    }
    return ok(res, await queryOne('SELECT * FROM coupons WHERE id = ?', [id]), 'Coupon updated');
  }),
);

router.delete(
  '/coupons/:id',
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM coupons WHERE id = ?', [Number(req.params.id)]);
    if (!result.affectedRows) throw ApiError.notFound('Coupon not found');
    return noContent(res, 'Coupon removed');
  }),
);

/* ------------------------------- settings ------------------------------ */

router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const rows = await query<{ key_name: string; value: string }>('SELECT key_name, value FROM settings');
    const settings: Record<string, string> = {};
    rows.forEach((row) => {
      settings[row.key_name] = row.value;
    });
    return ok(res, settings);
  }),
);

router.put(
  '/settings',
  requireSuperAdmin,
  validateBody(z.record(z.string().max(80), z.string().max(2000))),
  asyncHandler(async (req, res) => {
    for (const [key, value] of Object.entries(req.body as Record<string, string>)) {
      await execute(
        'INSERT INTO settings (key_name, value) VALUES (?,?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
        [key, value],
      );
    }
    return ok(res, req.body, 'Settings saved');
  }),
);

export default router;
