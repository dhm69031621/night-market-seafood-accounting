import { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  BarChart3,
  ClipboardCheck,
  Flame,
  Moon,
  Package,
  ShoppingCart,
  Sun,
} from 'lucide-react';
import { ClosingView } from './components/ClosingView';
import { ExpensesView } from './components/ExpensesView';
import { InventoryView } from './components/InventoryView';
import { PosView } from './components/PosView';
import { ReportsView } from './components/ReportsView';
import { useAccountingStore } from './hooks/useAccountingStore';
import { computeProfitAndLoss, formatCurrency, getLocalBusinessDate } from './utils/accounting';

type ActiveTab = 'pos' | 'inventory' | 'expenses' | 'closing' | 'reports';

export function App() {
  const {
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
  } = useAccountingStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('pos');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const today = getLocalBusinessDate();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const todaySummary = useMemo(
    () => computeProfitAndLoss(state, today, today),
    [state, today]
  );

  const lowStockCount = useMemo(
    () => state.menuItems.filter((i) => i.active && i.stock <= i.lowStockThreshold).length,
    [state.menuItems]
  );

  const openOrdersCount = useMemo(
    () => state.orders.filter((o) => o.businessDate === today && o.status === 'open').length,
    [state.orders, today]
  );

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof ShoppingCart;
    badge?: number;
  }[] = [
    { id: 'pos', label: '點單收銀', icon: ShoppingCart, badge: openOrdersCount || undefined },
    { id: 'inventory', label: '進貨與庫存', icon: Package, badge: lowStockCount || undefined },
    { id: 'expenses', label: '營業費用', icon: Flame },
    { id: 'closing', label: '收攤日結', icon: ClipboardCheck },
    { id: 'reports', label: '損益報表', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen pb-10">
      {/* 頂部導覽列 */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md">
              <Anchor className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                {state.stallName}
              </h1>
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span className="font-mono-num">{today}</span>
                <span>·</span>
                <span>
                  今日營收{' '}
                  <strong className="font-mono-num text-amber-400">
                    {formatCurrency(todaySummary.revenue)}
                  </strong>
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">
                  今日淨利{' '}
                  <strong
                    className={`font-mono-num ${
                      todaySummary.netProfit >= 0 ? 'text-teal-400' : 'text-rose-400'
                    }`}
                  >
                    {formatCurrency(todaySummary.netProfit)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="切換夜間攤位模式 / 日間早市模式"
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span className="hidden sm:inline">日間模式</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-indigo-500" />
                  <span className="hidden sm:inline">夜間模式</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 主功能分頁列 */}
        <nav className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-2.5">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      active
                        ? 'bg-slate-950 text-amber-400'
                        : 'bg-rose-500/20 text-rose-400'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* 內容主容器 */}
      <main className="mx-auto max-w-7xl px-4 pt-4">
        {activeTab === 'pos' && (
          <PosView
            menuItems={state.menuItems}
            orders={state.orders}
            onCreateOrder={createOrder}
            onAppendItemsToOpenOrder={appendItemsToOpenOrder}
            onSettleOpenOrder={settleOpenOrder}
            onVoidOrder={voidOrder}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            menuItems={state.menuItems}
            purchases={state.purchases}
            spoilages={state.spoilages}
            onAddPurchase={addPurchase}
            onSettleCreditPurchase={settleCreditPurchase}
            onDeletePurchase={deletePurchase}
            onAddSpoilage={addSpoilage}
            onDeleteSpoilage={deleteSpoilage}
            onUpsertMenuItem={upsertMenuItem}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesView
            expenses={state.expenses}
            onAddExpense={addExpense}
            onDeleteExpense={deleteExpense}
          />
        )}

        {activeTab === 'closing' && (
          <ClosingView state={state} onSaveClosing={saveClosing} />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            state={state}
            onUpdateSettings={updateSettings}
            onLoadDemoData={loadDemoData}
            onResetToEmpty={resetToEmpty}
            onImportJsonState={importJsonState}
          />
        )}
      </main>
    </div>
  );
}

export default App;
