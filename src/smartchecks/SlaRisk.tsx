import { useEffect, useState } from "react";
import axios from "axios";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";
import { formatDateTime } from "../company/format";
import { language, t } from "../i18n/i18n";
import { ToasterService } from "../Services/ToasterService";
import { span } from "../pages/CRM/ticketSla";

/** CRM → Service Tickets: tickets that will probably miss their time to resolve (smart check service.sla-risk). */

interface Item {
  id: number; ticketNumber: string; subject: string; customerName: string | null; priority: string; due: string; minutesLeft: number;
  assignedTo: string | null; assignedToName: string | null; reasons: string[]; chance: number | null; like: number; missed: number;
  ahead: number | null; aWeek: number | null; giveTo: string | null; giveToName: string | null; theirAhead: number | null; theirWeek: number | null;
}
interface View { on: boolean; levels: boolean; late: number; more: number; tickets: Item[] }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Likely to miss their service level": "يُحتمل أن تفوّت مستوى الخدمة",
  "Set service levels in CRM Settings first.": "حدد مستويات الخدمة في إعدادات علاقات العملاء أولًا.",
  "No running ticket looks likely to miss its time to resolve.": "لا تبدو أي تذكرة جارية مرشحة لتفويت وقت حلها.",
  "Tickets likely to miss their time to resolve: {n}": "تذاكر يُحتمل أن تفوّت وقت حلها: {n}",
  "Late already: {n}": "المتأخرة بالفعل: {n}",
  "From your own tickets of the last year. A forecast, not a certainty: it changes nothing by itself.": "من تذاكركم في السنة الأخيرة. هذا توقع وليس يقينًا، ولا يغيّر شيئًا من تلقاء نفسه.",
  "Of {n} tickets like it that took this long already, {m} missed the time ({p}%).": "من {n} من التذاكر المشابهة التي استغرقت هذا القدر من الوقت، فوّتت {m} الموعد ({p}%).",
  "Due before it with {name}: {a}. The most they finished in a week: {w}.": "المستحق قبلها لدى {name}: {a}. وأكثر ما أنجزه في أسبوع: {w}.",
  "Nobody has it, and half its time is used.": "لا أحد يتولاها، وقد استُهلك نصف وقتها.",
  "{name} knows this kind of ticket and has room (due before it: {a}, best week: {w}). Check that they are at work.": "{name} على معرفة بهذا النوع من التذاكر ولديه متسع (المستحق قبلها: {a}، أفضل أسبوع: {w}). تأكد من أنه على رأس عمله.",
  "Give it to {name}": "أسندها إلى {name}",
  "Given to {name}": "أُسندت إلى {name}",
  "Open": "فتح",
  "Due {time}, {left} left": "تستحق {time}، والمتبقي {left}",
  "And more: {n}": "وغيرها: {n}",
  "The ticket could not be given to them": "تعذّر إسناد التذكرة",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const LINK = "text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";

/** version: changes when the ticket list was read again. */
export default function SlaRisk({ version, canUpdate, onOpen, onChanged }: { version: unknown; canUpdate: boolean; onOpen: (id: number) => void; onChanged: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    axios.get<View>("/v1/api/crm/tickets/sla-risk").then((r) => { if (current) setView(r.data); }).catch(() => { if (current) setView(null); });
    return () => { current = false; };
  }, [version]);
  if (!view?.on) return null;

  const give = async (x: Item) => {
    try {
      setBusy(true);
      await axios.put(`/v1/api/crm/tickets/${x.id}`, { assignedTo: x.giveTo });
      ToasterService.success(tr("Given to {name}", { name: x.giveToName ?? "" }));
      onChanged();
    } catch (err) {
      const said = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      ToasterService.error(said ? t(said) : tr("The ticket could not be given to them"));
    } finally {
      setBusy(false);
    }
  };

  const n = view.tickets.length + view.more;
  const summary = [
    !view.levels ? tr("Set service levels in CRM Settings first.")
      : n === 0 ? tr("No running ticket looks likely to miss its time to resolve.") : tr("Tickets likely to miss their time to resolve: {n}", { n }),
    view.late > 0 ? tr("Late already: {n}", { n: view.late }) : "",
  ].filter(Boolean).join(" · ");
  return (
    <FoldBox name="sla-risk" title={tr("Likely to miss their service level")} summary={summary} warn={n > 0}>
      <p className={NOTE}>{tr("From your own tickets of the last year. A forecast, not a certainty: it changes nothing by itself.")}</p>
      <ul className="mt-1 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {view.tickets.map((x) => (
          <li key={x.id} data-sla-risk={x.id} className="space-y-0.5 break-words py-2 text-xs text-slate-600 dark:text-gray-300">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <Name>{x.ticketNumber}</Name>
              <span><bdi>{x.subject}</bdi>{x.customerName && <> · <bdi>{x.customerName}</bdi></>}</span>
              <span className={WARN}>{tr("Due {time}, {left} left", { time: formatDateTime(x.due), left: span(x.minutesLeft) })}</span>
              <button type="button" className={LINK} onClick={() => onOpen(x.id)}>{tr("Open")}</button>
            </div>
            {x.reasons.includes("SLOW") && <p>{tr("Of {n} tickets like it that took this long already, {m} missed the time ({p}%).", { n: x.like, m: x.missed, p: x.chance ?? 0 })}</p>}
            {x.reasons.includes("QUEUE") && <p>{tr("Due before it with {name}: {a}. The most they finished in a week: {w}.", { name: x.assignedToName || x.assignedTo || "", a: x.ahead ?? 0, w: x.aWeek ?? 0 })}</p>}
            {x.reasons.includes("UNASSIGNED") && <p>{tr("Nobody has it, and half its time is used.")}</p>}
            {x.giveTo && (
              <p>
                {tr("{name} knows this kind of ticket and has room (due before it: {a}, best week: {w}). Check that they are at work.", { name: x.giveToName ?? "", a: x.theirAhead ?? 0, w: x.theirWeek ?? 0 })}{" "}
                {canUpdate && <button type="button" className={LINK} disabled={busy} onClick={() => give(x)}>{tr("Give it to {name}", { name: x.giveToName ?? "" })}</button>}
              </p>
            )}
          </li>
        ))}
      </ul>
      {view.more > 0 && <p className={`${NOTE} mt-1`}>{tr("And more: {n}", { n: view.more })}</p>}
    </FoldBox>
  );
}
