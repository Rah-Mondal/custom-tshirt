import { RowDataPacket } from 'mysql2';
import { execute, insert, queryOne } from '../../config/db';
import { env } from '../../config/env';
import { notify } from '../../services/notifications';
import {
  createRazorpayOrder,
  fetchPayment,
  refundPayment,
  verifyPaymentSignature,
} from '../../services/razorpay';
import { OrderRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { fromPaise, money } from '../../utils/helpers';
import { confirmOrder, getOrder } from '../orders/order.service';

export interface PaymentRow extends RowDataPacket {
  id: number;
  order_id: number;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  amount: number;
  status: string;
  method: string | null;
  refund_id: string | null;
  refund_amount: number;
}

export interface CheckoutSession {
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  amountInPaise: number;
  currency: string;
  orderId: number;
  orderNumber: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  notes: Record<string, string>;
  themeColor: string;
}

/**
 * Creates (or reuses) the Razorpay order the checkout widget needs.
 * Re-opening checkout for the same order returns the same gateway order, so a
 * shopper who closed the popup does not create duplicate gateway records.
 */
export async function createCheckoutSession(orderId: number, userId: number): Promise<CheckoutSession> {
  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) throw ApiError.notFound('Order not found');
  if (order.user_id !== userId) throw ApiError.forbidden('This order belongs to a different account');
  if (order.payment_status === 'paid') throw ApiError.badRequest('This order is already paid');
  if (order.status === 'cancelled') throw ApiError.badRequest('This order was cancelled');
  if (order.payment_method !== 'razorpay') throw ApiError.badRequest('This order is not an online payment');

  const existing = await queryOne<PaymentRow>(
    `SELECT * FROM payments
     WHERE order_id = ? AND status = 'created' AND razorpay_order_id IS NOT NULL
     ORDER BY id DESC LIMIT 1`,
    [orderId],
  );

  const amount = money(Number(order.grand_total));
  let razorpayOrderId = existing?.razorpay_order_id ?? null;

  // Only reuse if the amount still matches.
  if (existing && Math.abs(Number(existing.amount) - amount) > 0.009) razorpayOrderId = null;

  if (!razorpayOrderId) {
    const gatewayOrder = await createRazorpayOrder({
      amount,
      receipt: order.order_number,
      notes: {
        orderId: String(order.id),
        orderNumber: order.order_number,
        customer: order.customer_email,
      },
    });
    razorpayOrderId = gatewayOrder.id;

    await insert(
      `INSERT INTO payments (order_id, gateway, razorpay_order_id, amount, currency, status)
       VALUES (?, 'razorpay', ?, ?, ?, 'created')`,
      [orderId, razorpayOrderId, amount, order.currency],
    );
  }

  return {
    keyId: env.razorpay.keyId,
    razorpayOrderId,
    amount,
    amountInPaise: Math.round(amount * 100),
    currency: order.currency,
    orderId: order.id,
    orderNumber: order.order_number,
    name: env.store.name,
    description: `Order ${order.order_number}`,
    prefill: {
      name: order.customer_name,
      email: order.customer_email,
      contact: order.customer_phone,
    },
    notes: { orderNumber: order.order_number },
    themeColor: '#111827',
  };
}

/**
 * Called by the storefront when the Razorpay widget reports success.
 * The signature is verified server-side — a client claiming success is not enough.
 */
export async function verifyAndCapture(input: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  const valid = verifyPaymentSignature({
    razorpayOrderId: input.razorpay_order_id,
    razorpayPaymentId: input.razorpay_payment_id,
    signature: input.razorpay_signature,
  });
  if (!valid) {
    await execute(
      `UPDATE payments SET status = 'failed', error_description = 'Signature verification failed'
       WHERE razorpay_order_id = ?`,
      [input.razorpay_order_id],
    );
    throw ApiError.badRequest('We could not verify this payment. No money has been taken.');
  }

  const payment = await queryOne<PaymentRow>(
    'SELECT * FROM payments WHERE razorpay_order_id = ? ORDER BY id DESC LIMIT 1',
    [input.razorpay_order_id],
  );
  if (!payment) throw ApiError.notFound('We could not match this payment to an order');

  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [payment.order_id]);
  if (!order) throw ApiError.notFound('Order not found');

  // Confirm the real state with Razorpay rather than trusting the browser.
  let gatewayMethod: string | null = null;
  try {
    const remote = await fetchPayment(input.razorpay_payment_id);
    gatewayMethod = (remote.method as string) ?? null;
    const gatewayStatus = String(remote.status);
    const paidAmount = fromPaise(Number(remote.amount));

    if (Math.abs(paidAmount - Number(order.grand_total)) > 0.5) {
      throw ApiError.badRequest('The amount paid does not match the order total. Please contact support.');
    }
    if (!['captured', 'authorized'].includes(gatewayStatus)) {
      throw ApiError.badRequest(`Payment is in "${gatewayStatus}" state and cannot be accepted yet.`);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // A network hiccup talking to Razorpay — the signature already proved authenticity.
    console.warn('[razorpay] could not fetch payment for cross-check:', error);
  }

  await execute(
    `UPDATE payments
       SET razorpay_payment_id = ?, razorpay_signature = ?, status = 'captured', method = ?
     WHERE id = ?`,
    [input.razorpay_payment_id, input.razorpay_signature, gatewayMethod, payment.id],
  );

  await execute("UPDATE orders SET payment_status = 'paid' WHERE id = ?", [order.id]);
  await confirmOrder(order.id, { method: 'razorpay', markPaid: true });

  return getOrder(order.id, { userId: order.user_id ?? undefined });
}

export async function recordFailure(input: {
  razorpay_order_id: string;
  code?: string;
  description?: string;
}) {
  const payment = await queryOne<PaymentRow>(
    'SELECT * FROM payments WHERE razorpay_order_id = ? ORDER BY id DESC LIMIT 1',
    [input.razorpay_order_id],
  );
  if (!payment) return;

  await execute(
    `UPDATE payments SET status = 'failed', error_code = ?, error_description = ? WHERE id = ?`,
    [input.code ?? null, input.description ?? 'Payment was not completed', payment.id],
  );
  await execute(
    "UPDATE orders SET payment_status = 'failed' WHERE id = ? AND payment_status = 'pending'",
    [payment.order_id],
  );

  const order = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [payment.order_id]);
  if (order) {
    await notify({
      audience: 'admin',
      type: 'order.payment_failed',
      title: `Payment failed for ${order.order_number}`,
      message: input.description || 'The shopper did not complete the payment.',
      orderId: order.id,
      link: `/orders/${order.id}`,
    });
  }
}

/* ------------------------------- webhook ------------------------------- */

interface WebhookPaymentEntity {
  id: string;
  order_id?: string;
  amount?: number;
  method?: string;
  error_code?: string;
  error_description?: string;
}

/** Razorpay retries webhooks, so every branch here must be idempotent. */
export async function handleWebhookEvent(event: string, payload: Record<string, unknown>) {
  const paymentEntity = (payload?.payment as { entity?: WebhookPaymentEntity } | undefined)?.entity;

  switch (event) {
    case 'payment.captured':
    case 'payment.authorized': {
      if (!paymentEntity?.order_id) return;
      const payment = await queryOne<PaymentRow>(
        'SELECT * FROM payments WHERE razorpay_order_id = ? ORDER BY id DESC LIMIT 1',
        [paymentEntity.order_id],
      );
      if (!payment) return;

      await execute(
        `UPDATE payments
           SET razorpay_payment_id = COALESCE(razorpay_payment_id, ?),
               status = 'captured',
               method = COALESCE(method, ?),
               raw_response = ?
         WHERE id = ?`,
        [paymentEntity.id, paymentEntity.method ?? null, JSON.stringify(payload), payment.id],
      );
      await execute("UPDATE orders SET payment_status = 'paid' WHERE id = ?", [payment.order_id]);
      await confirmOrder(payment.order_id, { method: 'razorpay', markPaid: true });
      return;
    }

    case 'payment.failed': {
      if (!paymentEntity?.order_id) return;
      await recordFailure({
        razorpay_order_id: paymentEntity.order_id,
        code: paymentEntity.error_code,
        description: paymentEntity.error_description,
      });
      return;
    }

    case 'refund.created':
    case 'refund.processed': {
      const refund = (payload?.refund as { entity?: { id: string; payment_id: string; amount: number } })
        ?.entity;
      if (!refund?.payment_id) return;

      await execute(
        `UPDATE payments SET status = 'refunded', refund_id = ?, refund_amount = ?
         WHERE razorpay_payment_id = ?`,
        [refund.id, fromPaise(Number(refund.amount)), refund.payment_id],
      );
      const payment = await queryOne<PaymentRow>(
        'SELECT * FROM payments WHERE razorpay_payment_id = ? LIMIT 1',
        [refund.payment_id],
      );
      if (payment) {
        await execute("UPDATE orders SET payment_status = 'refunded' WHERE id = ?", [payment.order_id]);
      }
      return;
    }

    default:
      // Unhandled events are acknowledged so Razorpay stops retrying them.
      return;
  }
}

/* ------------------------------- refunds ------------------------------- */

export async function refundOrder(orderId: number, amount?: number) {
  const payment = await queryOne<PaymentRow>(
    `SELECT * FROM payments
     WHERE order_id = ? AND status = 'captured' AND razorpay_payment_id IS NOT NULL
     ORDER BY id DESC LIMIT 1`,
    [orderId],
  );
  if (!payment?.razorpay_payment_id) {
    throw ApiError.badRequest('There is no captured online payment on this order to refund');
  }

  const refund = await refundPayment(payment.razorpay_payment_id, amount);
  const refunded = fromPaise(Number(refund.amount));

  await execute(`UPDATE payments SET status = 'refunded', refund_id = ?, refund_amount = ? WHERE id = ?`, [
    refund.id,
    refunded,
    payment.id,
  ]);
  await execute('UPDATE orders SET payment_status = ? WHERE id = ?', [
    refunded >= Number(payment.amount) ? 'refunded' : 'partially_refunded',
    orderId,
  ]);

  return { refundId: refund.id, amount: refunded };
}
