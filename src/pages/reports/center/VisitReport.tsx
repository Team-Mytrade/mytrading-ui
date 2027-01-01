import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { MapPinIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../Invoice/invoiceShared";
import { formatDate, formatMonth, formatNumber, formatTime } from "../../../company/format";
import { useUserDirectory } from "../../../access/useUserDirectory";
import { TEAM_FILTER, useTeams } from "../../CRM/crmTeams";
import { VISIT_REPORT_API, VisitGroup, VisitLine, VisitReportData, distanceText, made, minutesText, repText, statusText, tv } from "../../CRM/fieldVisits/visitShared";
import { t, useLanguage } from "../../../i18n/i18n";
import VisitChecks from "../../../smartchecks/VisitChecks";
import { BarList, ExportButtons, FilterBar, Option, Period, PeriodPicker, ReportColumn, SelectField, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";

// The Visit Report (backlog 8.6.3 step 3): the field sales visits planned for a period — how many were made, missed or
// cancelled, how long people stayed and how often they checked in far from the customer — by person, customer or lead, and
// day, week or month. A group's row lists its visits below. The CRM counts only the visits this person may see.

const MODULES = ["CRM"];

type View = "people" | "parties" | "periods";
type Trend = VisitReportData["trend"];

const VIEWS: { value: View; label: string }[] = [
  { value: "people", label: "By person" },
  { value: "parties", label: "By customer or lead" },
  { value: "periods", label: "Day by day, week by week or month by month" },
];

const STATUS_COLORS: Record<string, string> = {
  PLANNED: "text-slate-600",
  CHECKED_IN: "text-cyan-700",
  DONE: "text-green-700",
  MISSED: "text-amber-700",
  CANCELLED: "text-red-600",
};

const pct = (value?: number | null) => (value === null || value === undefined ? "—" : `${num(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`);
const isLead = (key: string) => key.startsWith("LEAD:");

const groupLabel = (view: View, row: VisitGroup, trend: Trend) => {
  if (view === "people") return row.label || row.key;
  if (view === "parties") return `${row.label ?? "—"}${isLead(row.key) ? ` (${t("Lead")})` : ""}`;
  return trend === "DAY" ? formatDate(row.key) : trend === "WEEK" ? t("Week of {date}", { date: formatDate(row.key) }) : formatMonth(row.key);
};

const inGroup = (view: View, key: string, line: VisitLine) =>
  view === "people" ? line.rep.toLowerCase() === key : view === "parties" ? line.partyKey === key : line.periodKey === key;

/** Whose visits: the teams (with those under them) and every login. */
const useOwnerOptions = (): Option[] => {
  const { users } = useUserDirectory();
  const { teams } = useTeams();
  return useMemo(
    () => [
      ...teams.map((x) => ({ value: `${TEAM_FILTER}${x.id}`, label: t("Team: {name}", { name: x.name }) })),
      ...users.map((u) => ({ value: u.username, label: u.fullName || u.username })),
    ],
    [users, teams]
  );
};

const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
const figure = (n: number, tone = "") => <span className={`text-sm ${n ? tone : "text-slate-400"}`}>{n}</span>;

const VisitReport: React.FC = () => {
  useLanguage();
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [owner, setOwner] = useState(params.get("owner") ?? "");
  const [view, setView] = useState<View>(() => VIEWS.find((v) => v.value === params.get("view"))?.value ?? "people");
  // A group whose visits are listed (its key), none = all of them
  const [group, setGroup] = useState(params.get("group") ?? "");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<VisitReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const owners = useOwnerOptions();

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<VisitReportData>(VISIT_REPORT_API, {
        params: { from: period.from || undefined, to: period.to || undefined, owner: owner || undefined },
        skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data ?? null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(tv(apiError(err, "Failed to load the visit report")));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, owner]);

  useEffect(() => {
    load();
  }, [load]);
  useSyncedParams(setParams, { from: period.from, to: period.to, owner, view, group });

  const trend = report?.trend ?? "DAY";
  const groups = useMemo(() => (report ? report[view] : []).map((g) => ({ ...g, id: g.key })), [report, view]);
  type GroupRow = (typeof groups)[number];
  const chosen = groups.find((g) => g.key === group);
  const lines = useMemo(() => (report?.visits ?? []).filter((l) => !group || inGroup(view, group, l)), [report, view, group]);
  const s = report?.totals;
  const due = s ? made(s) + s.missed : 0;
  const chooseView = (next: View) => {
    setView(next);
    setGroup("");
  };

  const chart = groups
    .filter((g) => view === "periods" || made(g) > 0)
    .map((g) => ({ key: g.key, label: groupLabel(view, g, trend), value: made(g), display: tv("{made} of {count}", { made: made(g), count: g.visits - g.cancelled }) }));
  if (view !== "periods") chart.sort((a, b) => b.value - a.value);

  const groupColumns: ColumnDef<GroupRow>[] = [
    {
      key: "key",
      label: tv(view === "periods" ? (trend === "DAY" ? "Day" : trend === "WEEK" ? "Week" : "Month") : view === "people" ? "Person" : "Customer or lead"),
      sortable: true,
      sortValueGetter: (g) => (view === "periods" ? g.key : groupLabel(view, g, trend)),
      render: (g) => (
        <button type="button" data-group={g.key} onClick={() => setGroup(g.key === group ? "" : g.key)}
          className={`text-start text-sm hover:underline ${g.key === group ? "font-semibold text-cyan-700" : "text-slate-800"}`}>
          {groupLabel(view, g, trend)}
        </button>
      ),
    },
    { key: "visits", label: tv("Visits"), ...right, render: (g) => <span className="text-sm font-semibold">{g.visits}</span> },
    { key: "done", label: tv("Made"), ...right, sortValueGetter: (g) => made(g), render: (g) => figure(made(g)) },
    { key: "missed", label: tv("Missed"), ...right, render: (g) => figure(g.missed, "font-semibold text-amber-700") },
    { key: "cancelled", label: tv("Cancelled"), ...right, render: (g) => figure(g.cancelled) },
    { key: "toCome", label: tv("To come"), ...right, render: (g) => figure(g.toCome) },
    { key: "madePercent", label: tv("Made %"), ...right, sortValueGetter: (g) => num(g.madePercent ?? -1), render: (g) => <span className="text-sm">{pct(g.madePercent)}</span> },
    { key: "medianMinutes", label: tv("Time on site"), ...right, sortValueGetter: (g) => num(g.medianMinutes ?? -1), render: (g) => <span className="whitespace-nowrap text-sm">{minutesText(g.medianMinutes)}</span> },
    { key: "far", label: tv("Far away"), ...right, render: (g) => figure(g.far, "font-semibold text-amber-700") },
  ];

  const away = (l: VisitLine) =>
    !l.checkInAt ? "—" : l.distanceMeters == null ? tv("First visit there") : l.far ? tv("{distance} away", { distance: distanceText(l.distanceMeters) }) : tv("At the usual place");

  const visitColumns: ColumnDef<VisitLine>[] = [
    {
      key: "plannedDate",
      label: t("Day"),
      sortable: true,
      sortValueGetter: (l) => `${l.plannedDate} ${l.plannedTime ?? "99"}`,
      render: (l) => (
        <span className="whitespace-nowrap text-sm">
          <Link to={`/crm-visits?day=${l.plannedDate}`} className="font-semibold text-cyan-700 hover:underline">{formatDate(l.plannedDate)}</Link>
          {l.plannedTime && <span className="block text-xs text-slate-500">{formatTime(l.plannedTime)}</span>}
        </span>
      ),
    },
    { key: "repName", label: tv("Person"), sortable: true, sortValueGetter: repText, render: (l) => <span className="text-sm">{repText(l)}</span> },
    {
      key: "partyName",
      label: tv("Customer or lead"),
      sortable: true,
      render: (l) => (
        <span className="text-sm">
          {l.partyName ?? "—"}{l.partyType === "LEAD" ? ` (${t("Lead")})` : ""}
          {l.purpose && <span className="block max-w-[16rem] truncate text-xs text-slate-500" title={l.purpose}>{l.purpose}</span>}
        </span>
      ),
    },
    { key: "status", label: t("Status"), sortable: true, sortValueGetter: (l) => statusText(l.status), render: (l) => <span className={`text-sm ${STATUS_COLORS[l.status] ?? ""}`} data-status={l.status}>{statusText(l.status)}</span> },
    {
      key: "checkInAt",
      label: tv("In and out"),
      sortable: true,
      sortValueGetter: (l) => l.checkInAt ?? "",
      render: (l) => (
        <span className="whitespace-nowrap text-sm">
          {l.checkInAt ? `${formatTime(l.checkInAt)} – ${l.checkOutAt ? formatTime(l.checkOutAt) : "…"}` : "—"}
          {l.minutesOnSite != null && <span className="block text-xs text-slate-500">{minutesText(l.minutesOnSite)}</span>}
        </span>
      ),
    },
    {
      key: "distanceMeters",
      label: tv("Distance"),
      sortable: true,
      sortValueGetter: (l) => num(l.distanceMeters ?? -1),
      render: (l) => (
        <span className="text-sm">
          <span className={l.far ? "font-semibold text-amber-700" : "text-slate-600"}>{away(l)}</span>
          {l.checkInAt && (
            <Link to={`/crm-visit-map?day=${l.plannedDate}&rep=${encodeURIComponent(l.rep.toLowerCase())}`} className="block text-xs text-cyan-700 hover:underline" data-map-link>{tv("Map")}</Link>
          )}
        </span>
      ),
    },
    {
      key: "outcome",
      label: t("Outcome"),
      render: (l) => {
        const text = l.outcome || l.cancelReason;
        return <span className="block max-w-[20rem] truncate text-sm text-slate-700" title={text ?? undefined}>{text || "—"}</span>;
      },
    },
  ];

  const exportColumns: ReportColumn<VisitLine>[] = [
    { label: t("Day"), value: (l) => formatDate(l.plannedDate) },
    { label: tv("Planned time"), value: (l) => (l.plannedTime ? formatTime(l.plannedTime) : "") },
    { label: tv("Person"), value: repText },
    { label: tv("Customer or lead"), value: (l) => l.partyName ?? "" },
    { label: tv("Kind"), value: (l) => t(l.partyType === "LEAD" ? "Lead" : "Customer") },
    { label: t("Purpose"), value: (l) => l.purpose ?? "" },
    { label: t("Status"), value: (l) => statusText(l.status) },
    { label: tv("Check-in"), value: (l) => (l.checkInAt ? formatTime(l.checkInAt) : "") },
    { label: tv("Check-out"), value: (l) => (l.checkOutAt ? formatTime(l.checkOutAt) : "") },
    { label: tv("Minutes on site"), value: (l) => l.minutesOnSite ?? "", format: "number" },
    { label: tv("Metres from the usual place"), value: (l) => l.distanceMeters ?? "", format: "number" },
    { label: t("Outcome"), value: (l) => l.outcome ?? "" },
    { label: tv("Why cancelled"), value: (l) => l.cancelReason ?? "" },
    { label: tv("Photo"), value: (l) => (l.photo ? tv("Yes") : "") },
  ];
  const details = [
    ...(owner ? [{ label: tv("Whose visits"), value: owners.find((o) => o.value === owner)?.label ?? owner }] : []),
    ...(chosen ? [{ label: tv(VIEWS.find((v) => v.value === view)?.label ?? ""), value: groupLabel(view, chosen, trend) }] : []),
  ];

  return (
    <>
      <PageMeta title={tv("Visit Report")} description={tv("Visits planned, made and missed")} />
      <PageBreadcrumb pageTitle="Visit Report" />

      <div className="w-full max-w-none space-y-4 py-4" data-visit-report>
        <FilterBar
          actions={<ExportButtons modules={MODULES} disabled={loading || lines.length === 0}
            report={{ title: "Visit Report", period, columns: exportColumns, rows: lines, details, compact: true }} />}
        >
          <PeriodPicker value={period} onChange={setPeriod} />
          <SelectField label={tv("Whose visits")} value={owner} options={owners} allLabel="Everyone" onChange={setOwner} />
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6" data-visit-totals>
          <TotalCard label={tv("Visits planned")} tone="cyan" value={String(s?.visits ?? 0)}
            hint={s ? [tv("{count} to come", { count: s.toCome }), s.cancelled ? tv("{count} cancelled", { count: s.cancelled }) : ""].filter(Boolean).join(" · ") : undefined} />
          <TotalCard label={tv("Visits made")} tone="green" value={due ? pct(s?.madePercent) : "—"}
            hint={s && due ? tv("{made} of the {due} due", { made: made(s), due }) : tv("None due yet")} />
          <TotalCard label={tv("Missed")} tone={s?.missed ? "red" : "slate"} value={String(s?.missed ?? 0)} hint={tv("The day passed without a check-in")} />
          <TotalCard label={tv("Time on site")} value={minutesText(s?.medianMinutes)}
            hint={s?.avgMinutes != null ? tv("Half stayed longer · average {time}", { time: minutesText(s.avgMinutes) }) : tv("No check-outs yet")} />
          <TotalCard label={tv("Checked in far away")} tone={s?.far ? "red" : "slate"} value={String(s?.far ?? 0)}
            hint={tv("More than {metres} m from the usual place", { metres: report?.farMetres ?? 300 })} />
          <TotalCard label={tv("Customers and leads visited")} value={String(s?.parties ?? 0)} />
        </div>

        <VisitChecks from={period.from} to={period.to} owner={owner} />

        <div className="flex flex-wrap gap-2" role="tablist">
          {VIEWS.map((v) => (
            <button key={v.value} type="button" role="tab" aria-selected={v.value === view} onClick={() => chooseView(v.value)}
              className={`filter-button rounded-full px-4 py-1.5 text-sm font-medium ${v.value === view ? "bg-cyan-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
              {tv(v.label)}
            </button>
          ))}
        </div>

        <BarList title={tv("Visits made")} rows={view === "periods" ? chart : chart.slice(0, 12)} empty={loading ? t("Loading…") : t("Nothing in this period")} />

        {/* A new table for each view, so each starts in its own order (days oldest first, groups most visits first) */}
        <ReusableTable key={view} data={groups} loadError={listError} onRetry={load} columns={groupColumns} pageSize={10} loading={loading}
          defaultSortKey={view === "periods" ? "key" : "visits"} defaultSortOrder={view === "periods" ? "asc" : "desc"}
          emptyState={<p className="py-6 text-center text-sm text-gray-500">{t("Nothing in this period")}</p>} />

        <p className="text-xs text-slate-500">
          {tv("A visit counts on the day it was planned for. Made: checked in. Missed: its day passed without a check-in. The share made leaves out cancelled visits and those still to come. Time on site is the median (half stayed longer), with the average beside it. Only the visits you can see on the Visits page count.")}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">{t("Visits")} ({lines.length})</h2>
          {chosen && (
            <button type="button" onClick={() => setGroup("")} data-group-chip
              className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-medium text-cyan-800 dark:border-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200">
              {tv("Only: {what}", { what: groupLabel(view, chosen, trend) })}
              <XMarkIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {!!report?.leftOut && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" data-left-out>
            {tv("The {listed} newest visits are listed and exported; {count} older ones count in the figures only. Choose a shorter period or one person to list them.", {
              listed: formatNumber(report.visits.length, 0), count: formatNumber(report.leftOut, 0) })}
          </p>
        )}
        <ReusableTable data={lines} loadError={listError} onRetry={load} columns={visitColumns} pageSize={25} loading={loading} defaultSortKey="plannedDate" defaultSortOrder="desc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <MapPinIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{tv("No visits were planned in this period")}</p>
            </div>
          } />
      </div>
    </>
  );
};

export default VisitReport;
