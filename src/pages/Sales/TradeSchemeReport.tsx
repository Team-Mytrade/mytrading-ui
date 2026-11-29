import { useEffect, useState } from "react";
import axios from "axios";
import { formatMoney, formatNumber, todayIso } from "../../company/format";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

// What each trade scheme gave in a period (9.2.6 SAL-1 step 3): orders and customers, free goods, discount given.

const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const INPUT = "h-9 rounded-lg border border-slate-200 px-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Row {
  code: string; name: string; kind: string | null; orders: number; customers: number;
  free: { productId: number; productName: string | null; quantity: number }[];
  discounts: { currencyCode: string | null; discount: number; salesValue: number }[];
}

export default function TradeSchemeReport() {
  const today = todayIso();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    setRows(null);
    axios.get<{ rows: Row[] }>("/v1/api/sales/schemes/report", { params: { from, to } })
      .then((r) => alive && setRows(r.data?.rows ?? []))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [from, to]);

  return (
    <div className={`${CARD} overflow-hidden`} data-scheme-report>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{t("What the schemes gave")}</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">{t("From sales orders and counter sales in the period (not drafts or cancelled).")}</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <input type="date" className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("From")} />
          <span>–</span>
          <input type="date" className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("To")} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{t("Scheme")}</th><th className={TH}>{t("Orders")}</th><th className={TH}>{t("Customers")}</th>
              <th className={TH}>{t("Free goods")}</th><th className={`${TH} text-end`}>{t("Discount given")}</th>
              <th className={`${TH} text-end`}>{t("On sales of")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {rows === null ? (
              <tr><td className={TD} colSpan={6}>{t("Loading…")}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td className={TD} colSpan={6}>{t("No scheme was used in this period.")}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.code}>
                <td className={TD}><span className="font-semibold">{r.code}</span><span className="block text-[11px] text-slate-400">{r.name}</span></td>
                <td className={TD}>{r.orders}</td>
                <td className={TD}>{r.customers}</td>
                <td className={TD}>{r.free.length ? r.free.map((f) => `${formatNumber(f.quantity, 3)} × ${f.productName ?? `#${f.productId}`}`).join(", ") : "—"}</td>
                <td className={`${TD} text-end tabular-nums`}>
                  {r.discounts.length ? r.discounts.map((m) => formatMoney(m.discount, { currency: m.currencyCode || undefined })).join(" · ") : "—"}
                </td>
                <td className={`${TD} text-end tabular-nums`}>
                  {r.discounts.length ? r.discounts.map((m) => formatMoney(m.salesValue, { currency: m.currencyCode || undefined })).join(" · ") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
