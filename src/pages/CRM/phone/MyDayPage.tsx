<<<<<<< Updated upstream
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios, { AxiosRequestConfig } from "axios";
import { ArrowPathIcon, CheckCircleIcon, ChevronLeftIcon, ChevronRightIcon, PhoneIcon } from "@heroicons/react/24/outline";
=======
import { type ReactNode, useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import {
  AlarmClock, CalendarCheck, CalendarClock, CheckSquare, CloudOff, Handshake, ListTodo, MapPin, RefreshCw, Smartphone, Target, UserPlus, Users, Wallet, Zap,
  type LucideIcon,
} from "lucide-react";
import { ADD_BUTTON_COLORS } from "../../../components/common/AddButton";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
>>>>>>> Stashed changes
import PageMeta from "../../../components/common/PageMeta";
import { Notice } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
<<<<<<< Updated upstream
import { canAccessPath, getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { formatDate, formatDateTime, formatMoney, formatTime } from "../../../company/format";
import { InboxItem, NOTIFICATIONS_CHANGED, notificationsApi } from "../../../notifications/notificationsApi";
import { NothingAtAll } from "../../../consent/ContactConsent";
=======
import { canAccessPath, hasPermission, pageDenied } from "../../../access/access";
import { formatDate, formatDateTime, formatNumber, formatTime, weekdayName } from "../../../company/format";
>>>>>>> Stashed changes
import { addressesOf, canSeeConsent, useBlocked } from "../../../consent/consentApi";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../../utils/apiError";
import { phoneDigits } from "../../Sales/rep/repApi";
import PhoneNotifications, { canTurnOnPush, usePush } from "../../../pwa/PhoneNotifications";
import { t } from "../../../i18n/i18n";
import VisitDayPlan from "../../../smartchecks/VisitDayPlan";
import { DASH_CARD, DASH_TITLE, DashboardLayout, EmptyState, KpiCard, ModuleTiles, Panel, type DashboardTile } from "../../Dashboard/dashboardKit";
import { TOOL_BUTTON } from "../../Payroll/hrmsUi";
import { FirstSteps, useDoTheseFirst } from "../DoTheseFirst";
import { BriefButton } from "../BriefButton";
<<<<<<< Updated upstream
import { notesOn, nt } from "../noteText";
import TaskNote from "./TaskNote";
=======
import { AlertsPanel, Badge, dayFigures, LeadsAndDealsPanel } from "../dashboardWork";
import { nt } from "../noteText";
import CallLink from "./CallLink";
import TaskNote from "./TaskNote";
import { type DayTask, TASK_TYPES, useMyDay, VISIT_STATUS } from "./useMyDay";
import "../../../styles/MyDay.css";
>>>>>>> Stashed changes

// CRM → My day (backlog 8.6.3 step 2): a sales person's day, on the phone and at the desk — today's visits, tasks due or
// late, new leads, deals about to close and what is new under the bell. Only their own. The cards are the dashboards'
// (dashboardKit); their places on a wide screen and their order on a phone are in styles/MyDay.css.

interface Some<T> { rows: T[]; total: number }
interface DayVisit {
  visit: { id: number; partyId: number; partyName?: string | null; partyType: string; plannedDate: string; plannedTime?: string | null; purpose?: string | null };
  status: string;
}
interface DayTask {
  id: number; title: string; type?: string | null; priority?: string | null; due?: string | null; late: boolean;
  about?: string | null; phone?: string | null; link?: string | null; brief?: { kind: "customers" | "leads"; id: number } | null;
  contactId?: number | null;
}
interface DayLead { id: number; name: string; company?: string | null; phone?: string | null; interest?: string | null; source?: string | null; added?: string | null }
interface DayDeal { id: number; name: string; with?: string | null; amount?: number | null; currency?: string | null; closes: string; late: boolean }
interface Day { today: string; visits: DayVisit[]; tasks: Some<DayTask>; newLeads: Some<DayLead>; deals: Some<DayDeal> }

const QUIET = { quiet: true } as AxiosRequestConfig;
const ALERTS = 5;
// "Not now" to notifications is asked again on this device after a month
const ASKED = "mytrade.push.asked";
const ASK_AGAIN_MS = 30 * 24 * 3600 * 1000;

<<<<<<< Updated upstream
const TYPES: Record<string, string> = { CALL: "Call", MEETING: "Meeting", EMAIL: "Email", TASK: "Task" };
const VISIT_STATUS: Record<string, { label: string; tone: string }> = {
  PLANNED: { label: "Planned", tone: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-200" },
  CHECKED_IN: { label: "Checked in", tone: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200" },
  DONE: { label: "Done", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  CANCELLED: { label: "Cancelled", tone: "bg-slate-100 text-slate-500 line-through dark:bg-white/5 dark:text-gray-400" },
  MISSED: { label: "Missed", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
};
const LINKS: [string, string][] = [
  ["/crm-visits", "Visits"], ["/activities", "Tasks"], ["/leads", "Leads"], ["/opportunities", "Deals"],
  ["/customer-management", "Customers"], ["/sales-rep", "Rep Mode"], ["/approvals", "Approvals"], ["/my-earnings", "My earnings"],
=======
const LINKS: DashboardTile[] = [
  { route: "/crm-visits", name: "Visits", icon: MapPin, tone: "cyan" }, { route: "/activities", name: "Tasks", icon: ListTodo, tone: "cyan" },
  { route: "/leads", name: "Leads", icon: Target, tone: "cyan" }, { route: "/opportunities", name: "Deals", icon: Handshake, tone: "cyan" },
  { route: "/customer-management", name: "Customers", icon: Users, tone: "cyan" }, { route: "/sales-rep", name: "Rep Mode", icon: Smartphone, tone: "cyan" },
  { route: "/approvals", name: "Approvals", icon: CheckSquare, tone: "cyan" }, { route: "/my-earnings", name: "My earnings", icon: Wallet, tone: "cyan" },
>>>>>>> Stashed changes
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

function CallLink({ phone, blocked }: { phone?: string | null; blocked: boolean }) {
  const digits = phoneDigits(phone);
  if (!digits) return null;
  if (blocked) return <NothingAtAll calls />;
  return (
    <a href={`tel:${digits}`} aria-label={t("Call {name}", { name: phone ?? "" })} data-call
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
      <PhoneIcon className="h-5 w-5" />
    </a>
  );
}

export default function MyDayPage() {
<<<<<<< Updated upstream
  const { access, user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const tenant = access.superAdmin ? getSelectedTenant() : access.tenantId;
  const mayFinish = hasPermission(access, "CRM:UPDATE") && !pageDenied(access, "/activities", "UPDATE") && !pageDenied(access, "/crm-phone", "UPDATE");

  const [day, setDay] = useState<Day | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alerts, setAlerts] = useState<{ items: InboxItem[]; unread: number }>({ items: [], unread: 0 });
  // Marked done here: they stay in place, with a way back, until the page loads again
  const [done, setDone] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState<number | null>(null);
  // A note on a call or meeting just marked done (smart check crm.call-notes); asked when the first one is
  const mayNote = hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/communication-history", "CREATE") && !pageDenied(access, "/crm-phone", "CREATE");
  const [notes, setNotes] = useState(false);
=======
  const { access, user } = useContext(AuthContext);
  const my = useMyDay("/crm-phone");
  const { tenant, day, failed, loading, alerts, done, saving, mayFinish, canNote, load, loadAlerts, finish } = my;
>>>>>>> Stashed changes
  const [noting, setNoting] = useState<DayTask | null>(null);
  const [noted, setNoted] = useState<Set<number>>(new Set());
  const [asked, setAsked] = useState(askedLately);
  const push = usePush(!!tenant);
  // After the day itself, and again with it
  const first = useDoTheseFirst(day);

<<<<<<< Updated upstream
  const loadAlerts = useCallback(() => {
    // The bell's service being away doesn't take the day away
    Promise.all([notificationsApi.inbox(true, ALERTS), notificationsApi.unreadCount()])
      .then(([items, unread]) => setAlerts({ items, unread }), () => undefined);
  }, []);
  const loadedAt = useRef(0);
  const load = useCallback(async () => {
    loadedAt.current = Date.now();
    setLoading(true);
    try {
      setDay((await axios.get<Day>("/v1/api/crm/my-day")).data);
      setDone(new Set());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!tenant) return undefined;
    void load();
    loadAlerts();
    // An installed app stays open in the background for days
    const back = () => {
      if (document.visibilityState !== "visible" || Date.now() - loadedAt.current < 60_000) return;
      void load();
      loadAlerts();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener(NOTIFICATIONS_CHANGED, loadAlerts);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener(NOTIFICATIONS_CHANGED, loadAlerts);
    };
  }, [tenant, load, loadAlerts]);

  const phones = useMemo(() => addressesOf([], [...(day?.tasks.rows ?? []), ...(day?.newLeads.rows ?? []), ...(first?.rows ?? [])].map((r) => r.phone)), [day, first]);
=======
  const phones = useMemo(() => addressesOf([], [...(day?.tasks.rows ?? []), ...(first?.rows ?? [])].map((r) => r.phone)), [day, first]);
>>>>>>> Stashed changes
  const nothing = useBlocked(phones, canSeeConsent(access));

  const finish = async (task: DayTask, isDone: boolean) => {
    setSaving(task.id);
    try {
      await axios.put(`/v1/api/crm/activities/${task.id}/done?done=${isDone}`, null, QUIET);
      setDone((ids) => {
        const next = new Set(ids);
        if (isDone) next.add(task.id);
        else next.delete(task.id);
        return next;
      });
      if (isDone && task.brief && mayNote && !notes) void notesOn().then(setNotes);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The task couldn't be saved")));
    } finally {
      setSaving(null);
    }
  };
  const openAlert = (item: InboxItem) => {
    notificationsApi.markRead(item.id).catch(() => undefined);
    if (item.link?.startsWith("/")) navigate(item.link);
  };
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
              <KpiCard label="Late" value={figure(figures.late)} icon={AlarmClock} tone={figures.anyLate ? "red" : day ? "emerald" : "cyan"} loading={waiting}
                hint={day && (figures.oldest ? <>{t("Oldest from {date}", { date: formatDate(figures.oldest) })}</> : figures.anyLate ? "" : "Nothing is late.")} />
              <KpiCard label="Due today" value={figure(formatNumber(dueToday))} icon={CalendarClock} tone="amber" loading={waiting}
                hint={day && <>{t("Tasks: {tasks} · Visits: {visits}", { tasks: figures.tasksToday, visits: figures.visitsToday })}</>} />
              <KpiCard label="New leads" value={figure(formatNumber(day?.newLeads.total ?? 0))} icon={UserPlus} tone="cyan" loading={waiting}
                hint={day && (newLead ? <span dir="auto" className={TYPED}>{[newLead.name, newLead.company].filter(Boolean).join(" · ")}</span> : "No new leads.")} />
              <KpiCard label="Closing soon" value={figure(formatNumber(day?.deals.total ?? 0))} icon={Handshake} tone={day?.deals.rows.some((d) => d.late) ? "red" : "cyan"} loading={waiting}
                hint={day && (nextDeal ? <span dir="auto" className={TYPED}>{nextDeal.name} · {formatDate(nextDeal.closes)}</span> : "No deals are about to close.")} />
            </>
          )}
        >
          {failed && !day ? (
            <section className={`day-failed ${DASH_CARD} p-4`} role="alert">
              <Nothing icon={CloudOff} action={<button type="button" className={BUTTON} onClick={() => void load()}>{t("Try again")}</button>}>{t("Your day couldn't be read.")}</Nothing>
            </section>
          ) : (
            <>
              <Panel title="Today's visits" icon={MapPin} className="day-visits" bodyClass="flex flex-col px-4 py-1"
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

              <Panel title="Tasks due today or late" icon={ListTodo} className={first ? "day-tasks day-tasks--below" : "day-tasks"} bodyClass="flex flex-col px-4 py-1"
                action={openTasks > 0 && <Badge look="plain">{openTasks}</Badge>}>
                {!day && <EmptyState loading height={120}>{null}</EmptyState>}
                {day?.tasks.rows.length === 0 && <Nothing icon={CalendarCheck}>{t("Nothing due today.")}</Nothing>}
                {!!day?.tasks.rows.length && (
                  <ul className={LIST}>
                    {day.tasks.rows.map((task) => {
                      const finished = done.has(task.id);
                      const text = (
                        <>
<<<<<<< Updated upstream
                          <span className={`block text-sm font-medium ${finished ? "text-slate-400 line-through" : ""}`}>{task.title}</span>
                          <span className={SMALL}>
                            {[t(TYPES[task.type ?? "TASK"] ?? "Task"), task.about].filter(Boolean).join(" · ")}
                          </span>
                          <span className={task.late && !finished ? LATE : SMALL}>
                            {task.late ? `${t("Late")} · ` : ""}{formatDateTime(task.due)}{task.priority === "HIGH" ? ` · ${t("High priority")}` : ""}
=======
                          <span className={finished ? `${NAME} !font-medium !text-slate-400 line-through` : NAME}><bdi>{task.title}</bdi></span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2">
                            {finished ? <Badge look="done">{t("Done")}</Badge> : <Badge look={task.late ? "late" : "today"}>{task.late ? t("Late") : formatTime(task.due)}</Badge>}
                            {task.late && <span className={finished ? SMALL : LATE}>{formatDateTime(task.due)}</span>}
                            <span className={SMALL}>
                              {[t(TASK_TYPES[task.type ?? "TASK"] ?? "Task"), task.about, task.priority === "HIGH" && t("High priority")].filter(Boolean).join(" · ")}
                            </span>
>>>>>>> Stashed changes
                          </span>
                          {finished && noted.has(task.id) && <span className={SMALL}>{nt("Note added")}</span>}
                          {finished && notes && mayNote && task.brief && !noted.has(task.id) && (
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
