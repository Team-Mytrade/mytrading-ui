// Short path S6: an order is confirmed once its proforma invoice is paid in full. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import WarehouseChoice, { Warehouse } from "../../shortpaths/WarehouseChoice";

const API = "/v1/api/sales/sales-orders/on-payment";
/** Who confirmed an order of the rule (SalesOrder.confirmedBy). */
const RULE_USER = "RULE-confirm-on-payment";

interface Settings extends ShortPathSettings { warehouseId: number | null; warehouseName: string | null }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; warehouseName: string | null; paidBy: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Confirm on payment": "التأكيد عند الدفع",
  "A draft order whose proforma invoice the customer has paid in full is confirmed, and its stock is reserved. An order paid in part waits for the rest. Anything unusual stays a draft, as today.":
    "أمر البيع المسودة الذي دفع العميل فاتورته المبدئية كاملة يُؤكَّد ويُحجز مخزونه. والأمر المدفوع جزئيًا ينتظر الباقي. وكل ما هو غير معتاد يبقى مسودة، كما هو الحال اليوم.",
  "Paid orders are confirmed by hand.": "تُؤكَّد الأوامر المدفوعة يدويًا.",
  "Nothing is confirmed. The list shows which orders the rule would have confirmed.": "لا يُؤكَّد شيء. تعرض القائمة الأوامر التي كانت القاعدة ستؤكدها.",
  "Paid orders are confirmed a few minutes after the money is recorded, without an approver looking at them first.":
    "تُؤكَّد الأوامر المدفوعة بعد دقائق من تسجيل المبلغ، دون أن يراجعها معتمد أولًا.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Pick one in every … to look at": "اختيار واحد من كل … للمراجعة",
  "The money counts when its receipt names the proforma number, in the reference or the notes: Record advance on the proforma fills it in. A credit hold is released only when this order alone caused it. Always left to a person: a customer's first order, a customer who isn't active or is over their credit limit without this order, money in another currency, a receipt that names several proformas, an ordinary cheque, and goods that aren't all in one warehouse.":
    "يُحتسب المبلغ عندما يذكر سند القبض رقم الفاتورة المبدئية في المرجع أو الملاحظات: زر «تسجيل دفعة مقدمة» في الفاتورة المبدئية يملؤه. ولا يُرفع إيقاف الائتمان إلا إذا كان هذا الأمر وحده سببه. ويُترك دائمًا لشخص: أول أمر للعميل، والعميل غير النشط أو المتجاوز لحده الائتماني دون هذا الأمر، والمبلغ بعملة أخرى، والسند الذي يذكر عدة فواتير مبدئية، والشيك العادي، والبضاعة غير المتوفرة كلها في مستودع واحد.",
  "Only people who may confirm sales orders can change this.": "لا يغيّر هذا إلا من يحق له تأكيد أوامر البيع.",
  "Nothing yet. Orders whose proforma is paid from now on appear here.": "لا شيء بعد. تظهر هنا الأوامر التي تُدفع فواتيرها المبدئية من الآن.",
  "From now on, orders up to {amount} are confirmed and reserve stock once their proforma is paid in full, without an approver looking first. Switch it on?":
    "من الآن فصاعدًا تُؤكَّد الأوامر حتى {amount} وتحجز المخزون بمجرد دفع فاتورتها المبدئية كاملة، دون أن يراجعها معتمد أولًا. هل تريد التشغيل؟",
  "Would confirm": "كانت ستُؤكَّد",
  "Confirmed": "أُكِّدت",
  "Waiting": "بالانتظار",
  "Confirmed on payment": "أُكِّد عند الدفع",
  "Open the order": "افتح الأمر",
  "Paid by {receipts}": "مدفوع بالسند {receipts}",
  // The reasons the service gives; more follows one of them after a colon
  "Not paid in full yet": "لم يُدفع كاملًا بعد",
  "Not paid in full within 60 days": "لم يُدفع كاملًا خلال 60 يومًا",
  "A cheque for it hasn't cleared yet": "شيك الدفع لم يُحصَّل بعد",
  "Paid by cheque, so someone decides when it has cleared": "مدفوع بشيك، فيقرر شخص متى حُصِّل",
  "The payment names several proformas": "يذكر السند عدة فواتير مبدئية",
  "The payment is another customer's": "المبلغ من عميل آخر",
  "Paid in another currency than the order's": "مدفوع بعملة غير عملة الأمر",
  "The customer's first order": "أول أمر للعميل",
  "The customer is over their credit limit without this order": "العميل متجاوز لحده الائتماني دون هذا الأمر",
  "The order has no delivery address": "لا يوجد عنوان تسليم في الأمر",
  "The order was being changed": "كان الأمر قيد التعديل",
};
const words = pathWords(AR);
/** A reason with a detail after a colon keeps the detail and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

const TEXTS: PathTexts = {
  title: "Confirm on payment",
  intro: "A draft order whose proforma invoice the customer has paid in full is confirmed, and its stock is reserved. An order paid in part waits for the rest. Anything unusual stays a draft, as today.",
  modes: {
    OFF: "Paid orders are confirmed by hand.",
    TRY: "Nothing is confirmed. The list shows which orders the rule would have confirmed.",
    ON: "Paid orders are confirmed a few minutes after the money is recorded, without an approver looking at them first.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "The money counts when its receipt names the proforma number, in the reference or the notes: Record advance on the proforma fills it in. A credit hold is released only when this order alone caused it. Always left to a person: a customer's first order, a customer who isn't active or is over their credit limit without this order, money in another currency, a receipt that names several proformas, an ordinary cheque, and goods that aren't all in one warehouse.",
  noRight: "Only people who may confirm sales orders can change this.",
  empty: "Nothing yet. Orders whose proforma is paid from now on appear here.",
  confirm: "From now on, orders up to {amount} are confirmed and reserve stock once their proforma is paid in full, without an approver looking first. Switch it on?",
  outcomes: { WOULD: "Would confirm", DONE: "Confirmed", WAITING: "Waiting" },
};

export const confirmOnPaymentLabel = () => td("Confirm on payment");

/** The mark on an order that was confirmed because it was paid. */
export const ConfirmedOnPayment = ({ confirmedBy }: { confirmedBy?: string | null }) => (confirmedBy === RULE_USER ? <RuleMark label={td("Confirmed on payment")} /> : null);

export default function ConfirmOnPayment({ open, canChange, onClose, onOpenOrder }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenOrder: (orderId: number) => void;
}) {
  const [saved, setSaved] = useState<Warehouse | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const onSettings = useCallback((s: Settings) => {
    setSaved(s.warehouseId ? { id: s.warehouseId, name: s.warehouseName ?? `#${s.warehouseId}` } : null);
    setWarehouseId(s.warehouseId ? String(s.warehouseId) : "");
  }, []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ warehouseId: warehouseId ? Number(warehouseId) : null })}
      extra={(editable) => <WarehouseChoice open={open} editable={editable} saved={saved} value={warehouseId} onChange={setWarehouseId} td={td} />}
      describe={(r) => ({ source: r.sourceNumber, document: r.sourceNumber ? td("Open the order") : null, notes: [r.paidBy && td("Paid by {receipts}", { receipts: r.paidBy }), r.warehouseName] })}
      onOpenDocument={(r) => onOpenOrder(r.sourceId)}
    />
  );
}
