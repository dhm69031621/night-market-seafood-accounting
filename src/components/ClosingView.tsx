import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Lock,
} from 'lucide-react';
import { AccountingState, DailyClosingRecord } from '../types/accounting';
import {
  buildDailyClosingRecord,
  computeDailyCashSummary,
  formatCurrency,
  getLocalBusinessDate,
} from '../utils/accounting';

interface ClosingViewProps {
  state: AccountingState;
  onSaveClosing: (record: DailyClosingRecord) => void;
}

const DENOMINATIONS = [1000, 500, 100, 50, 10, 5, 1] as const;

export const ClosingView: React.FC<ClosingViewProps> = ({ state, onSaveClosing }) => {
  const today = getLocalBusinessDate();
  const [targetDate, setTargetDate] = useState(today);
  const [openingFloatInput, setOpeningFloatInput] = useState(String(state.defaultOpeningFloat));
  const [actualCashInput, setActualCashInput] = useState('');
  const [note, setNote] = useState('');
  const [showDenomHelper, setShowDenomHelper] = useState(false);
  const [denomCounts, setDenomCounts] = useState<Record<number, number>>({
    1000: 0,
    500: 0,
    100: 0,
    50: 0,
    10: 0,
    5: 0,
    1: 0,
  });
  const [toast, setToast] = useState<string | null>(null);

  const openingFloat = Math.max(0, Number(openingFloatInput) || 0);
  const summary = useMemo(
    () => computeDailyCashSummary(state, targetDate, openingFloat),
    [state, targetDate, openingFloat]
  );

  const existingClosing = useMemo(
    () => state.closings.find((c) => c.businessDate === targetDate),
    [state.closings, targetDate]
  );

  const denomTotal = useMemo(
    () => DENOMINATIONS.reduce((sum, d) => sum + d * (denomCounts[d] || 0), 0),
    [denomCounts]
  );

  const actualCash =
    actualCashInput !== '' ? Math.max(0, Number(actualCashInput) || 0) : summary.expectedCash;
  const variance = Math.round(actualCash - summary.expectedCash);

  const handleApplyDenoms = () => {
    setActualCashInput(String(denomTotal));
    setShowDenomHelper(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const record = buildDailyClosingRecord(summary, openingFloat, actualCash, note);
    onSaveClosing(record);
    setToast(`已完成 ${targetDate} 日結對帳並封存！`);
    setTimeout(() => setToast(null), 2800);
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* 頂部營業日與狀態警告 */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <ClipboardCheck className="h-6 w-6 text-amber-400" />
          <div>
            <h2 className="text-base font-bold">收攤日結與現金對帳</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              核對現金盒、LINE Pay / 街口數位收款，一分鐘完成今日關帳
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[var(--text-secondary)]">選擇營業日</label>
          <input
            type="date"
            value={targetDate}
            onChange={(e) => {
              setTargetDate(e.target.value);
              setActualCashInput('');
            }}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm font-semibold outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {summary.openOrderCount > 0 && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>
            注意：{targetDate} 尚有 <strong>{summary.openOrderCount} 筆未結帳掛單</strong>
            （合計 {formatCurrency(summary.openOrderAmount)}），建議先回「點單收銀」結清或作廢再日結。
          </span>
        </div>
      )}

      {existingClosing && (
        <div className="flex items-center justify-between rounded-2xl border border-teal-500/30 bg-teal-500/10 px-4 py-3 text-xs text-teal-300">
          <span>
            此營業日已於 {new Date(existingClosing.closedAt).toLocaleString('zh-TW')} 封存日結（當時實點現金{' '}
            {formatCurrency(existingClosing.actualCash)}，溢缺 {formatCurrency(existingClosing.cashVariance)}）。再次儲存將覆蓋更新。
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 左側：帳面收支瀑布對帳表 */}
        <div className="surface-card space-y-4 rounded-2xl p-5 lg:col-span-6">
          <h3 className="text-sm font-bold text-[var(--text-secondary)]">1. 帳面現金與數位入帳試算</h3>

          <div className="elevated-card space-y-2.5 rounded-xl p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">開攤備用金（零錢盒）</span>
              <input
                type="number"
                min="0"
                value={openingFloatInput}
                onChange={(e) => setOpeningFloatInput(e.target.value)}
                className="font-mono-num w-32 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-2.5 py-1 text-right font-bold outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">
                ＋ 當日現金營業額 ({summary.paidOrderCount} 筆總單內之現金)
              </span>
              <span className="font-mono-num font-bold text-emerald-400">
                +{formatCurrency(summary.cashRevenue)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">－ 當日現金現結批貨支出</span>
              <span className="font-mono-num font-bold text-rose-400">
                -{formatCurrency(summary.cashPurchases)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">－ 當日現金盒直付營業費用</span>
              <span className="font-mono-num font-bold text-rose-400">
                -{formatCurrency(summary.cashExpenses)}
              </span>
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-2.5 flex items-center justify-between">
              <span className="font-bold">＝ 系統應有現金總額</span>
              <span className="font-mono-num text-2xl font-extrabold text-amber-400">
                {formatCurrency(summary.expectedCash)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              非現金數位收款對帳（應入帳至商家帳戶）
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="elevated-card rounded-xl p-3">
                <div className="text-[var(--text-secondary)]">LINE Pay</div>
                <div className="font-mono-num mt-1 text-base font-bold text-emerald-400">
                  {formatCurrency(summary.linePayRevenue)}
                </div>
              </div>
              <div className="elevated-card rounded-xl p-3">
                <div className="text-[var(--text-secondary)]">街口支付</div>
                <div className="font-mono-num mt-1 text-base font-bold text-teal-400">
                  {formatCurrency(summary.jkoPayRevenue)}
                </div>
              </div>
              <div className="elevated-card rounded-xl p-3">
                <div className="text-[var(--text-secondary)]">台灣 Pay/轉帳</div>
                <div className="font-mono-num mt-1 text-base font-bold text-sky-400">
                  {formatCurrency(summary.transferRevenue)}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-4 py-2.5 text-sm">
              <span className="font-semibold text-[var(--text-secondary)]">當日全通路總營業額</span>
              <span className="font-mono-num text-lg font-extrabold text-[var(--text-primary)]">
                {formatCurrency(summary.totalRevenue)}
              </span>
            </div>
          </div>
        </div>

        {/* 右側：實際點鈔與日結封存 */}
        <form onSubmit={handleSave} className="surface-card space-y-4 rounded-2xl p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-secondary)]">2. 實地盤點與現金溢缺</h3>
            <button
              type="button"
              onClick={() => setShowDenomHelper((v) => !v)}
              className="flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-teal-400 hover:bg-[var(--bg-hover)]"
            >
              <Calculator className="h-3.5 w-3.5" />
              {showDenomHelper ? '收起點鈔器' : '開啟面額點鈔器'}
            </button>
          </div>

          {showDenomHelper && (
            <div className="elevated-card space-y-2 rounded-xl p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DENOMINATIONS.map((d) => (
                  <div key={d} className="flex items-center justify-between gap-1 rounded-lg bg-[var(--bg-app)] px-2 py-1.5 text-xs">
                    <span className="font-mono-num font-bold text-amber-400">${d}</span>
                    <input
                      type="number"
                      min="0"
                      value={denomCounts[d] || ''}
                      onChange={(e) =>
                        setDenomCounts((prev) => ({
                          ...prev,
                          [d]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="0"
                      className="font-mono-num w-12 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-right outline-none"
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="font-mono-num font-bold text-teal-400">
                  點鈔合計：{formatCurrency(denomTotal)}
                </span>
                <button
                  type="button"
                  onClick={handleApplyDenoms}
                  className="rounded-lg bg-teal-500 px-3 py-1 font-bold text-slate-950"
                >
                  套用此實點金額
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              實際點算現金總額（含開攤零錢盒，留空預設為應有現金）
            </label>
            <input
              type="number"
              min="0"
              value={actualCashInput}
              onChange={(e) => setActualCashInput(e.target.value)}
              placeholder={String(summary.expectedCash)}
              className="font-mono-num w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-3 text-2xl font-extrabold outline-none focus:border-amber-400"
            />
          </div>

          <div
            className={`flex items-center justify-between rounded-xl px-4 py-3 ${
              variance === 0
                ? 'bg-emerald-500/15 text-emerald-400'
                : variance > 0
                  ? 'bg-sky-500/15 text-sky-400'
                  : 'bg-rose-500/15 text-rose-400'
            }`}
          >
            <span className="text-sm font-bold">
              現金對帳結果（{variance === 0 ? '帳實完全相符' : variance > 0 ? '溢款多錢' : '短少缺款'}）
            </span>
            <span className="font-mono-num text-xl font-extrabold">
              {variance > 0 ? `+${formatCurrency(variance)}` : formatCurrency(variance)}
            </span>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              交接備註 / 明日補貨提醒
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例：活蝦剩餘量少，明日清晨 5 點魚市需補貨 5 斤..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
            />
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400"
          >
            <Lock className="h-4 w-4" />
            封存 {targetDate} 日結報表
          </button>
        </form>
      </div>

      {/* 歷史日結封存紀錄 */}
      <div className="surface-card rounded-2xl p-4">
        <h3 className="mb-3 text-sm font-bold">歷史日結紀錄 ({state.closings.length} 天)</h3>
        {state.closings.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">尚無封存日結紀錄。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3 py-2">營業日</th>
                  <th className="px-3 py-2 text-right">單數</th>
                  <th className="px-3 py-2 text-right">總營業額</th>
                  <th className="px-3 py-2 text-right">應有現金</th>
                  <th className="px-3 py-2 text-right">實點現金</th>
                  <th className="px-3 py-2 text-right">現金溢缺</th>
                  <th className="px-3 py-2">備註</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {state.closings.map((c) => (
                  <tr key={c.id}>
                    <td className="font-mono-num px-3 py-2.5 font-bold">{c.businessDate}</td>
                    <td className="font-mono-num px-3 py-2.5 text-right">{c.orderCount}</td>
                    <td className="font-mono-num px-3 py-2.5 text-right font-bold text-amber-400">
                      {formatCurrency(c.totalRevenue)}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right">
                      {formatCurrency(c.expectedCash)}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right font-bold">
                      {formatCurrency(c.actualCash)}
                    </td>
                    <td
                      className={`font-mono-num px-3 py-2.5 text-right font-bold ${
                        c.cashVariance === 0
                          ? 'text-emerald-400'
                          : c.cashVariance > 0
                            ? 'text-sky-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {c.cashVariance > 0 ? `+${formatCurrency(c.cashVariance)}` : formatCurrency(c.cashVariance)}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5 text-[var(--text-secondary)]">
                      {c.note ?? '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
