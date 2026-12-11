import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  PieChart,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { AccountingState, PaymentMethod } from '../types/accounting';
import {
  addDays,
  computeDailyTrend,
  computeItemPerformance,
  computeProfitAndLoss,
  EXPENSE_CATEGORY_LABELS,
  exportLedgerCsv,
  formatCurrency,
  getLocalBusinessDate,
  PAYMENT_METHOD_LABELS,
  PURCHASE_PAYMENT_LABELS,
  SPOILAGE_REASON_LABELS,
} from '../utils/accounting';

interface ReportsViewProps {
  state: AccountingState;
  onUpdateSettings: (stallName: string, defaultOpeningFloat: number) => void;
  onLoadDemoData: () => void;
  onResetToEmpty: () => void;
  onImportJsonState: (nextState: AccountingState) => void;
}

const PAYMENT_COLORS: Record<PaymentMethod, string> = {
  cash: '#f59e0b',
  linepay: '#10b981',
  jkopay: '#2dd4bf',
  transfer: '#38bdf8',
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  state,
  onUpdateSettings,
  onLoadDemoData,
  onResetToEmpty,
  onImportJsonState,
}) => {
  const today = getLocalBusinessDate();
  const [rangePreset, setRangePreset] = useState<'today' | '7d' | '30d' | 'all' | 'custom'>('7d');
  const [customStart, setCustomStart] = useState(addDays(today, -6));
  const [customEnd, setCustomEnd] = useState(today);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'sale' | 'purchase' | 'spoilage' | 'expense'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [stallNameInput, setStallNameInput] = useState(state.stallName);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const { startDate, endDate } = useMemo(() => {
    if (rangePreset === 'today') return { startDate: today, endDate: today };
    if (rangePreset === '7d') return { startDate: addDays(today, -6), endDate: today };
    if (rangePreset === '30d') return { startDate: addDays(today, -29), endDate: today };
    if (rangePreset === 'all') return { startDate: '2000-01-01', endDate: '2099-12-31' };
    return {
      startDate: customStart <= customEnd ? customStart : customEnd,
      endDate: customStart <= customEnd ? customEnd : customStart,
    };
  }, [rangePreset, today, customStart, customEnd]);

  const pnl = useMemo(
    () => computeProfitAndLoss(state, startDate, endDate),
    [state, startDate, endDate]
  );

  const itemPerf = useMemo(
    () => computeItemPerformance(state, startDate, endDate),
    [state, startDate, endDate]
  );

  const trend = useMemo(() => {
    if (rangePreset === 'all') {
      return computeDailyTrend(state, addDays(today, -13), today);
    }
    return computeDailyTrend(state, startDate, endDate);
  }, [state, startDate, endDate, rangePreset, today]);

  const maxTrendVal = useMemo(() => {
    const maxRev = Math.max(...trend.map((t) => t.revenue), 1000);
    return maxRev;
  }, [trend]);

  // 圓環圖分段
  const donutSegments = useMemo(() => {
    const methods: PaymentMethod[] = ['cash', 'linepay', 'jkopay', 'transfer'];
    const total = methods.reduce((s, m) => s + pnl.paymentBreakdown[m], 0);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return methods.map((m) => {
      const val = pnl.paymentBreakdown[m];
      const pct = total > 0 ? val / total : 0;
      const strokeDasharray = `${pct * circumference} ${circumference}`;
      const strokeDashoffset = -offset * circumference;
      offset += pct;
      return {
        method: m,
        value: val,
        pct: Number((pct * 100).toFixed(1)),
        strokeDasharray,
        strokeDashoffset,
        color: PAYMENT_COLORS[m],
      };
    });
  }, [pnl]);

  // 帳務總流水明細
  const ledgerRows = useMemo(() => {
    const inRange = (d: string) => d >= startDate && d <= endDate;
    type Row = {
      id: string;
      date: string;
      type: 'sale' | 'purchase' | 'spoilage' | 'expense';
      badge: string;
      title: string;
      subtitle: string;
      amount: number;
    };
    const rows: Row[] = [];

    for (const o of state.orders) {
      if (o.status !== 'paid' || !inRange(o.businessDate)) continue;
      rows.push({
        id: o.id,
        date: o.businessDate,
        type: 'sale',
        badge: '銷貨收入',
        title: `${o.orderNo} · ${o.tableLabel}`,
        subtitle: `${PAYMENT_METHOD_LABELS[o.paymentMethod ?? 'cash']} · ${o.items
          .map((i) => `${i.name}×${i.pricingMode === 'weight' ? `${i.weight}${i.unit}` : i.quantity}`)
          .join('、')}`,
        amount: o.totalAmount,
      });
    }

    for (const p of state.purchases) {
      if (!inRange(p.businessDate)) continue;
      rows.push({
        id: p.id,
        date: p.businessDate,
        type: 'purchase',
        badge: '批貨進貨',
        title: `${p.itemName} (${p.quantity}${p.unit})`,
        subtitle: `${p.supplier} · ${PURCHASE_PAYMENT_LABELS[p.paymentStatus]}`,
        amount: -p.totalCost,
      });
    }

    for (const s of state.spoilages) {
      if (!inRange(s.businessDate)) continue;
      rows.push({
        id: s.id,
        date: s.businessDate,
        type: 'spoilage',
        badge: '損耗報廢',
        title: `${s.itemName} (-${s.quantity}${s.unit})`,
        subtitle: `${SPOILAGE_REASON_LABELS[s.reason]}${s.note ? ` · ${s.note}` : ''}`,
        amount: -s.estimatedLoss,
      });
    }

    for (const e of state.expenses) {
      if (!inRange(e.businessDate)) continue;
      rows.push({
        id: e.id,
        date: e.businessDate,
        type: 'expense',
        badge: EXPENSE_CATEGORY_LABELS[e.category],
        title: e.title,
        subtitle: e.paidFromCashDrawer ? '現金盒直付' : '匯款 / 老闆墊付',
        amount: -e.amount,
      });
    }

    return rows
      .filter((r) => (ledgerFilter === 'all' ? true : r.type === ledgerFilter))
      .filter((r) => {
        if (!ledgerSearch.trim()) return true;
        const q = ledgerSearch.trim().toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.subtitle.toLowerCase().includes(q) ||
          r.badge.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state, startDate, endDate, ledgerFilter, ledgerSearch]);

  const handleDownloadCsv = () => {
    const csv = exportLedgerCsv(state, startDate, endDate);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `夜市海鮮帳務明細_${startDate}_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已匯出 CSV 會計報表（Excel 可直接開啟）');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `海味夜市帳房備份_${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已匯出完整 JSON 備份檔');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AccountingState;
        if (parsed && Array.isArray(parsed.menuItems) && Array.isArray(parsed.orders)) {
          onImportJsonState(parsed);
          setStallNameInput(parsed.stallName);
          showToast('已成功還原 JSON 帳務資料！');
        } else {
          showToast('JSON 格式不符，請確認檔案為本系統匯出備份');
        }
      } catch {
        showToast('讀取 JSON 檔案失敗');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* 期間篩選與匯出 */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: '今日' },
              { id: '7d', label: '近 7 日' },
              { id: '30d', label: '近 30 日' },
              { id: 'all', label: '全部紀錄' },
              { id: 'custom', label: '自訂區間' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setRangePreset(p.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                rangePreset === p.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}

          {rangePreset === 'custom' && (
            <div className="flex items-center gap-1.5 pl-1 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1"
              />
              <span>~</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="flex items-center gap-1.5 rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-teal-400"
        >
          <FileSpreadsheet className="h-4 w-4" />
          匯出 Excel CSV 報表
        </button>
      </div>

      {/* P&L 核心損益 KPI */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">營業總收入 ({pnl.paidOrderCount} 單)</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-amber-400">
            {formatCurrency(pnl.revenue)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            平均客單價 {formatCurrency(pnl.avgOrderValue)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">銷貨成本 ＋ 活體損耗</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-rose-400">
            {formatCurrency(pnl.cogs + pnl.spoilageLoss)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            食材 {formatCurrency(pnl.cogs)} · 損耗 {formatCurrency(pnl.spoilageLoss)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">營業毛利與毛利率</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-teal-400">
            {formatCurrency(pnl.grossProfit)}
          </div>
          <div className="mt-1 text-xs text-teal-400">毛利率 {pnl.grossMarginPct}%</div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">稅前營業淨利（扣營業費用）</div>
          <div
            className={`font-mono-num mt-1 text-2xl font-extrabold ${
              pnl.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(pnl.netProfit)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            淨利率 {pnl.netMarginPct}% · 費用 {formatCurrency(pnl.operatingExpenses)}
          </div>
        </div>
      </div>

      {/* 趨勢長條圖 & 收款方式圓環圖 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-4 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-bold">每日營業額與淨利趨勢</h3>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" /> 營業額
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-400" /> 淨利
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[460px]">
              <svg viewBox="0 0 640 210" className="h-52 w-full">
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 170 - ratio * 140;
                  return (
                    <g key={ratio}>
                      <line
                        x1="48"
                        y1={y}
                        x2="625"
                        y2={y}
                        stroke="currentColor"
                        className="text-slate-700/40"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="42"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[var(--text-muted)] text-[10px]"
                      >
                        {Math.round((maxTrendVal * ratio) / 1000 * 10) / 10}k
                      </text>
                    </g>
                  );
                })}

                {trend.map((pt, idx) => {
                  const slotW = 570 / Math.max(1, trend.length);
                  const barW = Math.min(20, Math.max(6, slotW * 0.35));
                  const xCenter = 56 + idx * slotW + slotW / 2;
                  const revH = Math.max(2, (pt.revenue / maxTrendVal) * 140);
                  const profitH = Math.max(2, (Math.max(0, pt.netProfit) / maxTrendVal) * 140);

                  return (
                    <g key={pt.date}>
                      <rect
                        x={xCenter - barW - 1}
                        y={170 - revH}
                        width={barW}
                        height={revH}
                        rx="3"
                        fill="#f59e0b"
                        opacity="0.9"
                      >
                        <title>{`${pt.date} 營業額 ${formatCurrency(pt.revenue)}`}</title>
                      </rect>
                      <rect
                        x={xCenter + 1}
                        y={170 - profitH}
                        width={barW}
                        height={profitH}
                        rx="3"
                        fill={pt.netProfit >= 0 ? '#2dd4bf' : '#fb7185'}
                      >
                        <title>{`${pt.date} 淨利 ${formatCurrency(pt.netProfit)}`}</title>
                      </rect>
                      {(trend.length <= 14 || idx % 3 === 0) && (
                        <text
                          x={xCenter}
                          y="190"
                          textAnchor="middle"
                          className="fill-[var(--text-muted)] text-[10px]"
                        >
                          {pt.date.slice(5)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* 收款方式佔比圓環圖 */}
        <div className="surface-card flex flex-col justify-between rounded-2xl p-4 lg:col-span-4">
          <div className="mb-2 flex items-center gap-2">
            <PieChart className="h-4 w-4 text-teal-400" />
            <h3 className="text-sm font-bold">收款方式結構佔比</h3>
          </div>

          <div className="flex items-center justify-center py-2">
            <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90">
              <circle
                cx="70"
                cy="70"
                r="52"
                fill="transparent"
                stroke="currentColor"
                className="text-slate-700/30"
                strokeWidth="18"
              />
              {donutSegments.map(
                (seg) =>
                  seg.value > 0 && (
                    <circle
                      key={seg.method}
                      cx="70"
                      cy="70"
                      r="52"
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={seg.strokeDashoffset}
                    />
                  )
              )}
            </svg>
          </div>

          <div className="space-y-1.5 text-xs">
            {donutSegments.map((seg) => (
              <div key={seg.method} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span>{PAYMENT_METHOD_LABELS[seg.method]}</span>
                </div>
                <div className="font-mono-num font-bold">
                  {formatCurrency(seg.value)}{' '}
                  <span className="text-[var(--text-muted)]">({seg.pct}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 海鮮品項銷售與毛利排行 */}
      <div className="surface-card rounded-2xl p-4">
        <h3 className="mb-3 text-sm font-bold">海鮮品項銷售與毛利貢獻排行</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2">品項名稱</th>
                <th className="px-3 py-2 text-right">累計銷量</th>
                <th className="px-3 py-2 text-right">銷售營收</th>
                <th className="px-3 py-2 text-right">食材成本</th>
                <th className="px-3 py-2 text-right">死傷損耗</th>
                <th className="px-3 py-2 text-right">實際毛利</th>
                <th className="px-3 py-2 text-right">毛利率</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {itemPerf.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-[var(--text-muted)]">
                    此期間尚無銷售紀錄
                  </td>
                </tr>
              ) : (
                itemPerf.map((row) => (
                  <tr key={row.itemId} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="px-3 py-2.5 font-bold">{row.name}</td>
                    <td className="font-mono-num px-3 py-2.5 text-right">
                      {row.soldQty} {row.unit}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right font-bold text-amber-400">
                      {formatCurrency(row.revenue)}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatCurrency(row.cost)}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right text-rose-400">
                      {row.spoilageLoss > 0 ? `-${formatCurrency(row.spoilageLoss)}` : '$0'}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right font-bold text-teal-400">
                      {formatCurrency(row.profit)}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right">{row.marginPct}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 帳務流水總帳 */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">帳務流水總帳明細 ({ledgerRows.length} 筆)</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'sale', label: '銷貨' },
                  { id: 'purchase', label: '進貨' },
                  { id: 'spoilage', label: '損耗' },
                  { id: 'expense', label: '費用' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLedgerFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    ledgerFilter === f.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="搜尋摘要或供應商..."
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1 pl-8 pr-3 text-xs outline-none focus:border-amber-400"
              />
            </div>
          </div>
        </div>

        <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {ledgerRows.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">無符合條件之帳務明細</p>
          ) : (
            ledgerRows.map((row) => (
              <div
                key={row.id}
                className="elevated-card flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="font-mono-num text-[var(--text-muted)]">{row.date}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        row.type === 'sale'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : row.type === 'purchase'
                            ? 'bg-sky-500/15 text-sky-400'
                            : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {row.badge}
                    </span>
                    <span className="truncate">{row.title}</span>
                  </div>
                  <div className="truncate text-[var(--text-secondary)]">{row.subtitle}</div>
                </div>
                <span
                  className={`font-mono-num shrink-0 text-sm font-extrabold ${
                    row.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {row.amount >= 0 ? `+${formatCurrency(row.amount)}` : formatCurrency(row.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 攤位設定與資料備份管理 */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-bold">攤位設定與會計資料備份管理</h3>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">攤位 / 店鋪名稱</label>
              <input
                type="text"
                value={stallNameInput}
                onChange={(e) => setStallNameInput(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings(stallNameInput, state.defaultOpeningFloat);
                showToast('已更新攤位名稱');
              }}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              儲存
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              備份 JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold hover:bg-[var(--bg-hover)]"
            >
              <Upload className="h-3.5 w-3.5" />
              還原 JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                onLoadDemoData();
                showToast('已重新載入 6 天夜市模擬示範資料');
              }}
              className="flex items-center gap-1.5 rounded-xl bg-teal-500/15 px-3 py-2 text-xs font-bold text-teal-400 hover:bg-teal-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              載入示範資料
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('確定要清空所有訂單、進貨、費用與日結紀錄，重新開帳嗎？（菜單會保留）')) {
                  onResetToEmpty();
                  showToast('已清空所有帳務流水，可開始正式記帳');
                }
              }}
              className="flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              清空重新開帳
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
