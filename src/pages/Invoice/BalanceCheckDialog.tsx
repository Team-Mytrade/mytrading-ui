import { useEffect, useState } from "react";
import axios from "axios";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { t } from "../../i18n/i18n";
import { INVOICE_API, apiError, money } from "./invoiceShared";

interface Figures {
  paid: number;
  credited: number;
  creditUsed: number;
  balance: number;
}

interface Row {
  invoiceId: number;
  invoiceNumber: string;
  customerId: number;
  customerName?: string;
  currency?: string;
  total: number;
  shown: Figures;
  documents: Figures;
  receivableBalance: number;
  overSettled: number;
}

interface Result {
  checked: number;
  rows: Row[];
}

const PARTS: [keyof Figures, string][] = [
  ["paid", "Paid"],
  ["credited", "Credit notes"],
  ["creditUsed", "Credit used"],
];

const same = (a: number, b: number) => Math.abs(Number(a) - Number(b)) < 0.0005;

/** Invoices whose totals differ from their receipts, credit notes and credits. Only shows them. */
export default function BalanceCheckDialog({
  onClose,
  onOpenInvoice,
  onStatement,
}: {
  onClose: () => void;
  onOpenInvoice: (invoiceId: number) => void;
  onStatement: (customer: { customerId: number; customerName?: string }) => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    axios
      .get<Result>(`${INVOICE_API}/accounts-receivable/balance-check`)
      .then((res) => current && setResult(res.data))
      .catch((err) => current && setError(apiError(err, t("The balances could not be checked"))));
    return () => {
      current = false;
    };
  }, []);

  return (
    <PaginatedPopup
      isOpen
      title={t("Balance check")}
      subtitle={t("Each invoice compared with its receipts, credit notes and customer credit. Nothing is changed.")}
      onClose={onClose}
      maxWidthClassName="max-w-5xl"
      content={
        <div className="max-h-[75dvh] space-y-3 overflow-y-auto px-4 py-4 text-sm sm:px-5">
          {error ? (
            <p role="alert" className="text-red-600">{error}</p>
          ) : !result ? (
            <p className="text-slate-500">{t("Checking…")}</p>
          ) : result.rows.length === 0 ? (
            <p className="flex items-center gap-2 text-slate-700">
              <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-600" />
              {t("All balances agree with their documents. Invoices checked: {n}", { n: result.checked })}
            </p>
          ) : (
            <>
              <p className="text-slate-700">
                {t("Invoices to look at: {n} of {all}. Compare each with the customer's statement, which is made from the documents themselves.", {
                  n: result.rows.length,
                  all: result.checked,
                })}
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[760px]">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-start">{t("Invoice")}</th>
                      <th className="px-3 py-2 text-end">{t("Invoice total")}</th>
                      <th className="px-3 py-2 text-start">{t("What differs")}</th>
                      <th className="px-3 py-2 text-end">{t("Balance shown")}</th>
                      <th className="px-3 py-2 text-end">{t("Balance by documents")}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.rows.map((row) => (
                      <tr key={row.invoiceId} className="align-top">
                        <td className="px-3 py-2">
                          <button type="button" onClick={() => onOpenInvoice(row.invoiceId)} className="whitespace-nowrap text-start font-semibold text-cyan-700 hover:underline">
                            {row.invoiceNumber}
                          </button>
                          <span className="block text-xs text-slate-500">{row.customerName || t("Customer #{id}", { id: row.customerId })}</span>
                        </td>
                        <td className="px-3 py-2 text-end">{money(row.total, row.currency)}</td>
                        <td className="space-y-0.5 px-3 py-2 text-slate-600">
                          {PARTS.filter(([key]) => !same(row.shown[key], row.documents[key])).map(([key, label]) => (
                            <span key={key} className="block">
                              {t(label)}: {t("shows {shown}, documents say {documents}", {
                                shown: money(row.shown[key], row.currency),
                                documents: money(row.documents[key], row.currency),
                              })}
                            </span>
                          ))}
                          {!same(row.shown.balance, row.receivableBalance) && (
                            <span className="block">{t("Accounts receivable shows {amount}", { amount: money(row.receivableBalance, row.currency) })}</span>
                          )}
                          {Number(row.overSettled) > 0 && (
                            <span className="block font-medium text-red-600">
                              {t("Settled for {amount} more than the invoice", { amount: money(row.overSettled, row.currency) })}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-end">{money(row.shown.balance, row.currency)}</td>
                        <td className="px-3 py-2 text-end font-semibold text-slate-900">{money(row.documents.balance, row.currency)}</td>
                        <td className="px-3 py-2 text-end">
                          <button type="button" onClick={() => onStatement(row)} className="whitespace-nowrap font-medium text-cyan-700 hover:underline">
                            {t("Customer statement")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      }
    />
  );
}
