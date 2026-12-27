// Short path P5: bills made by rule from invoices vendors send in the vendor portal, when order, goods receipt and invoice
// agree. The switch (Off, Try, On) and what the rule did.
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

/** Who created a bill made by a rule (PurchaseInvoice.createdBy): from a vendor's invoice (P5) or a group company's (L3). */
const RULE_USERS = ["RULE-auto-bill", "RULE-group-bill"];

interface Run extends ShortPathRun { sourceNumber: string | null; billId: number | null; billNumber: string | null; grnNumber: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Bills from vendors' invoices": "فواتير من مستندات الموردين",
  "When a vendor sends an invoice in the vendor portal, and its order, the goods received and its total agree, the bill is made by itself. Everything else stays in the list for a person, as today.":
    "عندما يرسل مورد فاتورة من بوابة الموردين ويتفق أمر الشراء والبضاعة المستلمة وإجمالي الفاتورة، تُنشأ فاتورة المشتريات تلقائيًا. وكل ما عدا ذلك يبقى في القائمة لشخص، كما هو الحال اليوم.",
  "Every bill is made by a person.": "ينشئ شخص كل فاتورة.",
  "No bill is made. The list shows which bills the rule would have made.": "لا تُنشأ أي فاتورة. تعرض القائمة الفواتير التي كانت القاعدة ستنشئها.",
  "Bills are made without anyone looking at them first.": "تُنشأ الفواتير دون أن يراجعها أحد أولًا.",
  "Largest bill ({currency})": "أكبر فاتورة ({currency})",
  "Most bills a day": "أقصى عدد فواتير في اليوم",
  "The rule compares what the vendor typed; it doesn't read the file. The bill is worth what was received, at the order's prices. Always left to a person: an invoice that names no purchase order, a total that differs from the goods received by more than 1, a number already in the books, and a vendor's first bill.":
    "تقارن القاعدة ما كتبه المورد ولا تقرأ الملف. وقيمة الفاتورة هي ما استُلم بأسعار أمر الشراء. يُترك دائمًا لشخص: الفاتورة التي لا تذكر أمر شراء، والإجمالي الذي يختلف عن البضاعة المستلمة بأكثر من 1، والرقم المسجل في الدفاتر بالفعل، وأول فاتورة لمورد.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. Invoices vendors send from now on appear here within a minute or two.": "لا شيء بعد. تظهر هنا الفواتير التي يرسلها الموردون من الآن خلال دقيقة أو دقيقتين.",
  "From now on, a vendor's invoice of up to {amount} that agrees with its order and the goods received becomes a bill without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تصبح كل فاتورة مورد حتى {amount} تتفق مع أمر شرائها والبضاعة المستلمة فاتورة مشتريات دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Goods receipt {number}": "استلام البضائع {number}",
  "Waiting": "بالانتظار",
  "Made by the rule": "أنشأتها القاعدة",
  // The reasons the service gives
  "No goods receipt of the order waits for a bill yet": "لا يوجد بعد استلام بضائع لأمر الشراء بانتظار فاتورة",
  "No goods receipt of the order came within 30 days": "لم يصل استلام بضائع لأمر الشراء خلال 30 يومًا",
  "It names no purchase order": "لا تذكر أمر شراء",
  "The order it names is with another vendor": "أمر الشراء الذي تذكره مع مورد آخر",
  "It is in another currency than the order": "بعملة غير عملة أمر الشراء",
  "Its total isn't what the goods received come to at the order's prices": "لا يساوي إجماليها قيمة البضاعة المستلمة بأسعار أمر الشراء",
  "Several receipts of the order come to its total": "عدة استلامات لأمر الشراء تساوي إجماليها",
  "Someone billed or rejected it meanwhile": "أنشأ شخص فاتورتها أو رفضها في هذه الأثناء",
  "The vendor's first bill": "أول فاتورة للمورد",
  "A bill with this number is already in the books": "توجد فاتورة بهذا الرقم في الدفاتر بالفعل",
  "Above the rule's largest bill": "أكبر من الحد الأقصى للقاعدة",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Bills from vendors' invoices",
  intro: "When a vendor sends an invoice in the vendor portal, and its order, the goods received and its total agree, the bill is made by itself. Everything else stays in the list for a person, as today.",
  modes: {
    OFF: "Every bill is made by a person.",
    TRY: "No bill is made. The list shows which bills the rule would have made.",
    ON: "Bills are made without anyone looking at them first.",
  },
  max: "Largest bill ({currency})",
  perDay: "Most bills a day",
  always: "The rule compares what the vendor typed; it doesn't read the file. The bill is worth what was received, at the order's prices. Always left to a person: an invoice that names no purchase order, a total that differs from the goods received by more than 1, a number already in the books, and a vendor's first bill.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. Invoices vendors send from now on appear here within a minute or two.",
  outcomes: { WAITING: "Waiting" },
  confirm: "From now on, a vendor's invoice of up to {amount} that agrees with its order and the goods received becomes a bill without anyone looking first. Switch it on?",
};
const none = () => undefined;

/** The mark on a bill nobody looked at before it was made. */
export const BilledByRule = ({ createdBy }: { createdBy?: string | null }) => (createdBy && RULE_USERS.includes(createdBy) ? <RuleMark label={td("Made by the rule")} /> : null);

export const autoBillLabel = () => td("Bills from vendors' invoices");

export default function AutoBill({ open, canChange, onClose, onOpenBill }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenBill: (id: number) => void;
}) {
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/invoice/vendor-bill-uploads/auto-bill" texts={TEXTS} td={td} onSettings={none}
      extra={() => null} extraBody={() => ({})}
      describe={(r) => ({ source: r.sourceNumber, document: r.billId ? r.billNumber : null, notes: [r.grnNumber && td("Goods receipt {number}", { number: r.grnNumber })] })}
      onOpenDocument={(r) => r.billId && onOpenBill(r.billId)}
    />
  );
}
