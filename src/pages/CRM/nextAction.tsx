import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowRight, Sparkles } from "lucide-react";
import { formatDate, formatDateTime, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "./crmShared";
import { useMyUsername } from "./crmOwnership";

// Next best action (backlog 8.6.5 step 3): the one thing to do next on a lead, a deal or a customer. The CRM says which
// rule fired and with what figures; the wording is here so it reads in Arabic too.

export const NEXT_API = "/v1/api/crm/next-action";
export type NextKind = "leads" | "deals" | "customers";

export interface Suggestion {
  code: string;
  action: "CALL" | "DEAL" | "QUOTE" | "OPEN_TASK" | "EDIT" | "NONE";
  priority: "HIGH" | "MEDIUM" | "LOW";
  params: Record<string, string | number>;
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
    case "WELCOME": return { title: t("Thank them for the first order"), reason: t("A new customer: check the first order went well.") };
    default: return { title: t("Nothing needed"), reason: t("Buying as usual") };
  }
}

const TONE: Record<Suggestion["priority"], string> = {
  HIGH: "bg-rose-500",
  MEDIUM: "bg-amber-500",
  LOW: "bg-slate-300 dark:bg-gray-600",
};

/** Suggestions for a whole list, by id ({} while loading or when they can't be read). */
export function useNextActions(kind: NextKind, reloadKey?: unknown) {
  const [map, setMap] = useState<Record<number, Suggestion>>({});
  useEffect(() => {
    let live = true;
    axios.get<Record<number, Suggestion>>(`${NEXT_API}/${kind}`).then((res) => live && setMap(res.data ?? {})).catch(() => live && setMap({}));
    return () => { live = false; };
  }, [kind, reloadKey]);
  return map;
}

/** A list cell: the suggestion's title, why on hover. */
export function NextStepCell({ s }: { s?: Suggestion }) {
  if (!s) return <span className="text-slate-400">—</span>;
  const { title, reason } = nextActionText(s);
  return (
    <span data-next-step={s.code} title={reason} className="inline-flex max-w-[16rem] items-center gap-1.5 text-xs text-slate-700 dark:text-gray-200">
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

/**
 * The next best action on one record, with its button. leadId / customerId: what a call is logged against (a deal
 * passes its lead or customer); name: for the deal or call title.
 */
export function NextActionBar({ kind, id, leadId, customerId, name }: { kind: NextKind; id: number; leadId?: number | null; customerId?: number | null; name?: string | null }) {
  const navigate = useNavigate();
  const me = useMyUsername();
  const [s, setS] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    axios.get<Suggestion>(`${NEXT_API}/${kind}/${id}`).then((res) => live && setS(res.data)).catch(() => live && setS(null));
    return () => { live = false; };
  }, [kind, id, reload]);
  if (!s) return null;
  const { title, reason } = nextActionText(s);

  const addCall = async () => {
    const params = customerId ? { customerId } : leadId ? { leadId } : null;
    if (!params) return;
    setBusy(true);
    try {
      await axios.post(`/v1/api/crm/activities`, {
        title: name ? `${title}: ${name}` : title,
        description: reason,
        activityType: "CALL",
        priority: s.priority,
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

  const act = () => {
    switch (s.action) {
      case "CALL": return addCall();
      case "DEAL": {
        const q = new URLSearchParams({ dealName: name ? t("Reorder: {name}", { name }) : t("New deal") });
        if (kind === "leads") q.set("newLeadId", String(id));
        else q.set("newCustomerId", String(customerId ?? id));
        if (kind === "leads" && name) q.set("dealName", name);
        if (p(s, "date")) q.set("close", p(s, "date"));
        return navigate(`/opportunities?${q.toString()}`);
      }
      case "QUOTE":
        if (!customerId) {
          ToasterService.error(t("This deal has no customer yet"), t("Convert its lead to a customer first, then create the quotation."));
          return;
        }
        return navigate(`/quotations?dealId=${id}`);
      case "OPEN_TASK": return navigate(`/activities?openId=${p(s, "taskId")}`);
      case "EDIT": return navigate(`/opportunities?editId=${id}`);
      default: return undefined;
    }
  };
  const label: Record<Suggestion["action"], string> = {
    CALL: "Add a call", DEAL: "New deal", QUOTE: "Create quotation", OPEN_TASK: "Open the task", EDIT: "Open the deal", NONE: "",
  };
  const callable = s.action !== "CALL" || !!(customerId || leadId);

  return (
    <section data-next-action={s.code} className="flex flex-wrap items-center gap-3 rounded-xl border border-cyan-200 bg-cyan-50/60 px-4 py-3 dark:border-cyan-900 dark:bg-cyan-950/20">
      <Sparkles className="h-4 w-4 shrink-0 text-cyan-600" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-cyan-800 dark:text-cyan-300">{t("Next best action")}</p>
        <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
          <span className={`h-2 w-2 shrink-0 rounded-full ${TONE[s.priority]}`} />{title}
        </p>
        <p className="text-xs text-slate-600 dark:text-gray-300">{reason}</p>
      </div>
      {s.action !== "NONE" && callable && (
        <button type="button" disabled={busy} onClick={act} data-next-action-button
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60">
          {t(label[s.action])}<ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      )}
    </section>
  );
}
