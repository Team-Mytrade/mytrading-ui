// Short path R1: receipts recorded by rule from a bank statement's money in. The switch (Off, Try, On) and what the rule did.
import { BANK_API } from "./bankShared";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

/** Who received a receipt made by the rule (PaymentReceipt.receivedBy). */
export const RULE_USER = "RULE-auto-receipt";

interface Run extends ShortPathRun { sourceNumber: string | null; receiptId: number | null; receiptNumber: string | null; invoices: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Receipts from bank lines": "سندات قبض من سطور البنك",
  "When money in on a bank statement names a customer's invoices and is exactly what they still owe, its receipt is recorded and matched by itself. Everything else stays open for a person, as today.":
    "عندما يذكر مبلغ وارد في كشف البنك فواتير عميل ويساوي تمامًا ما بقي مستحقًا عليها، يُسجَّل سند قبضه ويُطابَق تلقائيًا. وكل ما عدا ذلك يبقى مفتوحًا لشخص، كما هو الحال اليوم.",
  "Every receipt is recorded by a person.": "يسجّل شخص كل سند قبض.",
  "Nothing is recorded. The list shows which receipts the rule would have recorded.": "لا يُسجَّل شيء. تعرض القائمة سندات القبض التي كانت القاعدة ستسجّلها.",
  "Receipts are recorded and matched without anyone looking at them first.": "تُسجَّل سندات القبض وتُطابَق دون أن يراجعها أحد أولًا.",
  "Largest receipt ({currency})": "أكبر سند قبض ({currency})",
  "Most receipts a day": "أقصى عدد سندات قبض في اليوم",
  "Always left to a person: a line that names no invoice number, or invoices of more than one customer; an amount that isn't exactly what those invoices still owe; money that may already be in the books, may be a card or gateway payout, or fits a bank rule; and invoices with a finance partner.":
    "يُترك دائمًا لشخص: السطر الذي لا يذكر رقم فاتورة، أو يذكر فواتير أكثر من عميل؛ والمبلغ الذي لا يساوي تمامًا ما بقي على تلك الفواتير؛ والمبلغ الذي قد يكون في الدفاتر بالفعل، أو قد يكون تحويل بطاقات أو بوابة دفع، أو تنطبق عليه قاعدة بنكية؛ والفواتير لدى شريك تمويل.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. Money in on statements imported from now on appears here within a minute or two.": "لا شيء بعد. تظهر هنا المبالغ الواردة في الكشوف المستوردة من الآن خلال دقيقة أو دقيقتين.",
  "From now on, money in of up to {amount} that names a customer's invoices is recorded as their receipt without anyone looking first. Switch it on?":
    "من الآن فصاعدًا يُسجَّل كل مبلغ وارد حتى {amount} يذكر فواتير عميل كسند قبض له دون أن يراجعه أحد أولًا. هل تريد التشغيل؟",
  "Pays {invoices}": "يسدد {invoices}",
  "Would record": "كانت ستُسجَّل",
  "Recorded": "سُجّلت",
  "Recorded by the rule": "سجّلته القاعدة",
  // The reasons the service gives
  "It names no open invoice": "لا يذكر أي فاتورة مفتوحة",
  "It names a customer, but none of their open invoices": "يذكر عميلًا، لكن لا يذكر أيًا من فواتيره المفتوحة",
  "It names invoices of more than one customer": "يذكر فواتير أكثر من عميل",
  "It names one customer's invoice and another customer": "يذكر فاتورة عميل واسم عميل آخر",
  "It is less than the invoices it names still owe": "أقل مما بقي مستحقًا على الفواتير التي يذكرها",
  "It is more than the invoices it names still owe": "أكثر مما بقي مستحقًا على الفواتير التي يذكرها",
  "It may be a card, gateway or marketplace payout": "قد يكون تحويل بطاقات أو بوابة دفع أو متجر إلكتروني",
  "A bank rule posts lines like it": "توجد قاعدة بنكية تقيّد سطورًا مثله",
  "Money already in the books may be the same money": "قد يكون المبلغ نفسه مسجلًا في الدفاتر بالفعل",
  "An invoice it names is with a finance partner": "إحدى الفواتير التي يذكرها لدى شريك تمويل",
  "The customer has unused credit of the same amount, which may be this money": "للعميل رصيد غير مستخدم بالمبلغ نفسه، وقد يكون هو هذا المبلغ",
  "Someone matched or removed the line meanwhile": "طابق شخص السطر أو حذفه في هذه الأثناء",
  "Above the rule's largest receipt": "أكبر من الحد الأقصى للقاعدة",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Receipts from bank lines",
  intro: "When money in on a bank statement names a customer's invoices and is exactly what they still owe, its receipt is recorded and matched by itself. Everything else stays open for a person, as today.",
  modes: {
    OFF: "Every receipt is recorded by a person.",
    TRY: "Nothing is recorded. The list shows which receipts the rule would have recorded.",
    ON: "Receipts are recorded and matched without anyone looking at them first.",
  },
  max: "Largest receipt ({currency})",
  perDay: "Most receipts a day",
  always: "Always left to a person: a line that names no invoice number, or invoices of more than one customer; an amount that isn't exactly what those invoices still owe; money that may already be in the books, may be a card or gateway payout, or fits a bank rule; and invoices with a finance partner.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. Money in on statements imported from now on appears here within a minute or two.",
  outcomes: { WOULD: "Would record", DONE: "Recorded" },
  confirm: "From now on, money in of up to {amount} that names a customer's invoices is recorded as their receipt without anyone looking first. Switch it on?",
};
const none = () => undefined;

/** The mark on a receipt nobody looked at before it was recorded. */
export const RecordedByRule = ({ receivedBy }: { receivedBy?: string }) => (receivedBy === RULE_USER ? <RuleMark label={td("Recorded by the rule")} /> : null);

export const autoReceiptLabel = () => td("Receipts from bank lines");

export default function AutoReceipt({ open, canChange, onClose, onOpenReceipt }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenReceipt: (id: number) => void;
}) {
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api={`${BANK_API}/auto-receipt`} texts={TEXTS} td={td} onSettings={none}
      extra={() => null} extraBody={() => ({})}
      describe={(r) => ({ source: r.sourceNumber, document: r.receiptId ? r.receiptNumber : null, notes: [r.invoices && td("Pays {invoices}", { invoices: r.invoices })] })}
      onOpenDocument={(r) => r.receiptId && onOpenReceipt(r.receiptId)}
    />
  );
}
