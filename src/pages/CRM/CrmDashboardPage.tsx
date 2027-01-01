import { useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AlarmClock, BarChart3, CalendarCheck, CalendarClock, Handshake, MapPin, Smartphone, Target, TrendingUp, Trophy, UserPlus, Users, Wallet, type LucideIcon } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import {
  DASH_CARD, DashboardLayout, EmptyState, FigureArrow, FigureCard, ModuleTiles, Panel, countOf, formatMoney, listOf, toneIcon, type DashboardTile,
} from "../Dashboard/dashboardKit";
import { cardPath, isOpenDeal } from "../Dashboard/cardViews";
import { formatDate, formatNumber } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import { canAccessPath } from "../../access/access";

import { t } from "../../i18n/i18n";
import { AlertsPanel, dayFigures, LeadsAndDealsPanel, WorkList } from "./dashboardWork";
import { useMyDay } from "./phone/useMyDay";
import "../../styles/CrmDashboard.css";
// CRM's own dashboard, opened by CRM in the menu and as the Command Center's CRM tab: the person's work for today, then
// the pipeline. Every figure comes from the services; nothing is hard-coded.

interface CrmReport {
  leadConversionRate?: number;
  opportunityStageBreakdown?: Record<string, number>;
  monthlyLeads?: Record<string, number>;
  // In the company's currency, each deal at the latest exchange rate (8.3.3); deals without a rate are left out
  pipelineValue?: number;
  weightedPipelineValue?: number;
  wonValue?: number;
}

interface Deal {
  id: number;
  dealName?: string;
  amount?: number;
  stage?: string;
  status?: string;
}

const STAGE_ORDER = ["PROSPECTING", "QUALIFIED", "NEGOTIATION", "WON", "LOST"];

const money = (value: number) => formatMoney(value);
const STAGE_COLOR: Record<string, string> = { WON: "bg-emerald-500", LOST: "bg-rose-500" };
// Stages still open: the company's colour, stronger the further along
const OPEN_COLORS = ["bg-cyan-300", "bg-cyan-500", "bg-cyan-700", "bg-cyan-900"];
const stageName = (stage: string) => t(stage.charAt(0) + stage.slice(1).toLowerCase().replace(/_/g, " "));

/** A figure tinted by what it means: red late, amber today, green won. No tone: nothing to say. */
const TINT = {
  red: "bg-rose-50 dark:bg-rose-400/10", amber: "bg-amber-50 dark:bg-amber-400/10", cyan: "bg-cyan-50 dark:bg-cyan-400/10", emerald: "bg-emerald-50 dark:bg-emerald-400/10",
};
function Figure({ label, value, hint, icon: Icon, tone, loading, to }: {
  label: string; value: string; hint: string; icon: LucideIcon; tone: keyof typeof TINT | null; loading: boolean;
  /** The page with what the figure counts. */
  to: string;
}) {
  return (
    // The tint is on a layer of its own: PageLook.css paints every dashboard card itself white
    <FigureCard to={to} className={`block min-w-0 overflow-hidden ${DASH_CARD}`}>
      <div className={`crm-figure flex h-full items-start gap-3 px-4 py-3 ${tone ? TINT[tone] : ""}`}>
        <div className="min-w-0 flex-1 [container-type:inline-size]">
          <p className="truncate text-xs font-semibold text-slate-600 dark:text-gray-300">{label}</p>
          <p className="mt-0.5 truncate text-[clamp(15px,16cqi,22px)] font-bold leading-tight tabular-nums text-slate-900 dark:text-white">
            {loading ? <span className="inline-block h-6 w-20 animate-pulse rounded bg-slate-200/80 align-middle dark:bg-[#3a3a3a]" /> : value}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-gray-300" title={hint}>{loading ? "\u00a0" : hint}</p>
        </div>
        <div className="flex flex-none flex-col items-center gap-1">
          <span className={`hidden h-9 w-9 place-items-center rounded-xl sm:grid ${toneIcon(tone ?? "blue")}`}><Icon className="h-[18px] w-[18px]" /></span>
          <FigureArrow />
        </div>
      </div>
    </FigureCard>
  );
}

export default function CrmDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string[]>([]);
  const [report, setReport] = useState<CrmReport>({});
  const [customers, setCustomers] = useState(0);
  const [leads, setLeads] = useState(0);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [tasks, setTasks] = useState(0);
  const [visits, setVisits] = useState(0);
  const my = useMyDay("/crm_dashboard");
  // My earnings (8.6.7): a quick link for people whose login is a sales person's; quietly left out otherwise
  const [salesPerson, setSalesPerson] = useState(false);
  const { access } = useContext(AuthContext);
  const mayEarn = canAccessPath(access, "/my-earnings");
  // Opportunities from operations (8.7.4) waiting for a decision; left out while the company has them switched off
  const [operations, setOperations] = useState<{ enabled: boolean; waiting: number; foundToday: number; value: number | null } | null>(null);
  const seesOperations = canAccessPath(access, "/operations-opportunities");

  useEffect(() => {
    if (seesOperations) {
      axios.get("/v1/api/crm/operation-signals/summary", { quiet: true } as object).then((res) => setOperations(res.data ?? null)).catch(() => setOperations(null));
    }
  }, [seesOperations]);

  useEffect(() => {
    if (mayEarn) {
      axios.get<{ linked?: boolean }>("/v1/api/invoice/my-earnings", { quiet: true } as object)
        .then((res) => setSalesPerson(Boolean(res.data?.linked))).catch(() => setSalesPerson(false));
    }
  }, [mayEarn]);

  useEffect(() => {
    const sources = [
      ["reports", axios.get("/v1/api/crm/reports").then((res) => res.data)],
      ["customers", countOf("/v1/api/common/customers")],
      ["leads", countOf("/v1/api/crm/leads")],
      ["deals", axios.get("/v1/api/crm/deals").then((res) => res.data)],
      ["activities", countOf("/v1/api/crm/activities")],
      ["visits", countOf("/v1/api/crm/visits")],
    ] as const;
    Promise.allSettled(sources.map(([, request]) => request)).then((results) => {
      const errors: string[] = [];
      results.forEach((result, index) => {
        const name = sources[index][0];
        if (result.status === "rejected") {
          errors.push(name);
          return;
        }
        const data = result.value;
        if (name === "reports") setReport(data ?? {});
        if (name === "customers") setCustomers(Number(data));
        if (name === "leads") setLeads(Number(data));
        if (name === "deals") setDeals(listOf<Deal>(data));
        if (name === "activities") setTasks(Number(data));
        if (name === "visits") setVisits(Number(data));
      });
      setFailed(errors);
      setLoading(false);
    });
  }, []);

  // Same rule as the CRM report: open = not won, lost or cancelled. Money comes from the report, which converts each
  // deal to the company's currency (adding the deals' own amounts would mix currencies)
  const openDeals = deals.filter(isOpenDeal);
  const pipelineValue = Number(report.pipelineValue ?? 0);
  const weightedValue = Number(report.weightedPipelineValue ?? 0);
  const wonValue = Number(report.wonValue ?? 0);
  const figures = dayFigures(my);
  // Nothing to count without a company, or when the day couldn't be read
  const noDay = !my.day;

  const stages = useMemo(() => {
    const breakdown = report.opportunityStageBreakdown ?? {};
    const keys = [...STAGE_ORDER.filter((s) => s in breakdown), ...Object.keys(breakdown).filter((s) => !STAGE_ORDER.includes(s))];
    let open = 0;
    return keys.map((stage) => ({ stage, count: breakdown[stage] ?? 0, color: STAGE_COLOR[stage] ?? OPEN_COLORS[Math.min(open++, OPEN_COLORS.length - 1)] }));
  }, [report]);

  const mostInStage = Math.max(1, ...stages.map((s) => s.count));

  const monthly = useMemo(() => {
    const entries = Object.entries(report.monthlyLeads ?? {});
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return entries.map(([month, count]) => ({ month, count, pct: (count / max) * 100 }));
  }, [report]);

  // One colour per card, as on the other dashboards' quick links
  const tiles: DashboardTile[] = [
    { name: "Customers", count: failed.includes("customers") ? null : customers, route: "/customer-management", icon: Users, tone: "blue" },
    { name: "Leads", count: failed.includes("leads") ? null : leads, route: "/leads", icon: UserPlus, tone: "amber" },
    { name: "Deals", count: failed.includes("deals") ? null : deals.length, route: "/opportunities", icon: Handshake, tone: "emerald" },
    { name: "Tasks", count: failed.includes("activities") ? null : tasks, route: "/activities", icon: CalendarCheck, tone: "purple" },
    { name: "Visits", count: failed.includes("visits") ? null : visits, route: "/crm-visits", icon: MapPin, tone: "pink" },
    { name: "CRM Reports", route: "/crm-reports", icon: BarChart3, tone: "indigo" },
    { name: "My day", route: "/crm-phone", icon: Smartphone, tone: "teal" },
    ...(salesPerson ? [{ name: "My earnings", route: "/my-earnings", icon: Wallet, tone: "orange" } as DashboardTile] : []),
  ];
  const links = tiles.filter((tile) => canAccessPath(access, tile.route));

  return (
    <>
      <PageMeta title={t("CRM Dashboard")} description="Live overview of customers, leads, deals and activities" />
      <PageBreadcrumb pageTitle="CRM Dashboard" />

      <DashboardLayout
        failed={failed}
        links={<ModuleTiles tiles={links} loading={loading} />}
        panelClass="lg:grid-cols-3 dash-body--crm"
        kpis={
          <>
            <Figure to="/crm-phone" label={t("Late")} value={noDay ? "—" : figures.late} icon={AlarmClock} tone={figures.anyLate ? "red" : null} loading={my.loading && noDay}
              hint={noDay ? "" : figures.oldest ? t("Oldest from {date}", { date: formatDate(figures.oldest) }) : figures.anyLate ? "" : t("Nothing is late.")} />
            <Figure to="/crm-phone" label={t("Due today")} value={noDay ? "—" : formatNumber(figures.tasksToday + figures.visitsToday)} icon={CalendarClock}
              tone={figures.tasksToday + figures.visitsToday > 0 ? "amber" : null} loading={my.loading && noDay}
              hint={noDay ? "" : t("Tasks: {tasks} · Visits: {visits}", { tasks: figures.tasksToday, visits: figures.visitsToday })} />
            <Figure to={cardPath("deals-open")} label={t("Pipeline value")} value={failed.includes("reports") ? "—" : money(pipelineValue)} icon={Target} tone="cyan" loading={loading}
              hint={t("{count} open deal(s) · weighted {value}", { count: openDeals.length, value: money(weightedValue) })} />
            <Figure to={cardPath("deals-won")} label={t("Won value")} value={failed.includes("reports") ? "—" : money(wonValue)} icon={Trophy} tone="emerald" loading={loading}
              hint={t("{count} deal(s) won", { count: deals.filter((d) => d.stage === "WON").length })} />
          </>
        }
      >
        <WorkList my={my} className="lg:row-span-2" />

        <Panel title={t("Deal pipeline by stage")} subtitle={t("Deals in each stage")} icon={Handshake}>
          {stages.every((s) => !s.count) ? (
            <EmptyState loading={loading} height={120}>{t("No deals yet.")}</EmptyState>
          ) : (
            <ul className="crm-stages">
              {stages.map((s) => (
                <li key={s.stage} className="grid grid-cols-[5.5rem_minmax(0,1fr)_1.75rem] items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
                  <span className="truncate" title={stageName(s.stage)}>{stageName(s.stage)}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-[#3a3a3a]" aria-hidden="true">
                    <span className={`block h-full rounded-full ${s.color}`} style={{ width: `${(s.count / mostInStage) * 100}%` }} />
                  </span>
                  <span className="text-end font-bold tabular-nums text-slate-900 dark:text-white">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t("New leads per month")} subtitle={`${t("Lead conversion")}: ${(report.leadConversionRate ?? 0).toFixed(1)}%`} icon={TrendingUp} iconClass="text-emerald-500">
          {monthly.length === 0 ? (
            <EmptyState loading={loading}>{t("No leads yet.")}</EmptyState>
          ) : (
            <div className="dash-chart flex h-[160px] items-end gap-2">
              {monthly.map((m) => (
                <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end" title={`${m.month}: ${m.count}`}>
                  <span className="mb-1 text-[10px] text-gray-500">{m.count}</span>
                  <div className="flex min-h-0 w-full flex-1 items-end"><div className="w-full rounded-t bg-[rgb(var(--brand-300,77_208_225))]" style={{ height: `${Math.max(m.pct, 2)}%` }} /></div>
                  <span className="mt-1 truncate text-[10px] text-gray-500">{m.month.slice(0, 3)}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <AlertsPanel my={my} operations={operations?.enabled && operations.waiting > 0
          ? { waiting: operations.waiting, foundToday: operations.foundToday, value: operations.value ? money(operations.value) : null } : null} />
        <LeadsAndDealsPanel my={my} />
      </DashboardLayout>
    </>
  );
}