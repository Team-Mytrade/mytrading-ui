import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import StatsCard from "../../components/common/Statscard";
import { ToasterService } from "../../Services/ToasterService";
import { exportListingPdf } from "../../components/common/export";
import { usePermissions } from "../../access/usePermissions";
import { useCompany } from "../../company/companyApi";
import { formatDate, formatMoney } from "../../company/format";
import { Period, PeriodPreset, changeOf, periodFor, periodOf } from "../../company/periods";
import { CostCentre, INVOICE_API, apiError, costCentreLabel, labelOf, monthLabel } from "./invoiceShared";
import { branchLabel, useMyBranches } from "../../company/branchesApi";
import { Change, Compare, CompareOptions, chooseKind, datesOf, percentText, rangeText, signed } from "../reports/center/compareKit";
import { PeriodOptions } from "../reports/center/reportKit";
import type { CompareKind } from "../../company/periods";

import ProfitTrend, { TrendPicker } from "./ProfitTrend";
import { TrendChoice, trendDates } from "./trendFigures";
import { OneOffLine, categoryLookup, categoryName, effectOf, gathered, hasOneOff, oneOffProfit, useExpenseCategories, withoutOneOff } from "./oneOff";
import { t } from "../../i18n/i18n";
interface StatementLine {
  accountId: number;
  accountCode: string;
  accountName: string;
  amount: number;
}

interface TrialBalanceLine {
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: string;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
}

interface TrialBalance {
  lines: TrialBalanceLine[];
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
}

interface ProfitAndLoss {
  revenue: StatementLine[];
  totalRevenue: number;
  costOfSales: StatementLine[];
  totalCostOfSales: number;
  grossProfit: number;
  expenses: StatementLine[];
  totalExpenses: number;
  netProfit: number;
  // FIN-2 step 3: monthly costs spread by day; which accounts were, and which borrowed last month's amount (an estimate)
  spreadByDay?: boolean;
  spreadAccountIds?: number[];
  estimatedAccountIds?: number[];
  // FIN-8: what of each account's amount is marked one-off, and what that did to the net profit
  oneOff?: OneOffLine[];
  oneOffProfit?: number;
}

interface BalanceSheet {
  assets: StatementLine[];
  totalAssets: number;
  liabilities: StatementLine[];
  totalLiabilities: number;
  equity: StatementLine[];
  profitToDate: number;
  totalEquity: number;
  unclassified: StatementLine[];
  difference: number;
}

type Statement = "PNL" | "TREND" | "BS" | "TB";

// REP-6: the budget laid out as the P&L, and which budgets it came from
interface BudgetPlan {
  plan: ProfitAndLoss;
  budgets: string[];
  monthsWithoutBudget: string[];
}

// What the P&L is compared with, once it is there
interface Compared {
  pnl: ProfitAndLoss;
  label: string;
  budget?: BudgetPlan;
}

const STATEMENTS: { id: Statement; label: string }[] = [
  { id: "PNL", label: "Profit & loss" },
  { id: "TREND", label: "Profit trend" },
  { id: "BS", label: "Balance sheet" },
  { id: "TB", label: "Trial balance" },
];

const INPUT = "h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-cyan-400 focus:outline-none dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-gray-100";
// Room for the arrow, which lies over the text otherwise
const SELECT = `${INPUT} pe-7`;
const CHECK = "flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-gray-200";
const near = (value: number) => Math.abs(value) < 0.005;
const label = (line: { accountCode: string; accountName: string }) => `${line.accountCode} · ${line.accountName}`;

type PdfRow = { item: string; amount: string; then?: string; difference?: string; percent?: string };

const labelOfCentre = (centres: CostCentre[], id: string) => {
  const centre = centres.find((c) => String(c.id) === id);
  return centre ? costCentreLabel(centre) : `#${id}`;
};

const wholeMonths = (from: string, to: string) => {
  const [y, m, d] = to.split("-").map(Number);
  return from.endsWith("-01") && d === new Date(y, m, 0).getDate();
};

/** Profit and loss, balance sheet and trial balance, worked out from the ledger by the invoice service. */
const FinancialStatements: React.FC = () => {
  const navigate = useNavigate();
  const { company } = useCompany();
  const { canExport } = usePermissions();
  const fyStart = company?.financialYearStartMonth || 1;
  const weekStart = company?.weekStart;
  const [statement, setStatement] = useState<Statement>("PNL");
  const [period, setPeriod] = useState<Period>(() => periodFor("this-year"));
  const { preset, from, to } = period;
  const [loadedPnl, setPnl] = useState<ProfitAndLoss | null>(null);
  const [compare, setCompare] = useState<Compare>({ kind: "", from: "", to: "" });
  const [loadedCompared, setCompared] = useState<Compared | null>(null);
  const [compareNote, setCompareNote] = useState("");
  // REP-7: the profit and loss column by column
  const [trend, setTrend] = useState<TrendChoice>(() => ({ by: "month", latest: true, period: periodFor("this-year") }));
  const [sheet, setSheet] = useState<BalanceSheet | null>(null);
  const [trial, setTrial] = useState<TrialBalance | null>(null);
  const [loading, setLoading] = useState(false);
  const [centres, setCentres] = useState<CostCentre[]>([]);
  // "" = the whole company, "0" = lines without a cost centre
  const [centre, setCentre] = useState("");
  // BR-1: "" = every branch, "0" = entries without a branch; the filter shows once the company has branches
  const { branches, limited: branchesLimited } = useMyBranches();
  const [branch, setBranch] = useState("");
  // FIN-2 step 3: spread monthly costs (rent, salaries, depreciation) by day, for a week's or a fortnight's profit
  const [spread, setSpread] = useState(false);
  // FIN-8: the statement without the items marked one-off, and expenses gathered by category
  const [leaveOut, setLeaveOut] = useState(false);
  const [byCategory, setByCategory] = useState(false);
  const { list: categories } = useExpenseCategories(byCategory);
  const category = useMemo(() => (byCategory && categories ? categoryLookup(categories) : undefined), [byCategory, categories]);
  const pnl = useMemo(() => (loadedPnl && leaveOut ? withoutOneOff(loadedPnl) : loadedPnl), [loadedPnl, leaveOut]);
  const compared = useMemo(
    () => (loadedCompared && leaveOut ? { ...loadedCompared, pnl: withoutOneOff(loadedCompared.pnl) } : loadedCompared),
    [loadedCompared, leaveOut]
  );

  useEffect(() => {
    axios.get<CostCentre[]>(`${INVOICE_API}/cost-centres`).then((r) => setCentres(Array.isArray(r.data) ? r.data : [])).catch(() => setCentres([]));
  }, []);

  // When the company's financial year or week arrives after the first render; custom keeps its dates
  useEffect(() => {
    setPeriod((p) => (p.preset === "custom" ? p : periodFor(p.preset)));
    setTrend((c) => ({ ...c, period: c.period.preset === "custom" ? c.period : periodFor(c.period.preset) }));
  }, [fyStart, weekStart]);

  const choosePreset = (next: PeriodPreset) => setPeriod((p) => (next === "custom" ? { ...p, preset: next } : periodFor(next)));
  const setDates = (nextFrom: string, nextTo: string) => setPeriod({ preset: "custom", from: nextFrom, to: nextTo });

  const load = useCallback(async () => {
    if (statement === "TREND" || !from || !to || to < from) return;
    const branchParam = branch ? { branchId: branch } : {};
    try {
      setLoading(true);
      if (statement === "PNL") {
        setPnl((await axios.get<ProfitAndLoss>(`${INVOICE_API}/financial-statements/profit-and-loss`, { params: { from, to, ...(centre ? { costCentreId: centre } : {}), ...branchParam, ...(spread ? { spreadByDay: true } : {}) } })).data);
      } else if (statement === "BS") {
        setSheet((await axios.get<BalanceSheet>(`${INVOICE_API}/financial-statements/balance-sheet`, { params: { asOf: to, ...branchParam } })).data);
      } else {
        setTrial((await axios.get<TrialBalance>(`${INVOICE_API}/financial-statements/trial-balance`, { params: { from, to, ...branchParam } })).data);
      }
    } catch (err) {
      ToasterService.error(apiError(err, "Could not work out the statement"));
    } finally {
      setLoading(false);
    }
  }, [statement, from, to, centre, branch, spread]);

  useEffect(() => {
    load();
  }, [load]);

  // REP-6: the same statement for the dates compared with, or the budget's. Budgets are for the whole company or a cost
  // centre, so there is none to hold one branch's profit against
  const budgetOff = compare.kind === "budget" && (!!branch || branchesLimited || centre === "0");
  const { kind } = compare;
  const dates = useMemo(() => datesOf(compare, period), [compare, period]);
  const comparedFrom = dates?.from;
  const comparedTo = dates?.to;
  useEffect(() => {
    setCompared(null);
    setCompareNote("");
    if (statement !== "PNL" || !kind || !from || !to || to < from) return;
    let alive = true;
    const fail = (err: unknown) => {
      if (!alive) return;
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      setCompareNote(status === 403 ? t("Comparing with the budget needs access to Budgets.") : apiError(err, t("The compared period could not be loaded")));
    };
    if (kind === "budget") {
      if (budgetOff) {
        setCompareNote(t("Budgets are for the whole company or a cost centre: clear the branch, or choose a cost centre that has one."));
        return;
      }
      axios
        .get<BudgetPlan>(`${INVOICE_API}/budgets/plan`, { params: { from, to, ...(centre ? { costCentreId: centre } : {}) }, skipSessionExpiredHandling: true } as object)
        .then(({ data }) => {
          if (!alive) return;
          if (data.budgets.length === 0) setCompareNote(t("There is no budget for these months. Set one on the Budgets page."));
          else setCompared({ pnl: data.plan, label: t("Budget"), budget: data });
        })
        .catch(fail);
    } else if (comparedFrom && comparedTo) {
      const params = { from: comparedFrom, to: comparedTo, ...(centre ? { costCentreId: centre } : {}), ...(branch ? { branchId: branch } : {}), ...(spread ? { spreadByDay: true } : {}) };
      axios
        .get<ProfitAndLoss>(`${INVOICE_API}/financial-statements/profit-and-loss`, { params, skipSessionExpiredHandling: true } as object)
        .then(({ data }) => alive && setCompared({ pnl: data, label: rangeText({ from: comparedFrom, to: comparedTo }) }))
        .catch(fail);
    }
    return () => {
      alive = false;
    };
  }, [statement, kind, from, to, comparedFrom, comparedTo, centre, branch, spread, budgetOff]);

  const money = (value?: number) => formatMoney(value ?? 0);
  const openLedger = (accountId: number) => navigate("/generalLedger", { state: { accountId } });
  const periodLabel = statement === "BS" ? `${t("As at")} ${formatDate(to)}` : rangeText(statement === "TREND" ? trendDates(trend) : { from, to });

  const trialTotals = useMemo(() => {
    const lines = trial?.lines ?? [];
    const sum = (pick: (line: TrialBalanceLine) => number) => lines.reduce((total, line) => total + Number(pick(line) || 0), 0);
    return {
      openingDebit: sum((l) => l.openingDebit),
      openingCredit: sum((l) => l.openingCredit),
      periodDebit: sum((l) => l.periodDebit),
      periodCredit: sum((l) => l.periodCredit),
    };
  }, [trial]);

  const exportPdf = () => {
    const title = STATEMENTS.find((s) => s.id === statement)?.label ?? "Financial statement";
    const range = statement === "BS" ? `As at ${formatDate(to)}` : `${formatDate(from)} to ${formatDate(to)}`;
    const branchMeta = branch ? [{ label: "Branch", value: branch === "0" ? "No branch" : branchLabel(branches, Number(branch)) }] : [];
    const spreadMeta = statement === "PNL" && pnl?.spreadByDay ? [{ label: "Monthly costs", value: "Spread by day" }] : [];
    const then = statement === "PNL" ? compared : null;
    const oneOffMeta = statement === "PNL" && leaveOut && hasOneOff(loadedPnl, loadedCompared?.pnl) ? [{ label: "One-off items", value: "Left out" }] : [];
    const compareMeta = then ? [{ label: "Compared with", value: then.budget ? `${then.label}: ${then.budget.budgets.join(", ")}` : then.label }] : [];
    const common = { title, reportLabel: "Financial statement", includeSerialNumber: false, metadata: [{ label: "Range", value: range }, ...branchMeta, ...spreadMeta, ...oneOffMeta, ...compareMeta] };
    if (statement === "TB" && trial) {
      exportListingPdf<TrialBalanceLine>({
        ...common,
        orientation: "landscape",
        data: trial.lines,
        columns: [
          { header: "Account", accessor: (l) => label(l) },
          { header: "Type", accessor: (l) => labelOf(l.accountType) },
          { header: "Opening Dr", accessor: (l) => (l.openingDebit ? money(l.openingDebit) : ""), align: "right" },
          { header: "Opening Cr", accessor: (l) => (l.openingCredit ? money(l.openingCredit) : ""), align: "right" },
          { header: "Period Dr", accessor: (l) => (l.periodDebit ? money(l.periodDebit) : ""), align: "right" },
          { header: "Period Cr", accessor: (l) => (l.periodCredit ? money(l.periodCredit) : ""), align: "right" },
          { header: "Closing Dr", accessor: (l) => (l.closingDebit ? money(l.closingDebit) : ""), align: "right" },
          { header: "Closing Cr", accessor: (l) => (l.closingCredit ? money(l.closingCredit) : ""), align: "right" },
        ],
        metadata: [...common.metadata, { label: "Closing debits", value: money(trial.totalDebit) }, { label: "Closing credits", value: money(trial.totalCredit) }],
      });
      return;
    }
    const rows: PdfRow[] = [];
    // The compared amount, the difference and its percent, when the P&L is compared
    const beside = (now: number, before?: number) => {
      if (!then) return {};
      const { difference, percent } = changeOf(now, before ?? 0);
      return { then: money(before ?? 0), difference: signed(difference, money), percent: percentText(percent) };
    };
    const section = (heading: string, lines: StatementLine[], totalLabel: string, total: number, before?: StatementLine[], beforeTotal?: number, grouped?: boolean) => {
      rows.push({ item: heading.toUpperCase(), amount: "" });
      const both = bothLines(lines, before);
      const add = ({ line, now, then: was }: BothLine, indent: string) => rows.push({ item: `${indent}${label(line)}`, amount: money(now), ...beside(now, was) });
      if (grouped && category) {
        gathered(both, (b) => b.line.accountId, category).forEach((g) => {
          const [now, was] = groupTotals(g.items);
          rows.push({ item: `    ${categoryName(g.category)}`, amount: money(now), ...beside(now, was) });
          g.items.forEach((b) => add(b, "        "));
        });
      } else both.forEach((b) => add(b, "    "));
      rows.push({ item: totalLabel, amount: money(total), ...beside(total, beforeTotal) });
    };
    if (statement === "PNL" && pnl) {
      const was = then?.pnl;
      section("Revenue", pnl.revenue, "Total revenue", pnl.totalRevenue, was?.revenue, was?.totalRevenue);
      section("Cost of sales", pnl.costOfSales, "Total cost of sales", pnl.totalCostOfSales, was?.costOfSales, was?.totalCostOfSales);
      rows.push({ item: "Gross profit", amount: money(pnl.grossProfit), ...beside(pnl.grossProfit, was?.grossProfit) });
      section("Expenses", pnl.expenses, "Total expenses", pnl.totalExpenses, was?.expenses, was?.totalExpenses, true);
      // Compared, a loss is shown as a minus: the two figures and their difference must add up
      rows.push(was ? { item: "Net profit", amount: money(pnl.netProfit), ...beside(pnl.netProfit, was.netProfit) }
        : { item: pnl.netProfit < 0 ? "Net loss" : "Net profit", amount: money(Math.abs(pnl.netProfit)) });
      if (hasOneOff(pnl, was)) {
        rows.push({ item: "Of which one-off items", amount: signed(oneOffProfit(pnl), money), ...beside(oneOffProfit(pnl), oneOffProfit(was)) });
        const now = pnl.netProfit - oneOffProfit(pnl);
        rows.push({ item: "Net profit without one-off items", amount: money(now), ...beside(now, was ? was.netProfit - oneOffProfit(was) : 0) });
      }
    } else if (statement === "BS" && sheet) {
      section("Assets", sheet.assets, "Total assets", sheet.totalAssets);
      section("Liabilities", sheet.liabilities, "Total liabilities", sheet.totalLiabilities);
      section("Equity", [...sheet.equity, { accountId: 0, accountCode: "", accountName: "Profit to date", amount: sheet.profitToDate }],
        "Total equity", sheet.totalEquity);
      rows.push({ item: "Liabilities and equity", amount: money(sheet.totalLiabilities + sheet.totalEquity) });
    } else {
      return;
    }
    exportListingPdf<PdfRow>({
      ...common,
      orientation: "portrait",
      data: rows,
      columns: [
        { header: "", key: "item" },
        { header: "Amount", key: "amount", align: "right", width: then ? 30 : 45 },
        ...(then ? [
          { header: then.budget ? "Budget" : "Compared", key: "then" as const, align: "right" as const, width: 30 },
          { header: "Difference", key: "difference" as const, align: "right" as const, width: 30 },
          { header: "Change %", key: "percent" as const, align: "right" as const, width: 22 },
        ] : []),
      ],
    });
  };

  const hasData = statement === "PNL" ? !!pnl : statement === "BS" ? !!sheet : statement === "TB" && !!trial;

  return (
    <>
      <PageMeta title={t("Financial Statements")} description="Profit and loss, balance sheet and trial balance" />
      <PageBreadcrumb pageTitle="Financial Statements" />

      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {STATEMENTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatement(s.id)}
              className={`filter-button rounded-full border px-3 py-1 text-xs font-medium transition ${statement === s.id ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {t(s.label)}
            </button>
          ))}
          {canExport && statement !== "TREND" && (
            <button
              type="button"
              onClick={exportPdf}
              disabled={!hasData || loading}
              className="ml-auto flex h-8 items-center gap-1.5 rounded-md border border-cyan-200 bg-cyan-50 px-3 text-xs font-medium text-cyan-700 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="h-4 w-4" /> {t("PDF")}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {statement === "TREND" ? <TrendPicker value={trend} onChange={setTrend} /> : (
              <select className={SELECT} value={preset} onChange={(e) => choosePreset(e.target.value as PeriodPreset)} aria-label={t("Period")}>
                <PeriodOptions />
              </select>
            )}
            {statement !== "TREND" && preset === "custom" && (
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                {statement !== "BS" && (
                  <>
                    <input type="date" className={INPUT} value={from} onChange={(e) => setDates(e.target.value, to)} aria-label={t("From")} />
                    to
                  </>
                )}
                {statement === "BS" && "as at"}
                <input type="date" className={INPUT} value={to} onChange={(e) => setDates(from, e.target.value)} aria-label={statement === "BS" ? "As at" : "To"} />
              </span>
            )}
            {statement === "PNL" && (
              <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-gray-400">
                {t("Compare with")}
                <select className={SELECT} value={kind} onChange={(e) => setCompare((c) => chooseKind(e.target.value as CompareKind | "", c, period))}>
                  <CompareOptions budget selected={kind} />
                </select>
              </label>
            )}
            {statement === "PNL" && kind === "custom" && (
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <input type="date" className={INPUT} value={compare.from} onChange={(e) => setCompare({ ...compare, from: e.target.value })} aria-label={t("Compared from")} />
                {t("to")}
                <input type="date" className={INPUT} value={compare.to} onChange={(e) => setCompare({ ...compare, to: e.target.value })} aria-label={t("Compared to")} />
              </span>
            )}
            {(statement === "PNL" || statement === "TREND") && centres.length > 0 && (
              <select className={SELECT} value={centre} onChange={(e) => setCentre(e.target.value)} aria-label={t("Cost centre")}>
                <option value="">{t("Whole company")}</option>
                <option value="0">{t("No cost centre")}</option>
                {centres.map((c) => <option key={c.id} value={String(c.id)}>{costCentreLabel(c)}</option>)}
              </select>
            )}
            {(statement === "PNL" || statement === "TREND") && (
              <label className="flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-gray-200"
                title={t("Rent, salaries, depreciation and other accounts set to spread count each month's amount by the days of this period")}>
                <input type="checkbox" checked={spread} onChange={(e) => setSpread(e.target.checked)} />
                {t("Spread monthly costs by day")}
              </label>
            )}
            {(statement === "PNL" || statement === "TREND") && (
              <>
                <label className={CHECK} title={t("Expenses gathered under what an owner calls them; General Accounts sets the category of each account")}>
                  <input type="checkbox" checked={byCategory} onChange={(e) => setByCategory(e.target.checked)} />
                  {t("Expenses by category")}
                </label>
                <label className={CHECK} title={t("Leaves out journal entries, bills and expenses marked one-off")}>
                  <input type="checkbox" checked={leaveOut} onChange={(e) => setLeaveOut(e.target.checked)} />
                  {t("Without one-off items")}
                </label>
              </>
            )}
            {branches.length > 0 && (
              <select className={SELECT} value={branch} onChange={(e) => setBranch(e.target.value)} aria-label={t("Branch")}>
                <option value="">{branchesLimited ? t("All your branches") : t("All branches")}</option>
                {branches.map((b) => <option key={b.id} value={String(b.id)}>{b.code} · {b.name}</option>)}
                <option value="0">{t("No branch")}</option>
              </select>
            )}
          </div>
          <div className="text-right text-xs text-slate-500 dark:text-gray-400">
            <div className="font-semibold text-slate-700 dark:text-gray-200">{company?.legalName || company?.companyName}</div>
            {branch && <div>{branch === "0" ? t("No branch") : branchLabel(branches, Number(branch))}</div>}
            <div>{periodLabel}</div>
          </div>
        </div>

        {loading && !hasData && statement !== "TREND" && <p className="text-sm text-slate-500">{t("Working it out…")}</p>}

        {statement === "TREND" && (
          <ProfitTrend choice={trend} centre={centre} branch={branch} spread={spread} category={category} leaveOutOneOff={leaveOut} onOpenAccount={openLedger}
            details={[
              ...(centre ? [{ label: "Cost centre", value: centre === "0" ? t("No cost centre") : labelOfCentre(centres, centre) }] : []),
              ...(branch ? [{ label: "Branch", value: branch === "0" ? t("No branch") : branchLabel(branches, Number(branch)) }] : []),
            ]}
            onOpenColumn={(columnFrom, columnTo) => {
              setPeriod(periodOf(columnFrom, columnTo));
              setStatement("PNL");
            }} />
        )}

        {statement === "PNL" && pnl && (
          <>
            {kind === "custom" && !dates && <p className="text-xs text-red-600">{t("Choose both dates, the first before the last")}</p>}
            {compareNote && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{compareNote}</p>}
            {compared?.budget && compared.budget.monthsWithoutBudget.length > 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {t("No budget covers {months}; the budget column counts nothing for them.", { months: compared.budget.monthsWithoutBudget.map(monthLabel).join(", ") })}
              </p>
            )}
            {compared?.budget && !spread && !wholeMonths(from, to) && (
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t("The budget counts each month's share of days, while rent and salaries count on the day they were posted. Tick Spread monthly costs by day to compare like with like.")}
              </p>
            )}
            {leaveOut && hasOneOff(loadedPnl, loadedCompared?.pnl) && (
              <p className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-800 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200">
                {t("One-off items are left out; with them the net profit is {amount}.", { amount: money(loadedPnl?.netProfit) })}{" "}
                <Link to="/journalEntries?oneOff=1" className="font-semibold underline">{t("See them")}</Link>
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <StatsCard label={t("Revenue")} value={money(pnl.totalRevenue)} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" />
                <Change now={pnl.totalRevenue} then={compared?.pnl.totalRevenue} better="up" />
              </div>
              <div>
                <StatsCard label={t("Gross profit")} value={money(pnl.grossProfit)} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" />
                <Change now={pnl.grossProfit} then={compared?.pnl.grossProfit} better="up" />
              </div>
              <div>
                <StatsCard
                  label={t(pnl.netProfit < 0 ? "Net loss" : "Net profit")}
                  value={money(Math.abs(pnl.netProfit))}
                  gradient={pnl.netProfit < 0 ? "from-orange-50 to-yellow-50" : "from-green-50 to-emerald-50"}
                  borderColor={pnl.netProfit < 0 ? "border-orange-100" : "border-green-100"}
                  labelColor={pnl.netProfit < 0 ? "text-orange-600" : "text-green-600"}
                />
                <Change now={pnl.netProfit} then={compared?.pnl.netProfit} better="up" />
              </div>
            </div>
            <StatementTable compared={compared ? { heading: compared.budget ? t("Budget") : t("Compared"), label: compared.budget ? compared.budget.budgets.join(", ") : compared.label, period: periodLabel } : undefined}>
              <Section title={t("Revenue")} lines={pnl.revenue} totalLabel="Total revenue" total={pnl.totalRevenue} onOpen={openLedger} money={money}
                before={compared?.pnl.revenue} beforeTotal={compared?.pnl.totalRevenue} better="up" />
              <Section title={t("Cost of sales")} lines={pnl.costOfSales} totalLabel="Total cost of sales" total={pnl.totalCostOfSales} onOpen={openLedger} money={money}
                before={compared?.pnl.costOfSales} beforeTotal={compared?.pnl.totalCostOfSales} better={null} />
              <ResultRow label={t("Gross profit")} amount={money(pnl.grossProfit)}
                beside={compared && <BesideCells now={pnl.grossProfit} then={compared.pnl.grossProfit} better="up" money={money} />} />
              <Section title={t("Expenses")} lines={pnl.expenses} totalLabel="Total expenses" total={pnl.totalExpenses} onOpen={openLedger} money={money}
                before={compared?.pnl.expenses} beforeTotal={compared?.pnl.totalExpenses} better="down" category={category}
                tag={(id) => pnl.estimatedAccountIds?.includes(id) ? t("estimate: last month's") : pnl.spreadAccountIds?.includes(id) ? t("spread by day") : null} />
              {/* Compared, a loss is shown as a minus: the two figures and their difference must add up */}
              <ResultRow label={t(pnl.netProfit < 0 && !compared ? "Net loss" : "Net profit")} amount={money(compared ? pnl.netProfit : Math.abs(pnl.netProfit))} strong
                beside={compared && <BesideCells now={pnl.netProfit} then={compared.pnl.netProfit} better="up" money={money} />} />
              {hasOneOff(pnl, compared?.pnl) && <OneOffRows pnl={pnl} then={compared?.pnl} money={money} />}
            </StatementTable>
            {pnl.spreadByDay && (
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t("Monthly costs (accounts set to spread by day: by default salaries, employer contributions, gratuity and depreciation) count each month's amount × this period's days in the month ÷ the month's days. A month not over with nothing posted yet uses last month's amount, marked as an estimate.")}
              </p>
            )}
          </>
        )}

        {statement === "BS" && sheet && (
          <>
            {!near(sheet.difference) && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {t("Assets and liabilities plus equity differ by")} {money(Math.abs(sheet.difference))}. Journal entries always balance,
                so check the accounts' opening balances in the <Link to="/generalAccounts" className="font-semibold underline">{t("Chart of Accounts")}</Link>
                {sheet.unclassified.length > 0 ? " and give the accounts below a type" : ""}.
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatsCard label={t("Assets")} value={money(sheet.totalAssets)} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" />
              <StatsCard label={t("Liabilities")} value={money(sheet.totalLiabilities)} gradient="from-orange-50 to-yellow-50" borderColor="border-orange-100" labelColor="text-orange-600" />
              <StatsCard label={t("Equity")} value={money(sheet.totalEquity)} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" />
            </div>
            <StatementTable>
              <Section title={t("Assets")} lines={sheet.assets} totalLabel="Total assets" total={sheet.totalAssets} onOpen={openLedger} money={money} />
              <Section title={t("Liabilities")} lines={sheet.liabilities} totalLabel="Total liabilities" total={sheet.totalLiabilities} onOpen={openLedger} money={money} />
              <Section title={t("Equity")} lines={sheet.equity} totalLabel="Total equity" total={sheet.totalEquity} onOpen={openLedger} money={money}
                extra={
                  <tr className="border-t border-slate-100 dark:border-gray-800">
                    <td className="px-4 py-2 pl-8 text-slate-700 dark:text-gray-200">
                      {t("Profit to date")}
                      <span className="block text-[11px] text-slate-400">{t("Income less expenses since the last year-end close (Posting Accounts), which moves them to retained earnings")}</span>
                    </td>
                    <td className="px-4 py-2 text-right text-slate-700 dark:text-gray-200">{money(sheet.profitToDate)}</td>
                  </tr>
                } />
              <ResultRow label={t("Liabilities and equity")} amount={money(sheet.totalLiabilities + sheet.totalEquity)} strong />
              {sheet.unclassified.length > 0 && (
                <Section title={t("Accounts without a statement type")} lines={sheet.unclassified} totalLabel="Total (debit)"
                  total={sheet.unclassified.reduce((sum, line) => sum + Number(line.amount), 0)} onOpen={openLedger} money={money} />
              )}
            </StatementTable>
          </>
        )}

        {statement === "TB" && trial && (
          <>
            {trial.balanced ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("Closing debits equal credits.")}</p>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {t("Closing debits and credits differ by")} {money(Math.abs(trial.totalDebit - trial.totalCredit))}. Journal entries always
                balance, so check the accounts' opening balances in the <Link to="/generalAccounts" className="font-semibold underline">{t("Chart of Accounts")}</Link>.
              </p>
            )}
            <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-gray-800 dark:bg-[#191919]">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-[#222] dark:text-gray-400">
                  <tr>
                    <th className="px-3 py-2" rowSpan={2}>{t("Account")}</th>
                    <th className="px-3 py-2" rowSpan={2}>{t("Type")}</th>
                    <th className="px-3 pt-2 text-center" colSpan={2}>{t("Opening")}</th>
                    <th className="px-3 pt-2 text-center" colSpan={2}>{t("Period")}</th>
                    <th className="px-3 pt-2 text-center" colSpan={2}>{t("Closing")}</th>
                  </tr>
                  <tr>
                    {["Debit", "Credit", "Debit", "Credit", "Debit", "Credit"].map((h, i) => (
                      <th key={i} className="px-3 pb-2 text-right">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {trial.lines.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">{t("No balances or postings yet")}</td></tr>
                  )}
                  {trial.lines.map((line) => (
                    <tr key={line.accountId} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#222]" onClick={() => openLedger(line.accountId)}>
                      <td className="px-3 py-2 font-medium text-slate-800 dark:text-gray-100">{label(line)}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-gray-300">{labelOf(line.accountType)}</td>
                      {[line.openingDebit, line.openingCredit, line.periodDebit, line.periodCredit, line.closingDebit, line.closingCredit].map((value, i) => (
                        <td key={i} className={`px-3 py-2 text-right ${i >= 4 ? "font-medium text-slate-800 dark:text-gray-100" : "text-slate-600 dark:text-gray-300"}`}>
                          {Number(value) ? money(value) : ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold dark:border-gray-700 dark:bg-[#222]">
                  <tr>
                    <td className="px-3 py-2" colSpan={2}>{t("Total")}</td>
                    {[trialTotals.openingDebit, trialTotals.openingCredit, trialTotals.periodDebit, trialTotals.periodCredit, trial.totalDebit, trial.totalCredit].map((value, i) => (
                      <td key={i} className="px-3 py-2 text-right">{money(value)}</td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </section>
          </>
        )}

        <p className="text-xs text-slate-500">
          {t("From the ledger: postings made by invoices, receipts, bills, payments, credit and debit notes and stock, plus")}{" "}
          <Link to="/journalEntries" className="text-cyan-700 hover:underline">{t("journal entries")}</Link> and the accounts' opening balances.
          Click an account to see its ledger; <Link to="/postingAccounts" className="text-cyan-700 hover:underline">{t("Posting Accounts")}</Link> sets
          which accounts documents post to.
        </p>
      </div>
    </>
  );
};

type Better = "up" | "down" | null;

interface BothLine {
  line: StatementLine;
  now: number;
  then?: number;
}

const groupTotals = (items: BothLine[]): [number, number] => [
  items.reduce((sum, b) => sum + Number(b.now), 0),
  items.reduce((sum, b) => sum + Number(b.then ?? 0), 0),
];

/** A section's accounts now and in what it is compared with, in account order; an account of only one of them has 0 in the other. */
const bothLines = (lines: StatementLine[], before?: StatementLine[]): BothLine[] => {
  if (!before) return lines.map((line) => ({ line, now: line.amount }));
  const was = new Map(before.map((line) => [line.accountId, line]));
  const here = new Set(lines.map((line) => line.accountId));
  return [
    ...lines.map((line) => ({ line, now: line.amount, then: was.get(line.accountId)?.amount ?? 0 })),
    ...before.filter((line) => !here.has(line.accountId)).map((line) => ({ line, now: 0, then: line.amount })),
  ].sort((a, b) => a.line.accountCode.localeCompare(b.line.accountCode, undefined, { numeric: true }));
};

const StatementTable: React.FC<{ children: React.ReactNode; compared?: { heading: string; label: string; period: string } }> = ({ children, compared }) => (
  <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-gray-800 dark:bg-[#191919]">
    <table className={`w-full text-sm ${compared ? "min-w-[720px]" : "min-w-[480px]"}`}>
      <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-[#222] dark:text-gray-400">
        <tr>
          <th className="px-4 py-2">{t("Account")}</th>
          <th className="px-4 py-2 text-right">
            {t("Amount")}
            {compared && <span className="block text-[10px] font-normal normal-case">{compared.period}</span>}
          </th>
          {compared && (
            <>
              <th className="px-4 py-2 text-right">
                {compared.heading}
                <span className="block text-[10px] font-normal normal-case">{compared.label}</span>
              </th>
              <th className="px-4 py-2 text-right">{t("Difference")}</th>
              <th className="px-4 py-2 text-right">{t("Change %")}</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </section>
);

/** The compared amount, the difference and its percent: green where it is good news, red where it isn't. */
const BesideCells: React.FC<{ now: number; then: number; better: Better; money: (value?: number) => string }> = ({ now, then, better, money }) => {
  const { difference, percent } = changeOf(now, then);
  const tone = near(difference) || !better ? "" : difference > 0 === (better === "up") ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400";
  return (
    <>
      <td className="px-4 py-2 text-right text-slate-600 dark:text-gray-300"><bdi dir="ltr">{money(then)}</bdi></td>
      <td className={`px-4 py-2 text-right ${tone}`}><bdi dir="ltr">{near(difference) ? money(0) : signed(difference, money)}</bdi></td>
      <td className={`px-4 py-2 text-right ${tone}`}><bdi dir="ltr">{percentText(percent)}</bdi></td>
    </>
  );
};

const Section: React.FC<{
  title: string;
  lines: StatementLine[];
  totalLabel: string;
  total: number;
  onOpen: (accountId: number) => void;
  money: (value?: number) => string;
  extra?: React.ReactNode;
  // A small note after an account (FIN-2: spread by day, an estimate)
  tag?: (accountId: number) => string | null;
  // REP-6: the section's accounts and total in what it is compared with
  before?: StatementLine[];
  beforeTotal?: number;
  better?: Better;
  // FIN-8: the accounts gathered by category, each with its total
  category?: (accountId: number) => string;
}> = ({ title, lines, totalLabel, total, onOpen, money, extra, tag, before, beforeTotal, better = null, category }) => {
  const account = ({ line, now, then }: BothLine, indent: string) => (
    <tr key={line.accountId} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-gray-800 dark:hover:bg-[#222]" onClick={() => onOpen(line.accountId)}>
      <td className={`px-4 py-2 text-slate-700 dark:text-gray-200 ${indent}`}>
        {label(line)}
        {tag?.(line.accountId) && <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-gray-800 dark:text-gray-400">{tag(line.accountId)}</span>}
      </td>
      <td className="px-4 py-2 text-right text-slate-700 dark:text-gray-200">{money(now)}</td>
      {then !== undefined && <BesideCells now={now} then={then} better={better} money={money} />}
    </tr>
  );
  const both = bothLines(lines, before);
  return (
  <>
    <tr>
      <td colSpan={before ? 5 : 2} className="bg-slate-50/60 px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-[#1c1c1c] dark:text-gray-400">
        {title}
      </td>
    </tr>
    {lines.length === 0 && !before?.length && !extra && (
      <tr className="border-t border-slate-100 dark:border-gray-800">
        <td colSpan={before ? 5 : 2} className="px-4 py-2 pl-8 text-slate-400">{t("Nothing posted")}</td>
      </tr>
    )}
    {category ? gathered(both, (b) => b.line.accountId, category).map((g) => {
      const [now, then] = groupTotals(g.items);
      return (
        <React.Fragment key={g.category}>
          <tr className="border-t border-slate-100 dark:border-gray-800">
            <td className="px-4 py-2 ps-8 font-medium text-slate-800 dark:text-gray-100">{categoryName(g.category)}</td>
            <td className="px-4 py-2 text-right font-medium text-slate-800 dark:text-gray-100">{money(now)}</td>
            {before && <BesideCells now={now} then={then} better={better} money={money} />}
          </tr>
          {g.items.map((b) => account(b, "ps-12"))}
        </React.Fragment>
      );
    }) : both.map((b) => account(b, "pl-8"))}
    {extra}
    <tr className="border-t border-slate-200 dark:border-gray-700">
      <td className="px-4 py-2 font-medium text-slate-800 dark:text-gray-100">{t(totalLabel)}</td>
      <td className="px-4 py-2 text-right font-medium text-slate-800 dark:text-gray-100">{money(total)}</td>
      {before && <BesideCells now={total} then={beforeTotal ?? 0} better={better} money={money} />}
    </tr>
  </>
  );
};

/** FIN-8: what the items marked one-off did to the profit, account by account, and the profit without them. */
const OneOffRows: React.FC<{ pnl: ProfitAndLoss; then?: ProfitAndLoss; money: (value?: number) => string }> = ({ pnl, then, money }) => {
  const lines = (of?: ProfitAndLoss) => new Map((of?.oneOff ?? []).map((l) => [`${l.section}-${l.accountId}`, l]));
  const now = lines(pnl), was = lines(then);
  const keys = [...new Set([...now.keys(), ...was.keys()])];
  const amountOf = (line?: OneOffLine) => (line ? effectOf(line) : 0);
  const net = pnl.netProfit - oneOffProfit(pnl);
  return (
    <>
      <tr className="border-t border-slate-200 dark:border-gray-700">
        <td className="px-4 py-2 font-medium text-violet-700 dark:text-violet-300">
          <Link to="/journalEntries?oneOff=1" className="hover:underline">{t("Of which one-off items")}</Link>
        </td>
        <td className="px-4 py-2 text-right font-medium text-slate-800 dark:text-gray-100"><bdi dir="ltr">{signed(oneOffProfit(pnl), money)}</bdi></td>
        {then && <BesideCells now={oneOffProfit(pnl)} then={oneOffProfit(then)} better="up" money={money} />}
      </tr>
      {keys.map((key) => {
        const line = (now.get(key) ?? was.get(key)) as OneOffLine;
        return (
          <tr key={key} className="border-t border-slate-100 text-slate-500 dark:border-gray-800 dark:text-gray-400">
            <td className="px-4 py-1.5 ps-8">{label(line)}</td>
            <td className="px-4 py-1.5 text-right"><bdi dir="ltr">{signed(amountOf(now.get(key)), money)}</bdi></td>
            {then && <BesideCells now={amountOf(now.get(key))} then={amountOf(was.get(key))} better="up" money={money} />}
          </tr>
        );
      })}
      <ResultRow label={t("Net profit without one-off items")} amount={money(net)}
        beside={then && <BesideCells now={net} then={then.netProfit - oneOffProfit(then)} better="up" money={money} />} />
    </>
  );
};

const ResultRow: React.FC<{ label: string; amount: string; strong?: boolean; beside?: React.ReactNode }> = ({ label: text, amount, strong, beside }) => (
  <tr className={`border-t-2 border-slate-200 dark:border-gray-700 ${strong ? "text-base font-semibold" : "font-semibold"}`}>
    <td className="px-4 py-2 text-slate-800 dark:text-gray-100">{text}</td>
    <td className={`px-4 py-2 text-right ${strong ? "text-cyan-700 dark:text-cyan-400" : "text-slate-800 dark:text-gray-100"}`}><bdi dir="ltr">{amount}</bdi></td>
    {beside}
  </tr>
);

export default FinancialStatements;
