import { useCallback, useEffect, useState } from 'react';
import { createDemoState, createEmptyState } from '../data/seedData';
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
import {
  calculateWeightedUnitCost,
  computeOrderTotals,
  generateId,
  getLocalBusinessDate,
  nextOrderNumber,
} from '../utils/accounting';

const STORAGE_KEY = 'night_market_seafood_accounting_v1';

function loadInitialState(): AccountingState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AccountingState;
      if (parsed && Array.isArray(parsed.menuItems) && Array.isArray(parsed.orders)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to demo state if corrupted
  }
  return createDemoState();
}

function deductStockForLines(menuItems: SeafoodItem[], lines: OrderLineItem[]): SeafoodItem[] {
  const deltaMap = new Map<string, number>();
  for (const line of lines) {
    const qty = line.pricingMode === 'weight' ? line.weight ?? 0 : line.quantity;
    deltaMap.set(line.itemId, (deltaMap.get(line.itemId) ?? 0) + qty);
  }
  return menuItems.map((item) => {
    const used = deltaMap.get(item.id);
    if (!used) return item;
    return {
      ...item,
      stock: Math.max(0, Number((item.stock - used).toFixed(2))),
    };
  });
}

function restoreStockForLines(menuItems: SeafoodItem[], lines: OrderLineItem[]): SeafoodItem[] {
  const deltaMap = new Map<string, number>();
  for (const line of lines) {
    const qty = line.pricingMode === 'weight' ? line.weight ?? 0 : line.quantity;
    deltaMap.set(line.itemId, (deltaMap.get(line.itemId) ?? 0) + qty);
  }
  return menuItems.map((item) => {
    const restored = deltaMap.get(item.id);
    if (!restored) return item;
    return {
      ...item,
      stock: Number((item.stock + restored).toFixed(2)),
    };
  });
}

export function useAccountingStore() {
  const [state, setState] = useState<AccountingState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }, [state]);

  const createOrder = useCallback(
    (params: {
      businessDate?: string;
      tableLabel: string;
      items: OrderLineItem[];
      discount?: number;
      payNow: boolean;
      paymentMethod?: PaymentMethod;
      cashReceived?: number;
    }): SaleOrder => {
      const businessDate = params.businessDate ?? getLocalBusinessDate();
      const { totalAmount, totalCost } = computeOrderTotals(params.items, params.discount ?? 0);
      const nowIso = new Date().toISOString();

      let createdOrder!: SaleOrder;
      setState((prev) => {
        const order: SaleOrder = {
          id: generateId('ord'),
          orderNo: nextOrderNumber(prev.orders, businessDate),
          businessDate,
          createdAt: nowIso,
          tableLabel: params.tableLabel,
          items: params.items,
          discount: Math.max(0, params.discount ?? 0),
          totalAmount,
          totalCost,
          status: params.payNow ? 'paid' : 'open',
          paymentMethod: params.payNow ? params.paymentMethod ?? 'cash' : undefined,
          cashReceived: params.payNow ? params.cashReceived : undefined,
          paidAt: params.payNow ? nowIso : undefined,
        };
        createdOrder = order;
        return {
          ...prev,
          menuItems: deductStockForLines(prev.menuItems, params.items),
          orders: [order, ...prev.orders],
        };
      });
      return createdOrder;
    },
    []
  );

  const appendItemsToOpenOrder = useCallback(
    (orderId: string, newLines: OrderLineItem[]) => {
      setState((prev) => ({
        ...prev,
        menuItems: deductStockForLines(prev.menuItems, newLines),
        orders: prev.orders.map((o) => {
          if (o.id !== orderId || o.status !== 'open') return o;
          const merged = [...o.items, ...newLines];
          const { totalAmount, totalCost } = computeOrderTotals(merged, o.discount);
          return {
            ...o,
            items: merged,
            totalAmount,
            totalCost,
          };
        }),
      }));
    },
    []
  );

  const settleOpenOrder = useCallback(
    (orderId: string, paymentMethod: PaymentMethod, cashReceived?: number, extraDiscount?: number) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => {
          if (o.id !== orderId || o.status !== 'open') return o;
          const discount = extraDiscount !== undefined ? extraDiscount : o.discount;
          const { totalAmount, totalCost } = computeOrderTotals(o.items, discount);
          return {
            ...o,
            discount,
            totalAmount,
            totalCost,
            status: 'paid',
            paymentMethod,
            cashReceived,
            paidAt: nowIso,
          };
        }),
      }));
    },
    []
  );

  const voidOrder = useCallback((orderId: string) => {
    setState((prev) => {
      const target = prev.orders.find((o) => o.id === orderId);
      if (!target || target.status === 'void') return prev;
      return {
        ...prev,
        menuItems: restoreStockForLines(prev.menuItems, target.items),
        orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status: 'void' } : o)),
      };
    });
  }, []);

  const addPurchase = useCallback(
    (params: {
      businessDate?: string;
      itemId: string;
      supplier: string;
      quantity: number;
      totalCost: number;
      paymentStatus: PurchasePaymentStatus;
      note?: string;
    }) => {
      const businessDate = params.businessDate ?? getLocalBusinessDate();
      setState((prev) => {
        const item = prev.menuItems.find((i) => i.id === params.itemId);
        if (!item || params.quantity <= 0) return prev;
        const unitCost = Number((params.totalCost / params.quantity).toFixed(2));
        const { newStock, newUnitCost } = calculateWeightedUnitCost(
          item.stock,
          item.costPerUnit,
          params.quantity,
          params.totalCost
        );
        const purchase = {
          id: generateId('pur'),
          businessDate,
          createdAt: new Date().toISOString(),
          itemId: item.id,
          itemName: item.name,
          supplier: params.supplier.trim() || '魚市現批',
          quantity: params.quantity,
          unit: item.unit,
          unitCost,
          totalCost: Math.round(params.totalCost),
          paymentStatus: params.paymentStatus,
          note: params.note?.trim() || undefined,
        };
        return {
          ...prev,
          menuItems: prev.menuItems.map((m) =>
            m.id === item.id ? { ...m, stock: newStock, costPerUnit: newUnitCost } : m
          ),
          purchases: [purchase, ...prev.purchases],
        };
      });
    },
    []
  );

  const settleCreditPurchase = useCallback((purchaseId: string, method: 'cash_paid' | 'transfer_paid') => {
    const today = getLocalBusinessDate();
    setState((prev) => ({
      ...prev,
      purchases: prev.purchases.map((p) =>
        p.id === purchaseId ? { ...p, paymentStatus: method, paidDate: today } : p
      ),
    }));
  }, []);

  const deletePurchase = useCallback((purchaseId: string) => {
    setState((prev) => {
      const target = prev.purchases.find((p) => p.id === purchaseId);
      if (!target) return prev;
      return {
        ...prev,
        menuItems: prev.menuItems.map((m) =>
          m.id === target.itemId
            ? { ...m, stock: Math.max(0, Number((m.stock - target.quantity).toFixed(2))) }
            : m
        ),
        purchases: prev.purchases.filter((p) => p.id !== purchaseId),
      };
    });
  }, []);

  const addSpoilage = useCallback(
    (params: {
      businessDate?: string;
      itemId: string;
      quantity: number;
      reason: SpoilageReason;
      note?: string;
    }) => {
      const businessDate = params.businessDate ?? getLocalBusinessDate();
      setState((prev) => {
        const item = prev.menuItems.find((i) => i.id === params.itemId);
        if (!item || params.quantity <= 0) return prev;
        const estimatedLoss = Math.round(params.quantity * item.costPerUnit);
        const spoilage = {
          id: generateId('sp'),
          businessDate,
          createdAt: new Date().toISOString(),
          itemId: item.id,
          itemName: item.name,
          quantity: params.quantity,
          unit: item.unit,
          estimatedLoss,
          reason: params.reason,
          note: params.note?.trim() || undefined,
        };
        return {
          ...prev,
          menuItems: prev.menuItems.map((m) =>
            m.id === item.id
              ? { ...m, stock: Math.max(0, Number((m.stock - params.quantity).toFixed(2))) }
              : m
          ),
          spoilages: [spoilage, ...prev.spoilages],
        };
      });
    },
    []
  );

  const deleteSpoilage = useCallback((spoilageId: string) => {
    setState((prev) => {
      const target = prev.spoilages.find((s) => s.id === spoilageId);
      if (!target) return prev;
      return {
        ...prev,
        menuItems: prev.menuItems.map((m) =>
          m.id === target.itemId
            ? { ...m, stock: Number((m.stock + target.quantity).toFixed(2)) }
            : m
        ),
        spoilages: prev.spoilages.filter((s) => s.id !== spoilageId),
      };
    });
  }, []);

  const addExpense = useCallback(
    (params: {
      businessDate?: string;
      category: ExpenseCategory;
      title: string;
      amount: number;
      paidFromCashDrawer: boolean;
      note?: string;
    }) => {
      const businessDate = params.businessDate ?? getLocalBusinessDate();
      setState((prev) => ({
        ...prev,
        expenses: [
          {
            id: generateId('exp'),
            businessDate,
            createdAt: new Date().toISOString(),
            category: params.category,
            title: params.title.trim(),
            amount: Math.round(params.amount),
            paidFromCashDrawer: params.paidFromCashDrawer,
            note: params.note?.trim() || undefined,
          },
          ...prev.expenses,
        ],
      }));
    },
    []
  );

  const deleteExpense = useCallback((expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
  }, []);

  const saveClosing = useCallback((record: DailyClosingRecord) => {
    setState((prev) => {
      const filtered = prev.closings.filter((c) => c.businessDate !== record.businessDate);
      return {
        ...prev,
        defaultOpeningFloat: record.openingFloat,
        closings: [record, ...filtered].sort((a, b) =>
          b.businessDate.localeCompare(a.businessDate)
        ),
      };
    });
  }, []);

  const upsertMenuItem = useCallback((item: SeafoodItem) => {
    setState((prev) => {
      const exists = prev.menuItems.some((m) => m.id === item.id);
      return {
        ...prev,
        menuItems: exists
          ? prev.menuItems.map((m) => (m.id === item.id ? item : m))
          : [...prev.menuItems, item],
      };
    });
  }, []);

  const updateSettings = useCallback((stallName: string, defaultOpeningFloat: number) => {
    setState((prev) => ({
      ...prev,
      stallName: stallName.trim() || prev.stallName,
      defaultOpeningFloat: Math.max(0, Math.round(defaultOpeningFloat)),
    }));
  }, []);

  const loadDemoData = useCallback(() => {
    setState(createDemoState());
  }, []);

  const resetToEmpty = useCallback(() => {
    setState((prev) => createEmptyState(prev.stallName));
  }, []);

  const importJsonState = useCallback((nextState: AccountingState) => {
    setState(nextState);
  }, []);

  return {
    state,
    createOrder,
    appendItemsToOpenOrder,
    settleOpenOrder,
    voidOrder,
    addPurchase,
    settleCreditPurchase,
    deletePurchase,
    addSpoilage,
    deleteSpoilage,
    addExpense,
    deleteExpense,
    saveClosing,
    upsertMenuItem,
    updateSettings,
    loadDemoData,
    resetToEmpty,
    importJsonState,
  };
}
