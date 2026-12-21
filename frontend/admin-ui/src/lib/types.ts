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

export interface PrintArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesignLayer {
  id: string;
  type: 'image' | 'text';
  side: 'front' | 'back';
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

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: 'admin' | 'staff' | 'user';
  avatarUrl: string | null;
}

/* ------------------------------- catalog ------------------------------- */

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: number;
  product_count: number;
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
  soldCount: number;
  totalStock: number;
  primaryImage: string | null;
  colors: ProductColor[];
  variants: ProductVariant[];
  images: Array<{ id: number; colorId: number | null; imageUrl: string; isPrimary: boolean }>;
  sizes: string[];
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
  createdAt: string;
}

export interface DesignCategory {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  designCount: number;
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
  basePrice: number;
  extraPrice: number;
  price: number;
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
}

/* -------------------------------- orders ------------------------------- */

export interface OrderListItem {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  statusColor: string;
  paymentStatus: string;
  paymentMethod: 'razorpay' | 'cod';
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
  placedAt: string;
  deliveredAt: string | null;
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
  userId: number | null;
  status: OrderStatus;
  statusLabel: string;
  statusColor: string;
  paymentStatus: string;
  paymentMethod: 'razorpay' | 'cod';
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
  invoiceGeneratedAt: string | null;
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
    changedBy: string | null;
  }>;
  trackingSteps: TrackingStep[];
  placedAt: string;
  confirmedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelReason: string | null;
  canCancel: boolean;
  nextStatuses: OrderStatus[];
}

export interface OrderStatusMeta {
  value: OrderStatus;
  label: string;
  customerTitle: string;
  description: string;
  color: string;
  next: OrderStatus[];
}

export interface OrderCounts {
  all: number;
  new: number;
  active: number;
  completed: number;
  cancelled: number;
  unpaid: number;
}

/* ------------------------------ dashboard ------------------------------ */

export interface DashboardStats {
  range: string;
  revenue: number;
  orders: number;
  unitsSold: number;
  averageOrderValue: number;
  uniqueCustomers: number;
  revenueChange: number;
  ordersChange: number;
  comparedToPrevious: boolean;
  statusBreakdown: Array<{ status: string; count: number; value: number }>;
  catalog: { products: number; designs: number; templates: number; customers: number };
  actionQueue: {
    newOrders: number;
    awaitingPayment: number;
    readyToShip: number;
    invoicesPending: number;
  };
  lowStock: Array<{
    variantId: number;
    productName: string;
    size: string;
    colorName: string | null;
    stock: number;
  }>;
}

export interface DashboardPayload {
  stats: DashboardStats;
  series: Array<{ date: string; revenue: number; orders: number }>;
  topProducts: Array<{ id: number; name: string; units: number; revenue: number; image: string | null }>;
  topDesigns: Array<{ id: number; name: string; image: string | null; usageCount: number }>;
  recentOrders: Array<{
    id: number;
    orderNumber: string;
    customerName: string;
    grandTotal: number;
    status: string;
    paymentStatus: string;
    placedAt: string;
  }>;
  workQueue: Array<{
    id: number;
    orderNumber: string;
    customerName: string;
    status: string;
    grandTotal: number;
    placedAt: string;
    hasInvoice: boolean;
  }>;
}

/* --------------------------- misc admin data --------------------------- */

export interface AdminNotification {
  id: number;
  type: string;
  title: string;
  message: string | null;
  orderId: number | null;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface Customer {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  joinedAt: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
}

export interface Coupon {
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
  starts_at: string | null;
  expires_at: string | null;
  is_active: number;
}

export interface UploadedFile {
  path: string;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
}
