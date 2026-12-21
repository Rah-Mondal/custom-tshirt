import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { listNotifications, markAllRead, markRead } from '../../services/notifications';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { absoluteUrl, money } from '../../utils/helpers';
import { noContent, ok } from '../../utils/response';

const router = Router();
router.use(requireAuth);

/** Headline numbers for the "My account" page. */
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const id = req.user!.id;
    const row = await queryOne<{
      order_count: number;
      total_spent: number;
      active_orders: number;
      saved_designs: number;
      addresses: number;
    }>(
      `SELECT
        (SELECT COUNT(*) FROM orders WHERE user_id = ?) AS order_count,
        (SELECT COALESCE(SUM(grand_total),0) FROM orders
          WHERE user_id = ? AND status NOT IN ('cancelled','refunded')) AS total_spent,
        (SELECT COUNT(*) FROM orders WHERE user_id = ?
          AND status IN ('confirmed','processing','printing','packed','shipped','out_for_delivery')) AS active_orders,
        (SELECT COUNT(*) FROM customizations WHERE user_id = ?) AS saved_designs,
        (SELECT COUNT(*) FROM addresses WHERE user_id = ?) AS addresses`,
      [id, id, id, id, id],
    );

    return ok(res, {
      orderCount: Number(row?.order_count ?? 0),
      totalSpent: money(Number(row?.total_spent ?? 0)),
      activeOrders: Number(row?.active_orders ?? 0),
      savedDesigns: Number(row?.saved_designs ?? 0),
      addressCount: Number(row?.addresses ?? 0),
    });
  }),
);

/* ---------------------------- notifications ---------------------------- */

router.get(
  '/notifications',
  asyncHandler(async (req, res) =>
    ok(
      res,
      await listNotifications({
        audience: 'user',
        userId: req.user!.id,
        unreadOnly: req.query.unread === 'true',
        limit: Number(req.query.limit) || 30,
      }),
    ),
  ),
);

router.post(
  '/notifications/read',
  validateBody(z.object({ ids: z.array(z.coerce.number().int().positive()).min(1) })),
  asyncHandler(async (req, res) => {
    await markRead(req.body.ids, 'user', req.user!.id);
    return ok(res, null, 'Marked as read');
  }),
);

router.post(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await markAllRead('user', req.user!.id);
    return ok(res, null, 'All caught up');
  }),
);

/* ------------------------------- wishlist ------------------------------ */

router.get(
  '/wishlist',
  asyncHandler(async (req, res) => {
    const rows = await query<{
      id: number;
      product_id: number | null;
      template_id: number | null;
      name: string | null;
      slug: string | null;
      price: number | null;
      image: string | null;
    }>(
      `SELECT w.id, w.product_id, w.template_id,
              COALESCE(t.name, p.name) AS name,
              COALESCE(t.slug, p.slug) AS slug,
              COALESCE(NULLIF(p.sale_price,0), p.base_price) + COALESCE(t.extra_price,0) AS price,
              COALESCE(t.preview_front,
                (SELECT pi.image_url FROM product_images pi WHERE pi.product_id = p.id
                  ORDER BY pi.is_primary DESC LIMIT 1)) AS image
       FROM wishlists w
       LEFT JOIN templates t ON t.id = w.template_id
       LEFT JOIN products p ON p.id = COALESCE(w.product_id, t.product_id)
       WHERE w.user_id = ?
       ORDER BY w.id DESC`,
      [req.user!.id],
    );

    return ok(
      res,
      rows.map((row) => ({
        id: row.id,
        productId: row.product_id,
        templateId: row.template_id,
        name: row.name,
        slug: row.slug,
        price: row.price != null ? money(Number(row.price)) : null,
        image: absoluteUrl(row.image),
      })),
    );
  }),
);

router.post(
  '/wishlist',
  validateBody(
    z
      .object({
        productId: z.coerce.number().int().positive().optional(),
        templateId: z.coerce.number().int().positive().optional(),
      })
      .refine((data) => data.productId || data.templateId, { message: 'Nothing to save' }),
  ),
  asyncHandler(async (req, res) => {
    await execute(
      `INSERT INTO wishlists (user_id, product_id, template_id) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE created_at = created_at`,
      [req.user!.id, req.body.productId ?? null, req.body.templateId ?? null],
    );
    return ok(res, null, 'Saved to your wishlist');
  }),
);

router.delete(
  '/wishlist/:id',
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM wishlists WHERE id = ? AND user_id = ?', [
      Number(req.params.id),
      req.user!.id,
    ]);
    if (!result.affectedRows) throw ApiError.notFound('Not found in your wishlist');
    return noContent(res, 'Removed from your wishlist');
  }),
);

export default router;
