import { useEffect, useState } from "react";
import axios from "axios";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";
import { formatDate, formatNumber } from "../company/format";
import { language, t } from "../i18n/i18n";
import { ToasterService } from "../Services/ToasterService";

/**
 * CRM → Service Tickets (smart check service.ticket-triage): tickets whose type or priority the customer's words don't fit,
 * above the list; and on one ticket the same, with the solved tickets like it and what was answered then. A person decides.
 */

interface Reason { kind: string; said: string | null }
interface Item {
  id: number; ticketNumber: string; subject: string; customerName: string | null; category: string; priority: string; toCategory: string | null;
  categorySaid: string | null; toPriority: string | null; reasons: Reason[]; hoursNow: number | null; hoursThen: number | null;
}
interface View { on: boolean; more: number; tickets: Item[] }
interface Alike {
  id: number; ticketNumber: string; subject: string; customerName: string | null; productName: string | null; resolvedAt: string | null; resolution: string; answer: string | null;
}
interface One { on: boolean; suggestion: Item | null; alike: Alike[] }

const API = "/v1/api/crm/tickets";
const HIDDEN = "ticketTriage.fine";
const CATEGORY: Record<string, string> = { COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", MAINTENANCE: "Maintenance", QUESTION: "Question", RETURN: "Return", OTHER: "Other" };
const PRIORITY: Record<string, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" };
const WHY: Record<string, string> = {
  SAFETY: "It may be dangerous: “{said}”.", STOPPED: "Their work has stopped: “{said}”.", PRESSING: "They ask for speed: “{said}”.",
  AGAIN: "It is not the first time: “{said}”.", CAME_BACK: "A ticket on the same serial number was solved less than 30 days before.",
};

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Tickets to sort": "تذاكر تحتاج إلى فرز",
  "Every open ticket's type and priority fit what the customer wrote.": "نوع كل تذكرة مفتوحة وأولويتها يناسبان ما كتبه العميل.",
  "Open tickets whose type or priority may not fit: {n}": "تذاكر مفتوحة قد لا يناسبها نوعها أو أولويتها: {n}",
  "From the customer's own words, by fixed rules. Read the ticket before you change it.": "من كلمات العميل نفسه وبقواعد ثابتة. اقرأ التذكرة قبل تغييرها.",
  "It may be dangerous: “{said}”.": "قد يكون الأمر خطرًا: «{said}».",
  "Their work has stopped: “{said}”.": "توقف عملهم: «{said}».",
  "They ask for speed: “{said}”.": "يطلبون السرعة: «{said}».",
  "It is not the first time: “{said}”.": "ليست المرة الأولى: «{said}».",
  "A ticket on the same serial number was solved less than 30 days before.": "حُلّت تذكرة على الرقم التسلسلي نفسه قبلها بأقل من 30 يومًا.",
  "The words “{said}” sound like: {type}.": "الكلمات «{said}» توحي بأنها: {type}.",
  "Time to resolve: {then} hours instead of {now}.": "وقت الحل: {then} ساعة بدلًا من {now}.",
  "Change to {what}": "غيّرها إلى {what}",
  "Fine as it is": "لا تحتاج إلى تغيير",
  "Open": "فتح",
  "And more: {n}": "وغيرها: {n}",
  "Ticket changed": "تم تغيير التذكرة",
  "The ticket could not be changed": "تعذّر تغيير التذكرة",
  "Sorting and earlier answers": "الفرز والإجابات السابقة",
  "Solved tickets like this one": "تذاكر محلولة تشبه هذه",
  "Found by the words they share. Check that it is the same problem.": "وُجدت بالكلمات المشتركة. تأكد من أنها المشكلة نفسها.",
  "solved {date}": "حُلّت {date}",
  "What was done:": "ما الذي تم:",
  "Answered then:": "الإجابة حينها:",
  "Put it in the answer": "ضعها في الإجابة",
  "Take out names and details of the other customer before you send it.": "احذف أسماء العميل الآخر وتفاصيله قبل الإرسال.",
  "It is in the answer box below. Read it before you send it.": "أصبحت في مربع الإجابة أدناه. اقرأها قبل الإرسال.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const LINK = "text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
const keyOf = (x: Item) => `${x.id}|${x.toCategory ?? ""}|${x.toPriority ?? ""}`;
const readFine = (): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? "[]");
    return Array.isArray(kept) ? kept.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
};
const keepFine = (x: Item): string[] => {
  const next = [...readFine().filter((k) => k !== keyOf(x)), keyOf(x)].slice(-300);
  try {
    localStorage.setItem(HIDDEN, JSON.stringify(next));
  } catch {
    // Until the page is opened again
  }
  return next;
};

/** What to change and why, with the button. The changed ticket goes to onChanged. */
function Suggestion<T>({ x, canUpdate, onChanged, onFine }: { x: Item; canUpdate: boolean; onChanged: (ticket: T) => void; onFine: () => void }) {
  const [busy, setBusy] = useState(false);
  const what = [x.toCategory && t(CATEGORY[x.toCategory] ?? x.toCategory), x.toPriority && t(PRIORITY[x.toPriority] ?? x.toPriority)].filter(Boolean).join(language() === "ar" ? "، " : ", ");
  const change = async () => {
    try {
      setBusy(true);
      const { data } = await axios.put<T>(`${API}/${x.id}`, { ...(x.toCategory && { category: x.toCategory }), ...(x.toPriority && { priority: x.toPriority }) });
      ToasterService.success(tr("Ticket changed"));
      onChanged(data);
    } catch (err) {
      const said = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      ToasterService.error(said ? t(said) : tr("The ticket could not be changed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-0.5 break-words text-xs text-slate-600 dark:text-gray-300">
      {x.reasons.map((r) => <p key={r.kind} className={r.kind === "SAFETY" ? "font-medium text-rose-700 dark:text-rose-400" : undefined}>{tr(WHY[r.kind] ?? r.kind, { said: r.said ?? "" })}</p>)}
      {x.toCategory && <p>{tr("The words “{said}” sound like: {type}.", { said: x.categorySaid ?? "", type: t(CATEGORY[x.toCategory] ?? x.toCategory) })}</p>}
      {x.hoursNow != null && x.hoursThen != null && x.hoursNow !== x.hoursThen && (
        <p>{tr("Time to resolve: {then} hours instead of {now}.", { then: formatNumber(x.hoursThen), now: formatNumber(x.hoursNow) })}</p>
      )}
      {canUpdate && (
        <p className="flex flex-wrap gap-x-4">
          <button type="button" className={LINK} disabled={busy} onClick={change}>{tr("Change to {what}", { what })}</button>
          <button type="button" className={LINK} disabled={busy} onClick={onFine}>{tr("Fine as it is")}</button>
        </p>
      )}
    </div>
  );
}

/** Above the list. version: changes when the ticket list was read again. */
export default function TicketTriage({ version, canUpdate, onOpen, onChanged }: { version: unknown; canUpdate: boolean; onOpen: (id: number) => void; onChanged: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [fine, setFine] = useState(readFine);
  useEffect(() => {
    let current = true;
    axios.get<View>(`${API}/triage`).then((r) => { if (current) { setView(r.data); setFine(readFine()); } }).catch(() => { if (current) setView(null); });
    return () => { current = false; };
  }, [version]);
  if (!view?.on) return null;
  const rows = view.tickets.filter((x) => !fine.includes(keyOf(x)));
  const n = rows.length + view.more;
  return (
    <FoldBox name="ticket-triage" title={tr("Tickets to sort")} warn={n > 0}
      summary={n === 0 ? tr("Every open ticket's type and priority fit what the customer wrote.") : tr("Open tickets whose type or priority may not fit: {n}", { n })}>
      <p className={NOTE}>{tr("From the customer's own words, by fixed rules. Read the ticket before you change it.")}</p>
      <ul className="mt-1 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {rows.map((x) => (
          <li key={x.id} data-triage={x.id} className="space-y-0.5 break-words py-2 text-xs text-slate-600 dark:text-gray-300">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <Name>{x.ticketNumber}</Name>
              <span><bdi>{x.subject}</bdi>{x.customerName && <> · <bdi>{x.customerName}</bdi></>}</span>
              <span className={WARN}>{t(CATEGORY[x.category] ?? x.category)} · {t(PRIORITY[x.priority] ?? x.priority)}</span>
              <button type="button" className={LINK} onClick={() => onOpen(x.id)}>{tr("Open")}</button>
            </div>
            <Suggestion x={x} canUpdate={canUpdate} onChanged={onChanged} onFine={() => setFine(keepFine(x))} />
          </li>
        ))}
      </ul>
      {view.more > 0 && <p className={`${NOTE} mt-1`}>{tr("And more: {n}", { n: view.more })}</p>}
    </FoldBox>
  );
}

/** On a ticket. version: changes when the ticket did. onAnswer: puts an earlier answer in the answer box (none: it can't be answered). */
export function TicketAdvice<T>({ ticketId, version, canUpdate, onChanged, onAnswer }: {
  ticketId: number; version: unknown; canUpdate: boolean; onChanged: (ticket: T) => void; onAnswer?: (text: string) => void;
}) {
  const [one, setOne] = useState<One | null>(null);
  const [fine, setFine] = useState(readFine);
  useEffect(() => {
    let current = true;
    axios.get<One>(`${API}/${ticketId}/triage`).then((r) => { if (current) setOne(r.data); }).catch(() => { if (current) setOne(null); });
    return () => { current = false; };
  }, [ticketId, version]);
  if (!one?.on) return null;
  const x = one.suggestion && !fine.includes(keyOf(one.suggestion)) ? one.suggestion : null;
  if (!x && one.alike.length === 0) return null;
  return (
    <section data-smart-check="ticket-advice" aria-label={tr("Sorting and earlier answers")} className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700">
      {x && <Suggestion<T> x={x} canUpdate={canUpdate} onChanged={onChanged} onFine={() => setFine(keepFine(x))} />}
      {one.alike.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{tr("Solved tickets like this one")}</h4>
          <p className={NOTE}>{tr("Found by the words they share. Check that it is the same problem.")}</p>
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
            {one.alike.map((a) => (
              <li key={a.id} data-alike={a.id} className="space-y-1 break-words py-2 text-xs text-slate-600 dark:text-gray-300">
                <p>
                  <Name>{a.ticketNumber}</Name> <bdi>{a.subject}</bdi>{a.customerName && <> · <bdi>{a.customerName}</bdi></>}{a.productName && <> · <bdi>{a.productName}</bdi></>}
                  {a.resolvedAt && <> · {tr("solved {date}", { date: formatDate(a.resolvedAt.slice(0, 10)) })}</>}
                </p>
                <p className="line-clamp-4 whitespace-pre-wrap"><b className="font-medium">{tr("What was done:")}</b> <bdi>{a.resolution}</bdi></p>
                {a.answer && (
                  <>
                    <p className="line-clamp-4 whitespace-pre-wrap"><b className="font-medium">{tr("Answered then:")}</b> <bdi>{a.answer}</bdi></p>
                    {onAnswer && (
                      <p className="flex flex-wrap items-baseline gap-x-3">
                        <button type="button" className={LINK} onClick={() => { onAnswer(a.answer ?? ""); ToasterService.success(tr("It is in the answer box below. Read it before you send it.")); }}>{tr("Put it in the answer")}</button>
                        <span className={NOTE}>{tr("Take out names and details of the other customer before you send it.")}</span>
                      </p>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
