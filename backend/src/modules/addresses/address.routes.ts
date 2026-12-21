import { Router } from 'express';
import { z } from 'zod';
import { execute, insert, query, queryOne, transaction } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AddressRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { created, noContent, ok } from '../../utils/response';
import { addressInputSchema } from '../auth/auth.schema';

const router = Router();
router.use(requireAuth);

const updateSchema = addressInputSchema.partial();

async function loadOwned(addressId: number, userId: number): Promise<AddressRow> {
  const row = await queryOne<AddressRow>('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [
    addressId,
    userId,
  ]);
  if (!row) throw ApiError.notFound('Address not found');
  return row;
}

/** GET /api/addresses — default address first. */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = await query<AddressRow>(
      'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
      [req.user!.id],
    );
    return ok(res, rows);
  }),
);

router.post(
  '/',
  validateBody(addressInputSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof addressInputSchema>;

    const id = await transaction(async (conn) => {
      const [{ count }] = await query<{ count: number }>(
        'SELECT COUNT(*) AS count FROM addresses WHERE user_id = ?',
        [userId],
        conn,
      );
      // The very first address is always the default, whatever was sent.
      const makeDefault = body.isDefault || Number(count) === 0;
      if (makeDefault) {
        await execute('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId], conn);
      }
      return insert(
        `INSERT INTO addresses
          (user_id, label, full_name, phone, alternate_phone, line1, line2, landmark, city, state, pincode, country, is_default)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          userId,
          body.label || 'Home',
          body.fullName,
          body.phone,
          body.alternatePhone || null,
          body.line1,
          body.line2 || null,
          body.landmark || null,
          body.city,
          body.state,
          body.pincode,
          body.country || 'India',
          makeDefault ? 1 : 0,
        ],
        conn,
      );
    });

    return created(res, await queryOne<AddressRow>('SELECT * FROM addresses WHERE id = ?', [id]), 'Address saved');
  }),
);

router.put(
  '/:id',
  validateBody(updateSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const addressId = Number(req.params.id);
    await loadOwned(addressId, userId);

    const body = req.body as Partial<z.infer<typeof addressInputSchema>>;
    const map: Record<string, unknown> = {
      label: body.label,
      full_name: body.fullName,
      phone: body.phone,
      alternate_phone: body.alternatePhone,
      line1: body.line1,
      line2: body.line2,
      landmark: body.landmark,
      city: body.city,
      state: body.state,
      pincode: body.pincode,
      country: body.country,
    };
    const entries = Object.entries(map).filter(([, v]) => v !== undefined);

    await transaction(async (conn) => {
      if (entries.length) {
        await execute(
          `UPDATE addresses SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ? AND user_id = ?`,
          [...entries.map(([, v]) => v), addressId, userId],
          conn,
        );
      }
      if (body.isDefault) {
        await execute('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId], conn);
        await execute('UPDATE addresses SET is_default = 1 WHERE id = ?', [addressId], conn);
      }
    });

    return ok(res, await queryOne<AddressRow>('SELECT * FROM addresses WHERE id = ?', [addressId]), 'Address updated');
  }),
);

router.patch(
  '/:id/default',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const addressId = Number(req.params.id);
    await loadOwned(addressId, userId);
    await transaction(async (conn) => {
      await execute('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId], conn);
      await execute('UPDATE addresses SET is_default = 1 WHERE id = ?', [addressId], conn);
    });
    return ok(res, null, 'Default address updated');
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const addressId = Number(req.params.id);
    const address = await loadOwned(addressId, userId);

    await execute('DELETE FROM addresses WHERE id = ? AND user_id = ?', [addressId, userId]);

    // Promote the newest remaining address so the account always has a default.
    if (address.is_default) {
      const next = await queryOne<AddressRow>(
        'SELECT id FROM addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1',
        [userId],
      );
      if (next) await execute('UPDATE addresses SET is_default = 1 WHERE id = ?', [next.id]);
    }

    return noContent(res, 'Address removed');
  }),
);

export default router;
