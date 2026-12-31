import { useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CalendarClock, Check, Circle, ListChecks, ListTodo, MapPin, Radar, UserPlus, Zap, type LucideIcon } from "lucide-react";
import { formatDate, formatDateTime, formatMoney, formatTime } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import { canAccessPath, hasPermission, pageDenied } from "../../access/access";
import { addressesOf, canSeeConsent, useBlocked } from "../../consent/consentApi";
import { t } from "../../i18n/i18n";
import VisitDayPlan from "../../smartchecks/VisitDayPlan";
import { DASH_CARD, EmptyState, FilterChip, Panel } from "../Dashboard/dashboardKit";
import { BriefButton } from "./BriefButton";
import { toDateTimeInput } from "./crmShared";
import { FIRST_LINK, type FirstStep, useDoTheseFirst } from "./DoTheseFirst";
import { nextActionText } from "./nextAction";
import { nt } from "./noteText";
import { tx } from "./operationsOpportunitiesText";
import CallLink from "./phone/CallLink";
import TaskNote from "./phone/TaskNote";
import { type DayTask, type DayVisit, TASK_TYPES, VISIT_STATUS, type useMyDay } from "./phone/useMyDay";

// The signed-in person's own work on the CRM dashboard: one list for today, late first, and beside it their alerts, new
// leads and deals about to close. Colours mean the same everywhere here: red late or urgent, amber due today, green
// done, the company's colour new, grey the rest.

type MyDay = ReturnType<typeof useMyDay>;
type Look = "late" | "today" | "done" | "new" | "plain";
const LOOK: Record<Look, string> = {
  late: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  today: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  done: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  new: "bg-cyan-50 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300",
  plain: "bg-slate-100 text-slate-600 dark:bg-[#3a3a3a] dark:text-gray-200",
};
const SMALL = "block truncate text-xs text-slate-500 dark:text-gray-400";
const TITLE = "block truncate text-sm font-semibold text-slate-800 dark:text-gray-50";
const ROWS = "divide-y divide-slate-100 dark:divide-gray-800";
const MORE = "block py-2 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400";
const SHOWN = 8;

export const Badge = ({ look, children }: { look: Look; children: React.ReactNode }) => (
  <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${LOOK[look]}`}>{children}</span>
);

type Kind = "first" | "task" | "visit";
interface Item { key: string; kind: Kind; look: Look; order: string; task?: DayTask; visit?: DayVisit; step?: FirstStep }

const openVisit = (v: DayVisit) => v.status === "PLANNED" || v.status === "CHECKED_IN";

/** What is late and what is left for today, for the figures at the top. */
export function dayFigures({ day, done }: MyDay) {
  const tasks = (day?.tasks.rows ?? []).filter((x) => !done.has(x.id));
  const visits = (day?.visits ?? []).filter(openVisit);
  const lateTasks = tasks.filter((x) => x.late);
  const lateVisits = visits.filter((v) => v.visit.plannedDate < (day?.today ?? ""));
  // The list holds the earliest ones; what it leaves out comes after them
  const unread = (day?.tasks.total ?? 0) - (day?.tasks.rows.length ?? 0);
  const allLate = unread > 0 && !!day?.tasks.rows.every((x) => x.late);
  return {
    late: `${lateTasks.length + lateVisits.length}${allLate ? "+" : ""}`,
    anyLate: lateTasks.length + lateVisits.length > 0,
    oldest: lateTasks.map((x) => x.due ?? "").filter(Boolean).sort()[0] ?? null,
    tasksToday: tasks.length - lateTasks.length + (allLate ? 0 : unread),
    visitsToday: visits.length - lateVisits.length,
  };
}

export function WorkList({ my, className }: { my: MyDay; className?: string }) {
  const { access } = useContext(AuthContext);
  const { day, done, saving, tenant } = my;
  const first = useDoTheseFirst(day);
  const [only, setOnly] = useState<Kind | null>(null);
  const [all, setAll] = useState(false);
  const [noting, setNoting] = useState<DayTask | null>(null);
  const [noted, setNoted] = useState<Set<number>>(new Set());
  const phones = useMemo(() => addressesOf([], [...(day?.tasks.rows ?? []), ...(first?.rows ?? [])].map((r) => r.phone)), [day, first]);
  const nothing = useBlocked(phones, canSeeConsent(access));

  // Late, then urgent steps, then today by the clock, then the rest. What is ticked done stays where it was
  const items = useMemo(() => {
    if (!day) return [];
    const titles = new Set(day.tasks.rows.map((x) => x.title));
    const list: Item[] = [
      ...day.tasks.rows.map((task): Item => ({
        key: `t${task.id}`, kind: "task", task, look: done.has(task.id) ? "done" : task.late ? "late" : "today",
        order: `${task.late ? 0 : 2}${task.late ? toDateTimeInput(task.due) : toDateTimeInput(task.due).slice(11)}`,
      })),
      ...day.visits.map((visit): Item => {
        const late = visit.visit.plannedDate < day.today && openVisit(visit);
        return {
          key: `v${visit.visit.id}`, kind: "visit", visit,
          look: late ? "late" : visit.status === "DONE" ? "done" : openVisit(visit) ? "today" : "plain",
          order: late ? `0${visit.visit.plannedDate}` : visit.visit.plannedTime ? `2${visit.visit.plannedTime}` : "3",
        };
      }),
      // A step that only repeats a task in this list is left out
      ...(first?.rows ?? []).filter(({ step }) => !titles.has(String(step.params?.task ?? ""))).map((step): Item => ({
        key: `f${step.kind}${step.id}`, kind: "first", step, look: step.step.priority === "HIGH" ? "late" : "plain", order: step.step.priority === "HIGH" ? "1" : "4",
      })),
    ];
    return list.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
  }, [day, done, first]);

  const count = (kind: Kind | null) => items.filter((i) => (!kind || i.kind === kind) && i.look !== "done").length;
  const kinds = ([["first", "Do these first"], ["task", "Tasks"], ["visit", "Visits"]] as [Kind, string][]).filter(([kind]) => items.some((i) => i.kind === kind));
  const chosen = kinds.some(([kind]) => kind === only) ? only : null;
  const listed = items.filter((i) => !chosen || i.kind === chosen);
  const shown = all ? listed : listed.slice(0, SHOWN);
  const unread = (day?.tasks.total ?? 0) - (day?.tasks.rows.length ?? 0);

  const row = (item: Item) => {
    let Icon: LucideIcon = ListTodo;
    let title = "", under = "", to: string | null = null, badge = "", phone: string | null | undefined;
    const { task, visit, step } = item;
    const finished = !!task && done.has(task.id);
    if (task) {
      title = task.title;
      under = [t(TASK_TYPES[task.type ?? "TASK"] ?? "Task"), task.about, task.priority === "HIGH" && t("High priority"), task.late && formatDateTime(task.due)].filter(Boolean).join(" · ");
      to = finished ? null : task.link ?? null;
      badge = finished ? t("Done") : task.late ? t("Late") : formatTime(task.due);
      phone = finished ? null : task.phone;
    } else if (visit) {
      Icon = MapPin;
      title = visit.visit.partyName ?? "";
      const carried = item.look === "late";
      under = [t("Visit"), t((VISIT_STATUS[visit.status] ?? VISIT_STATUS.PLANNED).label), visit.visit.purpose,
        carried && t("Still checked in since {date}", { date: formatDate(visit.visit.plannedDate) })].filter(Boolean).join(" · ");
      to = `/crm-visits?day=${visit.visit.plannedDate}`;
      badge = carried ? t("Late") : item.look === "done" ? t("Done") : visit.visit.plannedTime ? formatTime(visit.visit.plannedTime) : t("Any time");
    } else if (step) {
      Icon = Zap;
      const words = nextActionText(step.step);
      title = `${words.title}: ${step.name}`;
      under = [step.with, words.reason].filter(Boolean).join(" · ");
      to = FIRST_LINK[step.kind](step.id);
      badge = item.look === "late" ? t("High priority") : t("Do these first");
      phone = step.phone;
    }
    const text = (
      <>
        <span className={finished ? `${TITLE} !font-medium !text-slate-400 line-through` : TITLE}><bdi>{title}</bdi></span>
        <span className={SMALL} title={under}>{under}</span>
      </>
    );
    return (
      <li key={item.key} className="flex items-center gap-3 py-2" data-work={item.kind} data-look={item.look}>
        {task && my.mayFinish ? (
          <button type="button" disabled={saving === task.id} onClick={() => void my.finish(task, !finished)} aria-pressed={finished}
            aria-label={`${finished ? t("Not done after all") : t("Mark as done")}: ${task.title}`} title={finished ? t("Not done after all") : t("Mark as done")}
            className={`group grid h-8 w-8 shrink-0 place-items-center rounded-lg disabled:opacity-50 ${LOOK[item.look]}`}>
            {finished ? <Check className="h-4 w-4" /> : <><Circle className="h-4 w-4 group-hover:hidden" /><Check className="hidden h-4 w-4 group-hover:block" /></>}
          </button>
        ) : (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${LOOK[item.look]}`} aria-hidden="true"><Icon className="h-4 w-4" /></span>
        )}
        {to ? <Link to={to} className="min-w-0 flex-1 hover:underline">{text}</Link> : <span className="min-w-0 flex-1">{text}</span>}
        {finished && my.canNote && task?.brief && !noted.has(task.id) && (
          <button type="button" onClick={() => setNoting(task)} className="shrink-0 text-xs font-semibold text-cyan-700 dark:text-cyan-400" data-add-note>{nt("Add a note")}</button>
        )}
        {task?.brief && !finished && <BriefButton kind={task.brief.kind} id={task.brief.id} variant="icon" />}
        {visit && openVisit(visit) && <BriefButton kind={visit.visit.partyType === "LEAD" ? "leads" : "customers"} id={visit.visit.partyId} variant="icon" />}
        <CallLink phone={phone} blocked={nothing("CALL", phone)} small />
        <Badge look={item.look}>{badge}</Badge>
      </li>
    );
  };

  return (
    <>
      <Panel title="My work today" icon={ListChecks} className={className} bodyClass="px-4 py-2"
        action={items.length > 0 && <Badge look="plain">{count(null)}</Badge>}>
        {my.failed && (
          <p role="alert" className="my-1 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-400/10 dark:text-rose-200">
            {t("Your day couldn't be read.")} <button type="button" className="font-semibold underline" onClick={() => void my.load()}>{t("Try again")}</button>
          </p>
        )}
        {kinds.length > 1 && (
          <div className="flex flex-wrap gap-2 py-1.5">
            <FilterChip label={t("All")} count={count(null)} active={!chosen} onClick={() => setOnly(null)} />
            {kinds.map(([kind, label]) => <FilterChip key={kind} label={t(label)} count={count(kind)} active={chosen === kind} onClick={() => setOnly(kind)} />)}
          </div>
        )}
        {items.length === 0 && !my.failed && (
          <EmptyState loading={!!tenant && !day}>{tenant ? t("Nothing is left for today.") : t("Choose a company first.")}</EmptyState>
        )}
        <ul className={ROWS}>{shown.map(row)}</ul>
        {listed.length > SHOWN && (
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={MORE}>
            {all ? t("Show less") : t("{count} more", { count: listed.length - SHOWN })}
          </button>
        )}
        {unread > 0 && chosen !== "first" && chosen !== "visit" && (all || listed.length <= SHOWN) && (
          <Link to="/activities" className={MORE}>{t("Tasks")}: {t("{count} more", { count: unread })}</Link>
        )}
        {tenant && <VisitDayPlan canPlan={hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/crm-visits", "CREATE")} onPlanned={() => void my.load()} />}
      </Panel>
      {noting && <TaskNote task={noting} onSaved={() => setNoted((ids) => new Set(ids).add(noting.id))} onClose={() => setNoting(null)} />}
    </>
  );
}

const None = ({ children }: { children: React.ReactNode }) => <p className="py-3 text-sm text-slate-500 dark:text-gray-400">{children}</p>;

/** operations: opportunities from operations waiting for a decision; it leads the alerts. */
export function AlertsPanel({ my, operations, className }: { my: MyDay; operations: { waiting: number; foundToday: number; value: string | null } | null; className?: string }) {
  const { items, unread } = my.alerts;
  return (
    <Panel title="New alerts" icon={Bell} className={className} bodyClass="px-4 py-1" action={unread > 0 && <Badge look="new">{unread}</Badge>}>
      <ul className={ROWS}>
        {operations && (
          <li>
            <Link to="/operations-opportunities" className="flex items-center gap-2.5 py-2 hover:underline">
              <Radar className="h-4 w-4 flex-none text-cyan-700 dark:text-cyan-400" />
              <span className="min-w-0">
                <span className={TITLE}>
                  {operations.waiting === 1 ? tx("1 opportunity from operations waits") : tx("{n} opportunities from operations wait", { n: operations.waiting })}
                </span>
                <span className={SMALL}>
                  {[operations.foundToday > 0 && tx("{n} new today", { n: operations.foundToday }), operations.value && tx("worth {value}", { value: operations.value })].filter(Boolean).join(" · ")}
                </span>
              </span>
            </Link>
          </li>
        )}
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => my.openAlert(item)} title={item.message ?? undefined} className="flex w-full items-center gap-2 py-2 text-start hover:underline" data-alert>
              <span className="min-w-0 flex-1">
                <span className={TITLE}>{item.title}</span>
                {/* Nothing to point at on a phone: two lines of the message instead */}
                <span className={`${SMALL} max-lg:line-clamp-2 max-lg:whitespace-normal`}>{[formatDateTime(item.raisedAt), item.message].filter(Boolean).join(" · ")}</span>
              </span>
              {item.priority === "HIGH" && <Badge look="late">{t("High priority")}</Badge>}
            </button>
          </li>
        ))}
      </ul>
      {!operations && items.length === 0 && <None>{t("No new alerts.")}</None>}
      {unread > items.length && <p className="py-2 text-xs text-slate-500 dark:text-gray-400">{t("{count} more under the bell in the app.", { count: unread - items.length })}</p>}
    </Panel>
  );
}

function NewLeads({ my }: { my: MyDay }) {
  const { access } = useContext(AuthContext);
  const leads = my.day?.newLeads;
  const phones = useMemo(() => addressesOf([], (leads?.rows ?? []).map((r) => r.phone)), [leads]);
  const nothing = useBlocked(phones, canSeeConsent(access));
  return (
    <>
      <ul className={ROWS}>
        {(leads?.rows ?? []).map((lead) => (
          <li key={lead.id} className="flex items-center gap-2 py-2">
            <Link to={`/crm-view/leads/${lead.id}`} className="min-w-0 flex-1 hover:underline">
              <span className={TITLE}>{[lead.name, lead.company].filter(Boolean).join(" · ")}</span>
              <span className={SMALL}>{[lead.interest, formatDateTime(lead.added)].filter(Boolean).join(" · ")}</span>
            </Link>
            <CallLink phone={lead.phone} blocked={nothing("CALL", lead.phone)} small />
          </li>
        ))}
      </ul>
      {!leads?.total && <None>{my.loading ? t("Loading…") : t("No new leads.")}</None>}
      {!!leads && leads.total > leads.rows.length && <Link to="/leads" className={MORE}>{t("{count} more", { count: leads.total - leads.rows.length })}</Link>}
    </>
  );
}

function ClosingDeals({ my }: { my: MyDay }) {
  const { access } = useContext(AuthContext);
  const deals = my.day?.deals;
  const opens = canAccessPath(access, "/opportunities");
  return (
    <>
      <ul className={ROWS}>
        {(deals?.rows ?? []).map((deal) => {
          const look: Look = deal.late ? "late" : deal.closes === my.day?.today ? "today" : "plain";
          const text = (
            <>
              <span className={TITLE}>{deal.name}</span>
              <span className={SMALL}>{[deal.amount != null && formatMoney(deal.amount, { currency: deal.currency, whole: true }), deal.with].filter(Boolean).join(" · ")}</span>
            </>
          );
          return (
            <li key={deal.id} className="flex items-center gap-2 py-2">
              {opens ? <Link to={`/opportunities?editId=${deal.id}`} className="min-w-0 flex-1 hover:underline">{text}</Link> : <span className="min-w-0 flex-1">{text}</span>}
              <span title={t(deal.late ? "Was to close on {date}" : "Closes on {date}", { date: formatDate(deal.closes) })}>
                <Badge look={look}>{deal.late ? `${t("Late")} · ` : ""}{formatDate(deal.closes)}</Badge>
              </span>
            </li>
          );
        })}
      </ul>
      {!deals?.total && <None>{my.loading ? t("Loading…") : t("No deals are about to close.")}</None>}
      {!!deals && deals.total > deals.rows.length && <Link to="/opportunities" className={MORE}>{t("{count} more", { count: deals.total - deals.rows.length })}</Link>}
    </>
  );
}

/** New leads and deals about to close share a card, one at a time. It starts on the deals when one is late or no lead is new. */
export function LeadsAndDealsPanel({ my, className = "" }: { my: MyDay; className?: string }) {
  const [picked, setPicked] = useState<"leads" | "deals" | null>(null);
  const leads = my.day?.newLeads.total ?? 0, deals = my.day?.deals.total ?? 0;
  const late = !!my.day?.deals.rows.some((d) => d.late);
  const shown = picked ?? (late || (!leads && deals) ? "deals" : "leads");
  const tab = (key: "leads" | "deals", Icon: LucideIcon, label: string, title: string, count: number, look: Look) => (
    <button type="button" aria-pressed={shown === key} title={title} onClick={() => setPicked(key)}
      className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold ${shown === key
        ? "bg-cyan-50 text-cyan-800 ring-1 ring-cyan-200 dark:bg-cyan-400/15 dark:text-cyan-200 dark:ring-cyan-400/25"
        : "text-slate-500 hover:bg-slate-50 dark:text-gray-300 dark:hover:bg-white/5"}`}>
      <Icon className="h-4 w-4 flex-none" aria-hidden="true" /><span className="truncate">{label}</span>
      {count > 0 && <Badge look={look}>{count}</Badge>}
    </button>
  );
  return (
    <section className={`overflow-hidden ${DASH_CARD} ${className}`} aria-label={`${t("New leads")}, ${t("Closing soon")}`}>
      <div className="flex flex-none items-center gap-1.5 border-b border-[var(--page-line)] px-3 py-2 dark:border-[#363636]">
        {tab("leads", UserPlus, t("New leads"), t("New leads"), leads, "new")}
        {tab("deals", CalendarClock, t("Closing soon"), t("Deals closing within 7 days"), deals, late ? "late" : "plain")}
      </div>
      <div className="dash-panel-body px-4 py-1">{shown === "leads" ? <NewLeads my={my} /> : <ClosingDeals my={my} />}</div>
    </section>
  );
}
