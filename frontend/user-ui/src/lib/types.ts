/** Mirrors the DTOs returned by the backend. */

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'printing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'refunded';

export type PaymentMethod = 'razorpay' | 'cod';

export interface PrintArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One piece of artwork or text placed on the tee. All units are % of the print area. */
export interface DesignLayer {
  id: string;
  type: 'image' | 'text';
  side: 'front' | 'back';
  /** Centre point of the layer. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  flipX?: boolean;
  flipY?: boolean;
  designId?: number | null;
  src?: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  color?: string;
  align?: 'left' | 'center' | 'right';
  letterSpacing?: number;
}

export interface ProductColor {
  id: number;
  colorName: string;
  colorHex: string;
  frontImage: string | null;
  backImage: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductVariant {
  id: number;
  colorId: number | null;
  size: string;
  sku: string | null;
  additionalPrice: number;
  stock: number;
  isActive: boolean;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  description: string | null;
  categoryId: number | null;
  categoryName: string | null;
  basePrice: number;
  salePrice: number | null;
  effectivePrice: number;
  discountPercent: number;
  gender: string;
  fabric: string | null;
  fit: string | null;
  sleeve: string | null;
  neck: string | null;
  gsm: number | null;
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
  isCustomizable: boolean;
  isActive: boolean;
  isFeatured: boolean;
  rating: number;
  reviewCount: number;
  soldCount: number;
  totalStock: number;
  primaryImage: string | null;
  colors: ProductColor[];
  variants: ProductVariant[];
  images: Array<{ id: number; colorId: number | null; imageUrl: string; altText: string | null; isPrimary: boolean }>;
  sizes: string[];
  createdAt: string;
}

export interface Template {
  id: number;
  name: string;
  slug: string;
  productId: number;
  productName: string;
  productSlug: string;
  colorId: number | null;
  colorName: string | null;
  colorHex: string | null;
  mockupFront: string | null;
  mockupBack: string | null;
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
  layers: DesignLayer[];
  previewFront: string | null;
  previewBack: string | null;
  basePrice: number;
  extraPrice: number;
  price: number;
  compareAtPrice: number | null;
  tags: string[];
  isCustomizable: boolean;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface Design {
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
}

export interface DesignCategory {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  imageUrl: string | null;
  designCount: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  productCount: number;
}

export interface Customization {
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
  createdAt: string;
}

export interface OrderTotals {
  subtotal: number;
  discountTotal: number;
  shippingFee: number;
  taxTotal: number;
  codFee: number;
  grandTotal: number;
  freeShippingThreshold: number;
  amountToFreeShipping: number;
  taxPercent: number;
  couponCode: string | null;
  couponMessage: string | null;
}

export interface CartItem {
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
  /** Lets the cart redraw the exact design rather than relying on a snapshot. */
  layers: DesignLayer[];
  printAreaFront: PrintArea;
  printAreaBack: PrintArea;
  mockupFront: string | null;
  mockupBack: string | null;
  inStock: boolean;
  availableStock: number;
  isActive: boolean;
}

export interface Cart {
  id: number;
  items: CartItem[];
  itemCount: number;
  totals: OrderTotals;
}

export interface Address {
  id: number;
  user_id: number;
  label: string;
  full_name: string;
  phone: string;
  alternate_phone: string | null;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  is_default: number;
}

export interface AddressInput {
  label: string;
  fullName: string;
  phone: string;
  alternatePhone?: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: 'user' | 'admin' | 'staff';
  avatarUrl: string | null;
  createdAt: string;
  addresses?: Address[];
}

export interface OrderItem {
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
  at: string | null;
}

export interface Order {
  id: number;
  orderNumber: string;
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
  invoiceNumber: string | null;
  hasInvoice: boolean;
  tracking: {
    courierName: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    estimatedDelivery: string | null;
  };
  itemCount: number;
  items: OrderItem[];
  timeline: Array<{
    status: OrderStatus;
    title: string;
    message: string | null;
    location: string | null;
    createdAt: string;
  }>;
  trackingSteps: TrackingStep[];
  placedAt: string;
  deliveredAt: string | null;
  cancelReason: string | null;
  canCancel: boolean;
  razorpayOrderId: string | null;
}

export interface OrderListItem {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  statusColor: string;
  paymentStatus: string;
  paymentMethod: PaymentMethod;
  grandTotal: number;
  itemCount: number;
  preview: string | null;
  invoiceNumber: string | null;
  hasInvoice: boolean;
  trackingNumber: string | null;
  courierName: string | null;
  placedAt: string;
  deliveredAt: string | null;
}

export interface PublicTracking {
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  placedAt: string;
  estimatedDelivery: string | null;
  deliveredAt: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  itemCount: number;
  items: Array<{
    productName: string;
    size: string;
    colorName: string | null;
    quantity: number;
    preview: string | null;
  }>;
  steps: TrackingStep[];
  timeline: Array<{
    status: OrderStatus;
    title: string;
    message: string | null;
    location: string | null;
    createdAt: string;
  }>;
  shipTo: { city: string; state: string; pincode: string };
}

export interface PaymentConfig {
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
  codEnabled: boolean;
  codFee: number;
  currency: string;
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

export interface Paginated<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}
