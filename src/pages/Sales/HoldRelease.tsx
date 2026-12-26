// Short path S7: an order's credit hold is released once the customer's payment brings them back within the limit.
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

const API = "/v1/api/sales/sales-orders/hold-release";
/** Who released a hold of the rule (SalesOrder.creditReleasedBy). */
const RULE_USER = "RULE-hold-release";

interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; paidBy: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Hold released on payment": "رفع الإيقاف عند الدفع",
  "A draft order on credit hold is released once the customer has paid and is within their credit limit again, this order included. It stays a draft: someone still confirms it.":
    "يُرفع إيقاف الائتمان عن أمر البيع المسودة بمجرد أن يدفع العميل ويعود ضمن حده الائتماني، بما في ذلك هذا الأمر. ويبقى الأمر مسودة: ما زال شخص يؤكده.",
  "Credit holds are released by hand.": "يُرفع إيقاف الائتمان يدويًا.",
  "No hold is released. The list shows which ones the rule would have released.": "لا يُرفع أي إيقاف. تعرض القائمة ما كانت القاعدة سترفعه.",
  "Holds are released a minute or two after the payment is recorded, without an approver looking first.": "يُرفع الإيقاف بعد دقيقة أو دقيقتين من تسجيل الدفعة، دون أن يراجعه معتمد أولًا.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most holds released a day": "أقصى عدد مرات رفع في اليوم",
  "The rule counts the customer's open invoices, their other orders that aren't invoiced yet and this order, less money not used yet. The payment must be recorded after the order. A cheque that may not have cleared counts as not paid. Always left to a person: a customer's first order, a customer who isn't active, and an order raised by whoever switched the rule on.":
    "تحسب القاعدة فواتير العميل المفتوحة وأوامره الأخرى التي لم تُفوتر بعد وهذا الأمر، ناقصًا المبالغ غير المستخدمة. ويجب أن تُسجَّل الدفعة بعد الأمر. والشيك الذي قد لا يكون حُصِّل لا يُعد مدفوعًا. ويُترك دائمًا لشخص: أول أمر للعميل، والعميل غير النشط، والأمر الذي أنشأه من شغّل القاعدة.",
  "Only people who may release credit holds can change this.": "لا يغيّر هذا إلا من يحق له رفع إيقاف الائتمان.",
  "Nothing yet. Orders on credit hold appear here once their customer pays.": "لا شيء بعد. تظهر هنا الأوامر الموقوفة ائتمانيًا عندما يدفع عملاؤها.",
  "From now on, credit holds on orders up to {amount} are released once the customer's payment brings them back within the limit, without an approver looking first. Switch it on?":
    "من الآن فصاعدًا يُرفع إيقاف الائتمان عن الأوامر حتى {amount} بمجرد أن تعيد دفعة العميل رصيده ضمن الحد، دون أن يراجعه معتمد أولًا. هل تريد التشغيل؟",
  "Would release": "كانت سترفعه",
  "Released": "رُفع",
  "Waiting": "بالانتظار",
  "Hold released by the rule": "رفعت القاعدة الإيقاف",
  "Open the order": "افتح الأمر",
  "Paid by {receipts}": "مدفوع بالسند {receipts}",
  // The reasons the service gives
  "Still over the credit limit after the payment": "ما زال متجاوزًا الحد الائتماني بعد الدفعة",
  "Paid by a cheque that may not have cleared yet": "مدفوع بشيك قد لا يكون حُصِّل بعد",
  "The payment was taken back": "أُلغيت الدفعة",
  "Not within the credit limit after 60 days": "لم يعد ضمن الحد الائتماني بعد 60 يومًا",
  "The customer's first order": "أول أمر للعميل",
  "The rule's owner raised the order, so someone else releases its credit hold": "أنشأ صاحب القاعدة هذا الأمر، فيرفع شخص آخر إيقافه الائتماني",
  "Someone released the hold or changed the order first": "رفع شخص الإيقاف أو غيّر الأمر أولًا",
  "Someone deleted the order first": "حذف شخص الأمر أولًا",
  "The order was being changed": "كان الأمر قيد التعديل",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Hold released on payment",
  intro: "A draft order on credit hold is released once the customer has paid and is within their credit limit again, this order included. It stays a draft: someone still confirms it.",
  modes: {
    OFF: "Credit holds are released by hand.",
    TRY: "No hold is released. The list shows which ones the rule would have released.",
    ON: "Holds are released a minute or two after the payment is recorded, without an approver looking first.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most holds released a day",
  always: "The rule counts the customer's open invoices, their other orders that aren't invoiced yet and this order, less money not used yet. The payment must be recorded after the order. A cheque that may not have cleared counts as not paid. Always left to a person: a customer's first order, a customer who isn't active, and an order raised by whoever switched the rule on.",
  noRight: "Only people who may release credit holds can change this.",
  empty: "Nothing yet. Orders on credit hold appear here once their customer pays.",
  confirm: "From now on, credit holds on orders up to {amount} are released once the customer's payment brings them back within the limit, without an approver looking first. Switch it on?",
  outcomes: { WOULD: "Would release", DONE: "Released", WAITING: "Waiting" },
};

const nothing = () => undefined;

export const holdReleaseLabel = () => td("Hold released on payment");

/** The mark on an order whose credit hold the rule released. */
export const HoldReleasedByRule = ({ releasedBy }: { releasedBy?: string | null }) => (releasedBy === RULE_USER ? <RuleMark label={td("Hold released by the rule")} /> : null);

export default function HoldRelease({ open, canChange, onClose, onOpenOrder }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenOrder: (orderId: number) => void;
}) {
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={nothing}
      extraBody={() => ({})} extra={() => <span />}
      describe={(r) => ({ source: r.sourceNumber, document: r.sourceNumber ? td("Open the order") : null, notes: [r.paidBy && td("Paid by {receipts}", { receipts: r.paidBy })] })}
      onOpenDocument={(r) => onOpenOrder(r.sourceId)}
    />
  );
}
