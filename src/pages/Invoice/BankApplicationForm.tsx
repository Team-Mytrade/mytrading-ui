import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Plus, Save, Trash2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { HINT, INPUT, LABEL, TD, TH, num, type FinancePartner } from "./invoiceFinanceShared";
import { BANK_APPLICATION_API, LC_DOCUMENTS, type ApplicationKind, type BankApplication, type LoanChoices, type OrderChoice, type ShipmentChoice } from "./bankApplicationShared";
import { apart, tx } from "./bankApplicationText";

type DocRow = { key: number; documentType: string; description: string; originals: string; copies: string };
let seq = 0;
const doc = (documentType: string, originals: string, copies: string, description = ""): DocRow => ({ key: seq++, documentType, description, originals, copies });
const text = (v: string | number | null | undefined) => (v == null ? "" : String(v));

/** Writing an application: the order and the LC's terms, or the shipment, what the loan pays and for how long. */
export default function BankApplicationForm({ application: a, kind, orderId, shipmentId, banks, onClose, onSaved }: {
  application: BankApplication | null; kind: ApplicationKind; orderId?: string; shipmentId?: string; banks: FinancePartner[]; onClose: () => void;
  onSaved: (a: BankApplication) => void;
}) {
  const lc = a?.content.lc;
  const usable = banks.filter((b) => b.active && b.bankAccountId != null);
  const [bank, setBank] = useState(text(a?.partnerId ?? (usable.length === 1 ? usable[0].id : null)));
  const [order, setOrder] = useState(text(a?.purchaseOrderId ?? orderId));
  const [shipment, setShipment] = useState(text(a?.shipmentId ?? shipmentId));
  const [amount, setAmount] = useState(text(a?.amount));
  const [notes, setNotes] = useState(a?.content.notes ?? "");
  const [terms, setTerms] = useState({
    lcType: lc?.lcType ?? "SIGHT", usanceDays: text(lc?.usanceDays), tolerancePercent: text(lc?.tolerancePercent), expiryDate: lc?.expiryDate ?? "",
    latestShipmentDate: lc?.latestShipmentDate ?? "", expiryPlace: lc?.expiryPlace ?? "", incoterm: lc?.incoterm ?? "", advisingBank: lc?.advisingBank ?? "",
    partialShipments: lc?.partialShipments ?? true, transhipment: lc?.transhipment ?? true,
  });
  const [documents, setDocuments] = useState<DocRow[]>(() => (lc ? lc.documents.map((d) => doc(d.documentType, text(d.originals), text(d.copies), d.description ?? "")) : [
    doc("BILL_OF_LADING", "3", "3", "Full set, clean on board"), doc("COMMERCIAL_INVOICE", "1", "3"), doc("PACKING_LIST", "1", "3"), doc("CERTIFICATE_OF_ORIGIN", "1", "1"),
  ]));
  const [days, setDays] = useState(text(a?.content.days ?? 90));
  const [bills, setBills] = useState<number[]>(a?.content.bills.map((b) => b.id) ?? []);
  const [orders, setOrders] = useState<OrderChoice[] | null>(null);
  const [shipments, setShipments] = useState<ShipmentChoice[] | null>(null);
  const [choices, setChoices] = useState<LoanChoices | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const failed = (err: unknown) => ToasterService.error(tx("Purchasing could not be read"), apiError(err, tx("You need the right to see purchase orders and shipments.")));
    if (kind === "LC") axios.get<OrderChoice[]>("/v1/api/purchase/purchase-orders").then((r) => setOrders(Array.isArray(r.data) ? r.data : [])).catch((e) => { setOrders([]); failed(e); });
    else axios.get<ShipmentChoice[]>("/v1/api/purchase/shipments").then((r) => setShipments(Array.isArray(r.data) ? r.data : [])).catch((e) => { setShipments([]); failed(e); });
  }, [kind]);

  // What a loan for the chosen shipment can pay; its orders' bills are ticked to start with
  useEffect(() => {
    setChoices(null);
    if (kind !== "LOAN" || !shipment) return;
    let live = true;
    axios.get<LoanChoices>(`${BANK_APPLICATION_API}/shipments/${shipment}/choices`).then((r) => {
      if (!live) return;
      setChoices(r.data);
      if (a && String(a.shipmentId) === shipment) return;
      const own = r.data.bills.filter((b) => b.ofShipment && b.currency === r.data.bills.find((x) => x.ofShipment)?.currency);
      setBills(own.map((b) => b.id));
      setOrder(own.length === 0 && r.data.orders.length === 1 ? String(r.data.orders[0].id) : "");
      setAmount("");
    }).catch((err) => live && ToasterService.error(tx("The shipment could not be read"), apiError(err, "")));
    return () => { live = false; };
  }, [kind, shipment, a]);

  const eligible = useMemo(() => (orders ?? []).filter((o) => ["APPROVED", "SENT", "PARTIALLY_RECEIVED"].includes(o.status) || String(o.id) === order), [orders, order]);
  const chosenOrder = kind === "LC" ? orders?.find((o) => String(o.id) === order) : undefined;
  const loanOrder = choices?.orders.find((o) => String(o.id) === order);
  const chosenBills = choices?.bills.filter((b) => bills.includes(b.id)) ?? [];
  const deposit = kind === "LOAN" && bills.length === 0;
  const currency = kind === "LC" ? chosenOrder?.currency : deposit ? loanOrder?.currency : chosenBills[0]?.currency;
  const whole = kind === "LC" ? chosenOrder?.totalAmount : deposit ? loanOrder?.total : chosenBills.reduce((s, b) => s + Number(b.open), 0);
  const set = (patch: Partial<typeof terms>) => setTerms((was) => ({ ...was, ...patch }));
  const setDoc = (key: number, patch: Partial<DocRow>) => setDocuments((was) => was.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const save = async () => {
    if (!bank || (kind === "LC" ? !order || !terms.expiryDate : !shipment || (deposit && !order))) {
      ToasterService.error(tx(kind === "LC" ? "Choose the bank and the order, and enter the expiry date." : "Choose the bank, the shipment, and the bills or the order the loan pays."));
      return;
    }
    setBusy(true);
    try {
      const body = {
        kind, partnerId: Number(bank), purchaseOrderId: kind === "LC" || deposit ? Number(order) : null, shipmentId: kind === "LOAN" ? Number(shipment) : null,
        amount: num(amount), notes: notes.trim() || null, days: kind === "LOAN" ? num(days) : null, billIds: kind === "LOAN" ? bills : null,
        lc: kind === "LC" ? {
          ...terms, usanceDays: terms.lcType === "USANCE" ? num(terms.usanceDays) : null, tolerancePercent: num(terms.tolerancePercent),
          latestShipmentDate: terms.latestShipmentDate || null, expiryPlace: terms.expiryPlace.trim() || null, incoterm: terms.incoterm.trim() || null,
          advisingBank: terms.advisingBank.trim() || null,
          documents: documents.map((d) => ({ documentType: d.documentType, description: d.description.trim() || null, originals: num(d.originals), copies: num(d.copies) })),
        } : null,
      };
      const res = a ? await axios.put<BankApplication>(`${BANK_APPLICATION_API}/${a.id}`, body) : await axios.post<BankApplication>(BANK_APPLICATION_API, body);
      ToasterService.success(tx("Draft {number} saved", { number: res.data.number }));
      onSaved(res.data);
    } catch (err) {
      ToasterService.error(tx("The application could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-4 p-4`} data-bank-application-form={kind}>
      <h2 className={CARD_TITLE}>{a ? tx("Edit {number}", { number: apart(a.number) }) : tx(kind === "LC" ? "Apply for a letter of credit" : "Apply for an import loan")}</h2>
      {usable.length === 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:!border-amber-700 dark:!text-amber-300">
          {tx("Add your bank under Invoice Finance, Finance partners, with your account with it.")} <Link to="/invoiceFinance" className="font-semibold underline">{tx("Invoice Finance")}</Link>
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className={LABEL} htmlFor="ba-bank">{tx("Bank")} *</label>
          <select id="ba-bank" className={INPUT} value={bank} onChange={(e) => setBank(e.target.value)}>
            <option value="">{tx("Choose…")}</option>
            {usable.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
          </select>
        </div>
        {kind === "LC" ? (
          <div>
            <label className={LABEL} htmlFor="ba-order">{tx("Purchase order")} *</label>
            <select id="ba-order" className={INPUT} value={order} onChange={(e) => { setOrder(e.target.value); setAmount(""); }}>
              <option value="">{tx("Choose…")}</option>
              {eligible.map((o) => <option key={o.id} value={String(o.id)}>{o.poNumber} · {o.vendor?.name ?? ""} · {money(o.totalAmount, o.currency)}</option>)}
            </select>
          </div>
        ) : (
          <div>
            <label className={LABEL} htmlFor="ba-shipment">{tx("Shipment")} *</label>
            <select id="ba-shipment" className={INPUT} value={shipment} onChange={(e) => setShipment(e.target.value)}>
              <option value="">{tx("Choose…")}</option>
              {(shipments ?? []).filter((s) => s.status !== "CANCELLED" || String(s.id) === shipment).map((s) => <option key={s.id} value={String(s.id)}>{s.shipmentNumber} · {s.vendorName ?? ""}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className={LABEL} htmlFor="ba-amount">{tx("Amount")}{currency ? ` (${currency})` : ""}</label>
          <input id="ba-amount" type="number" min="0" step="any" className={INPUT} placeholder={whole != null && whole > 0 ? String(whole) : ""} value={amount} onChange={(e) => setAmount(e.target.value)} />
          {whole != null && whole > 0 && <p className={`mt-1 ${HINT}`}>{tx("Empty: the whole {amount}", { amount: apart(money(whole, currency)) })}</p>}
        </div>
        {kind === "LOAN" && (
          <div>
            <label className={LABEL} htmlFor="ba-days">{tx("Paid back after (days)")} *</label>
            <input id="ba-days" type="number" min="1" max="360" className={INPUT} value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
        )}
      </div>

      {kind === "LOAN" && choices && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-gray-200">{tx("What the loan pays")}</h3>
          {choices.bills.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
              <table className="min-w-full"><thead className="bg-slate-50 dark:bg-[#222222]"><tr><th className={TH}>{tx("Bill")}</th><th className={TH}>{tx("Order")}</th><th className={TH}>{tx("Due")}</th><th className={`${TH} text-end`}>{tx("Open")}</th></tr></thead>
                <tbody>{choices.bills.map((b) => (
                  <tr key={b.id}>
                    <td className={TD}><label className="inline-flex items-center gap-2 font-semibold"><input type="checkbox" checked={bills.includes(b.id)}
                      onChange={(e) => { setBills(e.target.checked ? [...bills, b.id] : bills.filter((x) => x !== b.id)); setAmount(""); }} /> {b.number}</label></td>
                    <td className={TD}>{b.poNumber ?? "—"}{b.ofShipment && <span className={`ms-2 ${HINT}`}>{tx("on this shipment")}</span>}</td>
                    <td className={`${TD} whitespace-nowrap`}>{dateLabel(b.due)}</td><td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(b.open, b.currency)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {deposit && (
            <div className="max-w-md">
              <label className={LABEL} htmlFor="ba-deposit">{tx("No bill chosen: a deposit on the order")} *</label>
              <select id="ba-deposit" className={INPUT} value={order} onChange={(e) => { setOrder(e.target.value); setAmount(""); }}>
                <option value="">{tx("Choose…")}</option>
                {choices.orders.map((o) => <option key={o.id} value={String(o.id)}>{o.poNumber} · {money(o.total, o.currency)}</option>)}
              </select>
            </div>
          )}
        </div>
      )}

      {kind === "LC" && (<>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className={LABEL} htmlFor="ba-type">{tx("Payable")}</label>
            <select id="ba-type" className={INPUT} value={terms.lcType} onChange={(e) => set({ lcType: e.target.value })}>
              <option value="SIGHT">{tx("At sight")}</option><option value="USANCE">{tx("Usance (days after presentation)")}</option>
            </select>
          </div>
          {terms.lcType === "USANCE" && (
            <div><label className={LABEL} htmlFor="ba-usance">{tx("Usance days")} *</label><input id="ba-usance" type="number" min="1" max="360" className={INPUT} value={terms.usanceDays} onChange={(e) => set({ usanceDays: e.target.value })} /></div>
          )}
          <div><label className={LABEL} htmlFor="ba-tol">{tx("Tolerance ± %")}</label><input id="ba-tol" type="number" min="0" max="100" step="any" className={INPUT} placeholder="0" value={terms.tolerancePercent} onChange={(e) => set({ tolerancePercent: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ba-expiry">{tx("Expiry date")} *</label><input id="ba-expiry" type="date" min={todayInput()} className={INPUT} value={terms.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ba-ship">{tx("Latest shipment date")}</label><input id="ba-ship" type="date" min={todayInput()} max={terms.expiryDate || undefined} className={INPUT} value={terms.latestShipmentDate} onChange={(e) => set({ latestShipmentDate: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ba-place">{tx("Place of expiry")}</label><input id="ba-place" className={INPUT} maxLength={100} value={terms.expiryPlace} onChange={(e) => set({ expiryPlace: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ba-inco">{tx("Incoterm")}</label><input id="ba-inco" className={`${INPUT} uppercase`} maxLength={10} placeholder="CFR" value={terms.incoterm} onChange={(e) => set({ incoterm: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ba-advising">{tx("Advising bank (vendor's side)")}</label><input id="ba-advising" className={INPUT} maxLength={150} value={terms.advisingBank} onChange={(e) => set({ advisingBank: e.target.value })} /></div>
          <div className="flex flex-col justify-end gap-1 text-sm text-slate-700 dark:text-gray-200">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={terms.partialShipments} onChange={(e) => set({ partialShipments: e.target.checked })} /> {tx("Partial shipments allowed")}</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={terms.transhipment} onChange={(e) => set({ transhipment: e.target.checked })} /> {tx("Transhipment allowed")}</label>
          </div>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-gray-200">{tx("Documents the vendor must present")}</h3>
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setDocuments([...documents, doc("OTHER", "1", "1")])}><Plus className="h-4 w-4" /> {tx("Add a document")}</button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
            <table className="w-full min-w-[40rem]">
              <thead className="bg-slate-50 dark:bg-[#222222]"><tr><th className={TH}>{tx("Document")}</th><th className={TH}>{tx("Details")}</th><th className={`${TH} w-24`}>{tx("Originals")}</th><th className={`${TH} w-24`}>{tx("Copies")}</th><th className={TH} aria-label={tx("Remove")} /></tr></thead>
              <tbody>{documents.map((d) => (
                <tr key={d.key}>
                  <td className={TD}><select className={INPUT} aria-label={tx("Document")} value={d.documentType} onChange={(e) => setDoc(d.key, { documentType: e.target.value })}>{Object.entries(LC_DOCUMENTS).map(([k, v]) => <option key={k} value={k}>{tx(v)}</option>)}</select></td>
                  <td className={TD}><input className={INPUT} aria-label={tx("Details")} maxLength={200} value={d.description} onChange={(e) => setDoc(d.key, { description: e.target.value })} /></td>
                  <td className={TD}><input type="number" min="0" className={INPUT} aria-label={tx("Originals")} value={d.originals} onChange={(e) => setDoc(d.key, { originals: e.target.value })} /></td>
                  <td className={TD}><input type="number" min="0" className={INPUT} aria-label={tx("Copies")} value={d.copies} onChange={(e) => setDoc(d.key, { copies: e.target.value })} /></td>
                  <td className={`${TD} text-end`}><button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove")} aria-label={tx("Remove")} onClick={() => setDocuments(documents.filter((x) => x.key !== d.key))}><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      </>)}

      <div>
        <label className={LABEL} htmlFor="ba-notes">{tx("Notes for the bank")}</label>
        <textarea id="ba-notes" rows={2} className={INPUT} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{tx("Close")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}><Save className="h-4 w-4" /> {tx("Save draft")}</button>
      </div>
    </div>
  );
}