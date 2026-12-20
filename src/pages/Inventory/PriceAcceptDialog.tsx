// LEAD-27 step 3: accepted price suggestions go into draft lists of temporary prices in sales, one per end date.
import React, { useEffect, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { companyCurrency, formatDate, formatMoney } from "../../company/format";
import { DialogFooter } from "../Invoice/invoiceUi";
import { PRICE_SUGGESTIONS_API } from "./PriceSuggestionSettingsDialog";
import { tx } from "./priceSuggestionText";

export interface AcceptRow { productId: number; name: string; price: number; suggested: number; validUntil: string }
export interface ListMade { id: number; name: string; validTo: string; prices: number }

interface Props { rows: AcceptRow[]; onClose: () => void; onAccepted: (lists: ListMade[]) => void }

const PriceAcceptDialog: React.FC<Props> = ({ rows, onClose, onAccepted }) => {
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const ends = new Set(rows.map((r) => r.validUntil)).size;

  useEffect(() => { setPrices(Object.fromEntries(rows.map((r) => [r.productId, String(r.suggested)]))); }, [rows]);

  const accept = async (event: React.FormEvent) => {
    event.preventDefault();
    const items = rows.map((r) => ({ productId: r.productId, price: Number(prices[r.productId]) }));
    if (items.some((i) => !Number.isFinite(i.price) || i.price <= 0)) {
      ToasterService.error(tx("Enter a price above zero for each product"));
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post<{ accepted: number; lists: ListMade[] }>(`${PRICE_SUGGESTIONS_API}/accept`,
        { currencyCode: companyCurrency(), items }, { quiet: true } as object);
      onAccepted(data.lists);
    } catch (err) {
      ToasterService.error(apiError(err, tx("The suggestions could not be accepted")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PaginatedPopup
      isOpen={rows.length > 0}
      title={tx("Accept prices")}
      subtitle={tx("They go into a draft price list. Nothing changes until someone switches it on in Price Lists.")}
      onClose={onClose}
      maxWidthClassName="max-w-2xl"
      content={
        <form onSubmit={accept} className="flex flex-col">
          <div className="max-h-[55vh] divide-y divide-slate-100 overflow-y-auto px-4 sm:px-5 dark:divide-gray-800">
            {rows.map((r) => (
              <div key={r.productId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm text-slate-700 dark:text-gray-200">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-slate-900 dark:text-white">{r.name}</span>
                  <span className="block text-xs text-slate-500 dark:text-gray-400">
                    {tx("now {price}, until {date}", { price: formatMoney(r.price), date: formatDate(r.validUntil) })}
                  </span>
                </span>
                <label className="text-xs text-slate-600 dark:text-gray-300">
                  {tx("New price")}
                  <input type="number" min={0} step="any" inputMode="decimal" value={prices[r.productId] ?? ""}
                    onChange={(e) => setPrices((p) => ({ ...p, [r.productId]: e.target.value }))}
                    className="mt-1 block w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 text-end text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white" />
                </label>
              </div>
            ))}
          </div>
          <p className="px-4 py-3 text-xs text-slate-500 sm:px-5 dark:text-gray-400">
            {ends > 1 && `${tx("The prices end on {n} different days, so this makes {n} price lists.", { n: ends })} `}
            {tx("Customers with an agreed price or a price list that has the product keep theirs.")}
          </p>
          <DialogFooter onCancel={onClose} submitLabel={tx("Make the draft")} busy={busy} />
        </form>
      }
    />
  );
};

export default PriceAcceptDialog;
