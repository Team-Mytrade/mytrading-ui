import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { LifebuoyIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../Invoice/invoiceShared";
import { formatDate, formatDateTime, formatMonth, formatTime } from "../../../company/format";
import { useUserDirectory } from "../../../access/useUserDirectory";
import { TEAM_FILTER, useTeams } from "../../CRM/crmTeams";
import { t, useLanguage } from "../../../i18n/i18n";
import { BarList, ExportButtons, FilterBar, Option, Period, PeriodPicker, ReportColumn, SelectField, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";

// The ticket report (backlog 8.5.7 step 3 / R6): the service tickets opened in a period — how many, how soon they got a
// first answer and were resolved, how many opened again and, when the company has service levels (8.6.4), how many were
// answered and resolved in time — by category, priority, how they came in, who works on them, customer, product and
// week or month. A group's row lists its tickets below. The CRM counts only the tickets this person may see.

const API = "/v1/api/crm/report-center/tickets";
const MODULES = ["CRM"];
const UNASSIGNED = "__unassigned__";
const NONE = "NONE";

export interface TicketGroup {
  key: string;
  label?: string | null;
  opened: number;
  resolved: number;
  open: number;
  waiting: number;
  reopened: number;
  answered: number;
  avgFirstAnswerHours?: number | null;
  medianFirstAnswerHours?: number | null;
  avgResolveHours?: number | null;
  medianResolveHours?: number | null;
  slaTickets: number;
  responseMet: number;
  responseBreached: number;
  responseMetPercent?: number | null;
  resolveMet: number;
  resolveBreached: number;
  resolveMetPercent?: number | null;
  breached: number;
}

export interface TicketLine {
  id: number;
  ticketNumber: string;
  subject: string;
  status: string;
  priority: string;
  category: string;
  channel: string;
  customerId?: number | null;
  leadId?: number | null;
  party?: string | null;
  assignedTo?: string | null;
  assignedToName?: string | null;
  productName?: string | null;
  openedAt?: string | null;
  firstAnswerAt?: string | null;
  resolvedAt?: string | null;
  firstAnswerHours?: number | null;
  resolveHours?: number | null;
  reopened: number;
  responseSla?: string | null;
  resolveSla?: string | null;
  customerKey: string;
  productKey: string;
  periodKey: string;
}

export interface TicketReportData {
  from?: string | null;
  to?: string | null;
  sla: boolean;
  trend: "WEEK" | "MONTH";
  totals: TicketGroup;
  categories: TicketGroup[];
  priorities: TicketGroup[];
  channels: TicketGroup[];
  people: TicketGroup[];
  customers: TicketGroup[];
  products: TicketGroup[];
  periods: TicketGroup[];
  tickets: TicketLine[];
}

type View = "categories" | "priorities" | "channels" | "people" | "customers" | "products" | "periods";

const VIEWS: { value: View; label: string }[] = [
  { value: "categories", label: "By category" },
  { value: "priorities", label: "By priority" },
  { value: "channels", label: "By how it came in" },
  { value: "people", label: "By who works on it" },
  { value: "customers", label: "By customer" },
  { value: "products", label: "By product" },
  { value: "periods", label: "Week by week or month by month" },
];

const STATUS_LABELS: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", WAITING: "Waiting on customer", RESOLVED: "Resolved", CLOSED: "Closed" };
const PRIORITY_LABELS: Record<string, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" };
const CATEGORY_LABELS: Record<string, string> = { COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", QUESTION: "Question", RETURN: "Return", OTHER: "Other" };
const CHANNEL_LABELS: Record<string, string> = { PHONE: "Phone", EMAIL: "Email", WHATSAPP: "WhatsApp", WALK_IN: "In person", PORTAL: "Portal", OTHER: "Other" };
const SLA_LABELS: Record<string, string> = { MET: "On time", BREACHED: "Late", ON_TRACK: "On track", AT_RISK: "At risk", PAUSED: "Paused" };
const SLA_COLORS: Record<string, string> = {
  MET: "text-green-700",
  BREACHED: "font-semibold text-red-600",
  ON_TRACK: "text-slate-600",
  AT_RISK: "text-amber-700",
  PAUSED: "text-slate-500",
};
const STATUS_COLORS: Record<string, string> = {
  OPEN: "text-cyan-700",
  IN_PROGRESS: "text-amber-700",
  WAITING: "text-purple-700",
  RESOLVED: "text-green-700",
  CLOSED: "text-slate-500",
};

const word = (labels: Record<string, string>, value?: string | null) => (value ? t(labels[value] ?? value) : "—");

/** A time in hours, as minutes, hours or days. */
export const duration = (hours?: number | null) => {
  if (hours === null || hours === undefined) return "—";
  const h = num(hours);
  if (h < 1) return t("{count} min", { count: String(Math.round(h * 60)) });
  if (h < 48) return t("{count} h", { count: h.toLocaleString(undefined, { maximumFractionDigits: 1 }) });
  return t("{count} days", { count: (h / 24).toLocaleString(undefined, { maximumFractionDigits: 1 }) });
};

const pct = (value?: number | null) => (value === null || value === undefined ? "—" : `${num(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`);

/** What a group is called on the screen. */
export const groupLabel = (view: View, row: TicketGroup, trend: "WEEK" | "MONTH") => {
  switch (view) {
    case "categories":
      return word(CATEGORY_LABELS, row.key);
    case "priorities":
      return word(PRIORITY_LABELS, row.key);
    case "channels":
      return word(CHANNEL_LABELS, row.key);
    case "people":
      return row.key === UNASSIGNED ? t("Unassigned") : row.label || row.key;
    case "customers":
      return row.key === NONE ? t("No customer") : `${row.label ?? "—"}${row.key.startsWith("L:") ? ` (${t("Lead")})` : ""}`;
    case "products":
      return row.key === NONE ? t("No product") : row.label ?? "—";
    case "periods":
      return trend === "WEEK" ? t("Week of {date}", { date: formatDate(row.key) }) : formatMonth(row.key);
  }
};

/** Is the ticket in this group of the view? */
export const inGroup = (view: View, key: string, line: TicketLine) => {
  switch (view) {
    case "categories":
      return line.category === key;
    case "priorities":
      return line.priority === key;
    case "channels":
      return line.channel === key;
    case "people":
      return key === UNASSIGNED ? !line.assignedTo : (line.assignedTo ?? "").toLowerCase() === key;
    case "customers":
      return line.customerKey === key;
    case "products":
      return line.productKey === key;
    case "periods":
      return line.periodKey === key;
  }
};

/** Who works on the tickets: every login, the teams (with those under them), and nobody. */
const useOwnerOptions = (): Option[] => {
  const { users } = useUserDirectory();
  const { teams } = useTeams();
  return useMemo(
    () => [
      { value: UNASSIGNED, label: t("Unassigned") },
      ...teams.map((x) => ({ value: `${TEAM_FILTER}${x.id}`, label: t("Team: {name}", { name: x.name }) })),
      ...users.map((u) => ({ value: u.username, label: u.fullName || u.username })),
    ],
    [users, teams]
  );
};

const right = { sortable: true, headerClassName: "text-right", className: "text-right" };

// A ticket's service level clock, under its time: on time, late or still running
const SlaChip: React.FC<{ state?: string | null; what: string }> = ({ state, what }) =>
  state ? (
    <span className={`block whitespace-nowrap text-xs ${SLA_COLORS[state] ?? "text-slate-600"}`} data-sla={state} data-clock={what}
      title={`${t(what)}: ${word(SLA_LABELS, state)}`}>
      {word(SLA_LABELS, state)}
    </span>
  ) : null;

const TicketReport: React.FC = () => {
  useLanguage();
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [owner, setOwner] = useState(params.get("owner") ?? "");
  const [view, setView] = useState<View>(() => VIEWS.find((v) => v.value === params.get("view"))?.value ?? "categories");
  // A group whose tickets are listed (its key), none = all of them
  const [group, setGroup] = useState(params.get("group") ?? "");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<TicketReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const owners = useOwnerOptions();

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<TicketReportData>(API, {
        params: { from: period.from || undefined, to: period.to || undefined, owner: owner || undefined },
        skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data ?? null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the ticket report"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, owner]);

  useEffect(() => {
    load();
  }, [load]);
  useSyncedParams(setParams, { from: period.from, to: period.to, owner, view, group });

  const sla = !!report?.sla;
  const trend = report?.trend ?? "MONTH";
  const groups = useMemo(() => (report ? report[view] : []).map((g) => ({ ...g, id: g.key })), [report, view]);
  type GroupRow = (typeof groups)[number];
  const chosen = groups.find((g) => g.key === group);
  const lines = useMemo(
    () => (report?.tickets ?? []).filter((l) => !group || inGroup(view, group, l)),
    [report, view, group]
  );
  const s = report?.totals;
  const chooseView = (next: View) => {
    setView(next);
    setGroup("");
  };

  const chart = groups.map((g) => ({ key: g.key, label: groupLabel(view, g, trend), value: g.opened, display: String(g.opened) }));

  const groupColumns: ColumnDef<GroupRow>[] = [
    {
      key: "key",
      label: t(VIEWS.find((v) => v.value === view)?.label ?? ""),
      sortable: true,
      sortValueGetter: (g) => (view === "periods" ? g.key : groupLabel(view, g, trend)),
      render: (g) => (
        <button type="button" data-group={g.key} onClick={() => setGroup(g.key === group ? "" : g.key)}
          className={`text-start text-sm hover:underline ${g.key === group ? "font-semibold text-cyan-700" : "text-slate-800"}`}>
          {groupLabel(view, g, trend)}
        </button>
      ),
    },
    { key: "opened", label: t("Tickets"), ...right, render: (g) => <span className="text-sm font-semibold">{g.opened}</span> },
    { key: "resolved", label: t("Resolved"), ...right, render: (g) => <span className="text-sm">{g.resolved}</span> },
    { key: "reopened", label: t("Opened again"), ...right, render: (g) => <span className={`text-sm ${g.reopened ? "text-amber-700" : ""}`}>{g.reopened}</span> },
    {
      key: "medianFirstAnswerHours",
      label: t("First answer"),
      ...right,
      sortValueGetter: (g) => num(g.medianFirstAnswerHours ?? -1),
      render: (g) => <span className="text-sm">{duration(g.medianFirstAnswerHours)}</span>,
    },
    {
      key: "medianResolveHours",
      label: t("Time to resolve"),
      ...right,
      sortValueGetter: (g) => num(g.medianResolveHours ?? -1),
      render: (g) => <span className="text-sm">{duration(g.medianResolveHours)}</span>,
    },
    ...(sla
      ? ([
          { key: "responseMetPercent", label: t("Answered in time"), ...right, sortValueGetter: (g: GroupRow) => num(g.responseMetPercent ?? -1),
            render: (g: GroupRow) => <span className="text-sm">{pct(g.responseMetPercent)}</span> },
          { key: "resolveMetPercent", label: t("Resolved in time"), ...right, sortValueGetter: (g: GroupRow) => num(g.resolveMetPercent ?? -1),
            render: (g: GroupRow) => <span className="text-sm">{pct(g.resolveMetPercent)}</span> },
          { key: "breached", label: t("Late"), ...right,
            render: (g: GroupRow) => <span className={`text-sm ${g.breached ? "font-semibold text-red-600" : ""}`}>{g.breached}</span> },
        ] as ColumnDef<GroupRow>[])
      : []),
  ];

  const ticketColumns: ColumnDef<TicketLine>[] = [
    {
      key: "ticketNumber",
      label: t("Ticket"),
      sortable: true,
      render: (l) => (
        <span className="text-sm">
          <Link to={`/tickets?show=${l.id}`} className="font-semibold text-cyan-700 hover:underline">{l.ticketNumber}</Link>
          <span className="block max-w-[16rem] truncate text-xs text-slate-500" title={l.subject}>{l.subject}</span>
        </span>
      ),
    },
    { key: "openedAt", label: t("Opened"), sortable: true, sortValueGetter: (l) => l.openedAt ?? "",
      render: (l) => (
        <span className="whitespace-nowrap text-sm">
          {formatDate(l.openedAt)}
          <span className="block text-xs text-slate-500">{formatTime(l.openedAt)}</span>
        </span>
      ) },
    { key: "party", label: t("Customer or lead"), sortable: true, render: (l) => <span className="text-sm">{l.party ?? "—"}</span> },
    {
      key: "category",
      label: t("Category"),
      sortable: true,
      render: (l) => (
        <span className="text-sm">
          {word(CATEGORY_LABELS, l.category)}
          <span className="block text-xs text-slate-500">{word(PRIORITY_LABELS, l.priority)} · {word(CHANNEL_LABELS, l.channel)}</span>
        </span>
      ),
    },
    { key: "status", label: t("Status"), sortable: true, render: (l) => <span className={`text-sm ${STATUS_COLORS[l.status] ?? ""}`}>{word(STATUS_LABELS, l.status)}</span> },
    { key: "assignedToName", label: t("Assigned to"), sortable: true, render: (l) => <span className="text-sm">{l.assignedTo ? l.assignedToName || l.assignedTo : t("Unassigned")}</span> },
    { key: "firstAnswerHours", label: t("First answer"), ...right, sortValueGetter: (l) => num(l.firstAnswerHours ?? -1),
      render: (l) => (
        <span className="text-sm">
          {duration(l.firstAnswerHours)}
          {sla && <SlaChip state={l.responseSla} what="Answer" />}
        </span>
      ) },
    {
      key: "resolveHours",
      label: t("Time to resolve"),
      ...right,
      sortValueGetter: (l) => num(l.resolveHours ?? -1),
      render: (l) => (
        <span className="text-sm">
          {duration(l.resolveHours)}
          {sla && <SlaChip state={l.resolveSla} what="Resolve" />}
          {l.reopened > 0 && <span className="block text-xs text-amber-700" data-reopened>{t("Opened again {count}×", { count: String(l.reopened) })}</span>}
        </span>
      ),
    },
  ];

  const exportColumns: ReportColumn<TicketLine>[] = [
    { label: "Ticket", value: (l) => l.ticketNumber },
    { label: "Subject", value: (l) => l.subject },
    { label: "Opened", value: (l) => formatDateTime(l.openedAt ?? undefined) },
    { label: "Customer or lead", value: (l) => l.party ?? "" },
    { label: "Category", value: (l) => word(CATEGORY_LABELS, l.category) },
    { label: "Priority", value: (l) => word(PRIORITY_LABELS, l.priority) },
    { label: "Came in by", value: (l) => word(CHANNEL_LABELS, l.channel) },
    { label: "Status", value: (l) => word(STATUS_LABELS, l.status) },
    { label: "Assigned to", value: (l) => (l.assignedTo ? l.assignedToName || l.assignedTo : t("Unassigned")) },
    { label: "Product", value: (l) => l.productName ?? "" },
    { label: "First answer (hours)", value: (l) => l.firstAnswerHours ?? "", format: "number" },
    { label: "Time to resolve (hours)", value: (l) => l.resolveHours ?? "", format: "number" },
    { label: "Opened again", value: (l) => l.reopened, format: "number" },
    ...(sla
      ? ([
          { label: "Answer in time", value: (l: TicketLine) => (l.responseSla ? word(SLA_LABELS, l.responseSla) : "") },
          { label: "Resolve in time", value: (l: TicketLine) => (l.resolveSla ? word(SLA_LABELS, l.resolveSla) : "") },
        ] as ReportColumn<TicketLine>[])
      : []),
  ];
  const details = [
    ...(owner ? [{ label: "Assigned to", value: owners.find((o) => o.value === owner)?.label ?? owner }] : []),
    ...(chosen ? [{ label: t(VIEWS.find((v) => v.value === view)?.label ?? ""), value: groupLabel(view, chosen, trend) }] : []),
  ];

  return (
    <>
      <PageMeta title={t("Ticket Report")} description="Service tickets opened, answered and resolved" />
      <PageBreadcrumb pageTitle="Ticket Report" />

      <div className="w-full max-w-none space-y-4 py-4" data-ticket-report>
        <FilterBar
          actions={<ExportButtons modules={MODULES} disabled={loading || lines.length === 0}
            report={{ title: "Ticket Report", period, columns: exportColumns, rows: lines, details, compact: true }} />}
        >
          <PeriodPicker value={period} onChange={setPeriod} allowAll />
          <SelectField label="Assigned to" value={owner} options={owners} allLabel="Everyone" onChange={setOwner} />
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-ticket-totals>
          <TotalCard label="Tickets opened" tone="cyan" value={String(s?.opened ?? 0)}
            hint={s ? t("{count} still open", { count: String(s.open) }) + (s.waiting ? ` · ${t("{count} waiting on the customer", { count: String(s.waiting) })}` : "") : undefined} />
          <TotalCard label="Resolved" tone="green" value={String(s?.resolved ?? 0)}
            hint={s && s.opened ? t("{percent} of those opened", { percent: pct((s.resolved * 100) / s.opened) }) : undefined} />
          <TotalCard label="First answer" value={duration(s?.medianFirstAnswerHours)}
            hint={s?.avgFirstAnswerHours != null ? t("Half got it within this · average {time}", { time: duration(s.avgFirstAnswerHours) }) : t("No answers yet")} />
          <TotalCard label="Time to resolve" value={duration(s?.medianResolveHours)}
            hint={s?.avgResolveHours != null ? t("Half were resolved within this · average {time}", { time: duration(s.avgResolveHours) }) : t("None resolved yet")} />
          <TotalCard label="Opened again" tone={s?.reopened ? "red" : "slate"} value={String(s?.reopened ?? 0)} hint={t("Resolved or closed, then back to work")} />
        </div>
        {sla && s && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-ticket-sla>
            <TotalCard label="Answered in time" tone="green" value={pct(s.responseMetPercent)}
              hint={t("{met} on time, {missed} late", { met: String(s.responseMet), missed: String(s.responseBreached) })} />
            <TotalCard label="Resolved in time" tone="green" value={pct(s.resolveMetPercent)}
              hint={t("{met} on time, {missed} late", { met: String(s.resolveMet), missed: String(s.resolveBreached) })} />
            <TotalCard label="Missed a service level" tone="red" value={String(s.breached)} hint={t("Of {count} with a service level", { count: String(s.slaTickets) })} />
          </div>
        )}

        <div className="flex flex-wrap gap-2" role="tablist">
          {VIEWS.map((v) => (
            <button key={v.value} type="button" role="tab" aria-selected={v.value === view} onClick={() => chooseView(v.value)}
              className={`filter-button rounded-full px-4 py-1.5 text-sm font-medium ${v.value === view ? "bg-cyan-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
              {t(v.label)}
            </button>
          ))}
        </div>

        <BarList title={t("Tickets opened")} rows={view === "periods" ? chart : chart.slice(0, 12)} empty={loading ? t("Loading…") : t("Nothing in this period")} />

        {/* A new table for each view, so each starts in its own order (weeks oldest first, groups most tickets first) */}
        <ReusableTable key={view} data={groups} loadError={listError} onRetry={load} columns={groupColumns} pageSize={10} loading={loading}
          defaultSortKey={view === "periods" ? "key" : "opened"} defaultSortOrder={view === "periods" ? "asc" : "desc"}
          emptyState={<p className="py-6 text-center text-sm text-gray-500">{t("Nothing in this period")}</p>} />

        <p className="text-xs text-slate-500">
          {t("A ticket counts in the period it was opened in, with what happened to it since. First answer: the first comment, move or answer to the customer after opening (resolving counts too). Times are calendar hours from opening; the figure shown is the median (half took less), the average is under it. Only the tickets you can see on the tickets page count.")}
          {!sla && ` ${t("Service level figures show once the company has service levels for tickets.")}`}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">{t("Tickets")} ({lines.length})</h2>
          {chosen && (
            <button type="button" onClick={() => setGroup("")} data-group-chip
              className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-medium text-cyan-800 dark:border-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200">
              {t("Only: {what}", { what: groupLabel(view, chosen, trend) })}
              <XMarkIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <ReusableTable data={lines} loadError={listError} onRetry={load} columns={ticketColumns} pageSize={25} loading={loading} defaultSortKey="openedAt" defaultSortOrder="desc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <LifebuoyIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{t("No tickets were opened in this period")}</p>
            </div>
          } />
      </div>
    </>
  );
};

export default TicketReport;
