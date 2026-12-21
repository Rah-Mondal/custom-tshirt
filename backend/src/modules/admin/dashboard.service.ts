import { query, queryOne } from '../../config/db';
import { absoluteUrl, money } from '../../utils/helpers';
import { ACTIVE_ORDER_STATUSES } from '../orders/order.constants';

/** Orders that count towards revenue (anything not cancelled/returned/refunded). */
const REVENUE_FILTER = "o.status NOT IN ('cancelled','refunded','returned')";

export type DashboardRange = '7d' | '30d' | '90d' | '12m' | 'all';

function rangeToDays(range: DashboardRange): number | null {
  switch (range) {
    case '7d':
      return 7;
    case '30d':
      return 30;
    case '90d':
      return 90;
    case '12m':
      return 365;
    default:
      return null;
  }
}

export async function getStats(range: DashboardRange = '30d') {
  const days = rangeToDays(range);
  const dateFilter = days ? 'AND o.placed_at >= DATE_SUB(NOW(), INTERVAL ? DAY)' : '';
  const dateValues: unknown[] = days ? [days] : [];

  const [totals, units, previous, statusCounts, catalog, lowStock, actionQueue] = await Promise.all([
    queryOne<{ orders: number; revenue: number; customers: number }>(
      `SELECT COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN ${REVENUE_FILTER} THEN o.grand_total ELSE 0 END),0) AS revenue,
              COUNT(DISTINCT o.user_id) AS customers
       FROM orders o WHERE 1=1 ${dateFilter}`,
      dateValues,
    ),
    queryOne<{ units: number }>(
      `SELECT COALESCE(SUM(oi.quantity),0) AS units
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE ${REVENUE_FILTER} ${dateFilter}`,
      dateValues,
    ),
    days
      ? queryOne<{ orders: number; revenue: number }>(
          `SELECT COUNT(*) AS orders,
                  COALESCE(SUM(CASE WHEN ${REVENUE_FILTER} THEN o.grand_total ELSE 0 END),0) AS revenue
           FROM orders o
           WHERE o.placed_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
             AND o.placed_at <  DATE_SUB(NOW(), INTERVAL ? DAY)`,
          [days * 2, days],
        )
      : Promise.resolve(null),
    query<{ status: string; count: number; value: number }>(
      `SELECT o.status, COUNT(*) AS count, COALESCE(SUM(o.grand_total),0) AS value
       FROM orders o WHERE 1=1 ${dateFilter} GROUP BY o.status`,
      dateValues,
    ),
    queryOne<{ products: number; designs: number; templates: number; customers: number }>(
      `SELECT (SELECT COUNT(*) FROM products WHERE is_active = 1) AS products,
              (SELECT COUNT(*) FROM designs WHERE is_active = 1 AND source = 'library') AS designs,
              (SELECT COUNT(*) FROM templates WHERE is_active = 1) AS templates,
              (SELECT COUNT(*) FROM users WHERE role = 'user') AS customers`,
    ),
    query<{ id: number; product_name: string; size: string; color_name: string | null; stock: number }>(
      `SELECT v.id, p.name AS product_name, v.size, c.color_name, v.stock
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       LEFT JOIN product_colors c ON c.id = v.color_id
       WHERE v.is_active = 1 AND p.is_active = 1 AND v.stock <= 5
       ORDER BY v.stock ASC, p.name LIMIT 12`,
    ),
    queryOne<{ new_orders: number; unpaid: number; to_ship: number; no_invoice: number }>(
      `SELECT
         (SELECT COUNT(*) FROM orders WHERE status = 'confirmed') AS new_orders,
         (SELECT COUNT(*) FROM orders WHERE payment_status = 'pending' AND status = 'pending') AS unpaid,
         (SELECT COUNT(*) FROM orders WHERE status IN ('processing','printing','packed')) AS to_ship,
         (SELECT COUNT(*) FROM orders
           WHERE invoice_number IS NULL AND status NOT IN ('pending','cancelled')) AS no_invoice`,
    ),
  ]);

  const revenue = money(Number(totals?.revenue ?? 0));
  const orders = Number(totals?.orders ?? 0);
  const prevRevenue = money(Number(previous?.revenue ?? 0));
  const prevOrders = Number(previous?.orders ?? 0);

  const change = (current: number, before: number) =>
    before > 0 ? Math.round(((current - before) / before) * 100) : current > 0 ? 100 : 0;

  return {
    range,
    revenue,
    orders,
    unitsSold: Number(units?.units ?? 0),
    averageOrderValue: orders > 0 ? money(revenue / orders) : 0,
    uniqueCustomers: Number(totals?.customers ?? 0),
    revenueChange: days ? change(revenue, prevRevenue) : 0,
    ordersChange: days ? change(orders, prevOrders) : 0,
    comparedToPrevious: Boolean(days),
    statusBreakdown: statusCounts.map((row) => ({
      status: row.status,
      count: Number(row.count),
      value: money(Number(row.value)),
    })),
    catalog: {
      products: Number(catalog?.products ?? 0),
      designs: Number(catalog?.designs ?? 0),
      templates: Number(catalog?.templates ?? 0),
      customers: Number(catalog?.customers ?? 0),
    },
    actionQueue: {
      newOrders: Number(actionQueue?.new_orders ?? 0),
      awaitingPayment: Number(actionQueue?.unpaid ?? 0),
      readyToShip: Number(actionQueue?.to_ship ?? 0),
      invoicesPending: Number(actionQueue?.no_invoice ?? 0),
    },
    lowStock: lowStock.map((row) => ({
      variantId: row.id,
      productName: row.product_name,
      size: row.size,
      colorName: row.color_name,
      stock: Number(row.stock),
    })),
  };
}

/** Daily (or monthly) revenue/order series for the dashboard chart. */
export async function getRevenueSeries(range: DashboardRange = '30d') {
  const days = rangeToDays(range) ?? 90;
  const useMonths = days > 180;

  const rows = await query<{ bucket: string; revenue: number; orders: number }>(
    `SELECT ${useMonths ? "DATE_FORMAT(o.placed_at, '%Y-%m-01')" : 'DATE(o.placed_at)'} AS bucket,
            COALESCE(SUM(CASE WHEN ${REVENUE_FILTER} THEN o.grand_total ELSE 0 END),0) AS revenue,
            COUNT(*) AS orders
     FROM orders o
     WHERE o.placed_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     GROUP BY bucket ORDER BY bucket ASC`,
    [days],
  );

  const found = new Map(
    rows.map((row) => [
      new Date(row.bucket).toISOString().slice(0, 10),
      { revenue: money(Number(row.revenue)), orders: Number(row.orders) },
    ]),
  );

  // Fill the gaps so the chart has no holes on quiet days.
  if (useMonths) {
    return rows.map((row) => ({
      date: new Date(row.bucket).toISOString().slice(0, 10),
      revenue: money(Number(row.revenue)),
      orders: Number(row.orders),
    }));
  }

  const series: Array<{ date: string; revenue: number; orders: number }> = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = date.toISOString().slice(0, 10);
    series.push({ date: key, ...(found.get(key) ?? { revenue: 0, orders: 0 }) });
  }
  return series;
}

export async function getTopProducts(limit = 8) {
  const rows = await query<{
    id: number;
    name: string;
    slug: string;
    units: number;
    revenue: number;
    image: string | null;
  }>(
    `SELECT p.id, p.name, p.slug,
            COALESCE(SUM(oi.quantity),0) AS units,
            COALESCE(SUM(oi.line_total),0) AS revenue,
            (SELECT pi.image_url FROM product_images pi WHERE pi.product_id = p.id
              ORDER BY pi.is_primary DESC, pi.sort_order LIMIT 1) AS image
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id AND ${REVENUE_FILTER}
     JOIN products p ON p.id = oi.product_id
     GROUP BY p.id, p.name, p.slug
     ORDER BY units DESC
     LIMIT ?`,
    [limit],
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    units: Number(row.units),
    revenue: money(Number(row.revenue)),
    image: absoluteUrl(row.image),
  }));
}

export async function getTopDesigns(limit = 8) {
  const rows = await query<{ id: number; name: string; image_url: string; usage_count: number }>(
    `SELECT id, name, image_url, usage_count FROM designs
     WHERE is_active = 1 AND source = 'library'
     ORDER BY usage_count DESC, id DESC LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    image: absoluteUrl(row.image_url),
    usageCount: Number(row.usage_count),
  }));
}

export async function getRecentOrders(limit = 8) {
  const rows = await query<{
    id: number;
    order_number: string;
    customer_name: string;
    grand_total: number;
    status: string;
    payment_status: string;
    placed_at: Date;
  }>(
    `SELECT id, order_number, customer_name, grand_total, status, payment_status, placed_at
     FROM orders ORDER BY placed_at DESC, id DESC LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    orderNumber: row.order_number,
    customerName: row.customer_name,
    grandTotal: money(Number(row.grand_total)),
    status: row.status,
    paymentStatus: row.payment_status,
    placedAt: row.placed_at,
  }));
}

/** Orders that still need someone to act on them, oldest first. */
export async function getWorkQueue(limit = 10) {
  const statuses = ACTIVE_ORDER_STATUSES;
  const rows = await query<{
    id: number;
    order_number: string;
    customer_name: string;
    status: string;
    grand_total: number;
    placed_at: Date;
    has_invoice: number;
  }>(
    `SELECT id, order_number, customer_name, status, grand_total, placed_at,
            (invoice_number IS NOT NULL) AS has_invoice
     FROM orders
     WHERE status IN (${statuses.map(() => '?').join(',')})
     ORDER BY FIELD(status, ${statuses.map(() => '?').join(',')}), placed_at ASC
     LIMIT ?`,
    [...statuses, ...statuses, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    orderNumber: row.order_number,
    customerName: row.customer_name,
    status: row.status,
    grandTotal: money(Number(row.grand_total)),
    placedAt: row.placed_at,
    hasInvoice: Boolean(row.has_invoice),
  }));
}
