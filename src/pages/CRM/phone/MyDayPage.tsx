import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios, { AxiosRequestConfig } from "axios";
import { ArrowPathIcon, CheckCircleIcon, ChevronLeftIcon, ChevronRightIcon, PhoneIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import { Notice, PHONE_CARD, PHONE_PLAIN, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
import { canAccessPath, getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { formatDate, formatDateTime, formatMoney, formatTime } from "../../../company/format";
import { InboxItem, NOTIFICATIONS_CHANGED, notificationsApi } from "../../../notifications/notificationsApi";
import { NothingAtAll } from "../../../consent/ContactConsent";
import { addressesOf, canSeeConsent, useBlocked } from "../../../consent/consentApi";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../../utils/apiError";
import { phoneDigits } from "../../Sales/rep/repApi";
import PhoneNotifications, { canTurnOnPush, usePush } from "../../../pwa/PhoneNotifications";
import { t } from "../../../i18n/i18n";
import VisitDayPlan from "../../../smartchecks/VisitDayPlan";
import { FirstSteps, useDoTheseFirst } from "../DoTheseFirst";
import { BriefButton } from "../BriefButton";
import { notesOn, nt } from "../noteText";
import TaskNote from "./TaskNote";

// CRM → My day (backlog 8.6.3 step 2): a sales person's day on the phone — today's visits, tasks due or late, new leads,
// deals about to close and what is new under the bell. Only their own. Full screen, like Rep Mode.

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
];

const askedLately = () => {
  try {
    return Date.now() - Number(localStorage.getItem(ASKED) || 0) < ASK_AGAIN_MS;
  } catch {
    return true;
  }
};

function Section({ title, count, more, children }: { title: string; count: number; more?: { to: string; left: number }; children: React.ReactNode }) {
  return (
    <section className={PHONE_CARD}>
      <h2 className="flex items-center justify-between text-base font-semibold">
        {title}
        {count > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-gray-300">{count}</span>}
      </h2>
      {children}
      {more && more.left > 0 && (
        <Link to={more.to} className="mt-2 block text-sm font-semibold text-cyan-700 dark:text-cyan-400">{t("{count} more", { count: more.left })}</Link>
      )}
    </section>
  );
}
const LIST = "mt-1 divide-y divide-slate-100 dark:divide-gray-800";
const NOTHING = "mt-1 text-sm text-slate-500 dark:text-gray-400";
const SMALL = "block text-xs text-slate-500 dark:text-gray-400";
// In place of SMALL, not added to it: its grey would win over the red
const LATE = "block text-xs font-semibold text-rose-600 dark:text-rose-400";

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
  const [noting, setNoting] = useState<DayTask | null>(null);
  const [noted, setNoted] = useState<Set<number>>(new Set());
  const [asked, setAsked] = useState(askedLately);
  const push = usePush(!!tenant);
  // After the day itself, and again with it
  const first = useDoTheseFirst(day);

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
  const links = LINKS.filter(([path]) => canAccessPath(access, path));
  const openTasks = (day?.tasks.total ?? 0) - done.size;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 dark:bg-gray-950 dark:text-gray-100">
      <PageMeta title={t("My day")} description="Today's visits, tasks, new leads and deals on the phone" />
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white shadow">
        <div className="flex min-w-0 items-center gap-2">
          <Link to="/" className="rounded-lg p-1 hover:bg-white/10" title={t("Back to myTrading")} aria-label={t("Back to myTrading")}>
            <ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" />
          </Link>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">{t("My day")}{day ? ` · ${formatDate(day.today)}` : ""}</p>
            <p className="truncate text-xs text-slate-300">{user?.fullName || user?.username}</p>
          </div>
        </div>
        <button type="button" onClick={() => { void load(); loadAlerts(); }} disabled={loading || !tenant} aria-label={t("Refresh")} title={t("Refresh")}
          className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-50">
          <ArrowPathIcon className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-24" data-my-day>
        {!tenant ? (
          <Notice tone="slate">{t("Choose a company first.")}</Notice>
        ) : (
          <>
            {failed && (
              <Notice tone="red">
                {t("Your day couldn't be read.")} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button>
              </Notice>
            )}
            {offer && (
              <div data-push-offer>
                <PhoneNotifications push={push} className={PHONE_CARD} titleClass="text-base font-semibold" buttonClass={PHONE_PRIMARY} />
                <button type="button" onClick={notNow} className="mt-2 w-full text-center text-sm font-semibold text-slate-500">{t("Not now")}</button>
              </div>
            )}

            {alerts.items.length > 0 && (
              <Section title={t("New alerts")} count={alerts.unread}>
                <ul className={LIST}>
                  {alerts.items.map((item) => (
                    <li key={item.id}>
                      <button type="button" onClick={() => openAlert(item)} className="flex w-full items-center gap-3 py-2.5 text-start" data-alert>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${item.priority === "HIGH" ? "bg-rose-500" : "bg-cyan-500"}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{item.title}</span>
                          {item.message && <span className={`${SMALL} line-clamp-2`}>{item.message}</span>}
                          <span className={SMALL}>{formatDateTime(item.raisedAt)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {alerts.unread > alerts.items.length && <p className={NOTHING}>{t("{count} more under the bell in the app.", { count: alerts.unread - alerts.items.length })}</p>}
              </Section>
            )}

            {!day && !failed && <div className={`${PHONE_CARD} text-center text-sm text-slate-500`}>{t("Loading…")}</div>}
            {day && (
              <>
                {first && (
                  <Section title={t("Do these first")} count={first.total}>
                    <FirstSteps first={first} call={(row) => <CallLink phone={row.phone} blocked={nothing("CALL", row.phone)} />} />
                  </Section>
                )}

                <Section title={t("Today's visits")} count={day.visits.length}>
                  {day.visits.length === 0 && <p className={NOTHING}>{t("No visits planned for today.")}</p>}
                  <ul className={LIST}>
                    {day.visits.map(({ visit, status }) => {
                      const look = VISIT_STATUS[status] ?? VISIT_STATUS.PLANNED;
                      return (
                        <li key={visit.id} className="flex items-center gap-3">
                          <Link to={`/crm-visits?day=${visit.plannedDate}`} className="flex min-w-0 flex-1 items-center gap-3 py-2.5" data-day-visit={status}>
                            <span className="w-16 shrink-0 text-sm font-semibold">{visit.plannedTime ? formatTime(visit.plannedTime) : t("Any time")}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{visit.partyName}</span>
                              {visit.purpose && <span className={`${SMALL} truncate`}>{visit.purpose}</span>}
                              {visit.plannedDate < day.today && <span className={LATE}>{t("Still checked in since {date}", { date: formatDate(visit.plannedDate) })}</span>}
                            </span>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${look.tone}`}>{t(look.label)}</span>
                          </Link>
                          {(status === "PLANNED" || status === "CHECKED_IN") && <BriefButton kind={visit.partyType === "LEAD" ? "leads" : "customers"} id={visit.partyId} variant="round" />}
                        </li>
                      );
                    })}
                  </ul>
                  {canAccessPath(access, "/crm-visits") && (
                    <Link to="/crm-visits" className={`${PHONE_PLAIN} mt-2`}>{day.visits.length ? t("Open visits") : t("Plan a visit")}</Link>
                  )}
                </Section>

                <VisitDayPlan canPlan={hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/crm-visits", "CREATE")} onPlanned={() => void load()} />

                <Section title={t("Tasks due today or late")} count={openTasks} more={{ to: "/activities", left: day.tasks.total - day.tasks.rows.length }}>
                  {day.tasks.rows.length === 0 && <p className={NOTHING}>{t("Nothing due today.")}</p>}
                  <ul className={LIST}>
                    {day.tasks.rows.map((task) => {
                      const finished = done.has(task.id);
                      const text = (
                        <>
                          <span className={`block text-sm font-medium ${finished ? "text-slate-400 line-through" : ""}`}>{task.title}</span>
                          <span className={SMALL}>
                            {[t(TYPES[task.type ?? "TASK"] ?? "Task"), task.about].filter(Boolean).join(" · ")}
                          </span>
                          <span className={task.late && !finished ? LATE : SMALL}>
                            {task.late ? `${t("Late")} · ` : ""}{formatDateTime(task.due)}{task.priority === "HIGH" ? ` · ${t("High priority")}` : ""}
                          </span>
                          {finished && noted.has(task.id) && <span className={SMALL}>{nt("Note added")}</span>}
                          {finished && notes && mayNote && task.brief && !noted.has(task.id) && (
                            <button type="button" onClick={() => setNoting(task)} data-add-note
                              className="mt-1 rounded-lg border border-cyan-600 px-3 py-1.5 text-sm font-semibold text-cyan-700 dark:text-cyan-300">{nt("Add a note")}</button>
                          )}
                        </>
                      );
                      return (
                        <li key={task.id} className="flex items-center gap-3 py-2.5" data-day-task={finished ? "done" : task.late ? "late" : "due"}>
                          {mayFinish && (
                            <button type="button" disabled={saving === task.id} onClick={() => void finish(task, !finished)} aria-pressed={finished}
                              aria-label={finished ? t("Not done after all") : t("Mark as done")} title={finished ? t("Not done after all") : t("Mark as done")}
                              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-50 ${finished ? "text-emerald-600" : "text-slate-300 hover:text-emerald-600 dark:text-gray-600"}`}>
                              <CheckCircleIcon className="h-8 w-8" />
                            </button>
                          )}
                          {task.link && !finished ? <Link to={task.link} className="min-w-0 flex-1">{text}</Link> : <span className="min-w-0 flex-1">{text}</span>}
                          {task.brief && !finished && <BriefButton kind={task.brief.kind} id={task.brief.id} variant="round" />}
                          {finished
                            ? <button type="button" disabled={saving === task.id} onClick={() => void finish(task, false)} className="shrink-0 text-sm font-semibold text-cyan-700">{t("Undo")}</button>
                            : <CallLink phone={task.phone} blocked={nothing("CALL", task.phone)} />}
                        </li>
                      );
                    })}
                  </ul>
                </Section>

                {day.newLeads.total > 0 && (
                  <Section title={t("New leads")} count={day.newLeads.total} more={{ to: "/leads", left: day.newLeads.total - day.newLeads.rows.length }}>
                    <ul className={LIST}>
                      {day.newLeads.rows.map((lead) => (
                        <li key={lead.id} className="flex items-center gap-3 py-2.5" data-day-lead>
                          <Link to={`/crm-view/leads/${lead.id}`} className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{[lead.name, lead.company].filter(Boolean).join(" · ")}</span>
                            {lead.interest && <span className={`${SMALL} truncate`}>{lead.interest}</span>}
                            <span className={SMALL}>{formatDateTime(lead.added)}</span>
                          </Link>
                          <CallLink phone={lead.phone} blocked={nothing("CALL", lead.phone)} />
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}

                {day.deals.total > 0 && (
                  <Section title={t("Deals closing within 7 days")} count={day.deals.total} more={{ to: "/opportunities", left: day.deals.total - day.deals.rows.length }}>
                    <ul className={LIST}>
                      {day.deals.rows.map((deal) => (
                        <li key={deal.id}>
                          <Link to={`/opportunities?editId=${deal.id}`} className="flex items-center gap-3 py-2.5" data-day-deal>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{deal.name}</span>
                              {deal.with && <span className={`${SMALL} truncate`}>{deal.with}</span>}
                              <span className={deal.late ? LATE : SMALL}>
                                {deal.late ? t("Was to close on {date}", { date: formatDate(deal.closes) }) : t("Closes on {date}", { date: formatDate(deal.closes) })}
                              </span>
                            </span>
                            {deal.amount != null && <span className="shrink-0 text-sm font-semibold">{formatMoney(deal.amount, { currency: deal.currency, whole: true })}</span>}
                            <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400 rtl:rotate-180" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}
              </>
            )}

            <nav className="grid grid-cols-2 gap-2" aria-label={t("Go to")}>
              {links.map(([path, label]) => <Link key={path} to={path} className={PHONE_PLAIN}>{t(label)}</Link>)}
            </nav>
            {!offer && <PhoneNotifications push={push} className={PHONE_CARD} titleClass="text-base font-semibold" buttonClass={PHONE_PRIMARY} />}
            <button type="button" onClick={() => logout()} className="w-full py-2 text-center text-sm font-semibold text-slate-500">{t("Sign out")}</button>
          </>
        )}
      </main>
      {noting && <TaskNote task={noting} onSaved={() => setNoted((ids) => new Set(ids).add(noting.id))} onClose={() => setNoting(null)} />}
    </div>
  );
}
