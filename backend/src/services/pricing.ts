import { RowDataPacket } from 'mysql2';
import { queryOne } from '../config/db';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { money } from '../utils/helpers';

export interface CouponRow extends RowDataPacket {
  id: number;
  code: string;
  description: string | null;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_value: number;
  max_discount: number | null;
  usage_limit: number | null;
  used_count: number;
  per_user_limit: number;
  starts_at: Date | null;
  expires_at: Date | null;
  is_active: number;
}

export interface OrderTotals {
  subtotal: number;
  discountTotal: number;
  shippingFee: number;
  taxTotal: number;
  codFee: number;
  grandTotal: number;
  freeShippingThreshold: number;
  /** How much more the shopper must add to unlock free shipping. */
  amountToFreeShipping: number;
  taxPercent: number;
  couponCode: string | null;
  couponMessage: string | null;
}

export async function findValidCoupon(
  code: string,
  subtotal: number,
  userId: number | null,
): Promise<{ coupon: CouponRow | null; message: string | null }> {
  const normalised = code.trim().toUpperCase();
  if (!normalised) return { coupon: null, message: null };

  const coupon = await queryOne<CouponRow>('SELECT * FROM coupons WHERE code = ? LIMIT 1', [normalised]);
  if (!coupon || !coupon.is_active) return { coupon: null, message: 'That coupon code is not valid' };

  const now = new Date();
  if (coupon.starts_at && new Date(coupon.starts_at) > now) {
    return { coupon: null, message: 'This coupon is not active yet' };
  }
  if (coupon.expires_at && new Date(coupon.expires_at) < now) {
    return { coupon: null, message: 'This coupon has expired' };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { coupon: null, message: 'This coupon has been fully claimed' };
  }
  if (subtotal < Number(coupon.min_order_value)) {
    return {
      coupon: null,
      message: `Add items worth ₹${money(Number(coupon.min_order_value) - subtotal)} more to use this coupon`,
    };
  }
  if (userId && coupon.per_user_limit > 0) {
    const used = await queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM orders
       WHERE user_id = ? AND coupon_code = ? AND status NOT IN ('cancelled','refunded')`,
      [userId, coupon.code],
    );
    if (used && used.count >= coupon.per_user_limit) {
      return { coupon: null, message: 'You have already used this coupon' };
    }
  }
  return { coupon, message: null };
}

export function discountFor(coupon: CouponRow, subtotal: number): number {
  const value = Number(coupon.discount_value);
  let discount = coupon.discount_type === 'percent' ? (subtotal * value) / 100 : value;
  if (coupon.max_discount != null) discount = Math.min(discount, Number(coupon.max_discount));
  return money(Math.min(discount, subtotal));
}

/**
 * The single source of truth for order maths. Both the cart summary and the
 * order placed at checkout run through this, so the shopper never sees a
 * different number from the one that gets charged.
 */
export async function calculateTotals(options: {
  subtotal: number;
  couponCode?: string | null;
  userId?: number | null;
  paymentMethod?: 'razorpay' | 'cod';
}): Promise<OrderTotals> {
  const subtotal = money(options.subtotal);
  let discountTotal = 0;
  let couponCode: string | null = null;
  let couponMessage: string | null = null;

  if (options.couponCode) {
    const { coupon, message } = await findValidCoupon(
      options.couponCode,
      subtotal,
      options.userId ?? null,
    );
    if (coupon) {
      discountTotal = discountFor(coupon, subtotal);
      couponCode = coupon.code;
    } else {
      couponMessage = message;
    }
  }

  const taxable = money(Math.max(0, subtotal - discountTotal));
  const shippingFee =
    taxable <= 0 || taxable >= env.pricing.freeShippingAbove ? 0 : money(env.pricing.shippingFlatRate);
  const taxTotal = money((taxable * env.pricing.taxPercent) / 100);
  const codFee = options.paymentMethod === 'cod' ? money(env.pricing.codFee) : 0;
  const grandTotal = money(taxable + shippingFee + taxTotal + codFee);

  return {
    subtotal,
    discountTotal,
    shippingFee,
    taxTotal,
    codFee,
    grandTotal,
    freeShippingThreshold: env.pricing.freeShippingAbove,
    amountToFreeShipping:
      shippingFee > 0 ? money(Math.max(0, env.pricing.freeShippingAbove - taxable)) : 0,
    taxPercent: env.pricing.taxPercent,
    couponCode,
    couponMessage,
  };
}

export function assertPayable(total: number): void {
  if (!Number.isFinite(total) || total <= 0) {
    throw ApiError.badRequest('Order total must be greater than zero');
  }
}
