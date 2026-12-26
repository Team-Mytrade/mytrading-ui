// Short path I1: the only batch in a warehouse is used without anyone choosing it. The company's switch, on the Batches page.
import { useEffect, useState } from "react";
import axios from "axios";
import { CheckIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { pathWords } from "../../shortpaths/ShortPathDialog";
import { apiError } from "../Invoice/invoiceShared";
import { ActionButton } from "../Invoice/invoiceUi";

const API = "/v1/api/inventory/batches/single/settings";

interface Settings { on: boolean; changedBy: string | null; changedAt: string | null }

// This feature's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Only batch": "الدفعة الوحيدة",
  "When a warehouse has just one batch of a product, there is nothing to choose: that batch is used.":
    "عندما لا يوجد في المستودع سوى دفعة واحدة من المنتج فلا شيء للاختيار: تُستخدم تلك الدفعة.",
  "Use the only batch without asking": "استخدام الدفعة الوحيدة دون سؤال",
  "At the till, the batch is filled in and shown; the cashier can still change it.": "عند نقطة البيع تُملأ الدفعة وتُعرض، ويمكن للكاشير تغييرها.",
  "In Confirm Order, Send the goods now can be used for goods kept in batches too, when that rule is on in Sales Orders.":
    "في «تأكيد الطلب» يمكن استخدام «إرسال البضاعة الآن» للبضاعة المتابَعة بالدفعات أيضًا، عندما تكون تلك القاعدة مفعّلة في أوامر البيع.",
  "A person still chooses when another batch is in the warehouse, even an expired one, when some of the product lies there outside its batches, when the batch holds too little, or when it expires too soon for the customer.":
    "يبقى الاختيار لشخص إذا كانت في المستودع دفعة أخرى ولو منتهية، أو كان بعض المنتج فيه خارج دفعاته، أو كانت الدفعة لا تكفي، أو تنتهي صلاحيتها أبكر مما يقبله العميل.",
  "Only people who may approve in inventory can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المخزون.",
  "Last changed by {name}, {when}.": "آخر تغيير: {name}، {when}.",
};
const td = pathWords(AR);

export const singleBatchLabel = () => td("Only batch");

export default function SingleBatch({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    axios.get<Settings>(API).then((r) => { setSaved(r.data); setOn(r.data.on); })
      .catch((err) => { setSaved(null); ToasterService.error(td("It could not be read"), apiError(err, t("Please try again."))); });
  }, [open]);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(API, { on });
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
    <PaginatedPopup isOpen={open} title={td("Only batch")} onClose={onClose} maxWidthClassName="max-w-xl" content={
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {td("When a warehouse has just one batch of a product, there is nothing to choose: that batch is used.")}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-gray-100">
            <input type="checkbox" checked={on} disabled={!canChange || !saved} onChange={(e) => setOn(e.target.checked)} />
            {td("Use the only batch without asking")}
          </label>
          {canChange && <ActionButton tone="primary" icon={CheckIcon} label={td("Save")} disabled={busy || !saved || saved.on === on} onClick={() => void save()} />}
        </div>
        <ul className="list-disc space-y-1 ps-5 text-sm text-slate-600 dark:text-gray-300">
          <li>{td("At the till, the batch is filled in and shown; the cashier can still change it.")}</li>
          <li>{td("In Confirm Order, Send the goods now can be used for goods kept in batches too, when that rule is on in Sales Orders.")}</li>
        </ul>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {td("A person still chooses when another batch is in the warehouse, even an expired one, when some of the product lies there outside its batches, when the batch holds too little, or when it expires too soon for the customer.")}{" "}
          {saved?.changedBy && saved.changedAt && td("Last changed by {name}, {when}.", { name: saved.changedBy, when: formatDateTime(saved.changedAt) })}{" "}
          {!canChange && td("Only people who may approve in inventory can change this.")}
        </p>
      </div>
    } />
  );
}
