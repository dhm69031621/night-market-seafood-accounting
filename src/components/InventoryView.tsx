import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  PackagePlus,
  Plus,
  Skull,
  Trash2,
  X,
} from 'lucide-react';
import {
  MenuCategory,
  PricingMode,
  PurchasePaymentStatus,
  PurchaseRecord,
  SeafoodItem,
  SpoilageReason,
  SpoilageRecord,
} from '../types/accounting';
import {
  CATEGORY_LABELS,
  formatCurrency,
  generateId,
  getLocalBusinessDate,
  PURCHASE_PAYMENT_LABELS,
  SPOILAGE_REASON_LABELS,
} from '../utils/accounting';

interface InventoryViewProps {
  menuItems: SeafoodItem[];
  purchases: PurchaseRecord[];
  spoilages: SpoilageRecord[];
  onAddPurchase: (params: {
    businessDate?: string;
    itemId: string;
    supplier: string;
    quantity: number;
    totalCost: number;
    paymentStatus: PurchasePaymentStatus;
    note?: string;
  }) => void;
  onSettleCreditPurchase: (purchaseId: string, method: 'cash_paid' | 'transfer_paid') => void;
  onDeletePurchase: (purchaseId: string) => void;
  onAddSpoilage: (params: {
    businessDate?: string;
    itemId: string;
    quantity: number;
    reason: SpoilageReason;
    note?: string;
  }) => void;
  onDeleteSpoilage: (spoilageId: string) => void;
  onUpsertMenuItem: (item: SeafoodItem) => void;
}

const EMOJI_CHOICES = ['🦪', '🦐', '🦞', '🦀', '🦑', '🐚', '🐟', '🐙', '🍲', '🍜', '🥤', '🍺'];

export const InventoryView: React.FC<InventoryViewProps> = ({
  menuItems,
  purchases,
  spoilages,
  onAddPurchase,
  onSettleCreditPurchase,
  onDeletePurchase,
  onAddSpoilage,
  onDeleteSpoilage,
  onUpsertMenuItem,
}) => {
  const today = getLocalBusinessDate();
  const [subTab, setSubTab] = useState<'stock' | 'purchase' | 'spoilage'>('stock');
  const [toast, setToast] = useState<string | null>(null);

  // 進貨表單
  const [purDate, setPurDate] = useState(today);
  const [purItemId, setPurItemId] = useState(menuItems[0]?.id ?? '');
  const [purSupplier, setPurSupplier] = useState('崁仔頂海產行');
  const [purQty, setPurQty] = useState('20');
  const [purTotalCost, setPurTotalCost] = useState('1400');
  const [purStatus, setPurStatus] = useState<PurchasePaymentStatus>('cash_paid');
  const [purNote, setPurNote] = useState('');

  // 損耗表單
  const [spDate, setSpDate] = useState(today);
  const [spItemId, setSpItemId] = useState(menuItems[0]?.id ?? '');
  const [spQty, setSpQty] = useState('2');
  const [spReason, setSpReason] = useState<SpoilageReason>('dead_live');
  const [spNote, setSpNote] = useState('');

  // 品項編輯 Modal
  const [editingItem, setEditingItem] = useState<SeafoodItem | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const stockStats = useMemo(() => {
    const totalValue = menuItems.reduce((sum, i) => sum + i.stock * i.costPerUnit, 0);
    const lowStockCount = menuItems.filter((i) => i.active && i.stock <= i.lowStockThreshold).length;
    const unpaidPayables = purchases
      .filter((p) => p.paymentStatus === 'credit_unpaid')
      .reduce((sum, p) => sum + p.totalCost, 0);
    return { totalValue, lowStockCount, unpaidPayables };
  }, [menuItems, purchases]);

  const unpaidPurchases = useMemo(
    () => purchases.filter((p) => p.paymentStatus === 'credit_unpaid'),
    [purchases]
  );

  const handleSubmitPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(purQty);
    const cost = Number(purTotalCost);
    if (!purItemId || qty <= 0 || cost < 0) return;
    onAddPurchase({
      businessDate: purDate,
      itemId: purItemId,
      supplier: purSupplier,
      quantity: qty,
      totalCost: cost,
      paymentStatus: purStatus,
      note: purNote,
    });
    setPurNote('');
    showToast('已登記魚市進貨單，並自動更新庫存與加權平均成本');
  };

  const handleSubmitSpoilage = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(spQty);
    if (!spItemId || qty <= 0) return;
    onAddSpoilage({
      businessDate: spDate,
      itemId: spItemId,
      quantity: qty,
      reason: spReason,
      note: spNote,
    });
    setSpNote('');
    showToast('已登記活體/食材損耗並扣減庫存');
  };

  const openNewItemModal = () => {
    setEditingItem({
      id: generateId('item'),
      name: '',
      category: 'grill',
      pricingMode: 'fixed',
      unit: '盤',
      price: 150,
      costPerUnit: 65,
      stock: 0,
      lowStockThreshold: 5,
      active: true,
      emoji: '🦐',
    });
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    onUpsertMenuItem(editingItem);
    setEditingItem(null);
    showToast(`已儲存品項「${editingItem.name}」`);
  };

  const selectedPurItem = menuItems.find((i) => i.id === purItemId);
  const selectedSpItem = menuItems.find((i) => i.id === spItemId);

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* 庫存總覽指標 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">目前活體/食材庫存總估值</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-teal-400">
            {formatCurrency(stockStats.totalValue)}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">低於安全庫存警戒品項</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-amber-400">
            {stockStats.lowStockCount} 項
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">批發商未結應付帳款（月結賒帳）</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-rose-400">
            {formatCurrency(stockStats.unpaidPayables)}
          </div>
        </div>
      </div>

      {/* 子頁籤切換 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              subTab === 'stock'
                ? 'bg-amber-500 text-slate-950'
                : 'surface-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            即時庫存與菜單設定
          </button>
          <button
            type="button"
            onClick={() => setSubTab('purchase')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
              subTab === 'purchase'
                ? 'bg-teal-500 text-slate-950'
                : 'surface-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <PackagePlus className="h-4 w-4" />
            魚市進貨 / 應付帳款
          </button>
          <button
            type="button"
            onClick={() => setSubTab('spoilage')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
              subTab === 'spoilage'
                ? 'bg-rose-500 text-white'
                : 'surface-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Skull className="h-4 w-4" />
            活體死傷 / 損耗登記
          </button>
        </div>

        {subTab === 'stock' && (
          <button
            type="button"
            onClick={openNewItemModal}
            className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            新增海鮮品項
          </button>
        )}
      </div>

      {/* 子頁籤 1：即時庫存與菜單 */}
      {subTab === 'stock' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">海鮮品項</th>
                  <th className="px-4 py-3">分類 / 計價</th>
                  <th className="px-4 py-3 text-right">目前庫存</th>
                  <th className="px-4 py-3 text-right">單位成本</th>
                  <th className="px-4 py-3 text-right">售價</th>
                  <th className="px-4 py-3 text-right">預估毛利率</th>
                  <th className="px-4 py-3 text-center">狀態</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {menuItems.map((item) => {
                  const isLow = item.stock <= item.lowStockThreshold;
                  const margin =
                    item.price > 0
                      ? (((item.price - item.costPerUnit) / item.price) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <tr key={item.id} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="px-4 py-3 font-bold">
                        <span className="mr-2">{item.emoji}</span>
                        {item.name}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                        {CATEGORY_LABELS[item.category]} ·{' '}
                        {item.pricingMode === 'weight' ? '秤重時價' : '固定'}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right font-bold">
                        <span className={isLow ? 'text-amber-400' : ''}>
                          {item.stock} {item.unit}
                        </span>
                        {isLow && (
                          <AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-amber-400" />
                        )}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right text-[var(--text-secondary)]">
                        {formatCurrency(item.costPerUnit)}/{item.unit}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right font-bold text-amber-400">
                        {formatCurrency(item.price)}/{item.unit}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right text-teal-400">
                        {margin}%
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            item.active
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-slate-500/20 text-slate-400'
                          }`}
                        >
                          {item.active ? '販售中' : '已停售'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingItem({ ...item })}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          編輯
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 子頁籤 2：進貨與應付帳款 */}
      {subTab === 'purchase' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleSubmitPurchase}
            className="surface-card space-y-3 rounded-2xl p-4 lg:col-span-5"
          >
            <h3 className="text-base font-bold">登記魚市批貨進貨單</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">進貨日期</label>
                <input
                  type="date"
                  required
                  value={purDate}
                  onChange={(e) => setPurDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-teal-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">海鮮品項</label>
                <select
                  value={purItemId}
                  onChange={(e) => setPurItemId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-teal-400"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.emoji} {m.name} ({m.unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                供應商 / 魚市攤商
              </label>
              <input
                type="text"
                required
                value={purSupplier}
                onChange={(e) => setPurSupplier(e.target.value)}
                placeholder="例：崁仔頂海產行、東石阿強"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-teal-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  進貨數量 ({selectedPurItem?.unit ?? '單位'})
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={purQty}
                  onChange={(e) => setPurQty(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm font-bold outline-none focus:border-teal-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  批貨總金額 (TWD)
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={purTotalCost}
                  onChange={(e) => setPurTotalCost(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm font-bold outline-none focus:border-teal-400"
                />
              </div>
            </div>

            <div className="elevated-card flex items-center justify-between rounded-xl px-3 py-2 text-xs">
              <span className="text-[var(--text-secondary)]">本次進貨單位成本</span>
              <span className="font-mono-num font-bold text-teal-400">
                {Number(purQty) > 0
                  ? `${formatCurrency(Number(purTotalCost) / Number(purQty))} / ${selectedPurItem?.unit ?? ''}`
                  : '-'}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">付款狀態</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['cash_paid', 'transfer_paid', 'credit_unpaid'] as PurchasePaymentStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPurStatus(st)}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold ${
                        purStatus === st
                          ? 'border-teal-400 bg-teal-500/20 text-teal-400'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {PURCHASE_PAYMENT_LABELS[st]}
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">備註</label>
              <input
                type="text"
                value={purNote}
                onChange={(e) => setPurNote(e.target.value)}
                placeholder="例：活體特大隻、附碎冰"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-teal-400"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-teal-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-teal-400"
            >
              確認進貨入庫
            </button>
          </form>

          <div className="space-y-4 lg:col-span-7">
            {/* 未結應付帳款 */}
            {unpaidPurchases.length > 0 && (
              <div className="surface-card rounded-2xl border-rose-500/30 p-4">
                <h3 className="mb-2.5 text-sm font-bold text-rose-400">
                  待結清月結賒帳 ({unpaidPurchases.length} 筆)
                </h3>
                <div className="space-y-2">
                  {unpaidPurchases.map((p) => (
                    <div
                      key={p.id}
                      className="elevated-card flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-bold">
                          {p.supplier} · {p.itemName} ({p.quantity}
                          {p.unit})
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          進貨日 {p.businessDate} {p.note ? `· ${p.note}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-rose-400">
                          {formatCurrency(p.totalCost)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSettleCreditPurchase(p.id, 'transfer_paid');
                            showToast(`已結清 ${p.supplier} 帳款`);
                          }}
                          className="rounded-lg bg-teal-500 px-2.5 py-1 font-bold text-slate-950 hover:bg-teal-400"
                        >
                          標記匯款結清
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 進貨明細歷史 */}
            <div className="surface-card rounded-2xl p-4">
              <h3 className="mb-3 text-sm font-bold">最近進貨紀錄</h3>
              <div className="space-y-2">
                {purchases.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">尚無進貨紀錄。</p>
                ) : (
                  purchases.map((p) => (
                    <div
                      key={p.id}
                      className="elevated-card flex items-center justify-between rounded-xl px-3 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-bold">
                          {p.businessDate} · {p.itemName} ({p.quantity}
                          {p.unit})
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          {p.supplier} · {PURCHASE_PAYMENT_LABELS[p.paymentStatus]}
                          {p.note ? ` · ${p.note}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-amber-400">
                          {formatCurrency(p.totalCost)}
                        </span>
                        <button
                          type="button"
                          title="刪除進貨單並扣回庫存"
                          onClick={() => {
                            onDeletePurchase(p.id);
                            showToast('已刪除進貨單');
                          }}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 子頁籤 3：活體死傷與損耗 */}
      {subTab === 'spoilage' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleSubmitSpoilage}
            className="surface-card space-y-3 rounded-2xl p-4 lg:col-span-5"
          >
            <h3 className="text-base font-bold">登記活體死傷 / 退冰損耗</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              海鮮折損若未記帳會導致帳面毛利失真，登記後將即時扣除庫存並記入損耗成本。
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">發生日期</label>
                <input
                  type="date"
                  required
                  value={spDate}
                  onChange={(e) => setSpDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-rose-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">損耗品項</label>
                <select
                  value={spItemId}
                  onChange={(e) => setSpItemId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-rose-400"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.emoji} {m.name} (存 {m.stock} {m.unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  折損數量 ({selectedSpItem?.unit ?? ''})
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={spQty}
                  onChange={(e) => setSpQty(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm font-bold outline-none focus:border-rose-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">損耗原因</label>
                <select
                  value={spReason}
                  onChange={(e) => setSpReason(e.target.value as SpoilageReason)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-rose-400"
                >
                  {(Object.keys(SPOILAGE_REASON_LABELS) as SpoilageReason[]).map((r) => (
                    <option key={r} value={r}>
                      {SPOILAGE_REASON_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="elevated-card flex items-center justify-between rounded-xl px-3 py-2 text-xs">
              <span className="text-[var(--text-secondary)]">依單位成本估算損失</span>
              <span className="font-mono-num font-bold text-rose-400">
                {formatCurrency((Number(spQty) || 0) * (selectedSpItem?.costPerUnit ?? 0))}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">原因備註</label>
              <input
                type="text"
                value={spNote}
                onChange={(e) => setSpNote(e.target.value)}
                placeholder="例：水車停電折損、客人退菜重烤"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-rose-500 py-3 text-sm font-extrabold text-white hover:bg-rose-400"
            >
              確認核減庫存並計入損耗
            </button>
          </form>

          <div className="surface-card rounded-2xl p-4 lg:col-span-7">
            <h3 className="mb-3 text-sm font-bold">損耗與報廢明細</h3>
            <div className="space-y-2">
              {spoilages.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">尚無損耗紀錄。</p>
              ) : (
                spoilages.map((s) => (
                  <div
                    key={s.id}
                    className="elevated-card flex items-center justify-between rounded-xl px-3 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold">
                        {s.businessDate} · {s.itemName} (-{s.quantity}
                        {s.unit})
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        {SPOILAGE_REASON_LABELS[s.reason]}
                        {s.note ? ` · ${s.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-rose-400">
                        -{formatCurrency(s.estimatedLoss)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSpoilage(s.id);
                          showToast('已撤銷損耗紀錄並回補庫存');
                        }}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 新增 / 編輯海鮮品項 Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveItem}
            className="surface-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">編輯海鮮品項資料</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">選擇圖示</label>
                <div className="flex flex-wrap gap-1.5">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEditingItem({ ...editingItem, emoji: em })}
                      className={`rounded-lg p-2 text-lg ${
                        editingItem.emoji === em
                          ? 'bg-amber-500/30 ring-2 ring-amber-400'
                          : 'bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">品項名稱</label>
                  <input
                    type="text"
                    required
                    value={editingItem.name}
                    onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">分類</label>
                  <select
                    value={editingItem.category}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, category: e.target.value as MenuCategory })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-amber-400"
                  >
                    {(Object.keys(CATEGORY_LABELS) as MenuCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">計價方式</label>
                  <select
                    value={editingItem.pricingMode}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        pricingMode: e.target.value as PricingMode,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-amber-400"
                  >
                    <option value="fixed">固定份量計價</option>
                    <option value="weight">活體秤重時價</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    計價單位 (盤/隻/台兩/斤)
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.unit}
                    onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">預設售價</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingItem.price}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })
                    }
                    className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-bold outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">單位進貨成本</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={editingItem.costPerUnit}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, costPerUnit: Number(e.target.value) || 0 })
                    }
                    className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-bold outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">目前庫存調整</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={editingItem.stock}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, stock: Number(e.target.value) || 0 })
                    }
                    className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-bold outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">低庫存警示門檻</label>
                  <input
                    type="number"
                    min="0"
                    value={editingItem.lowStockThreshold}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        lowStockThreshold: Number(e.target.value) || 0,
                      })
                    }
                    className="font-mono-num w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-bold outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={editingItem.active}
                  onChange={(e) => setEditingItem({ ...editingItem, active: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
                在點單收銀台顯示販售此品項
              </label>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="flex-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-sm font-bold"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
              >
                儲存品項
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
