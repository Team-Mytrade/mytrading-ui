import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Check, FileText, Pencil, RefreshCw, Send } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { companyCurrency, formatDateTime } from "../../company/format";
import { CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money, saveBlob, todayInput } from "./invoiceShared";
import { HINT, INPUT, LABEL, TD, TH, num } from "./invoiceFinanceShared";
import { BANK_APPLICATION_API, LC_DOCUMENTS, type BankApplication } from "./bankApplicationShared";
import { apart, tx } from "./bankApplicationText";
import { askConfirm } from "../../Services/dialogs";

type Step = "approve" | "given" | "send" | "check" | "answer" | "take" | "withdraw" | "cancel";

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (children ? <div><span className={LABEL}>{tx(label)}</span><span className="text-sm">{children}</span></div> : null);

/** One application: what the bank gets, the next step, the bank's terms and what they became. */
export default function BankApplicationDetail({ application: a, canChange, canApprove, onEdit, onChanged }: {
  application: BankApplication; canChange: boolean; canApprove: boolean; onEdit: () => void; onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"given" | "answer" | null>(null);
  const [given, setGiven] = useState({ date: todayInput(), reference: "" });
  const o = a.offer;
  const [answer, setAnswer] = useState({
    approved: true, reason: "", date: o?.on ?? todayInput(), amount: String(o?.amount ?? a.amount), charges: o?.charges != null ? String(o.charges) : "", lcNumber: o?.lcNumber ?? "",
    marginPercent: o?.marginPercent != null ? String(o.marginPercent) : "", yearlyRate: o?.yearlyRate != null ? String(o.yearlyRate) : "", interest: "", dueDate: o?.dueDate ?? "", validUntil: o?.validUntil ?? "",
  });
  const c = a.content;
  const lc = a.kind === "LC";
  const cash = (v: number | null | undefined) => money(v ?? 0, a.currency);
  const setA = (patch: Partial<typeof answer>) => setAnswer((was) => ({ ...was, ...patch }));

  const act = async (step: Step, body?: object, ask?: string) => {
    if (ask && !await askConfirm(ask)) return;
    try {
      setBusy(true);
      const r = (await axios.post<BankApplication>(`${BANK_APPLICATION_API}/${a.id}/${step}`, body ?? {})).data;
      setDialog(null);
      if (step === "take" && r.status === "DONE") ToasterService.success(tx(lc ? "Draft letter of credit {number} made" : "Draft request {number} made", { number: r.resultNumber ?? "" }));
      onChanged();
    } catch (err) {
      ToasterService.error(tx("That could not be done"), apiError(err, ""));
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  const download = async () => {
    try {
      setBusy(true);
      saveBlob((await axios.get<Blob>(`${BANK_APPLICATION_API}/${a.id}/pdf`, { responseType: "blob" })).data, `${a.number}.pdf`);
    } catch {
      ToasterService.error(tx("The PDF could not be made"));
    } finally {
      setBusy(false);
    }
  };
  const names = { number: apart(a.number), bank: apart(a.bankName) };
  const total = o && !lc ? Number(o.amount) + Number(o.interest ?? 0) + Number(o.charges ?? 0) : 0;

  return (
    <div className="sticky start-0 w-[100cqw] space-y-4 bg-slate-50 p-4 dark:bg-[#222222]" data-bank-application={a.status}>
      <div className="flex flex-wrap items-center gap-2">
        {a.status === "DRAFT" && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy}
          onClick={() => act("approve", { revision: a.revision }, tx("Have you read {number}? Once approved it can be given to {bank}.", names))}><Check className="h-4 w-4" /> {tx("Approve")}</button>}
        {a.status === "READY" && a.online && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy}
          onClick={() => act("send", undefined, tx("Send {number} to {bank} now?", names))}><Send className="h-4 w-4" /> {tx("Send online")}</button>}
        {a.status === "SENDING" && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => act("send")}><Send className="h-4 w-4" /> {tx("Send again")}</button>}
        {(a.status === "APPROVED" || a.status === "TAKING") && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy}
          onClick={() => act("take", undefined, tx(lc ? "Take the terms of {bank} and make a draft letter of credit?" : "Take the terms of {bank} and make a draft request under Invoice Finance?", names))}>
          <Check className="h-4 w-4" /> {tx(a.status === "TAKING" ? "Take the terms again" : "Take the terms")}</button>}
        {a.status === "READY" && canChange && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDialog(dialog === "given" ? null : "given")}>{tx("Given to the bank")}</button>}
        {(a.status === "SENT" || a.status === "APPROVED") && a.byHand && canChange && <button type="button" className={SECONDARY_BUTTON} disabled={busy}
          onClick={() => setDialog(dialog === "answer" ? null : "answer")}>{tx(a.status === "SENT" ? "Enter the bank's answer" : "Correct the bank's answer")}</button>}
        {(a.status === "SENT" || a.status === "APPROVED") && !a.byHand && <button type="button" className={SECONDARY_BUTTON} disabled={busy || !canChange} onClick={() => act("check")}><RefreshCw className="h-4 w-4" /> {tx("Check now")}</button>}
        {a.approvedAt && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={download}><FileText className="h-4 w-4" /> PDF</button>}
        {["DRAFT", "READY", "DECLINED"].includes(a.status) && canChange && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onEdit}><Pencil className="h-4 w-4" /> {tx("Edit")}</button>}
        {["SENDING", "SENT", "APPROVED"].includes(a.status) && canApprove && <button type="button" className={SECONDARY_BUTTON} disabled={busy}
          onClick={() => act("withdraw", undefined, tx("Withdraw {number} from {bank}? It is a draft again.", names))}>{tx("Withdraw")}</button>}
        {["DRAFT", "READY", "DECLINED"].includes(a.status) && canChange && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => act("cancel", undefined, tx("Cancel {number}?", names))}>{tx("Cancel application")}</button>}
      </div>

      {a.online?.test && !a.byHand && a.status !== "DONE" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:!border-amber-700 dark:!text-amber-300">{tx("This bank is connected to a made-up test bank: nothing leaves the server and no money comes.")}</p>}
      {a.status === "DRAFT" && !canApprove && <p className={HINT}>{tx("A finance manager has to approve it before it can go to the bank.")}</p>}
      {(a.status === "SENDING" || a.status === "TAKING") && <p className={HINT}>{tx("Nobody knows if the bank got it. Do it again: the bank counts it once.")}</p>}
      {a.problem && <p className="text-sm text-rose-600 dark:text-rose-400">{a.problem}</p>}

      {dialog === "given" && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-gray-700 dark:bg-[#272727]">
          <div><label className={LABEL} htmlFor="ba-given">{tx("Given on")}</label><input id="ba-given" type="date" max={todayInput()} className={INPUT} value={given.date} onChange={(e) => setGiven({ ...given, date: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ba-ref">{tx("The bank's reference")}</label><input id="ba-ref" className={INPUT} maxLength={100} value={given.reference} onChange={(e) => setGiven({ ...given, reference: e.target.value })} /></div>
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => act("given", { date: given.date || null, reference: given.reference })}>{tx("Save")}</button>
        </div>
      )}
      {dialog === "answer" && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-gray-700 dark:bg-[#272727]">
          <div className="flex flex-wrap gap-6 text-sm text-slate-700 dark:text-gray-200">
            <label className="inline-flex items-center gap-2"><input type="radio" name="ba-approved" checked={answer.approved} onChange={() => setA({ approved: true })} /> {tx("The bank approved it")}</label>
            <label className="inline-flex items-center gap-2"><input type="radio" name="ba-approved" checked={!answer.approved} onChange={() => setA({ approved: false })} /> {tx("The bank declined it")}</label>
          </div>
          {!answer.approved ? <div><label className={LABEL} htmlFor="ba-reason">{tx("Why")}</label><input id="ba-reason" className={INPUT} maxLength={300} value={answer.reason} onChange={(e) => setA({ reason: e.target.value })} /></div> : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div><label className={LABEL} htmlFor="ba-on">{tx("Date")}</label><input id="ba-on" type="date" max={todayInput()} className={INPUT} value={answer.date} onChange={(e) => setA({ date: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="ba-approved-amount">{tx("Amount")} ({a.currency})</label><input id="ba-approved-amount" type="number" min="0" step="any" className={INPUT} value={answer.amount} onChange={(e) => setA({ amount: e.target.value })} /></div>
              {lc ? (<>
                <div><label className={LABEL} htmlFor="ba-lc">{tx("LC number (from the bank)")} *</label><input id="ba-lc" className={`${INPUT} uppercase`} maxLength={40} value={answer.lcNumber} onChange={(e) => setA({ lcNumber: e.target.value })} /></div>
                <div><label className={LABEL} htmlFor="ba-margin">{tx("Margin %")}</label><input id="ba-margin" type="number" min="0" max="100" step="any" placeholder="0" className={INPUT} value={answer.marginPercent} onChange={(e) => setA({ marginPercent: e.target.value })} /></div>
              </>) : (<>
                <div><label className={LABEL} htmlFor="ba-due">{tx("Paid back on")} *</label><input id="ba-due" type="date" min={todayInput()} className={INPUT} value={answer.dueDate} onChange={(e) => setA({ dueDate: e.target.value })} /></div>
                <div><label className={LABEL} htmlFor="ba-rate">{tx("Interest a year %")}</label><input id="ba-rate" type="number" min="0" max="100" step="any" placeholder="0" className={INPUT} value={answer.yearlyRate} onChange={(e) => setA({ yearlyRate: e.target.value })} /></div>
                <div><label className={LABEL} htmlFor="ba-interest">{tx("Interest in all")} ({a.currency})</label><input id="ba-interest" type="number" min="0" step="any" placeholder={tx("From the rate")} className={INPUT} value={answer.interest} onChange={(e) => setA({ interest: e.target.value })} /></div>
              </>)}
              <div><label className={LABEL} htmlFor="ba-charges">{tx("Bank charges")} ({lc ? companyCurrency() : a.currency})</label><input id="ba-charges" type="number" min="0" step="any" placeholder="0" className={INPUT} value={answer.charges} onChange={(e) => setA({ charges: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="ba-valid">{tx("Can be taken until")}</label><input id="ba-valid" type="date" className={INPUT} value={answer.validUntil} onChange={(e) => setA({ validUntil: e.target.value })} /></div>
            </div>
          )}
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => act("answer", answer.approved ? {
            approved: true, date: answer.date || null, amount: num(answer.amount), charges: num(answer.charges), lcNumber: answer.lcNumber, marginPercent: num(answer.marginPercent),
            yearlyRate: num(answer.yearlyRate), interest: num(answer.interest), dueDate: answer.dueDate || null, validUntil: answer.validUntil || null,
          } : { approved: false, reason: answer.reason })}>{tx("Save")}</button>
        </div>
      )}

      {o && (
        <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-slate-700 dark:border-gray-700 dark:bg-[#272727] dark:text-gray-200">
          <h3 className={CARD_TITLE}>{tx("The bank's terms")}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Amount">{cash(o.amount)}</Fact>
            {lc ? (<><Fact label="LC number">{o.lcNumber}</Fact><Fact label="Margin %">{`${Number(o.marginPercent ?? 0)}%`}</Fact><Fact label="Bank charges">{money(o.charges ?? 0, companyCurrency())}</Fact></>)
              : (<><Fact label="Interest">{`${cash(o.interest)} (${Number(o.yearlyRate ?? 0)}%)`}</Fact><Fact label="Bank charges">{cash(o.charges)}</Fact><Fact label="Paid back">{`${cash(total)} · ${dateLabel(o.dueDate)}`}</Fact></>)}
            <Fact label="Can be taken until">{o.validUntil && dateLabel(o.validUntil)}</Fact>
          </div>
          {a.status === "DONE" && a.resultNumber && (
            <p className="text-sm">
              {tx(lc ? "Became letter of credit {number}. Open it there once the bank has issued it." : "Became request {number}. Record there when the bank has paid the vendor.", { number: apart(a.resultNumber) })}{" "}
              <Link className="font-semibold text-cyan-700 underline dark:text-cyan-300" to={lc ? "/lettersOfCredit" : "/invoiceFinance"}>{tx(lc ? "Letters of Credit" : "Invoice Finance")}</Link>
            </p>
          )}
        </section>
      )}

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-slate-700 dark:border-gray-700 dark:bg-[#272727] dark:text-gray-200">
        <h3 className={CARD_TITLE}>{tx("What the bank gets")}</h3>
        <p className="text-sm"><strong>{c.company.name}</strong>{[c.company.address, c.company.taxNumber, c.company.tradeLicence, c.company.phone, c.company.email].filter(Boolean).map((x) => ` · ${x}`).join("")}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Vendor">{c.vendor}</Fact><Fact label="Amount">{cash(c.amount)}</Fact><Fact label="Purchase order">{c.poNumber}</Fact>
          {!lc && <Fact label="Paid back after (days)">{c.days}</Fact>}
          {c.lc && (<>
            <Fact label="Payable">{c.lc.lcType === "USANCE" ? tx("{days} days after presentation", { days: c.lc.usanceDays ?? 0 }) : tx("At sight")}</Fact>
            <Fact label="Tolerance ± %">{Number(c.lc.tolerancePercent ?? 0) > 0 ? `${Number(c.lc.tolerancePercent)}%` : null}</Fact>
            <Fact label="Expiry">{[dateLabel(c.lc.expiryDate), c.lc.expiryPlace].filter(Boolean).join(", ")}</Fact>
            <Fact label="Latest shipment date">{c.lc.latestShipmentDate && dateLabel(c.lc.latestShipmentDate)}</Fact>
            <Fact label="Incoterm">{c.lc.incoterm}</Fact><Fact label="Advising bank">{c.lc.advisingBank}</Fact>
            <Fact label="Partial shipments">{tx(c.lc.partialShipments === false ? "Not allowed" : "Allowed")}</Fact><Fact label="Transhipment">{tx(c.lc.transhipment === false ? "Not allowed" : "Allowed")}</Fact>
          </>)}
          {c.shipment && (<>
            <Fact label="Shipment">{c.shipment.number}</Fact><Fact label="Transport document">{c.shipment.transportDocument}</Fact>
            <Fact label="Carrier">{[c.shipment.carrier, c.shipment.vessel].filter(Boolean).join(" · ")}</Fact><Fact label="Route">{[c.shipment.from, c.shipment.to].filter(Boolean).join(" → ")}</Fact>
            <Fact label="Incoterm">{c.shipment.incoterm}</Fact><Fact label="Departure / arrival">{`${dateLabel(c.shipment.departure)} / ${dateLabel(c.shipment.arrival)}`}</Fact>
          </>)}
        </div>
        {c.shipment && c.shipment.goods.length > 0 && <Fact label="Goods">{c.shipment.goods.join("; ")}</Fact>}
        {c.lc && c.lc.documents.length > 0 && (
          <div className="overflow-x-auto"><table className="min-w-full"><thead><tr><th className={TH}>{tx("Document")}</th><th className={TH}>{tx("Details")}</th><th className={`${TH} text-end`}>{tx("Originals")}</th><th className={`${TH} text-end`}>{tx("Copies")}</th></tr></thead>
            <tbody>{c.lc.documents.map((d, i) => <tr key={i}><td className={TD}>{tx(LC_DOCUMENTS[d.documentType] ?? d.documentType)}</td><td className={TD}>{d.description}</td><td className={`${TD} text-end`}>{d.originals}</td><td className={`${TD} text-end`}>{d.copies}</td></tr>)}</tbody></table></div>
        )}
        {c.bills.length > 0 && (
          <div className="overflow-x-auto"><table className="min-w-full"><thead><tr><th className={TH}>{tx("Bill")}</th><th className={TH}>{tx("Due")}</th><th className={`${TH} text-end`}>{tx("Open")}</th></tr></thead>
            <tbody>{c.bills.map((b) => <tr key={b.id}><td className={TD}>{b.number}</td><td className={TD}>{dateLabel(b.due)}</td><td className={`${TD} text-end tabular-nums`}>{cash(b.amount)}</td></tr>)}</tbody></table></div>
        )}
        <Fact label="Notes for the bank">{c.notes}</Fact>
        <p className={HINT}>
          {[a.approvedAt && tx("Approved by {name} on {date}", { name: apart(a.approvedBy || "—"), date: apart(formatDateTime(a.approvedAt)) }),
            a.sentAt && tx(a.byHand ? "Given to the bank on {date}" : "Sent on {date}", { date: apart(a.byHand ? dateLabel(a.sentAt.slice(0, 10)) : formatDateTime(a.sentAt)) }), a.reference].filter(Boolean).join(" · ")}
        </p>
      </section>
    </div>
  );
}