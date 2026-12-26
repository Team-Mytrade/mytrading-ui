// Short path S9: an ordinary return is approved as it is saved, and one click when the goods are back credits the customer and
// puts them into stock. The switch (Off, Try, On), what the rule did, and the goods received question.
import { useCallback, useState } from "react";
import { InboxArrowDownIcon } from "@heroicons/react/24/outline";
import DynamicPopup from "../../components/common/Popup";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

const API = "/v1/api/sales/returns/auto-approve";
/** Who approved a return of the rule (ReturnRequest.approvedBy). */
export const RULE_USER = "RULE-return-auto-approve";

interface Settings extends ShortPathSettings { maxDays: number; maxReturns: number; reasons: string[] }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; salesOrderNumber: string | null }
/** What the rule made of a return that was just saved. */
export interface ReturnRuleResult { outcome: "DONE" | "LEFT"; reason: string | null; payBack: boolean }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Return auto-approve": "اعتماد المرتجعات تلقائيًا",
  "An ordinary return is approved as soon as it is saved. When the goods are back, one click on Goods received credits the customer and puts the goods into stock. Anything unusual waits for a person, as today.":
    "يُعتمد المرتجع المعتاد بمجرد حفظه. وعند عودة البضاعة، تكفي نقرة واحدة على «تم استلام البضاعة» لتقييد المبلغ للعميل وإدخال البضاعة إلى المخزون. وكل ما هو غير معتاد ينتظر شخصًا، كما هو الحال اليوم.",
  "Returns are approved by hand.": "تُعتمد المرتجعات يدويًا.",
  "Nothing is approved. The list shows which returns the rule would have approved.": "لا يُعتمد شيء. تعرض القائمة المرتجعات التي كانت القاعدة ستعتمدها.",
  "Returns that meet the conditions are approved as they are saved, without anyone looking at them first.":
    "تُعتمد المرتجعات التي تستوفي الشروط عند حفظها، دون أن يراجعها أحد أولًا.",
  "Largest return, with tax ({currency})": "أكبر مرتجع، شاملًا الضريبة ({currency})",
  "Most returns a day": "أقصى عدد مرتجعات في اليوم",
  "Most days since the goods were sent": "أقصى عدد أيام منذ إرسال البضاعة",
  "Most other returns by the customer in 12 months": "أقصى عدد مرتجعات أخرى للعميل خلال 12 شهرًا",
  "Reasons the rule takes": "الأسباب التي تقبلها القاعدة",
  "Damaged product": "منتج تالف",
  "Wrong item": "صنف خاطئ",
  "Customer changed mind": "غيّر العميل رأيه",
  "Late delivery": "تأخر التسليم",
  "The rule moves no goods and pays no money back: that is a person's, once the goods are back. Always left to a person: exchanges, returns with the reason Other, goods that aren't invoiced yet, and a return entered with its refund. Goods sent in parts count from the first part.":
    "لا تحرّك القاعدة بضاعة ولا تعيد مالًا: هذا لشخص بعد عودة البضاعة. ويُترك دائمًا لشخص: الاستبدال، والمرتجع الذي سببه «أخرى»، والبضاعة التي لم تُفوتر بعد، والمرتجع المسجّل مع استرداده. والبضاعة المرسلة على دفعات تُحسب من أول دفعة.",
  "Only people who may confirm sales orders can change this.": "لا يغيّر هذا إلا من يحق له تأكيد أوامر البيع.",
  "Nothing yet. Returns saved from now on appear here.": "لا شيء بعد. تظهر هنا المرتجعات المحفوظة من الآن.",
  "From now on, returns up to {amount} that meet the conditions are approved as they are saved, without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تُعتمد المرتجعات حتى {amount} التي تستوفي الشروط عند حفظها، دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Approved by rule": "اعتُمد بالقاعدة",
  "Order {number}": "الأمر {number}",
  // After saving
  "Return saved and approved": "حُفظ المرتجع واعتُمد",
  "When the goods are back, click Goods received.": "عند عودة البضاعة، انقر «تم استلام البضاعة».",
  "The customer has already paid, so when the goods are back record the refund.": "دفع العميل بالفعل، فسجّل الاسترداد عند عودة البضاعة.",
  "Return saved, waiting for approval": "حُفظ المرتجع وهو بانتظار الاعتماد",
  "Someone has to approve it: {reason}.": "يجب أن يعتمده شخص: {reason}.",
  // Goods received
  "Goods received": "تم استلام البضاعة",
  "Are all the goods of return {number} back? {amount} is credited on the order's invoice and the goods go into stock (not damaged ones). This can't be undone.":
    "هل عادت كل بضاعة المرتجع {number}؟ يُقيَّد {amount} دائنًا على فاتورة الأمر وتدخل البضاعة إلى المخزون (إلا التالفة). لا يمكن التراجع عن ذلك.",
  "Yes, all received": "نعم، استُلمت كلها",
  "Cancel": "إلغاء",
  "Credit note {number}. It comes off what the customer owes.": "إشعار دائن {number}. يُخصم مما على العميل.",
  // The reasons the service gives
  "It is an exchange": "هو استبدال",
  "A refund was entered with it": "سُجّل معه استرداد",
  "Its reason isn't one the rule takes": "سببه ليس من الأسباب التي تقبلها القاعدة",
  "The return would be for nothing": "ستكون قيمة المرتجع صفرًا",
  "When the goods were sent out isn't known": "تاريخ إرسال البضاعة غير معروف",
  "The goods were sent out too long ago": "أُرسلت البضاعة منذ مدة طويلة",
  "Above the rule's largest return": "أكبر من الحد الأقصى للقاعدة",
  "The goods aren't invoiced yet, or were credited already": "لم تُفوتر البضاعة بعد، أو سبق تقييدها دائنًا",
  "The customer returns goods often": "يعيد العميل البضاعة كثيرًا",
  "Someone took the return over before it was approved": "تولّى شخص المرتجع قبل اعتماده",
};
const td = pathWords(AR);

const REASONS: [string, string][] = [["DAMAGED_PRODUCT", "Damaged product"], ["WRONG_ITEM", "Wrong item"], ["LATE_DELIVERY", "Late delivery"], ["CUSTOMER_CHANGED_MIND", "Customer changed mind"]];

const TEXTS: PathTexts = {
  title: "Return auto-approve",
  intro: "An ordinary return is approved as soon as it is saved. When the goods are back, one click on Goods received credits the customer and puts the goods into stock. Anything unusual waits for a person, as today.",
  modes: {
    OFF: "Returns are approved by hand.",
    TRY: "Nothing is approved. The list shows which returns the rule would have approved.",
    ON: "Returns that meet the conditions are approved as they are saved, without anyone looking at them first.",
  },
  max: "Largest return, with tax ({currency})",
  perDay: "Most returns a day",
  always: "The rule moves no goods and pays no money back: that is a person's, once the goods are back. Always left to a person: exchanges, returns with the reason Other, goods that aren't invoiced yet, and a return entered with its refund. Goods sent in parts count from the first part.",
  noRight: "Only people who may confirm sales orders can change this.",
  empty: "Nothing yet. Returns saved from now on appear here.",
  confirm: "From now on, returns up to {amount} that meet the conditions are approved as they are saved, without anyone looking first. Switch it on?",
  outcomes: { WOULD: "Would approve", DONE: "Approved" },
};

export const returnAutoApproveLabel = () => td("Return auto-approve");
export const goodsReceivedLabel = () => td("Goods received");

/** The mark on a return nobody looked at before it was approved. */
export const ReturnApprovedByRule = () => <RuleMark label={td("Approved by rule")} />;

/** What to tell whoever saved a return; null when the rule has nothing to say. */
export const returnRuleMessage = (result?: ReturnRuleResult | null): { title: string; text: string } | null => {
  if (!result) return null;
  return result.outcome === "DONE"
    ? { title: td("Return saved and approved"), text: td(result.payBack ? "The customer has already paid, so when the goods are back record the refund." : "When the goods are back, click Goods received.") }
    : { title: td("Return saved, waiting for approval"), text: td("Someone has to approve it: {reason}.", { reason: td(result.reason ?? "").replace(/\.$/, "") }) };
};

export const goodsReceivedMessage = (creditNotes?: string | null) => ({ title: td("Goods received"), text: creditNotes ? td("Credit note {number}. It comes off what the customer owes.", { number: creditNotes }) : "" });

/** Asked before the goods of a return are taken in. */
export function GoodsReceivedPopup({ number, amount, onYes, onClose }: { number: string | null; amount: string; onYes: () => void; onClose: () => void }) {
  return (
    <DynamicPopup isPopupOpen={number !== null} setIsPopupOpen={(open) => { if (!open) onClose(); }}
      icon={<InboxArrowDownIcon className="h-6 w-6 text-cyan-600" />} innerText={td("Goods received")}
      subText={td("Are all the goods of return {number} back? {amount} is credited on the order's invoice and the goods go into stock (not damaged ones). This can't be undone.", { number: number ?? "", amount })}
      confirmLabel={td("Yes, all received")} cancelLabel={td("Cancel")} onConfirm={onYes} onCancel={onClose} />
  );
}

export default function ReturnAutoApprove({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const [own, setOwn] = useState({ maxDays: "14", maxReturns: "3", reasons: [] as string[] });
  const onSettings = useCallback((s: Settings) => setOwn({ maxDays: String(s.maxDays), maxReturns: String(s.maxReturns), reasons: s.reasons ?? [] }), []);
  const toggle = (reason: string) => setOwn((o) => ({ ...o, reasons: o.reasons.includes(reason) ? o.reasons.filter((r) => r !== reason) : [...o.reasons, reason] }));
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ maxDays: Number(own.maxDays), maxReturns: Number(own.maxReturns), reasons: own.reasons })}
      extra={(editable) => (
        <div className="min-w-0 flex-1 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-600">{td("Most days since the goods were sent")}
              <input type="number" min={1} max={365} className={PATH_INPUT} value={own.maxDays} disabled={!editable} onChange={(e) => setOwn({ ...own, maxDays: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("Most other returns by the customer in 12 months")}
              <input type="number" min={0} max={100} className={PATH_INPUT} value={own.maxReturns} disabled={!editable} onChange={(e) => setOwn({ ...own, maxReturns: e.target.value })} />
            </label>
          </div>
          <fieldset>
            <legend className="mb-1 text-xs text-slate-600">{td("Reasons the rule takes")}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {REASONS.map(([id, label]) => (
                <label key={id} className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" className="h-4 w-4 accent-cyan-600" checked={own.reasons.includes(id)} disabled={!editable} onChange={() => toggle(id)} />{td(label)}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}
      describe={(r) => ({ source: r.sourceNumber, document: null, notes: [r.salesOrderNumber && td("Order {number}", { number: r.salesOrderNumber })] })}
      onOpenDocument={() => undefined}
    />
  );
}
