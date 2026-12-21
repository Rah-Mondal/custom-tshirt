import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { created, ok } from '../../utils/response';
import { designDataSchema } from '../catalog/catalog.schema';
import * as service from './customization.service';
import { CustomizationRow, mapCustomization } from './customization.service';

const router = Router();

const saveSchema = z.object({
  productId: z.coerce.number().int().positive(),
  colorId: z.coerce.number().int().positive().nullable().optional(),
  templateId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().trim().max(180).optional(),
  designData: designDataSchema,
  previewFront: z.string().max(8_000_000).nullable().optional(),
  previewBack: z.string().max(8_000_000).nullable().optional(),
});

/**
 * Saving a design does NOT require an account — shoppers customise first and
 * sign in at checkout, exactly as the brief describes.
 */
router.post(
  '/',
  optionalAuth,
  validateBody(saveSchema),
  asyncHandler(async (req, res) => {
    const result = await service.saveCustomization(req.body, req.user?.id ?? null);
    return created(res, result, 'Design saved');
  }),
);

/** Live price preview while the shopper is still editing. */
router.post(
  '/quote',
  validateBody(z.object({ designData: designDataSchema })),
  asyncHandler(async (req, res) => {
    const extraPrice = await service.priceLayers(req.body.designData.layers);
    return ok(res, { extraPrice });
  }),
);

router.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await query<CustomizationRow>(
      'SELECT * FROM customizations WHERE user_id = ? ORDER BY id DESC LIMIT 50',
      [req.user!.id],
    );
    return ok(res, rows.map(mapCustomization));
  }),
);

/** Attaches designs made while signed out to the account that just signed in. */
router.post(
  '/claim',
  requireAuth,
  validateBody(z.object({ uuids: z.array(z.string().uuid()).max(50) })),
  asyncHandler(async (req, res) => {
    await service.claimGuestCustomizations(req.body.uuids, req.user!.id);
    return ok(res, null, 'Designs saved to your account');
  }),
);

router.get(
  '/:uuid',
  asyncHandler(async (req, res) => ok(res, await service.getCustomization(req.params.uuid))),
);

export default router;
