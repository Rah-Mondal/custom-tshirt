import { RowDataPacket } from 'mysql2';
import { Queryable, execute, insert, query, queryOne, transaction } from '../../config/db';
import { OrderTotals, calculateTotals } from '../../services/pricing';
import { DesignLayer, PrintArea } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { absoluteUrl, money, parseJson } from '../../utils/helpers';
import { DEFAULT_PRINT_AREA } from '../catalog/product.service';

export interface CartItemRow extends RowDataPacket {
  id: number;
  cart_id: number;
  product_id: number;
  variant_id: number | null;
  color_id: number | null;
  customization_id: number | null;
  template_id: number | null;
  size: string;
  quantity: number;
  unit_price: number;
  // joined
  product_name: string;
  product_slug: string;
  base_price: number;
  sale_price: number | null;
  product_sku: string | null;
  is_active: number;
  print_area_front: unknown;
  print_area_back: unknown;
  color_name: string | null;
  color_hex: string | null;
  front_image: string | null;
  back_image: string | null;
  variant_stock: number | null;
  variant_extra: number | null;
  variant_sku: string | null;
  custom_uuid: string | null;
  custom_preview_front: string | null;
  custom_preview_back: string | null;
  custom_extra: number | null;
  custom_design_data: unknown;
  template_name: string | null;
  template_slug: string | null;
  template_preview: string | null;
  template_extra: number | null;
  template_design_data: unknown;
  primary_image: string | null;
}

export interface CartItemDto {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  variantId: number | null;
  colorId: number | null;
  colorName: string | null;
  colorHex: string | null;
  customizationId: number | null;
  customizationUuid: string | null;
  templateId: number | null;
  templateName: string | null;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  image: string | null;
  isCustomized: boolean;
  layerCount: number;
  /** Lets the storefront re-render the exact design on the cart thumbnail. */
  layers: DesignLayer[];
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
  mockupFront: string | null;
  mockupBack: string | null;
  inStock: boolean;
  availableStock: number;
  isActive: boolean;
}

export interface CartDto {
  id: number;
  items: CartItemDto[];
  itemCount: number;
  totals: OrderTotals;
}

/** Shared by the cart view and checkout so both price items identically. */
export const CART_ITEM_COLUMNS = `
  ci.*,
  p.name AS product_name, p.slug AS product_slug, p.base_price, p.sale_price,
  p.sku AS product_sku, p.is_active,
  p.print_area_front, p.print_area_back,
  pc.color_name, pc.color_hex, pc.front_image, pc.back_image,
  pv.stock AS variant_stock, pv.additional_price AS variant_extra, pv.sku AS variant_sku,
  cu.uuid AS custom_uuid, cu.preview_front AS custom_preview_front,
  cu.preview_back AS custom_preview_back, cu.extra_price AS custom_extra,
  cu.design_data AS custom_design_data,
  t.name AS template_name, t.slug AS template_slug, t.preview_front AS template_preview,
  t.extra_price AS template_extra, t.design_data AS template_design_data,
  (SELECT pi.image_url FROM product_images pi
    WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order LIMIT 1) AS primary_image
`;

export const CART_ITEM_JOINS = `
  FROM cart_items ci
  JOIN products p ON p.id = ci.product_id
  LEFT JOIN product_colors pc ON pc.id = ci.color_id
  LEFT JOIN product_variants pv ON pv.id = ci.variant_id
  LEFT JOIN customizations cu ON cu.id = ci.customization_id
  LEFT JOIN templates t ON t.id = ci.template_id
`;

const ITEM_SELECT = `SELECT ${CART_ITEM_COLUMNS} ${CART_ITEM_JOINS} WHERE ci.cart_id = ? ORDER BY ci.id DESC`;

/**
 * Recomputes an item's price from live catalog data.
 * The stored `unit_price` is only a cache — this is what gets charged.
 */
export function priceOf(row: CartItemRow): number {
  const base = Number(row.base_price);
  const sale = row.sale_price != null ? Number(row.sale_price) : null;
  const product = sale != null && sale > 0 && sale < base ? sale : base;
  const variantExtra = Number(row.variant_extra ?? 0);
  const customExtra = Number(row.custom_extra ?? 0);
  // A customised line already prices its own layers, so the template's
  // surcharge is not applied twice.
  const templateExtra = row.customization_id ? 0 : Number(row.template_extra ?? 0);
  return money(product + variantExtra + customExtra + templateExtra);
}

function mapItem(row: CartItemRow): CartItemDto {
  const unitPrice = priceOf(row);

  // A customised line owns its canvas; otherwise fall back to the template's.
  const designSource = row.custom_design_data ?? row.template_design_data ?? null;
  const layers = (parseJson<{ layers: DesignLayer[] }>(designSource, { layers: [] }).layers ?? []).map(
    (layer) => (layer.src ? { ...layer, src: absoluteUrl(layer.src) ?? layer.src } : layer),
  );

  const image =
    row.custom_preview_front ?? row.template_preview ?? row.front_image ?? row.primary_image ?? null;

  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    productSlug: row.product_slug,
    variantId: row.variant_id,
    colorId: row.color_id,
    colorName: row.color_name,
    colorHex: row.color_hex,
    customizationId: row.customization_id,
    customizationUuid: row.custom_uuid,
    templateId: row.template_id,
    templateName: row.template_name,
    size: row.size,
    quantity: Number(row.quantity),
    unitPrice,
    lineTotal: money(unitPrice * Number(row.quantity)),
    image: absoluteUrl(image),
    isCustomized: Boolean(row.customization_id),
    layerCount: layers.length,
    layers,
    printAreaFront: parseJson<PrintArea>(row.print_area_front, DEFAULT_PRINT_AREA),
    printAreaBack: parseJson<PrintArea>(row.print_area_back, DEFAULT_PRINT_AREA),
    mockupFront: absoluteUrl(row.front_image),
    mockupBack: absoluteUrl(row.back_image),
    availableStock: Number(row.variant_stock ?? 0),
    inStock: Number(row.variant_stock ?? 0) >= Number(row.quantity),
    isActive: Boolean(row.is_active),
  };
}

export interface CartOwner {
  userId?: number | null;
  sessionId?: string | null;
}

export async function resolveCartId(
  owner: CartOwner,
  createIfMissing = true,
  conn?: Queryable,
): Promise<number | null> {
  if (owner.userId) {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM carts WHERE user_id = ?',
      [owner.userId],
      conn,
    );
    if (existing) return existing.id;
    if (!createIfMissing) return null;
    return insert('INSERT INTO carts (user_id) VALUES (?)', [owner.userId], conn);
  }
  if (owner.sessionId) {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM carts WHERE session_id = ?',
      [owner.sessionId],
      conn,
    );
    if (existing) return existing.id;
    if (!createIfMissing) return null;
    return insert('INSERT INTO carts (session_id) VALUES (?)', [owner.sessionId], conn);
  }
  throw ApiError.badRequest('No cart identity supplied');
}

export async function getCart(
  owner: CartOwner,
  options: { couponCode?: string | null; paymentMethod?: 'razorpay' | 'cod' } = {},
): Promise<CartDto> {
  const cartId = await resolveCartId(owner, true);
  const rows = await query<CartItemRow>(ITEM_SELECT, [cartId]);
  const items = rows.map(mapItem);
  const subtotal = items.filter((item) => item.isActive).reduce((sum, item) => sum + item.lineTotal, 0);

  const totals = await calculateTotals({
    subtotal,
    couponCode: options.couponCode,
    userId: owner.userId ?? null,
    paymentMethod: options.paymentMethod,
  });

  return {
    id: cartId!,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    totals,
  };
}

export interface AddItemInput {
  productId: number;
  size: string;
  quantity: number;
  colorId?: number | null;
  customizationUuid?: string | null;
  templateId?: number | null;
}

export async function addItem(owner: CartOwner, input: AddItemInput): Promise<CartDto> {
  await transaction(async (conn) => {
    const cartId = await resolveCartId(owner, true, conn);

    const product = await queryOne<{ id: number; is_active: number }>(
      'SELECT id, is_active FROM products WHERE id = ?',
      [input.productId],
      conn,
    );
    if (!product || !product.is_active) throw ApiError.notFound('This t-shirt is not available');

    let colorId = input.colorId ?? null;
    let customizationId: number | null = null;

    if (input.customizationUuid) {
      const custom = await queryOne<{ id: number; product_id: number; color_id: number | null }>(
        'SELECT id, product_id, color_id FROM customizations WHERE uuid = ?',
        [input.customizationUuid],
        conn,
      );
      if (!custom) throw ApiError.notFound('That saved design could not be found');
      if (custom.product_id !== input.productId) {
        throw ApiError.badRequest('This design belongs to a different t-shirt');
      }
      customizationId = custom.id;
      colorId = colorId ?? custom.color_id;
    }

    const variant = await queryOne<{ id: number; stock: number }>(
      `SELECT id, stock FROM product_variants
       WHERE product_id = ? AND size = ? AND (color_id = ? OR (? IS NULL AND color_id IS NULL))
       LIMIT 1`,
      [input.productId, input.size, colorId, colorId],
      conn,
    );
    if (!variant) throw ApiError.badRequest(`Size ${input.size} is not available in that colour`);
    if (Number(variant.stock) < input.quantity) {
      throw ApiError.badRequest(
        Number(variant.stock) === 0
          ? `Size ${input.size} is out of stock`
          : `Only ${variant.stock} left in size ${input.size}`,
      );
    }

    // Identical plain items stack; every customised item stays its own line.
    if (!customizationId) {
      const existing = await queryOne<{ id: number; quantity: number }>(
        `SELECT id, quantity FROM cart_items
         WHERE cart_id = ? AND product_id = ? AND size = ? AND customization_id IS NULL
           AND (color_id <=> ?) AND (template_id <=> ?)
         LIMIT 1`,
        [cartId, input.productId, input.size, colorId, input.templateId ?? null],
        conn,
      );
      if (existing) {
        const nextQty = Math.min(Number(existing.quantity) + input.quantity, Number(variant.stock), 20);
        await execute('UPDATE cart_items SET quantity = ? WHERE id = ?', [nextQty, existing.id], conn);
        return;
      }
    }

    await execute(
      `INSERT INTO cart_items
        (cart_id, product_id, variant_id, color_id, customization_id, template_id, size, quantity, unit_price)
       VALUES (?,?,?,?,?,?,?,?,0)`,
      [
        cartId,
        input.productId,
        variant.id,
        colorId,
        customizationId,
        input.templateId ?? null,
        input.size,
        Math.min(input.quantity, 20),
      ],
      conn,
    );
  });

  return getCart(owner);
}

export async function updateItemQuantity(
  owner: CartOwner,
  itemId: number,
  quantity: number,
): Promise<CartDto> {
  const cartId = await resolveCartId(owner, false);
  if (!cartId) throw ApiError.notFound('Your cart is empty');

  const item = await queryOne<{ id: number; variant_id: number | null; size: string }>(
    'SELECT id, variant_id, size FROM cart_items WHERE id = ? AND cart_id = ?',
    [itemId, cartId],
  );
  if (!item) throw ApiError.notFound('Item not found in your cart');

  if (quantity <= 0) {
    await execute('DELETE FROM cart_items WHERE id = ?', [itemId]);
    return getCart(owner);
  }

  if (item.variant_id) {
    const variant = await queryOne<{ stock: number }>('SELECT stock FROM product_variants WHERE id = ?', [
      item.variant_id,
    ]);
    if (variant && Number(variant.stock) < quantity) {
      throw ApiError.badRequest(`Only ${variant.stock} left in size ${item.size}`);
    }
  }

  await execute('UPDATE cart_items SET quantity = ? WHERE id = ?', [Math.min(quantity, 20), itemId]);
  return getCart(owner);
}

export async function removeItem(owner: CartOwner, itemId: number): Promise<CartDto> {
  const cartId = await resolveCartId(owner, false);
  if (!cartId) throw ApiError.notFound('Your cart is empty');
  await execute('DELETE FROM cart_items WHERE id = ? AND cart_id = ?', [itemId, cartId]);
  return getCart(owner);
}

export async function clearCart(owner: CartOwner, conn?: Queryable): Promise<void> {
  const cartId = await resolveCartId(owner, false, conn);
  if (!cartId) return;
  await execute('DELETE FROM cart_items WHERE cart_id = ?', [cartId], conn);
}

/**
 * Moves a guest cart onto the account. Called straight after sign-in so
 * nothing is lost between customising and paying.
 */
export async function mergeGuestCart(sessionId: string, userId: number): Promise<CartDto> {
  await transaction(async (conn) => {
    const guestCartId = await resolveCartId({ sessionId }, false, conn);
    if (!guestCartId) return;

    const userCartId = await resolveCartId({ userId }, true, conn);
    if (guestCartId === userCartId) return;

    await execute('UPDATE cart_items SET cart_id = ? WHERE cart_id = ?', [userCartId, guestCartId], conn);
    await execute(
      `UPDATE customizations c
         JOIN cart_items ci ON ci.customization_id = c.id
         SET c.user_id = ?
       WHERE ci.cart_id = ? AND c.user_id IS NULL`,
      [userId, userCartId],
      conn,
    );
    await execute('DELETE FROM carts WHERE id = ?', [guestCartId], conn);
  });

  return getCart({ userId });
}
