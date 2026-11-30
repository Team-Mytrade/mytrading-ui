import { useState } from "react";
import axios from "axios";
import { ToasterService } from "../../../Services/ToasterService";
import { CARD, CARD_TITLE, PRIMARY_BUTTON } from "../../Payroll/hrmsUi";
import { apiError } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import { CT_API, CtSettings, QUIET } from "./corporateTaxShared";
import { INPUT, LABEL, num, shownNumber } from "./corporateTaxUi";

const BASES = [
  { value: "NONE", label: "Not elected: unrealised gains and losses count" },
  { value: "ALL", label: "All assets and liabilities at fair value or impaired" },
  { value: "CAPITAL", label: "Assets and liabilities on capital account only" },
];

/** What Corporate Tax needs to know of the company beyond its books. */
const CorporateTaxSettings: React.FC<{ settings: CtSettings; canEdit: boolean; onSaved: (saved: CtSettings) => void }> = ({ settings, canEdit, onSaved }) => {
  const [form, setForm] = useState({
    trn: settings.trn ?? "", firstPeriodStart: settings.firstPeriodStart ?? "", realisationBasis: settings.realisationBasis, multinational: settings.multinational,
    revenueExceededBefore: settings.revenueExceededBefore, openingLosses: shownNumber(settings.openingLosses), openingInterest: shownNumber(settings.openingInterest),
    openingInterestFrom: settings.openingInterestFrom ?? "", freeZonePerson: settings.freeZonePerson, freeZoneOutPeriods: settings.freeZoneOutPeriods,
    openingIpLosses: shownNumber(settings.openingIpLosses),
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    try {
      setBusy(true);
      const { data } = await axios.put<CtSettings>(`${CT_API}/settings`, {
        ...form, trn: form.trn || null, firstPeriodStart: form.firstPeriodStart || null, openingLosses: num(form.openingLosses), openingInterest: num(form.openingInterest),
        openingInterestFrom: form.openingInterestFrom || null, openingIpLosses: num(form.openingIpLosses),
      }, QUIET);
      ToasterService.success(t("Corporate Tax settings saved"));
      onSaved(data);
    } catch (err) {
      ToasterService.error(t("The settings could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const check = (key: "multinational" | "revenueExceededBefore" | "freeZonePerson", label: string) => (
    <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
      <input type="checkbox" className="mt-0.5" checked={form[key]} disabled={!canEdit} onChange={(e) => set({ [key]: e.target.checked })} />
      {t(label)}
    </label>
  );

  return (
    <div className="space-y-4">
      <div className={`${CARD} space-y-3 p-4`}>
        <h2 className={CARD_TITLE}>{t("The company")}</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label><span className={LABEL}>{t("Corporate Tax registration number")}</span>
            <input className={INPUT} value={form.trn} maxLength={30} disabled={!canEdit} onChange={(e) => set({ trn: e.target.value })} /></label>
          <label><span className={LABEL}>{t("First day of the first tax period")}</span>
            <input type="date" className={INPUT} value={form.firstPeriodStart} disabled={!canEdit} onChange={(e) => set({ firstPeriodStart: e.target.value })} /></label>
          <label><span className={LABEL}>{t("Realisation basis (elected in the first return)")}</span>
            <select className={`${INPUT} pe-8`} value={form.realisationBasis} disabled={!canEdit} onChange={(e) => set({ realisationBasis: e.target.value })}>
              {BASES.map((b) => <option key={b.value} value={b.value}>{t(b.label)}</option>)}
            </select></label>
        </div>
        {check("multinational", "The company belongs to a multinational group that files a Country-by-Country Report (no Small Business Relief)")}
      </div>
      <div className={`${CARD} space-y-3 p-4`}>
        <h2 className={CARD_TITLE}>{t("Free zone")}</h2>
        {check("freeZonePerson", "The company is registered in a free zone (a Free Zone Person)")}
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Each return then looks at whether it is a Qualifying Free Zone Person in the period: qualifying income at 0%, the rest at 9%. Say under Account treatment where the income and costs belong.")}
        </p>
        {form.freeZonePerson && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label><span className={LABEL}>{t("Periods still out, from before the first return here")}</span>
              <select className={`${INPUT} pe-8`} value={form.freeZoneOutPeriods} disabled={!canEdit} onChange={(e) => set({ freeZoneOutPeriods: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 0 ? t("None") : n}</option>)}
              </select></label>
            <label><span className={LABEL}>{t("Losses with intellectual property brought forward (AED)")}</span>
              <input type="number" min={0} className={INPUT} value={form.openingIpLosses} disabled={!canEdit} onChange={(e) => set({ openingIpLosses: e.target.value })} /></label>
          </div>
        )}
      </div>
      <div className={`${CARD} space-y-3 p-4`}>
        <h2 className={CARD_TITLE}>{t("Brought forward from before the first return here")}</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label><span className={LABEL}>{t("Tax losses (AED)")}</span>
            <input type="number" min={0} className={INPUT} value={form.openingLosses} disabled={!canEdit} onChange={(e) => set({ openingLosses: e.target.value })} /></label>
          <label><span className={LABEL}>{t("Net interest not deducted yet (AED)")}</span>
            <input type="number" min={0} className={INPUT} value={form.openingInterest} disabled={!canEdit} onChange={(e) => set({ openingInterest: e.target.value })} /></label>
          <label><span className={LABEL}>{t("From the tax period that ended on")}</span>
            <input type="date" className={INPUT} value={form.openingInterestFrom} disabled={!canEdit} onChange={(e) => set({ openingInterestFrom: e.target.value })} /></label>
        </div>
        {check("revenueExceededBefore", "Revenue of a tax period before the first return here was over AED 3,000,000 (no Small Business Relief)")}
      </div>
      {canEdit && (
        <div className="flex justify-end">
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{busy ? t("Saving…") : t("Save settings")}</button>
        </div>
      )}
    </div>
  );
};

export default CorporateTaxSettings;
