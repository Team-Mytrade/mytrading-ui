// Short path C5: a repair with a serial number in warranty, never claimed before and sold for no more than a limit, has its
// warranty claim accepted at once. The switch (Off, Try, On), its limits, and what the rule did. CRM admins only.
// ClaimDecision: the claim on one ticket, which a person accepts, declines or takes back.
import { useCallback, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { apiError, fieldErrorOf } from "./crmShared";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Settings extends ShortPathSettings { kinds: string[] }
interface Run extends ShortPathRun { sourceId: number; ticketNumber: string | null; subject: string | null; serialNumber: string | null }
export interface Claim { decision: string; byName?: string | null; at?: string | null; note?: string | null; byRule: boolean }

const KINDS: [string, string][] = [["REPAIR", "Repair"], ["RETURN", "Return"], ["COMPLAINT", "Complaint"]];

// This file's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Warranty rule": "قاعدة الضمان",
  "Warranty claims accepted by rule": "قبول مطالبات الضمان بالقاعدة",
  "A ticket with a serial number has its warranty claim accepted at once when the unit is in warranty, was sold to this customer, never had a claim before, and was sold for no more than your limit.":
    "تُقبل مطالبة الضمان على تذكرة فيها رقم تسلسلي فورًا إذا كانت الوحدة ضمن الضمان، وبيعت لهذا العميل، ولم تسبق عليها أي مطالبة، ولم يتجاوز سعر بيعها الحد الذي تضعه.",
  "People accept or decline every claim.": "يقبل الأشخاص كل مطالبة أو يرفضونها.",
  "No claim is decided. The list shows which ones the rule would have accepted.": "لا يُبتّ في أي مطالبة. تعرض القائمة ما كانت القاعدة ستقبله.",
  "The claim is accepted without anyone looking at it first.": "تُقبل المطالبة دون أن يراجعها أحد أولًا.",
  "Largest value the unit was sold for, before tax ({currency})": "أعلى قيمة بيعت بها الوحدة، قبل الضريبة ({currency})",
  "Most claims a day": "أقصى عدد مطالبات في اليوم",
  "Always left to a person: a serial number with any other claim, sold to another customer or on another invoice, not sold by an invoice, back in stock, or out of warranty; a customer with three or more claims on the product in a year; a ticket opened before the rule was switched; and a claim a person has ever decided. The rule never declines a claim and doesn't tell the customer.":
    "يُترك دائمًا لشخص: رقم تسلسلي عليه أي مطالبة أخرى، أو بيع لعميل آخر أو على فاتورة أخرى، أو لم تبعه فاتورة، أو عاد إلى المخزون، أو خارج الضمان؛ وعميل له ثلاث مطالبات أو أكثر على المنتج خلال سنة؛ وتذكرة فُتحت قبل تشغيل القاعدة؛ ومطالبة بتّ فيها شخص من قبل. لا ترفض القاعدة أي مطالبة ولا تُبلغ العميل.",
  "Only CRM admins can change this.": "لا يغيّر هذا إلا مسؤولو علاقات العملاء.",
  "Nothing yet. New warranty claims appear here.": "لا شيء بعد. تظهر هنا مطالبات الضمان الجديدة.",
  "Would accept": "كانت ستُقبل",
  "Accepted": "قُبلت",
  "Waiting": "قيد الانتظار",
  "From now on, first claims in warranty on units sold for up to {amount} are accepted without anyone looking first. Switch it on?":
    "من الآن فصاعدًا، تُقبل أول مطالبة ضمن الضمان على وحدة بيعت بما لا يتجاوز {amount} دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "For these kinds of ticket": "لهذه الأنواع من التذاكر",
  "Repair": "إصلاح",
  "Return": "إرجاع",
  "Complaint": "شكوى",
  "Open the ticket": "افتح التذكرة",
  "Serial number {serial}": "الرقم التسلسلي {serial}",
  // The claim on a ticket
  "Warranty claim": "مطالبة الضمان",
  "Not decided yet": "لم يُبتّ فيها بعد",
  "Declined": "رُفضت",
  "By rule": "بالقاعدة",
  "By {name}, {date}": "{name}، {date}",
  "Accept": "قبول",
  "Decline": "رفض",
  "Take back": "تراجع",
  "Why it is declined *": "سبب الرفض *",
  "Note (optional)": "ملاحظة (اختيارية)",
  "Save": "حفظ",
  "Warranty claim saved": "حُفظت مطالبة الضمان",
  "The warranty claim could not be saved": "تعذّر حفظ مطالبة الضمان",
  "Only your company sees this: tell the customer in an answer.": "لا يراها إلا شركتك: أبلغ العميل في رد.",
  "Accepted the warranty claim": "قبِل مطالبة الضمان",
  "Declined the warranty claim": "رفض مطالبة الضمان",
  "Reopened the warranty claim": "أعاد فتح مطالبة الضمان",
  "Write why the claim is declined": "اكتب سبب رفض المطالبة",
  "The ticket is closed. Open it again to decide its warranty claim": "التذكرة مغلقة. أعد فتحها للبتّ في مطالبة الضمان",
  // The reasons the service gives
  "The warranty, the sale or the serial number couldn't be read": "تعذّرت قراءة الضمان أو البيع أو الرقم التسلسلي",
  "The warranty had ended when the ticket was opened": "كان الضمان قد انتهى عند فتح التذكرة",
  "The warranty has ended since the ticket was opened": "انتهى الضمان بعد فتح التذكرة",
  "The ticket was opened before the sale": "فُتحت التذكرة قبل البيع",
  "The unit was sold to another customer": "بيعت الوحدة لعميل آخر",
  "The serial number is another product's": "الرقم التسلسلي لمنتج آخر",
  "The unit was sold on another invoice": "بيعت الوحدة على فاتورة أخرى",
  "The unit is in stock and was never sold": "الوحدة في المخزون ولم تُبع قط",
  "The customer already gave the unit back": "أعاد العميل الوحدة من قبل",
  "Nobody knows this serial number": "الرقم التسلسلي غير معروف",
  "The ticket isn't for a customer": "التذكرة ليست لعميل",
  "No warranty is known for the unit": "لا يُعرف ضمان لهذه الوحدة",
  "The warranty hadn't begun when the ticket was opened": "لم يكن الضمان قد بدأ عند فتح التذكرة",
  "No invoice to this customer sold the unit": "لم تُبع الوحدة بفاتورة لهذا العميل",
  "What the unit was sold for couldn't be read": "تعذّرت قراءة سعر بيع الوحدة",
  "The unit was sold for more than the rule's limit": "بيعت الوحدة بأكثر من حد القاعدة",
  "There is another claim on this serial number": "توجد مطالبة أخرى على هذا الرقم التسلسلي",
  "The customer has many claims on this product": "للعميل مطالبات كثيرة على هذا المنتج",
  "The rule already accepted its claims for the day": "قبلت القاعدة مطالباتها لهذا اليوم بالفعل",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Warranty claims accepted by rule",
  intro: "A ticket with a serial number has its warranty claim accepted at once when the unit is in warranty, was sold to this customer, never had a claim before, and was sold for no more than your limit.",
  modes: {
    OFF: "People accept or decline every claim.",
    TRY: "No claim is decided. The list shows which ones the rule would have accepted.",
    ON: "The claim is accepted without anyone looking at it first.",
  },
  max: "Largest value the unit was sold for, before tax ({currency})",
  perDay: "Most claims a day",
  always: "Always left to a person: a serial number with any other claim, sold to another customer or on another invoice, not sold by an invoice, back in stock, or out of warranty; a customer with three or more claims on the product in a year; a ticket opened before the rule was switched; and a claim a person has ever decided. The rule never declines a claim and doesn't tell the customer.",
  noRight: "Only CRM admins can change this.",
  empty: "Nothing yet. New warranty claims appear here.",
  outcomes: { WOULD: "Would accept", DONE: "Accepted", WAITING: "Waiting" },
  confirm: "From now on, first claims in warranty on units sold for up to {amount} are accepted without anyone looking first. Switch it on?",
};

export const warrantyRuleLabel = () => td("Warranty rule");

export default function WarrantyRule({ onClose, onOpenTicket }: { onClose: () => void; onOpenTicket: (id: number) => void }) {
  const [kinds, setKinds] = useState<string[]>([]);
  const onSettings = useCallback((s: Settings) => setKinds(s.kinds ?? []), []);

  return (
    <ShortPathDialog<Settings, Run> open canChange onClose={onClose} api="/v1/api/crm/claim-rules" texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ kinds })}
      extra={(editable) => (
        <fieldset className="text-xs text-slate-600">
          <legend>{td("For these kinds of ticket")}</legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {KINDS.map(([id, label]) => (
              <label key={id} className="flex items-center gap-1.5 text-sm text-slate-700">
                <input type="checkbox" checked={kinds.includes(id)} disabled={!editable}
                  onChange={() => setKinds(kinds.includes(id) ? kinds.filter((k) => k !== id) : [...kinds, id])} />{td(label)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      describe={(r) => ({
        source: r.ticketNumber ? `${r.ticketNumber} · ${r.subject ?? ""}` : null, document: r.ticketNumber ? td("Open the ticket") : null,
        notes: [r.serialNumber && td("Serial number {serial}", { serial: r.serialNumber })],
      })}
      onOpenDocument={(r) => onOpenTicket(r.sourceId)}
    />
  );
}

/** A decision in the ticket's history. */
export const claimEventWords = (newStatus?: string | null) =>
  td(newStatus === "ACCEPTED" ? "Accepted the warranty claim" : newStatus === "DECLINED" ? "Declined the warranty claim" : "Reopened the warranty claim");

/** A complaint, repair or return with a serial number; anything else has no warranty claim. */
export const hasClaim = (ticket: { category: string; serialNumber?: string | null; claim?: Claim | null }) =>
  Boolean(ticket.claim) || (Boolean(ticket.serialNumber) && KINDS.some(([id]) => id === ticket.category));

const SMALL = "h-8 rounded-lg border px-3 text-xs font-medium disabled:opacity-50";
const TONES: Record<string, string> = { ACCEPTED: "bg-emerald-50 text-emerald-700", DECLINED: "bg-rose-50 text-rose-700" };

export function ClaimDecision<T>({ ticketId, claim, canChange, onChanged }: { ticketId: number; claim?: Claim | null; canChange: boolean; onChanged: (ticket: T) => void }) {
  const [choice, setChoice] = useState<"ACCEPTED" | "DECLINED" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (decision: string | null) => {
    setBusy(true);
    try {
      const { data } = await axios.put<T>(`/v1/api/crm/tickets/${ticketId}/claim`, { decision, note: decision ? note.trim() || null : null });
      setChoice(null);
      setNote("");
      ToasterService.success(td("Warranty claim saved"));
      onChanged(data);
    } catch (err) {
      const message = apiError(err, "The warranty claim could not be saved");
      ToasterService.error(td(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  const pick = (to: "ACCEPTED" | "DECLINED", label: string) => (
    <button type="button" aria-pressed={choice === to} disabled={busy} onClick={() => setChoice(choice === to ? null : to)}
      className={`${SMALL} ${choice === to ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"}`}>{td(label)}</button>
  );

  return (
    <div data-claim={claim?.decision ?? "NONE"} className="space-y-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600 dark:text-gray-300">{td("Warranty claim")}</span>
        {claim ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONES[claim.decision] ?? ""}`}>{td(claim.decision === "ACCEPTED" ? "Accepted" : "Declined")}</span>
          : <span className="text-xs text-slate-500">{td("Not decided yet")}</span>}
        {claim?.byRule ? <RuleMark label={td("By rule")} />
          : claim?.byName && <span className="text-xs text-slate-500">{td("By {name}, {date}", { name: claim.byName, date: formatDateTime(claim.at) })}</span>}
        {canChange && (
          <span className="ms-auto flex gap-2">
            {claim?.decision !== "ACCEPTED" && pick("ACCEPTED", "Accept")}
            {claim?.decision !== "DECLINED" && pick("DECLINED", "Decline")}
            {claim && <button type="button" disabled={busy} onClick={() => void save(null)} className={`${SMALL} border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200`}>{td("Take back")}</button>}
          </span>
        )}
      </div>
      {claim?.note && <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-gray-800 dark:text-gray-100">{claim.note}</p>}
      {canChange && choice && (
        <div className="space-y-2">
          <textarea rows={2} maxLength={1000} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} placeholder={td(choice === "DECLINED" ? "Why it is declined *" : "Note (optional)")}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">{td("Only your company sees this: tell the customer in an answer.")}</span>
            <button type="button" disabled={busy || (choice === "DECLINED" && !note.trim())} onClick={() => void save(choice)}
              className="h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">{td("Save")}</button>
          </div>
        </div>
      )}
    </div>
  );
}