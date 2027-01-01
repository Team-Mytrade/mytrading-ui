import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { TrendingUp } from "lucide-react";
import { language, t } from "../../i18n/i18n";
import { formatMoney } from "../../company/format";
import { INVOICE_API } from "./invoiceShared";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";

// Budget overrun (smart check budget.overrun-alert): the server sends kinds and figures, the wording is here so it reads in Arabic.

export interface WatchDriver { entryId: number; entryNumber: string | null; date: string; description: string | null; source: string | null; amount: number }
export interface WatchLine {
  kind: "OVER" | "MONTH_OVER" | "UNBUDGETED"; accountId: number; accountCode: string | null; accountName: string;
  planToDate: number; actualToDate: number; over: number; yearPlan: number; yearAtThisPace: number | null;
  monthPlan: number; monthActual: number; worstMonth: string | null; worstMonthOver: number | null; drivers: WatchDriver[];
}
export interface WatchBehind {
  accountId: number; accountCode: string | null; accountName: string; planToDate: number; actualToDate: number; shortBy: number; yearPlan: number;
  yearAtThisPace: number; monthsLeft: number; neededPerMonth: number; worstMonth: string | null; worstMonthShort: number | null; lastYear: number | null;
}
export interface Watch {
  budgetId: number; name: string; costCentreCode: string | null; costCentreName: string | null; fromMonth: string; toMonth: string;
  daysGone: number; planToDate: number; actualToDate: number; yearPlan: number; minimum: number; lines: WatchLine[];
  /** Missing from an older server, null when the budget plans no income. */
  income?: { planToDate: number; actualToDate: number; yearPlan: number; minimum: number; behind: WatchBehind[] } | null;
}
export interface BudgetWatch { on: boolean; asOf: string | null; budgets: Watch[] }

const AR: Record<string, string> = {
  "Running ahead of budget": "إنفاق يسبق الموازنة",
  "Whole company": "الشركة كلها",
  "Every running budget is on plan so far.": "كل موازنة جارية ضمن الخطة حتى الآن.",
  "Spent so far {actual} against {plan} planned so far: {over} ahead.": "المنفق حتى الآن {actual} مقابل المخطط حتى الآن {plan}: متقدم بمقدار {over}.",
  "At this pace the year ends near {pace} against {year}.": "بهذه الوتيرة تنتهي السنة قرب {pace} مقابل {year}.",
  "Furthest over in {month}, by {amount}.": "أكبر تجاوز في {month}، بمقدار {amount}.",
  "This month {actual} already, above the whole month's plan of {plan}.": "هذا الشهر {actual} حتى الآن، فوق خطة الشهر كله البالغة {plan}.",
  "{actual} spent with no plan for this account this year.": "أُنفق {actual} بلا خطة لهذا الحساب هذه السنة.",
  "Largest postings": "أكبر القيود",
  "Against the budget so far": "مقارنة بالموازنة حتى الآن",
  "Income behind plan": "دخل متأخر عن الخطة",
  "All planned income so far: {actual} against {plan}.": "كل الدخل المخطط حتى الآن: {actual} مقابل {plan}.",
  "Came in so far {actual} against {plan} planned so far: {short} short.": "ما تحقق حتى الآن {actual} مقابل المخطط حتى الآن {plan}: أقل بمقدار {short}.",
  "To reach the year's plan, each of the {n} months left, this one included, needs {amount}.": "لبلوغ خطة السنة يلزم {amount} في كل شهر من الأشهر الباقية، ومنها هذا الشهر (عددها {n}).",
  "To reach the year's plan, this last month needs {amount}.": "لبلوغ خطة السنة يلزم هذا الشهر الأخير {amount}.",
  "Furthest short in {month}, by {amount}.": "أكبر نقص في {month}، بمقدار {amount}.",
  "The same time last year: {amount}.": "في المدة نفسها من العام الماضي: {amount}.",
  "Open the ledger": "افتح دفتر الأستاذ",
  "Ahead so far": "متقدم حتى الآن",
  "Above this month's plan": "فوق خطة هذا الشهر",
  "Not budgeted": "غير مدرج في الموازنة",
  "Compared up to {date}; this month's plan counts by the days gone. Differences under 100, or under 1% of a budget's year of expenses (of income, for income), are left out. Income counts as behind only when the finished months are behind too. Fixed rules; nothing is sent to an AI.":
    "المقارنة حتى {date}؛ وخطة هذا الشهر تُحتسب بحسب الأيام المنقضية. يُستبعد الفرق الأقل من 100 أو من 1% من مصروفات سنة الموازنة (ومن دخلها للدخل). ولا يُعد الدخل متأخرًا إلا إذا تأخرت الأشهر المنتهية أيضًا. قواعد ثابتة؛ لا يُرسل شيء إلى ذكاء اصطناعي.",
};

/** Like t(), with the budget watch's own Arabic first. */
export const bw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0));
const KIND: Record<WatchLine["kind"], string> = { OVER: "Ahead so far", MONTH_OVER: "Above this month's plan", UNBUDGETED: "Not budgeted" };

export const lineText = (l: WatchLine): string[] => {
  if (l.kind === "UNBUDGETED") return [bw("{actual} spent with no plan for this account this year.", { actual: money(l.actualToDate) })];
  if (l.kind === "MONTH_OVER") return [bw("This month {actual} already, above the whole month's plan of {plan}.", { actual: money(l.monthActual), plan: money(l.monthPlan) })];
  const out = [bw("Spent so far {actual} against {plan} planned so far: {over} ahead.", { actual: money(l.actualToDate), plan: money(l.planToDate), over: money(l.over) })];
  if (l.yearAtThisPace != null) out.push(bw("At this pace the year ends near {pace} against {year}.", { pace: money(l.yearAtThisPace), year: money(l.yearPlan) }));
  if (l.worstMonth && l.worstMonthOver != null) out.push(bw("Furthest over in {month}, by {amount}.", { month: l.worstMonth, amount: money(l.worstMonthOver) }));
  return out;
};

export const behindText = (l: WatchBehind): string[] => [
  bw("Came in so far {actual} against {plan} planned so far: {short} short.", { actual: money(l.actualToDate), plan: money(l.planToDate), short: money(l.shortBy) }),
  ...(l.lastYear != null ? [bw("The same time last year: {amount}.", { amount: money(l.lastYear) })] : []),
  bw("At this pace the year ends near {pace} against {year}.", { pace: money(l.yearAtThisPace), year: money(l.yearPlan) }),
  l.monthsLeft > 1 ? bw("To reach the year's plan, each of the {n} months left, this one included, needs {amount}.", { n: l.monthsLeft, amount: money(l.neededPerMonth) })
    : bw("To reach the year's plan, this last month needs {amount}.", { amount: money(l.neededPerMonth) }),
  ...(l.worstMonth && l.worstMonthShort != null ? [bw("Furthest short in {month}, by {amount}.", { month: l.worstMonth, amount: money(l.worstMonthShort) })] : []),
];

/** The watch; null while loading or when it couldn't be read (the page then shows nothing of it). */
export const useBudgetWatch = (): BudgetWatch | null => {
  const [watch, setWatch] = useState<BudgetWatch | null>(null);
  useEffect(() => {
    axios.get<BudgetWatch>(`${INVOICE_API}/budgets/watch`).then((r) => setWatch(r.data)).catch(() => setWatch(null));
  }, []);
  return watch;
};

export const BudgetWatchCard: React.FC<{ watch: BudgetWatch | null }> = ({ watch }) => {
  if (!watch?.on || watch.budgets.length === 0) return null;
  const flagged = watch.budgets.filter((b) => b.lines.length > 0 || (b.income?.behind?.length ?? 0) > 0);
  // The old title speaks of spending only
  const title = flagged.some((b) => b.income?.behind?.length) ? "Against the budget so far" : "Running ahead of budget";
  return (
    <div className={`${CARD} space-y-3 p-4`} data-testid="budget-watch">
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><TrendingUp className="h-4 w-4 text-rose-600" /> {bw(title)}</h2>
      {flagged.length === 0 ? (
        <p className="text-sm text-emerald-700">{bw("Every running budget is on plan so far.")}</p>
      ) : flagged.map((b) => (
        <div key={b.budgetId} className="rounded-lg border border-rose-100 dark:border-gray-800">
          <p className="border-b border-rose-100 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-900 dark:border-gray-800 dark:bg-[#2a2222] dark:text-rose-200">
            {b.name} · {b.costCentreCode ? `${b.costCentreCode} · ${b.costCentreName}` : bw("Whole company")}
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-gray-800">
            {b.lines.map((l) => (
              <li key={l.accountId} className="px-3 py-2 text-sm text-slate-700 dark:text-gray-200">
                <details>
                  <summary className="cursor-pointer">
                    <span className="font-medium">{l.accountCode ? `${l.accountCode} · ` : ""}{l.accountName}</span>
                    <span className="ms-2 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">{bw(KIND[l.kind])}</span>
                    <span className="ms-2 font-semibold text-rose-700">+{money(l.over)}</span>
                  </summary>
                  <div className="mt-1.5 space-y-1 ps-4">
                    {lineText(l).map((s) => <p key={s}>{s}</p>)}
                    {l.drivers.length > 0 && (
                      <>
                        <p className="pt-1 text-xs font-semibold text-slate-500">{bw("Largest postings")}</p>
                        <ul className="space-y-0.5 text-xs">
                          {l.drivers.map((d) => (
                            <li key={d.entryId} className="flex flex-wrap gap-2">
                              <Link className="font-medium text-cyan-700 hover:underline" to={`/journalEntries?entry=${d.entryId}`}>{d.entryNumber ?? `#${d.entryId}`}</Link>
                              <span className="text-slate-500">{d.date}</span>
                              <span>{d.description ?? ""}</span>
                              <span className="font-semibold">{money(d.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {b.income && b.income.behind.length > 0 && <IncomeBehind income={b.income} />}
        </div>
      ))}
      <p className="text-xs text-slate-500">
        {bw("Compared up to {date}; this month's plan counts by the days gone. Differences under 100, or under 1% of a budget's year of expenses (of income, for income), are left out. Income counts as behind only when the finished months are behind too. Fixed rules; nothing is sent to an AI.",
          { date: watch.asOf ?? "" })}
      </p>
    </div>
  );
};

const IncomeBehind: React.FC<{ income: NonNullable<Watch["income"]> }> = ({ income }) => (
  <div className="border-t border-amber-200 first:border-t-0 dark:border-gray-800" data-testid="budget-income-behind">
    <p className="bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-[#2a2620] dark:text-amber-200">
      <span className="font-semibold">{bw("Income behind plan")}</span>
      <span className="ms-2">{bw("All planned income so far: {actual} against {plan}.", { actual: money(income.actualToDate), plan: money(income.planToDate) })}</span>
    </p>
    <ul className="divide-y divide-slate-100 dark:divide-gray-800">
      {income.behind.map((l) => (
        <li key={l.accountId} className="px-3 py-2 text-sm text-slate-700 dark:text-gray-200">
          <details>
            <summary className="cursor-pointer">
              <span className="font-medium">{l.accountCode ? `${l.accountCode} · ` : ""}{l.accountName}</span>
              <span className="ms-2 font-semibold text-amber-700 dark:text-amber-400"><bdi dir="ltr">−{money(l.shortBy)}</bdi></span>
            </summary>
            <div className="mt-1.5 space-y-1 ps-4">
              {behindText(l).map((s) => <p key={s}>{s}</p>)}
              <Link className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400" to="/generalLedger" state={{ accountId: l.accountId }}>{bw("Open the ledger")}</Link>
            </div>
          </details>
        </li>
      ))}
    </ul>
  </div>
);
