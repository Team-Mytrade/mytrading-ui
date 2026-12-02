// Gross margin by day, week or month, and split over branches or sales people (REP-8): rows, names and figures.
import { formatDate, todayIso, weekdayName } from "../../../company/format";
import { MOST_COLUMNS, addDays, columnPart, columnStart } from "../../../company/periods";
import { TrendPoint, axisName, columnDates } from "../../Invoice/trendFigures";
import { monthLabel } from "../../Invoice/invoiceShared";
import { t } from "../../../i18n/i18n";

export type TimeGroup = "DAY" | "WEEK" | "MONTH";
export const isTime = (groupBy: string): groupBy is TimeGroup => groupBy === "DAY" || groupBy === "WEEK" || groupBy === "MONTH";

/** What one branch or sales person has of a row (the service's figures). */
export interface MarginCell {
  netSales: number;
  costedSales: number;
  cost: number;
  margin: number;
  marginPercent?: number | null;
}

export interface MarginPart {
  key: string;
  label: string | null;
  total: MarginCell;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const noon = (iso: string) => new Date(`${iso}T12:00:00`);

/** The days a row of this key covers inside the report's dates. */
export const rowDates = (key: string, groupBy: TimeGroup, from: string, to: string): { from: string; to: string } => {
  let first = key;
  let last = key;
  if (groupBy === "WEEK") last = addDays(key, 6);
  if (groupBy === "MONTH") {
    const [y, m] = key.split("-").map(Number);
    first = `${key}-01`;
    last = addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`, -1);
  }
  return { from: first < from ? from : first, to: last > to ? to : last };
};

/** "Sun 30/11/2026", "29/11/2026 – 05/12/2026 (so far)", "November 2026". */
export const timeLabel = (key: string, groupBy: TimeGroup, from: string, to: string): string => {
  if (groupBy === "MONTH") return monthLabel(key);
  if (!ISO.test(key)) return key;
  if (groupBy === "DAY") return `${weekdayName(noon(key))} ${formatDate(key)}`;
  const dates = rowDates(key, "WEEK", from, to);
  const part = columnPart(dates.from, dates.to, "week");
  return part ? `${columnDates(dates)} (${t(part === "sofar" ? "so far" : "part")})` : columnDates(dates);
};

/**
 * The days (or weeks) of the dates in order, those without sales too; nothing when there would be more than the chart and
 * the table take, then only those with sales show. Days still to come are left out.
 */
export const timeKeys = (groupBy: TimeGroup, from: string, to: string): string[] => {
  if (groupBy === "MONTH" || !ISO.test(from) || !ISO.test(to)) return [];
  const last = to > todayIso() ? todayIso() : to;
  const keys: string[] = [];
  for (let key = groupBy === "WEEK" ? columnStart(from, "week") : from; key <= last; key = addDays(key, groupBy === "WEEK" ? 7 : 1)) {
    keys.push(key);
    if (keys.length > MOST_COLUMNS) return [];
  }
  return keys;
};

/** The rows with those of the dates that have none, in order. */
export const filled = <R extends { key: string }>(rows: R[], keys: string[], none: (key: string) => R): R[] => {
  if (!keys.length) return rows;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return [...new Set([...keys, ...rows.map((r) => r.key)])].sort().map((key) => byKey.get(key) ?? none(key));
};

/** The chart's points: net sales and gross margin, with the margin %. */
export const marginPoints = (rows: { key: string; netSales: unknown; margin: unknown; marginPercent?: number | null }[], groupBy: TimeGroup, from: string, to: string): TrendPoint[] =>
  rows.map((r) => {
    const dates = rowDates(r.key, groupBy, from, to);
    const kind = groupBy === "DAY" ? "day" : groupBy === "WEEK" ? "week" : "month";
    return {
      axis: axisName(dates, kind), name: timeLabel(r.key, groupBy, from, to), dates: columnDates(dates), part: kind === "day" ? null : columnPart(dates.from, dates.to, kind),
      revenue: Number(r.netSales) || 0, gross: Number(r.margin) || 0, net: 0, grossPercent: typeof r.marginPercent === "number" ? r.marginPercent : null, netPercent: null,
    };
  });

/* ================= Split over branches or sales people ================= */

/** More than these share one column. */
export const MOST_PARTS = 6;
export type Figure = "margin" | "marginPercent" | "netSales";
export const FIGURES: { value: Figure; label: string }[] = [
  { value: "margin", label: "Gross margin" },
  { value: "marginPercent", label: "Gross margin %" },
  { value: "netSales", label: "Net sales" },
];

/** The columns: the parts with the largest margin, and the others together. */
export const partColumns = (parts: MarginPart[], name: (part: MarginPart) => string, others: string): { key: string; label: string; keys: string[] }[] => {
  const shown = parts.length <= MOST_PARTS + 1 ? parts : parts.slice(0, MOST_PARTS);
  const rest = parts.slice(shown.length);
  return [...shown.map((p) => ({ key: p.key, label: name(p), keys: [p.key] })), ...(rest.length ? [{ key: "others", label: others, keys: rest.map((p) => p.key) }] : [])];
};

/** One figure of some parts of a row; none where they sold nothing (or, for the %, nothing with a known cost). */
export const partFigure = (split: Record<string, MarginCell> | null | undefined, keys: string[], figure: Figure): number | null => {
  const cells = keys.map((k) => split?.[k]).filter((c): c is MarginCell => !!c);
  if (!cells.length) return null;
  const sum = (of: (c: MarginCell) => number) => cells.reduce((total, c) => total + (Number(of(c)) || 0), 0);
  if (figure !== "marginPercent") return Math.round(sum((c) => c[figure]) * 1000) / 1000;
  const sales = sum((c) => c.costedSales);
  return Math.abs(sales) < 0.0005 ? null : Math.round((sum((c) => c.margin) / sales) * 10000) / 100;
};
