import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowDownTrayIcon, DocumentTextIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { CartesianGrid, LabelList, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ToasterService } from "../../Services/ToasterService";
import { useTheme } from "../../context/ThemeContext";
import { companyCurrency, formatMoney } from "../../company/format";
import { COLUMN_KINDS, ColumnKind, MOST_COLUMNS, PeriodPreset, periodFor } from "../../company/periods";
import { PeriodOptions, ReportColumn, exportExcel, exportPdf, useCanExport } from "../reports/center/reportKit";
import { INVOICE_API, apiError } from "./invoiceShared";
import { hasOneOff, withoutOneOff } from "./oneOff";
import { TrendChoice, TrendColumn, TrendPoint, TrendRow, cellText, columnDates, columnName, columnNote, niceTicks, trendDates, trendPoints, trendRows, trendStarts } from "./trendFigures";
import { t } from "../../i18n/i18n";

const INPUT = "h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-cyan-400 focus:outline-none dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-gray-100";
// Room for the arrow, which lies over the text otherwise
const SELECT = `${INPUT} pe-7`;
const CARD = "rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-[#191919]";
const BUTTON = "inline-flex h-8 items-center gap-1.5 rounded-md border border-cyan-200 bg-cyan-50 px-3 text-xs font-medium text-cyan-700 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50";

// A colour per figure, the same in both charts (checked for colour-blind readers on the light and the dark surface)
const SERIES = {
  revenue: { color: "#0097a7", label: "Revenue", end: "Revenue" },
  gross: { color: "#c66a05", label: "Gross profit", end: "Gross profit" },
  net: { color: "#7c3aed", label: "Net profit", end: "Net profit" },
  grossPercent: { color: "#c66a05", label: "Gross margin %", end: "Gross profit" },
  netPercent: { color: "#7c3aed", label: "Net margin %", end: "Net profit" },
} as const;
type SeriesKey = keyof typeof SERIES;

// The surface is the card's: the app draws its white cards in #f1f8e9 on the light theme (index.css)
const CHROME = {
  light: { grid: "#dbe5cf", axis: "#64748b", surface: "#f1f8e9" },
  dark: { grid: "#2a2a2a", axis: "#9ca3af", surface: "#191919" },
};

// More columns than this don't fit a landscape page: the PDF then has a row per period, with the totals
const PDF_COLUMNS = 13;

/** What the columns are and which dates they cover: in the page's filter row. */
export const TrendPicker: React.FC<{ value: TrendChoice; onChange: (next: TrendChoice) => void }> = ({ value, onChange }) => {
  const kind = COLUMN_KINDS.find((k) => k.value === value.by) ?? COLUMN_KINDS[3];
  const { from, to } = value.period;
  const setDates = (nextFrom: string, nextTo: string) => onChange({ ...value, latest: false, period: { preset: "custom", from: nextFrom, to: nextTo } });
  const choose = (preset: string) => {
    if (preset === "latest") onChange({ ...value, latest: true });
    // Custom starts from the dates on show
    else if (preset === "custom") onChange({ ...value, latest: false, period: { preset: "custom", ...trendDates(value) } });
    else onChange({ ...value, latest: false, period: periodFor(preset as PeriodPreset) });
  };
  return (
    <>
      <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-gray-400">
        {t("Columns")}
        <select className={SELECT} value={value.by} onChange={(e) => onChange({ ...value, by: e.target.value as ColumnKind })}>
          {COLUMN_KINDS.map((k) => <option key={k.value} value={k.value}>{t(k.label)}</option>)}
        </select>
      </label>
      <select className={SELECT} value={value.latest ? "latest" : value.period.preset} onChange={(e) => choose(e.target.value)} aria-label={t("Period")}>
        <option value="latest">{t(kind.latest)}</option>
        <PeriodOptions />
      </select>
      {!value.latest && value.period.preset === "custom" && (
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <input type="date" className={INPUT} value={from} onChange={(e) => setDates(e.target.value, to)} aria-label={t("From")} />
          {t("to")}
          <input type="date" className={INPUT} value={to} onChange={(e) => setDates(from, e.target.value)} aria-label={t("To")} />
        </span>
      )}
    </>
  );
};

interface Props {
  choice: TrendChoice;
  /** "" = the whole company, "0" = lines without a cost centre; the same for the branch. */
  centre: string;
  branch: string;
  spread: boolean;
  /** FIN-8: expenses gathered by category (an account's), and the items marked one-off left out. */
  category?: (accountId: number) => string;
  leaveOutOneOff?: boolean;
  /** Filters named on the exports. */
  details: { label: string; value: string }[];
  onOpenAccount: (accountId: number) => void;
  onOpenColumn: (from: string, to: string) => void;
}

/** The profit and loss period by period (REP-7): a column each, with the margins, charts and Excel / PDF. */
const ProfitTrend: React.FC<Props> = ({ choice, centre, branch, spread, category, leaveOutOneOff, details, onOpenAccount, onOpenColumn }) => {
  const canExport = useCanExport(["INVOICE"]);
  // The columns together with how they were cut: new dates must not relabel the old figures while they load
  const [shown, setShown] = useState<{ columns: TrendColumn[]; by: ColumnKind } | null>(null);
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState(true);
  const [busy, setBusy] = useState(false);

  const { from, to } = trendDates(choice);
  const starts = useMemo(() => trendStarts(choice), [choice]);
  const tooMany = starts.length > MOST_COLUMNS;
  const key = tooMany ? "" : starts.join(",");
  const { by } = choice;

  useEffect(() => {
    if (!key) {
      setShown(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    axios
      .get<{ columns: TrendColumn[] }>(`${INVOICE_API}/financial-statements/profit-and-loss/trend`, {
        params: { starts: key, to, ...(centre ? { costCentreId: centre } : {}), ...(branch ? { branchId: branch } : {}), ...(spread ? { spreadByDay: true } : {}) },
      })
      .then(({ data }) => alive && setShown({ columns: Array.isArray(data?.columns) ? data.columns : [], by }))
      .catch((err) => {
        if (!alive) return;
        setShown(null);
        ToasterService.error(apiError(err, t("Could not work out the statement")));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [key, to, by, centre, branch, spread]);

  const loaded = useMemo(() => shown?.columns ?? [], [shown]);
  const columns = useMemo(() => (leaveOutOneOff ? loaded.map(withoutOneOff) : loaded), [loaded, leaveOutOneOff]);
  const leftOut = !!leaveOutOneOff && hasOneOff(...loaded);
  const kind = shown?.by ?? by;
  const rows = useMemo(() => trendRows(columns, accounts, category), [columns, accounts, category]);
  const points = useMemo(() => trendPoints(columns, kind), [columns, kind]);
  const empty = columns.length > 0 && columns.every((c) => !c.revenue.length && !c.costOfSales.length && !c.expenses.length);

  const run = async (work: () => unknown) => {
    try {
      setBusy(true);
      await work();
    } catch {
      ToasterService.error(t("The report could not be exported"));
    } finally {
      setBusy(false);
    }
  };
  const report = { title: "Profit trend", period: { preset: "custom" as const, from: columns[0]?.from ?? from, to: columns[columns.length - 1]?.to ?? to } };
  const notes = [{ label: "Amounts", value: companyCurrency() }, ...details, ...(spread ? [{ label: "Monthly costs", value: t("Spread by day") }] : []),
    ...(leftOut ? [{ label: "One-off items", value: t("Left out") }] : [])];
  const heads = columns.map((c) => [columnName(c, kind), kind === "day" ? "" : columnNote(c, kind)].filter(Boolean).join(" · "));

  // Excel: every account, numbers as numbers
  const excel = () =>
    exportExcel<TrendRow>({
      ...report, details: notes, rows: trendRows(columns, true, category),
      columns: [
        { label: "Account", value: (r) => (r.kind === "account" ? `${category ? "      " : "   "}${r.label}` : r.kind === "category" ? `   ${r.label}` : r.label) },
        ...columns.map((_, i): ReportColumn<TrendRow> => ({ label: heads[i], value: (r) => r.values[i] ?? "" })),
        { label: "Total", value: (r) => r.total ?? "" },
      ],
    });
  // A landscape page holds up to 13 periods; more turn the page around: a row per period
  const pdf = (print: boolean) =>
    columns.length <= PDF_COLUMNS
      ? exportPdf<TrendRow>({
          ...report, compact: true, details: notes, rows,
          columns: [
            { label: "Account", value: (r) => (r.kind === "account" ? `${category ? "      " : "   "}${r.label}` : r.kind === "category" ? `   ${r.label}` : r.kind === "heading" ? r.label.toUpperCase() : r.label) },
            ...columns.map((_, i): ReportColumn<TrendRow> => ({ label: heads[i], value: (r) => cellText(r, r.values[i]) || " ", align: "right" })),
            { label: "Total", value: (r) => cellText(r, r.total) || " ", align: "right" },
          ],
        }, print)
      : exportPdf({
          ...report, details: notes,
          rows: [...columns.map((c, i) => ({ c, name: heads[i], at: i as number | null })), { c: null, name: t("Total"), at: null as number | null }],
          columns: [
            { label: "Period", value: (r) => r.name },
            ...trendRows(columns, false).map((row): ReportColumn<{ c: TrendColumn | null; name: string; at: number | null }> => ({
              label: row.label, value: (r) => cellText(row, r.at === null ? row.total : row.values[r.at]), align: "right",
            })),
          ],
        }, print);

  if (tooMany) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        {starts.length > 4000
          ? t("That is too many columns; at most {most} can be shown. Choose longer columns or a shorter period.", { most: MOST_COLUMNS })
          : t("That is {n} columns; at most {most} can be shown. Choose longer columns or a shorter period.", { n: starts.length, most: MOST_COLUMNS })}
      </p>
    );
  }
  if (!key) return <p className="text-xs text-red-600">{t("Choose both dates, the first before the last")}</p>;
  if (!shown) return <p className="text-sm text-slate-500">{loading ? t("Working it out…") : ""}</p>;

  return (
    <div className={`space-y-4 ${loading ? "opacity-60 transition-opacity" : ""}`} aria-busy={loading}>
      {!spread && kind !== "month" && kind !== "quarter" && (
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Rent and salaries count on the day they were posted, so one column carries the whole month's. Tick Spread monthly costs by day to give each column its share.")}
        </p>
      )}
      {!empty && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
          <TrendChart title="Revenue and profit" points={points} series={["revenue", "gross", "net"]} value={(v) => formatMoney(v)} tick={(v) => formatMoney(v, { compact: true })} />
          <TrendChart title="Margins" points={points} series={["grossPercent", "netPercent"]} value={(v) => `${v.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`} tick={(v) => `${v}%`} percent />
        </div>
      )}

      {leftOut && <p className="text-xs text-violet-700 dark:text-violet-300">{t("Items marked one-off are left out of every figure.")}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Amounts in {currency}. Click a column's name for its profit and loss, an account for its ledger.", { currency: companyCurrency() })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-8 items-center gap-1.5 text-xs text-slate-700 dark:text-gray-200">
            <input type="checkbox" checked={accounts} onChange={(e) => setAccounts(e.target.checked)} />
            {t("Show accounts")}
          </label>
          {canExport && (
            <>
              <button type="button" className={BUTTON} disabled={busy || loading} onClick={() => run(excel)}><ArrowDownTrayIcon className="h-4 w-4" />{t("Excel")}</button>
              <button type="button" className={BUTTON} disabled={busy || loading} onClick={() => run(() => pdf(false))}><DocumentTextIcon className="h-4 w-4" />{t("PDF")}</button>
              <button type="button" className={BUTTON} disabled={busy || loading} onClick={() => run(() => pdf(true))}><PrinterIcon className="h-4 w-4" />{t("Print")}</button>
            </>
          )}
        </div>
      </div>

      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-gray-800 dark:bg-[#191919]">
        <table className="w-full text-xs tabular-nums">
          <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-[#222] dark:text-gray-400">
            <tr>
              <th className="sticky start-0 z-10 min-w-[200px] bg-slate-50 px-3 py-2 text-start uppercase tracking-wide dark:bg-[#222]">{t("Account")}</th>
              {columns.map((c) => (
                <th key={c.from} className="whitespace-nowrap px-2 py-2 text-end font-semibold">
                  <button type="button" title={columnDates(c)} onClick={() => onOpenColumn(c.from, c.to)} className="text-slate-700 hover:text-cyan-700 hover:underline dark:text-gray-200">
                    {columnName(c, kind)}
                  </button>
                  <span className="block text-[10px] font-normal">{columnNote(c, kind) || " "}</span>
                </th>
              ))}
              <th className="whitespace-nowrap px-3 py-2 text-end font-semibold text-slate-700 dark:text-gray-200">{t("Total")}<span className="block"> </span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => <TrendTableRow key={row.key} row={row} span={columns.length + 2} deep={!!category && row.key.startsWith("expenses-")} onOpen={onOpenAccount} />)}
          </tbody>
        </table>
      </section>
      {empty && <p className="text-sm text-slate-500">{t("Nothing posted")}</p>}
      {spread && (
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Monthly costs are spread by day: each column counts each month's amount by the days it has in that month. Amounts in italics are estimates: last month's amount, for a month not over with nothing posted yet.")}
        </p>
      )}
    </div>
  );
};

const TrendTableRow: React.FC<{ row: TrendRow; span: number; deep?: boolean; onOpen: (accountId: number) => void }> = ({ row, span, deep, onOpen }) => {
  if (row.kind === "heading") {
    return (
      <tr>
        <td colSpan={span} className="bg-slate-50/60 p-0 dark:bg-[#1c1c1c]">
          <span className="sticky start-0 inline-block px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{row.label}</span>
        </td>
      </tr>
    );
  }
  const result = row.kind === "result";
  const strong = result ? "font-semibold" : row.kind === "total" || row.kind === "category" ? "font-medium" : "";
  const ink = row.kind === "percent" ? "text-slate-500 dark:text-gray-400" : result || row.kind === "total" ? "text-slate-800 dark:text-gray-100" : "text-slate-700 dark:text-gray-200";
  const border = result ? "border-t-2 border-slate-200 dark:border-gray-700" : row.kind === "percent" ? "" : "border-t border-slate-100 dark:border-gray-800";
  const cell = (value: number | null, key: string, estimate?: boolean) => (
    <td key={key} className={`whitespace-nowrap px-2 py-1.5 text-end ${strong} ${value !== null && value < -0.0005 ? "text-red-600 dark:text-red-400" : ink} ${estimate ? "italic" : ""}`}
      title={estimate ? t("estimate: last month's") : undefined}>
      {/* The minus stays before its figure on Arabic screens too */}
      <bdi dir="ltr">{(row.kind === "account" || row.kind === "category") && value === 0 ? "–" : cellText(row, value)}</bdi>
    </td>
  );
  return (
    <tr className={border}>
      <td className={`sticky start-0 z-10 bg-[#f1f8e9] px-3 py-1.5 text-start dark:bg-[#191919] ${strong} ${ink} ${row.kind === "account" ? (deep ? "ps-9" : "ps-6") : row.kind === "category" ? "ps-6" : ""}`}>
        {row.accountId ? (
          <button type="button" className="text-start hover:text-cyan-700 hover:underline" onClick={() => onOpen(row.accountId as number)}>{row.label}</button>
        ) : row.label}
      </td>
      {row.values.map((value, i) => cell(value, String(i), row.estimates?.[i]))}
      {cell(row.total, "total")}
    </tr>
  );
};

/**
 * Lines over the columns, one scale; a column not over yet, or cut by the dates, ends in a hollow marker. names: other
 * words for a figure, where a report has its own. connect: over columns without a figure (a day without sales has no margin %).
 */
export const TrendChart: React.FC<{
  title: string;
  points: TrendPoint[];
  series: SeriesKey[];
  value: (v: number) => string;
  tick: (v: number) => string;
  percent?: boolean;
  names?: Partial<Record<SeriesKey, string>>;
  connect?: boolean;
}> = ({ title, points, series, value, tick, percent, names, connect = false }) => {
  const { theme } = useTheme();
  const chrome = theme === "dark" ? CHROME.dark : CHROME.light;
  const nameOf = (s: SeriesKey) => t(names?.[s] ?? SERIES[s].label);
  const last = points.length - 1;
  const all = series.flatMap((s) => points.map((p) => p[s])).filter((v): v is number => v !== null);
  // A day with the month's rent and hardly any sales has a margin of -5,000%: it would flatten every other point
  const floor = percent ? -100 : -Infinity;
  const below = all.some((v) => v < floor);
  const ticks = niceTicks(all.map((v) => Math.max(v, floor)));
  const range = ticks[ticks.length - 1] - ticks[0];
  // A line is named at its end where no other line ends close by (the legend and the tooltip name them all)
  // On a phone the names would take the room of the plot
  const narrow = window.innerWidth < 640;
  // A single line is named by the title
  const single = series.length === 1;
  const named = (s: SeriesKey) =>
    !narrow && !single && points[last]?.[s] !== null && series.every((o) => o === s || points[last]?.[o] === null || Math.abs(Number(points[last]?.[s]) - Number(points[last]?.[o])) > range * 0.08);
  const ChartTooltip = ({ active, payload }: { active?: boolean; payload?: readonly { payload?: TrendPoint }[] }) => {
    const p = payload?.[0]?.payload;
    if (!active || !p) return null;
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-gray-700 dark:bg-[#222222]">
        <p className="font-semibold text-slate-800 dark:text-white">
          {p.name}
          {p.part && <span className="font-normal text-slate-500 dark:text-gray-400"> · {t(p.part === "sofar" ? "so far" : "part")}</span>}
        </p>
        <p className="mb-1 text-slate-500 dark:text-gray-400">{p.dates}</p>
        {series.map((s) => (
          <p key={s} className="flex items-center justify-between gap-4 text-slate-700 dark:text-gray-200">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: SERIES[s].color }} />{nameOf(s)}</span>
            <bdi dir="ltr" className="font-medium">{p[s] === null ? "—" : value(p[s] as number)}</bdi>
          </p>
        ))}
      </div>
    );
  };
  return (
    <section className={CARD}>
      <h2 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{t(title)}</h2>
      {/* Figures of the chart are in the table below it */}
      <div className="mt-3 h-64" dir="ltr" role="img" aria-label={t(title)}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: narrow || single ? 12 : 92, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={chrome.grid} vertical={false} />
            <XAxis dataKey="axis" tick={{ fontSize: 11, fill: chrome.axis }} tickLine={false} axisLine={{ stroke: chrome.grid }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tick={{ fontSize: 11, fill: chrome.axis }} tickLine={false} axisLine={false} width={percent ? 48 : narrow ? 64 : 82} tickFormatter={tick} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} interval={0} allowDataOverflow={below} />
            <Tooltip content={(props) => <ChartTooltip active={props.active} payload={props.payload as readonly { payload?: TrendPoint }[]} />} cursor={{ stroke: chrome.axis, strokeWidth: 1 }} />
            {!single && <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(name: string) => <span style={{ color: chrome.axis }}>{name}</span>} />}
            <ReferenceLine y={0} stroke={chrome.axis} strokeOpacity={0.5} />
            {series.map((s) => (
              <Line key={s} type="linear" dataKey={s} name={nameOf(s)} stroke={SERIES[s].color} strokeWidth={2} isAnimationActive={false} connectNulls={connect}
                dot={(props: { cx?: number; cy?: number; index?: number; payload?: TrendPoint }) =>
                  props.cx === undefined || props.cy === undefined || props.payload?.[s] === null ? <g key={props.index} />
                    : props.payload?.part ? <circle key={props.index} cx={props.cx} cy={props.cy} r={4} stroke={SERIES[s].color} strokeWidth={2} fill={chrome.surface} />
                    : points.length > 20 && props.index !== last ? <g key={props.index} />
                    : <circle key={props.index} cx={props.cx} cy={props.cy} r={4} stroke={chrome.surface} strokeWidth={2} fill={SERIES[s].color} />}
                activeDot={{ r: 6, stroke: chrome.surface, strokeWidth: 2 }}>
                {named(s) && (
                  <LabelList dataKey={s} content={(props) =>
                    props.index === last && typeof props.x === "number" && typeof props.y === "number"
                      ? <text x={props.x + 10} y={props.y + 4} fontSize={11} fill={chrome.axis}>{t(names?.[s] ?? SERIES[s].end)}</text> : null} />
                )}
              </Line>
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {below && <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{t("Margins below -100% are off the chart; the table has them.")}</p>}
      {points[last]?.part === "sofar" && <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{t("The last point is so far, up to today.")}</p>}
    </section>
  );
};

export default ProfitTrend;
