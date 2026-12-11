import {
  AccountingState,
  DailyClosingRecord,
  ExpenseCategory,
  OrderLineItem,
  PaymentMethod,
  PurchasePaymentStatus,
  SaleOrder,
  SeafoodItem,
  SpoilageReason,
} from '../types/accounting';

export const CATEGORY_LABELS: Record<SeafoodItem['category'], string> = {
  live: '現撈活體 / 秤重',
  grill: '炭烤海味',
  stirfry: '熱炒快炒',
  soup_drink: '鮮湯 / 飲品',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: '現金',
  linepay: 'LINE Pay',
  jkopay: '街口支付',
  transfer: '台灣 Pay / 轉帳',
};

export const PURCHASE_PAYMENT_LABELS: Record<PurchasePaymentStatus, string> = {
  cash_paid: '現金現結',
  transfer_paid: '匯款已付',
  credit_unpaid: '月結賒帳 (未付)',
};

export const SPOILAGE_REASON_LABELS: Record<SpoilageReason, string> = {
  dead_live: '活體死亡',
  thaw_shrink: '退冰縮水 / 折損',
  burnt_waste: '料理失誤 / 報廢',
  staff_meal: '員工餐 / 試吃',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  stall_rent: '攤位租金',
  ice_packaging: '碎冰 / 耗材包材',
  gas_charcoal: '瓦斯 / 木炭',
  seasoning: '調味 / 辛香料',
  staff_wage: '店員 / 工讀薪資',
  utilities: '水電 / 清潔費',
  other: '其他雜支',
};

export function formatCurrency(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${Math.abs(rounded).toLocaleString('zh-TW')}`;
}

export function getLocalBusinessDate(date = new Date()): string {
  // 夜市跨午夜營業時，若未跨日仍以當天為準；此處取本地 YYYY-MM-DD
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalBusinessDate(dt);
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * 計算單筆訂單明細金額與成本
 */
export function computeOrderLine(
  item: SeafoodItem,
  options: {
    quantity: number;
    weight?: number;
    unitPrice?: number;
    note?: string;
  }
): OrderLineItem {
  const unitPrice = options.unitPrice ?? item.price;
  const effectiveQty =
    item.pricingMode === 'weight'
      ? Math.max(0, options.weight ?? 0)
      : Math.max(1, options.quantity);

  const subtotal = Math.round(effectiveQty * unitPrice);
  const unitCost = item.costPerUnit;

  return {
    id: generateId('line'),
    itemId: item.id,
    name: item.name,
    pricingMode: item.pricingMode,
    unit: item.unit,
    quantity: item.pricingMode === 'weight' ? 1 : Math.max(1, options.quantity),
    weight: item.pricingMode === 'weight' ? effectiveQty : undefined,
    unitPrice,
    unitCost,
    subtotal,
    note: options.note?.trim() || undefined,
  };
}

/**
 * 計算整張訂單總額與成本快照
 */
export function computeOrderTotals(items: OrderLineItem[], discount = 0): {
  grossTotal: number;
  totalAmount: number;
  totalCost: number;
} {
  const grossTotal = items.reduce((sum, line) => sum + line.subtotal, 0);
  const safeDiscount = Math.max(0, Math.min(discount, grossTotal));
  const totalAmount = Math.round(grossTotal - safeDiscount);
  const totalCost = Math.round(
    items.reduce((sum, line) => {
      const qty = line.pricingMode === 'weight' ? line.weight ?? 0 : line.quantity;
      return sum + qty * line.unitCost;
    }, 0)
  );
  return { grossTotal, totalAmount, totalCost };
}

/**
 * 進貨入庫後重新計算加權平均單位成本
 */
export function calculateWeightedUnitCost(
  currentStock: number,
  currentUnitCost: number,
  incomingQty: number,
  incomingTotalCost: number
): { newStock: number; newUnitCost: number } {
  const safeCurrentStock = Math.max(0, currentStock);
  const newStock = Number((safeCurrentStock + incomingQty).toFixed(2));
  if (newStock <= 0) {
    return { newStock: 0, newUnitCost: currentUnitCost };
  }
  const existingValue = safeCurrentStock * currentUnitCost;
  const newUnitCost = Number(((existingValue + incomingTotalCost) / newStock).toFixed(2));
  return { newStock, newUnitCost };
}

export interface DailyCashSummary {
  businessDate: string;
  paidOrderCount: number;
  openOrderCount: number;
  openOrderAmount: number;
  totalRevenue: number;
  cashRevenue: number;
  linePayRevenue: number;
  jkoPayRevenue: number;
  transferRevenue: number;
  cashPurchases: number;
  cashExpenses: number;
  expectedCash: number;
}

/**
 * 計算指定營業日的收銀與應有現金摘要
 */
export function computeDailyCashSummary(
  state: AccountingState,
  businessDate: string,
  openingFloat: number
): DailyCashSummary {
  const dayOrders = state.orders.filter((o) => o.businessDate === businessDate && o.status !== 'void');
  const paidOrders = dayOrders.filter((o) => o.status === 'paid');
  const openOrders = dayOrders.filter((o) => o.status === 'open');

  let cashRevenue = 0;
  let linePayRevenue = 0;
  let jkoPayRevenue = 0;
  let transferRevenue = 0;

  for (const order of paidOrders) {
    switch (order.paymentMethod) {
      case 'cash':
        cashRevenue += order.totalAmount;
        break;
      case 'linepay':
        linePayRevenue += order.totalAmount;
        break;
      case 'jkopay':
        jkoPayRevenue += order.totalAmount;
        break;
      case 'transfer':
        transferRevenue += order.totalAmount;
        break;
      default:
        cashRevenue += order.totalAmount;
    }
  }

  const totalRevenue = cashRevenue + linePayRevenue + jkoPayRevenue + transferRevenue;

  const cashPurchases = state.purchases
    .filter((p) => p.businessDate === businessDate && p.paymentStatus === 'cash_paid')
    .reduce((sum, p) => sum + p.totalCost, 0);

  const cashExpenses = state.expenses
    .filter((e) => e.businessDate === businessDate && e.paidFromCashDrawer)
    .reduce((sum, e) => sum + e.amount, 0);

  const expectedCash = Math.round(openingFloat + cashRevenue - cashPurchases - cashExpenses);

  return {
    businessDate,
    paidOrderCount: paidOrders.length,
    openOrderCount: openOrders.length,
    openOrderAmount: openOrders.reduce((s, o) => s + o.totalAmount, 0),
    totalRevenue,
    cashRevenue,
    linePayRevenue,
    jkoPayRevenue,
    transferRevenue,
    cashPurchases,
    cashExpenses,
    expectedCash,
  };
}

export function buildDailyClosingRecord(
  summary: DailyCashSummary,
  openingFloat: number,
  actualCash: number,
  note?: string
): DailyClosingRecord {
  const cashVariance = Math.round(actualCash - summary.expectedCash);
  return {
    id: generateId('close'),
    businessDate: summary.businessDate,
    closedAt: new Date().toISOString(),
    openingFloat,
    totalRevenue: summary.totalRevenue,
    cashRevenue: summary.cashRevenue,
    linePayRevenue: summary.linePayRevenue,
    jkoPayRevenue: summary.jkoPayRevenue,
    transferRevenue: summary.transferRevenue,
    cashPurchases: summary.cashPurchases,
    cashExpenses: summary.cashExpenses,
    expectedCash: summary.expectedCash,
    actualCash,
    cashVariance,
    orderCount: summary.paidOrderCount,
    note: note?.trim() || undefined,
  };
}

export interface ProfitAndLossSummary {
  startDate: string;
  endDate: string;
  revenue: number;
  /** 銷貨成本（依售出當下成本快照） */
  cogs: number;
  /** 實際進貨採購總額（含現金與月結） */
  totalPurchased: number;
  /** 活體死傷與報廢損耗 */
  spoilageLoss: number;
  /** 營業費用（租金、冰塊、瓦斯、薪資等） */
  operatingExpenses: number;
  /** 銷貨毛利 = 營收 - 銷貨成本 - 損耗 */
  grossProfit: number;
  /** 毛利率 (%) */
  grossMarginPct: number;
  /** 營業淨利 = 毛利 - 營業費用 */
  netProfit: number;
  /** 淨利率 (%) */
  netMarginPct: number;
  paidOrderCount: number;
  avgOrderValue: number;
  paymentBreakdown: Record<PaymentMethod, number>;
  expenseByCategory: Record<ExpenseCategory, number>;
  unpaidPayables: number;
}

export function computeProfitAndLoss(
  state: AccountingState,
  startDate: string,
  endDate: string
): ProfitAndLossSummary {
  const inRange = (dateStr: string) => dateStr >= startDate && dateStr <= endDate;

  const paidOrders = state.orders.filter(
    (o) => o.status === 'paid' && inRange(o.businessDate)
  );
  const purchases = state.purchases.filter((p) => inRange(p.businessDate));
  const spoilages = state.spoilages.filter((s) => inRange(s.businessDate));
  const expenses = state.expenses.filter((e) => inRange(e.businessDate));

  const revenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const cogs = paidOrders.reduce((sum, o) => sum + o.totalCost, 0);
  const totalPurchased = purchases.reduce((sum, p) => sum + p.totalCost, 0);
  const spoilageLoss = spoilages.reduce((sum, s) => sum + s.estimatedLoss, 0);
  const operatingExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  const grossProfit = revenue - cogs - spoilageLoss;
  const grossMarginPct = revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;
  const netProfit = grossProfit - operatingExpenses;
  const netMarginPct = revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(1)) : 0;

  const paymentBreakdown: Record<PaymentMethod, number> = {
    cash: 0,
    linepay: 0,
    jkopay: 0,
    transfer: 0,
  };
  for (const o of paidOrders) {
    const method = o.paymentMethod ?? 'cash';
    paymentBreakdown[method] += o.totalAmount;
  }

  const expenseByCategory: Record<ExpenseCategory, number> = {
    stall_rent: 0,
    ice_packaging: 0,
    gas_charcoal: 0,
    seasoning: 0,
    staff_wage: 0,
    utilities: 0,
    other: 0,
  };
  for (const e of expenses) {
    expenseByCategory[e.category] += e.amount;
  }

  const unpaidPayables = state.purchases
    .filter((p) => p.paymentStatus === 'credit_unpaid')
    .reduce((sum, p) => sum + p.totalCost, 0);

  return {
    startDate,
    endDate,
    revenue,
    cogs,
    totalPurchased,
    spoilageLoss,
    operatingExpenses,
    grossProfit,
    grossMarginPct,
    netProfit,
    netMarginPct,
    paidOrderCount: paidOrders.length,
    avgOrderValue: paidOrders.length > 0 ? Math.round(revenue / paidOrders.length) : 0,
    paymentBreakdown,
    expenseByCategory,
    unpaidPayables,
  };
}

export interface ItemPerformance {
  itemId: string;
  name: string;
  unit: string;
  soldQty: number;
  revenue: number;
  cost: number;
  spoilageLoss: number;
  profit: number;
  marginPct: number;
}

export function computeItemPerformance(
  state: AccountingState,
  startDate: string,
  endDate: string
): ItemPerformance[] {
  const inRange = (d: string) => d >= startDate && d <= endDate;
  const map = new Map<string, ItemPerformance>();

  for (const order of state.orders) {
    if (order.status !== 'paid' || !inRange(order.businessDate)) continue;
    for (const line of order.items) {
      const qty = line.pricingMode === 'weight' ? line.weight ?? 0 : line.quantity;
      const lineCost = qty * line.unitCost;
      const existing = map.get(line.itemId) ?? {
        itemId: line.itemId,
        name: line.name,
        unit: line.unit,
        soldQty: 0,
        revenue: 0,
        cost: 0,
        spoilageLoss: 0,
        profit: 0,
        marginPct: 0,
      };
      existing.soldQty = Number((existing.soldQty + qty).toFixed(2));
      existing.revenue += line.subtotal;
      existing.cost += lineCost;
      map.set(line.itemId, existing);
    }
  }

  for (const sp of state.spoilages) {
    if (!inRange(sp.businessDate)) continue;
    const existing = map.get(sp.itemId) ?? {
      itemId: sp.itemId,
      name: sp.itemName,
      unit: sp.unit,
      soldQty: 0,
      revenue: 0,
      cost: 0,
      spoilageLoss: 0,
      profit: 0,
      marginPct: 0,
    };
    existing.spoilageLoss += sp.estimatedLoss;
    map.set(sp.itemId, existing);
  }

  return Array.from(map.values())
    .map((entry) => {
      const profit = Math.round(entry.revenue - entry.cost - entry.spoilageLoss);
      const marginPct =
        entry.revenue > 0 ? Number(((profit / entry.revenue) * 100).toFixed(1)) : 0;
      return {
        ...entry,
        cost: Math.round(entry.cost),
        profit,
        marginPct,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

export interface DailyTrendPoint {
  date: string;
  revenue: number;
  netProfit: number;
}

export function computeDailyTrend(
  state: AccountingState,
  startDate: string,
  endDate: string
): DailyTrendPoint[] {
  const points: DailyTrendPoint[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 62) {
    const pnl = computeProfitAndLoss(state, cursor, cursor);
    points.push({
      date: cursor,
      revenue: pnl.revenue,
      netProfit: pnl.netProfit,
    });
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return points;
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * 匯出含 UTF-8 BOM 的會計流水 CSV（Excel 直接開啟不亂碼）
 */
export function exportLedgerCsv(state: AccountingState, startDate: string, endDate: string): string {
  const inRange = (d: string) => d >= startDate && d <= endDate;
  const rows: (string | number)[][] = [
    ['日期', '單據類型', '單號/對象', '品項/摘要', '收支方向', '付款/結算方式', '金額(TWD)', '成本/備註'],
  ];

  const orders = state.orders
    .filter((o) => o.status === 'paid' && inRange(o.businessDate))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (const o of orders) {
    const summary = o.items
      .map((i) => `${i.name}×${i.pricingMode === 'weight' ? `${i.weight}${i.unit}` : i.quantity}`)
      .join('、');
    rows.push([
      o.businessDate,
      '銷貨收入',
      `${o.orderNo} (${o.tableLabel})`,
      summary,
      '收入',
      PAYMENT_METHOD_LABELS[o.paymentMethod ?? 'cash'],
      o.totalAmount,
      `銷貨成本 $${o.totalCost}${o.discount > 0 ? ` / 折讓 $${o.discount}` : ''}`,
    ]);
  }

  for (const p of state.purchases.filter((x) => inRange(x.businessDate))) {
    rows.push([
      p.businessDate,
      '批貨進貨',
      p.supplier,
      `${p.itemName} (${p.quantity}${p.unit} @ $${p.unitCost})`,
      '支出',
      PURCHASE_PAYMENT_LABELS[p.paymentStatus],
      -p.totalCost,
      p.note ?? '',
    ]);
  }

  for (const s of state.spoilages.filter((x) => inRange(x.businessDate))) {
    rows.push([
      s.businessDate,
      '損耗報廢',
      SPOILAGE_REASON_LABELS[s.reason],
      `${s.itemName} (${s.quantity}${s.unit})`,
      '損耗',
      '庫存核減',
      -s.estimatedLoss,
      s.note ?? '',
    ]);
  }

  for (const e of state.expenses.filter((x) => inRange(x.businessDate))) {
    rows.push([
      e.businessDate,
      '營業費用',
      EXPENSE_CATEGORY_LABELS[e.category],
      e.title,
      '支出',
      e.paidFromCashDrawer ? '現金盒直付' : '匯款/老闆墊付',
      -e.amount,
      e.note ?? '',
    ]);
  }

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}`;
}

export function nextOrderNumber(orders: SaleOrder[], businessDate: string): string {
  const count = orders.filter((o) => o.businessDate === businessDate).length + 1;
  return `#${String(count).padStart(3, '0')}`;
}
