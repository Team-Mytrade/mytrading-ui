// Short path P1: a small, ordinary requisition is approved as it is submitted. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { companyCurrency } from "../../company/format";

/** Who approved a requisition of the rule (PurchaseRequisition.approvedBy). */
const RULE_USER = "RULE-pr-auto-approve";

interface Settings extends ShortPathSettings { monthValue: number | null }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; departmentName: string | null }
/** What the rule did with a requisition, in the answer to submitting it. */
export interface ByRuleResult { outcome: "DONE" | "LEFT"; reason: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Approve small requisitions": "اعتماد الطلبات الصغيرة",
  "Small requisitions approved by rule": "طلبات شراء صغيرة تعتمدها القاعدة",
  "A small request for things the company buys anyway is approved as it is submitted, so nobody waits for it. Its purchase order still waits for a person. Anything else waits for an approver, as today.":
    "يُعتمد الطلب الصغير لأشياء تشتريها الشركة عادةً عند إرساله، حتى لا ينتظر أحد. ويبقى أمر شرائه بانتظار شخص. وكل ما عدا ذلك ينتظر معتمدًا، كما هو الحال اليوم.",
  "Every requisition waits for an approver.": "ينتظر كل طلب شراء معتمدًا.",
  "No requisition is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي طلب. تعرض القائمة الطلبات التي كانت ستعتمدها.",
  "Requisitions are approved as they are submitted, without an approver looking at them.": "تُعتمد الطلبات عند إرسالها دون أن يراجعها معتمد.",
  "Largest requisition, before tax ({currency})": "أكبر طلب، قبل الضريبة ({currency})",
  "Most requisitions a day": "أقصى عدد طلبات في اليوم",
  "Most a department may ask for in a month ({currency})": "أقصى ما يطلبه قسم في الشهر ({currency})",
  "Always left to a person: a product not bought in the last 12 months, a requester without a department, the same person asking for the same product again within 7 days, and a product an approver rejected for them in the last 30 days. The value is the last price paid or the requester's own estimate, whichever is higher. Every requisition of the department counts toward its month, those still waiting too.":
    "يُترك دائمًا لشخص: المنتج الذي لم يُشترَ خلال آخر 12 شهرًا، ومقدم الطلب الذي لا ينتمي إلى قسم، والشخص نفسه إذا طلب المنتج نفسه مجددًا خلال 7 أيام، والمنتج الذي رفضه معتمد له خلال آخر 30 يومًا. والقيمة هي آخر سعر مدفوع أو تقدير مقدم الطلب، أيهما أعلى. وتُحسب كل طلبات القسم ضمن شهره، بما فيها التي ما زالت بالانتظار.",
  "Only people who may approve in purchasing can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المشتريات.",
  "Nothing yet. Requisitions submitted from now on appear here.": "لا شيء بعد. تظهر هنا الطلبات المرسلة من الآن.",
  "From now on, ordinary requisitions up to {amount} are approved as soon as they are submitted, without an approver looking at them. Their purchase orders still wait for a person. Switch it on?":
    "من الآن فصاعدًا تُعتمد طلبات الشراء المعتادة حتى {amount} فور إرسالها، دون أن يراجعها معتمد. وتبقى أوامر شرائها بانتظار شخص. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Waiting": "بالانتظار",
  "Open the requisition": "افتح الطلب",
  "Approved by the rule": "اعتمدته القاعدة",
  "{number} is approved": "اعتُمد {number}",
  "It is small and ordinary, so it didn't wait for an approver. A purchase order can be raised from it.": "هو صغير ومعتاد، فلم ينتظر معتمدًا. يمكن إصدار أمر شراء منه.",
  "{number} waits for an approver": "ينتظر {number} معتمدًا",
  // The reasons the service gives; a product follows some of them after a colon
  "The company's currency couldn't be read": "تعذّرت قراءة عملة الشركة",
  "The requisition is for nothing": "قيمة الطلب صفر",
  "Above the rule's largest requisition": "أكبر من الحد الأقصى للقاعدة",
  "The requester isn't in a department": "مقدم الطلب لا ينتمي إلى قسم",
  "The department submitted another requisition at the same moment": "أرسل القسم طلبًا آخر في اللحظة نفسها",
  "Above the department's amount for the month": "أكثر من مبلغ القسم لهذا الشهر",
  "An approver rejected it within the last 30 days": "رفضه معتمد خلال آخر 30 يومًا",
  "Also asked for within the last 7 days": "طُلب أيضًا خلال آخر 7 أيام",
  "No longer an active product": "لم يعد منتجًا نشطًا",
  "Asked for in a unit it isn't bought in": "مطلوب بوحدة لا يُشترى بها",
  "Not bought in the last 12 months": "لم يُشترَ خلال آخر 12 شهرًا",
  "No exchange rate for its last price": "لا يوجد سعر صرف لآخر سعر له",
  "No last price to go by": "لا يوجد سعر سابق يُعتمد عليه",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
};
const words = pathWords(AR);
/** A reason that names a product ("Not bought in the last 12 months: Steel bolts") keeps the name and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

const TEXTS: PathTexts = {
  title: "Small requisitions approved by rule",
  intro: "A small request for things the company buys anyway is approved as it is submitted, so nobody waits for it. Its purchase order still waits for a person. Anything else waits for an approver, as today.",
  modes: {
    OFF: "Every requisition waits for an approver.",
    TRY: "No requisition is approved by the rule. The list shows which ones it would have approved.",
    ON: "Requisitions are approved as they are submitted, without an approver looking at them.",
  },
  max: "Largest requisition, before tax ({currency})",
  perDay: "Most requisitions a day",
  always: "Always left to a person: a product not bought in the last 12 months, a requester without a department, the same person asking for the same product again within 7 days, and a product an approver rejected for them in the last 30 days. The value is the last price paid or the requester's own estimate, whichever is higher. Every requisition of the department counts toward its month, those still waiting too.",
  noRight: "Only people who may approve in purchasing can change this.",
  empty: "Nothing yet. Requisitions submitted from now on appear here.",
  outcomes: { WOULD: "Would approve", DONE: "Approved", WAITING: "Waiting" },
  confirm: "From now on, ordinary requisitions up to {amount} are approved as soon as they are submitted, without an approver looking at them. Their purchase orders still wait for a person. Switch it on?",
};

/** The mark on a requisition no approver looked at. */
export const RequisitionByRule = ({ approvedBy }: { approvedBy?: unknown }) => (approvedBy === RULE_USER ? <RuleMark label={td("Approved by the rule")} /> : null);

export const requisitionRuleLabel = () => td("Approve small requisitions");

/** What to tell whoever submitted it; null when the rule had nothing to do with it. */
export const submittedMessage = (number: string, result?: ByRuleResult | null): { done: boolean; title: string; text: string } | null => {
  if (!result) return null;
  return result.outcome === "DONE"
    ? { done: true, title: td("{number} is approved", { number }), text: td("It is small and ordinary, so it didn't wait for an approver. A purchase order can be raised from it.") }
    : { done: false, title: td("{number} waits for an approver", { number }), text: td(result.reason ?? "") };
};

export default function RequisitionAutoApprove({ open, canChange, onClose, onOpenRequisition }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenRequisition: (id: number, number: string) => void;
}) {
  const [month, setMonth] = useState("");
  const onSettings = useCallback((s: Settings) => setMonth(s.monthValue == null ? "" : String(s.monthValue)), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/purchase/purchase-requisitions/auto-approve" texts={TEXTS} td={td}
      onSettings={onSettings} extraBody={() => ({ monthValue: month === "" ? null : Number(month) })}
      extra={(editable) => (
        <label className="text-xs text-slate-600">{td("Most a department may ask for in a month ({currency})", { currency: companyCurrency() })}
          <input type="number" min={0} step="any" className={PATH_INPUT} value={month} disabled={!editable} onChange={(e) => setMonth(e.target.value)} />
        </label>
      )}
      describe={(r) => ({ source: r.sourceNumber, document: td("Open the requisition"), notes: [r.departmentName] })}
      onOpenDocument={(r) => onOpenRequisition(r.sourceId, r.sourceNumber ?? "")}
    />
  );
}
