// LEAD-27 step 2: price suggestions on or off, and how far they go.
import React, { useEffect, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { DialogFooter } from "../Invoice/invoiceUi";
import { t } from "../../i18n/i18n";
import { tx } from "./priceSuggestionText";

export const PRICE_SUGGESTIONS_API = "/v1/api/inventory/price-suggestions";

const PERCENTS = ["raise", "raiseLong", "slow1", "slow2", "slow3", "expiry90", "expiry60", "expiry30", "lowestMargin"] as const;
type Percent = (typeof PERCENTS)[number];
export type PriceSuggestionSettings = { enabled: boolean } & Record<Percent, number>;

const GROUPS: { title: string; fields: { key: Percent; label: string }[] }[] = [
  { title: "Raise, when it runs out before the next delivery", fields: [
    { key: "raise", label: "Short gap (%)" }, { key: "raiseLong", label: "Over two weeks (%)" }] },
  { title: "Discount, when a batch won't sell before it expires", fields: [
    { key: "expiry90", label: "61–90 days left (%)" }, { key: "expiry60", label: "31–60 days left (%)" }, { key: "expiry30", label: "Up to 30 days left (%)" }] },
  { title: "Discount, when stock is slow or too much", fields: [
    { key: "slow1", label: "Just slow, or too much (%)" }, { key: "slow2", label: "One age band older (%)" }, { key: "slow3", label: "Older still (%)" }] },
];

interface Props { isOpen: boolean; settings: PriceSuggestionSettings | null; onClose: () => void; onSaved: () => void }

const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white";

const PriceSuggestionSettingsDialog: React.FC<Props> = ({ isOpen, settings, onClose, onSaved }) => {
  const [enabled, setEnabled] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen || !settings) return;
    setEnabled(settings.enabled);
    setValues(Object.fromEntries(PERCENTS.map((k) => [k, String(settings[k])])));
  }, [isOpen, settings]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const numbers: Record<string, number> = {};
    for (const key of PERCENTS) {
      const value = Number(values[key]);
      const most = key === "lowestMargin" ? 200 : 50;
      if ((values[key] ?? "").trim() === "" || !Number.isFinite(value) || value < 0 || value > most) {
        ToasterService.error(key === "lowestMargin" ? tx("Enter a lowest margin of 0 to 200 percent") : tx("Enter 0 to 50 percent in each field"));
        return;
      }
      numbers[key] = value;
    }
    setBusy(true);
    try {
      await axios.put(`${PRICE_SUGGESTIONS_API}/settings`, { enabled, ...numbers }, { quiet: true } as object);
      ToasterService.success(tx("Price suggestion settings saved"));
      onSaved();
      onClose();
    } catch (err) {
      ToasterService.error(apiError(err, tx("The settings could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  const input = (key: Percent, text: string, most: number) => (
    <label key={key} className="block text-xs text-slate-600 dark:text-gray-300">
      {tx(text)}
      <input type="number" min={0} max={most} step="0.1" inputMode="decimal" value={values[key] ?? ""}
        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} className={FIELD} />
    </label>
  );

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={tx("Price suggestion settings")}
      subtitle={tx("How far the suggested prices go. 0 = don't suggest it.")}
      onClose={onClose}
      maxWidthClassName="max-w-xl"
      content={
        <form onSubmit={save} className="flex flex-col">
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-gray-100">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-cyan-600" />
              {tx("Suggest prices")}
            </label>
            {GROUPS.map((g) => (
              <fieldset key={g.title}>
                <legend className="text-sm font-medium text-slate-800 dark:text-gray-100">{tx(g.title)}</legend>
                <div className="mt-1 grid grid-cols-1 items-end gap-3 sm:grid-cols-3">{g.fields.map((f) => input(f.key, f.label, 50))}</div>
              </fieldset>
            ))}
            <div>
              {input("lowestMargin", "Lowest margin (% on top of cost)", 200)}
              <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{tx("No discount goes below the average cost plus this.")}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-gray-400">{tx("When stock is slow or too much is set in Reports → Stock Aging → Holding cost.")}</p>
          </div>
          <DialogFooter onCancel={onClose} submitLabel={t("Save")} busy={busy} />
        </form>
      }
    />
  );
};

export default PriceSuggestionSettingsDialog;