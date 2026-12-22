import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { PencilIcon, RotateCcwIcon, XIcon } from "lucide-react";
import DynamicPopup from "../../components/common/Popup";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatDate } from "../../company/format";
import { t, useLanguage } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { CO2_FACTORS_API, Co2Factor, co2Error, fuelTypeText, tc, unitText } from "../reports/center/fuelCo2Shared";
import { typedNumber } from "./fuelShared";

const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const unitWord = (unit: string) => (unit === "KG" ? "kg" : unit === "KWH" ? "kWh" : "litre");

/**
 * The CO2 factors (LEAD-17 step 2) on the Fuel page: the kg of CO2 from burning one litre, kg or kWh of each fuel. The
 * built-in ones carry their source; a company may enter its own (its country's or auditor's) and go back to the built-in.
 */
export default function Co2Factors() {
  useLanguage();
  const { canUpdate, canDelete } = usePermissions();
  const [factors, setFactors] = useState<Co2Factor[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Co2Factor | null>(null);
  const [resetting, setResetting] = useState<Co2Factor | null>(null);

  const load = useCallback(() => {
    axios.get<Co2Factor[]>(CO2_FACTORS_API)
      .then((r) => { setFactors(r.data); setError(null); })
      .catch((e) => { setFactors(null); setError(co2Error(e?.response?.data?.message) ?? tc("Could not load the CO2 factors")); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const reset = async () => {
    if (!resetting) return;
    try {
      await axios.delete(`${CO2_FACTORS_API}/${resetting.fuelType}`, { quiet: true } as object);
      ToasterService.success(tc("Back to the built-in factor"));
      load();
    } catch (e) {
      ToasterService.error(co2Error((e as { response?: { data?: { message?: string } } })?.response?.data?.message) ?? tc("Could not save the factor"));
    } finally {
      setResetting(null);
    }
  };

  return (
    <div className={`${CARD} mb-4 p-4`}>
      <h2 className={CARD_TITLE}>{tc("CO2 factors")}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {tc("The kg of CO2 that burning one litre, kg or kWh gives. The built-in figures are from the US EPA GHG Emission Factors Hub 2025 (burning only). Use your own if your country or auditor gives another.")}
      </p>
      {error && <p className="mt-2 text-sm text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
      {factors && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[40rem]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700">
                <th className={TH}>{tc("Fuel type")}</th>
                <th className={`${TH} text-end`}>{tc("kg CO2 per unit")}</th>
                <th className={TH}>{tc("Source")}</th>
                <th className={TH} />
              </tr>
            </thead>
            <tbody>
              {factors.map((f) => (
                <tr key={f.fuelType} className="border-b border-slate-100 dark:border-gray-800">
                  <td className={`${TD} font-semibold`}>{fuelTypeText(f.fuelType)}</td>
                  <td className={`${TD} text-end`}>
                    {f.kgPerUnit == null ? <span className="text-amber-700 dark:text-amber-300">{tc("No factor")}</span>
                      : <span dir="ltr">{f.kgPerUnit.toLocaleString(undefined, { maximumFractionDigits: 4 })} / {unitText(f.unit)}</span>}
                  </td>
                  <td className={`${TD} whitespace-normal`}>
                    {f.kgPerUnit == null && f.fuelType === "ELECTRIC" ? (
                      <span className="text-xs text-slate-500 dark:text-gray-400">
                        {tc("Electric has no built-in figure: a kWh's CO2 depends on how your country's grid makes electricity. In India the CEA's CO2 Baseline Database gives the grid average (about 0.73 kg per kWh for 2023-24); elsewhere ask your electricity company or grid authority.")}
                      </span>
                    ) : (
                      <>
                        <span className="text-xs">{f.own ? f.source : tc(f.source ?? "")}{f.year ? ` (${f.year})` : ""}</span>
                        <span className="block text-xs text-slate-500 dark:text-gray-400">
                          {tc(f.own ? "Company's own" : "Built in")}
                          {f.own && f.changedBy ? ` · ${tc("Changed by {name}", { name: f.changedBy })}` : ""}
                          {f.own && f.changedAt ? ` · ${formatDate(f.changedAt)}` : ""}
                        </span>
                      </>
                    )}
                  </td>
                  <td className={`${TD} text-end`}>
                    <div className="flex items-center justify-end gap-0.5">
                      {canUpdate && (
                        <button type="button" className={ROW_ICON_BUTTON} title={tc("Change the factor")} aria-label={tc("Change the factor")} onClick={() => setEditing(f)}>
                          <PencilIcon className="h-4 w-4" />
                        </button>
                      )}
                      {canDelete && f.own && (
                        <button type="button" className={ROW_ICON_BUTTON} title={tc("Use the built-in one")} aria-label={tc("Use the built-in one")} onClick={() => setResetting(f)}>
                          <RotateCcwIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <FactorDialog factor={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      <DynamicPopup
        isPopupOpen={!!resetting}
        setIsPopupOpen={(open: boolean) => { if (!open) setResetting(null); }}
        icon={<RotateCcwIcon className="h-6 w-6 text-cyan-700" />}
        iconBg="bg-cyan-100"
        innerText={tc("Use the built-in {fuel} factor again?", { fuel: fuelTypeText(resetting?.fuelType) })}
        subText={tc("Reports from now on use the built-in figure. Your own figure is deleted.")}
        confirmLabel={tc("Use the built-in one")}
        cancelLabel={t("Cancel")}
        onConfirm={reset}
        onCancel={() => setResetting(null)}
        confirmBtnClass="bg-cyan-600 hover:bg-cyan-700 focus:ring-cyan-500 text-white"
      />
    </div>
  );
}

const FactorDialog = ({ factor, onClose, onSaved }: { factor: Co2Factor; onClose: () => void; onSaved: () => void }) => {
  // A built-in factor starts the form with its own figure; a fuel without one starts empty
  const [kg, setKg] = useState(factor.kgPerUnit == null ? "" : String(factor.kgPerUnit));
  const [source, setSource] = useState(factor.own ? factor.source ?? "" : "");
  const [year, setYear] = useState(factor.own && factor.year ? String(factor.year) : String(new Date().getFullYear()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unit = unitText(factor.unit);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const kgPerUnit = typedNumber(kg);
    const forYear = typedNumber(year);
    if (kgPerUnit == null || Number.isNaN(kgPerUnit)) return setError(tc("Enter the kg of CO2 for one " + unitWord(factor.unit)));
    if (forYear == null || Number.isNaN(forYear) || !Number.isInteger(forYear)) return setError(tc("Enter the year the figure is for"));
    if (!source.trim()) return setError(tc("Say where the figure comes from"));
    setSaving(true);
    setError(null);
    try {
      // quiet: this form says itself what went wrong, and the global toast would repeat it with the field name in front
      await axios.put(`${CO2_FACTORS_API}/${factor.fuelType}`, { kgPerUnit, source: source.trim(), year: forYear }, { quiet: true } as object);
      ToasterService.success(tc("Factor saved"));
      onSaved();
    } catch (err) {
      setError(co2Error((err as { response?: { data?: { message?: string } } })?.response?.data?.message) ?? tc("Could not save the factor"));
      setSaving(false);
    }
  };

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-50 p-4 backdrop-blur-sm sm:items-center">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-label={tc("Factor for {fuel}", { fuel: fuelTypeText(factor.fuelType) })}
        className="mx-auto w-full max-w-lg rounded-xl bg-white shadow-xl dark:bg-[#191919]">
        <div data-overlay-header className="flex items-center justify-between border-b border-gray-100 p-5 dark:border-gray-800">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{tc("Factor for {fuel}", { fuel: fuelTypeText(factor.fuelType) })}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XIcon className="h-5 w-5" /></button>
        </div>
        <form onSubmit={save} className="space-y-4 p-5">
          {factor.fuelType === "ELECTRIC" && (
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {tc("Electric has no built-in figure: a kWh's CO2 depends on how your country's grid makes electricity. In India the CEA's CO2 Baseline Database gives the grid average (about 0.73 kg per kWh for 2023-24); elsewhere ask your electricity company or grid authority.")}
            </p>
          )}
          <FloatingInput label={tc("kg of CO2 for one {unit}", { unit })} name="kgPerUnit" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} required />
          <FloatingInput label={tc("Where the figure comes from")} name="source" maxLength={300} value={source} onChange={(e) => setSource(e.target.value)} required />
          <FloatingInput label={tc("The year it is for")} name="year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} required />
          {error && <p className="text-sm text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
          <div className="flex flex-col justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row">
            <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Cancel")}</button>
            <button type="submit" className={PRIMARY_BUTTON} disabled={saving}>{t(saving ? "Saving…" : "Save")}</button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
