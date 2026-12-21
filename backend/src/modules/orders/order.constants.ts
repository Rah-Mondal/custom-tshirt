import { OrderStatus } from '../../types/models';

export interface StatusMeta {
  value: OrderStatus;
  /** What the admin panel calls it. */
  label: string;
  /** What the customer's tracking timeline calls it. */
  customerTitle: string;
  description: string;
  /** Where the order can legally move next. */
  next: OrderStatus[];
  color: string;
  isTerminal: boolean;
}

export const ORDER_STATUSES: Record<OrderStatus, StatusMeta> = {
  pending: {
    value: 'pending',
    label: 'Awaiting payment',
    customerTitle: 'Order placed',
    description: 'We have your order and are waiting for the payment to clear.',
    next: ['confirmed', 'cancelled'],
    color: '#B45309',
    isTerminal: false,
  },
  confirmed: {
    value: 'confirmed',
    label: 'New order',
    customerTitle: 'Order confirmed',
    description: 'Payment received. Your order is queued for production.',
    next: ['processing', 'printing', 'cancelled'],
    color: '#1D4ED8',
    isTerminal: false,
  },
  processing: {
    value: 'processing',
    label: 'Processing',
    customerTitle: 'Preparing your order',
    description: 'We are picking the blank t-shirt and checking the artwork.',
    next: ['printing', 'packed', 'cancelled'],
    color: '#6D28D9',
    isTerminal: false,
  },
  printing: {
    value: 'printing',
    label: 'In print',
    customerTitle: 'Printing your design',
    description: 'Your artwork is on the press right now.',
    next: ['packed', 'cancelled'],
    color: '#9333EA',
    isTerminal: false,
  },
  packed: {
    value: 'packed',
    label: 'Packed',
    customerTitle: 'Packed and labelled',
    description: 'Your order is boxed, labelled and ready for pickup.',
    next: ['shipped', 'cancelled'],
    color: '#0F766E',
    isTerminal: false,
  },
  shipped: {
    value: 'shipped',
    label: 'Shipped',
    customerTitle: 'Handed to the courier',
    description: 'Your parcel is on its way.',
    next: ['out_for_delivery', 'delivered', 'returned'],
    color: '#0891B2',
    isTerminal: false,
  },
  out_for_delivery: {
    value: 'out_for_delivery',
    label: 'Out for delivery',
    customerTitle: 'Out for delivery',
    description: 'The delivery agent has your parcel and will reach you today.',
    next: ['delivered', 'returned'],
    color: '#EA580C',
    isTerminal: false,
  },
  delivered: {
    value: 'delivered',
    label: 'Delivered',
    customerTitle: 'Delivered',
    description: 'Your order has been delivered. Enjoy your tee!',
    next: ['returned'],
    color: '#15803D',
    isTerminal: true,
  },
  cancelled: {
    value: 'cancelled',
    label: 'Cancelled',
    customerTitle: 'Order cancelled',
    description: 'This order was cancelled.',
    next: ['refunded'],
    color: '#B91C1C',
    isTerminal: true,
  },
  returned: {
    value: 'returned',
    label: 'Returned',
    customerTitle: 'Returned',
    description: 'The parcel came back to us.',
    next: ['refunded'],
    color: '#7C2D12',
    isTerminal: true,
  },
  refunded: {
    value: 'refunded',
    label: 'Refunded',
    customerTitle: 'Refunded',
    description: 'Your money has been sent back to the original payment method.',
    next: [],
    color: '#475569',
    isTerminal: true,
  },
};

export const ORDER_STATUS_LIST = Object.values(ORDER_STATUSES);

/** The steps shown on the storefront tracking stepper, in order. */
export const TRACKING_FLOW: OrderStatus[] = [
  'confirmed',
  'processing',
  'printing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return ORDER_STATUSES[from]?.next.includes(to) ?? false;
}

/** Buckets behind the admin order-list tabs. */
export const NEW_ORDER_STATUSES: OrderStatus[] = ['confirmed'];
export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  'confirmed',
  'processing',
  'printing',
  'packed',
  'shipped',
  'out_for_delivery',
];
export const COMPLETED_ORDER_STATUSES: OrderStatus[] = ['delivered'];
export const CANCELLED_ORDER_STATUSES: OrderStatus[] = ['cancelled', 'returned', 'refunded'];
