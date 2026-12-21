import { execute, insert, query, queryOne } from '../../config/db';
import { DesignRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { absoluteUrl, money, uniqueSlug } from '../../utils/helpers';
import { buildPaginationMeta } from '../../utils/response';
import { DesignInput, DesignQuery } from './catalog.schema';

export interface DesignDto {
  id: number;
  name: string;
  slug: string;
  categoryId: number | null;
  categoryName: string | null;
  imageUrl: string;
  thumbnailUrl: string | null;
  tags: string[];
  price: number;
  isPremium: boolean;
  isActive: boolean;
  usageCount: number;
  source: 'library' | 'user_upload';
  createdAt: Date;
}

export function mapDesign(row: DesignRow & { category_name?: string | null }): DesignDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    categoryId: row.category_id,
    categoryName: row.category_name ?? null,
    imageUrl: absoluteUrl(row.image_url)!,
    thumbnailUrl: absoluteUrl(row.thumbnail_url),
    tags: row.tags
      ? row.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [],
    price: money(Number(row.price)),
    isPremium: Boolean(row.is_premium),
    isActive: Boolean(row.is_active),
    usageCount: Number(row.usage_count),
    source: row.source,
    createdAt: row.created_at,
  };
}

const SORT_SQL: Record<DesignQuery['sort'], string> = {
  newest: 'd.created_at DESC, d.id DESC',
  popular: 'd.usage_count DESC, d.created_at DESC',
  name: 'd.name ASC',
};

/**
 * Powers the "search for a design" box in the customiser.
 * Matches the name, the comma separated tag list and the category name, so
 * typing "sky" also surfaces designs tagged `cloud,blue,weather`.
 */
export async function listDesigns(params: DesignQuery, forAdmin = false) {
  const where: string[] = [];
  const values: unknown[] = [];

  if (forAdmin) {
    if (params.status === 'active') where.push('d.is_active = 1');
    else if (params.status === 'inactive') where.push('d.is_active = 0');
    if (params.source && params.source !== 'all') {
      where.push('d.source = ?');
      values.push(params.source);
    }
  } else {
    // Shoppers only ever see the curated library, never other people's uploads.
    where.push('d.is_active = 1');
    where.push("d.source = 'library'");
  }

  if (params.search) {
    const like = `%${params.search}%`;
    where.push('(d.name LIKE ? OR d.tags LIKE ? OR dc.name LIKE ?)');
    values.push(like, like, like);
  }
  if (params.category) {
    where.push('(dc.slug = ? OR d.category_id = ?)');
    values.push(params.category, Number(params.category) || 0);
  }
  if (params.premium) {
    where.push('d.is_premium = ?');
    values.push(params.premium === 'true' ? 1 : 0);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ total }] = await query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM designs d
     LEFT JOIN design_categories dc ON dc.id = d.category_id ${whereSql}`,
    values,
  );

  const rows = await query<DesignRow & { category_name: string | null }>(
    `SELECT d.*, dc.name AS category_name FROM designs d
     LEFT JOIN design_categories dc ON dc.id = d.category_id
     ${whereSql}
     ORDER BY ${SORT_SQL[params.sort]}
     LIMIT ? OFFSET ?`,
    [...values, params.limit, (params.page - 1) * params.limit],
  );

  return {
    items: rows.map(mapDesign),
    meta: buildPaginationMeta(params.page, params.limit, Number(total)),
  };
}

export async function getDesign(id: number, forAdmin = false): Promise<DesignDto> {
  const row = await queryOne<DesignRow & { category_name: string | null }>(
    `SELECT d.*, dc.name AS category_name FROM designs d
     LEFT JOIN design_categories dc ON dc.id = d.category_id
     WHERE d.id = ? ${forAdmin ? '' : 'AND d.is_active = 1'} LIMIT 1`,
    [id],
  );
  if (!row) throw ApiError.notFound('Design not found');
  return mapDesign(row);
}

export async function createDesign(
  input: DesignInput,
  options: { source?: 'library' | 'user_upload'; uploadedBy?: number } = {},
): Promise<DesignDto> {
  const slug = await uniqueSlug('designs', input.name);
  const id = await insert(
    `INSERT INTO designs (name, slug, category_id, image_url, thumbnail_url, tags, price, is_premium, is_active, source, uploaded_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [
      input.name,
      slug,
      input.categoryId ?? null,
      input.imageUrl,
      input.thumbnailUrl || null,
      input.tags || null,
      input.price ?? 0,
      input.isPremium ? 1 : 0,
      input.isActive === false ? 0 : 1,
      options.source ?? 'library',
      options.uploadedBy ?? null,
    ],
  );
  return getDesign(id, true);
}

export async function updateDesign(id: number, input: Partial<DesignInput>): Promise<DesignDto> {
  const existing = await queryOne<DesignRow>('SELECT * FROM designs WHERE id = ?', [id]);
  if (!existing) throw ApiError.notFound('Design not found');

  const map: Record<string, unknown> = {
    name: input.name,
    category_id: input.categoryId === undefined ? undefined : input.categoryId,
    image_url: input.imageUrl,
    thumbnail_url: input.thumbnailUrl === '' ? null : input.thumbnailUrl,
    tags: input.tags === '' ? null : input.tags,
    price: input.price,
    is_premium: input.isPremium === undefined ? undefined : input.isPremium ? 1 : 0,
    is_active: input.isActive === undefined ? undefined : input.isActive ? 1 : 0,
  };
  const entries = Object.entries(map).filter(([, v]) => v !== undefined);
  if (input.name && input.name !== existing.name) {
    entries.push(['slug', await uniqueSlug('designs', input.name, id)]);
  }
  if (entries.length) {
    await execute(
      `UPDATE designs SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
      [...entries.map(([, v]) => v), id],
    );
  }
  return getDesign(id, true);
}

export async function deleteDesign(id: number): Promise<void> {
  const result = await execute('DELETE FROM designs WHERE id = ?', [id]);
  if (!result.affectedRows) throw ApiError.notFound('Design not found');
}

/** Bumps `usage_count` so the "Popular" tab in the customiser stays meaningful. */
export async function recordDesignUsage(designIds: number[]): Promise<void> {
  const unique = [...new Set(designIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (!unique.length) return;
  await execute(
    `UPDATE designs SET usage_count = usage_count + 1 WHERE id IN (${unique.map(() => '?').join(',')})`,
    unique,
  );
}

export interface DesignCategoryDto {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  designCount: number;
}

export async function listDesignCategories(forAdmin = false): Promise<DesignCategoryDto[]> {
  const rows = await query<{
    id: number;
    name: string;
    slug: string;
    icon: string | null;
    image_url: string | null;
    sort_order: number;
    is_active: number;
    design_count: number;
  }>(
    `SELECT dc.*,
            (SELECT COUNT(*) FROM designs d
              WHERE d.category_id = dc.id AND d.is_active = 1 AND d.source = 'library') AS design_count
     FROM design_categories dc
     ${forAdmin ? '' : 'WHERE dc.is_active = 1'}
     ORDER BY dc.sort_order, dc.name`,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    icon: row.icon,
    imageUrl: absoluteUrl(row.image_url),
    sortOrder: row.sort_order,
    isActive: Boolean(row.is_active),
    designCount: Number(row.design_count),
  }));
}
