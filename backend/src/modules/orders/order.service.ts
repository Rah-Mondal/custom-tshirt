import { RowDataPacket } from 'mysql2';
import { PoolConnection, execute, insert, query, queryOne, transaction } from '../../config/db';
import { env } from '../../config/env';
import { notify } from '../../services/notifications';
import { calculateTotals } from '../../services/pricing';
import { emitToAdmins, emitToOrder, emitToUser } from '../../services/realtime';
import { AddressRow, DesignLayer, OrderRow, OrderStatus, PaymentMethod, PrintArea } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { absoluteUrl, formatCurrency, generateOrderNumber, money, parseJson } from '../../utils/helpers';
import { buildPaginationMeta } from '../../utils/response';
import {
  CART_ITEM_COLUMNS,
  CART_ITEM_JOINS,
  CartItemRow,
  clearCart,
  priceOf,
  resolveCartId,
} from '../cart/cart.service';
import { DEFAULT_PRINT_AREA } from '../catalog/product.service';
import {
  ACTIVE_ORDER_STATUSES,
  CANCELLED_ORDER_STATUSES,
  COMPLETED_ORDER_STATUSES,
  NEW_ORDER_STATUSES,
  ORDER_STATUSES,
  TRACKING_FLOW,
  canTransition,
} from './order.constants';
import { CheckoutInput, OrderQuery, TrackingInput, UpdateStatusInput } from './order.schema';

export interface OrderItemRow extends RowDataPacket {
  id: number;
  order_id: number;
  product_id: number | null;
  variant_id: number | null;
  customization_id: number | null;
  template_id: number | null;
  product_name: string;
  product_sku: string | null;
  color_name: string | null;
  color_hex: string | null;
  size: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_customized: number;
  design_data: unknown;
  preview_front: string | null;
  preview_back: string | null;
  print_notes: string | null;
  // joined from products so the design can be re-rendered pixel-accurately
  print_area_front: unknown;
  print_area_back: unknown;
  color_hex_fallback: string | null;
}

export interface HistoryRow extends RowDataPacket {
  id: number;
  order_id: number;
  status: OrderStatus;
  title: string;
  message: string | null;
  location: string | null;
  is_customer_visible: number;
  created_at: Date;
  changed_by_name: string | null;
}

export interface OrderItemDto {
  id: number;
  productId: number | null;
  productName: string;
  productSku: string | null;
  colorName: string | null;
  colorHex: string | null;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  isCustomized: boolean;
  layers: DesignLayer[];
  frontLayers: DesignLayer[];
  backLayers: DesignLayer[];
  previewFront: string | null;
  previewBack: string | null;
  printNotes: string | null;
  customizationId: number | null;
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
}

export interface TrackingStep {
  status: OrderStatus;
  label: string;
  done: boolean;
  current: boolean;
  at: Date | null;
}

export interface OrderDto {
  id: number;
  orderNumber: string;
  userId: number | null;
  status: OrderStatus;
  statusLabel: string;
  statusColor: string;
  paymentStatus: string;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discountTotal: number;
  shippingFee: number;
  taxTotal: number;
  grandTotal: number;
  currency: string;
  couponCode: string | null;
  customer: { name: string; email: string; phone: string };
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    pincode: string;
    country: string;
  };
  customerNote: string | null;
  adminNote: string | null;
  invoiceNumber: string | null;
  invoiceGeneratedAt: Date | null;
  hasInvoice: boolean;
  tracking: {
    courierName: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    estimatedDelivery: Date | null;
  };
  itemCount: number;
  items: OrderItemDto[];
  timeline: Array<{
    status: OrderStatus;
    title: string;
    message: string | null;
    location: string | null;
    createdAt: Date;
    changedBy: string | null;
  }>;
  trackingSteps: TrackingStep[];
  placedAt: Date;
  confirmedAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  canCancel: boolean;
  nextStatuses: OrderStatus[];
  razorpayOrderId: string | null;
}

function mapItem(row: OrderItemRow): OrderItemDto {
  const data = parseJson<{ layers: DesignLayer[] }>(row.design_data, { layers: [] });
  const layers = (data.layers ?? []).map((layer) =>
    layer.src ? { ...layer, src: absoluteUrl(layer.src) ?? layer.src } : layer,
  );
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    productSku: row.product_sku,
    colorName: row.color_name,
    colorHex: row.color_hex,
    size: row.size,
    quantity: Number(row.quantity),
    unitPrice: money(Number(row.unit_price)),
    lineTotal: money(Number(row.line_total)),
    isCustomized: Boolean(row.is_customized),
    layers,
    frontLayers: layers.filter((l) => l.side !== 'back'),
    backLayers: layers.filter((l) => l.side === 'back'),
    previewFront: absoluteUrl(row.preview_front),
    previewBack: absoluteUrl(row.preview_back),
    printNotes: row.print_notes,
    customizationId: row.customization_id,
    printAreaFront: parseJson<PrintArea>(row.print_area_front, DEFAULT_PRINT_AREA),
    printAreaBack: parseJson<PrintArea>(row.print_area_back, DEFAULT_PRINT_AREA),
  };
}

function buildTrackingSteps(status: OrderStatus, history: HistoryRow[]): TrackingStep[] {
  const reached = new Map<OrderStatus, Date>();
  history.forEach((row) => {
    if (!reached.has(row.status)) reached.set(row.status, row.created_at);
  });

  const currentIndex = TRACKING_FLOW.indexOf(status);
  return TRACKING_FLOW.map((step, index) => ({
    status: step,
    label: ORDER_STATUSES[step].customerTitle,
    done: currentIndex >= 0 ? index < currentIndex : reached.has(step),
    current: step === status,
    at: reached.get(step) ?? null,
  }));
}

export function mapOrder(
  row: OrderRow,
  items: OrderItemRow[],
  history: HistoryRow[],
  razorpayOrderId?: string | null,
): OrderDto {
  const meta = ORDER_STATUSES[row.status];
  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id,
    status: row.status,
    statusLabel: meta?.label ?? row.status,
    statusColor: meta?.color ?? '#475569',
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    subtotal: money(Number(row.subtotal)),
    discountTotal: money(Number(row.discount_total)),
    shippingFee: money(Number(row.shipping_fee)),
    taxTotal: money(Number(row.tax_total)),
    grandTotal: money(Number(row.grand_total)),
    currency: row.currency,
    couponCode: row.coupon_code,
    customer: { name: row.customer_name, email: row.customer_email, phone: row.customer_phone },
    shippingAddress: {
      fullName: row.ship_full_name,
      phone: row.ship_phone,
      line1: row.ship_line1,
      line2: row.ship_line2,
      landmark: row.ship_landmark,
      city: row.ship_city,
      state: row.ship_state,
      pincode: row.ship_pincode,
      country: row.ship_country,
    },
    customerNote: row.customer_note,
    adminNote: row.admin_note,
    invoiceNumber: row.invoice_number,
    invoiceGeneratedAt: row.invoice_generated_at,
    hasInvoice: Boolean(row.invoice_path),
    tracking: {
      courierName: row.courier_name,
      trackingNumber: row.tracking_number,
      trackingUrl: row.tracking_url,
      estimatedDelivery: row.estimated_delivery,
    },
    itemCount: items.reduce((sum, item) => sum + Number(item.quantity), 0),
    items: items.map(mapItem),
    timeline: history.map((entry) => ({
      status: entry.status,
      title: entry.title,
      message: entry.message,
      location: entry.location,
      createdAt: entry.created_at,
      changedBy: entry.changed_by_name,
    })),
    trackingSteps: buildTrackingSteps(row.status, history),
    placedAt: row.placed_at,
    confirmedAt: row.confirmed_at,
    shippedAt: row.shipped_at,
    deliveredAt: row.delivered_at,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    canCancel: ['pending', 'confirmed', 'processing'].includes(row.status),
    nextStatuses: meta?.next ?? [],
    razorpayOrderId: razorpayOrderId ?? null,
  };
}

async function loadOrderRows(orderId: number) {
  const [items, history] = await Promise.all([
    query<OrderItemRow>(
      `SELECT oi.*, p.print_area_front, p.print_area_back
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ? ORDER BY oi.id`,
      [orderId],
    ),
    query<HistoryRow>(
      `SELECT h.*, u.name AS changed_by_name FROM order_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.order_id = ? ORDER BY h.created_at ASC, h.id ASC`,
      [orderId],
    ),
  ]);
  return { items, history };
}

export async function getOrder(
  identifier: number | string,
  options: { userId?: number; adminView?: boolean } = {},
): Promise<OrderDto> {
  const isNumeric = /^\d+$/.test(String(identifier));
  const row = await queryOne<OrderRow>(
    `SELECT * FROM orders WHERE ${isNumeric ? 'id = ?' : 'order_number = ?'} LIMIT 1`,
    [isNumeric ? Number(identifier) : identifier],
  );
  if (!row) throw ApiError.notFound('Order not found');
  if (!options.adminView && options.userId && row.user_id !== options.userId) {
    throw ApiError.forbidden('This order belongs to a different account');
  }

  const { items, history } = await loadOrderRows(row.id);
  const payment = await queryOne<{ razorpay_order_id: string | null }>(
    'SELECT razorpay_order_id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
    [row.id],
  );

  const order = mapOrder(row, items, history, payment?.razorpay_order_id);
  // Internal notes never leave the admin panel.
  if (!options.adminView) order.adminNote = null;
  return order;
}

/* ------------------------------ listing -------------------------------- */

export interface OrderListItem {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  statusColor: string;
  paymentStatus: string;
  paymentMethod: PaymentMethod;
  grandTotal: number;
  currency: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  city: string;
  state: string;
  pincode: string;
  itemCount: number;
  preview: string | null;
  invoiceNumber: string | null;
  hasInvoice: boolean;
  trackingNumber: string | null;
  courierName: string | null;
  placedAt: Date;
  deliveredAt: Date | null;
}

export async function listOrders(params: OrderQuery, options: { userId?: number } = {}) {
  const where: string[] = [];
  const values: unknown[] = [];

  if (options.userId) {
    where.push('o.user_id = ?');
    values.push(options.userId);
  }

  if (params.bucket && params.bucket !== 'all') {
    if (params.bucket === 'unpaid') {
      where.push("o.payment_status = 'pending'");
    } else {
      const buckets: Record<string, OrderStatus[]> = {
        new: NEW_ORDER_STATUSES,
        active: ACTIVE_ORDER_STATUSES,
        completed: COMPLETED_ORDER_STATUSES,
        cancelled: CANCELLED_ORDER_STATUSES,
      };
      const statuses = buckets[params.bucket];
      where.push(`o.status IN (${statuses.map(() => '?').join(',')})`);
      values.push(...statuses);
    }
  }

  if (params.status) {
    const statuses = params.status
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (statuses.length) {
      where.push(`o.status IN (${statuses.map(() => '?').join(',')})`);
      values.push(...statuses);
    }
  }
  if (params.paymentStatus) {
    where.push('o.payment_status = ?');
    values.push(params.paymentStatus);
  }
  if (params.paymentMethod) {
    where.push('o.payment_method = ?');
    values.push(params.paymentMethod);
  }
  if (params.hasInvoice) {
    where.push(params.hasInvoice === 'true' ? 'o.invoice_number IS NOT NULL' : 'o.invoice_number IS NULL');
  }
  if (params.search) {
    const like = `%${params.search}%`;
    where.push(
      '(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ? OR o.customer_phone LIKE ? OR o.tracking_number LIKE ? OR o.invoice_number LIKE ?)',
    );
    values.push(like, like, like, like, like, like);
  }
  if (params.from) {
    where.push('o.placed_at >= ?');
    values.push(`${params.from} 00:00:00`);
  }
  if (params.to) {
    where.push('o.placed_at <= ?');
    values.push(`${params.to} 23:59:59`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sortSql = {
    newest: 'o.placed_at DESC, o.id DESC',
    oldest: 'o.placed_at ASC, o.id ASC',
    total_desc: 'o.grand_total DESC',
    total_asc: 'o.grand_total ASC',
  }[params.sort];

  const [{ total }] = await query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM orders o ${whereSql}`,
    values,
  );

  const rows = await query<OrderRow & { item_count: number; preview: string | null }>(
    `SELECT o.*,
            (SELECT COALESCE(SUM(oi.quantity),0) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
            (SELECT oi.preview_front FROM order_items oi
              WHERE oi.order_id = o.id AND oi.preview_front IS NOT NULL ORDER BY oi.id LIMIT 1) AS preview
     FROM orders o ${whereSql}
     ORDER BY ${sortSql}
     LIMIT ? OFFSET ?`,
    [...values, params.limit, (params.page - 1) * params.limit],
  );

  const items: OrderListItem[] = rows.map((row) => {
    const meta = ORDER_STATUSES[row.status];
    return {
      id: row.id,
      orderNumber: row.order_number,
      status: row.status,
      statusLabel: meta?.label ?? row.status,
      statusColor: meta?.color ?? '#475569',
      paymentStatus: row.payment_status,
      paymentMethod: row.payment_method,
      grandTotal: money(Number(row.grand_total)),
      currency: row.currency,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      customerPhone: row.customer_phone,
      city: row.ship_city,
      state: row.ship_state,
      pincode: row.ship_pincode,
      itemCount: Number(row.item_count),
      preview: absoluteUrl(row.preview),
      invoiceNumber: row.invoice_number,
      hasInvoice: Boolean(row.invoice_path),
      trackingNumber: row.tracking_number,
      courierName: row.courier_name,
      placedAt: row.placed_at,
      deliveredAt: row.delivered_at,
    };
  });

  return { items, meta: buildPaginationMeta(params.page, params.limit, Number(total)) };
}

/* ------------------------------ checkout ------------------------------- */

/** `FOR UPDATE` locks the cart rows so two checkouts cannot oversell stock. */
const CHECKOUT_CART_SELECT = `SELECT ${CART_ITEM_COLUMNS} ${CART_ITEM_JOINS} WHERE ci.cart_id = ? FOR UPDATE`;

async function resolveShippingAddress(
  conn: PoolConnection,
  userId: number,
  input: CheckoutInput,
): Promise<AddressRow> {
  if (input.addressId) {
    const row = await queryOne<AddressRow>(
      'SELECT * FROM addresses WHERE id = ? AND user_id = ?',
      [input.addressId, userId],
      conn,
    );
    if (!row) throw ApiError.badRequest('That delivery address could not be found');
    return row;
  }

  const address = input.address!;
  const [{ count }] = await query<{ count: number }>(
    'SELECT COUNT(*) AS count FROM addresses WHERE user_id = ?',
    [userId],
    conn,
  );
  const makeDefault = address.isDefault || Number(count) === 0;
  if (makeDefault) {
    await execute('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId], conn);
  }
  const id = await insert(
    `INSERT INTO addresses
      (user_id, label, full_name, phone, alternate_phone, line1, line2, landmark, city, state, pincode, country, is_default)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      userId,
      address.label || 'Home',
      address.fullName,
      address.phone,
      address.alternatePhone || null,
      address.line1,
      address.line2 || null,
      address.landmark || null,
      address.city,
      address.state,
      address.pincode,
      address.country || 'India',
      makeDefault ? 1 : 0,
    ],
    conn,
  );
  return (await queryOne<AddressRow>('SELECT * FROM addresses WHERE id = ?', [id], conn))!;
}

export interface CreatedOrder {
  order: OrderDto;
  requiresPayment: boolean;
}

/**
 * Turns the cart into a `pending` order. Stock is NOT deducted here — that
 * happens in `confirmOrder` (immediately for COD, after capture for Razorpay)
 * so an abandoned payment window never locks inventory.
 */
export async function createOrderFromCart(userId: number, input: CheckoutInput): Promise<CreatedOrder> {
  const orderId = await transaction(async (conn) => {
    const user = await queryOne<{ id: number; name: string; email: string; phone: string | null }>(
      'SELECT id, name, email, phone FROM users WHERE id = ?',
      [userId],
      conn,
    );
    if (!user) throw ApiError.unauthorized();

    // Pull in anything added before the shopper signed in.
    if (input.cartSessionId) {
      const guestCartId = await resolveCartId({ sessionId: input.cartSessionId }, false, conn);
      if (guestCartId) {
        const userCartId = await resolveCartId({ userId }, true, conn);
        if (guestCartId !== userCartId) {
          await execute('UPDATE cart_items SET cart_id = ? WHERE cart_id = ?', [userCartId, guestCartId], conn);
          await execute('DELETE FROM carts WHERE id = ?', [guestCartId], conn);
        }
      }
    }

    const cartId = await resolveCartId({ userId }, true, conn);
    const cartRows = await query<CartItemRow>(CHECKOUT_CART_SELECT, [cartId], conn);
    if (!cartRows.length) throw ApiError.badRequest('Your cart is empty');

    const inactive = cartRows.find((row) => !row.is_active);
    if (inactive) {
      throw ApiError.badRequest(`"${inactive.product_name}" is no longer available. Please remove it.`);
    }

    // Re-check stock inside the transaction.
    for (const row of cartRows) {
      const stock = Number(row.variant_stock ?? 0);
      if (stock < Number(row.quantity)) {
        throw ApiError.badRequest(
          stock === 0
            ? `"${row.product_name}" (${row.size}) just went out of stock`
            : `Only ${stock} left of "${row.product_name}" in size ${row.size}`,
        );
      }
    }

    const address = await resolveShippingAddress(conn, userId, input);

    const lines = cartRows.map((row) => {
      const unitPrice = priceOf(row);
      return { row, unitPrice, lineTotal: money(unitPrice * Number(row.quantity)) };
    });
    const subtotal = money(lines.reduce((sum, line) => sum + line.lineTotal, 0));

    if (input.paymentMethod === 'cod' && !env.pricing.enableCod) {
      throw ApiError.badRequest('Cash on delivery is not available right now');
    }

    const totals = await calculateTotals({
      subtotal,
      couponCode: input.couponCode || null,
      userId,
      paymentMethod: input.paymentMethod,
    });
    if (totals.grandTotal <= 0) throw ApiError.badRequest('Order total must be greater than zero');

    const orderNumber = generateOrderNumber();
    const newOrderId = await insert(
      `INSERT INTO orders
        (order_number, user_id, status, payment_status, payment_method,
         subtotal, discount_total, shipping_fee, tax_total, grand_total, currency, coupon_code,
         customer_name, customer_email, customer_phone,
         ship_full_name, ship_phone, ship_line1, ship_line2, ship_landmark,
         ship_city, ship_state, ship_pincode, ship_country, customer_note)
       VALUES (?,?,'pending','pending',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        orderNumber,
        userId,
        input.paymentMethod,
        totals.subtotal,
        totals.discountTotal,
        totals.shippingFee,
        totals.taxTotal,
        totals.grandTotal,
        env.currency,
        totals.couponCode,
        user.name,
        user.email,
        address.phone || user.phone || '',
        address.full_name,
        address.phone,
        address.line1,
        address.line2,
        address.landmark,
        address.city,
        address.state,
        address.pincode,
        address.country,
        input.customerNote || null,
      ],
      conn,
    );

    for (const { row, unitPrice, lineTotal } of lines) {
      const designSource = row.custom_design_data ?? row.template_design_data ?? null;
      const designData = designSource
        ? JSON.stringify(parseJson<{ layers: DesignLayer[] }>(designSource, { layers: [] }))
        : null;

      await execute(
        `INSERT INTO order_items
          (order_id, product_id, variant_id, customization_id, template_id,
           product_name, product_sku, color_name, color_hex, size, quantity, unit_price, line_total,
           is_customized, design_data, preview_front, preview_back)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          newOrderId,
          row.product_id,
          row.variant_id,
          row.customization_id,
          row.template_id,
          row.product_name,
          row.variant_sku || row.product_sku,
          row.color_name,
          row.color_hex,
          row.size,
          row.quantity,
          unitPrice,
          lineTotal,
          row.customization_id || row.template_id ? 1 : 0,
          designData,
          row.custom_preview_front ?? row.template_preview ?? null,
          row.custom_preview_back ?? null,
        ],
        conn,
      );
    }

    await execute(
      `INSERT INTO order_status_history (order_id, status, title, message, changed_by)
       VALUES (?, 'pending', 'Order placed', ?, ?)`,
      [
        newOrderId,
        input.paymentMethod === 'cod'
          ? 'Cash on delivery order received.'
          : 'Waiting for the payment to be completed.',
        userId,
      ],
      conn,
    );

    return newOrderId;
  });

  // COD needs no gateway round-trip — confirm it straight away.
  if (input.paymentMethod === 'cod') {
    await confirmOrder(orderId, { method: 'cod' });
  }

  return {
    order: await getOrder(orderId, { userId }),
    requiresPayment: input.paymentMethod === 'razorpay',
  };
}

/* --------------------------- confirmation ------------------------------ */

async function decrementStock(conn: PoolConnection, orderId: number): Promise<void> {
  const items = await query<{ variant_id: number | null; product_id: number | null; quantity: number }>(
    'SELECT variant_id, product_id, quantity FROM order_items WHERE order_id = ?',
    [orderId],
    conn,
  );
  for (const item of items) {
    if (item.variant_id) {
      await execute(
        'UPDATE product_variants SET stock = GREATEST(stock - ?, 0) WHERE id = ?',
        [item.quantity, item.variant_id],
        conn,
      );
    }
    if (item.product_id) {
      await execute(
        'UPDATE products SET sold_count = sold_count + ? WHERE id = ?',
        [item.quantity, item.product_id],
        conn,
      );
    }
  }
}

/**
 * Moves a paid (or COD) order into the admin's "New orders" queue, deducts
 * stock, empties the cart and fires the real-time notification.
 * Idempotent: webhooks and the browser callback can both land here.
 */
export async function confirmOrder(
  orderId: number,
  payment: { method: PaymentMethod; markPaid?: boolean },
): Promise<void> {
  const existing = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!existing) throw ApiError.notFound('Order not found');
  if (existing.status !== 'pending') return;

  await transaction(async (conn) => {
    // The WHERE clause doubles as the lock against a concurrent confirmation.
    const result = await execute(
      `UPDATE orders
         SET status = 'confirmed', payment_status = ?, confirmed_at = NOW()
       WHERE id = ? AND status = 'pending'`,
      [payment.markPaid ? 'paid' : existing.payment_status, orderId],
      conn,
    );
    if (!result.affectedRows) return;

    await decrementStock(conn, orderId);

    await execute(
      `INSERT INTO order_status_history (order_id, status, title, message)
       VALUES (?, 'confirmed', 'Order confirmed', ?)`,
      [
        orderId,
        payment.method === 'cod'
          ? 'Cash on delivery order confirmed. We will collect payment at your door.'
          : 'Payment received. Your order is queued for production.',
      ],
      conn,
    );

    if (existing.coupon_code) {
      await execute('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', [existing.coupon_code], conn);
    }

    if (existing.user_id) {
      await clearCart({ userId: existing.user_id }, conn);
    }
  });

  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order || order.status !== 'confirmed') return;

  await notify({
    audience: 'admin',
    type: 'order.created',
    title: `New order ${order.order_number}`,
    message: `${order.customer_name} • ${formatCurrency(Number(order.grand_total))} • ${
      order.payment_method === 'cod' ? 'Cash on delivery' : 'Paid online'
    }`,
    orderId: order.id,
    link: `/orders/${order.id}`,
  });

  if (order.user_id) {
    await notify({
      audience: 'user',
      userId: order.user_id,
      type: 'order.confirmed',
      title: `Order ${order.order_number} confirmed`,
      message: 'We have started working on your order.',
      orderId: order.id,
      link: `/orders/${order.order_number}`,
    });
  }

  emitToAdmins('order:new', {
    id: order.id,
    orderNumber: order.order_number,
    customerName: order.customer_name,
    grandTotal: money(Number(order.grand_total)),
    paymentMethod: order.payment_method,
    placedAt: order.placed_at,
  });
  emitToOrder(order.order_number, 'order:status', {
    orderNumber: order.order_number,
    status: 'confirmed',
  });
}

/* ------------------------- status & tracking --------------------------- */

export async function updateOrderStatus(
  orderId: number,
  input: UpdateStatusInput,
  adminId: number,
): Promise<OrderDto> {
  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) throw ApiError.notFound('Order not found');

  if (!canTransition(order.status, input.status)) {
    throw ApiError.badRequest(
      `An order that is "${ORDER_STATUSES[order.status].label}" cannot move to "${
        ORDER_STATUSES[input.status].label
      }"`,
    );
  }

  const timestampColumn: Partial<Record<OrderStatus, string>> = {
    confirmed: 'confirmed_at',
    shipped: 'shipped_at',
    delivered: 'delivered_at',
    cancelled: 'cancelled_at',
  };

  await transaction(async (conn) => {
    const column = timestampColumn[input.status];
    // COD is collected on the doorstep, so delivery is also the moment it is paid.
    const markCodPaid = input.status === 'delivered' && order.payment_method === 'cod';
    await execute(
      `UPDATE orders SET status = ?${column ? `, \`${column}\` = NOW()` : ''}${
        markCodPaid ? ", payment_status = 'paid'" : ''
      } WHERE id = ?`,
      [input.status, orderId],
      conn,
    );

    // Cancelling after confirmation puts the stock back.
    if (input.status === 'cancelled' && order.status !== 'pending') {
      const items = await query<{ variant_id: number | null; quantity: number }>(
        'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
        [orderId],
        conn,
      );
      for (const item of items) {
        if (item.variant_id) {
          await execute(
            'UPDATE product_variants SET stock = stock + ? WHERE id = ?',
            [item.quantity, item.variant_id],
            conn,
          );
        }
      }
    }

    await execute(
      `INSERT INTO order_status_history (order_id, status, title, message, location, is_customer_visible, changed_by)
       VALUES (?,?,?,?,?,?,?)`,
      [
        orderId,
        input.status,
        ORDER_STATUSES[input.status].customerTitle,
        input.message || ORDER_STATUSES[input.status].description,
        input.location || null,
        input.notifyCustomer ? 1 : 0,
        adminId || null,
      ],
      conn,
    );
  });

  if (input.notifyCustomer && order.user_id) {
    await notify({
      audience: 'user',
      userId: order.user_id,
      type: `order.${input.status}`,
      title: `Order ${order.order_number}: ${ORDER_STATUSES[input.status].customerTitle}`,
      message: input.message || ORDER_STATUSES[input.status].description,
      orderId,
      link: `/orders/${order.order_number}`,
    });
    emitToUser(order.user_id, 'order:status', {
      orderNumber: order.order_number,
      status: input.status,
    });
  }
  emitToOrder(order.order_number, 'order:status', {
    orderNumber: order.order_number,
    status: input.status,
    message: input.message || ORDER_STATUSES[input.status].description,
  });
  emitToAdmins('order:updated', { id: orderId, status: input.status });

  return getOrder(orderId, { adminView: true });
}

export async function updateTracking(
  orderId: number,
  input: TrackingInput,
  adminId: number,
): Promise<OrderDto> {
  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) throw ApiError.notFound('Order not found');

  const map: Record<string, unknown> = {
    courier_name: input.courierName === '' ? null : input.courierName,
    tracking_number: input.trackingNumber === '' ? null : input.trackingNumber,
    tracking_url: input.trackingUrl === '' ? null : input.trackingUrl,
    estimated_delivery: input.estimatedDelivery === '' ? null : input.estimatedDelivery,
  };
  const entries = Object.entries(map).filter(([, v]) => v !== undefined);
  if (entries.length) {
    await execute(
      `UPDATE orders SET ${entries.map(([k]) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`,
      [...entries.map(([, v]) => v), orderId],
    );
  }

  if (input.markShipped && canTransition(order.status, 'shipped')) {
    return updateOrderStatus(
      orderId,
      {
        status: 'shipped',
        message: input.courierName
          ? `Handed to ${input.courierName}${input.trackingNumber ? ` • AWB ${input.trackingNumber}` : ''}`
          : 'Your parcel is on its way.',
        notifyCustomer: true,
      },
      adminId,
    );
  }

  return getOrder(orderId, { adminView: true });
}

export async function cancelOrder(
  orderId: number,
  reason: string,
  actor: { userId?: number; adminId?: number },
): Promise<OrderDto> {
  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) throw ApiError.notFound('Order not found');

  if (actor.userId && order.user_id !== actor.userId) {
    throw ApiError.forbidden('This order belongs to a different account');
  }
  if (!['pending', 'confirmed', 'processing'].includes(order.status)) {
    throw ApiError.badRequest('This order has moved too far along to be cancelled. Please contact support.');
  }

  await execute('UPDATE orders SET cancel_reason = ? WHERE id = ?', [reason, orderId]);
  const updated = await updateOrderStatus(
    orderId,
    { status: 'cancelled', message: reason, notifyCustomer: true },
    actor.adminId ?? actor.userId ?? 0,
  );

  await notify({
    audience: 'admin',
    type: 'order.cancelled',
    title: `Order ${order.order_number} cancelled`,
    message: `${actor.adminId ? 'Cancelled by staff' : 'Cancelled by the customer'}: ${reason}`,
    orderId,
    link: `/orders/${orderId}`,
  });

  return updated;
}

/** Public tracking by order number — no account needed, just the number. */
export async function trackByNumber(orderNumber: string, contact?: string) {
  const row = await queryOne<OrderRow>('SELECT * FROM orders WHERE order_number = ? LIMIT 1', [
    orderNumber.trim().toUpperCase(),
  ]);
  if (!row) throw ApiError.notFound('We could not find an order with that number');

  // A matching email or phone stops someone browsing other people's orders.
  if (contact) {
    const clean = contact.trim().toLowerCase();
    const digits = clean.replace(/\D/g, '');
    const matches =
      row.customer_email.toLowerCase() === clean ||
      (digits.length >= 6 && row.customer_phone.replace(/\D/g, '').endsWith(digits.slice(-10)));
    if (!matches) throw ApiError.forbidden('That email or phone does not match this order');
  }

  const { items, history } = await loadOrderRows(row.id);
  const visible = history.filter((entry) => entry.is_customer_visible);

  return {
    orderNumber: row.order_number,
    status: row.status,
    statusLabel: ORDER_STATUSES[row.status]?.customerTitle ?? row.status,
    placedAt: row.placed_at,
    estimatedDelivery: row.estimated_delivery,
    deliveredAt: row.delivered_at,
    courierName: row.courier_name,
    trackingNumber: row.tracking_number,
    trackingUrl: row.tracking_url,
    itemCount: items.reduce((sum, item) => sum + Number(item.quantity), 0),
    items: items.map((item) => ({
      productName: item.product_name,
      size: item.size,
      colorName: item.color_name,
      quantity: Number(item.quantity),
      preview: absoluteUrl(item.preview_front),
    })),
    steps: buildTrackingSteps(row.status, visible),
    timeline: visible.map((entry) => ({
      status: entry.status,
      title: entry.title,
      message: entry.message,
      location: entry.location,
      createdAt: entry.created_at,
    })),
    shipTo: { city: row.ship_city, state: row.ship_state, pincode: row.ship_pincode },
  };
}

export async function setAdminNote(orderId: number, note: string): Promise<void> {
  const result = await execute('UPDATE orders SET admin_note = ? WHERE id = ?', [note || null, orderId]);
  if (!result.affectedRows) throw ApiError.notFound('Order not found');
}
