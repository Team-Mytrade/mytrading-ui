// Short path P2: an order that only carries out its approved requisition is approved as it is saved. The switch (Off, Try, On)
// and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";

/** Who approved an order no person did (PurchaseOrder.approvedBy): this rule, the one for the reorder agent's orders (P3) or for orders on a rate contract (P4). */
const RULE_USERS: unknown[] = ["RULE-po-from-pr", "RULE-reorder-auto", "RULE-contract-calloff"];

interface Settings extends ShortPathSettings { pricePercent: number }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; requisitionNumber: string | null }
/** What the rule did with an order, in the answer to saving it. */
export interface FromRequisitionResult { outcome: "DONE" | "LEFT"; reason: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Approve with requisition": "الاعتماد مع طلب الشراء",
  "Orders approved with their requisition": "أوامر تُعتمد مع طلب الشراء",
  "An approved requisition already says what to buy. An order that only carries it out is approved as it is saved, so nobody approves the same purchase twice. Anything else waits for an approver, as today.":
    "طلب الشراء المعتمد يحدد أصلًا ما يجب شراؤه. فالأمر الذي ينفذه كما هو يُعتمد عند حفظه، حتى لا يُعتمد الشراء نفسه مرتين. وكل ما عدا ذلك ينتظر معتمدًا، كما هو الحال اليوم.",
  "Every purchase order waits for an approver.": "ينتظر كل أمر شراء معتمدًا.",
  "No order is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي أمر. تعرض القائمة الأوامر التي كانت ستعتمدها.",
  "Orders are approved as they are saved, without an approver looking at them.": "تُعتمد الأوامر عند حفظها دون أن يراجعها معتمد.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Most a price may differ from the last one (%)": "أقصى فرق للسعر عن آخر سعر (%)",
  "Always left to a person: a product that isn't on the requisition, more than it asks for on all its orders together, a product not bought in the last 12 months, a vendor's first order, an order above the approval limits, and a requisition with a rejected order. The last price is the last one a person approved, from any vendor. Payment terms and the delivery address are not checked.":
    "يُترك دائمًا لشخص: المنتج غير الموجود في طلب الشراء، والكمية التي تتجاوز المطلوب في كل أوامره معًا، والمنتج الذي لم يُشترَ خلال آخر 12 شهرًا، وأول أمر لمورد، والأمر الذي يتجاوز حدود الاعتماد، وطلب الشراء الذي رُفض أمر له. وآخر سعر هو آخر سعر اعتمده شخص، من أي مورد. ولا تُفحص شروط الدفع ولا عنوان التسليم.",
  "Only people who may approve in purchasing can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المشتريات.",
  "Nothing yet. Orders saved from a requisition from now on appear here.": "لا شيء بعد. تظهر هنا الأوامر المحفوظة من طلب شراء من الآن.",
  "From now on, purchase orders up to {amount} that only carry out an approved requisition are approved as soon as they are saved, without an approver looking at them. Switch it on?":
    "من الآن فصاعدًا تُعتمد أوامر الشراء حتى {amount} التي تنفذ طلب شراء معتمدًا كما هو فور حفظها، دون أن يراجعها معتمد. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Waiting": "بالانتظار",
  "Requisition {number}": "طلب الشراء {number}",
  "Open the order": "افتح الأمر",
  "Approved by the rule": "اعتمدته القاعدة",
  "The order is approved": "اعتُمد الأمر",
  "It only carries out its approved requisition, so it can go to the vendor.": "ينفذ طلب شرائه المعتمد كما هو، ويمكن إرساله إلى المورد.",
  "The order waits for an approver": "ينتظر الأمر معتمدًا",
  // The reasons the service gives; a product or currency follows some of them after a colon
  "Its requisition isn't approved": "طلب شرائه غير معتمد",
  "A rule approved its requisition, so a person approves the order": "اعتمدت قاعدة طلب شرائه، فيعتمد الأمر شخص",
  "The order is for nothing": "قيمة الأمر صفر",
  "The company's currency couldn't be read": "تعذّرت قراءة عملة الشركة",
  "There is no exchange rate": "لا يوجد سعر صرف",
  "Above the company's approval limits": "أكبر من حدود الاعتماد في الشركة",
  "The vendor's first order": "أول أمر للمورد",
  "An order for this requisition was rejected": "رُفض أمر لطلب الشراء هذا",
  "Not on the requisition": "غير موجود في طلب الشراء",
  "Ordered in another unit than on the requisition": "مطلوب بوحدة غير وحدة طلب الشراء",
  "More than the requisition asks for": "أكثر مما يطلبه طلب الشراء",
  "Not bought in the last 12 months": "لم يُشترَ خلال آخر 12 شهرًا",
  "No exchange rate to compare the price": "لا يوجد سعر صرف لمقارنة السعر",
  "No last price to compare with": "لا يوجد سعر سابق للمقارنة",
  "The price is too far from the last one": "السعر بعيد جدًا عن آخر سعر",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
};
const words = pathWords(AR);
/** A reason that names a product ("Not on the requisition: Steel bolts") keeps the name and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

const TEXTS: PathTexts = {
  title: "Orders approved with their requisition",
  intro: "An approved requisition already says what to buy. An order that only carries it out is approved as it is saved, so nobody approves the same purchase twice. Anything else waits for an approver, as today.",
  modes: {
    OFF: "Every purchase order waits for an approver.",
    TRY: "No order is approved by the rule. The list shows which ones it would have approved.",
    ON: "Orders are approved as they are saved, without an approver looking at them.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "Always left to a person: a product that isn't on the requisition, more than it asks for on all its orders together, a product not bought in the last 12 months, a vendor's first order, an order above the approval limits, and a requisition with a rejected order. The last price is the last one a person approved, from any vendor. Payment terms and the delivery address are not checked.",
  noRight: "Only people who may approve in purchasing can change this.",
  empty: "Nothing yet. Orders saved from a requisition from now on appear here.",
  outcomes: { WOULD: "Would approve", DONE: "Approved", WAITING: "Waiting" },
  confirm: "From now on, purchase orders up to {amount} that only carry out an approved requisition are approved as soon as they are saved, without an approver looking at them. Switch it on?",
};

/** The mark on an order no approver looked at. */
export const ApprovedByRule = ({ approvedBy }: { approvedBy?: unknown }) => (RULE_USERS.includes(approvedBy) ? <RuleMark label={td("Approved by the rule")} /> : null);

export const fromRequisitionLabel = () => td("Approve with requisition");

/** What to tell whoever saved the order; null when the rule had nothing to do with it. */
export const fromRequisitionMessage = (result?: FromRequisitionResult | null): { title: string; text: string } | null => {
  if (!result) return null;
  return result.outcome === "DONE"
    ? { title: td("The order is approved"), text: td("It only carries out its approved requisition, so it can go to the vendor.") }
    : { title: td("The order waits for an approver"), text: td(result.reason ?? "") };
};

export default function OrderFromRequisition({ open, canChange, onClose, onOpenOrder }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenOrder: (id: number, number: string) => void;
}) {
  const [percent, setPercent] = useState("5");
  const onSettings = useCallback((s: Settings) => setPercent(String(s.pricePercent)), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/purchase/purchase-orders/from-requisition" texts={TEXTS} td={td}
      onSettings={onSettings} extraBody={() => ({ pricePercent: percent === "" ? null : Number(percent) })}
      extra={(editable) => (
        <label className="text-xs text-slate-600">{td("Most a price may differ from the last one (%)")}
          <input type="number" min={0} max={50} step="any" className={PATH_INPUT} value={percent} disabled={!editable} onChange={(e) => setPercent(e.target.value)} />
        </label>
      )}
      describe={(r) => ({ source: r.sourceNumber, document: td("Open the order"), notes: [r.requisitionNumber && td("Requisition {number}", { number: r.requisitionNumber })] })}
      onOpenDocument={(r) => onOpenOrder(r.sourceId, r.sourceNumber ?? "")}
    />
  );
}
