import { Router } from 'express';
import { query } from '../../config/db';
import { validateQuery } from '../../middleware/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { absoluteUrl } from '../../utils/helpers';
import { ok, paginated } from '../../utils/response';
import { designQuerySchema, productQuerySchema, templateQuerySchema } from './catalog.schema';
import * as designService from './design.service';
import * as productService from './product.service';
import * as templateService from './template.service';

const router = Router();

/* ------------------------------ categories ----------------------------- */

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const rows = await query<{
      id: number;
      name: string;
      slug: string;
      description: string | null;
      image_url: string | null;
      sort_order: number;
      product_count: number;
    }>(
      `SELECT c.id, c.name, c.slug, c.description, c.image_url, c.sort_order,
              (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) AS product_count
       FROM categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.name`,
    );
    return ok(
      res,
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        imageUrl: absoluteUrl(row.image_url),
        sortOrder: row.sort_order,
        productCount: Number(row.product_count),
      })),
    );
  }),
);

/* ------------------------------- products ------------------------------ */

router.get(
  '/products',
  validateQuery(productQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await productService.listProducts(req.query as never);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/products/:idOrSlug',
  asyncHandler(async (req, res) => {
    return ok(res, await productService.getProduct(req.params.idOrSlug));
  }),
);

/** Ready-made looks built on the same blank — shown as "More in this tee". */
router.get(
  '/products/:id/templates',
  asyncHandler(async (req, res) => {
    const { items } = await templateService.listTemplates({
      page: 1,
      limit: 12,
      productId: Number(req.params.id),
      sort: 'curated',
    } as never);
    return ok(res, items);
  }),
);

/* -------------------------------- designs ------------------------------ */

router.get(
  '/designs/categories',
  asyncHandler(async (_req, res) => ok(res, await designService.listDesignCategories())),
);

/** The customiser's design search. */
router.get(
  '/designs',
  validateQuery(designQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await designService.listDesigns(req.query as never);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/designs/:id',
  asyncHandler(async (req, res) => ok(res, await designService.getDesign(Number(req.params.id)))),
);

/* ------------------------------- templates ----------------------------- */

router.get(
  '/templates',
  validateQuery(templateQuerySchema),
  asyncHandler(async (req, res) => {
    const { items, meta } = await templateService.listTemplates(req.query as never);
    return paginated(res, items, meta);
  }),
);

router.get(
  '/templates/:idOrSlug',
  asyncHandler(async (req, res) => ok(res, await templateService.getTemplate(req.params.idOrSlug))),
);

/* -------------------------------- settings ----------------------------- */

/** Public store configuration the storefront needs on first paint. */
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

/** Global search across t-shirts, ready-made looks and the design library. */
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const term = String(req.query.q || '').trim();
    if (term.length < 2) return ok(res, { products: [], templates: [], designs: [] });

    const [products, templates, designs] = await Promise.all([
      productService.listProducts({ page: 1, limit: 6, search: term, sort: 'popular' } as never),
      templateService.listTemplates({ page: 1, limit: 6, search: term, sort: 'curated' } as never),
      designService.listDesigns({ page: 1, limit: 12, search: term, sort: 'popular' } as never),
    ]);

    return ok(res, {
      products: products.items,
      templates: templates.items,
      designs: designs.items,
    });
  }),
);

export default router;
