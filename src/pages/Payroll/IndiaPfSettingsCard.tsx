import React, { useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { PF_SETTINGS_API, PfSettings, toPfSettings } from "./pfSettings";

/** The company's PF rules for India payroll: employer PF in or on top of the CTC, and the PF wage cap. */
const IndiaPfSettingsCard: React.FC<{ canUpdate: boolean }> = ({ canUpdate }) => {
  const [settings, setSettings] = useState<PfSettings | null>(null);
  const [limit, setLimit] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get(PF_SETTINGS_API)
      .then((res) => {
        const loaded = toPfSettings(res.data);
        setSettings(loaded);
        setLimit(String(loaded.pfWageLimit));
      })
      .catch(() => setSettings(null));
  }, []);

  const save = async (change: Partial<PfSettings>) => {
    setSaving(true);
    try {
      const { data } = await axios.put(PF_SETTINGS_API, change);
      const saved = toPfSettings(data);
      setSettings(saved);
      setLimit(String(saved.pfWageLimit));
      ToasterService.success(t("PF settings saved. They apply to payroll runs from now on."));
    } catch (error) {
      ToasterService.error(apiError(error, "The PF settings were not saved"));
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return null;
  const disabled = !canUpdate || saving;

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#191919] p-4 text-sm" data-testid="pf-settings">
      <div className="font-semibold text-gray-900 dark:text-gray-100">{t("Provident Fund (India)")}</div>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {t("Employee and employer each pay 12% of the basic. The employer's share goes to EPFO and is shown on the payslip as an employer contribution.")}
      </p>

      <div className="mt-3 space-y-3">
        <div>
          <div className="text-xs font-medium text-gray-700 dark:text-gray-300">{t("Employer PF")}</div>
          <label className="mt-1 flex items-start gap-2">
            <input type="radio" name="employerPfInCtc" checked={settings.employerPfInCtc} disabled={disabled}
              onChange={() => save({ employerPfInCtc: true })} />
            <span>{t("Part of the CTC")} <span className="text-xs text-gray-500">{t("(the salary split leaves room for it)")}</span></span>
          </label>
          <label className="mt-1 flex items-start gap-2">
            <input type="radio" name="employerPfInCtc" checked={!settings.employerPfInCtc} disabled={disabled}
              onChange={() => save({ employerPfInCtc: false })} />
            <span>{t("On top of the CTC")} <span className="text-xs text-gray-500">{t("(shown after the fixed salary)")}</span></span>
          </label>
        </div>

        <div>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={settings.pfWageCapped} disabled={disabled}
              onChange={(e) => save({ pfWageCapped: e.target.checked })} />
            <span>{t("Cap the PF wage at the statutory limit")} <span className="text-xs text-gray-500">{t("(otherwise PF is 12% of the full basic)")}</span></span>
          </label>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs text-gray-600 dark:text-gray-400">{t("Monthly PF wage limit")}</span>
            <input type="number" min={1} value={limit} disabled={disabled}
              onChange={(e) => setLimit(e.target.value)}
              onBlur={() => {
                const value = Number(limit);
                if (value > 0 && value !== settings.pfWageLimit) save({ pfWageLimit: value });
                else setLimit(String(settings.pfWageLimit));
              }}
              className="w-28 rounded border border-gray-300 dark:border-gray-700 bg-transparent px-2 py-1 text-sm" />
          </div>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {t("The statutory limit is ₹25,000 since 17 September 2026 (₹15,000 before) and changes by itself. A higher limit of your own counts for PF; EPS (pension) and EDLI always stop at the statutory one.")}
          </p>
        </div>

        <div>
          <div className="text-xs font-medium text-gray-700 dark:text-gray-300">{t("Employer's charges to EPFO")}</div>
          <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {([
              ["adminChargePercent", "Admin charges (% of PF wages)", 0.01],
              ["adminChargeMinimum", "Admin charges, monthly minimum (₹)", 1],
              ["edliPercent", "EDLI (% of wage up to the limit)", 0.01],
            ] as const).map(([key, label, step]) => (
              <label key={key} className="flex flex-col gap-1 text-xs text-gray-600 dark:text-gray-400">
                {t(label)}
                <input type="number" min={0} step={step} defaultValue={settings[key]} disabled={disabled} key={`${key}-${settings[key]}`}
                  onBlur={(e) => {
                    const value = Number(e.target.value);
                    if (e.target.value !== "" && !Number.isNaN(value) && value !== settings[key]) save({ [key]: value } as Partial<PfSettings>);
                  }}
                  className="w-full rounded border border-gray-300 dark:border-gray-700 bg-transparent px-2 py-1 text-sm" />
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {t("Added to each month's PF due to EPFO (Payroll → Statements → PF). The statutory rates are 0.5% with a ₹500 minimum, and 0.5% EDLI.")}
          </p>
        </div>
      </div>
    </div>
  );
};

export default IndiaPfSettingsCard;
