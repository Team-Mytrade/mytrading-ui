import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { CARD, PRIMARY_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { PERIOD_GROUPS, Period, PeriodPreset, periodFor } from "../../../company/periods";
import { BarList, ExportButtons, PeriodPicker, ReportColumn } from "../center/reportKit";
import { customFields, CustomField } from "../../../customfields/customFields";
import { Column, DateUnit, Design, MEASURE_LABEL, Measure, OPERATORS, Operator, columnsOf, emptyDesign, loadRows, run } from "./engine";
import { Row, SOURCES, Source, sourceOf } from "./sources";
import { CUSTOM_REPORTS_API, SavedReport, cellText, loadDesigns, tb, useCanRead } from "./builderShared";
import AskForReport from "./AskForReport";
import { askConfirm } from "../../../Services/dialogs";
import LoadProblem from "../../../components/common/LoadProblem";

const INPUT = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const OP_LABEL: Record<Operator, string> = {
  contains: "contains", is: "is", not: "is not", empty: "is empty", filled: "is filled in", eq: "=", gt: ">", lt: "<", gte: "≥", lte: "≤", before: "before", after: "after",
};
const PRESETS = PERIOD_GROUPS.flatMap((g) => g.presets.map((p) => p.value));

/** The period a design opens with. */
export const periodOfDesign = (source: Source, design: Design): Period => {
  if (!source.dateKey || (design.period === "all" && !source.needsDates)) return { preset: "all" as PeriodPreset, from: "", to: "" };
  return periodFor(design.period && PRESETS.includes(design.period as PeriodPreset) ? (design.period as PeriodPreset) : "this-month");
};

/** Runs a design: rows read, custom fields joined, result. */
export const useReportResult = (source: Source | undefined, design: Design | null, period: Period) => {
  const [fields, setFields] = useState<CustomField[]>([]);
  const [rows, setRows] = useState<Row[] | null | "failed">(null);
  useEffect(() => {
    customFields().then(setFields).catch(() => setFields([]));
  }, []);
  const usesCustom = design ? JSON.stringify(design).includes('"cf:') : false;
  useEffect(() => {
    if (!source || !design) return;
    let live = true;
    setRows(null);
    loadRows(source, design, period.from, period.to).then((r) => live && setRows(r)).catch(() => live && setRows("failed"));
    return () => {
      live = false;
    };
    // Read again only when what is read changes, not for every change of the design
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, period.from, period.to, usesCustom]);
  const columns = useMemo(() => (source ? columnsOf(source, fields) : []), [source, fields]);
  const result = useMemo(() => (design && Array.isArray(rows) ? run(columns, design, rows) : null), [columns, design, rows]);
  return { columns, rows, result };
};

function DesignEditor({ columns, design, onChange }: { columns: Column[]; design: Design; onChange: (d: Design) => void }) {
  const grouped = !!design.groupBy;
  const numeric = columns.filter((c) => c.kind === "number" || c.kind === "money");
  const groupColumn = columns.find((c) => c.key === design.groupBy);
  const set = (part: Partial<Design>) => onChange({ ...design, ...part });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div>
          <label className={LABEL} htmlFor="rb-group">{tb("Group by")}</label>
          <div className="flex gap-2">
            <select id="rb-group" className={INPUT} value={design.groupBy ?? ""} onChange={(e) => set({ groupBy: e.target.value || null, sort: null })}>
              <option value="">{tb("No grouping: one line per record")}</option>
              {columns.filter((c) => c.kind !== "money").map((c) => <option key={c.key} value={c.key}>{tb(c.label)}</option>)}
            </select>
            {groupColumn?.kind === "date" && (
              <select aria-label={tb("By month")} className={`${INPUT} max-w-32`} value={design.dateUnit ?? "month"} onChange={(e) => set({ dateUnit: e.target.value as DateUnit })}>
                <option value="day">{tb("By day")}</option>
                <option value="month">{tb("By month")}</option>
                <option value="year">{tb("By year")}</option>
              </select>
            )}
          </div>
        </div>
        {grouped ? (
          <fieldset>
            <legend className={LABEL}>{tb("Figures")}</legend>
            <div className="space-y-2">
              {design.measures.map((m, i) => (
                <div key={i} className="flex gap-2">
                  <select aria-label={tb("Figures")} className={`${INPUT} max-w-32`} value={m.fn} onChange={(e) => {
                    const fn = e.target.value as Measure;
                    set({ measures: design.measures.map((x, j) => (j === i ? { fn, key: fn === "count" ? "" : x.key || numeric[0]?.key || "" } : x)) });
                  }}>
                    {(Object.keys(MEASURE_LABEL) as Measure[]).filter((fn) => fn === "count" || numeric.length).map((fn) => <option key={fn} value={fn}>{tb(MEASURE_LABEL[fn])}</option>)}
                  </select>
                  {m.fn !== "count" && (
                    <select aria-label={tb("Columns")} className={INPUT} value={m.key} onChange={(e) => set({ measures: design.measures.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)) })}>
                      {numeric.map((c) => <option key={c.key} value={c.key}>{tb(c.label)}</option>)}
                    </select>
                  )}
                  <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={tb("Remove")} disabled={design.measures.length === 1}
                    onClick={() => set({ measures: design.measures.filter((_, j) => j !== i) })}><XMarkIcon className="h-4 w-4" /></button>
                </div>
              ))}
              {design.measures.length < 6 && (
                <button type="button" className="text-xs font-medium text-cyan-700 hover:underline" onClick={() => set({ measures: [...design.measures, numeric.length ? { fn: "sum", key: numeric[0].key } : { fn: "count", key: "" }] })}>
                  + {tb("Add figure")}
                </button>
              )}
            </div>
          </fieldset>
        ) : (
          <fieldset>
            <legend className={LABEL}>{tb("Columns")}</legend>
            <div className="grid max-h-56 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-lg border border-slate-100 p-2 dark:border-gray-800">
              {columns.map((c) => (
                <label key={c.key} className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                  <input type="checkbox" checked={design.columns.includes(c.key)} onChange={(e) => set({
                    columns: e.target.checked ? columns.map((x) => x.key).filter((k) => k === c.key || design.columns.includes(k)) : design.columns.filter((k) => k !== c.key),
                  })} />
                  <span className={c.custom ? "text-cyan-800 dark:text-cyan-300" : ""}>{tb(c.label)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <div className="space-y-3">
        <fieldset>
          <legend className={LABEL}>{tb("Filters")}</legend>
          <div className="space-y-2">
            {design.filters.map((f, i) => {
              const column = columns.find((c) => c.key === f.key) ?? columns[0];
              const ops = OPERATORS[column.kind];
              const change = (part: Partial<typeof f>) => set({ filters: design.filters.map((x, j) => (j === i ? { ...x, ...part } : x)) });
              return (
                <div key={i} className="flex gap-2">
                  <select aria-label={tb("Columns")} className={INPUT} value={f.key} onChange={(e) => {
                    const next = columns.find((c) => c.key === e.target.value)!;
                    change({ key: next.key, op: OPERATORS[next.kind][0], value: "" });
                  }}>
                    {columns.map((c) => <option key={c.key} value={c.key}>{tb(c.label)}</option>)}
                  </select>
                  <select aria-label={tb("Filters")} className={`${INPUT} max-w-28`} value={f.op} onChange={(e) => change({ op: e.target.value as Operator })}>
                    {ops.map((op) => <option key={op} value={op}>{tb(column.kind === "date" && op === "is" ? "on" : OP_LABEL[op])}</option>)}
                  </select>
                  {f.op !== "empty" && f.op !== "filled" && (
                    column.custom?.type === "CHOICE" || column.custom?.type === "YES_NO" ? (
                      <select aria-label={tb(column.label)} className={INPUT} value={f.value ?? ""} onChange={(e) => change({ value: e.target.value })}>
                        <option value="" />
                        {(column.custom.type === "YES_NO" ? ["Yes", "No"] : column.custom.choices).map((c) => <option key={c} value={column.custom!.type === "YES_NO" ? tb(c) : c}>{tb(c)}</option>)}
                      </select>
                    ) : (
                      <input aria-label={tb(column.label)} className={INPUT} type={column.kind === "date" ? "date" : column.kind === "text" ? "text" : "number"}
                        value={f.value ?? ""} onChange={(e) => change({ value: e.target.value })} />
                    )
                  )}
                  <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={tb("Remove")} onClick={() => set({ filters: design.filters.filter((_, j) => j !== i) })}>
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
            {design.filters.length < 10 && (
              <button type="button" className="text-xs font-medium text-cyan-700 hover:underline"
                onClick={() => set({ filters: [...design.filters, { key: columns[0].key, op: OPERATORS[columns[0].kind][0], value: "" }] })}>+ {tb("Add filter")}</button>
            )}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={LABEL} htmlFor="rb-sort">{tb("Sort by")}</label>
            <select id="rb-sort" className={INPUT} value={design.sort?.key ?? ""} onChange={(e) => set({ sort: e.target.value ? { key: e.target.value, desc: design.sort?.desc ?? true } : null })}>
              <option value="" />
              {grouped ? design.measures.map((m) => <option key={`${m.fn}:${m.key}`} value={`${m.fn}:${m.key}`}>{tb(MEASURE_LABEL[m.fn])}{m.key ? ` · ${tb(columns.find((c) => c.key === m.key)?.label ?? "")}` : ""}</option>)
                : columns.filter((c) => design.columns.includes(c.key)).map((c) => <option key={c.key} value={c.key}>{tb(c.label)}</option>)}
            </select>
            <label className="mt-1 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
              <input type="checkbox" checked={design.sort?.desc ?? false} disabled={!design.sort} onChange={(e) => design.sort && set({ sort: { ...design.sort, desc: e.target.checked } })} /> {tb("Largest first")}
            </label>
          </div>
          <div>
            <label className={LABEL} htmlFor="rb-limit">{tb("Show at most")}</label>
            <div className="flex items-center gap-2">
              <input id="rb-limit" type="number" min={1} max={10000} className={INPUT} value={design.limit ?? ""} onChange={(e) => set({ limit: e.target.value ? Math.max(1, Number(e.target.value)) : null })} />
              <span className="text-xs text-slate-500">{tb("rows")}</span>
            </div>
            {grouped && (
              <label className="mt-1 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
                <input type="checkbox" checked={design.chart ?? false} onChange={(e) => set({ chart: e.target.checked })} /> {tb("Bar chart")}
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The result of a design: bars, table and export. */
export function ReportResult({ title, source, design, result, rows, period }: {
  title: string; source: Source; design: Design; result: ReturnType<typeof run> | null; rows: Row[] | null | "failed"; period: Period;
}) {
  if (rows === null) return <p className="text-sm text-slate-400">{tb("Loading…")}</p>;
  if (rows === "failed" || !result) return <p className="text-sm text-rose-600">{tb("The data could not be loaded")}</p>;
  const first = result.columns[design.groupBy ? (result.splitByCurrency ? 2 : 1) : 0];
  const tableRows = result.rows.map((r) => ({ ...r, id: r.__id as number }));
  const tableColumns: ColumnDef<Row & { id: number }>[] = result.columns.map((c) => ({
    key: c.key, label: tb(c.label), sortable: true,
    headerClassName: c.kind === "number" || c.kind === "money" ? "text-right" : undefined,
    className: c.kind === "number" || c.kind === "money" ? "text-right tabular-nums" : undefined,
    sortValueGetter: (r) => { const v = c.value(r); return typeof v === "number" ? v : v === null || v === undefined ? "" : String(v); },
    exportValueGetter: (r) => cellText(c, r),
    render: (r) => <span dir="auto" className="text-sm text-slate-700 dark:text-gray-200">{cellText(c, r)}</span>,
  }));
  const exportColumns: ReportColumn<Row>[] = result.columns.map((c) => ({
    label: tb(c.label),
    value: (r) => (r.__totals ? (c.key === result.columns[0].key ? tb("Total") : r[c.key] === undefined ? "" : (r[c.key] as number))
      : c.kind === "number" || (c.kind === "money" && !c.currency) ? (c.value(r) as number) : cellText(c, r)),
    format: c.kind === "money" && !c.currency ? "money" : c.kind === "number" ? "number" : undefined,
  }));
  const totals: Row | undefined = result.totals ? { ...result.totals, __totals: true } : undefined;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {tb("{count} records", { count: result.count })}
          {result.splitByCurrency ? ` · ${tb("Amounts in different currencies are on lines of their own.")}` : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <ExportButtons modules={source.modules} disabled={result.rows.length === 0}
            report={{ title, period, columns: exportColumns, rows: result.rows, totals, compact: result.columns.length > 7 }} />
        </div>
      </div>
      {design.groupBy && design.chart && first && result.rows.length > 0 && (
        <BarList title={tb(first.label)} empty="Nothing matches."
          rows={result.rows.slice(0, 15).map((r, i) => ({ key: String(i), label: `${cellText(result.columns[0], r)}${result.splitByCurrency ? ` · ${r.__currency}` : ""}`, value: Number(first.value(r) ?? 0), display: cellText(first, r) }))} />
      )}
      <ReusableTable data={tableRows} columns={tableColumns} pageSize={25} enableRowDetails={false}
        emptyState={<p className="py-8 text-center text-sm text-slate-500">{tb("Nothing matches.")}</p>} />
      {totals && result.rows.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-[#222]">
          {result.columns.filter((c) => totals[c.key] !== undefined).map((c) => (
            <div key={c.key} className="flex gap-2"><dt className="text-slate-500">{tb(c.label)}</dt><dd className="font-semibold tabular-nums text-slate-900 dark:text-white">{cellText(c, totals)}</dd></div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Reports → Report builder (COM-5, backlog 7.1.8). */
const ReportBuilder: React.FC = () => {
  const canRead = useCanRead();
  const sources = SOURCES.filter(canRead);
  const [params, setParams] = useSearchParams();
  const [saved, setSaved] = useState<SavedReport[] | null | "failed">(null);
  const [open, setOpen] = useState<{ id: number | null; name: string; shared: boolean; mine: boolean; removable: boolean; design: Design } | null>(null);
  const [period, setPeriod] = useState<Period>({ preset: "all" as PeriodPreset, from: "", to: "" });
  const [busy, setBusy] = useState(false);
  const source = sourceOf(open?.design.source);
  const { columns, rows, result } = useReportResult(source, open?.design ?? null, period);

  const reload = useCallback(() => loadDesigns()
    .then((list) => setSaved(list.filter((d) => d.kind === "REPORT") as SavedReport[]))
    .catch(() => setSaved("failed")), []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const show = useCallback((report: SavedReport) => {
    const src = sourceOf(report.design?.source);
    if (!src) return;
    const design = { ...emptyDesign(src), ...report.design };
    setOpen({ id: report.id, name: report.name, shared: report.shared, mine: report.mine, removable: report.removable, design });
    setPeriod(periodOfDesign(src, design));
  }, []);
  const wanted = params.get("report");
  useEffect(() => {
    if (!wanted || !Array.isArray(saved) || open?.id === Number(wanted)) return;
    const report = saved.find((r) => r.id === Number(wanted));
    if (report) show(report);
  }, [wanted, saved, open?.id, show]);

  const start = (src: Source) => {
    const design = emptyDesign(src);
    setOpen({ id: null, name: "", shared: false, mine: true, removable: true, design });
    setPeriod(periodOfDesign(src, design));
    setParams({}, { replace: true });
  };
  // reports.from-question: the AI's design, already checked against the lists, opens unsaved
  const fromQuestion = (asked: Design, title: string) => {
    const src = sourceOf(asked.source);
    if (!src) return;
    const design = { ...emptyDesign(src), ...asked };
    setOpen({ id: null, name: title, shared: false, mine: true, removable: true, design });
    setPeriod(periodOfDesign(src, design));
    setParams({}, { replace: true });
  };
  const setDesign = (design: Design) => open && setOpen({ ...open, design });
  const changePeriod = (p: Period) => {
    setPeriod(p);
    if (open) setOpen({ ...open, design: { ...open.design, period: p.preset === "custom" ? open.design.period : p.preset } });
  };

  const save = async (asNew: boolean) => {
    if (!open || !open.name.trim()) return;
    setBusy(true);
    try {
      const body = { kind: "REPORT", name: open.name.trim(), shared: open.shared, design: open.design };
      const { data } = open.id && !asNew ? await axios.put<SavedReport>(`${CUSTOM_REPORTS_API}/${open.id}`, body) : await axios.post<SavedReport>(CUSTOM_REPORTS_API, body);
      ToasterService.success(tb("Saved."));
      setOpen({ ...open, id: data.id, mine: true, removable: true });
      setParams({ report: String(data.id) }, { replace: true });
      await reload();
    } catch (err) {
      ToasterService.error(tb("It could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!open?.id || !await askConfirm(tb(open.shared ? "Remove {name}? Everyone in the company loses it." : "Remove {name}?", { name: open.name }), "Remove")) return;
    try {
      await axios.delete(`${CUSTOM_REPORTS_API}/${open.id}`);
      ToasterService.success(tb("Removed."));
      setOpen(null);
      setParams({}, { replace: true });
      await reload();
    } catch (err) {
      ToasterService.error(tb("It could not be removed"), errorText(err, "Please try again."));
    }
  };

  const list = Array.isArray(saved) ? saved.filter((r) => sourceOf(r.design?.source)) : [];
  return (
    <>
      <PageMeta title={tb("Report builder")} description="Design your own reports" />
      <PageBreadcrumb pageTitle="Report builder" />
      <div className="w-full space-y-4 py-4">
        <p className="max-w-3xl text-sm text-slate-600 dark:text-gray-300">{tb("Design your own report from the lists you can open, with your custom fields. Everyone sees only what their own rights show.")}</p>
        <AskForReport sources={sources} onDesign={fromQuestion} />
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <aside className={`${CARD} h-fit space-y-3 p-3`}>
            <div>
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{tb("Reports")}</h2>
              {saved === null ? <p className="text-sm text-slate-400">{tb("Loading…")}</p>
                : saved === "failed" ? <LoadProblem message={tb("The saved reports could not be loaded.")} onRetry={reload} size="small" />
                  : list.length === 0 ? <p className="text-sm text-slate-500">{tb("Nothing saved yet.")}</p> : (
                    <ul className="space-y-0.5">
                      {list.map((r) => (
                        <li key={r.id}>
                          <button type="button" aria-current={open?.id === r.id ? "true" : undefined} onClick={() => { setParams({ report: String(r.id) }, { replace: true }); show(r); }}
                            className={`w-full rounded-lg px-2 py-1.5 text-start text-sm ${open?.id === r.id ? "bg-cyan-50 font-semibold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "text-slate-700 hover:bg-slate-50 dark:text-gray-200 dark:hover:bg-[#222]"}`}>
                            <span className="block truncate">{r.name}</span>
                            <span className="block text-[11px] font-normal text-slate-500">
                              {tb(sourceOf(r.design.source)!.label)}{r.shared ? ` · ${tb("Shared")}` : ""}{!r.mine && r.ownerName ? ` · ${tb("by {name}", { name: r.ownerName })}` : ""}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
            </div>
            <div className="border-t border-slate-100 pt-3 dark:border-gray-800">
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{tb("New report")}</h2>
              {sources.length === 0 ? <p className="text-sm text-slate-500">{tb("None of these lists is open to you.")}</p> : (
                <ul className="space-y-0.5">
                  {sources.map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => start(s)} className="inline-flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-start text-sm text-slate-700 hover:bg-slate-50 dark:text-gray-200 dark:hover:bg-[#222]">
                        <PlusIcon className="h-3.5 w-3.5 text-cyan-600" /> {tb(s.label)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
          {!open || !source ? (
            <div className={`${CARD} p-8 text-center text-sm text-slate-500`}>{tb("Pick one on the left, or start a new one.")}</div>
          ) : (
            <div className="min-w-0 space-y-4">
              <section className={`${CARD} space-y-4 p-4`}>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-48 flex-1">
                    <label className={LABEL} htmlFor="rb-name">{tb("Name")}</label>
                    <input id="rb-name" className={INPUT} maxLength={80} value={open.name} onChange={(e) => setOpen({ ...open, name: e.target.value })} />
                  </div>
                  <p className="pb-2 text-sm text-slate-600 dark:text-gray-300">{tb("Data")}: <b>{tb(source.label)}</b></p>
                </div>
                {source.dateKey && (
                  <div className="flex flex-wrap items-end gap-3">
                    <PeriodPicker value={period} onChange={changePeriod} allowAll={!source.needsDates} />
                    {period.preset === "custom" && <p className="pb-2 text-xs text-slate-500">{tb("Custom dates aren't kept: the report opens with this month.")}</p>}
                  </div>
                )}
                <DesignEditor columns={columns} design={open.design} onChange={setDesign} />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-gray-800">
                  <label className="inline-flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
                    <input type="checkbox" className="mt-0.5" checked={open.shared} disabled={!open.mine} onChange={(e) => setOpen({ ...open, shared: e.target.checked })} />
                    <span>{tb("Share with everyone in the company")}<span className="block text-xs text-slate-500">{tb("They see only what their own rights show.")}</span></span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {open.id && open.removable && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void remove()}><TrashIcon className="h-4 w-4" /> {tb("Remove")}</button>}
                    {open.id && <button type="button" className={SECONDARY_BUTTON} disabled={busy || !open.name.trim()} onClick={() => void save(true)}>{tb("Save as new")}</button>}
                    {open.mine && <button type="button" className={PRIMARY_BUTTON} disabled={busy || !open.name.trim()} onClick={() => void save(false)}>{tb("Save")}</button>}
                  </div>
                </div>
                {!open.mine && <p className="text-xs text-slate-500">{tb("Only the person who made it can change it. Save as new to keep your own copy.")}</p>}
              </section>
              <section className={`${CARD} p-4`}>
                <ReportResult title={open.name.trim() || tb(source.label)} source={source} design={open.design} result={result} rows={rows} period={period} />
              </section>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ReportBuilder;
