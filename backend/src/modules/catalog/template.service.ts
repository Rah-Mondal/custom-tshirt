import { RowDataPacket } from 'mysql2';
import { execute, insert, query, queryOne } from '../../config/db';
import { DesignLayer, PrintArea } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { absoluteUrl, money, parseJson, uniqueSlug } from '../../utils/helpers';
import { buildPaginationMeta } from '../../utils/response';
import { TemplateInput, TemplateQuery } from './catalog.schema';
import { DEFAULT_PRINT_AREA } from './product.service';

interface TemplateRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  product_id: number;
  color_id: number | null;
  design_data: unknown;
  preview_front: string | null;
  preview_back: string | null;
  extra_price: number;
  tags: string | null;
  is_featured: number;
  is_active: number;
  sort_order: number;
  created_at: Date;
  // joined
  product_name: string;
  product_slug: string;
  base_price: number;
  sale_price: number | null;
  is_customizable: number;
  print_area_front: unknown;
  print_area_back: unknown;
  color_name: string | null;
  color_hex: string | null;
  front_image: string | null;
  back_image: string | null;
}

export interface TemplateDto {
  id: number;
  name: string;
  slug: string;
  productId: number;
  productName: string;
  productSlug: string;
  colorId: number | null;
  colorName: string | null;
  colorHex: string | null;
  mockupFront: string | null;
  mockupBack: string | null;
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
  layers: DesignLayer[];
  previewFront: string | null;
  previewBack: string | null;
  basePrice: number;
  extraPrice: number;
  /** Product price + the template's artwork surcharge. */
  price: number;
  compareAtPrice: number | null;
  tags: string[];
  isCustomizable: boolean;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
}

/** Layer `src` values are stored relative; clients need absolute URLs. */
export function absolutiseLayers(layers: DesignLayer[]): DesignLayer[] {
  return layers.map((layer) => (layer.src ? { ...layer, src: absoluteUrl(layer.src) ?? layer.src } : layer));
}

function mapTemplate(row: TemplateRow): TemplateDto {
  const base = Number(row.base_price);
  const sale = row.sale_price != null ? Number(row.sale_price) : null;
  const onSale = sale != null && sale > 0 && sale < base;
  const productPrice = onSale ? sale! : base;
  const extra = Number(row.extra_price);
  const data = parseJson<{ layers: DesignLayer[] }>(row.design_data, { layers: [] });

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    productId: row.product_id,
    productName: row.product_name,
    productSlug: row.product_slug,
    colorId: row.color_id,
    colorName: row.color_name,
    colorHex: row.color_hex,
    mockupFront: absoluteUrl(row.front_image),
    mockupBack: absoluteUrl(row.back_image),
    printAreaFront: parseJson<PrintArea>(row.print_area_front, DEFAULT_PRINT_AREA),
    printAreaBack: parseJson<PrintArea>(row.print_area_back, DEFAULT_PRINT_AREA),
    layers: absolutiseLayers(data.layers ?? []),
    previewFront: absoluteUrl(row.preview_front),
    previewBack: absoluteUrl(row.preview_back),
    basePrice: money(productPrice),
    extraPrice: money(extra),
    price: money(productPrice + extra),
    compareAtPrice: onSale ? money(base + extra) : null,
    tags: row.tags
      ? row.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [],
    isCustomizable: Boolean(row.is_customizable),
    isFeatured: Boolean(row.is_featured),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

const SELECT_SQL = `
  SELECT t.*, p.name AS product_name, p.slug AS product_slug, p.base_price, p.sale_price,
         p.is_customizable, p.print_area_front, p.print_area_back,
         pc.color_name, pc.color_hex, pc.front_image, pc.back_image
  FROM templates t
  JOIN products p ON p.id = t.product_id
  LEFT JOIN product_colors pc ON pc.id = t.color_id
`;

const SORT_SQL: Record<TemplateQuery['sort'], string> = {
  curated: 't.is_featured DESC, t.sort_order ASC, t.id DESC',
  newest: 't.created_at DESC, t.id DESC',
  price_asc: '(COALESCE(NULLIF(p.sale_price,0), p.base_price) + t.extra_price) ASC',
  price_desc: '(COALESCE(NULLIF(p.sale_price,0), p.base_price) + t.extra_price) DESC',
};

export async function listTemplates(params: TemplateQuery, forAdmin = false) {
  const where: string[] = [];
  const values: unknown[] = [];

  if (forAdmin) {
    if (params.status === 'active') where.push('t.is_active = 1');
    else if (params.status === 'inactive') where.push('t.is_active = 0');
  } else {
    where.push('t.is_active = 1 AND p.is_active = 1');
  }
  if (params.search) {
    const like = `%${params.search}%`;
    where.push('(t.name LIKE ? OR t.tags LIKE ? OR p.name LIKE ?)');
    values.push(like, like, like);
  }
  if (params.productId) {
    where.push('t.product_id = ?');
    values.push(params.productId);
  }
  if (params.featured) {
    where.push('t.is_featured = ?');
    values.push(params.featured === 'true' ? 1 : 0);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ total }] = await query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM templates t JOIN products p ON p.id = t.product_id ${whereSql}`,
    values,
  );

  const rows = await query<TemplateRow>(
    `${SELECT_SQL} ${whereSql} ORDER BY ${SORT_SQL[params.sort]} LIMIT ? OFFSET ?`,
    [...values, params.limit, (params.page - 1) * params.limit],
  );

  return {
    items: rows.map(mapTemplate),
    meta: buildPaginationMeta(params.page, params.limit, Number(total)),
  };
}

export async function getTemplate(idOrSlug: string | number, forAdmin = false): Promise<TemplateDto> {
  const isNumeric = /^\d+$/.test(String(idOrSlug));
  const row = await queryOne<TemplateRow>(
    `${SELECT_SQL} WHERE ${isNumeric ? 't.id = ?' : 't.slug = ?'} ${
      forAdmin ? '' : 'AND t.is_active = 1 AND p.is_active = 1'
    } LIMIT 1`,
    [isNumeric ? Number(idOrSlug) : idOrSlug],
  );
  if (!row) throw ApiError.notFound('This design is no longer available');
  return mapTemplate(row);
}

export async function createTemplate(input: TemplateInput): Promise<TemplateDto> {
  const slug = await uniqueSlug('templates', input.name);
  const id = await insert(
    `INSERT INTO templates (name, slug, product_id, color_id, design_data, preview_front, preview_back,
                            extra_price, tags, is_featured, is_active, sort_order)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      input.name,
      slug,
      input.productId,
      input.colorId ?? null,
      JSON.stringify(input.designData),
      input.previewFront || null,
      input.previewBack || null,
      input.extraPrice ?? 0,
      input.tags || null,
      input.isFeatured ? 1 : 0,
      input.isActive === false ? 0 : 1,
      input.sortOrder ?? 0,
    ],
  );
  return getTemplate(id, true);
}

export async function updateTemplate(id: number, input: Partial<TemplateInput>): Promise<TemplateDto> {
  const existing = await queryOne<{ id: number; name: string }>(
    'SELECT id, name FROM templates WHERE id = ?',
    [id],
  );
  if (!existing) throw ApiError.notFound('Template not found');

  const map: Record<string, unknown> = {
    name: input.name,
    product_id: input.productId,
    color_id: input.colorId === undefined ? undefined : input.colorId,
    design_data: input.designData ? JSON.stringify(input.designData) : undefined,
    preview_front: input.previewFront === '' ? null : input.previewFront,
    preview_back: input.previewBack === '' ? null : input.previewBack,
    extra_price: input.extraPrice,
    tags: input.tags === '' ? null : input.tags,
    is_featured: input.isFeatured === undefined ? undefined : input.isFeatured ? 1 : 0,
    is_active: input.isActive === undefined ? undefined : input.isActive ? 1 : 0,
    sort_order: input.sortOrder,
  };
  const entries = Object.entries(map).filter(([, v]) => v !== undefined);
  if (input.name && input.name !== existing.name) {
    entries.push(['slug', await uniqueSlug('templates', input.name, id)]);
  }
  if (entries.length) {
    await execute(
      `UPDATE templates SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
      [...entries.map(([, v]) => v), id],
    );
  }
  return getTemplate(id, true);
}

export async function deleteTemplate(id: number): Promise<void> {
  const result = await execute('DELETE FROM templates WHERE id = ?', [id]);
  if (!result.affectedRows) throw ApiError.notFound('Template not found');
}
