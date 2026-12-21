import { RowDataPacket } from 'mysql2';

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

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
export type PaymentMethod = 'razorpay' | 'cod';

export interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  role: 'user' | 'admin' | 'staff';
  avatar_url: string | null;
  is_active: number;
  created_at: Date;
  updated_at: Date;
}

export interface AddressRow extends RowDataPacket {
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
  created_at: Date;
}

export interface ProductRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  description: string | null;
  category_id: number | null;
  base_price: number;
  sale_price: number | null;
  gender: 'men' | 'women' | 'unisex' | 'kids';
  fabric: string | null;
  fit: string | null;
  sleeve: string | null;
  neck: string | null;
  gsm: number | null;
  print_area_front: unknown;
  print_area_back: unknown;
  is_customizable: number;
  is_active: number;
  is_featured: number;
  rating: number;
  review_count: number;
  sold_count: number;
  meta_title: string | null;
  meta_description: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DesignRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  image_url: string;
  thumbnail_url: string | null;
  tags: string | null;
  price: number;
  is_premium: number;
  is_active: number;
  usage_count: number;
  source: 'library' | 'user_upload';
  uploaded_by: number | null;
  created_at: Date;
}

export interface OrderRow extends RowDataPacket {
  id: number;
  order_number: string;
  user_id: number | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  discount_total: number;
  shipping_fee: number;
  tax_total: number;
  grand_total: number;
  currency: string;
  coupon_code: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  ship_full_name: string;
  ship_phone: string;
  ship_line1: string;
  ship_line2: string | null;
  ship_landmark: string | null;
  ship_city: string;
  ship_state: string;
  ship_pincode: string;
  ship_country: string;
  customer_note: string | null;
  admin_note: string | null;
  invoice_number: string | null;
  invoice_path: string | null;
  invoice_generated_at: Date | null;
  courier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  estimated_delivery: Date | null;
  placed_at: Date;
  confirmed_at: Date | null;
  shipped_at: Date | null;
  delivered_at: Date | null;
  cancelled_at: Date | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * One layer the shopper placed on the t-shirt canvas.
 * Geometry is stored as a percentage of the print area so the same design
 * renders identically on a 300px thumbnail and on a 4000px print file.
 */
export interface DesignLayer {
  id: string;
  type: 'image' | 'text';
  side: 'front' | 'back';
  /** Centre point, 0-100 % of the print area. */
  x: number;
  y: number;
  /** Size, % of the print area. */
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  flipX?: boolean;
  flipY?: boolean;
  // image layers
  designId?: number | null;
  src?: string;
  // text layers
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  color?: string;
  align?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  curve?: number;
}

export interface PrintArea {
  x: number;
  y: number;
  width: number;
  height: number;
}
