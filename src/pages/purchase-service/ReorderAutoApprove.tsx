// Short path P3: an ordinary repeat order of the reorder agent is approved as the agent raises it. The switch (Off, Try, On)
// and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { companyCurrency } from "../../company/format";

interface Settings extends ShortPathSettings { monthValue: number | null; pricePercent: number }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Approve its orders by rule": "اعتماد أوامره بقاعدة",
  "The reorder agent's orders approved by rule": "أوامر وكيل إعادة الطلب التي تعتمدها القاعدة",
  "An order the agent raises again from the vendor you chose, at about the last price, is approved at once, so nobody waits for it. Anything else waits for an approver, as today. It works while the agent raises drafts.":
    "الأمر الذي يكرره الوكيل من المورّد الذي اخترته وبسعر قريب من آخر سعر يُعتمد فورًا، حتى لا ينتظر أحد. وكل ما عدا ذلك ينتظر معتمدًا، كما هو الحال اليوم. تعمل القاعدة ما دام الوكيل ينشئ مسودات.",
  "Every order of the agent waits for an approver.": "ينتظر كل أمر من الوكيل معتمدًا.",
  "No order is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي أمر. تعرض القائمة الأوامر التي كانت ستعتمدها.",
  "Orders are approved as the agent raises them, without an approver looking at them.": "تُعتمد الأوامر عند إنشاء الوكيل لها دون أن يراجعها معتمد.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Most the rule may approve in a month ({currency})": "أقصى ما تعتمده القاعدة في الشهر ({currency})",
  "Most a price may differ from the last one (%)": "أقصى فرق للسعر عن آخر سعر (%)",
  "Always left to a person: a product without a preferred vendor (Set preference on its row) or going to another one, a vendor's first order, a product not bought in the last 12 months, an order above the approval limits, and a product on an order of the agent that an approver rejected in the last 30 days. The last price is the last one a person approved, from any vendor.":
    "يُترك دائمًا لشخص: المنتج بلا مورّد مفضّل («تعيين التفضيل» في صفه) أو المطلوب من غيره، وأول أمر لمورّد، والمنتج الذي لم يُشترَ خلال آخر 12 شهرًا، والأمر الذي يتجاوز حدود الاعتماد، والمنتج الوارد في أمر من الوكيل رفضه معتمد خلال آخر 30 يومًا. وآخر سعر هو آخر سعر اعتمده شخص، من أي مورّد.",
  "The agent also emails approved orders, so these go to the vendor at once, without anyone having looked at them.":
    "يرسل الوكيل أيضًا الأوامر المعتمدة بالبريد، فتذهب هذه إلى المورّد فورًا دون أن يراجعها أحد.",
  "Only people who may approve in purchasing can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المشتريات.",
  "Nothing yet. Orders the agent raises from now on appear here.": "لا شيء بعد. تظهر هنا الأوامر التي ينشئها الوكيل من الآن.",
  "From now on, ordinary orders of the agent up to {amount} are approved as soon as they are raised, without an approver looking at them. Switch it on?":
    "من الآن فصاعدًا تُعتمد أوامر الوكيل المعتادة حتى {amount} فور إنشائها، دون أن يراجعها معتمد. هل تريد التشغيل؟",
  "From now on, ordinary orders of the agent up to {amount} are approved as soon as they are raised and emailed to the vendor, without anyone looking at them. Switch it on?":
    "من الآن فصاعدًا تُعتمد أوامر الوكيل المعتادة حتى {amount} فور إنشائها وتُرسل بالبريد إلى المورّد، دون أن يراجعها أحد. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Waiting": "بالانتظار",
  "Open the order": "افتح الأمر",
  "Approved by the rule": "اعتمدته القاعدة",
  "Waits for an approver": "ينتظر معتمدًا",
  // The reasons the service gives; a product or currency follows some of them after a colon
  "The order is for nothing": "قيمة الأمر صفر",
  "The company's currency couldn't be read": "تعذّرت قراءة عملة الشركة",
  "There is no exchange rate": "لا يوجد سعر صرف",
  "Above the company's approval limits": "أكبر من حدود الاعتماد في الشركة",
  "Above the rule's amount for the month": "أكثر من مبلغ القاعدة لهذا الشهر",
  "Nobody chose this vendor for it": "لم يختر أحد هذا المورّد له",
  "The vendor's first order": "أول أمر للمورّد",
  "An approver rejected an order of the agent for it within the last 30 days": "رفض معتمد أمرًا من الوكيل يخصه خلال آخر 30 يومًا",
  "Not bought in the last 12 months": "لم يُشترَ خلال آخر 12 شهرًا",
  "No exchange rate to compare the price": "لا يوجد سعر صرف لمقارنة السعر",
  "No last price to compare with": "لا يوجد سعر سابق للمقارنة",
  "The price is too far from the last one": "السعر بعيد جدًا عن آخر سعر",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
};
const words = pathWords(AR);
/** A reason that names a product ("Not bought in the last 12 months: Steel bolts") keeps the name and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${td(text.slice(colon + 2))}` : words(text, vars);
};

const TEXTS: PathTexts = {
  title: "The reorder agent's orders approved by rule",
  intro: "An order the agent raises again from the vendor you chose, at about the last price, is approved at once, so nobody waits for it. Anything else waits for an approver, as today. It works while the agent raises drafts.",
  modes: {
    OFF: "Every order of the agent waits for an approver.",
    TRY: "No order is approved by the rule. The list shows which ones it would have approved.",
    ON: "Orders are approved as the agent raises them, without an approver looking at them.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "Always left to a person: a product without a preferred vendor (Set preference on its row) or going to another one, a vendor's first order, a product not bought in the last 12 months, an order above the approval limits, and a product on an order of the agent that an approver rejected in the last 30 days. The last price is the last one a person approved, from any vendor.",
  noRight: "Only people who may approve in purchasing can change this.",
  empty: "Nothing yet. Orders the agent raises from now on appear here.",
  outcomes: { WOULD: "Would approve", DONE: "Approved", WAITING: "Waiting" },
  confirm: "From now on, ordinary orders of the agent up to {amount} are approved as soon as they are raised, without an approver looking at them. Switch it on?",
};
// With the agent's own switch "Email each order to its vendor once it is approved"
const EMAILED: PathTexts = {
  ...TEXTS,
  confirm: "From now on, ordinary orders of the agent up to {amount} are approved as soon as they are raised and emailed to the vendor, without anyone looking at them. Switch it on?",
};

export const reorderRuleLabel = () => td("Approve its orders by rule");

/** What a run says about a product ("Waits for an approver: Above the rule's amount for the month"); other reasons stay as they are. */
export const agentReason = (reason: string) => td(reason);

export default function ReorderAutoApprove({ open, canChange, emailed, onClose, onOpenOrder }: {
  open: boolean; canChange: boolean; emailed: boolean; onClose: () => void; onOpenOrder: (number: string) => void;
}) {
  const [month, setMonth] = useState("");
  const [percent, setPercent] = useState("5");
  const onSettings = useCallback((s: Settings) => {
    setMonth(s.monthValue == null ? "" : String(s.monthValue));
    setPercent(String(s.pricePercent));
  }, []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/purchase/reorder/agent/auto-approve" texts={emailed ? EMAILED : TEXTS} td={td}
      onSettings={onSettings} extraBody={() => ({ monthValue: month === "" ? null : Number(month), pricePercent: percent === "" ? null : Number(percent) })}
      extra={(editable) => (
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-600">{td("Most the rule may approve in a month ({currency})", { currency: companyCurrency() })}
            <input type="number" min={0} step="any" className={PATH_INPUT} value={month} disabled={!editable} onChange={(e) => setMonth(e.target.value)} />
          </label>
          <label className="text-xs text-slate-600">{td("Most a price may differ from the last one (%)")}
            <input type="number" min={0} max={50} step="any" className={PATH_INPUT} value={percent} disabled={!editable} onChange={(e) => setPercent(e.target.value)} />
          </label>
          {emailed && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 sm:col-span-2">
              {td("The agent also emails approved orders, so these go to the vendor at once, without anyone having looked at them.")}
            </p>
          )}
        </div>
      )}
      describe={(r) => ({ source: r.sourceNumber, document: r.sourceNumber && td("Open the order"), notes: [] })}
      onOpenDocument={(r) => onOpenOrder(r.sourceNumber ?? "")}
    />
  );
}
