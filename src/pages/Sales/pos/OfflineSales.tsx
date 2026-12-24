import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { RotateCw } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { formatDateTime, formatMoney } from "../../../company/format";
import { discardSale, QueuedSale, retrySale } from "../../../offline/posQueue";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { posMessage, tp } from "./posText";

const ROW = "flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm text-slate-700 dark:text-gray-200";

/** The sales kept on this device, until they're sent. */
export function QueuedSales({ queued, canDiscard, onSend }: { queued: QueuedSale[]; canDiscard: boolean; onSend: () => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  if (queued.length === 0) return null;
  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h3 className={CARD_TITLE}>{tp("Sales not sent yet")} · {queued.length}</h3>
        <button type="button" className={SECONDARY_BUTTON} onClick={onSend}>{tp("Send now")}</button>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-gray-800">
        {queued.map((q) => (
          <li key={q.reference} className={ROW}>
            <span>
              <b>{q.number}</b> · {formatDateTime(q.at)} · {formatMoney(q.total, { currency: q.currency })}
              <span className={`block text-xs ${q.refused ? "text-rose-600" : "text-slate-500"}`}>
                {q.refused ? posMessage(q.refused) : tp(q.tries > 0 ? "Sent, but no answer came back. It's sent again by itself, and never saved twice." : "Waiting for a connection.")}
              </span>
              {asking === q.reference && <span className="block text-xs font-semibold text-rose-600">{tp("Discard this sale? The customer has the goods, and nothing of it is in MyTrade.")}</span>}
            </span>
            {q.refused && (
              <span className="flex gap-2">
                <button type="button" className={SECONDARY_BUTTON} onClick={() => void retrySale(q).then(onSend)}>{tp("Send again")}</button>
                {canDiscard && (
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => { if (asking === q.reference) void discardSale(q); else setAsking(q.reference); }}>{tp("Discard")}</button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ToCheck {
  id: number; saleNumber: string; offlineNumber: string | null; soldAt: string; soldBy: string | null; currencyCode: string; grandTotal: number; status: string;
  invoiceError: string | null; reviewNote: string | null; reviewedAt: string | null;
}

/** Offline sales whose stock couldn't go, or that a supervisor should look at. */
export function SalesToCheck({ version, canRetry, canApprove, onDone }: { version: unknown; canRetry: boolean; canApprove: boolean; onDone: () => void }) {
  const [rows, setRows] = useState<ToCheck[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => axios.get<ToCheck[]>("/v1/api/sales/pos/sales/to-check").then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch(() => setRows([])), []);
  useEffect(() => void load(), [load, version]);

  const act = async (row: ToCheck, what: "retry-invoice" | "reviewed") => {
    setBusy(true);
    try {
      const { data } = await axios.post<ToCheck>(`/v1/api/sales/pos/sales/${row.id}/${what}`);
      if (what === "reviewed" || data.status === "COMPLETED") ToasterService.success(tp("{number}: done.", { number: row.saleNumber }));
      else ToasterService.error(tp("The sale couldn't be finished yet"), data.invoiceError ? posMessage(data.invoiceError) : undefined);
      await load();
      onDone();
    } catch (err) {
      ToasterService.error(tp("The sale couldn't be finished yet"), posMessage(errorText(err, "Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // A cashier sees what they can do something about
  const shown = rows.filter((r) => r.status === "STOCK_PENDING" || canApprove);
  if (shown.length === 0) return null;
  return (
    <div className={`${CARD} overflow-hidden col-span-full`}>
      <h3 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{tp("Offline sales to check")}</h3>
      <ul className="divide-y divide-slate-100 dark:divide-gray-800">
        {shown.map((r) => (
          <li key={r.id} className={ROW}>
            <span>
              <b>{r.saleNumber}</b> · {r.offlineNumber} · {formatDateTime(r.soldAt)} · {r.soldBy} · {formatMoney(r.grandTotal, { currency: r.currencyCode })}
              {r.status === "STOCK_PENDING" && <span className="block text-xs text-rose-600">{tp("The stock couldn't go")}: {r.invoiceError && posMessage(r.invoiceError)}</span>}
              {r.reviewNote && !r.reviewedAt && <span className="block text-xs text-amber-700 dark:text-amber-300">{r.reviewNote}</span>}
            </span>
            <span className="flex gap-2">
              {r.status === "STOCK_PENDING" && canRetry && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void act(r, "retry-invoice")}><RotateCw className="h-4 w-4" /> {tp("Take the stock and invoice it")}</button>}
              {r.reviewNote && !r.reviewedAt && canApprove && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void act(r, "reviewed")}>{tp("Checked")}</button>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
