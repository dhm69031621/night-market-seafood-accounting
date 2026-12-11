import { describe, expect, it } from 'vitest';
import { createDemoState, createEmptyState } from '../data/seedData';
import {
  buildDailyClosingRecord,
  calculateWeightedUnitCost,
  computeDailyCashSummary,
  computeOrderLine,
  computeOrderTotals,
  computeProfitAndLoss,
  exportLedgerCsv,
} from './accounting';

describe('夜市海鮮會計核心引擎測試', () => {
  it('能正確計算固定品項與秤重時價品項金額與折扣', () => {
    const state = createEmptyState();
    const oyster = state.menuItems.find((i) => i.id === 'item_oyster')!;
    const lobster = state.menuItems.find((i) => i.id === 'item_lobster')!;

    const line1 = computeOrderLine(oyster, { quantity: 2 }); // 2 * 150 = 300, cost = 136
    const line2 = computeOrderLine(lobster, { quantity: 1, weight: 15, unitPrice: 90 }); // 15 * 90 = 1350, cost = 15 * 52 = 780

    expect(line1.subtotal).toBe(300);
    expect(line2.subtotal).toBe(1350);

    const totals = computeOrderTotals([line1, line2], 50);
    expect(totals.grossTotal).toBe(1650);
    expect(totals.totalAmount).toBe(1600);
    expect(totals.totalCost).toBe(916);
  });

  it('能正確計算進貨後的加權平均單位成本', () => {
    const result = calculateWeightedUnitCost(10, 50, 10, 700); // 10*50 + 700 = 1200 / 20 = 60
    expect(result.newStock).toBe(20);
    expect(result.newUnitCost).toBe(60);
  });

  it('能正確計算日結應有現金與點鈔溢缺', () => {
    const state = createDemoState('2026-12-11');
    const summary = computeDailyCashSummary(state, '2026-12-11', 3000);
    // d0 paid orders: cash 940, linepay 540, jkopay 1700 -> totalRevenue = 3180
    // d0 cash purchases: pur_demo_01 = 1360 (pur_demo_02 is credit_unpaid)
    // d0 cash expenses: exp_demo_01 = 420 (exp_demo_02 is paidFromCashDrawer: false)
    // expectedCash = 3000 + 940 - 1360 - 420 = 2160
    expect(summary.totalRevenue).toBe(3180);
    expect(summary.cashRevenue).toBe(940);
    expect(summary.cashPurchases).toBe(1360);
    expect(summary.cashExpenses).toBe(420);
    expect(summary.expectedCash).toBe(2160);
    expect(summary.openOrderCount).toBe(1);

    const closing = buildDailyClosingRecord(summary, 3000, 2150, '短少 10 元零錢');
    expect(closing.cashVariance).toBe(-10);
  });

  it('能正確計算區間損益表含損耗扣減與未付應付帳款', () => {
    const state = createDemoState('2026-12-11');
    const pnl = computeProfitAndLoss(state, '2026-12-11', '2026-12-11');
    // revenue = 3180, cogs = 456 + 239 + 1001 = 1696, spoilage = 96, expenses = 420 + 800 = 1220
    // grossProfit = 3180 - 1696 - 96 = 1388
    // netProfit = 1388 - 1220 = 168
    expect(pnl.revenue).toBe(3180);
    expect(pnl.cogs).toBe(1696);
    expect(pnl.spoilageLoss).toBe(96);
    expect(pnl.operatingExpenses).toBe(1220);
    expect(pnl.grossProfit).toBe(1388);
    expect(pnl.netProfit).toBe(168);
    expect(pnl.unpaidPayables).toBe(1920 + 3328);
  });

  it('匯出 CSV 含有 UTF-8 BOM 與完整單據欄位', () => {
    const state = createDemoState('2026-12-11');
    const csv = exportLedgerCsv(state, '2026-12-11', '2026-12-11');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('銷貨收入');
    expect(csv).toContain('批貨進貨');
    expect(csv).toContain('損耗報廢');
    expect(csv).toContain('營業費用');
  });
});
