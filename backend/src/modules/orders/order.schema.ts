import { z } from 'zod';
import { addressInputSchema } from '../auth/auth.schema';

export const ORDER_STATUS_VALUES = [
  'pending',
  'confirmed',
  'processing',
  'printing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
  'refunded',
] as const;

export const checkoutSchema = z
  .object({
    addressId: z.coerce.number().int().positive().optional(),
    /** Supply a brand new address instead of picking a saved one. */
    address: addressInputSchema.optional(),
    paymentMethod: z.enum(['razorpay', 'cod']).default('razorpay'),
    couponCode: z.string().trim().max(40).optional().or(z.literal('')),
    customerNote: z.string().trim().max(500).optional().or(z.literal('')),
    /** Guest cart key, so items added before signing in are included. */
    cartSessionId: z.string().uuid().optional(),
  })
  .refine((data) => data.addressId || data.address, {
    message: 'Choose a delivery address',
    path: ['addressId'],
  });

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(4),
  razorpay_payment_id: z.string().min(4),
  razorpay_signature: z.string().min(10),
});

export const paymentFailedSchema = z.object({
  razorpay_order_id: z.string().min(4),
  code: z.string().max(80).optional(),
  description: z.string().max(400).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Tell us why so we can improve').max(300),
});

export const orderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().max(200).optional(),
  paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded', 'partially_refunded']).optional(),
  paymentMethod: z.enum(['razorpay', 'cod']).optional(),
  /** Convenience buckets used by the admin order tabs. */
  bucket: z.enum(['all', 'new', 'active', 'completed', 'cancelled', 'unpaid']).optional(),
  from: z.string().trim().max(30).optional(),
  to: z.string().trim().max(30).optional(),
  hasInvoice: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'oldest', 'total_desc', 'total_asc']).default('newest'),
});

export const updateStatusSchema = z.object({
  status: z.enum(ORDER_STATUS_VALUES),
  message: z.string().trim().max(400).optional(),
  location: z.string().trim().max(160).optional(),
  notifyCustomer: z.boolean().default(true),
});

export const trackingSchema = z.object({
  courierName: z.string().trim().max(120).optional().or(z.literal('')),
  trackingNumber: z.string().trim().max(120).optional().or(z.literal('')),
  trackingUrl: z.string().trim().max(500).optional().or(z.literal('')),
  estimatedDelivery: z.string().trim().max(30).optional().or(z.literal('')),
  /** Moves the order to `shipped` in the same request. */
  markShipped: z.boolean().default(false),
});

export const adminNoteSchema = z.object({
  adminNote: z.string().trim().max(500),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type OrderQuery = z.infer<typeof orderQuerySchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type TrackingInput = z.infer<typeof trackingSchema>;
