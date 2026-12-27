import React from "react";
import { t } from "../../i18n/i18n";

/**
 * Which currency a chart or breakdown shows: amounts in different currencies can't share an axis. Nothing is shown when
 * everything is in one currency.
 */
const CurrencyChoice: React.FC<{ currencies: string[]; value: string; onChange: (currency: string) => void }> = ({ currencies, value, onChange }) =>
  currencies.length < 2 ? null : (
    <div role="group" aria-label={t("Currency")} className="inline-flex flex-none overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-gray-700 dark:bg-[#191919]">
      {currencies.map((currency) => (
        <button key={currency} type="button" aria-pressed={currency === value} onClick={() => onChange(currency)}
          className={`h-6 cursor-pointer px-2.5 text-[11px] font-semibold transition-colors ${currency === value
            ? "bg-cyan-600 text-white" : "text-slate-600 hover:bg-slate-50 dark:text-gray-300 dark:hover:bg-[#222222]"}`}>
          {currency}
        </button>
      ))}
    </div>
  );

export default CurrencyChoice;
