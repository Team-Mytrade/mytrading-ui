// Short path S2: an accepted quotation becomes a confirmed sales order by rule. The switch (Off, Try, On) and what the rule did.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

const API = "/v1/api/sales/quotations/accept-to-order";
/** Who made an order of the rule (SalesOrder.createdBy). */
export const RULE_USER = "RULE-accept-to-order";

interface Settings extends ShortPathSettings { warehouseId: number | null; warehouseName: string | null }
interface Run extends ShortPathRun {
  sourceId: number; sourceNumber: string | null; salesOrderId: number | null; salesOrderNumber: string | null; warehouseName: string | null;
}
interface Warehouse { id: number; name: string }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Accept to order": "من القبول إلى الأمر",
  "When a quotation is accepted, its sales order is made and confirmed by itself, and the stock is reserved. Anything unusual is left to a person, as today.":
    "عند قبول عرض السعر يُنشأ أمر البيع ويُؤكَّد تلقائيًا ويُحجز المخزون. وكل ما هو غير معتاد يُترك لشخص، كما هو الحال اليوم.",
  "Every order is made and confirmed by hand.": "يُنشأ كل أمر ويُؤكَّد يدويًا.",
  "Nothing is made. The list shows which orders the rule would have made.": "لا يُنشأ شيء. تعرض القائمة الأوامر التي كانت القاعدة ستنشئها.",
  "Orders are confirmed without anyone looking at them first.": "تُؤكَّد الأوامر دون أن يراجعها أحد أولًا.",
  "Largest order, with tax ({currency})": "أكبر أمر، شاملًا الضريبة ({currency})",
  "Most orders a day": "أقصى عدد أوامر في اليوم",
  "Pick one in every … to look at": "اختيار واحد من كل … للمراجعة",
  "Take the goods from": "تؤخذ البضاعة من",
  "The one warehouse that has everything": "المستودع الوحيد الذي لديه كل شيء",
  "Always left to a person: an order over the customer's credit, a customer who isn't active, a quotation out of date or without a delivery address, and goods that aren't all in one warehouse.":
    "يُترك دائمًا لشخص: الأمر الذي يتجاوز ائتمان العميل، والعميل غير النشط، والعرض المنتهي أو بلا عنوان تسليم، والبضاعة غير المتوفرة كلها في مستودع واحد.",
  "Only people who may confirm sales orders can change this.": "لا يغيّر هذا إلا من يحق له تأكيد أوامر البيع.",
  "Nothing yet. Quotations accepted from now on appear here within a few minutes.": "لا شيء بعد. تظهر هنا عروض الأسعار المقبولة من الآن خلال بضع دقائق.",
  "From now on, accepted quotations up to {amount} become confirmed orders and reserve stock, without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تصبح عروض الأسعار المقبولة حتى {amount} أوامر مؤكدة وتحجز المخزون، دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Made by the rule": "أنشأته القاعدة",
  // The reasons the service gives
  "No warehouse has all of it": "لا يوجد مستودع لديه كل البضاعة",
  "Several warehouses have all of it, so someone chooses": "لدى عدة مستودعات كل البضاعة، فيختار شخص",
  "The rule's warehouse doesn't have all of it": "ليست كل البضاعة في مستودع القاعدة",
  "Above the rule's largest order": "أكبر من الحد الأقصى للقاعدة",
  "The customer isn't active, or is blocked or on credit hold": "العميل غير نشط أو محظور أو موقوف ائتمانيًا",
  "Over the customer's available credit": "يتجاوز الائتمان المتاح للعميل",
  "The customer's credit limit is in another currency": "حد ائتمان العميل بعملة أخرى",
  "The quotation is out of date": "انتهت صلاحية عرض السعر",
  "The quotation is no longer waiting for its order": "لم يعد عرض السعر ينتظر أمره",
  "The quotation has no delivery address": "لا يوجد عنوان تسليم في عرض السعر",
  "The prices aren't approved": "الأسعار غير معتمدة",
  "The order would be for nothing": "ستكون قيمة الأمر صفرًا",
  "Stock couldn't be read from inventory": "تعذّرت قراءة المخزون",
  "Someone took the order over before it was confirmed": "تولّى شخص الأمر قبل تأكيده",
  "Someone deleted the order before it was confirmed": "حذف شخص الأمر قبل تأكيده",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Accept to order",
  intro: "When a quotation is accepted, its sales order is made and confirmed by itself, and the stock is reserved. Anything unusual is left to a person, as today.",
  modes: {
    OFF: "Every order is made and confirmed by hand.",
    TRY: "Nothing is made. The list shows which orders the rule would have made.",
    ON: "Orders are confirmed without anyone looking at them first.",
  },
  max: "Largest order, with tax ({currency})",
  perDay: "Most orders a day",
  always: "Always left to a person: an order over the customer's credit, a customer who isn't active, a quotation out of date or without a delivery address, and goods that aren't all in one warehouse.",
  noRight: "Only people who may confirm sales orders can change this.",
  empty: "Nothing yet. Quotations accepted from now on appear here within a few minutes.",
  confirm: "From now on, accepted quotations up to {amount} become confirmed orders and reserve stock, without anyone looking first. Switch it on?",
};

/** The mark on an order nobody looked at before it was confirmed. */
export const OrderMadeByRule = ({ createdBy }: { createdBy?: string | null }) => (createdBy === RULE_USER ? <RuleMark label={td("Made by the rule")} /> : null);

export const acceptToOrderLabel = () => td("Accept to order");

export default function AcceptToOrder({ open, canChange, onClose, onOpenOrder }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenOrder: (quotationId: number) => void;
}) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  // As saved, so it still shows to someone who can't read the warehouses
  const [saved, setSaved] = useState<Warehouse | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const onSettings = useCallback((s: Settings) => {
    setSaved(s.warehouseId ? { id: s.warehouseId, name: s.warehouseName ?? `#${s.warehouseId}` } : null);
    setWarehouseId(s.warehouseId ? String(s.warehouseId) : "");
  }, []);
  useEffect(() => {
    if (open && canChange) {
      axios.get<Warehouse[]>("/v1/api/inventory/warehouses").then((r) => setWarehouses(Array.isArray(r.data) ? r.data : [])).catch(() => setWarehouses([]));
    }
  }, [open, canChange]);
  const options = saved && !warehouses.some((w) => w.id === saved.id) ? [saved, ...warehouses] : warehouses;

  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ warehouseId: warehouseId ? Number(warehouseId) : null })}
      extra={(editable) => (
        <label className="w-full text-xs text-slate-600 sm:w-80">{td("Take the goods from")}
          <select className={PATH_INPUT} value={warehouseId} disabled={!editable} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">{td("The one warehouse that has everything")}</option>
            {options.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
      )}
      describe={(r) => ({ source: r.sourceNumber, document: r.salesOrderId ? r.salesOrderNumber : null, notes: [r.warehouseName] })}
      onOpenDocument={(r) => onOpenOrder(r.sourceId)}
    />
  );
}