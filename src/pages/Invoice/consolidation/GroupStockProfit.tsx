import React, { useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../../Services/ToasterService";
import { formatDate } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { money } from "../invoiceShared";
import { GROUP_API, GroupStatus, INPUT, LABEL, groupError } from "./consolidation";
import { StockSuggestion, tj, typed } from "./step3";

type Member = GroupStatus["members"][number];

const lastMonthEnd = () => {
  const d = new Date();
  const end = new Date(d.getFullYear(), d.getMonth(), 0);
  return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
};

/** Profit still in stock at a period end (FIN-3 step 3): makes an entry, reversed the next day. */
const GroupStockProfit: React.FC<{ members: Member[]; currency: string | null; onMade: () => void; onClose: () => void }> = ({ members, currency, onMade, onClose }) => {
  const parent = members.find((m) => m.parent);
  const [seller, setSeller] = useState(parent?.tenantId ?? "");
  const [buyer, setBuyer] = useState(members.find((m) => !m.parent)?.tenantId ?? "");
  const [date, setDate] = useState(lastMonthEnd);
  const [stock, setStock] = useState("");
  const [margin, setMargin] = useState("");
  const [suggestion, setSuggestion] = useState<StockSuggestion | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSuggestion(null);
    if (!seller || !buyer || seller === buyer || !date) return;
    let current = true;
    axios.get<StockSuggestion>(`${GROUP_API}/stock-profit`, { params: { seller, buyer, date } }).then((r) => {
      if (!current) return;
      setSuggestion(r.data);
      if (r.data.margin != null) setMargin(String(Number(r.data.margin)));
    }).catch((err) => current && ToasterService.error(tj("The entry could not be made"), groupError(err, "")));
    return () => {
      current = false;
    };
  }, [seller, buyer, date]);

  const stockValue = typed(stock);
  const marginValue = typed(margin);
  const amount = suggestion && stockValue > 0 && marginValue > 0 && marginValue < 100
    ? Math.round(stockValue * marginValue * Number(suggestion.rate) * 10) / 1000 : null;

  const make = async () => {
    if (amount == null) {
      ToasterService.error(tj("Enter the stock and a margin between 0 and 100."));
      return;
    }
    setBusy(true);
    try {
      await axios.post(`${GROUP_API}/stock-profit`, { seller, buyer, date, stock: stockValue, margin: marginValue });
      ToasterService.success(tj("Entry made"));
      onMade();
    } catch (err) {
      ToasterService.error(tj("The entry could not be made"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const company = (id: string, label: string, value: string, onChange: (v: string) => void) => (
    <div>
      <label className={LABEL} htmlFor={id}>{label}</label>
      <select id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
        {members.map((m) => <option key={m.tenantId} value={m.tenantId}>{m.name}</option>)}
      </select>
    </div>
  );

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <h2 className={CARD_TITLE}>{tj("Profit still in stock")}</h2>
      <p className="text-sm text-slate-600 dark:text-gray-300">
        {tj("Goods one company sold another that the buyer still holds at a period end carry the seller's profit, which the group hasn't made yet. Enter what the buyer still holds of the seller's goods at its cost; the entry takes the seller's margin on it out of the group's cost of sales and inventory, and is reversed the next day. Other shareholders' share isn't adjusted.")}
      </p>
      <div className="grid gap-3 md:grid-cols-5">
        {company("gs-seller", tj("Seller"), seller, setSeller)}
        {company("gs-buyer", tj("Buyer"), buyer, setBuyer)}
        <div>
          <label className={LABEL} htmlFor="gs-date">{tj("Period end")}</label>
          <input id="gs-date" type="date" className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="gs-stock">{tj("Buyer's stock of the seller's goods ({currency}, at cost)", { currency: suggestion?.buyerCurrency ?? "" })}</label>
          <input id="gs-stock" className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="gs-margin">{tj("Seller's margin (%)")}</label>
          <input id="gs-margin" className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} />
        </div>
      </div>
      {suggestion && (
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {suggestion.margin == null ? tj("The seller has no sales in the last 12 months: enter its margin.")
            : tj("Suggested from the seller's sales and cost of sales since {date}: {margin} %", { date: formatDate(suggestion.marginFrom), margin: Number(suggestion.margin) })}
          {amount != null && <span className="block">{tj("Entry: Dr {cost} / Cr {stock}, {amount}", { cost: suggestion.costLine, stock: suggestion.stockLine, amount: money(amount, currency) })}</span>}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{tj("Close")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || amount == null} onClick={make}>{tj("Make the entry")}</button>
      </div>
    </div>
  );
};

export default GroupStockProfit;
