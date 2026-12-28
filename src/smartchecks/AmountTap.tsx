import { t } from "../i18n/i18n";
import type { AmountOffer } from "./plainSearch";

/** "Use 100 METER": the amount typed with the product, filled in with one tap; never by itself. */
export default function AmountTap({ offer, onUse, big }: { offer: AmountOffer; onUse: () => void; big?: boolean }) {
  return (
    <button type="button" data-amount-tap onClick={onUse}
      className={`rounded-lg border border-cyan-300 bg-cyan-50 font-semibold text-cyan-700 hover:bg-cyan-100 dark:border-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300 dark:hover:bg-cyan-900/40 ${
        big ? "px-4 py-2.5 text-sm" : "px-2.5 py-1 text-xs"}`}>
      {t("Use {amount}", { amount: `\u2068${offer.quantity} ${offer.unit}\u2069` })}
    </button>
  );
}
