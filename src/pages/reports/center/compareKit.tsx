// Comparing a report's period with another one (REP-6): the previous period, the same dates a year ago or dates of choice.
import React, { useEffect, useMemo, useState } from "react";
import { ToasterService } from "../../../Services/ToasterService";
import type { ColumnDef } from "../../../components/common/Table";
import { formatDate, hijriEnabled } from "../../../company/format";
import { COMPARE_KINDS, CompareKind, Period, addDays, changeOf, columnStart, comparedDates, daysBetween, periodFor } from "../../../company/periods";
import { apiError, money } from "../../Invoice/invoiceShared";
import { t } from "../../../i18n/i18n";
import { Field, ReportColumn, num } from "./reportKit";

export interface Compare {
  kind: CompareKind | "";
  /** Dates chosen by hand (kind "custom"). */
  from: string;
  to: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const inputClass =
  "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20";

/** The dates compared with: worked out from the period, or the ones chosen by hand. */
export const datesOf = (compare: Compare, period: Period): { from: string; to: string } | null => {
  if (!compare.kind) return null;
  if (compare.kind === "custom") return ISO.test(compare.from) && ISO.test(compare.to) && compare.from <= compare.to ? { from: compare.from, to: compare.to } : null;
  return comparedDates(period, compare.kind);
};

/** Choosing a kind: "Other dates" starts from the ones it was comparing with. */
export const chooseKind = (kind: CompareKind | "", compare: Compare, period: Period): Compare => {
  if (kind !== "custom") return { kind, from: "", to: "" };
  const start = datesOf(compare, period) ?? comparedDates(period, "previous") ?? periodFor("last-month");
  return { kind, from: start.from, to: start.to };
};

/** A report's comparison, kept in its address with the other filters (`values` goes into useSyncedParams). */
export const useCompare = (params: URLSearchParams, period: Period) => {
  const [compare, setCompare] = useState<Compare>(() => {
    const kind = COMPARE_KINDS.find((k) => k.value === params.get("compare") && k.value !== "budget")?.value ?? "";
    return { kind, from: params.get("compareFrom") ?? "", to: params.get("compareTo") ?? "" };
  });
  const dates = useMemo(() => datesOf(compare, period), [compare, period]);
  const custom = compare.kind === "custom";
  return {
    compare,
    setCompare,
    dates,
    values: { compare: compare.kind || undefined, compareFrom: custom ? compare.from : undefined, compareTo: custom ? compare.to : undefined },
  };
};

/** The kinds a page offers; Hijri dates only for companies that show them. */
export const CompareOptions: React.FC<{ budget?: boolean; selected?: string }> = ({ budget, selected }) => (
  <>
    <option value="">{t("Nothing")}</option>
    {COMPARE_KINDS.filter((k) => (k.value !== "budget" || budget) && (k.value !== "hijri-year" || hijriEnabled() || selected === k.value)).map((k) => (
      <option key={k.value} value={k.value}>
        {t(k.label)}
      </option>
    ))}
  </>
);

export const ComparePicker: React.FC<{ value: Compare; onChange: (next: Compare) => void; period: Period; dates: { from: string; to: string } | null }> = ({
  value,
  onChange,
  period,
  dates,
}) => (
  <>
    <Field label="Compare with">
      <select className={inputClass} value={value.kind} onChange={(e) => onChange(chooseKind(e.target.value as CompareKind | "", value, period))}>
        <CompareOptions selected={value.kind} />
      </select>
    </Field>
    {value.kind === "custom" && (
      <>
        <Field label="Compared from">
          <input type="date" className={inputClass} value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
        </Field>
        <Field label="Compared to">
          <input type="date" className={inputClass} value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </Field>
      </>
    )}
    {value.kind && value.kind !== "custom" && dates && <span className="pb-2.5 text-xs text-slate-500">{rangeText(dates)}</span>}
    {value.kind === "custom" && !dates && <span className="pb-2.5 text-xs text-red-600">{t("Choose both dates, the first before the last")}</span>}
  </>
);

export const rangeText = (dates: { from: string; to: string }) =>
  dates.from === dates.to ? formatDate(dates.from) : `${formatDate(dates.from)} – ${formatDate(dates.to)}`;

/**
 * The same report for the compared dates; null while there are none, while it loads or when it could not be read.
 * `fetch` is the report's own request (memoised: a new one loads again).
 */
export const useCompared = <T,>(dates: { from: string; to: string } | null, fetch: (from: string, to: string) => Promise<T | null>): T | null => {
  const [result, setResult] = useState<{ key: unknown; data: T } | null>(null);
  const from = dates?.from;
  const to = dates?.to;
  useEffect(() => {
    setResult(null);
    if (!from || !to) return;
    let alive = true;
    fetch(from, to)
      .then((data) => alive && setResult(data ? { key: fetch, data } : null))
      .catch((err) => alive && ToasterService.error(apiError(err, t("The compared period could not be loaded"))));
    return () => {
      alive = false;
    };
  }, [from, to, fetch]);
  // A result of other filters or another grouping never shows beside the new rows
  return from && result && result.key === fetch ? result.data : null;
};

/* ================= Rows ================= */

/** A row with the same row of the compared dates; `then` is missing while there is no comparison. */
export type Compared<R> = R & { then?: R };

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

/**
 * The rows with what each was in the compared dates. Rows only there are added with nothing now; grouped by month, week or
 * day, the first one of a period goes beside the first of the other.
 */
export const withCompared = <R extends { key: string; label: string }>(
  rows: R[],
  compared: R[] | undefined,
  none: (row: R) => R,
  times?: { from: string; comparedFrom: string; kind?: "month" | "week" | "day" }
): Compared<R>[] => {
  if (!compared) return rows;
  const kind = times?.kind ?? "month";
  const first = (iso: string) => (kind === "week" ? columnStart(iso, "week") : iso);
  const shift = !times ? 0 : kind === "month" ? monthIndex(times.from) - monthIndex(times.comparedFrom) : daysBetween(first(times.comparedFrom), first(times.from)) - 1;
  const keyOf = (key: string) => {
    if (!times || !(kind === "month" ? /^\d{4}-\d{2}$/ : ISO).test(key)) return key;
    if (kind !== "month") return addDays(key, shift);
    const at = monthIndex(key) + shift;
    return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
  };
  const then = new Map(compared.map((r) => [keyOf(r.key), r]));
  const here = new Set(rows.map((r) => r.key));
  return [
    ...rows.map((r) => ({ ...r, then: then.get(r.key) ?? none(r) })),
    ...[...then].filter(([key]) => !here.has(key)).map(([key, r]) => ({ ...none(r), key, label: times ? key : r.label, then: r })),
  ];
};

/* ================= Columns ================= */

const tone = (difference: number, better: "up" | "down" | null) =>
  Math.abs(difference) < 0.0005 || !better ? "text-slate-600" : difference > 0 === (better === "up") ? "text-green-700" : "text-red-600";

export const signed = (value: number, text: (n: number) => string) =>
  `${value > 0.0005 ? "+" : value < -0.0005 ? "-" : ""}${text(Math.abs(value))}`;
export const percentText = (value: number | null) => (value === null ? "—" : signed(value, (n) => `${n.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`));

/** Compared, Difference and Change % for one figure of the rows, shown once the comparison is there. better: what is good news. */
export const compareColumns = <R extends { id: string }>(
  value: (row: R) => number,
  better: "up" | "down" | null
): ColumnDef<Compared<R>>[] => {
  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const then = (r: Compared<R>) => (r.then ? value(r.then) : 0);
  return [
    {
      key: "compared",
      label: "Compared",
      ...right,
      sortValueGetter: then,
      render: (r) => <span dir="ltr" className="text-sm text-slate-600">{money(then(r))}</span>,
    },
    {
      key: "difference",
      label: "Difference",
      ...right,
      sortValueGetter: (r) => value(r) - then(r),
      render: (r) => {
        const { difference } = changeOf(value(r), then(r));
        return <span dir="ltr" className={`text-sm font-medium ${tone(difference, better)}`}>{signed(difference, money)}</span>;
      },
    },
    {
      key: "change",
      label: "Change %",
      ...right,
      sortValueGetter: (r) => changeOf(value(r), then(r)).percent ?? -Infinity,
      render: (r) => {
        const { difference, percent } = changeOf(value(r), then(r));
        return <span dir="ltr" className={`text-sm ${tone(difference, better)}`}>{percentText(percent)}</span>;
      },
    },
  ];
};

/** The same three for Excel, the PDF and the print. */
export const compareExport = <R extends { id: string }>(value: (row: R) => number): ReportColumn<Compared<R>>[] => {
  const then = (r: Compared<R>) => (r.then ? value(r.then) : 0);
  return [
    { label: "Compared", value: then, format: "money" },
    { label: "Difference", value: (r) => round3(changeOf(value(r), then(r)).difference), format: "money" },
    { label: "Change %", value: (r) => round3(changeOf(value(r), then(r)).percent), format: "percent" },
  ];
};

// Excel shows numbers as they are: no 0.1 + 0.2 tails
const round3 = (value: number | null) => (value === null ? "" : Math.round(value * 1000) / 1000);

/** "+1,200.00 (+8.3%)" against the compared figure, under a total. */
export const Change: React.FC<{ now: unknown; then: unknown; better: "up" | "down" | null }> = ({ now, then, better }) => {
  if (then === null || then === undefined) return null;
  const { difference, percent } = changeOf(num(now), num(then));
  return (
    <p className={`mt-1 text-xs font-medium ${tone(difference, better)}`}>
      {/* A sign must stay before its figure on Arabic screens too */}
      <bdi dir="ltr">
        {signed(difference, money)}
        {percent !== null && ` (${percentText(percent)})`}
      </bdi>
      <span className="font-normal text-slate-500"> {t("from {amount}", { amount: `\u2066${money(num(then))}\u2069` })}</span>
    </p>
  );
};
