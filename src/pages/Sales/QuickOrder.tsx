// Short path S1: a repeat customer's ordinary order is confirmed as it is saved. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import WarehouseChoice, { Warehouse } from "../../shortpaths/WarehouseChoice";

const API = "/v1/api/sales/sales-orders/quick-order";
/** Who confirmed an order of the rule (SalesOrder.confirmedBy). */
export const RULE_USER = "RULE-quick-order";

interface Settings extends ShortPathSettings { warehouseId: number | null; warehouseName: string | null }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; warehouseName: string | null }
/** What the rule did with an order, in the answer to saving it. */
export interface QuickOrderResult { outcome: "DONE" | "LEFT"; reason: string | null; warehouseName: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Quick order": "الأمر السريع",
  "A repeat customer's ordinary order, saved without a quotation, is confirmed as it is saved, and its stock is reserved. Anything unusual stays a draft, as today.":
    "أمر العميل المتكرر العادي، المحفوظ دون عرض سعر، يُؤكَّد عند حفظه ويُحجز مخزونه. وكل ما هو غير معتاد يبقى مسودة، كما هو الحال اليوم.",
  "Orders are made from quotations, saved as drafts and confirmed by hand.": "تُنشأ الأوامر من عروض الأسعار وتُحفظ كمسودات وتُؤكَّد يدويًا.",
  "New orders can be made without a quotation. Nothing is confirmed: the list shows which orders the rule would have confirmed.":
    "يمكن إنشاء أوامر جديدة بدون عرض سعر. لا يُؤكَّد شيء: تعرض القائمة الأوامر التي كانت القاعدة ستؤكدها.",
  "New orders can be made without a quotation, and are confirmed as they are saved, without an approver looking at them first.":
    "يمكن إنشاء أوامر جديدة بدون عرض سعر، وتُؤكَّد عند حفظها دون أن يراجعها معتمد أولًا.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Pick one in every … to look at": "اختيار واحد من كل … للمراجعة",
  "Always left to a person: a customer who hasn't ordered in the last 12 months or isn't active, an order over the customer's credit, a price below the price list and not over the margin floor, a line that isn't from the catalogue, and goods that aren't all in one warehouse.":
    "يُترك دائمًا لشخص: العميل الذي لم يطلب خلال آخر 12 شهرًا أو غير النشط، والأمر الذي يتجاوز ائتمان العميل، والسعر الأقل من قائمة الأسعار وغير الأعلى من الحد الأدنى للهامش، والبند الذي ليس من الكتالوج، والبضاعة غير المتوفرة كلها في مستودع واحد.",
  "Only people who may confirm sales orders can change this.": "لا يغيّر هذا إلا من يحق له تأكيد أوامر البيع.",
  "Nothing yet. Orders saved from now on appear here.": "لا شيء بعد. تظهر هنا الأوامر المحفوظة من الآن.",
  "From now on, repeat customers' orders up to {amount} are confirmed and reserve stock as soon as they are saved, without an approver looking first. Switch it on?":
    "من الآن فصاعدًا تُؤكَّد أوامر العملاء المتكررين حتى {amount} وتحجز المخزون فور حفظها، دون أن يراجعها معتمد أولًا. هل تريد التشغيل؟",
  "Would confirm": "كانت ستُؤكَّد",
  "Confirmed": "أُكِّدت",
  "Being confirmed": "قيد التأكيد",
  "Confirmed by the rule": "أكدته القاعدة",
  "Open the order": "افتح الأمر",
  "Sales order saved and confirmed": "حُفظ أمر البيع وأُكِّد",
  "The stock is reserved in {warehouse}.": "حُجز المخزون في {warehouse}.",
  "Sales order saved as a draft": "حُفظ أمر البيع كمسودة",
  "Someone has to confirm it: {reason}.": "يجب أن يؤكده شخص: {reason}.",
  "Order saved and confirmed for {customer}.": "حُفظ الطلب وأُكِّد للعميل {customer}.",
  // The reasons the service gives
  "The customer hasn't ordered in the last 12 months": "لم يطلب العميل خلال آخر 12 شهرًا",
  "A line isn't from the catalogue, so its price can't be checked": "أحد البنود ليس من الكتالوج فلا يمكن التحقق من سعره",
  "A price is under the company's margin floor": "أحد الأسعار أقل من الحد الأدنى لهامش الشركة",
  "A price needs an approver": "أحد الأسعار يحتاج إلى معتمد",
  "A line has no list price to compare with": "أحد البنود بلا سعر في القائمة للمقارنة به",
  "A price is below the price list": "أحد الأسعار أقل من قائمة الأسعار",
  "The order has no delivery address": "لا يوجد عنوان تسليم في الأمر",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Quick order",
  intro: "A repeat customer's ordinary order, saved without a quotation, is confirmed as it is saved, and its stock is reserved. Anything unusual stays a draft, as today.",
  modes: {
    OFF: "Orders are made from quotations, saved as drafts and confirmed by hand.",
    TRY: "New orders can be made without a quotation. Nothing is confirmed: the list shows which orders the rule would have confirmed.",
    ON: "New orders can be made without a quotation, and are confirmed as they are saved, without an approver looking at them first.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "Always left to a person: a customer who hasn't ordered in the last 12 months or isn't active, an order over the customer's credit, a price below the price list and not over the margin floor, a line that isn't from the catalogue, and goods that aren't all in one warehouse.",
  noRight: "Only people who may confirm sales orders can change this.",
  empty: "Nothing yet. Orders saved from now on appear here.",
  confirm: "From now on, repeat customers' orders up to {amount} are confirmed and reserve stock as soon as they are saved, without an approver looking first. Switch it on?",
  outcomes: { WOULD: "Would confirm", DONE: "Confirmed", WAITING: "Being confirmed" },
};

/** The mark on an order no approver looked at before it was confirmed. */
export const ConfirmedByRule = ({ confirmedBy }: { confirmedBy?: string | null }) => (confirmedBy === RULE_USER ? <RuleMark label={td("Confirmed by the rule")} /> : null);

export const quickOrderLabel = () => td("Quick order");

/** What to tell whoever saved the order; null when the rule had nothing to do with it. */
export const quickOrderMessage = (result?: QuickOrderResult | null): { title: string; text: string } | null => {
  if (!result) return null;
  return result.outcome === "DONE"
    ? { title: td("Sales order saved and confirmed"), text: result.warehouseName ? td("The stock is reserved in {warehouse}.", { warehouse: result.warehouseName }) : "" }
    : { title: td("Sales order saved as a draft"), text: td("Someone has to confirm it: {reason}.", { reason: td(result.reason ?? "").replace(/\.$/, "") }) };
};
export const quickOrderSaved = (customer: string) => td("Order saved and confirmed for {customer}.", { customer });

export default function QuickOrder({ open, canChange, onClose, onOpenOrder }: {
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