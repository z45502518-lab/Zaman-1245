
export interface Product {
  id: string;
  name: string;
  price: number; // Selling Price PER BASE UNIT (e.g. per Tablet)
  costPrice: number; // Cost Price PER BASE UNIT
  category: string;
  stock: number; // Total Stock in BASE UNITS
  maxStock: number; // For progress bar calculation
  profitMargin?: number; // Target profit margin percentage
  packSize?: number; // The standard pack size for this item (e.g. 10 or 14)
  createdAt?: string; // Timestamp for when the product was added
  allowLooseSale?: boolean; // Can this be sold as single units?
  allowPackSale?: boolean; // Can this be sold as whole packs?
}

export interface CartItem extends Product {
  qty: number;
  notes?: string;
  // Flexible Selling Fields
  saleType: 'unit' | 'pack'; // Are we selling loose units or whole packs?
  manualPrice?: number; // Override rate per sale unit (e.g. price for the whole pack)
  manualCost?: number; // Override cost per sale unit (for specific sale profit calc)
  itemDiscount?: number; // Flat discount on this line item
  itemTax?: number; // Tax value (either flat amount or percentage)
  itemTaxType?: 'percent' | 'flat';
}

export type PaymentMethod = 'cash' | 'jazzcash' | 'bank' | 'credit';

export interface PaymentRecord {
  id: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  balanceSnapshot?: {
    previousPending: number;
    newPending: number;
  };
}

export interface Order {
  id: string; // Now sequential (e.g., "1001")
  customerName?: string; // Explicit customer identification
  items: CartItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxRate?: number; // Tax Percentage
  tax: number;
  total: number;
  date: string;
  status: 'completed' | 'refunded' | 'pending' | 'partial';
  paymentMethod: PaymentMethod;
  amountPaid: number; // Cumulative amount paid
  paymentHistory?: PaymentRecord[]; // Log of all payments
  change?: number;
  notes?: string;
}

export interface Purchase {
  id: string;
  invoiceId?: string; // ID to group items into one bill
  productId: string;
  productName: string;
  
  // Normalized Data (What the system uses)
  quantity: number; // Total Base Units (Tablets)
  costPrice: number; // Calculated Cost Per Unit
  totalCost: number; // Total Cash Paid (Includes Tax)
  taxAmount?: number; // Fixed Sales Tax Amount (PKR) for this line
  
  // Audit Data (How it was entered)
  inputQuantity: number; // e.g., 5 (Packs)
  packSize?: number; // e.g. 10 
  salePrice?: number; // The selling price set at purchase time
  
  date: string;
  supplier?: string;
  paymentMethod?: 'cash' | 'jazzcash' | 'bank'; // New field for tracking source
}

export interface LedgerEntry {
  id: string;
  description: string;
  amount: number;
  type: 'credit' | 'debit';
  account: 'cash' | 'jazzcash' | 'bank';
  status: 'cleared' | 'pending';
  date: string;
  orderId?: string; // Link to order
  paymentId?: string; // Link to specific payment record within an order
}

export interface NotebookEntry {
  id: string;
  person_name: string;
  amount: number;
  date: string;
  note?: string;
}

export interface User {
  id: string;
  name: string;
  role: 'admin' | 'staff';
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type View = 'dashboard' | 'pos' | 'history' | 'settings' | 'login' | 'inventory' | 'purchases' | 'ledger' | 'reports' | 'notebook' | 'customers';
