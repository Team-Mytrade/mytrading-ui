// Short path S8: an order a customer placed in the portal is confirmed by rule. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import WarehouseChoice, { Warehouse } from "../../shortpaths/WarehouseChoice";

const API = "/v1/api/sales/sales-orders/portal-confirm";
/** Who confirmed an order of the rule (SalesOrder.confirmedBy). */
const RULE_USER = "RULE-portal-auto-confirm";

interface Settings extends ShortPathSettings { warehouseId: number | null; warehouseName: string | null }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; warehouseName: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Confirm portal orders": "تأكيد طلبات البوابة",
  "An order a customer places in the customer portal is confirmed, and its stock is reserved, when nothing about it needs a person. Anything unusual stays a draft, as today.":
    "الطلب الذي يرسله العميل من بوابة العملاء يُؤكَّد ويُحجز مخزونه عندما لا يحتاج شيء فيه إلى شخص. وكل ما هو غير معتاد يبقى مسودة، كما هو الحال اليوم.",
  "Portal orders are confirmed by hand.": "تُؤكَّد طلبات البوابة يدويًا.",
  "Nothing is confirmed. The list shows which orders the rule would have confirmed.": "لا يُؤكَّد شيء. تعرض القائمة الأوامر التي كانت القاعدة ستؤكدها.",
  "Portal orders are confirmed about 10 minutes after they are placed, without anyone looking at them first. Until then the customer can still cancel.":
    "تُؤكَّد طلبات البوابة بعد نحو 10 دقائق من إرسالها، دون أن يراجعها أحد أولًا. وحتى ذلك الحين يمكن للعميل إلغاؤها.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Pick one in every … to look at": "اختيار واحد من كل … للمراجعة",
  "The 10 minutes start again when someone in the office changes the order. The customer gets the usual confirmation email. Always left to a person: a customer's first order, a customer who isn't active or is over their credit limit, an order with a note from the customer, a proforma invoice or a wanted-by date more than 30 days ahead, an order the office made cheaper than the portal sells it for, and goods that aren't all in one warehouse.":
    "تبدأ الدقائق العشر من جديد عندما يغيّر أحد في المكتب الأمر. ويصل العميل بريد التأكيد المعتاد. ويُترك دائمًا لشخص: أول أمر للعميل، والعميل غير النشط أو المتجاوز لحده الائتماني، والأمر الذي فيه ملاحظة من العميل أو له فاتورة مبدئية أو مطلوب بعد أكثر من 30 يومًا، والأمر الذي جعله المكتب أرخص من سعر البوابة، والبضاعة غير المتوفرة كلها في مستودع واحد.",
  "Only people who may confirm sales orders can change this.": "لا يغيّر هذا إلا من يحق له تأكيد أوامر البيع.",
  "Nothing yet. Orders placed in the portal from now on appear here.": "لا شيء بعد. تظهر هنا الطلبات المرسلة من البوابة من الآن.",
  "From now on, portal orders up to {amount} are confirmed and reserve stock about 10 minutes after they are placed, without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تُؤكَّد طلبات البوابة حتى {amount} وتحجز المخزون بعد نحو 10 دقائق من إرسالها، دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Would confirm": "كانت ستُؤكَّد",
  "Confirmed": "أُكِّدت",
  "Confirmed by rule": "أُكِّد بالقاعدة",
  "Open the order": "افتح الأمر",
  // The reasons the service gives
  "The customer's first order": "أول أمر للعميل",
  "The customer wrote a note": "كتب العميل ملاحظة",
  "Wanted more than 30 days from now": "مطلوب بعد أكثر من 30 يومًا",
  "It has a proforma invoice, so it may wait for the payment": "له فاتورة مبدئية، فقد يكون بانتظار الدفع",
  "A line isn't from the catalogue, so its price can't be checked": "بند ليس من الكتالوج، فلا يمكن التحقق من سعره",
  "The order is cheaper than the portal sells it for": "الأمر أرخص من سعر البوابة",
  "The order has no delivery address": "لا يوجد عنوان تسليم في الأمر",
  "The order was being changed": "كان الأمر قيد التعديل",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Confirm portal orders",
  intro: "An order a customer places in the customer portal is confirmed, and its stock is reserved, when nothing about it needs a person. Anything unusual stays a draft, as today.",
  modes: {
    OFF: "Portal orders are confirmed by hand.",
    TRY: "Nothing is confirmed. The list shows which orders the rule would have confirmed.",
    ON: "Portal orders are confirmed about 10 minutes after they are placed, without anyone looking at them first. Until then the customer can still cancel.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "The 10 minutes start again when someone in the office changes the order. The customer gets the usual confirmation email. Always left to a person: a customer's first order, a customer who isn't active or is over their credit limit, an order with a note from the customer, a proforma invoice or a wanted-by date more than 30 days ahead, an order the office made cheaper than the portal sells it for, and goods that aren't all in one warehouse.",
  noRight: "Only people who may confirm sales orders can change this.",
  empty: "Nothing yet. Orders placed in the portal from now on appear here.",
  confirm: "From now on, portal orders up to {amount} are confirmed and reserve stock about 10 minutes after they are placed, without anyone looking first. Switch it on?",
  outcomes: { WOULD: "Would confirm", DONE: "Confirmed" },
};

export const portalAutoConfirmLabel = () => td("Confirm portal orders");

/** The mark on a portal order nobody looked at before it was confirmed. */
export const PortalConfirmedByRule = ({ confirmedBy }: { confirmedBy?: string | null }) => (confirmedBy === RULE_USER ? <RuleMark label={td("Confirmed by rule")} /> : null);

export default function PortalAutoConfirm({ open, canChange, onClose, onOpenOrder }: {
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
      describe={(r) => ({ source: r.sourceNumber, document: r.sourceNumber ? td("Open the order") : null, notes: [r.warehouseName] })}
      onOpenDocument={(r) => onOpenOrder(r.sourceId)}
    />
  );
}
