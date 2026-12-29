import React from "react";
import { t } from "../../i18n/i18n";
import { currenciesOf, moneyPerCurrency, type CurrencyAmount } from "./payCurrency";

/**
 * On a report that shows one currency at a time: which one, and what was paid in each. Nothing is shown when everything
 * is in one currency. says: the sentence before the amounts, translated, when they aren't net pay.
 */
const CurrenciesNote: React.FC<{ paid: CurrencyAmount[]; shown: string; says?: string; className?: string }> = ({ paid, shown, says, className = "" }) =>
  currenciesOf(paid.map((p) => p.currency)).length < 2 ? null : (
    <p data-currencies-note className={`rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-300 ${className}`}>
      {says ?? t("These figures are in {currency} only. Net pay in each currency:", { currency: shown })} <bdi dir="ltr" className="font-semibold tabular-nums">{moneyPerCurrency(paid)}</bdi>
    </p>
  );

export default CurrenciesNote;
