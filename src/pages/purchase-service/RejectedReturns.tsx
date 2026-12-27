// Short path P7: goods rejected on a receipt go on a purchase return, with its debit note. The switch (Off, Try, On) and what the rule did.
import { useCallback } from "react";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { ToasterService } from "../../Services/ToasterService";

interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; returnNumber: string | null }
/** What the rule did with a receipt, in the answer to saving it. */
export interface RejectedReturnResult { outcome: "DONE" | "LEFT"; reason: string | null; returnNumber: string | null }

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Return rejected goods": "إرجاع البضائع المرفوضة",
  "Rejected goods returned by rule": "بضائع مرفوضة تُرجعها القاعدة",
  "Goods rejected on a receipt go straight onto a purchase return with its debit note, so the vendor hears at once. No stock moves and the bill isn't reduced: it is for the accepted goods only.":
    "تُسجَّل البضائع المرفوضة عند الاستلام مباشرة في مرتجع مشتريات مع إشعاره المدين، فيعلم المورد فورًا. لا يتحرك المخزون ولا تنقص الفاتورة، لأنها للبضائع المقبولة فقط.",
  "A person makes the return.": "ينشئ شخص المرتجع.",
  "No return is made. The list shows which receipts would have had one.": "لا يُنشأ مرتجع. تعرض القائمة الاستلامات التي كان سيُنشأ لها.",
  "Returns are made as receipts are saved, without anyone looking at them.": "تُنشأ المرتجعات عند حفظ الاستلامات دون أن يراجعها أحد.",
  "Largest return ({currency})": "أكبر مرتجع ({currency})",
  "Most returns a day": "أقصى عدد مرتجعات في اليوم",
  "Always left to a person: rejected goods with no reason noted, goods that came on a shipment (the damage may be for the insurer), and goods already on a return. What the vendor sends instead is received on the order, which is still open for it.":
    "يُترك دائمًا لشخص: البضائع المرفوضة دون ذكر السبب، والبضائع الواصلة ضمن شحنة (قد تتحمل شركة التأمين التلف)، والبضائع المسجلة في مرتجع. وما يرسله المورد بدلًا منها يُستلم على الأمر الذي ما زال مفتوحًا لها.",
  "Only people who may approve in purchasing can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المشتريات.",
  "Nothing yet. Receipts with rejected goods saved from now on appear here.": "لا شيء بعد. تظهر هنا الاستلامات ذات البضائع المرفوضة المحفوظة من الآن.",
  "From now on, goods rejected on a receipt are returned to the vendor by rule, up to {amount} a receipt, with a debit note. Switch it on?":
    "من الآن فصاعدًا تُرجع القاعدة البضائع المرفوضة عند الاستلام إلى المورد حتى {amount} لكل استلام، مع إشعار مدين. هل تريد التشغيل؟",
  "Would return": "كانت ستُرجع",
  "Returned": "أُرجعت",
  "Waiting": "بالانتظار",
  "Made by the rule": "أنشأتها القاعدة",
  "Rejected at receipt": "مرفوضة عند الاستلام",
  "{number} made for the rejected goods": "أُنشئ {number} للبضائع المرفوضة",
  "The rejected goods wait for someone to return them": "تنتظر البضائع المرفوضة من يرجعها",
  // The return form
  "Which goods": "أي بضائع",
  "Goods in stock": "بضائع في المخزون",
  "Goods rejected at receipt": "بضائع مرفوضة عند الاستلام",
  "Rejected": "المرفوض",
  "They never came into stock and the vendor's bill leaves them out, so no stock moves and the bill stays as it is. The debit note tells the vendor. What they send instead is received on the order.":
    "لم تدخل المخزون ولا تشملها فاتورة المورد، فلا يتحرك المخزون وتبقى الفاتورة كما هي. ويُعلم الإشعار المدين المورد بذلك. وما يرسله بدلًا منها يُستلم على الأمر.",
  "Send the rejected goods of {number} back?": "هل تُرسل البضائع المرفوضة في {number}؟",
  "No stock moves and the vendor's bill stays as it is: it is for the accepted goods only. A debit note of {amount} is recorded for the vendor. This cannot be undone.":
    "لا يتحرك المخزون وتبقى فاتورة المورد كما هي، فهي للبضائع المقبولة فقط. ويُسجَّل للمورد إشعار مدين بمبلغ {amount}. لا يمكن التراجع عن هذا.",
  "{number}: rejected goods sent back": "{number}: أُرسلت البضائع المرفوضة",
  "{number}: sent back, but finance did not record the debit note ({reason}). Use “Retry debit note”.": "{number}: أُرسل، لكن المالية لم تسجّل الإشعار المدين ({reason}). استخدم «إعادة محاولة الإشعار المدين».",
  "Debit note {number}": "إشعار مدين {number}",
  "Never in stock": "لم تدخل المخزون",
  "Only {count} rejected {name} can be returned": "لا يمكن إرجاع أكثر من {count} مرفوضة من {name}",
  // Why goods are rejected, on the receiving screens
  "Why rejected": "سبب الرفض",
  "Choose…": "اختر…",
  "Damaged": "تالف",
  "Defective": "معيب",
  "Wrong item": "صنف خاطئ",
  "Excess quantity": "كمية زائدة",
  "Quality issue": "مشكلة جودة",
  "Other": "أخرى",
  "More about it (optional)": "تفاصيل أخرى (اختياري)",
  // The reasons the service gives; a product follows one of them after a colon
  "The rejected goods are on a return already": "البضائع المرفوضة مسجلة في مرتجع",
  "The company's currency couldn't be read": "تعذّرت قراءة عملة الشركة",
  "No exchange rate for the order's currency": "لا يوجد سعر صرف لعملة الأمر",
  "The goods came on a shipment: the damage may be for the insurer": "وصلت البضائع ضمن شحنة: قد يكون التلف على شركة التأمين",
  "The rejected goods have no price on the order": "لا سعر للبضائع المرفوضة في الأمر",
  "No reason was noted for the rejected goods": "لم يُذكر سبب رفض البضائع",
  "Above the rule's largest return": "أكبر من الحد الأقصى للقاعدة",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
};
const words = pathWords(AR);
/** A reason that names a product ("No reason was noted for the rejected goods: Steel bolts") keeps the name and translates the rest. */
export const rejectedWords: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};
const td = rejectedWords;

const TEXTS: PathTexts = {
  title: "Rejected goods returned by rule",
  intro: "Goods rejected on a receipt go straight onto a purchase return with its debit note, so the vendor hears at once. No stock moves and the bill isn't reduced: it is for the accepted goods only.",
  modes: {
    OFF: "A person makes the return.",
    TRY: "No return is made. The list shows which receipts would have had one.",
    ON: "Returns are made as receipts are saved, without anyone looking at them.",
  },
  max: "Largest return ({currency})",
  perDay: "Most returns a day",
  always: "Always left to a person: rejected goods with no reason noted, goods that came on a shipment (the damage may be for the insurer), and goods already on a return. What the vendor sends instead is received on the order, which is still open for it.",
  noRight: "Only people who may approve in purchasing can change this.",
  empty: "Nothing yet. Receipts with rejected goods saved from now on appear here.",
  outcomes: { WOULD: "Would return", DONE: "Returned", WAITING: "Waiting" },
  confirm: "From now on, goods rejected on a receipt are returned to the vendor by rule, up to {amount} a receipt, with a debit note. Switch it on?",
};

/** The marks on a return: its goods were rejected at receipt; nobody looked at it before the rule made it. */
export const RejectedMarks = ({ rejected, byRule }: { rejected?: boolean | null; byRule?: boolean }) =>
  rejected ? (
    <span className="mt-1 flex flex-wrap gap-1">
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">{td("Rejected at receipt")}</span>
      {byRule && <RuleMark label={td("Made by the rule")} />}
    </span>
  ) : null;

/** Tells whoever saved the receipt what the rule did with its rejected goods; nothing when the rule had nothing to do with it. */
export const tellRejectedReturn = (result?: RejectedReturnResult | null) => {
  if (!result) return;
  if (result.outcome === "DONE") ToasterService.success(td("{number} made for the rejected goods", { number: result.returnNumber ?? "" }));
  else ToasterService.info(td("The rejected goods wait for someone to return them"), td(result.reason ?? ""));
};

export const rejectedRuleLabel = () => td("Return rejected goods");

export default function RejectedReturns({ open, canChange, onClose, onOpenReturn }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenReturn: (returnNumber: string) => void;
}) {
  const onSettings = useCallback(() => undefined, []);
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/purchase/returns/rejected-goods" texts={TEXTS} td={td}
      onSettings={onSettings} extra={() => <span />} extraBody={() => ({})}
      describe={(r) => ({ source: r.sourceNumber, document: r.returnNumber, notes: [] })}
      onOpenDocument={(r) => { if (r.returnNumber) onOpenReturn(r.returnNumber); }}
    />
  );
}
