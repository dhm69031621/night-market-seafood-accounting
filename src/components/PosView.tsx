import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  Scale,
  Search,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  MenuCategory,
  OrderLineItem,
  PaymentMethod,
  SaleOrder,
  SeafoodItem,
} from '../types/accounting';
import {
  CATEGORY_LABELS,
  computeOrderLine,
  computeOrderTotals,
  formatCurrency,
  getLocalBusinessDate,
  PAYMENT_METHOD_LABELS,
} from '../utils/accounting';

interface PosViewProps {
  menuItems: SeafoodItem[];
  orders: SaleOrder[];
  onCreateOrder: (params: {
    businessDate?: string;
    tableLabel: string;
    items: OrderLineItem[];
    discount?: number;
    payNow: boolean;
    paymentMethod?: PaymentMethod;
    cashReceived?: number;
  }) => SaleOrder;
  onAppendItemsToOpenOrder: (orderId: string, newLines: OrderLineItem[]) => void;
  onSettleOpenOrder: (
    orderId: string,
    paymentMethod: PaymentMethod,
    cashReceived?: number,
    extraDiscount?: number
  ) => void;
  onVoidOrder: (orderId: string) => void;
}

const TABLE_PRESETS = ['外帶', '內用 1 桌', '內用 2 桌', '內用 3 桌', '內用 4 桌', '內用 5 桌', '內用 6 桌'];
const FLAVOR_PRESETS = ['原味海鹽', '蒜蓉清蒸', '胡椒嗆鍋', '小辣多蒜', '中辣', '不加香菜'];

export const PosView: React.FC<PosViewProps> = ({
  menuItems,
  orders,
  onCreateOrder,
  onAppendItemsToOpenOrder,
  onSettleOpenOrder,
  onVoidOrder,
}) => {
  const today = getLocalBusinessDate();
  const [category, setCategory] = useState<'all' | MenuCategory>('all');
  const [search, setSearch] = useState('');
  const [tableLabel, setTableLabel] = useState('外帶');
  const [cart, setCart] = useState<OrderLineItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [activeOpenOrderId, setActiveOpenOrderId] = useState<string | null>(null);

  // 秤重/時價彈窗狀態
  const [weightModalItem, setWeightModalItem] = useState<SeafoodItem | null>(null);
  const [weightInput, setWeightInput] = useState<string>('12');
  const [livePriceInput, setLivePriceInput] = useState<string>('45');
  const [lineNoteInput, setLineNoteInput] = useState<string>('');

  // 結帳彈窗狀態
  const [checkoutTarget, setCheckoutTarget] = useState<
    { mode: 'cart' } | { mode: 'openOrder'; order: SaleOrder } | null
  >(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const openOrders = useMemo(
    () => orders.filter((o) => o.businessDate === today && o.status === 'open'),
    [orders, today]
  );

  const todayPaidOrders = useMemo(
    () => orders.filter((o) => o.businessDate === today && o.status === 'paid'),
    [orders, today]
  );

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (!item.active) return false;
      if (category !== 'all' && item.category !== category) return false;
      if (search.trim() && !item.name.toLowerCase().includes(search.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [menuItems, category, search]);

  const cartTotals = useMemo(() => computeOrderTotals(cart, discount), [cart, discount]);

  const handleSelectMenuItem = (item: SeafoodItem) => {
    if (item.pricingMode === 'weight') {
      setWeightModalItem(item);
      setWeightInput('12');
      setLivePriceInput(String(item.price));
      setLineNoteInput('');
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id && !l.note && l.pricingMode === 'fixed');
      if (idx >= 0) {
        const updated = [...prev];
        const target = updated[idx];
        const nextQty = target.quantity + 1;
        updated[idx] = {
          ...target,
          quantity: nextQty,
          subtotal: Math.round(nextQty * target.unitPrice),
        };
        return updated;
      }
      return [...prev, computeOrderLine(item, { quantity: 1 })];
    });
  };

  const handleConfirmWeightItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!weightModalItem) return;
    const weight = Number(weightInput);
    const unitPrice = Number(livePriceInput);
    if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      return;
    }
    const line = computeOrderLine(weightModalItem, {
      quantity: 1,
      weight,
      unitPrice,
      note: lineNoteInput,
    });
    setCart((prev) => [...prev, line]);
    setWeightModalItem(null);
  };

  const updateCartQty = (lineId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.id !== lineId) return line;
          if (line.pricingMode === 'weight') return line;
          const nextQty = line.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...line,
            quantity: nextQty,
            subtotal: Math.round(nextQty * line.unitPrice),
          };
        })
        .filter((x): x is OrderLineItem => x !== null)
    );
  };

  const removeCartLine = (lineId: string) => {
    setCart((prev) => prev.filter((l) => l.id !== lineId));
  };

  const handleHoldOrder = () => {
    if (cart.length === 0) return;
    if (activeOpenOrderId) {
      onAppendItemsToOpenOrder(activeOpenOrderId, cart);
      showToast('已加點至原掛單桌位');
      setCart([]);
      setDiscount(0);
      setActiveOpenOrderId(null);
      return;
    }
    const created = onCreateOrder({
      businessDate: today,
      tableLabel,
      items: cart,
      discount,
      payNow: false,
    });
    setCart([]);
    setDiscount(0);
    showToast(`已建立掛單 ${created.orderNo} (${created.tableLabel})`);
  };

  const openCheckoutForCart = () => {
    if (cart.length === 0) return;
    setPaymentMethod('cash');
    setCashReceivedInput(String(cartTotals.totalAmount));
    setCheckoutTarget({ mode: 'cart' });
  };

  const openCheckoutForExistingOrder = (order: SaleOrder) => {
    setPaymentMethod('cash');
    setCashReceivedInput(String(order.totalAmount));
    setCheckoutTarget({ mode: 'openOrder', order });
  };

  const checkoutAmountDue =
    checkoutTarget?.mode === 'cart'
      ? cartTotals.totalAmount
      : checkoutTarget?.mode === 'openOrder'
        ? checkoutTarget.order.totalAmount
        : 0;

  const cashReceivedNum = Number(cashReceivedInput) || 0;
  const changeAmount = Math.max(0, cashReceivedNum - checkoutAmountDue);

  const handleConfirmCheckout = () => {
    if (!checkoutTarget) return;
    const cashRecv = paymentMethod === 'cash' ? cashReceivedNum : undefined;

    if (checkoutTarget.mode === 'cart') {
      const created = onCreateOrder({
        businessDate: today,
        tableLabel,
        items: cart,
        discount,
        payNow: true,
        paymentMethod,
        cashReceived: cashRecv,
      });
      setCart([]);
      setDiscount(0);
      setActiveOpenOrderId(null);
      showToast(`收銀完成 ${created.orderNo}・${PAYMENT_METHOD_LABELS[paymentMethod]} ${formatCurrency(created.totalAmount)}`);
    } else {
      onSettleOpenOrder(checkoutTarget.order.id, paymentMethod, cashRecv);
      showToast(
        `桌單結帳完成 ${checkoutTarget.order.orderNo}・${formatCurrency(checkoutTarget.order.totalAmount)}`
      );
    }
    setCheckoutTarget(null);
  };

  const activeOpenOrder = useMemo(
    () => openOrders.find((o) => o.id === activeOpenOrderId) ?? null,
    [openOrders, activeOpenOrderId]
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* 今日未結掛單快捷列 */}
      {openOrders.length > 0 && (
        <div className="surface-card rounded-2xl p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-amber-400">
              <Utensils className="h-4 w-4" />
              <span>目前未結掛單 ({openOrders.length} 桌)</span>
            </div>
            <span className="text-xs text-[var(--text-secondary)]">點擊可「加點」或「結帳收銀」</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {openOrders.map((order) => {
              const isAppending = activeOpenOrderId === order.id;
              return (
                <div
                  key={order.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                    isAppending
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div>
                    <div className="font-bold">
                      {order.tableLabel}{' '}
                      <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                        {order.orderNo}
                      </span>
                    </div>
                    <div className="font-mono-num text-xs font-semibold text-amber-400">
                      {formatCurrency(order.totalAmount)} · {order.items.length} 項
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveOpenOrderId(isAppending ? null : order.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      isAppending
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[var(--bg-hover)] text-[var(--text-primary)] hover:opacity-90'
                    }`}
                  >
                    {isAppending ? '加點中' : '加點'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openCheckoutForExistingOrder(order)}
                    className="rounded-lg bg-teal-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-teal-400"
                  >
                    結帳
                  </button>
                  <button
                    type="button"
                    title="作廢此單並回補庫存"
                    onClick={() => {
                      onVoidOrder(order.id);
                      if (activeOpenOrderId === order.id) setActiveOpenOrderId(null);
                      showToast(`已作廢 ${order.orderNo} 並回補庫存`);
                    }}
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 主操作區：左側海鮮菜單 + 右側點單收銀台 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 左側海鮮菜單 */}
        <div className="space-y-3 lg:col-span-7 xl:col-span-8">
          <div className="surface-card flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'live', 'grill', 'stirfry', 'soup_drink'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    category === cat
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat === 'all' ? '全部海鮮' : CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋品項..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-9 pr-3 text-sm outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {filteredMenu.map((item) => {
              const isLow = item.stock <= item.lowStockThreshold;
              const isOut = item.stock <= 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMenuItem(item)}
                  className="surface-card group flex flex-col justify-between rounded-2xl p-3 text-left transition hover:-translate-y-0.5 hover:border-amber-400/60 active:scale-[0.98]"
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-2xl leading-none">{item.emoji}</span>
                    <div className="flex flex-col items-end gap-1">
                      {item.pricingMode === 'weight' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-400">
                          <Scale className="h-2.5 w-2.5" />
                          秤重時價
                        </span>
                      ) : (
                        <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                          固定/{item.unit}
                        </span>
                      )}
                      {isLow && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isOut
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-amber-500/20 text-amber-400'
                          }`}
                        >
                          <AlertTriangle className="h-2.5 w-2.5" />
                          剩 {item.stock}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="line-clamp-1 text-sm font-bold text-[var(--text-primary)] group-hover:text-amber-400">
                      {item.name}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="font-mono-num text-base font-extrabold text-amber-400">
                        {formatCurrency(item.price)}
                        <span className="text-xs font-normal text-[var(--text-secondary)]">
                          /{item.unit}
                        </span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                        存 {item.stock}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 右側收銀點單台 */}
        <div className="surface-card flex flex-col rounded-2xl p-4 lg:col-span-5 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-amber-400" />
              <h2 className="text-base font-bold">
                {activeOpenOrder
                  ? `加點中：${activeOpenOrder.tableLabel} (${activeOpenOrder.orderNo})`
                  : '新增點單收銀'}
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setDiscount(0);
                }}
                className="text-xs font-medium text-rose-400 hover:underline"
              >
                清空購物車
              </button>
            )}
          </div>

          {/* 桌號選擇 */}
          {!activeOpenOrder && (
            <div className="mb-3">
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                桌號 / 外帶模式
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TABLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTableLabel(preset)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      tableLabel === preset
                        ? 'bg-teal-500 text-slate-950'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 點單明細列表 */}
          <div className="min-h-[200px] flex-1 space-y-2 overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-sm text-[var(--text-muted)]">
                <Receipt className="mb-2 h-7 w-7 opacity-50" />
                <p>點擊左側海鮮品項加入點單</p>
                <p className="mt-0.5 text-xs">秤重活體將開啟重量與時價計算視窗</p>
              </div>
            ) : (
              cart.map((line) => (
                <div
                  key={line.id}
                  className="elevated-card flex items-center justify-between gap-2 rounded-xl p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{line.name}</div>
                    <div className="font-mono-num text-xs text-[var(--text-secondary)]">
                      {line.pricingMode === 'weight'
                        ? `${line.weight} ${line.unit} × ${formatCurrency(line.unitPrice)}`
                        : `${formatCurrency(line.unitPrice)} / ${line.unit}`}
                    </div>
                    {line.note && (
                      <div className="mt-0.5 text-[11px] text-amber-400">備註：{line.note}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {line.pricingMode === 'fixed' ? (
                      <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-app)] p-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.id, -1)}
                          className="rounded p-1 hover:bg-[var(--bg-hover)]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-num w-6 text-center text-xs font-bold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.id, 1)}
                          className="rounded p-1 hover:bg-[var(--bg-hover)]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => removeCartLine(line.id)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}

                    <div className="font-mono-num w-16 text-right text-sm font-bold text-amber-400">
                      {formatCurrency(line.subtotal)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* 折讓與合計 */}
          <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {!activeOpenOrder && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">老闆去零頭 / 折讓 (TWD)</span>
                <input
                  type="number"
                  min={0}
                  value={discount || ''}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0"
                  className="font-mono-num w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-right text-xs outline-none focus:border-amber-400"
                />
              </div>
            )}

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-[var(--text-secondary)]">應收金額</span>
              <span className="font-mono-num text-2xl font-extrabold text-amber-400">
                {formatCurrency(cartTotals.totalAmount)}
              </span>
            </div>

            {cart.length > 0 && (
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>預估食材成本：{formatCurrency(cartTotals.totalCost)}</span>
                <span className="text-teal-400">
                  預估毛利：{formatCurrency(cartTotals.totalAmount - cartTotals.totalCost)}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={handleHoldOrder}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-3 text-sm font-bold transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {activeOpenOrder ? '確認加點至該桌' : '掛單（先出菜）'}
              </button>
              <button
                type="button"
                disabled={cart.length === 0 || Boolean(activeOpenOrder)}
                onClick={openCheckoutForCart}
                className="rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                立即結帳收銀
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 今日已結單據快覽 */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold">今日已結帳紀錄 ({todayPaidOrders.length} 筆)</h3>
          <span className="font-mono-num text-sm font-bold text-teal-400">
            今日實收合計：{formatCurrency(todayPaidOrders.reduce((s, o) => s + o.totalAmount, 0))}
          </span>
        </div>
        {todayPaidOrders.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">今日尚未有已結帳訂單。</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {todayPaidOrders.slice(0, 6).map((o) => (
              <div
                key={o.id}
                className="elevated-card flex items-center justify-between rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold">
                    {o.orderNo} · {o.tableLabel}
                    <span className="ml-2 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-teal-400">
                      {PAYMENT_METHOD_LABELS[o.paymentMethod ?? 'cash']}
                    </span>
                  </div>
                  <div className="truncate text-[var(--text-secondary)]">
                    {o.items
                      .map((i) => `${i.name}×${i.pricingMode === 'weight' ? `${i.weight}${i.unit}` : i.quantity}`)
                      .join('、')}
                  </div>
                </div>
                <div className="flex items-center gap-2 pl-2">
                  <span className="font-mono-num text-sm font-bold text-amber-400">
                    {formatCurrency(o.totalAmount)}
                  </span>
                  <button
                    type="button"
                    title="作廢退單並回補庫存"
                    onClick={() => {
                      onVoidOrder(o.id);
                      showToast(`已作廢 ${o.orderNo}`);
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 秤重 / 時價計算 Modal */}
      {weightModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmWeightItem}
            className="surface-card w-full max-w-md rounded-2xl p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{weightModalItem.emoji}</span>
                <div>
                  <h3 className="text-base font-bold">{weightModalItem.name}</h3>
                  <p className="text-xs text-teal-400">現撈秤重 / 時價計費</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWeightModalItem(null)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  實際秤重 ({weightModalItem.unit})
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-lg font-bold outline-none focus:border-amber-400"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[8, 12, 16, 20, 24].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWeightInput(String(w))}
                      className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                    >
                      {w} {weightModalItem.unit}
                      {w === 16 ? ' (1斤)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  今日時價 (每 {weightModalItem.unit} 單價 TWD)
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={livePriceInput}
                  onChange={(e) => setLivePriceInput(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-base font-bold outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  料理口味 / 備註
                </label>
                <input
                  type="text"
                  value={lineNoteInput}
                  onChange={(e) => setLineNoteInput(e.target.value)}
                  placeholder="例：蒜蓉清蒸、小辣"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {FLAVOR_PRESETS.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setLineNoteInput(fl)}
                      className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="elevated-card flex items-center justify-between rounded-xl px-4 py-3">
                <span className="text-sm text-[var(--text-secondary)]">計算小計</span>
                <span className="font-mono-num text-xl font-extrabold text-amber-400">
                  {formatCurrency((Number(weightInput) || 0) * (Number(livePriceInput) || 0))}
                </span>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setWeightModalItem(null)}
                className="flex-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-sm font-bold"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
              >
                加入點單
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 結帳收銀 Modal */}
      {checkoutTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">收銀結帳確認</h3>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="elevated-card mb-4 flex items-center justify-between rounded-xl p-4">
              <span className="text-sm text-[var(--text-secondary)]">本次應收總額</span>
              <span className="font-mono-num text-3xl font-extrabold text-amber-400">
                {formatCurrency(checkoutAmountDue)}
              </span>
            </div>

            <div className="mb-4">
              <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">選擇收款方式</div>
              <div className="grid grid-cols-2 gap-2">
                {(['cash', 'linepay', 'jkopay', 'transfer'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold transition ${
                      paymentMethod === m
                        ? 'border-amber-400 bg-amber-500/20 text-amber-400'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {m === 'cash' ? <Banknote className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
                    {PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === 'cash' && (
              <div className="mb-4 space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  客人實付現金
                </label>
                <input
                  type="number"
                  min={0}
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-lg font-bold outline-none focus:border-amber-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashReceivedInput(String(checkoutAmountDue))}
                    className="rounded-lg bg-teal-500/20 px-2.5 py-1 text-xs font-bold text-teal-400"
                  >
                    剛好 {formatCurrency(checkoutAmountDue)}
                  </button>
                  {[500, 1000, 1500, 2000].map((bill) => (
                    <button
                      key={bill}
                      type="button"
                      onClick={() => setCashReceivedInput(String(bill))}
                      className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                    >
                      ${bill}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-4 py-2.5">
                  <span className="text-sm font-semibold text-emerald-400">應找零金額</span>
                  <span className="font-mono-num text-xl font-extrabold text-emerald-400">
                    {formatCurrency(changeAmount)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="flex-1 rounded-xl bg-[var(--bg-elevated)] py-3 text-sm font-bold"
              >
                返回修改
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckout}
                className="flex-1 rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
              >
                確認入帳
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
