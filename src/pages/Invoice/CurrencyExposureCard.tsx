import { Fragment, useEffect, useState } from "react";
import axios from "axios";
import { INVOICE_API, apiError, dateLabel, money } from "./invoiceShared";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import LoadProblem from "../../components/common/LoadProblem";

// Amounts in the line's currency: positive comes in, negative goes out
interface Line {
  currency: string;
  rate: number | null;
  rateDate: string | null;
  // Between the lowest and the highest rate of the last 12 months
  movedPercent: number | null;
  bank: number;
  receivables: number;
  salesOrders: number;
  payables: number;
  purchaseOrders: number;
  finance: number;
  net: number;
  netInCompany: number | null;
  // Of what goes out, what open letters of credit can still pay
  underLetters: number;
}

interface Exposure { asOf: string; baseCurrency: string | null; lines: Line[]; notes: string[] }

const PARTS: { key: "bank" | "receivables" | "salesOrders" | "payables" | "purchaseOrders" | "finance"; label: string }[] = [
  { key: "bank", label: "Bank and cash" },
  { key: "receivables", label: "Customers owe" },
  { key: "salesOrders", label: "Sales orders to invoice" },
  { key: "payables", label: "Vendor bills" },
  { key: "purchaseOrders", label: "Purchase orders to bill" },
  { key: "finance", label: "Finance partners" },
];

// Left to right in Arabic too, so the minus stays in front
const Amount = ({ value, currency, plus = false }: { value: number; currency?: string | null; plus?: boolean }) => (
  <span dir="ltr">{plus && value > 0 ? "+" : ""}{money(value, currency)}</span>
);

/** What the company holds, is owed and owes in each foreign currency, and what a move in the rate would change. */
export default function CurrencyExposureCard({ version }: { version: unknown }) {
  const [data, setData] = useState<Exposure | null>(null);
  const [error, setError] = useState("");
  const [again, setAgain] = useState(0);
  const [percent, setPercent] = useState("5");

  // Again after a rate was added or removed
  useEffect(() => {
    let current = true;
    axios.get<Exposure>(`${INVOICE_API}/exchange-rates/exposure`).then(
      (res) => {
        if (!current) return;
        setData({ ...res.data, lines: res.data.lines ?? [], notes: res.data.notes ?? [] });
        setError("");
      },
      (err) => current && setError(apiError(err, "Could not work out the currency exposure")),
    );
    return () => {
      current = false;
    };
  }, [version, again]);

  const base = data?.baseCurrency;
  const lines = data?.lines ?? [];
  const parts = PARTS.filter((part) => lines.some((line) => Number(line[part.key]) !== 0));
  const move = Math.min(100, Math.max(0, Number(percent) || 0));
  const effect = (line: Line) => (line.netInCompany === null ? null : (Number(line.netInCompany) * move) / 100);

  return (
    <section className={`${CARD} p-5`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className={CARD_TITLE}>{t("Currency exposure")}</h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-gray-300">
            {t("What you hold, are owed and owe in each foreign currency today, orders not invoiced or billed yet included. Customer credits and advances to vendors are not counted.")}
          </p>
        </div>
        {lines.length > 0 && (
          <label className="text-xs text-slate-500 dark:text-gray-400">
            {t("If the rate rises by (%)")}
            <input type="number" min={0} max={100} step="0.5" value={percent} onChange={(e) => setPercent(e.target.value)}
              className="mt-1 block w-28 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white" />
          </label>
        )}
      </div>

      {error ? (
        <LoadProblem message={error} onRetry={() => setAgain((n) => n + 1)} size="small" />
      ) : !data ? (
        <p className="mt-3 text-sm text-slate-400">{t("Loading…")}</p>
      ) : lines.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{t("Nothing is open in another currency.")}</p>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500 dark:text-gray-400">
                <tr>
                  <th className="py-1.5 pr-2 font-medium">{t("Currency")}</th>
                  {parts.map((part) => <th key={part.key} className="py-1.5 pr-2 text-right font-medium">{t(part.label)}</th>)}
                  <th className="py-1.5 pr-2 text-right font-medium">{t("Net")}</th>
                  <th className="py-1.5 pr-2 text-right font-medium">{t("Net in {currency}", { currency: base ?? "" })}</th>
                  <th className="py-1.5 text-right font-medium">{t("Gain / loss")}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const change = effect(line);
                  const rateNote = line.rate === null
                    ? t("No exchange rate")
                    : line.movedPercent === null
                      ? `${line.rate} · ${dateLabel(line.rateDate)}`
                      : t("{rate}, moved {percent}% in 12 months", { rate: line.rate, percent: line.movedPercent });
                  return (
                    <Fragment key={line.currency}>
                      <tr className="border-t border-slate-100 text-slate-700 dark:border-gray-800 dark:text-gray-200">
                        <td className="pb-0.5 pr-2 pt-2 font-semibold">{line.currency}</td>
                        {parts.map((part) => (
                          <td key={part.key} className="whitespace-nowrap pb-0.5 pr-2 pt-2 text-right">
                            {Number(line[part.key]) === 0 ? "—" : <Amount value={line[part.key]} currency={line.currency} />}
                          </td>
                        ))}
                        <td className="whitespace-nowrap pb-0.5 pr-2 pt-2 text-right font-semibold"><Amount value={line.net} currency={line.currency} /></td>
                        <td className="whitespace-nowrap pb-0.5 pr-2 pt-2 text-right">{line.netInCompany === null ? "—" : <Amount value={line.netInCompany} currency={base} />}</td>
                        <td className={`whitespace-nowrap pb-0.5 pt-2 text-right font-medium ${change === null || change === 0 ? "" : change < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400"}`}>
                          {change === null ? "—" : <Amount value={change} currency={base} plus />}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={parts.length + 4} className="pb-2 text-[11px] text-slate-500 dark:text-gray-400">
                          {rateNote}
                          {Number(line.underLetters) > 0 && ` · ${t("{amount} can be paid by open LCs", { amount: money(line.underLetters, line.currency) })}`}
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-gray-400">
            {t("Positive comes in, negative goes out. If the rate falls by as much, the gain or loss is the other way round.")}
          </p>
        </>
      )}
      {data?.notes.map((note) => <p key={note} className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">{note}</p>)}
    </section>
  );
}
