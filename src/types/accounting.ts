export type MenuCategory = 'live' | 'grill' | 'stirfry' | 'soup_drink';

export type PricingMode = 'fixed' | 'weight';

export type PaymentMethod = 'cash' | 'linepay' | 'jkopay' | 'transfer';

export type PurchasePaymentStatus = 'cash_paid' | 'transfer_paid' | 'credit_unpaid';

export type SpoilageReason = 'dead_live' | 'thaw_shrink' | 'burnt_waste' | 'staff_meal';

export type ExpenseCategory =
  | 'stall_rent'
  | 'ice_packaging'
  | 'gas_charcoal'
  | 'seasoning'
  | 'staff_wage'
  | 'utilities'
  | 'other';

export interface SeafoodItem {
  id: string;
  name: string;
  category: MenuCategory;
  pricingMode: PricingMode;
  /** 販售單位：如 份、盤、隻、台兩、台斤 */
  unit: string;
  /** 預設售價（秤重品項則為每單位時價） */
  price: number;
  /** 預估/加權單位進貨成本 */
  costPerUnit: number;
  /** 目前庫存數量（對應 unit 或進貨單位） */
  stock: number;
  /** 低庫存提醒閾值 */
  lowStockThreshold: number;
  /** 是否上架販售 */
  active: boolean;
  /** 標籤顏色或圖示提示 */
  emoji: string;
}

export interface OrderLineItem {
  id: string;
  itemId: string;
  name: string;
  pricingMode: PricingMode;
  unit: string;
  /** 份數（固定品項為數量；秤重品項通常為 1 份，weight 為實際重量） */
  quantity: number;
  /** 秤重重量（固定品項為 undefined 或等同 quantity） */
  weight?: number;
  /** 實際銷售單價（秤重品項可依時價調整） */
  unitPrice: number;
  /** 成本快照（用於計算該筆訂單毛利） */
  unitCost: number;
  /** 小計金額 */
  subtotal: number;
  /** 料理方式或口味備註 */
  note?: string;
}

export interface SaleOrder {
  id: string;
  /** 訂單流水號，例如 #NM-001 */
  orderNo: string;
  /** 營業日期 YYYY-MM-DD */
  businessDate: string;
  /** 建立時間 ISO string */
  createdAt: string;
  /** 桌號或外帶，如 '內用 3 桌' / '外帶' */
  tableLabel: string;
  items: OrderLineItem[];
  /** 折讓/抹零金額（正數代表折扣減免） */
  discount: number;
  /** 應收總額 */
  totalAmount: number;
  /** 總成本快照 */
  totalCost: number;
  /** 付款狀態 */
  status: 'open' | 'paid' | 'void';
  paymentMethod?: PaymentMethod;
  /** 現金實收（用於找零紀錄） */
  cashReceived?: number;
  /** 結帳時間 */
  paidAt?: string;
}

export interface PurchaseRecord {
  id: string;
  businessDate: string;
  createdAt: string;
  itemId: string;
  itemName: string;
  supplier: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  paymentStatus: PurchasePaymentStatus;
  paidDate?: string;
  note?: string;
}

export interface SpoilageRecord {
  id: string;
  businessDate: string;
  createdAt: string;
  itemId: string;
  itemName: string;
  quantity: number;
  unit: string;
  estimatedLoss: number;
  reason: SpoilageReason;
  note?: string;
}

export interface ExpenseRecord {
  id: string;
  businessDate: string;
  createdAt: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  /** 是否從收銀現金盒直接支出（會扣減日結應有現金） */
  paidFromCashDrawer: boolean;
  note?: string;
}

export interface DailyClosingRecord {
  id: string;
  businessDate: string;
  closedAt: string;
  openingFloat: number;
  totalRevenue: number;
  cashRevenue: number;
  linePayRevenue: number;
  jkoPayRevenue: number;
  transferRevenue: number;
  cashPurchases: number;
  cashExpenses: number;
  expectedCash: number;
  actualCash: number;
  cashVariance: number;
  orderCount: number;
  note?: string;
}

export interface AccountingState {
  stallName: string;
  defaultOpeningFloat: number;
  menuItems: SeafoodItem[];
  orders: SaleOrder[];
  purchases: PurchaseRecord[];
  spoilages: SpoilageRecord[];
  expenses: ExpenseRecord[];
  closings: DailyClosingRecord[];
}
