// FIN-9: what keeping stock costs the company, and what it calls slow and excess stock.
import React, { useEffect, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../../components/common/unpopup";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../Invoice/invoiceShared";
import { DialogFooter } from "../../Invoice/invoiceUi";
import { t } from "../../../i18n/i18n";

export const HOLDING_COST_API = "/v1/api/inventory/reports/holding-cost";
export const SLOW_AFTER = [30, 60, 90, 180, 365];

export interface HoldingCostSettings {
  holdingCostRate: number | null;
  slowAfterDays: number;
  coverDays: number;
}

interface Props {
  isOpen: boolean;
  settings: HoldingCostSettings | null;
  onClose: () => void;
  onSaved: () => void;
}

const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white";

const HoldingCostDialog: React.FC<Props> = ({ isOpen, settings, onClose, onSaved }) => {
  const [rate, setRate] = useState("");
  const [slow, setSlow] = useState("90");
  const [cover, setCover] = useState("60");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRate(settings?.holdingCostRate != null ? String(settings.holdingCostRate) : "");
    setSlow(String(settings?.slowAfterDays ?? 90));
    setCover(String(settings?.coverDays ?? 60));
  }, [isOpen, settings]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = rate.trim() === "" ? null : Number(rate);
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100)) return ToasterService.error(t("Enter a rate from 0 to 100 percent a year, or leave it empty"));
    const days = Number(cover);
    if (!Number.isInteger(days) || days < 7 || days > 365) return ToasterService.error(t("Choose from 7 to 365 days of sales"));
    setBusy(true);
    try {
      await axios.put(HOLDING_COST_API, { holdingCostRate: value, slowAfterDays: Number(slow), coverDays: days });
      ToasterService.success(t("Holding cost saved"));
      onSaved();
      onClose();
    } catch (err) {
      ToasterService.error(apiError(err, t("The holding cost could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={t("Holding cost")}
      subtitle={t("What keeping stock costs a year (money tied up, space, insurance, losses), and when stock counts as slow or excess.")}
      onClose={onClose}
      maxWidthClassName="max-w-lg"
      content={
        <form onSubmit={save} className="flex flex-col">
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <label className="block text-sm text-slate-700 dark:text-gray-200">
              {t("Holding cost rate (% of the stock's value a year)")}
              <input type="number" min={0} max={100} step="0.1" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)}
                placeholder={t("Not set")} className={FIELD} />
              <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{t("Often 15 to 30 %. Empty: stock isn't costed.")}</span>
            </label>
            <label className="block text-sm text-slate-700 dark:text-gray-200">
              {t("Slow stock: received more than")}
              <select value={slow} onChange={(e) => setSlow(e.target.value)} className={`${FIELD} pe-8`}>
                {SLOW_AFTER.map((d) => <option key={d} value={d}>{t("{days} days ago", { days: d })}</option>)}
              </select>
            </label>
            <label className="block text-sm text-slate-700 dark:text-gray-200">
              {t("Excess stock: more than (days of sales)")}
              <input type="number" min={7} max={365} step={1} value={cover} onChange={(e) => setCover(e.target.value)} className={FIELD} />
              <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{t("Measured on the last 90 days' sales; a product that didn't sell is all excess.")}</span>
            </label>
          </div>
          <DialogFooter onCancel={onClose} submitLabel={t("Save")} busy={busy} />
        </form>
      }
    />
  );
};

export default HoldingCostDialog;
