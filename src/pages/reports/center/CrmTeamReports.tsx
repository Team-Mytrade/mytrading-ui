import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ChartBarIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, money } from "../../Invoice/invoiceShared";
import { useUserDirectory } from "../../../access/useUserDirectory";
import { canAccessPath } from "../../../access/access";
import { AuthContext } from "../../../context/AuthContext";
import {
  BarList,
  ExportButtons,
  FilterBar,
  Option,
  Period,
  PeriodPicker,
  ReportColumn,
  ReportWarnings,
  SelectField,
  TotalCard,
  count,
  initialPeriod,
  num,
  useSyncedParams,
} from "./reportKit";
import { TEAM_FILTER, useTeams } from "../../CRM/crmTeams";
import { usePipelines } from "../../CRM/pipelines";
import LostLeads from "../../../smartchecks/LostLeads";
import LostThemes from "../../../smartchecks/LostThemes";
import { t } from "../../../i18n/i18n";

// The CRM team reports (backlog 8.3.7): forecast by close month, by owner, by lead source, and win / loss reasons.
// The CRM service counts only the leads and deals the viewer may see; money is in the company's currency.

const API = "/v1/api/crm/report-center";
const MODULES = ["CRM"];
const UNASSIGNED = "__unassigned__";

const pct = (value?: number | null) => (value === null || value === undefined ? "—" : `${num(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`);
const monthLabel = (ym?: string | null) => {
  if (!ym) return "—";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" });
};
const ownerLabel = (owner?: string | null, name?: string | null) => (owner ? name || owner : t("Unassigned"));

/** The teams for an owner filter: a team's records are those of its people and of the teams under it (8.4.11). */
const useTeamOptions = (): Option[] => {
  const { teams } = useTeams();
  return useMemo(() => teams.map((x) => ({ value: `${TEAM_FILTER}${x.id}`, label: t("Team: {name}", { name: x.name }) })), [teams]);
};

/** The owner filter: every login, the teams, and records nobody owns. */
const useOwnerOptions = (): Option[] => {
  const { users } = useUserDirectory();
  const teams = useTeamOptions();
  return useMemo(
    () => [{ value: UNASSIGNED, label: t("Unassigned") }, ...teams, ...users.map((u) => ({ value: u.username, label: u.fullName || u.username }))],
    [users, teams]
  );
};

/** The company's own pipelines (8.6.2); none while it has only the standard one. */
const usePipelineOptions = (): Option[] => {
  const { list } = usePipelines();
  return useMemo(() => list.filter((p) => p.id != null).map((p) => ({ value: String(p.id), label: p.name })), [list]);
};

/** The forecast looks ahead: this month and the five after it (the presets stop at today). */
const nextSixMonths = (): Period => {
  const now = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { preset: "custom", from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(new Date(now.getFullYear(), now.getMonth() + 6, 0)) };
};

/**
 * Loads one report for the period (and owner, and pipeline: 8.6.2), keeping the filters in the address. The pipeline
 * filter, its export detail and its note come with it (not for the activity report, which isn't about deals).
 */
function useReport<T>(path: string, fallback: Period["preset"] | (() => Period), withOwner: boolean, failMessage: string) {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() =>
    typeof fallback === "function" && !(params.get("from") && params.get("to")) ? fallback() : initialPeriod(params, typeof fallback === "function" ? "this-month" : fallback)
  );
  const [owner, setOwner] = useState(withOwner ? params.get("owner") ?? "" : "");
  const withPipeline = path !== "activity";
  const [pipeline, setPipeline] = useState(withPipeline ? params.get("pipeline") ?? "" : "");
  const pipelines = usePipelineOptions();
  const [report, setReport] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);

  const [listError, setListError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<T>(`${API}/${path}`, {
        params: { from: period.from || undefined, to: period.to || undefined, owner: owner || undefined, pipelineId: pipeline || undefined },
        skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data ?? null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, failMessage));
    } finally {
      setLoading(false);
    }
  }, [path, period.from, period.to, owner, pipeline, failMessage]);

  useEffect(() => {
    load();
  }, [load]);
  useSyncedParams(setParams, { from: period.from, to: period.to, ...(withOwner ? { owner } : {}), ...(withPipeline ? { pipeline } : {}) });
  const pipelineName = pipelines.find((o) => o.value === pipeline)?.label;
  const pipelineFilter = withPipeline && (pipelines.length > 1 || pipeline)
    ? <SelectField label="Pipeline" value={pipeline} options={pipelines} allLabel="All pipelines" onChange={setPipeline} /> : null;
  const pipelineDetails = pipeline ? [{ label: "Pipeline", value: pipelineName ?? pipeline }] : [];
  const pipelineNote = pipeline
    ? <Note text="Only the deals in this pipeline count. Leads are in no pipeline, so they all count; targets are for all pipelines together, so they aren't shown." />
    : null;
  /** For the report's table: what the load failed with, and how to load again. */
  const again = { loadError: listError, onRetry: load };
  return { period, setPeriod, owner, setOwner, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote };
}

const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
const Note: React.FC<{ text: string }> = ({ text }) => <p className="text-xs text-slate-500">{t(text)}</p>;
const Empty: React.FC = () => (
  <div className="flex flex-col items-center justify-center py-8">
    <ChartBarIcon className="mb-3 h-12 w-12 text-gray-400" />
    <p className="text-sm text-gray-500">{t("Nothing in this period")}</p>
  </div>
);

/* ================= Targets (8.4.14) ================= */

/** The revenue targets in a report: known false when they couldn't be read; unlinked: sales persons who are no login. */
interface TargetInfo {
  known: boolean;
  from: string | null;
  to: string | null;
  unlinked: string[];
}
interface WithTarget {
  target?: number | null;
  targetPercent?: number | null;
}

const hasTarget = (rows: WithTarget[]) => rows.some((r) => r.target !== null && r.target !== undefined);
const reached = (percent?: number | null) => (num(percent ?? 0) >= 100 ? "font-semibold text-green-700" : "text-slate-500");

/** What can be said about the targets: missing, not linked to a login, and where they are set. */
const TargetNotes: React.FC<{ info?: TargetInfo; shown: boolean; months?: boolean }> = ({ info, shown, months }) => {
  const { access } = useContext(AuthContext);
  if (!info) return null;
  return (
    <>
      {!info.known && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" data-targets-unknown>
          {t("The sales targets can't be read right now, so they are missing here.")}
        </p>
      )}
      {info.unlinked.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" data-targets-unlinked>
          {t("Targets not counted, because the sales person isn't linked to a login: {names}. Link them in Sales → Sales Persons.", { names: info.unlinked.join(", ") })}
        </p>
      )}
      {info.known && (shown || canAccessPath(access, "/sales-targets")) && (
        <p className="text-xs text-slate-500" data-targets-note>
          {shown && months && info.from && `${t("Targets of the whole months")}: ${monthLabel(info.from)}${info.to && info.to !== info.from ? ` – ${monthLabel(info.to)}` : ""}. `}
          {shown ? t("Targets are the revenue targets in Sales Targets.") : t("No revenue targets in this period.")}
          {canAccessPath(access, "/sales-targets") && <Link to="/sales-targets" className="ms-1 font-semibold text-cyan-700 hover:underline">{t("Sales Targets")}</Link>}
        </p>
      )}
    </>
  );
};

const targetColumn = <T extends WithTarget>(cur?: string | null): ColumnDef<T> => ({
  key: "target" as keyof T & string,
  label: "Target",
  ...right,
  sortValueGetter: (r) => num(r.target ?? -1),
  render: (r) =>
    r.target === null || r.target === undefined ? <span className="text-sm text-slate-400">—</span> : (
      <span className="text-sm">
        {money(r.target, cur)}
        <span className={`block text-xs ${reached(r.targetPercent)}`}>{t("{percent} reached", { percent: pct(r.targetPercent) })}</span>
      </span>
    ),
});
const targetExport = <T extends WithTarget>(): ReportColumn<T>[] => [
  { label: "Target", value: (r) => (r.target == null ? "" : num(r.target)), format: "money" },
  { label: "Reached", value: (r) => (r.targetPercent == null ? "" : num(r.targetPercent)), format: "percent" },
];

/** Each month's won and weighted, one after the other, with a line where the target is. */
const TargetBars: React.FC<{ rows: ForecastRow[]; cur?: string | null }> = ({ rows, cur }) => {
  const max = Math.max(1, ...rows.map((r) => Math.max(num(r.wonValue) + num(r.weightedValue), num(r.target ?? 0))));
  const width = (value: number) => `${(Math.max(0, value) / max) * 100}%`;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4" data-target-bars>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">{t("Won and weighted against the target")}</h2>
        <p className="flex flex-wrap gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-3 rounded-sm bg-green-500" />{t("Won")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-3 rounded-sm bg-cyan-400" />{t("Weighted")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-slate-800" />{t("Target")}</span>
        </p>
      </div>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.month ?? ""} className="grid grid-cols-[4.5rem_1fr_9.5rem] items-center gap-3 text-sm sm:grid-cols-[7rem_1fr_13rem]" data-month={r.month}>
            <span className="truncate text-slate-600">{monthLabel(r.month)}</span>
            <span className="relative block h-3 rounded-sm bg-slate-100">
              <span className="absolute inset-y-0 start-0 rounded-s-sm bg-green-500" style={{ width: width(num(r.wonValue)) }} />
              <span className="absolute inset-y-0 bg-cyan-400" style={{ insetInlineStart: width(num(r.wonValue)), width: width(num(r.weightedValue)) }} />
              {r.target !== null && r.target !== undefined && <span className="absolute -inset-y-1 w-0.5 bg-slate-800" style={{ insetInlineStart: `calc(${width(num(r.target))} - 1px)` }} title={`${t("Target")} ${money(r.target, cur)}`} />}
            </span>
            <span className="text-end font-medium text-slate-800">
              {money(num(r.wonValue) + num(r.weightedValue), cur)}
              <span className={`block text-xs font-normal ${reached(r.expectedPercent)}`}>{r.target === null || r.target === undefined ? t("no target") : t("{percent} of {target}", { percent: pct(r.expectedPercent), target: money(r.target, cur) })}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};

/* ================= Forecast by close month ================= */

interface ForecastRow {
  month: string | null;
  openDeals: number;
  openValue: number;
  weightedValue: number;
  wonDeals: number;
  wonValue: number;
  lostDeals: number;
  // None when the month has no target; what is won of it, and won and weighted together
  target?: number | null;
  targetPercent?: number | null;
  expectedPercent?: number | null;
}
interface Forecast {
  currency: string | null;
  rows: ForecastRow[];
  totals: ForecastRow;
  overdueDeals: number;
  overdueValue: number;
  noCloseDateDeals: number;
  noCloseDateValue: number;
  missingRates?: string[];
  warnings?: string[];
  targets?: TargetInfo;
}

export const CrmForecast: React.FC = () => {
  const { period, setPeriod, owner, setOwner, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote } = useReport<Forecast>("forecast", nextSixMonths, true, "Failed to load the forecast");
  const owners = useOwnerOptions();
  const cur = report?.currency;
  const rows = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: r.month ?? "" })), [report]);
  type Row = (typeof rows)[number];
  const withTarget = hasTarget(rows);
  const chart = rows.map((r) => ({ key: r.id, label: monthLabel(r.month), value: num(r.weightedValue), display: `${money(r.weightedValue, cur)} · ${t("of")} ${money(r.openValue, cur)}` }));
  const columns: ColumnDef<Row>[] = [
    { key: "month", label: "Close month", sortable: true, render: (r) => <span className="text-sm font-semibold text-slate-900">{monthLabel(r.month)}</span> },
    { key: "openDeals", label: "Open deals", ...right, render: (r) => <span className="text-sm">{r.openDeals}</span> },
    { key: "openValue", label: "Open value", ...right, sortValueGetter: (r) => num(r.openValue), render: (r) => <span className="text-sm">{money(r.openValue, cur)}</span> },
    { key: "weightedValue", label: "Weighted", ...right, sortValueGetter: (r) => num(r.weightedValue), render: (r) => <span className="text-sm font-semibold text-slate-900">{money(r.weightedValue, cur)}</span> },
    {
      key: "wonValue",
      label: "Won",
      ...right,
      sortValueGetter: (r) => num(r.wonValue),
      render: (r) => (
        <span className="text-sm text-green-700">
          {money(r.wonValue, cur)}
          <span className="block text-xs text-slate-500">{count(r.wonDeals, "deal", "deals")}</span>
        </span>
      ),
    },
    { key: "lostDeals", label: "Lost", ...right, render: (r) => <span className="text-sm text-slate-700">{r.lostDeals}</span> },
    ...(withTarget ? [targetColumn<Row>(cur), {
      key: "expectedPercent" as const,
      label: "Expected",
      ...right,
      sortValueGetter: (r: Row) => num(r.expectedPercent ?? -1),
      render: (r: Row) => <span className={`text-sm ${reached(r.expectedPercent)}`}>{pct(r.expectedPercent)}</span>,
    }] : []),
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Close month", value: (r) => (r.id === "totals" ? t("Total") : r.month ?? "") },
    { label: "Open deals", value: (r) => r.openDeals, format: "number" },
    { label: "Open value", value: (r) => num(r.openValue), format: "money" },
    { label: "Weighted", value: (r) => num(r.weightedValue), format: "money" },
    { label: "Won deals", value: (r) => r.wonDeals, format: "number" },
    { label: "Won", value: (r) => num(r.wonValue), format: "money" },
    { label: "Lost", value: (r) => r.lostDeals, format: "number" },
    ...(withTarget ? [...targetExport<Row>(), { label: "Expected", value: (r: Row) => (r.expectedPercent == null ? "" : num(r.expectedPercent)), format: "percent" as const }] : []),
  ];
  const totals = report ? ({ ...report.totals, id: "totals" } as Row) : undefined;
  const details = [...(owner ? [{ label: "Owner", value: owners.find((o) => o.value === owner)?.label ?? owner }] : []), ...pipelineDetails];

  return (
    <>
      <PageMeta title={t("Sales Forecast")} description="Open deals by expected close month" />
      <PageBreadcrumb pageTitle="Sales Forecast" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Sales Forecast", period, columns: exportColumns, rows, totals, details }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll label="Close dates" />
          <SelectField label="Owner" value={owner} options={owners} allLabel="Everyone" onChange={setOwner} />
          {pipelineFilter}
        </FilterBar>
        {pipelineNote}
        <ReportWarnings warnings={report?.warnings} missingRates={report?.missingRates} />
        {!pipelineNote && <TargetNotes info={report?.targets} shown={withTarget} />}
        <div className={`grid grid-cols-2 gap-3 ${withTarget ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
          {withTarget && <TotalCard label="Target" value={money(report?.totals.target, cur)} hint={t("{won} won, {expected} with the weighted", { won: pct(report?.totals.targetPercent), expected: pct(report?.totals.expectedPercent) })} />}
          <TotalCard label="Weighted" tone="cyan" value={money(report?.totals.weightedValue, cur)} hint={t("Each open deal × its probability")} />
          <TotalCard label="Open value" value={money(report?.totals.openValue, cur)} hint={count(report?.totals.openDeals, "deal", "deals")} />
          <TotalCard label="Won" tone="green" value={money(report?.totals.wonValue, cur)} hint={count(report?.totals.wonDeals, "deal", "deals")} />
          <TotalCard label="Close date passed" tone="red" value={money(report?.overdueValue, cur)} hint={count(report?.overdueDeals, "deal still open", "deals still open")} />
        </div>
        {withTarget ? <TargetBars rows={rows} cur={cur} /> : <BarList title="Weighted by close month" rows={chart} empty={loading ? "Loading…" : "No open deals close in this period"} />}
        <Note text="Open deals by the month they are expected to close, and deals won or lost in each month. Weighted: each deal's amount × its probability. Deals without a close date aren't in the months; their total is below." />
        {report && report.noCloseDateDeals > 0 && (
          <p className="text-xs text-amber-700">{`${count(report.noCloseDateDeals, "open deal", "open deals")} ${t("without a close date")}: ${money(report.noCloseDateValue, cur)}`}</p>
        )}
        <ReusableTable data={rows} {...again} columns={columns} pageSize={25} loading={loading} defaultSortKey="month" defaultSortOrder="asc" emptyState={<Empty />} />
      </div>
    </>
  );
};

/* ================= By owner ================= */

interface OwnerRow {
  owner: string | null;
  ownerName: string | null;
  leads: number;
  convertedLeads: number;
  conversionPercent: number | null;
  dealsWon: number;
  wonValue: number;
  dealsLost: number;
  winRatePercent: number | null;
  openDeals: number;
  openValue: number;
  weightedValue: number;
  // The period's whole months' targets; none without one, or for an open period
  target?: number | null;
  targetPercent?: number | null;
}

export const CrmByOwner: React.FC = () => {
  const { period, setPeriod, owner, setOwner, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote } = useReport<{ currency: string | null; rows: OwnerRow[]; totals: OwnerRow; missingRates?: string[]; targets?: TargetInfo }>(
    "by-owner",
    "this-quarter",
    true,
    "Failed to load the results by owner"
  );
  const teams = useTeamOptions();
  const cur = report?.currency;
  const rows = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: r.owner ?? UNASSIGNED })), [report]);
  type Row = (typeof rows)[number];
  const withTarget = hasTarget(rows);
  const chart = rows.filter((r) => num(r.wonValue) > 0).slice(0, 10).map((r) => ({ key: r.id, label: ownerLabel(r.owner, r.ownerName), value: num(r.wonValue), display: `${money(r.wonValue, cur)} · ${count(r.dealsWon, "deal", "deals")}` }));
  const columns: ColumnDef<Row>[] = [
    { key: "ownerName", label: "Owner", sortable: true, render: (r) => <span className={`text-sm ${r.owner ? "font-semibold text-slate-900" : "italic text-slate-500"}`}>{ownerLabel(r.owner, r.ownerName)}</span> },
    { key: "leads", label: "Leads", ...right, render: (r) => <span className="text-sm">{r.leads}</span> },
    {
      key: "conversionPercent",
      label: "Conversion",
      ...right,
      sortValueGetter: (r) => num(r.conversionPercent ?? -1),
      render: (r) => (
        <span className="text-sm">
          {pct(r.conversionPercent)}
          <span className="block text-xs text-slate-500">{count(r.convertedLeads, "converted", "converted")}</span>
        </span>
      ),
    },
    { key: "dealsWon", label: "Deals won", ...right, render: (r) => <span className="text-sm">{r.dealsWon}</span> },
    { key: "wonValue", label: "Won value", ...right, sortValueGetter: (r) => num(r.wonValue), render: (r) => <span className="text-sm font-semibold text-green-700">{money(r.wonValue, cur)}</span> },
    {
      key: "winRatePercent",
      label: "Win rate",
      ...right,
      sortValueGetter: (r) => num(r.winRatePercent ?? -1),
      render: (r) => (
        <span className="text-sm">
          {pct(r.winRatePercent)}
          <span className="block text-xs text-slate-500">{count(r.dealsLost, "lost", "lost")}</span>
        </span>
      ),
    },
    {
      key: "weightedValue",
      label: "Open pipeline",
      ...right,
      sortValueGetter: (r) => num(r.openValue),
      render: (r) => (
        <span className="text-sm">
          {money(r.openValue, cur)}
          <span className="block text-xs text-slate-500">{`${t("Weighted")} ${money(r.weightedValue, cur)}`}</span>
        </span>
      ),
    },
    ...(withTarget ? [targetColumn<Row>(cur)] : []),
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Owner", value: (r) => (r.id === "totals" ? t("Total") : ownerLabel(r.owner, r.ownerName)) },
    { label: "Leads", value: (r) => r.leads, format: "number" },
    { label: "Converted", value: (r) => r.convertedLeads, format: "number" },
    { label: "Conversion", value: (r) => (r.conversionPercent == null ? "" : num(r.conversionPercent)), format: "percent" },
    { label: "Deals won", value: (r) => r.dealsWon, format: "number" },
    { label: "Won value", value: (r) => num(r.wonValue), format: "money" },
    { label: "Deals lost", value: (r) => r.dealsLost, format: "number" },
    { label: "Win rate", value: (r) => (r.winRatePercent == null ? "" : num(r.winRatePercent)), format: "percent" },
    { label: "Open deals", value: (r) => r.openDeals, format: "number" },
    { label: "Open value", value: (r) => num(r.openValue), format: "money" },
    { label: "Weighted", value: (r) => num(r.weightedValue), format: "money" },
    ...(withTarget ? targetExport<Row>() : []),
  ];
  const totals = report ? ({ ...report.totals, id: "totals" } as Row) : undefined;

  return (
    <>
      <PageMeta title={t("Sales Team Performance")} description="Leads, conversion and deals won by owner" />
      <PageBreadcrumb pageTitle="Sales Team Performance" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Sales Team Performance", period, columns: exportColumns, rows, totals, details: pipelineDetails }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll />
          {teams.length > 0 && <SelectField label="Team" value={owner} options={teams} allLabel="Everyone" onChange={setOwner} />}
          {pipelineFilter}
        </FilterBar>
        {pipelineNote}
        <ReportWarnings missingRates={report?.missingRates} />
        {!pipelineNote && <TargetNotes info={report?.targets} shown={withTarget} months />}
        <div className={`grid grid-cols-2 gap-3 ${withTarget ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
          {withTarget && <TotalCard label="Target" value={money(report?.totals.target, cur)} hint={t("{percent} reached", { percent: pct(report?.totals.targetPercent) })} />}
          <TotalCard label="Won value" tone="green" value={money(report?.totals.wonValue, cur)} hint={count(report?.totals.dealsWon, "deal", "deals")} />
          <TotalCard label="Win rate" value={pct(report?.totals.winRatePercent)} hint={t("Won out of won and lost")} />
          <TotalCard label="Conversion" value={pct(report?.totals.conversionPercent)} hint={count(report?.totals.leads, "lead added", "leads added")} />
          <TotalCard label="Open pipeline" tone="cyan" value={money(report?.totals.openValue, cur)} hint={`${t("Weighted")} ${money(report?.totals.weightedValue, cur)}`} />
        </div>
        <BarList title="Won value by owner" rows={chart} empty={loading ? "Loading…" : "No deals won in this period"} />
        <Note text="Leads: added in the period, and how many of them are customers now. Deals won and lost: closed in the period. Open pipeline: every deal still open today, whatever the period." />
        <ReusableTable data={rows} {...again} columns={columns} pageSize={25} loading={loading} searchable searchFields={["ownerName", "owner"]} searchPlaceholder={t("Search owners")} defaultSortKey="wonValue" defaultSortOrder="desc" emptyState={<Empty />} />
      </div>
    </>
  );
};

/* ================= By team (8.4.11) ================= */

// A team with those under it; direct: only the team itself. teamId null: what is in none of the teams shown
type TeamResult = Omit<OwnerRow, "owner" | "ownerName"> & { teamId: number | null; name: string | null; level: number; direct: boolean };

export const CrmByTeam: React.FC = () => {
  const { period, setPeriod, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote } = useReport<{ currency: string | null; restricted: boolean; rows: TeamResult[]; totals: TeamResult; missingRates?: string[]; targets?: TargetInfo }>(
    "by-team",
    "this-quarter",
    false,
    "Failed to load the results by team"
  );
  const cur = report?.currency;
  const restricted = report?.restricted;
  const label = (r: { teamId: number | null; name: string | null; direct: boolean }) =>
    r.teamId === null ? t(restricted ? "Others you can see" : "No team") : r.direct ? t("{name} itself", { name: r.name ?? "" }) : r.name ?? "";
  const rows = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: `${r.teamId ?? "none"}${r.direct ? "-direct" : ""}` })), [report]);
  type Row = (typeof rows)[number];
  const withTarget = hasTarget(rows);
  const chart = rows.filter((r) => r.teamId !== null && !r.direct && num(r.wonValue) > 0).slice(0, 10).map((r) => ({ key: r.id, label: label(r), value: num(r.wonValue), display: `${money(r.wonValue, cur)} · ${count(r.dealsWon, "deal", "deals")}` }));
  const columns: ColumnDef<Row>[] = [
    {
      key: "name",
      label: "Team",
      render: (r) => (
        <span className={`block text-sm ${r.teamId === null ? "italic text-slate-500" : r.direct ? "text-slate-600" : "font-semibold text-slate-900"}`} style={{ paddingInlineStart: `${Math.min(r.level, 8) * 1.25}rem` }}>
          {label(r)}
        </span>
      ),
    },
    { key: "leads", label: "Leads", ...right, sortable: false, render: (r) => <span className="text-sm">{r.leads}</span> },
    {
      key: "conversionPercent",
      label: "Conversion",
      ...right,
      sortable: false,
      render: (r) => (
        <span className="text-sm">
          {pct(r.conversionPercent)}
          <span className="block text-xs text-slate-500">{count(r.convertedLeads, "converted", "converted")}</span>
        </span>
      ),
    },
    { key: "dealsWon", label: "Deals won", ...right, sortable: false, render: (r) => <span className="text-sm">{r.dealsWon}</span> },
    { key: "wonValue", label: "Won value", ...right, sortable: false, render: (r) => <span className="text-sm font-semibold text-green-700">{money(r.wonValue, cur)}</span> },
    {
      key: "winRatePercent",
      label: "Win rate",
      ...right,
      sortable: false,
      render: (r) => (
        <span className="text-sm">
          {pct(r.winRatePercent)}
          <span className="block text-xs text-slate-500">{count(r.dealsLost, "lost", "lost")}</span>
        </span>
      ),
    },
    {
      key: "weightedValue",
      label: "Open pipeline",
      ...right,
      sortable: false,
      render: (r) => (
        <span className="text-sm">
          {money(r.openValue, cur)}
          <span className="block text-xs text-slate-500">{`${t("Weighted")} ${money(r.weightedValue, cur)}`}</span>
        </span>
      ),
    },
    ...(withTarget ? [{ ...targetColumn<Row>(cur), sortable: false }] : []),
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Team", value: (r) => (r.id === "totals" ? t("Total") : `${"– ".repeat(r.level)}${label(r)}`) },
    { label: "Leads", value: (r) => r.leads, format: "number" },
    { label: "Converted", value: (r) => r.convertedLeads, format: "number" },
    { label: "Conversion", value: (r) => (r.conversionPercent == null ? "" : num(r.conversionPercent)), format: "percent" },
    { label: "Deals won", value: (r) => r.dealsWon, format: "number" },
    { label: "Won value", value: (r) => num(r.wonValue), format: "money" },
    { label: "Deals lost", value: (r) => r.dealsLost, format: "number" },
    { label: "Win rate", value: (r) => (r.winRatePercent == null ? "" : num(r.winRatePercent)), format: "percent" },
    { label: "Open deals", value: (r) => r.openDeals, format: "number" },
    { label: "Open value", value: (r) => num(r.openValue), format: "money" },
    { label: "Weighted", value: (r) => num(r.weightedValue), format: "money" },
    ...(withTarget ? targetExport<Row>() : []),
  ];
  const totals: Row | undefined = report ? { ...report.totals, id: "totals" } : undefined;

  return (
    <>
      <PageMeta title={t("Results by Team")} description="Leads, conversion and deals won by team" />
      <PageBreadcrumb pageTitle="Results by Team" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Results by Team", period, columns: exportColumns, rows, totals, details: pipelineDetails }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll />
          {pipelineFilter}
        </FilterBar>
        {pipelineNote}
        <ReportWarnings missingRates={report?.missingRates} />
        {!pipelineNote && <TargetNotes info={report?.targets} shown={withTarget} months />}
        <div className={`grid grid-cols-2 gap-3 ${withTarget ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
          {withTarget && <TotalCard label="Target" value={money(report?.totals.target, cur)} hint={t("{percent} reached", { percent: pct(report?.totals.targetPercent) })} />}
          <TotalCard label="Won value" tone="green" value={money(report?.totals.wonValue, cur)} hint={count(report?.totals.dealsWon, "deal", "deals")} />
          <TotalCard label="Win rate" value={pct(report?.totals.winRatePercent)} hint={t("Won out of won and lost")} />
          <TotalCard label="Conversion" value={pct(report?.totals.conversionPercent)} hint={count(report?.totals.leads, "lead added", "leads added")} />
          <TotalCard label="Open pipeline" tone="cyan" value={money(report?.totals.openValue, cur)} hint={`${t("Weighted")} ${money(report?.totals.weightedValue, cur)}`} />
        </div>
        <BarList title="Won value by team" rows={chart} empty={loading ? "Loading…" : "No deals won in this period"} />
        <Note text="A team's row includes the teams under it. Each lead and deal counts in the team its owner is in now (CRM → Teams). Only the leads and deals you can see count." />
        <ReusableTable data={rows} {...again} columns={columns} pageSize={50} loading={loading} searchable searchFields={["name"]} searchPlaceholder={t("Search teams")} emptyState={<Empty />} />
      </div>
    </>
  );
};

/* ================= By territory (8.4.10) ================= */

type TerritoryResult = Omit<OwnerRow, "owner" | "ownerName"> & { territoryId: number | null; name: string | null };
const territoryLabel = (name?: string | null) => name || t("No territory");

export const CrmByTerritory: React.FC = () => {
  const { period, setPeriod, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote } = useReport<{ currency: string | null; rows: TerritoryResult[]; totals: TerritoryResult; missingRates?: string[] }>(
    "by-territory",
    "this-quarter",
    false,
    "Failed to load the results by territory"
  );
  const cur = report?.currency;
  const rows = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: r.territoryId ?? UNASSIGNED })), [report]);
  type Row = Omit<(typeof rows)[number], "id"> & { id: number | string };
  const chart = rows.filter((r) => num(r.wonValue) > 0).slice(0, 10).map((r) => ({ key: String(r.id), label: territoryLabel(r.name), value: num(r.wonValue), display: `${money(r.wonValue, cur)} · ${count(r.dealsWon, "deal", "deals")}` }));
  const columns: ColumnDef<Row>[] = [
    { key: "name", label: "Territory", sortable: true, render: (r) => <span className={`text-sm ${r.territoryId ? "font-semibold text-slate-900" : "italic text-slate-500"}`}>{territoryLabel(r.name)}</span> },
    { key: "leads", label: "Leads", ...right, render: (r) => <span className="text-sm">{r.leads}</span> },
    {
      key: "conversionPercent",
      label: "Conversion",
      ...right,
      sortValueGetter: (r) => num(r.conversionPercent ?? -1),
      render: (r) => (
        <span className="text-sm">
          {pct(r.conversionPercent)}
          <span className="block text-xs text-slate-500">{count(r.convertedLeads, "converted", "converted")}</span>
        </span>
      ),
    },
    { key: "dealsWon", label: "Deals won", ...right, render: (r) => <span className="text-sm">{r.dealsWon}</span> },
    { key: "wonValue", label: "Won value", ...right, sortValueGetter: (r) => num(r.wonValue), render: (r) => <span className="text-sm font-semibold text-green-700">{money(r.wonValue, cur)}</span> },
    {
      key: "winRatePercent",
      label: "Win rate",
      ...right,
      sortValueGetter: (r) => num(r.winRatePercent ?? -1),
      render: (r) => (
        <span className="text-sm">
          {pct(r.winRatePercent)}
          <span className="block text-xs text-slate-500">{count(r.dealsLost, "lost", "lost")}</span>
        </span>
      ),
    },
    {
      key: "weightedValue",
      label: "Open pipeline",
      ...right,
      sortValueGetter: (r) => num(r.openValue),
      render: (r) => (
        <span className="text-sm">
          {money(r.openValue, cur)}
          <span className="block text-xs text-slate-500">{`${t("Weighted")} ${money(r.weightedValue, cur)}`}</span>
        </span>
      ),
    },
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Territory", value: (r) => (r.id === "totals" ? t("Total") : territoryLabel(r.name)) },
    { label: "Leads", value: (r) => r.leads, format: "number" },
    { label: "Converted", value: (r) => r.convertedLeads, format: "number" },
    { label: "Conversion", value: (r) => (r.conversionPercent == null ? "" : num(r.conversionPercent)), format: "percent" },
    { label: "Deals won", value: (r) => r.dealsWon, format: "number" },
    { label: "Won value", value: (r) => num(r.wonValue), format: "money" },
    { label: "Deals lost", value: (r) => r.dealsLost, format: "number" },
    { label: "Win rate", value: (r) => (r.winRatePercent == null ? "" : num(r.winRatePercent)), format: "percent" },
    { label: "Open deals", value: (r) => r.openDeals, format: "number" },
    { label: "Open value", value: (r) => num(r.openValue), format: "money" },
    { label: "Weighted", value: (r) => num(r.weightedValue), format: "money" },
  ];
  const totals: Row | undefined = report ? { ...report.totals, id: "totals" } : undefined;

  return (
    <>
      <PageMeta title={t("Results by Territory")} description="Leads, conversion and deals won by territory" />
      <PageBreadcrumb pageTitle="Results by Territory" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Results by Territory", period, columns: exportColumns, rows: rows as Row[], totals, details: pipelineDetails }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll />
          {pipelineFilter}
        </FilterBar>
        {pipelineNote}
        <ReportWarnings missingRates={report?.missingRates} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Won value" tone="green" value={money(report?.totals.wonValue, cur)} hint={count(report?.totals.dealsWon, "deal", "deals")} />
          <TotalCard label="Win rate" value={pct(report?.totals.winRatePercent)} hint={t("Won out of won and lost")} />
          <TotalCard label="Conversion" value={pct(report?.totals.conversionPercent)} hint={count(report?.totals.leads, "lead added", "leads added")} />
          <TotalCard label="Open pipeline" tone="cyan" value={money(report?.totals.openValue, cur)} hint={`${t("Weighted")} ${money(report?.totals.weightedValue, cur)}`} />
        </div>
        <BarList title="Won value by territory" rows={chart} empty={loading ? "Loading…" : "No deals won in this period"} />
        <Note text="Each lead and deal counts in the territory it falls in now (CRM → Territories). Only the leads and deals you can see count." />
        <ReusableTable data={rows as Row[]} {...again} columns={columns} pageSize={25} loading={loading} searchable searchFields={["name"]} searchPlaceholder={t("Search territories")} emptyState={<Empty />} />
      </div>
    </>
  );
};

/* ================= By lead source ================= */

interface SourceRow {
  source: string | null;
  leads: number;
  convertedLeads: number;
  conversionPercent: number | null;
  dealsWon: number;
  wonValue: number;
  lostLeads: number;
}

export const CrmBySource: React.FC = () => {
  const { period, setPeriod, owner, setOwner, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote } = useReport<{ currency: string | null; rows: SourceRow[]; totals: SourceRow; missingRates?: string[] }>(
    "by-source",
    "this-year",
    true,
    "Failed to load the results by lead source"
  );
  const owners = useOwnerOptions();
  const cur = report?.currency;
  const sourceLabel = (s?: string | null) => s || t("No source");
  const rows = useMemo(() => (report?.rows ?? []).map((r, i) => ({ ...r, id: r.source ?? `none-${i}` })), [report]);
  type Row = (typeof rows)[number];
  const chart = rows.slice(0, 10).map((r) => ({ key: r.id, label: sourceLabel(r.source), value: r.leads, display: `${count(r.leads, "lead", "leads")} · ${pct(r.conversionPercent)} · ${money(r.wonValue, cur)}` }));
  const columns: ColumnDef<Row>[] = [
    { key: "source", label: "Source", sortable: true, render: (r) => <span className={`text-sm ${r.source ? "font-semibold text-slate-900" : "italic text-slate-500"}`}>{sourceLabel(r.source)}</span> },
    { key: "leads", label: "Leads", ...right, render: (r) => <span className="text-sm">{r.leads}</span> },
    { key: "convertedLeads", label: "Converted", ...right, render: (r) => <span className="text-sm">{r.convertedLeads}</span> },
    { key: "conversionPercent", label: "Conversion", ...right, sortValueGetter: (r) => num(r.conversionPercent ?? -1), render: (r) => <span className="text-sm">{pct(r.conversionPercent)}</span> },
    { key: "lostLeads", label: "Lost", ...right, render: (r) => <span className="text-sm text-slate-700">{r.lostLeads}</span> },
    {
      key: "wonValue",
      label: "Won value",
      ...right,
      sortValueGetter: (r) => num(r.wonValue),
      render: (r) => (
        <span className="text-sm font-semibold text-green-700">
          {money(r.wonValue, cur)}
          <span className="block text-xs font-normal text-slate-500">{count(r.dealsWon, "deal", "deals")}</span>
        </span>
      ),
    },
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Source", value: (r) => (r.id === "totals" ? t("Total") : sourceLabel(r.source)) },
    { label: "Leads", value: (r) => r.leads, format: "number" },
    { label: "Converted", value: (r) => r.convertedLeads, format: "number" },
    { label: "Conversion", value: (r) => (r.conversionPercent == null ? "" : num(r.conversionPercent)), format: "percent" },
    { label: "Lost", value: (r) => r.lostLeads, format: "number" },
    { label: "Deals won", value: (r) => r.dealsWon, format: "number" },
    { label: "Won value", value: (r) => num(r.wonValue), format: "money" },
  ];
  const totals = report ? ({ ...report.totals, id: "totals" } as Row) : undefined;
  const details = [...(owner ? [{ label: "Owner", value: owners.find((o) => o.value === owner)?.label ?? owner }] : []), ...pipelineDetails];

  return (
    <>
      <PageMeta title={t("Lead Sources")} description="Leads, conversion and won value by where leads come from" />
      <PageBreadcrumb pageTitle="Lead Sources" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Lead Sources", period, columns: exportColumns, rows, totals, details }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll label="Leads added" />
          <SelectField label="Owner" value={owner} options={owners} allLabel="Everyone" onChange={setOwner} />
          {pipelineFilter}
        </FilterBar>
        {pipelineNote}
        <ReportWarnings missingRates={report?.missingRates} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Leads" value={String(report?.totals.leads ?? 0)} hint={t("Added in the period")} />
          <TotalCard label="Conversion" value={pct(report?.totals.conversionPercent)} hint={count(report?.totals.convertedLeads, "converted", "converted")} />
          <TotalCard label="Won value" tone="green" value={money(report?.totals.wonValue, cur)} hint={count(report?.totals.dealsWon, "deal", "deals")} />
          <TotalCard label="Lost" tone="red" value={String(report?.totals.lostLeads ?? 0)} hint={t("Leads marked Lost")} />
        </div>
        <BarList title="Leads by source" rows={chart} empty={loading ? "Loading…" : "No leads added in this period"} />
        <Note text="Leads added in the period by their source, how many became customers, and the deals won from them (on the lead, or on the customer it became), whenever they were won." />
        <ReusableTable data={rows} {...again} columns={columns} pageSize={25} loading={loading} defaultSortKey="leads" defaultSortOrder="desc" emptyState={<Empty />} />
      </div>
    </>
  );
};

/* ================= Win / loss reasons ================= */

interface ReasonRow {
  kind: "DEAL_WON" | "DEAL_LOST" | "LEAD_LOST";
  reason: string | null;
  count: number;
  value: number;
  sharePercent: number | null;
}
interface WinLoss {
  currency: string | null;
  dealsWon: number;
  wonValue: number;
  dealsLost: number;
  lostValue: number;
  winRatePercent: number | null;
  leadsLost: number;
  rows: ReasonRow[];
  missingRates?: string[];
}
const KIND_LABEL: Record<ReasonRow["kind"], string> = { DEAL_WON: "Deals won", DEAL_LOST: "Deals lost", LEAD_LOST: "Leads lost" };

export const CrmWinLoss: React.FC = () => {
  const { period, setPeriod, owner, setOwner, report, loading, again, pipelineFilter, pipelineDetails, pipelineNote } = useReport<WinLoss>("win-loss", "this-quarter", true, "Failed to load the win and loss reasons");
  const owners = useOwnerOptions();
  const cur = report?.currency;
  const reasonLabel = (r: ReasonRow) => (r.kind === "DEAL_WON" ? t("Won") : r.reason || t("No reason given"));
  const rows = useMemo(() => (report?.rows ?? []).map((r, i) => ({ ...r, id: `${r.kind}-${r.reason ?? ""}-${i}` })), [report]);
  type Row = (typeof rows)[number];
  const chart = rows.filter((r) => r.kind === "DEAL_LOST").map((r) => ({ key: r.id, label: reasonLabel(r), value: r.count, display: `${count(r.count, "deal", "deals")} · ${pct(r.sharePercent)} · ${money(r.value, cur)}` }));
  const columns: ColumnDef<Row>[] = [
    { key: "kind", label: "What", sortable: true, render: (r) => <span className={`text-xs font-semibold ${r.kind === "DEAL_WON" ? "text-green-700" : "text-red-600"}`}>{t(KIND_LABEL[r.kind])}</span> },
    { key: "reason", label: "Reason", sortable: true, render: (r) => <span className={`text-sm ${r.reason || r.kind === "DEAL_WON" ? "text-slate-900" : "italic text-slate-500"}`}>{reasonLabel(r)}</span> },
    { key: "count", label: "Count", ...right, render: (r) => <span className="text-sm">{r.count}</span> },
    { key: "sharePercent", label: "Share", ...right, sortValueGetter: (r) => num(r.sharePercent), render: (r) => <span className="text-sm">{pct(r.sharePercent)}</span> },
    { key: "value", label: "Value", ...right, sortValueGetter: (r) => num(r.value), render: (r) => <span className="text-sm">{money(r.value, cur)}</span> },
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "What", value: (r) => t(KIND_LABEL[r.kind]) },
    { label: "Reason", value: (r) => reasonLabel(r) },
    { label: "Count", value: (r) => r.count, format: "number" },
    { label: "Share", value: (r) => (r.sharePercent == null ? "" : num(r.sharePercent)), format: "percent" },
    { label: "Value", value: (r) => num(r.value), format: "money" },
  ];
  const details = [...(owner ? [{ label: "Owner", value: owners.find((o) => o.value === owner)?.label ?? owner }] : []), ...pipelineDetails];

  return (
    <>
      <PageMeta title={t("Win / Loss Reasons")} description="Why deals and leads are won and lost" />
      <PageBreadcrumb pageTitle="Win / Loss Reasons" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Win / Loss Reasons", period, columns: exportColumns, rows, details }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll />
          <SelectField label="Owner" value={owner} options={owners} allLabel="Everyone" onChange={setOwner} />
          {pipelineFilter}
        </FilterBar>
        {pipelineNote}
        <ReportWarnings missingRates={report?.missingRates} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Win rate" tone="cyan" value={pct(report?.winRatePercent)} hint={t("Won out of won and lost")} />
          <TotalCard label="Won" tone="green" value={money(report?.wonValue, cur)} hint={count(report?.dealsWon, "deal", "deals")} />
          <TotalCard label="Lost" tone="red" value={money(report?.lostValue, cur)} hint={count(report?.dealsLost, "deal", "deals")} />
          <TotalCard label="Leads lost" value={String(report?.leadsLost ?? 0)} hint={t("Marked Lost in the period")} />
        </div>
        <BarList title="Why deals were lost" rows={chart} empty={loading ? "Loading…" : "No deals lost in this period"} />
        <LostThemes />
        <LostLeads />
        <Note text="Deals won or lost in the period, and leads marked Lost in it, by the reason picked (CRM Settings → Lost reasons). Share: of the deals closed, or of the leads lost. A lead's value is its expected value." />
        <ReusableTable data={rows} {...again} columns={columns} pageSize={25} loading={loading} defaultSortKey="count" defaultSortOrder="desc" emptyState={<Empty />} />
      </div>
    </>
  );
};

/* ================= Activity by sales person (8.4.13) ================= */

interface ActivityRow {
  person: string | null;
  personName: string | null;
  calls: number;
  meetings: number;
  emails: number;
  messages: number;
  other: number;
  tasksDone: number;
  overdueNow: number;
  promises: number;
  callsPercent: number | null;
  meetingsPercent: number | null;
  tasksPercent: number | null;
}
interface ActivityBucket { start: string; calls: number; meetings: number; emails: number; messages: number; other: number; tasksDone: number }
interface ActivityReport {
  from: string;
  to: string;
  grouping: "DAY" | "WEEK";
  weeks: number;
  weeklyTargets: Record<string, number>;
  periodTargets: Record<string, number>;
  rows: ActivityRow[];
  totals: ActivityRow;
  series: ActivityBucket[];
}

// Done / target, coloured: green at 100%, amber from 60%, red below
const vsTarget = (done: number, percent: number | null) => (
  <span className="text-sm">
    {done}
    {percent != null && (
      <span className={`ms-1.5 text-[11px] font-semibold ${percent >= 100 ? "text-green-700" : percent >= 60 ? "text-amber-700" : "text-red-600"}`}>
        {pct(percent)}
      </span>
    )}
  </span>
);

export const CrmActivity: React.FC = () => {
  const { period, setPeriod, owner, setOwner, report, loading, again } = useReport<ActivityReport>("activity", "this-month", true, "Failed to load the activity report");
  const owners = useOwnerOptions().filter((o) => o.value !== UNASSIGNED);
  const rows = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: r.person ?? "" })), [report]);
  type Row = (typeof rows)[number];
  const totals = report?.totals;
  const targets = report?.periodTargets ?? {};
  const hasTargets = Object.values(report?.weeklyTargets ?? {}).some((v) => v > 0);
  const bucketLabel = (start: string) => {
    const d = new Date(`${start}T00:00:00`);
    return report?.grouping === "WEEK"
      ? t("Week of {date}", { date: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) })
      : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  };
  const chart = (report?.series ?? []).map((b) => {
    const done = b.calls + b.meetings + b.emails + b.messages + b.other + b.tasksDone;
    return { key: b.start, label: bucketLabel(b.start), value: done,
      display: `${done} · ${t("{calls} calls, {meetings} meetings, {tasks} tasks", { calls: String(b.calls), meetings: String(b.meetings), tasks: String(b.tasksDone) })}` };
  });
  const columns: ColumnDef<Row>[] = [
    { key: "personName", label: "Sales person", sortable: true, render: (r) => <span className="text-sm font-medium text-slate-900">{ownerLabel(r.person, r.personName)}</span> },
    { key: "calls", label: "Calls", ...right, render: (r) => vsTarget(r.calls, r.callsPercent) },
    { key: "meetings", label: "Meetings", ...right, render: (r) => vsTarget(r.meetings, r.meetingsPercent) },
    { key: "emails", label: "Emails", ...right, render: (r) => <span className="text-sm">{r.emails}</span> },
    { key: "messages", label: "Messages", ...right, render: (r) => <span className="text-sm">{r.messages}</span> },
    { key: "tasksDone", label: "Tasks done", ...right, render: (r) => vsTarget(r.tasksDone, r.tasksPercent) },
    { key: "overdueNow", label: "Overdue now", ...right, render: (r) => <span className={`text-sm ${r.overdueNow > 0 ? "font-semibold text-red-600" : ""}`}>{r.overdueNow}</span> },
    { key: "promises", label: "Promises to pay", ...right, render: (r) => <span className="text-sm">{r.promises}</span> },
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Sales person", value: (r) => ownerLabel(r.person, r.personName) },
    { label: "Calls", value: (r) => r.calls, format: "number" },
    { label: "Calls vs target", value: (r) => (r.callsPercent == null ? "" : num(r.callsPercent)), format: "percent" },
    { label: "Meetings", value: (r) => r.meetings, format: "number" },
    { label: "Meetings vs target", value: (r) => (r.meetingsPercent == null ? "" : num(r.meetingsPercent)), format: "percent" },
    { label: "Emails", value: (r) => r.emails, format: "number" },
    { label: "Messages", value: (r) => r.messages, format: "number" },
    { label: "Other", value: (r) => r.other, format: "number" },
    { label: "Tasks done", value: (r) => r.tasksDone, format: "number" },
    { label: "Tasks vs target", value: (r) => (r.tasksPercent == null ? "" : num(r.tasksPercent)), format: "percent" },
    { label: "Overdue now", value: (r) => r.overdueNow, format: "number" },
    { label: "Promises to pay", value: (r) => r.promises, format: "number" },
  ];
  const details = owner ? [{ label: "Sales person", value: owners.find((o) => o.value === owner)?.label ?? owner }] : [];
  const targetHint = (kind: string) => (targets[kind] ? t("Target {n} each", { n: String(targets[kind]) }) : t("No target set"));

  return (
    <>
      <PageMeta title={t("Activity by Sales Person")} description="Calls, meetings and tasks per sales person against targets" />
      <PageBreadcrumb pageTitle="Activity by Sales Person" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Activity by Sales Person", period, columns: exportColumns, rows, details }} />}>
          <PeriodPicker value={period} onChange={setPeriod} />
          <SelectField label="Sales person" value={owner} options={owners} allLabel="Everyone" onChange={setOwner} />
        </FilterBar>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Calls" tone="cyan" value={String(totals?.calls ?? 0)} hint={targetHint("CALL")} />
          <TotalCard label="Meetings" tone="green" value={String(totals?.meetings ?? 0)} hint={targetHint("MEETING")} />
          <TotalCard label="Tasks done" value={String(totals?.tasksDone ?? 0)} hint={targetHint("TASK")} />
          <TotalCard label="Overdue now" tone="red" value={String(totals?.overdueNow ?? 0)} hint={t("Pending tasks past their time")} />
        </div>
        <BarList title={report?.grouping === "WEEK" ? "Activity week by week" : "Activity day by day"} rows={chart}
          empty={loading ? "Loading…" : "Nothing in this period"} />
        <Note text={hasTargets
          ? "Calls, meetings, emails and messages are the interactions each person logged; tasks done are the tasks assigned to them and completed in the period. Targets are each person's weekly targets (CRM Settings) for the length of the period."
          : "Calls, meetings, emails and messages are the interactions each person logged; tasks done are the tasks assigned to them and completed in the period. Set weekly targets in CRM Settings to see each person against them."} />
        <ReusableTable data={rows} {...again} columns={columns} pageSize={25} loading={loading} defaultSortKey="calls" defaultSortOrder="desc" emptyState={<Empty />} />
      </div>
    </>
  );
};
