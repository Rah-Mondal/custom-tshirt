import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db';
import { optionalAuth, requireAdmin } from '../../middleware/auth';
import { uploadLimiter } from '../../middleware/rateLimit';
import { saveDataUrl, toPublicPath, upload } from '../../middleware/upload';
import { validateBody } from '../../middleware/validate';
import { DesignRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { absoluteUrl, toSlug } from '../../utils/helpers';
import { created, ok } from '../../utils/response';
import * as designService from '../catalog/design.service';

const router = Router();

function describe(file: Express.Multer.File) {
  const path = toPublicPath(file);
  return {
    path,
    url: absoluteUrl(path),
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
  };
}

/**
 * Admin file upload. `?folder=products|designs|categories` decides where the
 * file lands; the returned `path` is what you store on the record.
 */
router.post(
  '/',
  uploadLimiter,
  requireAdmin,
  upload.array('files', 10),
  asyncHandler(async (req, res) => {
    const files = (req.files as Express.Multer.File[]) || [];
    if (!files.length) throw ApiError.badRequest('No files were uploaded');
    return created(res, files.map(describe), `${files.length} file(s) uploaded`);
  }),
);

/**
 * Shopper uploads their own artwork from inside the customiser.
 * Stored as a `user_upload` design so it can be reused later, but it never
 * appears in the public design library.
 */
router.post(
  '/design',
  uploadLimiter,
  optionalAuth,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw ApiError.badRequest('Please choose an image to upload');
    const file = describe(req.file);
    const name = String(req.body?.name || req.file.originalname.replace(/\.[^.]+$/, '')).slice(0, 180);

    const design = await designService.createDesign(
      {
        name: name || 'My upload',
        imageUrl: file.path,
        thumbnailUrl: '',
        tags: `upload,${toSlug(name)}`,
        price: 0,
        isPremium: false,
        isActive: true,
        categoryId: null,
      },
      { source: 'user_upload', uploadedBy: req.user?.id },
    );

    return created(res, { ...design, file }, 'Artwork uploaded');
  }),
);

/** Saves a canvas snapshot (base64 PNG) — used for cart and order thumbnails. */
router.post(
  '/preview',
  uploadLimiter,
  optionalAuth,
  validateBody(
    z.object({
      dataUrl: z.string().min(32).max(8_000_000),
      prefix: z.string().trim().max(20).optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const path = saveDataUrl(req.body.dataUrl, 'previews', req.body.prefix || 'preview');
    return created(res, { path, url: absoluteUrl(path) }, 'Preview saved');
  }),
);

/** The signed-in shopper's own uploads, so they can reuse past artwork. */
router.get(
  '/my-designs',
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (!req.user) return ok(res, []);
    const rows = await query<DesignRow>(
      `SELECT * FROM designs WHERE source = 'user_upload' AND uploaded_by = ?
       ORDER BY id DESC LIMIT 50`,
      [req.user.id],
    );
    return ok(res, rows.map(designService.mapDesign));
  }),
);

export default router;
