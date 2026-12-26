import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { quoteCheckApi } from "../../sales/quoteCheckApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import DiscountBands, { discountBandsLabel } from "./DiscountBands";

/**
 * Sales → Price Lists: the company's pricing rules for quotations (backlog 8.4.7 Q1 / 8.4.19 V3). A margin floor judged
 * on the stock's average cost after landed costs, and whether a price below the price list needs approval. Read by
 * anyone in sales; changed by sales administrators (SALES:ADMIN).
 */
export default function PricingRulesCard() {
  const { access } = useContext(AuthContext);
  const canChange = hasPermission(access, "SALES:ADMIN");
  // Short path S3: discounts within a role's band need no approver
  const isApprover = hasPermission(access, "SALES:APPROVE");
  const [bandsOpen, setBandsOpen] = useState(false);
  const [floor, setFloor] = useState("");
  const [listRule, setListRule] = useState(false);
  const [saved, setSaved] = useState<{ floor: string; listRule: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    quoteCheckApi.rules().then((r) => {
      const f = r.marginFloorPercent == null ? "" : String(Number(r.marginFloorPercent));
      setFloor(f);
      setListRule(!!r.priceListApproval);
      setSaved({ floor: f, listRule: !!r.priceListApproval });
    }).catch(() => setSaved(null));
  }, []);

  const value = floor.trim() === "" ? null : Number(floor);
  const valid = value === null || (Number.isFinite(value) && value >= 0 && value < 100);
  const changed = !!saved && (saved.floor !== floor.trim() || saved.listRule !== listRule);

  const save = async () => {
    if (!valid) return;
    try {
      setSaving(true);
      const r = await quoteCheckApi.saveRules({ marginFloorPercent: value, priceListApproval: listRule });
      const f = r.marginFloorPercent == null ? "" : String(Number(r.marginFloorPercent));
      setFloor(f);
      setSaved({ floor: f, listRule: !!r.priceListApproval });
      ToasterService.success(t("Pricing rules saved"));
    } catch (error) {
      ToasterService.error(errorText(error, t("The pricing rules could not be saved")));
    } finally {
      setSaving(false);
    }
  };

  if (!saved) return null;
  return (
    <div className={`${CARD} p-4`} data-pricing-rules>
      <div className={CARD_TITLE}>{t("Pricing rules for quotations")}</div>
      <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">
        {t("A quotation line under the margin floor, or below its price-list price when you ask for that, waits for a sales approver (sales approval right) before it can be sent or accepted. The margin is judged on the stock's average cost, which includes freight, duty and landed-cost vouchers. Only finance viewers and sales approvers see cost and margin; others see that approval is needed.")}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Margin floor (%)")}</span>
          <input type="number" min={0} max={99.99} step="0.5" value={floor} disabled={!canChange || saving}
            placeholder={t("No floor")} onChange={(e) => setFloor(e.target.value)}
            className="h-9 w-32 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 disabled:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 pb-2 text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" checked={listRule} disabled={!canChange || saving} onChange={(e) => setListRule(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-cyan-600" />
          {t("A price below the price list needs approval")}
        </label>
        {canChange && (
          <button type="button" className={PRIMARY_BUTTON} disabled={!valid || !changed || saving} onClick={save}>
            {saving ? t("Saving…") : t("Save")}
          </button>
        )}
        {isApprover && (
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setBandsOpen(true)}>{discountBandsLabel()}</button>
        )}
      </div>
      {isApprover && <DiscountBands open={bandsOpen} canChange={isApprover} onClose={() => setBandsOpen(false)} />}
      {!valid && <p className="mt-1 text-xs text-rose-600">{t("Enter a margin from 0 to 99.99 %, or leave it empty for no floor")}</p>}
    </div>
  );
}
