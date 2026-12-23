import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { X } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money } from "./invoiceShared";
import { bankAccountLabel, type BankAccount } from "./bankShared";
import RepaymentPlan, { planBody, planReady, type PlanRow } from "./RepaymentPlan";
import { FINANCE_API, HINT, INPUT, LABEL, TD, num, type BillChoice, type BillFinanceRequest, type FinancePartner } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";

interface Vendor { id: number; name: string; currency?: string | null }

/** A new or draft request: which bills (or which deposit) the partner pays, its fee, and when it is paid back. */
export default function BillFinanceForm({ request, partners, banks, onClose, onSaved }: {
  request: BillFinanceRequest | null; partners: FinancePartner[]; banks: BankAccount[] | null; onClose: () => void; onSaved: () => void;
}) {
  const usable = partners.filter((p) => p.active || p.id === request?.partnerId);
  const first = usable.length === 1 ? usable[0] : undefined;
  const [purpose, setPurpose] = useState<"BILLS" | "DEPOSIT">(request?.purpose ?? "BILLS");
  const [partnerId, setPartnerId] = useState(String(request?.partnerId ?? first?.id ?? ""));
  const [bankId, setBankId] = useState(String(request?.bankAccountId ?? first?.bankAccountId ?? ""));
  const [vendorId, setVendorId] = useState(String(request?.vendorId ?? ""));
  const [amounts, setAmounts] = useState<Record<number, string>>(Object.fromEntries((request?.bills ?? []).map((b) => [b.billId, String(b.amount)])));
  const [deposit, setDeposit] = useState(request?.purpose === "DEPOSIT" ? String(request.total) : "");
  const [currency, setCurrency] = useState(request?.purpose === "DEPOSIT" ? request.currency : "");
  const [order, setOrder] = useState(request?.poNumber ?? "");
  const [fee, setFee] = useState(request ? String(request.feeAmount) : "");
  const [notes, setNotes] = useState(request?.notes ?? "");
  const [plan, setPlan] = useState<PlanRow[]>(request?.instalments.map((i) => ({ dueDate: i.dueDate, amount: String(i.amount) })) ?? [{ dueDate: "", amount: "" }]);
  const [choices, setChoices] = useState<BillChoice[] | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get<BillChoice[]>(`${FINANCE_API}/bills/choices`).then((r) => setChoices(Array.isArray(r.data) ? r.data : []))
      .catch((err) => { setChoices([]); ToasterService.error(tx("Invoice finance could not be loaded"), apiError(err, "")); });
    axios.get<Vendor[]>("/v1/api/common/vendors").then((r) => setVendors(Array.isArray(r.data) ? r.data : [])).catch(() => setVendors([]));
  }, []);

  // Bills: only vendors with something to pay; a deposit: any vendor
  const billVendors = useMemo(() => [...new Map((choices ?? []).map((c) => [c.vendorId, { id: c.vendorId, name: c.vendorName }])).values()].sort((a, b) => a.name.localeCompare(b.name)), [choices]);
  const listed: Vendor[] = purpose === "BILLS" ? billVendors : vendors;
  const shownVendors = request && !listed.some((v) => v.id === request.vendorId) ? [{ id: request.vendorId, name: request.vendorName }, ...listed] : listed;
  const bills = (choices ?? []).filter((c) => String(c.vendorId) === vendorId);
  const picked = bills.filter((c) => c.billId in amounts);
  const code = purpose === "DEPOSIT" ? currency.trim().toUpperCase() || undefined : picked[0]?.currency;
  const amount = purpose === "DEPOSIT" ? num(deposit) ?? 0 : picked.reduce((s, c) => s + (num(amounts[c.billId]) ?? 0), 0);
  const partner = partners.find((p) => String(p.id) === partnerId);
  // A flat fee is in the company's currency: the user enters it
  const usualFee = partner && !partner.flatFee ? Math.round(amount * (partner.feePercent ?? 0)) / 100 : 0;
  const charged = num(fee) ?? usualFee;
  const total = Math.round((amount + charged) * 1000) / 1000;
  const tooMuch = purpose === "BILLS" && picked.some((c) => (num(amounts[c.billId]) ?? 0) <= 0 || (num(amounts[c.billId]) ?? 0) > Number(c.balance));

  const choosePartner = (id: string) => {
    setPartnerId(id);
    const p = partners.find((x) => String(x.id) === id);
    if (p?.bankAccountId) setBankId(String(p.bankAccountId));
    setFee("");
  };
  const chooseVendor = (id: string) => {
    setVendorId(id);
    setAmounts({});
    if (purpose === "DEPOSIT") setCurrency(vendors.find((v) => String(v.id) === id)?.currency ?? "");
  };
  const toggle = (c: BillChoice) => setAmounts((was) => {
    const next = { ...was };
    if (c.billId in next) delete next[c.billId]; else next[c.billId] = String(c.balance);
    return next;
  });

  const save = async () => {
    const body = {
      purpose, partnerId: num(partnerId), vendorId: num(vendorId), feeAmount: charged, bankAccountId: num(bankId), notes: notes || null, instalments: planBody(plan, total),
      ...(purpose === "BILLS" ? { bills: picked.map((c) => ({ billId: c.billId, amount: num(amounts[c.billId]) })) } : { amount: num(deposit), currency: code ?? null, poNumber: order || null }),
    };
    try {
      setBusy(true);
      await (request ? axios.put(`${FINANCE_API}/bills/requests/${request.id}`, body) : axios.post(`${FINANCE_API}/bills/requests`, body));
      ToasterService.success(tx("Request saved"));
      onSaved();
    } catch (err) {
      ToasterService.error(tx("That could not be done"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`} data-bill-finance-form>
      <div className="flex items-center justify-between">
        <h2 className={CARD_TITLE}>{request ? tx("Edit {number}", { number: request.requestNumber }) : tx("New request to pay a vendor")}</h2>
        <button type="button" className={ROW_ICON_BUTTON} onClick={onClose} aria-label={tx("Close")}><X className="h-4 w-4" /></button>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-gray-200">
        {(["BILLS", "DEPOSIT"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2"><input type="radio" name="bill-finance-purpose" checked={purpose === k} onChange={() => { setPurpose(k); setVendorId(""); setAmounts({}); }} />{tx(k === "BILLS" ? "Vendor bills" : "A deposit on a purchase order")}</label>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label><span className={LABEL}>{tx("Partner")}</span>
          <select className={INPUT} value={partnerId} onChange={(e) => choosePartner(e.target.value)}>
            <option value="">{tx("Choose a partner")}</option>
            {usable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label><span className={LABEL}>{tx("Vendor")}</span>
          <select className={INPUT} value={vendorId} onChange={(e) => chooseVendor(e.target.value)}>
            <option value="">{tx("Choose…")}</option>
            {shownVendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label><span className={LABEL}>{tx("Bank account you pay it back from")}</span>
          <select className={INPUT} value={bankId} onChange={(e) => setBankId(e.target.value)}>
            <option value="">{tx("Choose…")}</option>
            {(banks ?? []).filter((b) => b.kind === "BANK").map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
          </select>
        </label>
      </div>

      {purpose === "BILLS" ? (
        <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-gray-700">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {choices === null ? <tr><td className={TD}>{tx("Loading…")}</td></tr>
                : choices.length === 0 ? <tr><td className={TD}>{tx("There are no unpaid bills.")}</td></tr>
                  : !vendorId ? <tr><td className={TD}>{tx("Choose the vendor to see its unpaid bills.")}</td></tr>
                    : bills.length === 0 ? <tr><td className={TD}>{tx("This vendor has no unpaid bills.")}</td></tr>
                      : bills.map((c) => {
                        const on = c.billId in amounts;
                        const other = code != null && c.currency !== code && !on;
                        return (
                          <tr key={c.billId} className={other ? "opacity-40" : ""}>
                            <td className={`${TD} w-8`}><input type="checkbox" id={`bill-${c.billId}`} disabled={other} checked={on} onChange={() => toggle(c)} /></td>
                            <td className={TD}><label htmlFor={`bill-${c.billId}`} className="whitespace-nowrap font-semibold">{c.billNumber}</label></td>
                            <td className={`${TD} whitespace-nowrap`}>{c.dueDate ? `${tx("Due")} ${dateLabel(c.dueDate)}` : ""}</td>
                            <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(c.balance, c.currency)}</td>
                            <td className={`${TD} w-36`}>{on && <input type="number" min={0} className={INPUT} aria-label={`${tx("Amount")} ${c.billNumber}`} value={amounts[c.billId]} onChange={(e) => setAmounts({ ...amounts, [c.billId]: e.target.value })} />}</td>
                          </tr>
                        );
                      })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label><span className={LABEL}>{tx("Deposit")}{code ? ` (${code})` : ""}</span><input type="number" min={0} className={INPUT} value={deposit} onChange={(e) => setDeposit(e.target.value)} /></label>
          <label><span className={LABEL}>{tx("Currency")}</span><input className={INPUT} value={currency} maxLength={3} placeholder={tx("Company currency")} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></label>
          <label><span className={LABEL}>{tx("Purchase order number")}</span><input className={INPUT} value={order} maxLength={60} onChange={(e) => setOrder(e.target.value)} />
            <span className={HINT}>{tx("It is kept as an advance to the vendor, to use on the order's bill.")}</span></label>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label><span className={LABEL}>{tx("Partner's fee")}{code ? ` (${code})` : ""}</span>
          <input type="number" min={0} className={INPUT} value={fee} placeholder={String(usualFee)} onChange={(e) => setFee(e.target.value)} />
          <span className={HINT}>{partner?.flatFee && fee === "" ? tx("This partner has a flat fee: enter it here.") : tx("Added to what you pay back.")}</span>
        </label>
        <label className="md:col-span-2"><span className={LABEL}>{tx("Notes")}</span><input className={INPUT} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} /></label>
      </div>
      <RepaymentPlan rows={plan} total={total > charged || amount > 0 ? total : 0} currency={code} onChange={setPlan} />
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{tx("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || !partnerId || !vendorId || amount <= 0 || tooMuch || !planReady(plan, total)} onClick={save}>{tx("Save draft")}</button>
      </div>
    </div>
  );
}