// Periods for reports and statements (REP-5), and what each is compared with (REP-6). Days are the company's: today in
// its time zone, weeks from its first day of the week, quarters and years from its financial year.
import { companyFinancialYearStart } from "./companyApi";
import { startOfCompanyWeek, todayIso } from "./format";

// "all": no dates at all, for reports of what is open now (open orders, dispatches not invoiced)
export type PeriodPreset =
  | "all"
  | "today" | "yesterday" | "last-7-days" | "last-30-days"
  | "this-week" | "last-week" | "this-fortnight" | "last-fortnight"
  | "this-month" | "last-month" | "this-quarter" | "last-quarter" | "this-year" | "last-year"
  | "custom";

export interface Period {
  preset: PeriodPreset;
  from: string;
  to: string;
}

/** The presets in the order lists show them; those of now end today (this week so far, this month so far…). */
export const PERIOD_GROUPS: { label: string; presets: { value: PeriodPreset; label: string }[] }[] = [
  {
    label: "Days",
    presets: [
      { value: "today", label: "Today" },
      { value: "yesterday", label: "Yesterday" },
      { value: "last-7-days", label: "Last 7 days" },
      { value: "last-30-days", label: "Last 30 days" },
    ],
  },
  {
    label: "Weeks",
    presets: [
      { value: "this-week", label: "This week" },
      { value: "last-week", label: "Last week" },
      { value: "this-fortnight", label: "This fortnight" },
      { value: "last-fortnight", label: "Last fortnight" },
    ],
  },
  {
    label: "Months",
    presets: [
      { value: "this-month", label: "This month" },
      { value: "last-month", label: "Last month" },
      { value: "this-quarter", label: "This quarter" },
      { value: "last-quarter", label: "Last quarter" },
    ],
  },
  {
    label: "Financial years",
    presets: [
      { value: "this-year", label: "This year" },
      { value: "last-year", label: "Last year" },
    ],
  },
];

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Local calendar days: never parsed as UTC, never moved by the browser's zone
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const lastDayOf = (y: number, month: number) => new Date(y, month + 1, 0).getDate();

export const addDays = (iso: string, days: number): string => {
  const d = dateOf(iso);
  return isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
};

/** Days from one date to another, both counted: the 1st to the 1st is one day. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.UTC(...utcOf(to)) - Date.UTC(...utcOf(from))) / 86_400_000) + 1;
const utcOf = (iso: string): [number, number, number] => {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m - 1, d];
};

const isMonthEnd = (iso: string) => {
  const d = dateOf(iso);
  return d.getDate() === lastDayOf(d.getFullYear(), d.getMonth());
};

/** The same day some months away; the last day of a month stays the last day (28 Feb ↔ 31 Mar only for month ends). */
const addMonths = (iso: string, months: number, keepMonthEnd: boolean): string => {
  const d = dateOf(iso);
  const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = lastDayOf(first.getFullYear(), first.getMonth());
  const day = keepMonthEnd && isMonthEnd(iso) ? last : Math.min(d.getDate(), last);
  return isoOf(new Date(first.getFullYear(), first.getMonth(), day));
};

/** The dates of a preset; the current week, fortnight, month, quarter and financial year end today. */
export const periodFor = (preset: PeriodPreset, todayText: string = todayIso()): Period => {
  const today = dateOf(todayText);
  const y = today.getFullYear();
  const m = today.getMonth();
  const sinceYearStart = (m - (companyFinancialYearStart() - 1) + 12) % 12;
  const week = isoOf(startOfCompanyWeek(today));
  const months = (start: number, count: number): Period => {
    const end = isoOf(new Date(y, start + count, 0));
    return { preset, from: isoOf(new Date(y, start, 1)), to: end > todayText ? todayText : end };
  };
  switch (preset) {
    case "all":
      return { preset, from: "", to: "" };
    case "today":
      return { preset, from: todayText, to: todayText };
    case "yesterday":
      return { preset, from: addDays(todayText, -1), to: addDays(todayText, -1) };
    case "last-7-days":
      return { preset, from: addDays(todayText, -6), to: todayText };
    case "last-30-days":
      return { preset, from: addDays(todayText, -29), to: todayText };
    case "this-week":
      return { preset, from: week, to: todayText };
    case "last-week":
      return { preset, from: addDays(week, -7), to: addDays(week, -1) };
    // Two weeks: last week and this one so far; the two before them
    case "this-fortnight":
      return { preset, from: addDays(week, -7), to: todayText };
    case "last-fortnight":
      return { preset, from: addDays(week, -21), to: addDays(week, -8) };
    case "last-month":
      return months(m - 1, 1);
    case "this-quarter":
      return months(m - (sinceYearStart % 3), 3);
    case "last-quarter":
      return months(m - (sinceYearStart % 3) - 3, 3);
    case "this-year":
      return months(m - sinceYearStart, 12);
    case "last-year":
      return months(m - sinceYearStart - 12, 12);
    default:
      return months(m, 1);
  }
};

// Where dates are those of more than one preset (the 1st of a month: today, this month…), the longer habit first
const RECOGNISED: PeriodPreset[] = ["this-month", "last-month", "this-quarter", "last-quarter", "this-year", "last-year", "this-week",
  "last-week", "this-fortnight", "last-fortnight", "today", "yesterday", "last-7-days", "last-30-days"];

/** The period of two dates from an address: the preset they are today (preferred first), else custom. */
export const periodOf = (from: string, to: string, preferred?: PeriodPreset): Period => {
  const order = preferred && preferred !== "custom" && preferred !== "all" ? [preferred, ...RECOGNISED] : RECOGNISED;
  const match = order.find((preset) => {
    const p = periodFor(preset);
    return p.from === from && p.to === to;
  });
  return { preset: match ?? "custom", from, to };
};

/* ================= What a period is compared with (REP-6) ================= */

export type CompareKind = "previous" | "last-year" | "hijri-year" | "budget" | "custom";

export const COMPARE_KINDS: { value: CompareKind; label: string }[] = [
  { value: "previous", label: "Previous period" },
  { value: "last-year", label: "Same period last year" },
  { value: "hijri-year", label: "Same Hijri dates last year" },
  { value: "budget", label: "Budget" },
  { value: "custom", label: "Other dates" },
];

const MONTHS_OF: Partial<Record<PeriodPreset, number>> = {
  "this-month": 1, "last-month": 1, "this-quarter": 3, "last-quarter": 3, "this-year": 12, "last-year": 12,
};
const DAYS_OF: Partial<Record<PeriodPreset, number>> = {
  today: 1, yesterday: 1, "last-7-days": 7, "last-30-days": 30, "this-week": 7, "last-week": 7, "this-fortnight": 14, "last-fortnight": 14,
};
const BY_WEEK: PeriodPreset[] = ["this-week", "last-week", "this-fortnight", "last-fortnight"];

const monthsSpanned = (from: string, to: string) => {
  const a = dateOf(from);
  const b = dateOf(to);
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
};

const back = (p: Period, months: number) => ({ from: addMonths(p.from, -months, false), to: addMonths(p.to, -months, true) });

/**
 * The dates a period is compared with, or null when there are none (no dates, the budget, other dates chosen by hand).
 * Previous: the same part of the month, quarter or financial year before (1–12 Nov with 1–12 Oct), the week before, or as
 * many days just before. Last year: the same dates; weeks keep their weekdays (52 weeks back).
 */
export const comparedDates = (p: Period, kind: CompareKind): { from: string; to: string } | null => {
  if (!p.from || !p.to || p.to < p.from) return null;
  if (kind === "last-year") {
    return BY_WEEK.includes(p.preset) ? { from: addDays(p.from, -364), to: addDays(p.to, -364) } : back(p, 12);
  }
  if (kind === "hijri-year") {
    const from = hijriYearBefore(p.from);
    // The last day of a Hijri month stays the last day, whether that month had 29 or 30 days
    const after = hijriYearBefore(addDays(p.to, 1));
    return from && after ? { from, to: addDays(after, -1) } : null;
  }
  if (kind === "previous") {
    const months = MONTHS_OF[p.preset];
    if (months) return back(p, months);
    const days = DAYS_OF[p.preset];
    if (days) return { from: addDays(p.from, -days), to: addDays(p.to, -days) };
    // Dates from the first of a month compare with the months before, others with as many days before
    if (p.from.endsWith("-01") && p.to > p.from) return back(p, monthsSpanned(p.from, p.to));
    const length = daysBetween(p.from, p.to);
    return { from: addDays(p.from, -length), to: addDays(p.to, -length) };
  }
  return null;
};

let hijri: Intl.DateTimeFormat | null | undefined;
const hijriParts = (iso: string) => {
  if (hijri === undefined) {
    try {
      hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
    } catch {
      hijri = null;
    }
  }
  if (!hijri) return null;
  const parts = Object.fromEntries(hijri.formatToParts(new Date(Date.UTC(...utcOf(iso), 12))).map((x) => [x.type, x.value]));
  return { year: parseInt(parts.year, 10), month: +parts.month, day: +parts.day };
};

/** The Gregorian date of the same Hijri day a year earlier (30 becomes 29 where that month was shorter). */
export const hijriYearBefore = (iso: string): string | null => {
  const day = hijriParts(iso);
  if (!day) return null;
  let shorter: string | null = null;
  // A Hijri year has 354 or 355 days
  for (let days = 352; days <= 357; days++) {
    const candidate = addDays(iso, -days);
    const c = hijriParts(candidate);
    if (!c || c.year !== day.year - 1 || c.month !== day.month) continue;
    if (c.day === day.day) return candidate;
    if (day.day === 30 && c.day === 29) shorter = candidate;
  }
  return shorter;
};

/** A figure against what it is compared with; percent is null when there is nothing (or a loss) to measure it by. */
export const changeOf = (now: number, then: number): { difference: number; percent: number | null } => {
  const difference = now - then;
  return { difference, percent: then > 0.0005 ? (difference / then) * 100 : null };
};

/* ================= Columns of a trend (REP-7) ================= */

export type ColumnKind = "day" | "week" | "fortnight" | "month" | "quarter";

/** The columns a trend can have, and how many it shows when no dates are chosen (the current one included, so far). */
export const COLUMN_KINDS: { value: ColumnKind; label: string; count: number; latest: string }[] = [
  { value: "day", label: "Days", count: 14, latest: "Last 14 days" },
  { value: "week", label: "Weeks", count: 13, latest: "Last 13 weeks" },
  { value: "fortnight", label: "Fortnights", count: 13, latest: "Last 13 fortnights" },
  { value: "month", label: "Months", count: 12, latest: "Last 12 months" },
  { value: "quarter", label: "Quarters", count: 8, latest: "Last 8 quarters" },
];

/** As the server allows: two months of days. */
export const MOST_COLUMNS = 62;

/** The first day of the column a day is in; fortnights are the ones of This fortnight (last week and this one). */
export const columnStart = (iso: string, kind: ColumnKind, todayText: string = todayIso()): string => {
  const d = dateOf(iso);
  if (kind === "day") return iso;
  if (kind === "week") return isoOf(startOfCompanyWeek(d));
  if (kind === "fortnight") {
    const anchor = periodFor("this-fortnight", todayText).from;
    return addDays(anchor, Math.floor((daysBetween(anchor, iso) - 1) / 14) * 14);
  }
  const back = kind === "quarter" ? ((d.getMonth() - (companyFinancialYearStart() - 1) + 12) % 12) % 3 : 0;
  return isoOf(new Date(d.getFullYear(), d.getMonth() - back, 1));
};

/** The first day of the column some columns later (or earlier) than one starting on `start`. */
const stepColumn = (start: string, kind: ColumnKind, steps: number): string => {
  if (kind === "month" || kind === "quarter") return addMonths(start, steps * (kind === "month" ? 1 : 3), false);
  return addDays(start, steps * (kind === "day" ? 1 : kind === "week" ? 7 : 14));
};

/** The dates a trend covers when none are chosen: its usual number of columns, up to today. */
export const latestColumns = (kind: ColumnKind, todayText: string = todayIso()): { from: string; to: string } => {
  const count = COLUMN_KINDS.find((k) => k.value === kind)?.count ?? 12;
  return { from: stepColumn(columnStart(todayText, kind, todayText), kind, 1 - count), to: todayText };
};

/** The first days of the columns from one date to another; the first column starts on the first date itself. */
export const columnStarts = (from: string, to: string, kind: ColumnKind, todayText: string = todayIso()): string[] => {
  if (!from || !to || to < from) return [];
  const starts = [from];
  for (let next = stepColumn(columnStart(from, kind, todayText), kind, 1); next <= to; next = stepColumn(next, kind, 1)) {
    starts.push(next);
    // Dates typed by hand can span centuries; what is past the limit only has to be known to be too many
    if (starts.length > 4000) break;
  }
  return starts;
};

/** Whether a column is less than its whole week, month…: "sofar" when it runs to today, "part" when the dates cut it. */
export const columnPart = (from: string, to: string, kind: ColumnKind, todayText: string = todayIso()): "sofar" | "part" | null => {
  const start = columnStart(from, kind, todayText);
  const end = addDays(stepColumn(start, kind, 1), -1);
  if (from !== start) return "part";
  return to === end ? null : to === todayText ? "sofar" : "part";
};
