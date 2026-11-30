export interface Category {
  id: number;
  slug: string;
  name: string;
  name_bn: string;
  description: string;
  sort_order: number;
  is_active: number;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductFaq {
  q: string;
  a: string;
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  name_bn: string;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  price: number;
  compare_price: number | null;
  stock: number;
  sku: string;
  unit: string;
  short_desc: string;
  description: string;
  image_url: string;
  gallery: string[];
  variants: string[];
  specs: ProductSpec[];
  benefits: string[];
  faqs: ProductFaq[];
  is_featured: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface Banner {
  id: number;
  title: string;
  title_bn: string;
  subtitle: string;
  subtitle_bn: string;
  cta_text: string;
  cta_category: string;
  image_url: string;
  kicker_text: string;
  is_active: number;
  sort_order: number;
}

export interface Coupon {
  id: number;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order: number;
  max_uses: number;
  used_count: number;
  is_active: number;
  expires_at: string | null;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'cod' | 'bkash' | 'nagad' | 'rocket';

// `dhaka` is retained for historical order rows; new orders use `khulna`.
export type DeliveryZone = 'khulna' | 'outside' | 'dhaka';

export interface OrderItem {
  product_id: number;
  name: string;
  name_bn: string;
  sku: string;
  variant: string;
  price: number;
  quantity: number;
  image_url: string;
}

export interface Order {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  division: string;
  district: string;
  address: string;
  delivery_zone: DeliveryZone;
  payment_method: PaymentMethod;
  payment_trx_id: string;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  coupon_code: string;
  total: number;
  status: OrderStatus;
  notes: string;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
  tracking_token?: string;
}

export interface OrderTracking {
  order_number: string;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
}

export interface StoreSettings {
  store_name: string;
  store_name_bn: string;
  tagline: string;
  announcement_text: string;
  announcement_active: string;
  helpline_phone: string;
  support_email: string;
  office_address: string;
  dhaka_delivery_fee: string;
  outside_delivery_fee: string;
  free_delivery_min: string;
  bkash_number: string;
  nagad_number: string;
  rocket_number: string;
  cod_enabled: string;
}

export interface CartItem {
  product: Product;
  variant: string;
  quantity: number;
}

export interface AdminStats {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  activeProducts: number;
  lowStockProducts: number;
  totalCategories: number;
  revenueByCategory: { name: string; revenue: number; count: number }[];
  recentOrders: Order[];
}
