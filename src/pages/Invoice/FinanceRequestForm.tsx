import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { X } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, dateLabel, money } from "./invoiceShared";
import { bankAccountLabel, type BankAccount } from "./bankShared";
import { GRADE_TONES, type CreditGrade } from "./creditGradeShared";
import { FINANCE_API, HINT, INPUT, LABEL, TD, num, type FinanceChoice, type FinancePartner, type FinanceRequest } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";
import { useTextMatch } from "../../names/arabicNames";

/** A new or draft request: the partner, its terms for this one, and the invoices it pays early. */
export default function FinanceRequestForm({ request, partners, banks, onClose, onSaved }: {
  request: FinanceRequest | null; partners: FinancePartner[]; banks: BankAccount[] | null; onClose: () => void; onSaved: () => void;
}) {
  const usable = partners.filter((p) => p.active || p.id === request?.partnerId);
  const first = usable.length === 1 ? usable[0] : undefined;
  const [partnerId, setPartnerId] = useState(String(request?.partnerId ?? first?.id ?? ""));
  const [recourse, setRecourse] = useState(request?.recourse ?? first?.recourse ?? true);
  const [collects, setCollects] = useState(request?.partnerCollects ?? first?.partnerCollects ?? false);
  const [bankId, setBankId] = useState(String(request?.bankAccountId ?? first?.bankAccountId ?? ""));
  const [advance, setAdvance] = useState(request ? String(request.advanceAmount) : "");
  const [fee, setFee] = useState(request ? String(request.feeAmount) : "");
  const [notes, setNotes] = useState(request?.notes ?? "");
  const [chosen, setChosen] = useState<Set<number>>(new Set(request?.invoices.map((i) => i.invoiceId) ?? []));
  const [choices, setChoices] = useState<FinanceChoice[] | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get<FinanceChoice[]>(`${FINANCE_API}/choices`, { params: request ? { request: request.id } : {} })
      .then((r) => setChoices(Array.isArray(r.data) ? r.data : []))
      .catch((err) => { setChoices([]); ToasterService.error(tx("Invoice finance could not be loaded"), apiError(err, "")); });
  }, [request]);

  const partner = partners.find((p) => String(p.id) === partnerId);
  const picked = useMemo(() => (choices ?? []).filter((c) => chosen.has(c.invoiceId)), [choices, chosen]);
  const currency = picked[0]?.currency;
  const total = picked.reduce((sum, c) => sum + Number(c.balance), 0);
  const usualAdvance = Math.round(total * (partner?.advancePercent ?? 100)) / 100;
  const usualFee = Math.round((num(advance) ?? usualAdvance) * (partner?.feePercent ?? 0)) / 100;
  const matches = useTextMatch(search);
  const shown = (choices ?? []).filter((c) => matches(`${c.invoiceNumber} ${c.customerName}`));

  const choosePartner = (id: string) => {
    setPartnerId(id);
    const p = partners.find((x) => String(x.id) === id);
    if (p) {
      setRecourse(p.recourse);
      setCollects(p.partnerCollects);
      setBankId(p.bankAccountId ? String(p.bankAccountId) : "");
      setAdvance("");
      setFee("");
    }
  };
  const toggle = (id: number) => {
    setChosen((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next; });
    // Amounts typed for other invoices no longer fit
    setAdvance("");
    setFee("");
  };

  const save = async () => {
    const body = {
      partnerId: num(partnerId), invoiceIds: picked.map((c) => c.invoiceId), recourse, partnerCollects: collects, bankAccountId: num(bankId),
      advanceAmount: num(advance), feeAmount: num(fee), notes: notes || null,
    };
    try {
      setBusy(true);
      await (request ? axios.put(`${FINANCE_API}/requests/${request.id}`, body) : axios.post(`${FINANCE_API}/requests`, body));
      ToasterService.success(tx("Request saved"));
      onSaved();
    } catch (err) {
      ToasterService.error(tx("That could not be done"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`} data-finance-form>
      <div className="flex items-center justify-between">
        <h2 className={CARD_TITLE}>{request ? tx("Edit {number}", { number: request.requestNumber }) : tx("New finance request")}</h2>
        <button type="button" className={ROW_ICON_BUTTON} onClick={onClose} aria-label={tx("Close")}><X className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <label className="md:col-span-2"><span className={LABEL}>{tx("Partner")}</span>
          <select className={INPUT} value={partnerId} onChange={(e) => choosePartner(e.target.value)}>
            <option value="">{tx("Choose a partner")}</option>
            {usable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="md:col-span-2"><span className={LABEL}>{tx("Bank account it pays into")}</span>
          <select className={INPUT} value={bankId} onChange={(e) => setBankId(e.target.value)}>
            <option value="">{tx("Choose…")}</option>
            {(banks ?? []).filter((b) => b.kind === "BANK").map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-gray-200">
        <label className="flex items-center gap-2"><input type="radio" name="request-recourse" checked={recourse} onChange={() => setRecourse(true)} />{tx("With recourse")}</label>
        <label className="flex items-center gap-2"><input type="radio" name="request-recourse" checked={!recourse} onChange={() => setRecourse(false)} />{tx("Without recourse")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={collects} onChange={(e) => setCollects(e.target.checked)} />{tx("The partner collects from customers")}</label>
      </div>
      <p className={HINT}>{tx(recourse ? "If a customer doesn't pay, you pay the partner back." : "The invoices are sold: if a customer doesn't pay, it is the partner's loss.")}</p>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className={CARD_TITLE}>{tx("Choose the invoices")}</h3>
          <p className={HINT}>{tx("Issued, not overdue, and not in another request or a payment plan. A request is in one currency.")}</p>
        </div>
        <input className={`${INPUT} max-w-xs`} value={search} placeholder={tx("Search invoices and customers")} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-gray-700">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {choices === null ? <tr><td className={TD}>{tx("Loading…")}</td></tr>
              : choices.length === 0 ? <tr><td className={TD}>{tx("No invoice can be financed now.")}</td></tr>
                : shown.map((c) => {
                  const other = currency != null && c.currency !== currency && !chosen.has(c.invoiceId);
                  return (
                    <tr key={c.invoiceId} className={other ? "opacity-40" : ""}>
                      <td className={`${TD} w-8`}><input type="checkbox" id={`choice-${c.invoiceId}`} disabled={other} checked={chosen.has(c.invoiceId)} onChange={() => toggle(c.invoiceId)} /></td>
                      <td className={TD}><label htmlFor={`choice-${c.invoiceId}`} className="font-semibold">{c.invoiceNumber}</label></td>
                      <td className={TD}>{c.customerName}
                        {c.grade && <span title={tx("Credit grade {grade}", { grade: c.grade })} className={`ms-2 rounded px-1.5 py-0.5 text-xs font-semibold ${GRADE_TONES[c.grade as CreditGrade] ?? ""}`}>{c.grade}</span>}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>{tx("Due")} {dateLabel(c.dueDate)}</td>
                      <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(c.balance, c.currency)}</td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <label><span className={LABEL}>{tx("Expected advance")}{currency ? ` (${currency})` : ""}</span>
          <input type="number" min={0} className={INPUT} value={advance} placeholder={picked.length ? String(usualAdvance) : ""} onChange={(e) => setAdvance(e.target.value)} />
          {!advance && <span className={HINT}>{tx("from the partner's terms")}</span>}
        </label>
        <label><span className={LABEL}>{tx("Expected fee")}{currency ? ` (${currency})` : ""}</span>
          <input type="number" min={0} className={INPUT} value={fee} placeholder={picked.length && !partner?.flatFee ? String(usualFee) : ""} onChange={(e) => setFee(e.target.value)} />
          {!fee && <span className={HINT}>{tx("from the partner's terms")}</span>}
        </label>
        <label className="md:col-span-2"><span className={LABEL}>{tx("Notes")}</span><input className={INPUT} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-slate-700 dark:text-gray-200">
          {picked.length > 0 && <strong>{tx("{n} chosen, {amount}", { n: picked.length, amount: money(total, currency) })}</strong>}{" "}
          {picked.length > 0 && partner && (num(fee) != null || !partner.flatFee)
            && tx("You would receive about {amount} now.", { amount: money((num(advance) ?? usualAdvance) - (num(fee) ?? usualFee), currency) })}
        </span>
        <span className="flex gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{tx("Cancel")}</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={busy || !partnerId || picked.length === 0} onClick={save}>{tx("Save draft")}</button>
        </span>
      </div>
    </div>
  );
}
