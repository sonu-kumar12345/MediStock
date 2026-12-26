export type ColorMode = 'light' | 'dark' | 'system';
export type UserRole = 'admin' | 'staff';
export type ExpiryStatus = 'safe' | 'near_expiry' | 'expired';
export type BatchStatus = 'active' | 'quarantined' | 'depleted';

export interface ShopProfile {
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  shop_gst: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_url?: string | null;
  color_mode?: ColorMode;
  shop_name?: string;
  shop_address?: string;
  shop_phone?: string;
  shop_gst?: string;
  last_login_at?: string | null;
  created_at?: string;
}

export interface AppSettings {
  id: number;
  near_expiry_days: number;
  critical_expiry_days: number;
  email_alerts_enabled: boolean;
  sms_alerts_enabled: boolean;
  alert_email_recipient: string;
  alert_sms_recipient: string;
}

export interface Supplier {
  id: string;
  company_name: string;
  contact_person: string;
  phone_number: string;
  email_address: string;
  address: string;
  notes?: string;
  batch_count?: number;
  total_units_remaining?: number;
}

export interface Medicine {
  id: string;
  generic_name: string;
  brand_name: string;
  category: string;
  manufacturer: string;
  dosage_form: string;
  strength: string;
  unit_price: number;
  min_stock_threshold: number;
  barcode?: string | null;
  total_quantity: number;
  valid_quantity: number;
  batch_count: number;
  expired_batch_count: number;
  near_expiry_batch_count: number;
  is_low_stock: boolean;
  next_fefo_expiry?: string | null;
  next_fefo_batch?: string | null;
}

export interface MedicineBatch {
  id: string;
  medicine_id: string;
  supplier_id?: string | null;
  batch_number: string;
  barcode_qr?: string | null;
  quantity_received: number;
  quantity_remaining: number;
  manufacturing_date: string;
  expiry_date: string;
  status: BatchStatus;
  purchase_price: number;
  notes?: string;
  medicine_name: string;
  brand_name?: string;
  category: string;
  strength?: string;
  supplier_name?: string;
  days_to_expiry: number;
  expiry_status: ExpiryStatus;
  is_critical: boolean;
  recommended_action: string;
}

export interface StockTransaction {
  id: string;
  transaction_type: 'stock_in' | 'stock_out' | 'quarantine' | 'disposal' | 'adjustment';
  medicine_id: string;
  batch_id: string;
  quantity: number;
  recipient_or_department: string;
  reference_note: string;
  performed_by?: string | null;
  performed_by_name?: string;
  medicine_name: string;
  batch_number: string;
  created_at: string;
}

export interface AlertNotification {
  id: string;
  alert_type: 'expired' | 'near_expiry' | 'low_stock' | 'quarantine';
  medicine_id: string;
  batch_id?: string | null;
  severity: 'critical' | 'warning';
  channel: 'in_app' | 'email_sim' | 'sms_sim';
  recipient: string;
  message: string;
  delivery_status: 'logged' | 'sent_simulated';
  is_resolved: boolean;
  medicine_name: string;
  batch_number: string;
  created_at: string;
}

export interface ReportLog {
  id: string;
  report_type: 'expiry' | 'stock' | 'low_stock' | 'fefo' | 'transactions';
  file_format: 'pdf' | 'csv';
  filters_json: Record<string, unknown>;
  created_at: string;
}

export interface DashboardData {
  thresholds: {
    near_expiry_days: number;
    critical_expiry_days: number;
  };
  kpis: {
    total_medicines: number;
    total_batches: number;
    total_valid_units: number;
    expired_batches: number;
    near_expiry_batches: number;
    safe_batches: number;
    low_stock_medicines: number;
    open_alerts: number;
    safe_percentage: number;
  };
  stock_by_category: Array<{ category: string; quantity: number }>;
  expiry_status: Array<{ name: string; value: number; color: string }>;
  next_fefo: MedicineBatch | null;
  fefo_watchlist: MedicineBatch[];
}

export interface FefoAllocationLine {
  batch_id: string;
  batch_number: string;
  expiry_date: string;
  quantity_deducted: number;
  quantity_after: number;
  new_status: BatchStatus;
}

export interface FefoPreviewResponse {
  medicine_id: string;
  medicine_name: string;
  requested_quantity: number;
  available_valid_stock: number;
  remaining_after_dispense: number;
  will_trigger_low_stock: boolean;
  allocations: FefoAllocationLine[];
}

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';

export interface InvoiceItem {
  id?: string;
  invoice_id?: string;
  medicine_id: string;
  medicine_name: string;
  brand_name: string;
  strength: string;
  barcode?: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  batch_allocations: Array<{
    batch_id: string;
    batch_number: string;
    expiry_date: string;
    quantity_deducted: number;
    quantity_after: number;
  }>;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  customer_phone: string;
  payment_method: PaymentMethod;
  payment_status: 'paid' | 'cancelled';
  subtotal: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  notes: string;
  cashier_name?: string;
  created_by?: string | null;
  created_at: string;
  items: InvoiceItem[];
}

export interface CompleteSalePayload {
  items: Array<{ medicine_id: string; quantity: number }>;
  customer_name?: string;
  customer_phone?: string;
  payment_method: PaymentMethod;
  discount_amount?: number;
  tax_rate?: number;
  notes?: string;
}
