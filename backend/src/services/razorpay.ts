import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { toPaise } from '../utils/helpers';

let client: Razorpay | null = null;

export function razorpayClient(): Razorpay {
  if (!env.razorpay.enabled) {
    throw ApiError.badRequest(
      'Online payments are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to backend/.env.',
    );
  }
  if (!client) {
    client = new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret });
  }
  return client;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export async function createRazorpayOrder(params: {
  amount: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  const order = await razorpayClient().orders.create({
    amount: toPaise(params.amount),
    currency: env.currency,
    // Razorpay caps the receipt field at 40 characters.
    receipt: params.receipt.slice(0, 40),
    payment_capture: true,
    notes: params.notes,
  });

  return {
    id: order.id,
    amount: Number(order.amount),
    currency: order.currency,
    receipt: String(order.receipt ?? params.receipt),
    status: order.status,
  };
}

function timingSafeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

/** HMAC check for the handler callback: sha256(order_id|payment_id, key_secret). */
export function verifyPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  signature: string;
}): boolean {
  if (!env.razorpay.keySecret) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');
  return timingSafeEqual(expected, params.signature);
}

/** HMAC check for webhooks: sha256(raw request body, webhook_secret). */
export function verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
  if (!env.razorpay.webhookSecret) return false;
  const expected = crypto.createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  return timingSafeEqual(expected, signature);
}

export async function fetchPayment(paymentId: string) {
  return razorpayClient().payments.fetch(paymentId);
}

export async function refundPayment(paymentId: string, amount?: number) {
  return razorpayClient().payments.refund(paymentId, {
    ...(amount ? { amount: toPaise(amount) } : {}),
    speed: 'normal',
  });
}
