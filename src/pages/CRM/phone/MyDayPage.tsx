import { type ReactNode, useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import {
  AlarmClock, CalendarCheck, CalendarClock, CheckSquare, Handshake, ListTodo, MapPin, RefreshCw, Smartphone, Target, UserPlus, Users, Wallet, Zap,
  type LucideIcon,
} from "lucide-react";
import { ADD_BUTTON_COLORS } from "../../../components/common/AddButton";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import PageMeta from "../../../components/common/PageMeta";
import { Notice } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
import { canAccessPath, hasPermission, pageDenied } from "../../../access/access";
import { formatDate, formatDateTime, formatNumber, formatTime, weekdayName } from "../../../company/format";
import { addressesOf, canSeeConsent, useBlocked } from "../../../consent/consentApi";
import PhoneNotifications, { canTurnOnPush, usePush } from "../../../pwa/PhoneNotifications";
import { t } from "../../../i18n/i18n";
import VisitDayPlan from "../../../smartchecks/VisitDayPlan";
import { cardPath } from "../../Dashboard/cardViews";
import { DASH_CARD, DASH_TITLE, DashboardLayout, EmptyState, KpiCard, ModuleTiles, Panel, type DashboardTile } from "../../Dashboard/dashboardKit";
import { TOOL_BUTTON } from "../../Payroll/hrmsUi";
import { FirstSteps, useDoTheseFirst } from "../DoTheseFirst";
import { BriefButton } from "../BriefButton";
import { AlertsPanel, Badge, dayFigures, LeadsAndDealsPanel } from "../dashboardWork";
import { nt } from "../noteText";
import CallLink from "./CallLink";
import TaskNote from "./TaskNote";
import { type DayTask, TASK_TYPES, useMyDay, VISIT_STATUS } from "./useMyDay";
import "../../../styles/MyDay.css";
import LoadProblem from "../../../components/common/LoadProblem";

// CRM → My day (backlog 8.6.3 step 2): a sales person's day, on the phone and at the desk — today's visits, tasks due or
// late, new leads, deals about to close and what is new under the bell. Only their own. The cards are the dashboards'
// (dashboardKit); their places on a wide screen and their order on a phone are in styles/MyDay.css.

// "Not now" to notifications is asked again on this device after a month
const ASKED = "mytrade.push.asked";
const ASK_AGAIN_MS = 30 * 24 * 3600 * 1000;

const LINKS: DashboardTile[] = [
  // Same colour per page as the CRM dashboard's cards
  { route: "/crm-visits", name: "Visits", icon: MapPin, tone: "pink" }, { route: "/activities", name: "Tasks", icon: ListTodo, tone: "purple" },
  { route: "/leads", name: "Leads", icon: Target, tone: "amber" }, { route: "/opportunities", name: "Deals", icon: Handshake, tone: "emerald" },
  { route: "/customer-management", name: "Customers", icon: Users, tone: "blue" }, { route: "/sales-rep", name: "Rep Mode", icon: Smartphone, tone: "teal" },
  { route: "/approvals", name: "Approvals", icon: CheckSquare, tone: "indigo" }, { route: "/my-earnings", name: "My earnings", icon: Wallet, tone: "orange" },
];

const askedLately = () => {
  try {
    return Date.now() - Number(localStorage.getItem(ASKED) || 0) < ASK_AGAIN_MS;
  } catch {
    return true;
  }
};

const greeting = (hour = new Date().getHours()) => t(hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

const LIST = "divide-y divide-slate-100 dark:divide-gray-800";
const NAME = "block text-sm font-semibold text-slate-800 dark:text-gray-50";
const SMALL = "block text-xs text-slate-500 dark:text-gray-400";
// One line of what people typed, with dir="auto": cut at its own end, English on an Arabic screen too
const TYPED = "block truncate [text-align:left] rtl:[text-align:right]";
// In place of SMALL, not added to it: its grey would win over the red
const LATE = "block text-xs font-semibold text-rose-600 dark:text-rose-400";
const MORE = "mt-auto block py-2.5 text-sm font-semibold text-cyan-700 hover:underline dark:text-cyan-400";
const BUTTON = `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${ADD_BUTTON_COLORS}`;

/** An empty card says so in its middle, with what can be done about it. */
const Nothing = ({ icon: Icon, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
    <span className="grid h-12 w-12 place-items-center rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300"><Icon className="h-6 w-6" aria-hidden="true" /></span>
    <p className="text-sm text-slate-600 dark:text-gray-300">{children}</p>
    {action}
  </div>
);

export default function MyDayPage() {
  const { access, user } = useContext(AuthContext);
  const my = useMyDay("/crm-phone");
  const { tenant, day, failed, loading, alerts, done, saving, mayFinish, canNote, load, loadAlerts, finish } = my;
  const [noting, setNoting] = useState<DayTask | null>(null);
  const [noted, setNoted] = useState<Set<number>>(new Set());
  const [asked, setAsked] = useState(askedLately);
  const push = usePush(!!tenant);
  // After the day itself, and again with it
  const first = useDoTheseFirst(day);

  const phones = useMemo(() => addressesOf([], [...(day?.tasks.rows ?? []), ...(first?.rows ?? [])].map((r) => r.phone)), [day, first]);
  const nothing = useBlocked(phones, canSeeConsent(access));

  const notNow = () => {
    try {
      localStorage.setItem(ASKED, String(Date.now()));
    } catch {
      // Asked again next time
    }
    setAsked(true);
  };

  const offer = !asked && canTurnOnPush(push);
  const links = LINKS.filter((link) => canAccessPath(access, link.route));
  const openTasks = (day?.tasks.total ?? 0) - done.size;
  const moreTasks = (day?.tasks.total ?? 0) - (day?.tasks.rows.length ?? 0);
  const seesVisits = canAccessPath(access, "/crm-visits");
  const figures = dayFigures(my);
  const dueToday = figures.tasksToday + figures.visitsToday;
  const newLead = day?.newLeads.rows[0], nextDeal = day?.deals.rows[0];
  const waiting = !day && !failed;
  const figure = (value: ReactNode) => (day ? value : "—");
  const notifications = (
    <PhoneNotifications push={push} className={`${DASH_CARD} p-4`} titleClass={DASH_TITLE} buttonClass={`${BUTTON} max-sm:w-full max-sm:justify-center max-sm:py-3`} />
  );

  return (
    <>
      <PageMeta title={t("My day")} description="Today's visits, tasks, new leads and deals" />
      <PageBreadcrumb
        pageTitle="My day"
        actions={(
          <button type="button" className={TOOL_BUTTON} title={t("Refresh")} disabled={loading || !tenant} onClick={() => { void load(); loadAlerts(); }}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> <span className="max-sm:sr-only">{t("Refresh")}</span>
          </button>
        )}
      />
      {!tenant ? (
        <Notice tone="slate">{t("Choose a company first.")}</Notice>
      ) : (
        <DashboardLayout
          panelClass="md:grid-cols-2 dash-body--day"
          links={(
            <>
              {/* Not a header element: a phone browser reads it as the page's banner */}
              <div className="flex flex-none flex-wrap items-baseline gap-x-3 px-1" data-my-day>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("{greeting}, {name}", { greeting: greeting(), name: user?.fullName || user?.username || t("there") })}</h2>
                {day && <p className="text-sm text-slate-600 dark:text-gray-300">{weekdayName(new Date(`${day.today}T00:00:00`), "long")} · {formatDate(day.today)}</p>}
              </div>
              {failed && day && (
                <Notice tone="red">
                  {t("Your day couldn't be read.")} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button>
                </Notice>
              )}
              {offer && (
                <div className="flex-none" data-push-offer>
                  {notifications}
                  <button type="button" onClick={notNow} className="px-4 py-2.5 text-sm font-semibold text-slate-600 hover:underline dark:text-gray-300 max-lg:w-full">{t("Not now")}</button>
                </div>
              )}
              <ModuleTiles tiles={links} loading={false} />
            </>
          )}
          kpis={(
            <>
              <KpiCard to="#day-tasks" label="Late" value={figure(figures.late)} icon={AlarmClock} tone={figures.anyLate ? "red" : day ? "emerald" : "cyan"} loading={waiting}
                hint={day && (figures.oldest ? <>{t("Oldest from {date}", { date: formatDate(figures.oldest) })}</> : figures.anyLate ? "" : "Nothing is late.")} />
              <KpiCard to={figures.tasksToday || !figures.visitsToday ? "#day-tasks" : "#day-visits"} label="Due today" value={figure(formatNumber(dueToday))} icon={CalendarClock} tone="amber" loading={waiting}
                hint={day && <>{t("Tasks: {tasks} · Visits: {visits}", { tasks: figures.tasksToday, visits: figures.visitsToday })}</>} />
              <KpiCard to={cardPath("my-leads-new")} label="New leads" value={figure(formatNumber(day?.newLeads.total ?? 0))} icon={UserPlus} tone="cyan" loading={waiting}
                hint={day && (newLead ? <span dir="auto" className={TYPED}>{[newLead.name, newLead.company].filter(Boolean).join(" · ")}</span> : "No new leads.")} />
              <KpiCard to={cardPath("my-deals-closing")} label="Closing soon" value={figure(formatNumber(day?.deals.total ?? 0))} icon={Handshake} tone={day?.deals.rows.some((d) => d.late) ? "red" : "cyan"} loading={waiting}
                hint={day && (nextDeal ? <span dir="auto" className={TYPED}>{nextDeal.name} · {formatDate(nextDeal.closes)}</span> : "No deals are about to close.")} />
            </>
          )}
        >
          {failed && !day ? (
            <section className="day-failed"><LoadProblem message="Your day couldn't be read." onRetry={load} card /></section>
          ) : (
            <>
              <Panel id="day-visits" title="Today's visits" icon={MapPin} className="day-visits" bodyClass="flex flex-col px-4 py-1"
                action={!!day?.visits.length && <Badge look="plain">{day.visits.length}</Badge>}>
                {!day && <EmptyState loading height={120}>{null}</EmptyState>}
                {day?.visits.length === 0 && (
                  <Nothing icon={MapPin} action={seesVisits && <Link to="/crm-visits" className={BUTTON}>{t("Plan a visit")}</Link>}>{t("No visits planned for today.")}</Nothing>
                )}
                {!!day?.visits.length && (
                  <ul className={LIST}>
                    {day.visits.map(({ visit, status }) => {
                      const look = VISIT_STATUS[status] ?? VISIT_STATUS.PLANNED;
                      return (
                        <li key={visit.id} className="flex items-center gap-2">
                          <Link to={`/crm-visits?day=${visit.plannedDate}`} className="group flex min-w-0 flex-1 items-center gap-3 py-2.5" data-day-visit={status}>
                            <span className="grid h-10 w-[4.25rem] shrink-0 place-items-center rounded-lg bg-[var(--page-wash)] px-1 text-center text-xs font-bold leading-tight text-[var(--page-head)]">
                              {visit.plannedTime ? formatTime(visit.plannedTime) : t("Any time")}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span dir="auto" className={`${NAME} ${TYPED} group-hover:underline`}>{visit.partyName}</span>
                              <span className="mt-0.5 flex items-center gap-2">
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${look.tone}`}>{t(look.label)}</span>
                                {visit.purpose && <span dir="auto" className={`${SMALL} truncate`} title={visit.purpose}>{visit.purpose}</span>}
                              </span>
                              {visit.plannedDate < day.today && <span className={LATE}>{t("Still checked in since {date}", { date: formatDate(visit.plannedDate) })}</span>}
                            </span>
                          </Link>
                          {(status === "PLANNED" || status === "CHECKED_IN") && <BriefButton kind={visit.partyType === "LEAD" ? "leads" : "customers"} id={visit.partyId} variant="round" />}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {day && (
                  <VisitDayPlan className="mt-2 border-t border-[var(--page-line)] py-3" canPlan={hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/crm-visits", "CREATE")} onPlanned={() => void load()} />
                )}
                {!!day?.visits.length && seesVisits && <Link to="/crm-visits" className={MORE}>{t("Open visits")}</Link>}
              </Panel>

              {day && first && (
                <Panel title="Do these first" icon={Zap} className="day-first" bodyClass="px-4 pb-2 pt-0" action={first.total > 0 && <Badge look="plain">{first.total}</Badge>}>
                  <FirstSteps first={first} call={(row) => <CallLink phone={row.phone} blocked={nothing("CALL", row.phone)} />} />
                </Panel>
              )}

              <Panel id="day-tasks" title="Tasks due today or late" icon={ListTodo} className={first ? "day-tasks day-tasks--below" : "day-tasks"} bodyClass="flex flex-col px-4 py-1"
                action={openTasks > 0 && <Badge look="plain">{openTasks}</Badge>}>
                {!day && <EmptyState loading height={120}>{null}</EmptyState>}
                {day?.tasks.rows.length === 0 && <Nothing icon={CalendarCheck}>{t("Nothing due today.")}</Nothing>}
                {!!day?.tasks.rows.length && (
                  <ul className={LIST}>
                    {day.tasks.rows.map((task) => {
                      const finished = done.has(task.id);
                      const text = (
                        <>
                          <span className={finished ? `${NAME} !font-medium !text-slate-400 line-through` : NAME}><bdi>{task.title}</bdi></span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2">
                            {finished ? <Badge look="done">{t("Done")}</Badge> : <Badge look={task.late ? "late" : "today"}>{task.late ? t("Late") : formatTime(task.due)}</Badge>}
                            {task.late && <span className={finished ? SMALL : LATE}>{formatDateTime(task.due)}</span>}
                            <span className={SMALL}>
                              {[t(TASK_TYPES[task.type ?? "TASK"] ?? "Task"), task.about, task.priority === "HIGH" && t("High priority")].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          {finished && noted.has(task.id) && <span className={SMALL}>{nt("Note added")}</span>}
                          {finished && canNote && task.brief && !noted.has(task.id) && (
                            <button type="button" onClick={() => setNoting(task)} data-add-note
                              className="mt-1 rounded-lg border border-cyan-600 px-3 py-1.5 text-sm font-semibold text-cyan-700 dark:text-cyan-300">{nt("Add a note")}</button>
                          )}
                        </>
                      );
                      return (
                        <li key={task.id} className="flex items-center gap-2 py-2.5" data-day-task={finished ? "done" : task.late ? "late" : "due"}>
                          {mayFinish && (
                            <button type="button" disabled={saving === task.id} onClick={() => void finish(task, !finished)} aria-pressed={finished}
                              aria-label={`${finished ? t("Not done after all") : t("Mark as done")}: ${task.title}`} title={finished ? t("Not done after all") : t("Mark as done")}
                              className={`-ms-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-50 ${finished ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 hover:text-emerald-600 dark:text-gray-500 dark:hover:text-emerald-400"}`}>
                              <CheckCircleIcon className="h-7 w-7" />
                            </button>
                          )}
                          {task.link && !finished ? <Link to={task.link} className="min-w-0 flex-1 hover:underline">{text}</Link> : <span className="min-w-0 flex-1">{text}</span>}
                          {task.brief && !finished && <BriefButton kind={task.brief.kind} id={task.brief.id} variant="round" />}
                          {finished
                            ? <button type="button" disabled={saving === task.id} onClick={() => void finish(task, false)} className="shrink-0 px-2 py-2 text-sm font-semibold text-cyan-700 hover:underline dark:text-cyan-400">{t("Undo")}</button>
                            : <CallLink phone={task.phone} blocked={nothing("CALL", task.phone)} />}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {moreTasks > 0 && <Link to="/activities" className={MORE}>{t("{count} more", { count: moreTasks })}</Link>}
              </Panel>
            </>
          )}

          <AlertsPanel my={my} operations={null} className={alerts.items.length > 0 ? "day-alerts day-alerts--new" : "day-alerts"} />
          {!(failed && !day) && <LeadsAndDealsPanel my={my} className="day-deals" />}
          {!offer && notifications}
        </DashboardLayout>
      )}
      {noting && <TaskNote task={noting} onSaved={() => setNoted((ids) => new Set(ids).add(noting.id))} onClose={() => setNoting(null)} />}
    </>
  );
}
