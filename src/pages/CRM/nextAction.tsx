import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useHref, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowRight, Sparkles } from "lucide-react";
import { formatDate, formatDateTime, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission, pageDenied } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "./crmShared";
import { NextStepAi } from "./NextStepAi";
import { toneT, wroteText } from "./toneText";
import { useMyUsername } from "./crmOwnership";

// Next best action (backlog 8.6.5 step 3): the one thing to do next on a lead, a deal or a customer. The CRM says which
// rule fired and with what figures; the wording is here so it reads in Arabic too. With the smart check
// crm.next-best-action on, up to two more things that fit come with it ("also") and a deal has the bar too.

export const NEXT_API = "/v1/api/crm/next-action";
export type NextKind = "leads" | "deals" | "customers";

export interface Suggestion {
  code: string;
  action: "CALL" | "DEAL" | "QUOTE" | "OPEN_TASK" | "OPEN_CHAT" | "OPEN_QUOTE" | "OPEN_TICKET" | "EDIT" | "NONE";
  priority: "HIGH" | "MEDIUM" | "LOW";
  params: Record<string, string | number>;
  /** None (null) while the smart check is off. */
  also?: Suggestion[] | null;
  /** It can be put aside ("Not now"). */
  notNow?: boolean;
  /** Put aside here, for everyone: by whom, and the day it may come again. */
  aside?: { step: Suggestion; by?: string | null; until: string }[] | null;
}

/** Sent when a step was put aside or taken back, so the lists on the page read theirs again. */
const CHANGED = "crm-next-step-changed";
export function useNextStepChanges() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const again = () => setN((x) => x + 1);
    window.addEventListener(CHANGED, again);
    return () => window.removeEventListener(CHANGED, again);
  }, []);
  return n;
}

const p = (s: Suggestion, k: string) => String(s.params?.[k] ?? "");
const day = (v: string) => (v ? (v.length > 10 ? formatDateTime(v) : formatDate(v)) : "");

/** The suggestion in words: a short title and why. */
export function nextActionText(s: Suggestion): { title: string; reason: string } {
  const days = p(s, "days");
  switch (s.code) {
    case "CALL_NEW_LEAD":
      return { title: t("Call this new lead today"),
        reason: days === "0" ? t("Not contacted yet. New leads go cold fast.") : t("Not contacted in the {days} days since it came in.", { days }) };
    case "MAKE_DEAL": return { title: t("Make a deal"), reason: t("The lead is qualified and has no open deal.") };
    case "FOLLOW_UP": return { title: t("Follow up"), reason: t("Nothing done for {days} days.", { days }) };
    case "FOLLOW_UP_QUOTE":
      return { title: t("Follow up the quotation"), reason: t("Quotation {quote}: no follow-up for {days} days.", { quote: p(s, "quote"), days }) };
    case "PLAN_NEXT": return { title: t("Plan the next step"), reason: t("No task is planned.") };
    case "CLOSED": return { title: t("Nothing to do"), reason: t("It's closed.") };
    case "FIX_CLOSE_DATE":
      return { title: t("Update the close date"), reason: t("The expected close date passed {days} days ago. Move it or close the deal.", { days }) };
    case "SEND_QUOTE": return { title: t("Send a quotation"), reason: t("The deal is this far without a quotation.") };
    case "DO_OVERDUE_TASK": return { title: t("Do the overdue task"), reason: t("{task} was due {date}.", { task: p(s, "task"), date: day(p(s, "at")) }) };
    case "TASK_PLANNED": return { title: t("Next: {task}", { task: p(s, "task") }), reason: t("Planned for {date}.", { date: day(p(s, "at")) }) };
    case "COLLECT": return { title: t("Ask about the late payment"), reason: t("Money is {days} days overdue.", { days }) };
    case "ASK_WHY_LESS": return { title: t("Ask why they buy less"), reason: t("Bought {pct}% less in the last 90 days than the 90 before", { pct: p(s, "pct") }) };
    case "ORDER_LATE":
      return { title: t("Call about their next order"), reason: t("Usually buys every {gap} days; nothing for {since} days", { gap: p(s, "gap"), since: days }) };
    case "REORDER": return { title: t("Offer the next order"), reason: t("Their next order is due {date}.", { date: day(p(s, "date")) }) };
    case "FOLLOW_DEAL": return { title: t("Follow the open deal"), reason: t("Their next order is due and a deal is already open.") };
    case "WIN_BACK": return { title: t("Win them back"), reason: t("Nothing bought for {days} days. Send an offer or visit.", { days }) };
    case "ANSWER_MESSAGE":
      return { title: t("Answer their message"),
        reason: p(s, "channel") === "EMAIL" ? t("They wrote by email on {date} and wait for an answer.", { date: day(p(s, "at")) })
          : t("They wrote on WhatsApp on {date} and wait for an answer.", { date: day(p(s, "at")) }) };
    case "CALL_MAY_LEAVE":
      return { title: toneT("Call them: they may leave"), reason: wroteText(p(s, "by"), p(s, "channel"), day(p(s, "at"))) };
    case "CALL_UNHAPPY":
      return { title: toneT("Call them about what went wrong"), reason: wroteText(p(s, "by"), p(s, "channel"), day(p(s, "at"))) };
    case "CLOSE_OR_RETRY":
      return { title: t("Close this lead or try once more"), reason: t("A grade C lead with nothing done for {days} days.", { days }) };
    case "MARK_WON":
      return { title: t("Mark the deal won"), reason: t("Quotation {quote} was accepted, but the deal is still open.", { quote: p(s, "quote") }) };
    case "RENEW_QUOTE":
      return { title: t("Renew the quotation"),
        reason: p(s, "date") ? t("Quotation {quote} was valid until {date} and has no answer. Make a new one.", { quote: p(s, "quote"), date: day(p(s, "date")) })
          : t("Quotation {quote} expired without an answer. Make a new one.", { quote: p(s, "quote") }) };
    case "QUOTE_EXPIRING":
      return { title: t("Ask for an answer before the quotation expires"), reason: t("Quotation {quote} is valid until {date}.", { quote: p(s, "quote"), date: day(p(s, "date")) }) };
    case "QUOTE_REJECTED":
      return { title: t("Ask why they said no"), reason: t("Quotation {quote} was rejected. Then send a new price or close the deal.", { quote: p(s, "quote") }) };
    case "SEND_DRAFT_QUOTE":
      return { title: t("Send the quotation you drafted"), reason: t("Quotation {quote} was made {days} days ago and is still a draft.", { quote: p(s, "quote"), days }) };
    case "STUCK":
      return { title: t("Move the deal on or close it"), reason: t("In this stage for {days} days. Deals you won usually took {usual}.", { days, usual: p(s, "usual") }) };
    case "MISSED_PROMISE":
      return { title: t("Ask about the missed payment promise"), reason: t("They promised to pay by {date}. Money is {days} days overdue.", { date: day(p(s, "date")), days }) };
    case "ANSWER_TICKET":
      return { title: t("Answer their ticket first"), reason: t("Ticket {ticket} waits for our answer.", { ticket: p(s, "ticket") }) };
    case "WELCOME": return { title: t("Thank them for the first order"), reason: t("A new customer: check the first order went well.") };
    case "ALL_ASIDE": return { title: t("Nothing else for now"), reason: t("What was suggested is put aside.") };
    default: return { title: t("Nothing needed"), reason: t("Buying as usual") };
  }
}

export const TONE: Record<Suggestion["priority"], string> = {
  HIGH: "bg-rose-500",
  MEDIUM: "bg-amber-500",
  LOW: "bg-slate-300 dark:bg-gray-600",
};

/** Suggestions for a whole list, by id ({} while loading or when they can't be read). */
export function useNextActions(kind: NextKind, reloadKey?: unknown) {
  const [map, setMap] = useState<Record<number, Suggestion>>({});
  const changes = useNextStepChanges();
  useEffect(() => {
    let live = true;
    axios.get<Record<number, Suggestion>>(`${NEXT_API}/${kind}`).then((res) => live && setMap(res.data ?? {})).catch(() => live && setMap({}));
    return () => { live = false; };
  }, [kind, reloadKey, changes]);
  return map;
}

// The lists' "Next step" filter: by the step the column shows
const GROUPS: Record<string, { label: string; codes?: string[] }> = {
  HIGH: { label: "High priority" },
  WAITING: { label: "Waiting for an answer", codes: ["ANSWER_MESSAGE", "ANSWER_TICKET"] },
  QUOTE: { label: "Quotation", codes: ["MARK_WON", "RENEW_QUOTE", "QUOTE_EXPIRING", "QUOTE_REJECTED", "SEND_DRAFT_QUOTE", "SEND_QUOTE", "FOLLOW_UP_QUOTE"] },
  OVERDUE: { label: "Overdue task", codes: ["DO_OVERDUE_TASK"] },
  QUIET: { label: "Quiet", codes: ["FOLLOW_UP", "CLOSE_OR_RETRY", "ORDER_LATE", "WIN_BACK"] },
};

/** The filter for a list with these suggestions. on: only with the smart check on, as the lists stay as they were without it. */
export function useNextStepFilter(steps: Record<number, Suggestion>) {
  const [choice, setChoice] = useState("");
  const on = useMemo(() => Object.values(steps).some((s) => s.also), [steps]);
  const value = on ? choice : "";
  const shows = useCallback((id?: number | null) => {
    if (!value) return true;
    const s = id == null ? undefined : steps[id];
    if (!s) return false;
    return value === "HIGH" ? s.priority === "HIGH" : !!GROUPS[value].codes?.includes(s.code);
  }, [steps, value]);
  return { on, value, setValue: setChoice, shows };
}

export function NextStepFilter({ filter, kind }: { filter: ReturnType<typeof useNextStepFilter>; kind: NextKind }) {
  if (!filter.on) return null;
  return (
    <select aria-label={t("Next step")} data-next-step-filter value={filter.value} onChange={(e) => filter.setValue(e.target.value)}
      className="h-8 rounded-lg border border-gray-200 bg-white ps-2 pe-8 py-0 text-xs leading-none text-gray-700 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
      <option value="">{t("Any next step")}</option>
      {Object.entries(GROUPS).filter(([key]) => key !== "QUOTE" || kind === "deals").map(([key, g]) => <option key={key} value={key}>{t(g.label)}</option>)}
    </select>
  );
}

/** A list cell: the suggestion's title, why on hover. */
export function NextStepCell({ s }: { s?: Suggestion }) {
  if (!s) return <span className="text-slate-400">—</span>;
  const { title, reason } = nextActionText(s);
  const also = (s.also ?? []).map((a) => `• ${nextActionText(a).title}`);
  const why = also.length ? [reason, t("Also:"), ...also].join("\n") : reason;
  return (
    <span data-next-step={s.code} title={why} className="inline-flex max-w-[16rem] items-center gap-1.5 text-xs text-slate-700 dark:text-gray-200">
      <span className={`h-2 w-2 shrink-0 rounded-full ${TONE[s.priority]}`} />
      <span className="truncate">{title}</span>
    </span>
  );
}

const tomorrowAt10 = () => {
  const d = new Date(`${todayIso()}T10:00:00`);
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00:00`;
};

const LABEL: Record<Suggestion["action"], string> = {
  CALL: "Add a call", DEAL: "New deal", QUOTE: "Create quotation", OPEN_TASK: "Open the task", OPEN_CHAT: "Open the conversation",
  OPEN_QUOTE: "Open the quotation", OPEN_TICKET: "Open the ticket", EDIT: "Open the deal", NONE: "",
};

/**
 * The next best action on one record, with its button. leadId / customerId: what a call is logged against (a deal
 * passes its lead or customer); name: for the deal or call title. inForm: shown in the deal's own form, where another
 * page opens in a new tab so what is typed isn't lost.
 */
export function NextActionBar({ kind, id, leadId, customerId, name, inForm = false }: {
  kind: NextKind; id: number; leadId?: number | null; customerId?: number | null; name?: string | null; inForm?: boolean;
}) {
  const navigate = useNavigate();
  const root = useHref("/");
  const me = useMyUsername();
  const [s, setS] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const { access } = useContext(AuthContext);
  const page = kind === "leads" ? "/leads" : kind === "deals" ? "/opportunities" : null;
  const mayPutAside = hasPermission(access, "CRM:UPDATE") && !(page && pageDenied(access, page, "UPDATE"));
  useEffect(() => {
    let live = true;
    axios.get<Suggestion>(`${NEXT_API}/${kind}/${id}`).then((res) => live && setS(res.data)).catch(() => live && setS(null));
    return () => { live = false; };
  }, [kind, id, reload]);
  // Deals have the bar only with the smart check on
  if (!s || (kind === "deals" && !s.also)) return null;

  const go = (path: string) => {
    if (inForm) window.open(`${root.replace(/\/$/, "")}${path}`, "_blank", "noopener");
    else navigate(path);
  };

  const addCall = async (step: Suggestion, why?: string) => {
    const params = customerId ? { customerId } : leadId ? { leadId } : null;
    if (!params) return;
    const { title, reason } = nextActionText(step);
    setBusy(true);
    try {
      await axios.post(`/v1/api/crm/activities`, {
        title: name ? `${title}: ${name}` : title,
        description: why ?? reason,
        activityType: "CALL",
        priority: step.priority,
        scheduledTime: tomorrowAt10(),
        assignedTo: me || null,
      }, { params });
      ToasterService.success(t("Call added"), t("It's in your task list for tomorrow at 10:00."));
      setReload((r) => r + 1);
    } catch (err) {
      ToasterService.error(apiError(err, "Couldn't add the task"));
    } finally {
      setBusy(false);
    }
  };

  // Not now: for everyone who sees the record, until the day chosen or it is taken back
  const putAside = async (code: string, days: number | null) => {
    setBusy(true);
    try {
      const res = await axios.put<Suggestion>(`${NEXT_API}/${kind}/${id}/not-now${days == null ? "/undo" : ""}`, { code, days });
      setS(res.data);
      setChoosing(false);
      window.dispatchEvent(new Event(CHANGED));
    } catch (err) {
      ToasterService.error(t(apiError(err, days == null ? "The step couldn't be taken back" : "The step couldn't be put aside")));
      setReload((r) => r + 1);
    } finally {
      setBusy(false);
    }
  };

  // The conversation is further down the same page, or on the customer or lead of a deal
  const openChat = (step: Suggestion) => {
    const box = inForm ? null : document.querySelector(p(step, "channel") === "EMAIL" ? "[data-email-chat]" : "[data-whatsapp-chat]");
    if (box) return box.scrollIntoView({ behavior: "smooth", block: "center" });
    if (kind === "deals") return go(customerId ? `/crm-view/customers/${customerId}` : `/crm-view/leads/${leadId}`);
    return go(`/communication-history?${kind === "leads" ? "leadId" : "customerId"}=${id}`);
  };

  const act = (step: Suggestion, why?: string) => {
    switch (step.action) {
      case "CALL": return addCall(step, why);
      case "DEAL": {
        const q = new URLSearchParams({ dealName: name ? t("Reorder: {name}", { name }) : t("New deal") });
        if (kind === "leads") q.set("newLeadId", String(id));
        else q.set("newCustomerId", String(customerId ?? id));
        if (kind === "leads" && name) q.set("dealName", name);
        if (p(step, "date")) q.set("close", p(step, "date"));
        return go(`/opportunities?${q.toString()}`);
      }
      case "QUOTE":
        if (!customerId) {
          ToasterService.error(t("This deal has no customer yet"), t("Convert its lead to a customer first, then create the quotation."));
          return;
        }
        return go(`/quotations?dealId=${id}`);
      case "OPEN_TASK": return go(`/activities?openId=${p(step, "taskId")}`);
      case "OPEN_CHAT": return openChat(step);
      // Opens a draft for editing, as the price approvers' link does
      case "OPEN_QUOTE": return go(`/quotations?approval=${p(step, "quoteId")}`);
      case "OPEN_TICKET": return go(`/tickets?show=${p(step, "ticketId")}`);
      case "EDIT": return go(kind === "leads" ? `/leads?editId=${id}` : `/opportunities?editId=${p(step, "dealId") || id}`);
      default: return undefined;
    }
  };
  const can = (step: Suggestion) => {
    if (step.action === "NONE") return false;
    if (step.action === "CALL") return !!(customerId || leadId);
    if (step.action === "OPEN_CHAT" && kind === "deals") return !!(customerId || leadId);
    // The deal's form is already open
    return !(step.action === "EDIT" && inForm);
  };
  const label = (step: Suggestion) => t(step.action === "EDIT" && kind === "leads" ? "Open the lead" : LABEL[step.action]);
  const { title, reason } = nextActionText(s);
  const also = s.also ?? [];

  return (
    <section data-next-action={s.code} className="rounded-xl border border-cyan-200 bg-cyan-50/60 px-4 py-3 dark:border-cyan-900 dark:bg-cyan-950/20">
      <div className="flex flex-wrap items-center gap-3">
        <Sparkles className="h-4 w-4 shrink-0 text-cyan-600" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-cyan-800 dark:text-cyan-300">{t("Next best action")}</p>
          <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
            <span className={`h-2 w-2 shrink-0 rounded-full ${TONE[s.priority]}`} />{title}
          </p>
          <p className="text-xs text-slate-600 dark:text-gray-300">{reason}</p>
        </div>
        {can(s) && (
          <button type="button" disabled={busy} onClick={() => act(s)} data-next-action-button
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60">
            {label(s)}<ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </button>
        )}
        {s.notNow && mayPutAside && (
          <button type="button" disabled={busy} onClick={() => setChoosing(!choosing)} aria-expanded={choosing} data-not-now
            className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
            {t("Not now")}
          </button>
        )}
      </div>
      {choosing && s.notNow && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-gray-300" data-not-now-days>
          <span>{t("Hide this step for everyone for")}</span>
          {[3, 7, 30].map((days) => (
            <button key={days} type="button" disabled={busy} onClick={() => void putAside(s.code, days)}
              className="h-7 rounded-lg border border-cyan-300 bg-white px-2.5 font-semibold text-cyan-800 hover:bg-cyan-50 disabled:opacity-60 dark:border-cyan-800 dark:bg-gray-900 dark:text-cyan-200">
              {t("{days} days", { days: String(days) })}
            </button>
          ))}
        </div>
      )}
      {also.length > 0 && (
        <div className="mt-2 border-t border-cyan-200 pt-2 dark:border-cyan-900">
          <p className="text-xs font-medium text-slate-600 dark:text-gray-300">{t("Also:")}</p>
          <ul className="mt-1 space-y-1">
            {also.map((a) => {
              const words = nextActionText(a);
              return (
                <li key={a.code} data-next-also={a.code} className="flex items-start gap-2 text-xs text-slate-700 dark:text-gray-200">
                  <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${TONE[a.priority]}`} />
                  <span className="min-w-0 flex-1"><span className="font-semibold">{words.title}</span> · {words.reason}</span>
                  {can(a) && (
                    <button type="button" disabled={busy} onClick={() => act(a)} className="shrink-0 font-semibold text-cyan-700 hover:underline disabled:opacity-60 dark:text-cyan-300">
                      {label(a)}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {s.also && s.code !== "CLOSED" && (
        <NextStepAi key={`${kind}-${id}-${s.code}-${reload}`} kind={kind} id={id} ruleCode={s.code} busy={busy}
          title={(step) => nextActionText(step).title} button={(step) => (can(step) ? label(step) : null)} act={(step, why) => void act(step, why)} />
      )}
      {!!s.aside?.length && (
        <ul className="mt-2 space-y-1 border-t border-cyan-200 pt-2 text-xs text-slate-500 dark:border-cyan-900 dark:text-gray-400">
          {s.aside.map((a) => (
            <li key={a.step.code} className="flex items-start gap-2" data-put-aside={a.step.code}>
              <span className="min-w-0 flex-1">
                {t("Not now: {step}", { step: nextActionText(a.step).title })} · {a.by ? t("put aside by {name} until {date}", { name: a.by, date: day(a.until) }) : t("put aside until {date}", { date: day(a.until) })}
              </span>
              {mayPutAside && (
                <button type="button" disabled={busy} onClick={() => void putAside(a.step.code, null)} className="shrink-0 font-semibold text-cyan-700 hover:underline disabled:opacity-60 dark:text-cyan-300">
                  {t("Undo")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
