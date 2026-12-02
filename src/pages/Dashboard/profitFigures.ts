// The profit panel's figures (REP-9) as the invoice service sends them, and how they read.
import axios from "axios";
import { weekDays } from "../../company/format";

export interface ProfitFigures {
  from: string;
  to: string;
  netSales: number;
  grossProfit: number;
  /** Of the sales with a known cost; none without any. */
  marginPercent: number | null;
  uncostedSales: number;
}
export type ProfitSpan = "DAY" | "WEEK" | "MONTH";
export interface ProfitCompared {
  span: ProfitSpan;
  now: ProfitFigures;
  /** The same day last week, the same days last week, the same days last month. */
  before: ProfitFigures;
  /** Gross profit against before's, in percent; none when before earned nothing. */
  change: number | null;
}
export interface ProfitNet {
  from: string;
  to: string;
  revenue: number;
  netProfit: number;
  comparedFrom: string;
  comparedTo: string;
  comparedNetProfit: number;
  change: number | null;
  /** Monthly costs not posted yet, counted at last month's amount. */
  estimatedAccounts: string[];
  /** Monthly costs of a month that is over, without anything posted. */
  missingAccounts: string[];
  /** FIN-8: what items marked one-off did to it. */
  oneOff?: number;
}
export interface ProfitOverview {
  asOf: string;
  currency: string | null;
  periods: ProfitCompared[];
  /** False when the stock costs couldn't be read: gross profits then mean nothing. */
  costsKnown: boolean;
  net: ProfitNet | null;
}

/** net: also the month's net profit (for people who may open the financial statements). */
export const loadProfit = (net: boolean): Promise<ProfitOverview> =>
  axios.get<ProfitOverview>("/v1/api/invoice/reports/margin/overview", { params: { weekStart: weekDays()[0], net } }).then((r) => r.data);

/** "+12.5%", "−4%", "0%"; large changes without decimals. */
export const changeText = (change: number): string =>
  `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toLocaleString("en-US", { maximumFractionDigits: Math.abs(change) >= 100 ? 0 : 1 })}%`;

export const percentText = (percent: number | null): string =>
  percent === null ? "—" : `${percent < 0 ? "−" : ""}${Math.abs(percent).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

/** What a row is called and what it is compared with; dayName names the day last week. */
export const spanNames = (p: ProfitCompared, dayName: (date: string) => string): { now: string; before: string; vars?: Record<string, string> } =>
  p.span === "DAY" ? { now: "Today", before: "{day} last week", vars: { day: dayName(p.before.from) } }
    : p.span === "WEEK" ? { now: "This week", before: "same days last week" }
      : { now: "This month", before: "same days last month" };

/** The Gross Margin report of a row: today by product, a week or a month by day. */
export const marginLink = (p: ProfitCompared): string =>
  `/reports/gross-margin?${new URLSearchParams({ from: p.now.from, to: p.now.to, groupBy: p.span === "DAY" ? "PRODUCT" : "DAY" })}`;

/** This month's sales without a known cost, or 0. */
export const uncostedOf = (overview?: ProfitOverview): number =>
  overview?.periods.find((p) => p.span === "MONTH")?.now.uncostedSales ?? 0;
