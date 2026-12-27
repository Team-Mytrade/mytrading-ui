// Short path L3: an invoice another company of the group issues to this one becomes a bill here by rule. The switch (Off, Try,
// On) and what the rule did.
import { useContext, useState } from "react";
import { Zap } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { INVOICE_API } from "./invoiceShared";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import ShortPathDialog, { PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Run extends ShortPathRun { sourceNumber: string | null; billId: number | null; billNumber: string | null; grnNumber: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Make bills by rule": "إنشاء الفواتير بقاعدة",
  "When another company of your group issues an invoice to this one, the bill is made here by itself, with the same number, dates, tax and total.":
    "عندما تُصدر شركة أخرى من مجموعتك فاتورة لهذه الشركة، تُنشأ فاتورة المورد هنا تلقائيًا بالرقم والتواريخ والضريبة والإجمالي نفسها.",
  "Every bill is made by a person.": "ينشئ شخص كل فاتورة.",
  "No bill is made. The list shows which bills the rule would have made.": "لا تُنشأ أي فاتورة. تعرض القائمة الفواتير التي كانت القاعدة ستنشئها.",
  "Bills are made without anyone looking at them first.": "تُنشأ الفواتير دون أن يراجعها أحد أولًا.",
  "Largest bill ({currency})": "أكبر فاتورة ({currency})",
  "Most bills a day": "أقصى عدد فواتير في اليوم",
  "An invoice with goods is billed from the goods receipt it agrees with, so goods are never counted twice. The rule waits up to 30 days for that receipt. Always left to a person: a seller in another country or a free zone, a seller the parent hasn't linked to one of your vendors, and a total or tax that differs from the goods received.":
    "الفاتورة التي فيها بضاعة تُنشأ من استلام البضائع الذي يطابقها، فلا تُحتسب البضاعة مرتين. وتنتظر القاعدة هذا الاستلام حتى 30 يومًا. يُترك دائمًا لشخص: البائع في بلد آخر أو في منطقة حرة، والبائع الذي لم تربطه الشركة الأم بأحد مورديك، والإجمالي أو الضريبة المختلفان عن البضاعة المستلمة.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. Invoices group companies issue from now on appear here within about five minutes.": "لا شيء بعد. تظهر هنا الفواتير التي تصدرها شركات المجموعة من الآن خلال نحو خمس دقائق.",
  "From now on, an invoice of up to {amount} from a group company becomes a bill without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تصبح كل فاتورة حتى {amount} من شركة في المجموعة فاتورة مورد دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Goods receipt {number}": "استلام البضائع {number}",
  "Waiting": "بالانتظار",
  // The reasons the service gives
  "No goods receipt of the order waits for a bill yet": "لا يوجد بعد استلام بضائع لأمر الشراء بانتظار فاتورة",
  "No goods receipt from this company waits for a bill yet": "لا يوجد بعد استلام بضائع من هذه الشركة بانتظار فاتورة",
  "No goods receipt from this company comes to its total yet": "لا يوجد بعد استلام بضائع من هذه الشركة يساوي إجماليها",
  "No goods receipt for it came within 30 days": "لم يصل استلام بضائع لها خلال 30 يومًا",
  "The order it names is with another vendor": "أمر الشراء الذي تذكره مع مورد آخر",
  "Its total isn't what the goods received come to at the order's prices": "لا يساوي إجماليها قيمة البضاعة المستلمة بأسعار أمر الشراء",
  "Its tax isn't the tax on the order": "ضريبتها ليست ضريبة أمر الشراء",
  "Several goods receipts come to its total": "عدة استلامات بضائع تساوي إجماليها",
  "The seller cancelled it, or it is no longer made out to this company": "ألغاها البائع، أو لم تعد صادرة لهذه الشركة",
  "It already has a bill in your books": "لها فاتورة في دفاترك بالفعل",
  "The parent hasn't chosen which vendor this company is in your books": "لم تحدد الشركة الأم أي مورد في دفاترك هو هذه الشركة",
  "It has no lines or no amount": "ليس فيها أسطر أو مبلغ",
  "It comes from another country or a free zone: check how its tax is accounted for": "تأتي من بلد آخر أو من منطقة حرة: راجع كيفية احتساب ضريبتها",
  "Your books are locked for its date": "دفاترك مقفلة لتاريخها",
  "Above the rule's largest bill": "أكبر من الحد الأقصى للقاعدة",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Make bills by rule",
  intro: "When another company of your group issues an invoice to this one, the bill is made here by itself, with the same number, dates, tax and total.",
  modes: {
    OFF: "Every bill is made by a person.",
    TRY: "No bill is made. The list shows which bills the rule would have made.",
    ON: "Bills are made without anyone looking at them first.",
  },
  max: "Largest bill ({currency})",
  perDay: "Most bills a day",
  always: "An invoice with goods is billed from the goods receipt it agrees with, so goods are never counted twice. The rule waits up to 30 days for that receipt. Always left to a person: a seller in another country or a free zone, a seller the parent hasn't linked to one of your vendors, and a total or tax that differs from the goods received.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. Invoices group companies issue from now on appear here within about five minutes.",
  outcomes: { WAITING: "Waiting" },
  confirm: "From now on, an invoice of up to {amount} from a group company becomes a bill without anyone looking first. Switch it on?",
};
const none = () => undefined;

/** The button on Bills from group companies; onClosed: the rule may have made some meanwhile. */
export default function GroupInvoiceBills({ onOpenBill, onClosed }: { onOpenBill: (id: number) => void; onClosed: () => void }) {
  const { access } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={SECONDARY_BUTTON} onClick={() => setOpen(true)}><Zap className="h-4 w-4" /> {td("Make bills by rule")}</button>
      {open && (
        <ShortPathDialog<ShortPathSettings, Run> open canChange={hasPermission(access, "INVOICE:APPROVE")} onClose={() => { setOpen(false); onClosed(); }}
          api={`${INVOICE_API}/group-bills/rule`} texts={TEXTS} td={td} onSettings={none} extra={() => null} extraBody={() => ({})}
          describe={(r) => ({ source: r.sourceNumber, document: r.billId ? r.billNumber : null, notes: [r.grnNumber && td("Goods receipt {number}", { number: r.grnNumber })] })}
          onOpenDocument={(r) => r.billId && onOpenBill(r.billId)}
        />
      )}
    </>
  );
}
