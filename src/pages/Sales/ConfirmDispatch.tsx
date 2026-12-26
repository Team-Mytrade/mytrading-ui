// Short path S4: goods that leave straight away are sent out as their order is confirmed. The switch, and the tick in Confirm Order.
import { useEffect, useState } from "react";
import axios from "axios";
import { CheckIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { PATH_INPUT, pathWords } from "../../shortpaths/ShortPathDialog";
import { apiError } from "../Invoice/invoiceShared";
import { ActionButton } from "../Invoice/invoiceUi";

const API = "/v1/api/sales/sales-orders";

interface Settings { on: boolean; changedBy: string | null; changedAt: string | null }
type Reason = "SERVICES" | "NO_STOCK" | "TRACKED" | "WAREHOUSE" | "UNKNOWN";
interface Offer { on: boolean; reason: Reason | null }
export type Handover = "COLLECTED" | "OWN_VEHICLE";
/** What is sent with the confirm; null: only confirm. */
export interface SendNow { handover: Handover; vehicleNumber: string }
export interface ConfirmDispatchResult<O> { order: O; dispatch: { id: number; dispatchNumber: string } | null; dispatchError: string | null }

// This feature's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Confirm and dispatch": "التأكيد والإرسال معًا",
  "For goods that leave straight away: collected by the customer, or on your own vehicle. Confirm Order gets a tick, Send the goods now, that confirms the order and sends all its goods with one click.":
    "للبضاعة التي تخرج فورًا: يستلمها العميل بنفسه أو تُنقل بمركبتكم. يظهر في «تأكيد الطلب» خيار «إرسال البضاعة الآن» الذي يؤكد الأمر ويرسل كل بضاعته بنقرة واحدة.",
  "Offer it in Confirm Order": "إتاحته في تأكيد الطلب",
  "Someone ticks it each time; nothing is sent by itself. All the usual checks on credit and stock still apply. Orders with services, goods with serial numbers and goods in batches a person must choose from are confirmed first and dispatched after, as today.":
    "يختاره شخص في كل مرة، ولا يُرسل شيء من تلقاء نفسه. وتبقى كل فحوص الائتمان والمخزون المعتادة سارية. أما الأوامر التي فيها خدمات، والبضاعة ذات الأرقام التسلسلية، والبضاعة التي يجب أن يختار شخص دفعتها، فتُؤكَّد أولًا ثم تُرسل، كما هو الحال اليوم.",
  "Only people who may confirm sales orders can change this.": "لا يغيّر هذا إلا من يحق له تأكيد أوامر البيع.",
  "Last changed by {name}, {when}.": "آخر تغيير: {name}، {when}.",
  "Send the goods now": "إرسال البضاعة الآن",
  "The order is confirmed and all its goods leave the stock at once, ready to invoice.": "يُؤكَّد الأمر وتخرج كل بضاعته من المخزون فورًا، وتصبح جاهزة للفوترة.",
  "Who takes the goods?": "من يأخذ البضاعة؟",
  "The customer collects them": "يستلمها العميل",
  "Our own vehicle": "مركبتنا",
  "Vehicle number (optional)": "رقم المركبة (اختياري)",
  "Confirm and send": "تأكيد وإرسال",
  "Sending the goods now isn't possible: the order has services on it.": "لا يمكن إرسال البضاعة الآن: في الأمر خدمات.",
  "Sending the goods now isn't possible: nothing on the order is kept in stock.": "لا يمكن إرسال البضاعة الآن: لا شيء في الأمر محفوظ في المخزون.",
  "Sending the goods now isn't possible: some goods have serial numbers, or batches a person must choose from.": "لا يمكن إرسال البضاعة الآن: لبعض البضاعة أرقام تسلسلية أو دفعات يجب أن يختار شخص منها.",
  "Some goods are kept in batches: choose the warehouse to see whether they can be sent now.": "بعض البضاعة متابَعة بالدفعات: اختر المستودع لمعرفة هل يمكن إرسالها الآن.",
  "Sending the goods now isn't possible: the products couldn't be read just now.": "لا يمكن إرسال البضاعة الآن: تعذّرت قراءة المنتجات.",
  "Order confirmed and goods sent": "أُكِّد الأمر وأُرسلت البضاعة",
  "Dispatch {number}; it can now be invoiced.": "الإرسال {number}؛ يمكن الآن فوترته.",
  "Order confirmed, but the goods were not sent": "أُكِّد الأمر، لكن البضاعة لم تُرسل",
  "Dispatch {number} is a draft; confirm it from the list.": "الإرسال {number} مسودة؛ أكّده من القائمة.",
};
const td = pathWords(AR);

const WHY_NOT: Record<Reason, string> = {
  SERVICES: "Sending the goods now isn't possible: the order has services on it.",
  NO_STOCK: "Sending the goods now isn't possible: nothing on the order is kept in stock.",
  TRACKED: "Sending the goods now isn't possible: some goods have serial numbers, or batches a person must choose from.",
  WAREHOUSE: "Some goods are kept in batches: choose the warehouse to see whether they can be sent now.",
  UNKNOWN: "Sending the goods now isn't possible: the products couldn't be read just now.",
};

export const confirmDispatchLabel = () => td("Confirm and dispatch");
export const confirmAndSendLabel = () => td("Confirm and send");

/** Tells what happened; true when the goods went out. */
export const showConfirmDispatchResult = (result: ConfirmDispatchResult<unknown>): boolean => {
  const number = result.dispatch?.dispatchNumber ?? "";
  if (!result.dispatchError) {
    ToasterService.success(td("Order confirmed and goods sent"), td("Dispatch {number}; it can now be invoiced.", { number }));
    return true;
  }
  ToasterService.error(td("Order confirmed, but the goods were not sent"),
    [result.dispatchError.replace(/[^.!?]$/, "$&."), number && td("Dispatch {number} is a draft; confirm it from the list.", { number })].filter(Boolean).join(" "));
  return false;
};

/** The tick in Confirm Order; nothing at all when the company doesn't use it. */
export function SendNowChoice({ orderId, warehouseId, value, onChange }: { orderId: number; warehouseId: number | null; value: SendNow | null; onChange: (value: SendNow | null) => void }) {
  const [read, setRead] = useState<{ orderId: number; offer: Offer } | null>(null);
  useEffect(() => {
    let current = true;
    axios.get<Offer>(`${API}/${orderId}/confirm-dispatch`, { params: warehouseId ? { warehouseId } : {} }).then((r) => {
      if (!current) return;
      setRead({ orderId, offer: r.data });
      // Ticked for one warehouse, not possible from the other
      if (r.data.reason) onChange(null);
    }).catch(() => undefined); // an older server doesn't have it: the order is confirmed as before
    return () => { current = false; };
  }, [orderId, warehouseId, onChange]);

  const offer = read?.orderId === orderId ? read.offer : null;
  if (!offer?.on) return null;
  if (offer.reason) return <p className="text-xs text-slate-500 dark:text-slate-400">{td(WHY_NOT[offer.reason] ?? WHY_NOT.UNKNOWN)}</p>;
  return (
    <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-gray-700">
      <label className="flex cursor-pointer items-start gap-2">
        <input type="checkbox" className="mt-0.5" checked={value !== null}
          onChange={(e) => onChange(e.target.checked ? { handover: "COLLECTED", vehicleNumber: "" } : null)} />
        <span>
          <span className="font-medium text-slate-800 dark:text-gray-100">{td("Send the goods now")}</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">{td("The order is confirmed and all its goods leave the stock at once, ready to invoice.")}</span>
        </span>
      </label>
      {value && (
        <div className="mt-3 space-y-3 ps-6">
          <div role="radiogroup" aria-label={td("Who takes the goods?")} className="flex flex-wrap gap-x-5 gap-y-1 text-slate-700 dark:text-gray-200">
            {([["COLLECTED", "The customer collects them"], ["OWN_VEHICLE", "Our own vehicle"]] as [Handover, string][]).map(([id, label]) => (
              <label key={id} className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="sendNowHandover" checked={value.handover === id} onChange={() => onChange({ ...value, handover: id })} />
                {td(label)}
              </label>
            ))}
          </div>
          <label className="block text-xs text-slate-600 dark:text-slate-300">{td("Vehicle number (optional)")}
            <input type="text" maxLength={50} className={PATH_INPUT} value={value.vehicleNumber} onChange={(e) => onChange({ ...value, vehicleNumber: e.target.value })} />
          </label>
        </div>
      )}
    </div>
  );
}

/** The company's switch. */
export default function ConfirmDispatch({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    axios.get<Settings>(`${API}/confirm-dispatch/settings`).then((r) => { setSaved(r.data); setOn(r.data.on); })
      .catch((err) => { setSaved(null); ToasterService.error(td("It could not be read"), apiError(err, t("Please try again."))); });
  }, [open]);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(`${API}/confirm-dispatch/settings`, { on });
      setSaved(data);
      setOn(data.on);
      ToasterService.success(td("Saved."));
    } catch (err) {
      ToasterService.error(td("It could not be saved"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PaginatedPopup isOpen={open} title={td("Confirm and dispatch")} onClose={onClose} maxWidthClassName="max-w-xl" content={
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {td("For goods that leave straight away: collected by the customer, or on your own vehicle. Confirm Order gets a tick, Send the goods now, that confirms the order and sends all its goods with one click.")}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-gray-100">
            <input type="checkbox" checked={on} disabled={!canChange || !saved} onChange={(e) => setOn(e.target.checked)} />
            {td("Offer it in Confirm Order")}
          </label>
          {canChange && <ActionButton tone="primary" icon={CheckIcon} label={td("Save")} disabled={busy || !saved || saved.on === on} onClick={() => void save()} />}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {td("Someone ticks it each time; nothing is sent by itself. All the usual checks on credit and stock still apply. Orders with services, goods with serial numbers and goods in batches a person must choose from are confirmed first and dispatched after, as today.")}{" "}
          {saved?.changedBy && saved.changedAt && td("Last changed by {name}, {when}.", { name: saved.changedBy, when: formatDateTime(saved.changedAt) })}{" "}
          {!canChange && td("Only people who may confirm sales orders can change this.")}
        </p>
      </div>
    } />
  );
}
