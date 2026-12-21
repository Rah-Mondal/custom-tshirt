import { RowDataPacket } from 'mysql2';
import { PoolConnection, execute, insert, query, queryOne, transaction } from '../../config/db';
import { PrintArea, ProductRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { absoluteUrl, money, parseJson, uniqueSlug } from '../../utils/helpers';
import { buildPaginationMeta } from '../../utils/response';
import { ProductInput, ProductQuery } from './catalog.schema';

/** Fallback print window (percent of the mockup) when a product has none set. */
export const DEFAULT_PRINT_AREA: PrintArea = { x: 30, y: 22, width: 40, height: 48 };

interface ColorRow extends RowDataPacket {
  id: number;
  product_id: number;
  color_name: string;
  color_hex: string;
  front_image: string | null;
  back_image: string | null;
  sort_order: number;
  is_active: number;
}

interface VariantRow extends RowDataPacket {
  id: number;
  product_id: number;
  color_id: number | null;
  size: string;
  sku: string | null;
  additional_price: number;
  stock: number;
  is_active: number;
}

interface ImageRow extends RowDataPacket {
  id: number;
  product_id: number;
  color_id: number | null;
  image_url: string;
  alt_text: string | null;
  is_primary: number;
  sort_order: number;
}

export interface ProductDto {
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  description: string | null;
  categoryId: number | null;
  categoryName: string | null;
  basePrice: number;
  salePrice: number | null;
  /** What the shopper pays before customisation extras. */
  effectivePrice: number;
  discountPercent: number;
  gender: string;
  fabric: string | null;
  fit: string | null;
  sleeve: string | null;
  neck: string | null;
  gsm: number | null;
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
  isCustomizable: boolean;
  isActive: boolean;
  isFeatured: boolean;
  rating: number;
  reviewCount: number;
  soldCount: number;
  totalStock: number;
  primaryImage: string | null;
  colors: Array<{
    id: number;
    colorName: string;
    colorHex: string;
    frontImage: string | null;
    backImage: string | null;
    isActive: boolean;
    sortOrder: number;
  }>;
  variants: Array<{
    id: number;
    colorId: number | null;
    size: string;
    sku: string | null;
    additionalPrice: number;
    stock: number;
    isActive: boolean;
  }>;
  images: Array<{
    id: number;
    colorId: number | null;
    imageUrl: string;
    altText: string | null;
    isPrimary: boolean;
  }>;
  sizes: string[];
  createdAt: Date;
}

export function effectivePrice(row: Pick<ProductRow, 'base_price' | 'sale_price'>): number {
  const sale = row.sale_price != null ? Number(row.sale_price) : null;
  const base = Number(row.base_price);
  return sale != null && sale > 0 && sale < base ? money(sale) : money(base);
}

function discountPercent(row: Pick<ProductRow, 'base_price' | 'sale_price'>): number {
  const base = Number(row.base_price);
  const price = effectivePrice(row);
  if (!base || price >= base) return 0;
  return Math.round(((base - price) / base) * 100);
}

function mapProduct(
  row: ProductRow & { category_name?: string | null; total_stock?: number },
  colors: ColorRow[] = [],
  variants: VariantRow[] = [],
  images: ImageRow[] = [],
): ProductDto {
  const primary =
    images.find((img) => img.is_primary)?.image_url ?? images[0]?.image_url ?? colors[0]?.front_image ?? null;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    description: row.description,
    categoryId: row.category_id,
    categoryName: row.category_name ?? null,
    basePrice: money(Number(row.base_price)),
    salePrice: row.sale_price != null ? money(Number(row.sale_price)) : null,
    effectivePrice: effectivePrice(row),
    discountPercent: discountPercent(row),
    gender: row.gender,
    fabric: row.fabric,
    fit: row.fit,
    sleeve: row.sleeve,
    neck: row.neck,
    gsm: row.gsm,
    printAreaFront: parseJson<PrintArea>(row.print_area_front, DEFAULT_PRINT_AREA),
    printAreaBack: parseJson<PrintArea>(row.print_area_back, DEFAULT_PRINT_AREA),
    isCustomizable: Boolean(row.is_customizable),
    isActive: Boolean(row.is_active),
    isFeatured: Boolean(row.is_featured),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    soldCount: Number(row.sold_count),
    totalStock:
      row.total_stock !== undefined
        ? Number(row.total_stock)
        : variants.reduce((sum, v) => sum + Number(v.stock), 0),
    primaryImage: absoluteUrl(primary),
    colors: colors.map((c) => ({
      id: c.id,
      colorName: c.color_name,
      colorHex: c.color_hex,
      frontImage: absoluteUrl(c.front_image),
      backImage: absoluteUrl(c.back_image),
      isActive: Boolean(c.is_active),
      sortOrder: c.sort_order,
    })),
    variants: variants.map((v) => ({
      id: v.id,
      colorId: v.color_id,
      size: v.size,
      sku: v.sku,
      additionalPrice: money(Number(v.additional_price)),
      stock: Number(v.stock),
      isActive: Boolean(v.is_active),
    })),
    images: images.map((i) => ({
      id: i.id,
      colorId: i.color_id,
      imageUrl: absoluteUrl(i.image_url)!,
      altText: i.alt_text,
      isPrimary: Boolean(i.is_primary),
    })),
    sizes: [...new Set(variants.filter((v) => v.is_active).map((v) => v.size))],
    createdAt: row.created_at,
  };
}

const SORT_SQL: Record<ProductQuery['sort'], string> = {
  newest: 'p.created_at DESC, p.id DESC',
  oldest: 'p.created_at ASC',
  price_asc: 'COALESCE(NULLIF(p.sale_price,0), p.base_price) ASC',
  price_desc: 'COALESCE(NULLIF(p.sale_price,0), p.base_price) DESC',
  popular: 'p.sold_count DESC, p.created_at DESC',
  rating: 'p.rating DESC, p.review_count DESC',
  name: 'p.name ASC',
};

export async function listProducts(params: ProductQuery, forAdmin = false) {
  const where: string[] = [];
  const values: unknown[] = [];

  if (forAdmin) {
    if (params.status === 'active') where.push('p.is_active = 1');
    else if (params.status === 'inactive') where.push('p.is_active = 0');
  } else {
    where.push('p.is_active = 1');
  }

  if (params.search) {
    where.push('(p.name LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)');
    const like = `%${params.search}%`;
    values.push(like, like, like);
  }
  if (params.category) {
    where.push('(c.slug = ? OR p.category_id = ?)');
    values.push(params.category, Number(params.category) || 0);
  }
  if (params.gender) {
    where.push('p.gender = ?');
    values.push(params.gender);
  }
  if (params.minPrice !== undefined) {
    where.push('COALESCE(NULLIF(p.sale_price,0), p.base_price) >= ?');
    values.push(params.minPrice);
  }
  if (params.maxPrice !== undefined) {
    where.push('COALESCE(NULLIF(p.sale_price,0), p.base_price) <= ?');
    values.push(params.maxPrice);
  }
  if (params.customizable) {
    where.push('p.is_customizable = ?');
    values.push(params.customizable === 'true' ? 1 : 0);
  }
  if (params.featured) {
    where.push('p.is_featured = ?');
    values.push(params.featured === 'true' ? 1 : 0);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ total }] = await query<{ total: number }>(
    `SELECT COUNT(DISTINCT p.id) AS total
     FROM products p LEFT JOIN categories c ON c.id = p.category_id ${whereSql}`,
    values,
  );

  const rows = await query<ProductRow & { category_name: string | null; total_stock: number }>(
    `SELECT p.*, c.name AS category_name,
            COALESCE((SELECT SUM(v.stock) FROM product_variants v WHERE v.product_id = p.id), 0) AS total_stock
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     ${whereSql}
     ORDER BY ${SORT_SQL[params.sort]}
     LIMIT ? OFFSET ?`,
    [...values, params.limit, (params.page - 1) * params.limit],
  );

  if (!rows.length) {
    return { items: [] as ProductDto[], meta: buildPaginationMeta(params.page, params.limit, Number(total)) };
  }

  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const [colors, variants, images] = await Promise.all([
    query<ColorRow>(
      `SELECT * FROM product_colors WHERE product_id IN (${placeholders}) ORDER BY sort_order, id`,
      ids,
    ),
    query<VariantRow>(
      `SELECT * FROM product_variants WHERE product_id IN (${placeholders})
       ORDER BY FIELD(size,'XS','S','M','L','XL','XXL','3XL'), id`,
      ids,
    ),
    query<ImageRow>(
      `SELECT * FROM product_images WHERE product_id IN (${placeholders})
       ORDER BY is_primary DESC, sort_order, id`,
      ids,
    ),
  ]);

  const items = rows.map((row) =>
    mapProduct(
      row,
      colors.filter((c) => c.product_id === row.id),
      variants.filter((v) => v.product_id === row.id),
      images.filter((i) => i.product_id === row.id),
    ),
  );

  return { items, meta: buildPaginationMeta(params.page, params.limit, Number(total)) };
}

export async function getProduct(idOrSlug: string | number, forAdmin = false): Promise<ProductDto> {
  const isNumeric = /^\d+$/.test(String(idOrSlug));
  const row = await queryOne<ProductRow & { category_name: string | null }>(
    `SELECT p.*, c.name AS category_name
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE ${isNumeric ? 'p.id = ?' : 'p.slug = ?'} ${forAdmin ? '' : 'AND p.is_active = 1'}
     LIMIT 1`,
    [isNumeric ? Number(idOrSlug) : idOrSlug],
  );
  if (!row) throw ApiError.notFound('This t-shirt is no longer available');

  const [colors, variants, images] = await Promise.all([
    query<ColorRow>('SELECT * FROM product_colors WHERE product_id = ? ORDER BY sort_order, id', [row.id]),
    query<VariantRow>(
      `SELECT * FROM product_variants WHERE product_id = ?
       ORDER BY FIELD(size,'XS','S','M','L','XL','XXL','3XL'), id`,
      [row.id],
    ),
    query<ImageRow>(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order, id',
      [row.id],
    ),
  ]);

  return mapProduct(row, colors, variants, images);
}

async function syncColors(conn: PoolConnection, productId: number, colors: ProductInput['colors']) {
  if (!colors) return;
  const keepIds: number[] = [];

  for (const [index, color] of colors.entries()) {
    if (color.id) {
      await execute(
        `UPDATE product_colors SET color_name=?, color_hex=?, front_image=?, back_image=?, sort_order=?, is_active=?
         WHERE id = ? AND product_id = ?`,
        [
          color.colorName,
          color.colorHex,
          color.frontImage || null,
          color.backImage || null,
          color.sortOrder ?? index,
          color.isActive ? 1 : 0,
          color.id,
          productId,
        ],
        conn,
      );
      keepIds.push(color.id);
    } else {
      keepIds.push(
        await insert(
          `INSERT INTO product_colors (product_id, color_name, color_hex, front_image, back_image, sort_order, is_active)
           VALUES (?,?,?,?,?,?,?)`,
          [
            productId,
            color.colorName,
            color.colorHex,
            color.frontImage || null,
            color.backImage || null,
            color.sortOrder ?? index,
            color.isActive ? 1 : 0,
          ],
          conn,
        ),
      );
    }
  }

  const placeholders = keepIds.length ? keepIds.map(() => '?').join(',') : null;
  await execute(
    `DELETE FROM product_colors WHERE product_id = ?${placeholders ? ` AND id NOT IN (${placeholders})` : ''}`,
    placeholders ? [productId, ...keepIds] : [productId],
    conn,
  );
}

async function syncVariants(
  conn: PoolConnection,
  productId: number,
  variants: ProductInput['variants'],
) {
  if (!variants) return;
  const colorRows = await query<ColorRow>('SELECT * FROM product_colors WHERE product_id = ?', [productId], conn);
  const colorByName = new Map(colorRows.map((c) => [c.color_name.toLowerCase(), c.id]));

  const keepIds: number[] = [];
  for (const variant of variants) {
    const colorId = variant.colorName ? colorByName.get(variant.colorName.toLowerCase()) ?? null : null;
    if (variant.id) {
      await execute(
        `UPDATE product_variants SET color_id=?, size=?, sku=?, additional_price=?, stock=?, is_active=?
         WHERE id = ? AND product_id = ?`,
        [
          colorId,
          variant.size,
          variant.sku || null,
          variant.additionalPrice ?? 0,
          variant.stock ?? 0,
          variant.isActive ? 1 : 0,
          variant.id,
          productId,
        ],
        conn,
      );
      keepIds.push(variant.id);
    } else {
      keepIds.push(
        await insert(
          `INSERT INTO product_variants (product_id, color_id, size, sku, additional_price, stock, is_active)
           VALUES (?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE stock = VALUES(stock), additional_price = VALUES(additional_price),
                                   is_active = VALUES(is_active), id = LAST_INSERT_ID(id)`,
          [
            productId,
            colorId,
            variant.size,
            variant.sku || null,
            variant.additionalPrice ?? 0,
            variant.stock ?? 0,
            variant.isActive ? 1 : 0,
          ],
          conn,
        ),
      );
    }
  }

  const placeholders = keepIds.length ? keepIds.map(() => '?').join(',') : null;
  await execute(
    `DELETE FROM product_variants WHERE product_id = ?${placeholders ? ` AND id NOT IN (${placeholders})` : ''}`,
    placeholders ? [productId, ...keepIds] : [productId],
    conn,
  );
}

async function syncImages(conn: PoolConnection, productId: number, images: ProductInput['images']) {
  if (!images) return;
  const colorRows = await query<ColorRow>('SELECT * FROM product_colors WHERE product_id = ?', [productId], conn);
  const colorByName = new Map(colorRows.map((c) => [c.color_name.toLowerCase(), c.id]));

  await execute('DELETE FROM product_images WHERE product_id = ?', [productId], conn);
  for (const [index, image] of images.entries()) {
    await execute(
      `INSERT INTO product_images (product_id, color_id, image_url, alt_text, is_primary, sort_order)
       VALUES (?,?,?,?,?,?)`,
      [
        productId,
        image.colorName ? colorByName.get(image.colorName.toLowerCase()) ?? null : null,
        image.imageUrl,
        image.altText || null,
        image.isPrimary ? 1 : 0,
        image.sortOrder ?? index,
      ],
      conn,
    );
  }
}

function productColumns(input: Partial<ProductInput>): Array<[string, unknown]> {
  const map: Record<string, unknown> = {
    name: input.name,
    sku: input.sku === '' ? null : input.sku,
    description: input.description === '' ? null : input.description,
    category_id: input.categoryId ?? undefined,
    base_price: input.basePrice,
    sale_price: input.salePrice === undefined ? undefined : input.salePrice,
    gender: input.gender,
    fabric: input.fabric === '' ? null : input.fabric,
    fit: input.fit === '' ? null : input.fit,
    sleeve: input.sleeve === '' ? null : input.sleeve,
    neck: input.neck === '' ? null : input.neck,
    gsm: input.gsm === undefined ? undefined : input.gsm,
    print_area_front: input.printAreaFront ? JSON.stringify(input.printAreaFront) : undefined,
    print_area_back: input.printAreaBack ? JSON.stringify(input.printAreaBack) : undefined,
    is_customizable: input.isCustomizable === undefined ? undefined : input.isCustomizable ? 1 : 0,
    is_active: input.isActive === undefined ? undefined : input.isActive ? 1 : 0,
    is_featured: input.isFeatured === undefined ? undefined : input.isFeatured ? 1 : 0,
    meta_title: input.metaTitle === '' ? null : input.metaTitle,
    meta_description: input.metaDescription === '' ? null : input.metaDescription,
  };
  return Object.entries(map).filter(([, value]) => value !== undefined);
}

export async function createProduct(input: ProductInput): Promise<ProductDto> {
  const slug = await uniqueSlug('products', input.name);
  const id = await transaction(async (conn) => {
    const entries = productColumns(input);
    entries.push(['slug', slug]);
    const newId = await insert(
      `INSERT INTO products (${entries.map(([k]) => `\`${k}\``).join(',')})
       VALUES (${entries.map(() => '?').join(',')})`,
      entries.map(([, v]) => v),
      conn,
    );
    await syncColors(conn, newId, input.colors);
    await syncVariants(conn, newId, input.variants);
    await syncImages(conn, newId, input.images);
    return newId;
  });
  return getProduct(id, true);
}

export async function updateProduct(id: number, input: Partial<ProductInput>): Promise<ProductDto> {
  const existing = await queryOne<ProductRow>('SELECT * FROM products WHERE id = ?', [id]);
  if (!existing) throw ApiError.notFound('Product not found');

  await transaction(async (conn) => {
    const entries = productColumns(input);
    if (input.name && input.name !== existing.name) {
      entries.push(['slug', await uniqueSlug('products', input.name, id)]);
    }
    if (entries.length) {
      await execute(
        `UPDATE products SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
        [...entries.map(([, v]) => v), id],
        conn,
      );
    }
    await syncColors(conn, id, input.colors);
    await syncVariants(conn, id, input.variants);
    await syncImages(conn, id, input.images);
  });

  return getProduct(id, true);
}

export async function deleteProduct(id: number): Promise<{ archived: boolean }> {
  const used = await queryOne<{ count: number }>(
    'SELECT COUNT(*) AS count FROM order_items WHERE product_id = ?',
    [id],
  );
  if (used && Number(used.count) > 0) {
    // Orders reference this product — archive instead of destroying history.
    await execute('UPDATE products SET is_active = 0 WHERE id = ?', [id]);
    return { archived: true };
  }
  const result = await execute('DELETE FROM products WHERE id = ?', [id]);
  if (!result.affectedRows) throw ApiError.notFound('Product not found');
  return { archived: false };
}
