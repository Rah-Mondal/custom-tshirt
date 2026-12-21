import { Router } from 'express';
import { execute, insert, query, queryOne } from '../../config/db';
import { requireAdmin } from '../../middleware/auth';
import { validateBody, validateQuery } from '../../middleware/validate';
import { ApiError } from '../../utils/ApiError';
import { asyncHandler } from '../../utils/asyncHandler';
import { absoluteUrl, uniqueSlug } from '../../utils/helpers';
import { created, noContent, ok, paginated } from '../../utils/response';
import {
  categorySchema,
  categoryUpdateSchema,
  designCategorySchema,
  designQuerySchema,
  designSchema,
  designUpdateSchema,
  productQuerySchema,
  productSchema,
  productUpdateSchema,
  templateQuerySchema,
  templateSchema,
  templateUpdateSchema,
} from './catalog.schema';
import * as designService from './design.service';
import * as productService from './product.service';
import * as templateService from './template.service';

const router = Router();
router.use(requireAdmin);

/* ------------------------------ categories ----------------------------- */

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const rows = await query<{ id: number; image_url: string | null }>(
      `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
       FROM categories c ORDER BY c.sort_order, c.name`,
    );
    return ok(res, rows.map((r) => ({ ...r, image_url: absoluteUrl(r.image_url) })));
  }),
);

router.post(
  '/categories',
  validateBody(categorySchema),
  asyncHandler(async (req, res) => {
    const slug = await uniqueSlug('categories', req.body.name);
    const id = await insert(
      `INSERT INTO categories (name, slug, description, image_url, parent_id, sort_order, is_active)
       VALUES (?,?,?,?,?,?,?)`,
      [
        req.body.name,
        slug,
        req.body.description || null,
        req.body.imageUrl || null,
        req.body.parentId ?? null,
        req.body.sortOrder ?? 0,
        req.body.isActive === false ? 0 : 1,
      ],
    );
    return created(res, await queryOne('SELECT * FROM categories WHERE id = ?', [id]), 'Category created');
  }),
);

router.put(
  '/categories/:id',
  validateBody(categoryUpdateSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne<{ id: number; name: string }>(
      'SELECT id, name FROM categories WHERE id = ?',
      [id],
    );
    if (!existing) throw ApiError.notFound('Category not found');

    const map: Record<string, unknown> = {
      name: req.body.name,
      description: req.body.description === '' ? null : req.body.description,
      image_url: req.body.imageUrl === '' ? null : req.body.imageUrl,
      parent_id: req.body.parentId === undefined ? undefined : req.body.parentId,
      sort_order: req.body.sortOrder,
      is_active: req.body.isActive === undefined ? undefined : req.body.isActive ? 1 : 0,
    };
    const entries = Object.entries(map).filter(([, v]) => v !== undefined);
    if (req.body.name && req.body.name !== existing.name) {
      entries.push(['slug', await uniqueSlug('categories', req.body.name, id)]);
    }
    if (entries.length) {
      await execute(
        `UPDATE categories SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
        [...entries.map(([, v]) => v), id],
      );
    }
    return ok(res, await queryOne('SELECT * FROM categories WHERE id = ?', [id]), 'Category updated');
  }),
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM categories WHERE id = ?', [Number(req.params.id)]);
    if (!result.affectedRows) throw ApiError.notFound('Category not found');
    return noContent(res, 'Category removed');
  }),
);

/* ------------------------------- products ------------------------------ */

router.get(
  '/products',
  validateQuery(productQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await productService.listProducts(req.query as never, true);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/products/:id',
  asyncHandler(async (req, res) => ok(res, await productService.getProduct(Number(req.params.id), true))),
);

router.post(
  '/products',
  validateBody(productSchema),
  asyncHandler(async (req, res) =>
    created(res, await productService.createProduct(req.body), 'T-shirt added to the catalog'),
  ),
);

router.put(
  '/products/:id',
  validateBody(productUpdateSchema),
  asyncHandler(async (req, res) =>
    ok(res, await productService.updateProduct(Number(req.params.id), req.body), 'T-shirt updated'),
  ),
);

router.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const result = await productService.deleteProduct(Number(req.params.id));
    return noContent(
      res,
      result.archived
        ? 'This t-shirt appears in past orders, so it has been deactivated instead of deleted'
        : 'T-shirt removed',
    );
  }),
);

/** Quick stock edit from the product list without resending the whole product. */
router.patch(
  '/variants/:id/stock',
  asyncHandler(async (req, res) => {
    const stock = Number(req.body?.stock);
    if (!Number.isInteger(stock) || stock < 0) throw ApiError.badRequest('Stock must be 0 or more');
    const result = await execute('UPDATE product_variants SET stock = ? WHERE id = ?', [
      stock,
      Number(req.params.id),
    ]);
    if (!result.affectedRows) throw ApiError.notFound('Variant not found');
    return ok(res, { id: Number(req.params.id), stock }, 'Stock updated');
  }),
);

/* -------------------------- design categories -------------------------- */

router.get(
  '/design-categories',
  asyncHandler(async (_req, res) => ok(res, await designService.listDesignCategories(true))),
);

router.post(
  '/design-categories',
  validateBody(designCategorySchema),
  asyncHandler(async (req, res) => {
    const slug = await uniqueSlug('design_categories', req.body.name);
    const id = await insert(
      'INSERT INTO design_categories (name, slug, icon, image_url, sort_order, is_active) VALUES (?,?,?,?,?,?)',
      [
        req.body.name,
        slug,
        req.body.icon || null,
        req.body.imageUrl || null,
        req.body.sortOrder ?? 0,
        req.body.isActive === false ? 0 : 1,
      ],
    );
    return created(
      res,
      await queryOne('SELECT * FROM design_categories WHERE id = ?', [id]),
      'Design category created',
    );
  }),
);

router.put(
  '/design-categories/:id',
  validateBody(designCategorySchema.partial()),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne<{ id: number; name: string }>(
      'SELECT id, name FROM design_categories WHERE id = ?',
      [id],
    );
    if (!existing) throw ApiError.notFound('Design category not found');

    const map: Record<string, unknown> = {
      name: req.body.name,
      icon: req.body.icon === '' ? null : req.body.icon,
      image_url: req.body.imageUrl === '' ? null : req.body.imageUrl,
      sort_order: req.body.sortOrder,
      is_active: req.body.isActive === undefined ? undefined : req.body.isActive ? 1 : 0,
    };
    const entries = Object.entries(map).filter(([, v]) => v !== undefined);
    if (req.body.name && req.body.name !== existing.name) {
      entries.push(['slug', await uniqueSlug('design_categories', req.body.name, id)]);
    }
    if (entries.length) {
      await execute(
        `UPDATE design_categories SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
        [...entries.map(([, v]) => v), id],
      );
    }
    return ok(res, await queryOne('SELECT * FROM design_categories WHERE id = ?', [id]), 'Updated');
  }),
);

router.delete(
  '/design-categories/:id',
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM design_categories WHERE id = ?', [Number(req.params.id)]);
    if (!result.affectedRows) throw ApiError.notFound('Design category not found');
    return noContent(res, 'Design category removed');
  }),
);

/* -------------------------------- designs ------------------------------ */

router.get(
  '/designs',
  validateQuery(designQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await designService.listDesigns(req.query as never, true);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/designs/:id',
  asyncHandler(async (req, res) => ok(res, await designService.getDesign(Number(req.params.id), true))),
);

router.post(
  '/designs',
  validateBody(designSchema),
  asyncHandler(async (req, res) =>
    created(res, await designService.createDesign(req.body), 'Design added to the library'),
  ),
);

/** Bulk add: one row per uploaded file, all sharing a category and tag list. */
router.post(
  '/designs/bulk',
  validateBody(designSchema.array().min(1).max(50)),
  asyncHandler(async (req, res) => {
    const results = [];
    for (const item of req.body) {
      results.push(await designService.createDesign(item));
    }
    return created(res, results, `${results.length} designs added`);
  }),
);

router.put(
  '/designs/:id',
  validateBody(designUpdateSchema),
  asyncHandler(async (req, res) =>
    ok(res, await designService.updateDesign(Number(req.params.id), req.body), 'Design updated'),
  ),
);

router.delete(
  '/designs/:id',
  asyncHandler(async (req, res) => {
    await designService.deleteDesign(Number(req.params.id));
    return noContent(res, 'Design removed');
  }),
);

/* ------------------------------- templates ----------------------------- */

router.get(
  '/templates',
  validateQuery(templateQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await templateService.listTemplates(req.query as never, true);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/templates/:id',
  asyncHandler(async (req, res) => ok(res, await templateService.getTemplate(Number(req.params.id), true))),
);

router.post(
  '/templates',
  validateBody(templateSchema),
  asyncHandler(async (req, res) =>
    created(res, await templateService.createTemplate(req.body), 'Template published'),
  ),
);

router.put(
  '/templates/:id',
  validateBody(templateUpdateSchema),
  asyncHandler(async (req, res) =>
    ok(res, await templateService.updateTemplate(Number(req.params.id), req.body), 'Template updated'),
  ),
);

router.delete(
  '/templates/:id',
  asyncHandler(async (req, res) => {
    await templateService.deleteTemplate(Number(req.params.id));
    return noContent(res, 'Template removed');
  }),
);

export default router;
