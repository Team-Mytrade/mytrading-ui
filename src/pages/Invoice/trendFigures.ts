// The P&L's trend (REP-7): the figures of its table, chart and exports, worked out from one profit and loss per column.
import { dateLocale, formatAmount, formatDate } from "../../company/format";
import { ColumnKind, Period, columnPart, columnStarts, latestColumns } from "../../company/periods";
import { OneOffLine, categoryName, gathered, hasOneOff, oneOffProfit } from "./oneOff";
import { t } from "../../i18n/i18n";

export interface TrendLine {
  accountId: number;
  accountCode: string;
  accountName: string;
  amount: number;
}

export interface TrendColumn {
  from: string;
  to: string;
  revenue: TrendLine[];
  totalRevenue: number;
  costOfSales: TrendLine[];
  totalCostOfSales: number;
  grossProfit: number;
  expenses: TrendLine[];
  totalExpenses: number;
  netProfit: number;
  // Monthly costs spread by day that borrowed last month's amount
  estimatedAccountIds?: number[];
  // FIN-8: what of each account's amount is marked one-off, and what that did to the net profit
  oneOff?: OneOffLine[];
  oneOffProfit?: number;
}

/** What the trend shows: its columns and, unless the latest ones, the dates chosen. */
export interface TrendChoice {
  by: ColumnKind;
  latest: boolean;
  period: Period;
}

export const trendDates = ({ by, latest, period }: TrendChoice): { from: string; to: string } =>
  latest ? latestColumns(by) : { from: period.from, to: period.to };

export const trendStarts = (choice: TrendChoice): string[] => {
  const { from, to } = trendDates(choice);
  return columnStarts(from, to, choice.by);
};

/* ================= Column names ================= */

const dayOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const text = (iso: string, options: Intl.DateTimeFormatOptions) => dayOf(iso).toLocaleDateString(dateLocale("en-GB"), options);
const shortDay = (iso: string) => text(iso, { day: "numeric", month: "short" });

/** A column's name in the table; a month or quarter cut by the dates shows the dates instead. */
export const columnName = (column: { from: string; to: string }, kind: ColumnKind): string => {
  const { from, to } = column;
  const part = columnPart(from, to, kind);
  if (kind === "day") return text(from, { day: "numeric", month: "short", year: "numeric" });
  if (part !== "part" && kind === "month") return text(from, { month: "short", year: "numeric" });
  if (part !== "part" && kind === "quarter") {
    const last = dayOf(from);
    const end = new Date(last.getFullYear(), last.getMonth() + 2, 1);
    return `${text(from, { month: "short" })} – ${end.toLocaleDateString(dateLocale("en-GB"), { month: "short", year: "numeric" })}`;
  }
  return from === to ? shortDay(from) : `${shortDay(from)} – ${shortDay(to)}`;
};

/** The small line under a name: the weekday, or that the column isn't whole. */
export const columnNote = (column: { from: string; to: string }, kind: ColumnKind): string => {
  if (kind === "day") return text(column.from, { weekday: "short" });
  const part = columnPart(column.from, column.to, kind);
  return part === "sofar" ? t("so far") : part === "part" ? t("part") : kind === "month" || kind === "quarter" ? "" : column.to.slice(0, 4);
};

/** The name on the chart's axis: short, the column's first day for days, weeks and fortnights. */
export const axisName = (column: { from: string }, kind: ColumnKind): string =>
  kind === "month" || kind === "quarter" ? text(column.from, { month: "short", year: "2-digit" }) : shortDay(column.from);

export const columnDates = (column: { from: string; to: string }) =>
  column.from === column.to ? formatDate(column.from) : `${formatDate(column.from)} – ${formatDate(column.to)}`;

/* ================= Rows ================= */

export type RowKind = "heading" | "account" | "category" | "total" | "result" | "percent";

export interface TrendRow {
  key: string;
  kind: RowKind;
  label: string;
  accountId?: number;
  // One per column; null where there is nothing to show (a heading, a margin without revenue)
  values: (number | null)[];
  total: number | null;
  // Which columns' amounts are estimates (monthly costs spread by day, not posted yet)
  estimates?: boolean[];
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;
const added = (values: number[]) => round3(values.reduce((sum, v) => sum + Number(v || 0), 0));
const share = (part: number, whole: number) => (whole > 0.0005 ? Math.round((part / whole) * 1000) / 10 : null);

type Section = "revenue" | "costOfSales" | "expenses";

// Every account of the section in any column, in account order
const accountRows = (columns: TrendColumn[], section: Section): TrendRow[] => {
  const accounts = new Map<number, TrendLine>();
  columns.forEach((c) => c[section].forEach((line) => accounts.set(line.accountId, line)));
  return [...accounts.values()]
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode, undefined, { numeric: true }))
    .map((account) => {
      const values = columns.map((c) => Number(c[section].find((l) => l.accountId === account.accountId)?.amount ?? 0));
      return {
        key: `${section}-${account.accountId}`, kind: "account", label: `${account.accountCode} · ${account.accountName}`, accountId: account.accountId, values, total: added(values),
        estimates: section === "expenses" ? columns.map((c, i) => values[i] !== 0 && !!c.estimatedAccountIds?.includes(account.accountId)) : undefined,
      } as TrendRow;
    });
};

/** The rows of the trend, in the order of the profit and loss; category: expenses gathered by it (FIN-8). */
export const trendRows = (columns: TrendColumn[], withAccounts: boolean, category?: (accountId: number) => string): TrendRow[] => {
  const sum = (key: string, kind: RowKind, label: string, pick: (c: TrendColumn) => number): TrendRow => {
    const values = columns.map((c) => Number(pick(c)));
    return { key, kind, label: t(label), values, total: added(values) };
  };
  const heading = (key: string, label: string): TrendRow => ({ key, kind: "heading", label: t(label), values: columns.map(() => null), total: null });
  const section = (name: Section, label: string) => (withAccounts ? [heading(`h-${name}`, label), ...accountRows(columns, name)] : []);
  const revenue = sum("revenue", "total", withAccounts ? "Total revenue" : "Revenue", (c) => c.totalRevenue);
  const cost = sum("cost", "total", withAccounts ? "Total cost of sales" : "Cost of sales", (c) => c.totalCostOfSales);
  const gross = sum("gross", "result", "Gross profit", (c) => c.grossProfit);
  const expenses = sum("expenses", "total", withAccounts ? "Total expenses" : "Expenses", (c) => c.totalExpenses);
  const net = sum("net", "result", "Net profit", (c) => c.netProfit);
  const percent = (key: string, label: string, of: TrendRow): TrendRow => ({
    key, kind: "percent", label: t(label), values: of.values.map((v, i) => share(v ?? 0, revenue.values[i] ?? 0)), total: share(of.total ?? 0, revenue.total ?? 0),
  });
  // Each category with its accounts, or alone while the accounts aren't shown
  const categories = category
    ? gathered(accountRows(columns, "expenses"), (r) => r.accountId as number, category).flatMap((g): TrendRow[] => {
        const values = columns.map((_, i) => added(g.items.map((r) => r.values[i] ?? 0)));
        return [{ key: `c-${g.category}`, kind: "category", label: categoryName(g.category), values, total: added(values) }, ...(withAccounts ? g.items : [])];
      })
    : null;
  const oneOff = sum("oneOff", "total", "Of which one-off items", (c) => oneOffProfit(c));
  const without = sum("netWithout", "result", "Net profit without one-off items", (c) => round3(Number(c.netProfit) - oneOffProfit(c)));
  return [
    ...section("revenue", "Revenue"), revenue,
    ...section("costOfSales", "Cost of sales"), cost,
    gross, percent("grossPercent", "Gross margin %", gross),
    ...(categories ? [heading("h-expenses", "Expenses"), ...categories] : section("expenses", "Expenses")),
    categories ? { ...expenses, label: t("Total expenses") } : expenses,
    net, percent("netPercent", "Net margin %", net),
    ...(hasOneOff(...columns) ? [oneOff, without, percent("withoutPercent", "Net margin %", without)] : []),
  ];
};

/** A cell as it is shown: amounts without the currency, which the table names once. */
export const cellText = (row: TrendRow, value: number | null): string =>
  value === null ? (row.kind === "percent" ? "—" : "") : row.kind === "percent" ? `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })}%` : formatAmount(value);

export interface TrendPoint {
  axis: string;
  name: string;
  dates: string;
  part: "sofar" | "part" | null;
  revenue: number;
  gross: number;
  net: number;
  grossPercent: number | null;
  netPercent: number | null;
}

/** Round steps for a chart's scale, zero always among them. */
export const niceTicks = (values: number[], count = 5): number[] => {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rough = (high - low || 1) / (count - 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * power >= rough * 0.999) ?? 10) * power;
  const ticks: number[] = [];
  for (let i = Math.floor(low / step + 1e-9); i <= Math.ceil(high / step - 1e-9); i++) ticks.push(Math.round(i * step * 1000) / 1000);
  return ticks;
};

/** The chart's points, one per column. */
export const trendPoints = (columns: TrendColumn[], kind: ColumnKind): TrendPoint[] =>
  columns.map((c) => ({
    axis: axisName(c, kind), name: columnName(c, kind), dates: columnDates(c), part: columnPart(c.from, c.to, kind),
    revenue: Number(c.totalRevenue), gross: Number(c.grossProfit), net: Number(c.netProfit),
    grossPercent: share(Number(c.grossProfit), Number(c.totalRevenue)), netPercent: share(Number(c.netProfit), Number(c.totalRevenue)),
  }));
