import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

// Trade scheme period rebates for finance (9.2.6 SAL-1 step 2): each customer's progress, the monthly accrual and the
// settlement by credit note. Shown to finance viewers (INVOICE:VIEW); booking needs INVOICE:APPROVE.

const API = "/v1/api/invoice/trade-rebates";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

interface Progress {
  schemeCode: string; schemeName: string; customerId: number; customerName: string | null; from: string; to: string;
  basis: "QUANTITY" | "VALUE"; currencyCode: string | null; reached: number; ratePercent: number | null; nextTarget: number | null;
  qualifyingValue: number; earned: number; accrued: number; status: "RUNNING" | "ENDED" | "SETTLED"; creditNotes: string | null;
}
interface Overview { asOf: string; currency: string; rows: Progress[] }

/** The last month that has ended, YYYY-MM. */
const lastMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export default function TradeRebatesPanel() {
  const { access } = useContext(AuthContext);
  const canSee = hasPermission(access, "INVOICE:VIEW");
  const canBook = hasPermission(access, "INVOICE:APPROVE");
  const [data, setData] = useState<Overview | null>(null);
  const [month, setMonth] = useState(lastMonth());
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!canSee) return;
    axios.get<Overview>(API).then((r) => setData(r.data)).catch(() => setData({ asOf: "", currency: "", rows: [] }));
  }, [canSee]);
  useEffect(load, [load]);

  if (!canSee) return null;
  const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0), { currency: data?.currency || undefined });

  const accrue = async () => {
    try {
      setBusy(true);
      const { data: r } = await axios.post<{ posted: number; total: number; skipped: string[] }>(`${API}/accrue`, { month });
      ToasterService.success(t("Rebates accrued to {month}: {count} customer(s), {total}", { month, count: String(r.posted), total: money(r.total) }),
        r.skipped.length ? r.skipped.join("; ") : undefined);
      load();
    } catch (err) {
      ToasterService.error(t("The rebates could not be accrued"), errorText(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const settle = async (p: Progress) => {
    if (!await askConfirm(t("Settle {customer}'s rebate on {code}: {amount} by credit note against the period's invoices?",
      { customer: p.customerName ?? `#${p.customerId}`, code: p.schemeCode, amount: money(p.earned) }))) return;
    try {
      setBusy(true);
      const { data: s } = await axios.post<{ creditNotes: string }>(`${API}/settle`, { schemeCode: p.schemeCode, customerId: p.customerId });
      ToasterService.success(t("Rebate settled"), t("Credit notes {numbers}", { numbers: s.creditNotes }));
      load();
    } catch (err) {
      ToasterService.error(t("The rebate could not be settled"), errorText(err, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} overflow-hidden`} data-trade-rebates>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{t("Rebates earned")}</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("From issued invoices, before VAT and less returns, in the company's currency. Accruing a month books what was earned since the last accrual; settling gives the rebate by credit note once the period is over.")}
          </p>
        </div>
        {canBook && (
          <div className="flex items-center gap-2">
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t("Month to accrue")}
              className="h-9 rounded-lg border border-slate-200 px-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white" />
            <button type="button" className={SECONDARY_BUTTON} disabled={busy || !month} onClick={accrue}>{t("Accrue month")}</button>
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="sales-action-table min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{t("Scheme")}</th><th className={TH}>{t("Customer")}</th><th className={TH}>{t("Reached")}</th>
              <th className={TH}>{t("Rebate %")}</th><th className={`${TH} text-end`}>{t("Earned")}</th><th className={`${TH} text-end`}>{t("Accrued")}</th>
              <th className={TH}>{t("Status")}</th><th className={TH} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {data === null ? (
              <tr><td className={TD} colSpan={8}>{t("Loading…")}</td></tr>
            ) : data.rows.length === 0 ? (
              <tr><td className={TD} colSpan={8}>{t("No customer is on a rebate scheme yet.")}</td></tr>
            ) : data.rows.map((p) => (
              <tr key={`${p.schemeCode}-${p.customerId}`}>
                <td className={TD}><span className="font-semibold">{p.schemeCode}</span><span className="block text-[11px] text-slate-400">{formatDate(p.from)} – {formatDate(p.to)}</span></td>
                <td className={TD}>{p.customerName ?? `#${p.customerId}`}</td>
                <td className={TD}>
                  {p.basis === "VALUE" ? formatMoney(p.reached, { currency: p.currencyCode || undefined }) : formatNumber(p.reached, 3)}
                  {p.nextTarget != null && p.status !== "SETTLED" && (
                    <span className="block text-[11px] text-slate-400">
                      {t("next target {target}", { target: p.basis === "VALUE" ? formatMoney(p.nextTarget, { currency: p.currencyCode || undefined }) : formatNumber(p.nextTarget, 3) })}
                    </span>
                  )}
                </td>
                <td className={TD}>{p.ratePercent != null ? `${formatNumber(p.ratePercent, 2)}%` : "—"}</td>
                <td className={`${TD} text-end tabular-nums`}>{money(p.earned)}</td>
                <td className={`${TD} text-end tabular-nums`}>{money(p.accrued)}</td>
                <td className={TD}>
                  {t(p.status === "RUNNING" ? "Running" : p.status === "ENDED" ? "Ended: to settle" : "Settled")}
                  {p.creditNotes ? <span className="block text-[11px] text-slate-400">{p.creditNotes}</span> : null}
                </td>
                <td className={`${TD} text-end`}>
                  {canBook && p.status === "ENDED" && Number(p.earned) > 0 && (
                    <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => settle(p)}>{t("Settle")}</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
