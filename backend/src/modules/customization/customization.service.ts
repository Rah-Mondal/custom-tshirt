import crypto from 'crypto';
import { RowDataPacket } from 'mysql2';
import { Queryable, execute, insert, query, queryOne } from '../../config/db';
import { env } from '../../config/env';
import { saveDataUrl } from '../../middleware/upload';
import { DesignLayer, PrintArea } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { absoluteUrl, money, parseJson, relativeUrl } from '../../utils/helpers';
import { designDataSchema } from '../catalog/catalog.schema';
import { recordDesignUsage } from '../catalog/design.service';
import { DEFAULT_PRINT_AREA } from '../catalog/product.service';

export interface CustomizationRow extends RowDataPacket {
  id: number;
  uuid: string;
  user_id: number | null;
  product_id: number;
  color_id: number | null;
  template_id: number | null;
  name: string | null;
  design_data: unknown;
  preview_front: string | null;
  preview_back: string | null;
  extra_price: number;
  created_at: Date;
}

export interface CustomizationDto {
  id: number;
  uuid: string;
  productId: number;
  colorId: number | null;
  templateId: number | null;
  name: string | null;
  layers: DesignLayer[];
  previewFront: string | null;
  previewBack: string | null;
  extraPrice: number;
  createdAt: Date;
}

export interface SaveCustomizationInput {
  productId: number;
  colorId?: number | null;
  templateId?: number | null;
  name?: string;
  designData: { layers: DesignLayer[] };
  previewFront?: string | null;
  previewBack?: string | null;
}

export function mapCustomization(row: CustomizationRow): CustomizationDto {
  const data = parseJson<{ layers: DesignLayer[] }>(row.design_data, { layers: [] });
  return {
    id: row.id,
    uuid: row.uuid,
    productId: row.product_id,
    colorId: row.color_id,
    templateId: row.template_id,
    name: row.name,
    layers: (data.layers ?? []).map((layer) =>
      layer.src ? { ...layer, src: absoluteUrl(layer.src) ?? layer.src } : layer,
    ),
    previewFront: absoluteUrl(row.preview_front),
    previewBack: absoluteUrl(row.preview_back),
    extraPrice: money(Number(row.extra_price)),
    createdAt: row.created_at,
  };
}

/**
 * Premium artwork carries a surcharge. The price is always recomputed on the
 * server from the design ids in the canvas — never trusted from the client.
 */
export async function priceLayers(layers: DesignLayer[]): Promise<number> {
  const designIds = [
    ...new Set(
      layers
        .filter((layer) => layer.type === 'image' && layer.designId)
        .map((layer) => Number(layer.designId)),
    ),
  ];
  let extra = layers.length > 0 ? env.pricing.customizationFee : 0;

  if (designIds.length) {
    const rows = await query<{ id: number; price: number }>(
      `SELECT id, price FROM designs WHERE id IN (${designIds.map(() => '?').join(',')}) AND is_active = 1`,
      designIds,
    );
    extra += rows.reduce((sum, row) => sum + Number(row.price), 0);
  }
  return money(extra);
}

/** Strips our own origin from layer sources so stored paths stay portable. */
function normaliseLayers(layers: DesignLayer[]): DesignLayer[] {
  return layers.map((layer) => {
    if (layer.type !== 'image' || !layer.src) return layer;
    // Inline base64 artwork is persisted to disk rather than bloating the row.
    if (layer.src.startsWith('data:')) {
      return { ...layer, src: saveDataUrl(layer.src, 'user-uploads', 'layer') };
    }
    return { ...layer, src: relativeUrl(layer.src) ?? layer.src };
  });
}

export async function saveCustomization(
  input: SaveCustomizationInput,
  userId: number | null,
): Promise<CustomizationDto> {
  const product = await queryOne<{ id: number; is_customizable: number; is_active: number }>(
    'SELECT id, is_customizable, is_active FROM products WHERE id = ?',
    [input.productId],
  );
  if (!product || !product.is_active) throw ApiError.notFound('This t-shirt is not available');
  if (!product.is_customizable) throw ApiError.badRequest('This t-shirt cannot be customised');

  const parsed = designDataSchema.parse(input.designData);
  const layers = normaliseLayers(parsed.layers as DesignLayer[]);
  const extraPrice = await priceLayers(layers);

  const previewFront = input.previewFront?.startsWith('data:')
    ? saveDataUrl(input.previewFront, 'previews', 'front')
    : relativeUrl(input.previewFront);
  const previewBack = input.previewBack?.startsWith('data:')
    ? saveDataUrl(input.previewBack, 'previews', 'back')
    : relativeUrl(input.previewBack);

  const uuid = crypto.randomUUID();
  const id = await insert(
    `INSERT INTO customizations
      (uuid, user_id, product_id, color_id, template_id, name, design_data, preview_front, preview_back, extra_price)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [
      uuid,
      userId,
      input.productId,
      input.colorId ?? null,
      input.templateId ?? null,
      input.name ?? null,
      JSON.stringify({ layers }),
      previewFront,
      previewBack,
      extraPrice,
    ],
  );

  await recordDesignUsage(layers.filter((l) => l.designId).map((l) => Number(l.designId)));

  const row = await queryOne<CustomizationRow>('SELECT * FROM customizations WHERE id = ?', [id]);
  return mapCustomization(row!);
}

export async function getCustomization(uuid: string): Promise<CustomizationDto> {
  const row = await queryOne<CustomizationRow>('SELECT * FROM customizations WHERE uuid = ? LIMIT 1', [uuid]);
  if (!row) throw ApiError.notFound('That design could not be found');
  return mapCustomization(row);
}

/** Called right after sign-in so guest work is attached to the new account. */
export async function claimGuestCustomizations(
  uuids: string[],
  userId: number,
  conn?: Queryable,
): Promise<void> {
  const clean = uuids.filter(Boolean).slice(0, 50);
  if (!clean.length) return;
  await execute(
    `UPDATE customizations SET user_id = ?
     WHERE user_id IS NULL AND uuid IN (${clean.map(() => '?').join(',')})`,
    [userId, ...clean],
    conn,
  );
}

/** Everything the print team needs, resolved against the product's print area. */
export async function getPrintSheet(customizationId: number) {
  const row = await queryOne<
    CustomizationRow & {
      product_name: string;
      print_area_front: unknown;
      print_area_back: unknown;
      color_name: string | null;
      color_hex: string | null;
    }
  >(
    `SELECT c.*, p.name AS product_name, p.print_area_front, p.print_area_back,
            pc.color_name, pc.color_hex
     FROM customizations c
     JOIN products p ON p.id = c.product_id
     LEFT JOIN product_colors pc ON pc.id = c.color_id
     WHERE c.id = ? LIMIT 1`,
    [customizationId],
  );
  if (!row) throw ApiError.notFound('Customisation not found');

  const base = mapCustomization(row);
  return {
    ...base,
    productName: row.product_name,
    colorName: row.color_name,
    colorHex: row.color_hex,
    printAreaFront: parseJson<PrintArea>(row.print_area_front, DEFAULT_PRINT_AREA),
    printAreaBack: parseJson<PrintArea>(row.print_area_back, DEFAULT_PRINT_AREA),
    frontLayers: base.layers.filter((l) => l.side !== 'back'),
    backLayers: base.layers.filter((l) => l.side === 'back'),
  };
}
