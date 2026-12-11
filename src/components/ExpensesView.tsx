import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Flame, Trash2, Wallet } from 'lucide-react';
import { ExpenseCategory, ExpenseRecord } from '../types/accounting';
import {
  EXPENSE_CATEGORY_LABELS,
  formatCurrency,
  getLocalBusinessDate,
} from '../utils/accounting';

interface ExpensesViewProps {
  expenses: ExpenseRecord[];
  onAddExpense: (params: {
    businessDate?: string;
    category: ExpenseCategory;
    title: string;
    amount: number;
    paidFromCashDrawer: boolean;
    note?: string;
  }) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const EXPENSE_PRESETS: { category: ExpenseCategory; title: string; defaultAmount: number }[] = [
  { category: 'stall_rent', title: '夜市當日攤位租金', defaultAmount: 800 },
  { category: 'ice_packaging', title: '碎冰塊 + 免洗餐具竹籤', defaultAmount: 400 },
  { category: 'gas_charcoal', title: '木炭 / 瓦斯補桶', defaultAmount: 550 },
  { category: 'seasoning', title: '蒜頭 / 九層塔 / 檸檬調味料', defaultAmount: 350 },
  { category: 'staff_wage', title: '晚班工讀生薪資', defaultAmount: 1000 },
];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  onAddExpense,
  onDeleteExpense,
}) => {
  const today = getLocalBusinessDate();
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState<ExpenseCategory>('ice_packaging');
  const [title, setTitle] = useState('碎冰塊 + 餐盒竹籤');
  const [amount, setAmount] = useState('400');
  const [paidFromCashDrawer, setPaidFromCashDrawer] = useState(true);
  const [note, setNote] = useState('');

  // 時薪快速計算機（店員薪資類別時顯示）
  const [hourlyRate, setHourlyRate] = useState('200');
  const [hoursWorked, setHoursWorked] = useState('5');

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const todayExpenses = useMemo(
    () => expenses.filter((e) => e.businessDate === today),
    [expenses, today]
  );

  const todayTotal = useMemo(
    () => todayExpenses.reduce((s, e) => s + e.amount, 0),
    [todayExpenses]
  );

  const todayCashDrawerTotal = useMemo(
    () => todayExpenses.filter((e) => e.paidFromCashDrawer).reduce((s, e) => s + e.amount, 0),
    [todayExpenses]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numAmount) || numAmount <= 0) return;

    onAddExpense({
      businessDate: date,
      category,
      title,
      amount: numAmount,
      paidFromCashDrawer,
      note,
    });
    setNote('');
    showToast(`已記錄費用「${title}」 ${formatCurrency(numAmount)}`);
  };

  const applyPreset = (preset: (typeof EXPENSE_PRESETS)[number]) => {
    setCategory(preset.category);
    setTitle(preset.title);
    setAmount(String(preset.defaultAmount));
  };

  const applyWageCalc = () => {
    const rate = Number(hourlyRate) || 0;
    const hrs = Number(hoursWorked) || 0;
    const total = Math.round(rate * hrs);
    setAmount(String(total));
    setTitle(`晚班工讀薪資 (${hrs}小時 @ $${rate})`);
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">今日營業費用總計</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-amber-400">
            {formatCurrency(todayTotal)}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">今日從現金盒直付（影響日結）</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-rose-400">
            {formatCurrency(todayCashDrawerTotal)}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-[var(--text-secondary)]">累計總筆數</div>
          <div className="font-mono-num mt-1 text-2xl font-extrabold text-teal-400">
            {expenses.length} 筆
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 新增費用表單 */}
        <form
          onSubmit={handleSubmit}
          className="surface-card space-y-3.5 rounded-2xl p-4 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-amber-400" />
            <h3 className="text-base font-bold">快速記一筆營業費用</h3>
          </div>

          <div>
            <div className="mb-1.5 text-xs text-[var(--text-secondary)]">夜市常用快捷項目</div>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {p.title}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">支出日期</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">費用類別</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
              >
                {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {category === 'staff_wage' && (
            <div className="elevated-card space-y-2 rounded-xl p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-teal-400">
                <Calculator className="h-3.5 w-3.5" />
                <span>工讀生時薪快速計算</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  placeholder="時薪"
                  className="font-mono-num rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1.5 text-xs outline-none"
                />
                <input
                  type="number"
                  step="0.5"
                  value={hoursWorked}
                  onChange={(e) => setHoursWorked(e.target.value)}
                  placeholder="時數"
                  className="font-mono-num rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1.5 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={applyWageCalc}
                  className="rounded-lg bg-teal-500 text-xs font-bold text-slate-950 hover:bg-teal-400"
                >
                  套用金額
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">費用摘要說明</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例：買碎冰 3 包、換桶裝瓦斯"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">金額 (TWD)</label>
            <input
              type="number"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono-num w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-lg font-bold outline-none focus:border-amber-400"
            />
          </div>

          <label className="elevated-card flex cursor-pointer items-start gap-2.5 rounded-xl p-3">
            <input
              type="checkbox"
              checked={paidFromCashDrawer}
              onChange={(e) => setPaidFromCashDrawer(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-amber-500"
            />
            <div className="text-xs">
              <div className="font-bold text-[var(--text-primary)]">
                直接從「收銀現金盒」拿錢支付
              </div>
              <div className="text-[var(--text-secondary)]">
                勾選後，收攤日結的「應有現金」會自動扣除此筆支出；若為老闆銀行轉帳或月底結算請取消勾選。
              </div>
            </div>
          </label>

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">備註 (選填)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="備註單據或經手人"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-amber-400"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
          >
            新增營業費用
          </button>
        </form>

        {/* 費用列表 */}
        <div className="surface-card rounded-2xl p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold">費用支出流水紀錄</h3>
            <span className="text-xs text-[var(--text-secondary)]">依最新日期排序</span>
          </div>
          <div className="space-y-2">
            {expenses.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center text-xs text-[var(--text-muted)]">
                <Wallet className="mb-2 h-7 w-7 opacity-40" />
                尚無任何營業費用紀錄
              </div>
            ) : (
              expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="elevated-card flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-bold">
                      <span>{exp.businessDate}</span>
                      <span className="rounded-md bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-amber-400">
                        {EXPENSE_CATEGORY_LABELS[exp.category]}
                      </span>
                      <span className="truncate text-sm">{exp.title}</span>
                    </div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">
                      {exp.paidFromCashDrawer ? '現金盒直付' : '匯款 / 老闆墊付'}
                      {exp.note ? ` · ${exp.note}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-sm font-extrabold text-rose-400">
                      -{formatCurrency(exp.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteExpense(exp.id);
                        showToast('已刪除該筆費用');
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
  );
};
