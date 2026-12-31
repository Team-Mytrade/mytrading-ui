import { useEffect, useState } from "react";
import axios from "axios";
import { Pencil, Plus, X } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { companyCurrency } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, money } from "./invoiceShared";
import { bankAccountLabel, type BankAccount } from "./bankShared";
import { CELL, FINANCE_API, HINT, INPUT, LABEL, PLAIN, TD, TH, num, type FinancePartner, type FinancePlatform } from "./invoiceFinanceShared";
import { tx } from "./invoiceFinanceText";

type Form = {
  id: number | null; name: string; contactName: string; contactEmail: string; contactPhone: string; payTo: string; bankAccountId: string; creditLimit: string;
  advancePercent: string; feePercent: string; flatFee: string; recourse: boolean; partnerCollects: boolean; active: boolean; notes: string; onlinePlatform: string; onlineAccount: string;
};
const text = (value: number | string | null | undefined) => (value == null ? "" : String(value));
const EMPTY: Form = {
  id: null, name: "", contactName: "", contactEmail: "", contactPhone: "", payTo: "", bankAccountId: "", creditLimit: "", advancePercent: "80", feePercent: "",
  flatFee: "", recourse: true, partnerCollects: false, active: true, notes: "", onlinePlatform: "", onlineAccount: "",
};

/** Finance partners and their usual terms. Only approvers change them: customers are told to pay where it says here. */
export default function FinancePartners({ partners, banks, canChange, onSaved }: {
  partners: FinancePartner[] | null; banks: BankAccount[] | null; canChange: boolean; onSaved: () => void;
}) {
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [platforms, setPlatforms] = useState<FinancePlatform[]>([]);
  useEffect(() => {
    axios.get<FinancePlatform[]>(FINANCE_API + "/platforms").then((res) => setPlatforms(Array.isArray(res.data) ? res.data : [])).catch(() => setPlatforms([]));
  }, []);
  const base = companyCurrency();
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  const save = async () => {
    if (!form) return;
    const { id, bankAccountId, creditLimit, advancePercent, feePercent, flatFee, ...rest } = form;
    const body = {
      ...rest, bankAccountId: num(bankAccountId), creditLimit: num(creditLimit), advancePercent: num(advancePercent), feePercent: num(feePercent), flatFee: num(flatFee),
    };
    try {
      setBusy(true);
      await (id ? axios.put(`${FINANCE_API}/partners/${id}`, body) : axios.post(`${FINANCE_API}/partners`, body));
      ToasterService.success(tx("Partner saved"));
      setForm(null);
      onSaved();
    } catch (err) {
      ToasterService.error(tx("That could not be done"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const input = (key: "name" | "contactName" | "contactEmail" | "contactPhone" | "creditLimit" | "advancePercent" | "feePercent" | "flatFee" | "notes" | "onlineAccount", label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}, wide = "") => (
    <label className={wide}><span className={LABEL}>{label}</span>
      <input className={INPUT} value={form?.[key] ?? ""} onChange={(e) => set({ [key]: e.target.value })} {...props} />
    </label>
  );

  return (
    <>
      {form && (
        <div className={`${CARD} space-y-3 p-4`} data-partner-form>
          <div className="flex items-center justify-between">
            <h2 className={CARD_TITLE}>{form.id ? tx("Edit {number}", { number: form.name }) : tx("New finance partner")}</h2>
            <button type="button" className={ROW_ICON_BUTTON} onClick={() => setForm(null)} aria-label={tx("Close")}><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {input("name", tx("Name"), { maxLength: 150 })}
            {input("contactName", tx("Contact"), { maxLength: 100 })}
            {input("contactEmail", tx("Email"), { maxLength: 150, type: "email" })}
            {input("contactPhone", tx("Phone"), { maxLength: 40, dir: "ltr" })}
            {input("advancePercent", tx("Advance %"), { type: "number", min: 0, max: 100 })}
            {input("feePercent", tx("Fee % of the advance"), { type: "number", min: 0, max: 100 })}
            {input("flatFee", tx("Flat fee ({currency})", { currency: base }), { type: "number", min: 0 })}
            {input("creditLimit", tx("Limit ({currency})", { currency: base }), { type: "number", min: 0 })}
            <label className="md:col-span-2"><span className={LABEL}>{tx("Bank account it pays into")}</span>
              <select className={INPUT} value={form.bankAccountId} onChange={(e) => set({ bankAccountId: e.target.value })}>
                <option value="">{tx("Choose…")}</option>
                {(banks ?? []).filter((b) => b.kind === "BANK").map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
              </select>
            </label>
            <label className="md:col-span-2"><span className={LABEL}>{tx("Where customers pay it (printed on the invoice)")}</span>
              <input className={INPUT} value={form.payTo} maxLength={500} placeholder={tx("e.g. bank, account name and IBAN")} onChange={(e) => set({ payTo: e.target.value })} />
            </label>
            {(platforms.length > 0 || form.onlinePlatform) && (<>
              <label className="md:col-span-2"><span className={LABEL}>{tx("Send applications online through")}</span>
                <select className={INPUT} value={form.onlinePlatform} onChange={(e) => set({ onlinePlatform: e.target.value })}>
                  <option value="">{tx("Not connected: you give them to it yourself")}</option>
                  {platforms.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                </select>
              </label>
              {form.onlinePlatform && input("onlineAccount", tx("Your account number with it"), { maxLength: 100, dir: "ltr" }, "md:col-span-2")}
            </>)}
            {input("notes", tx("Notes"), { maxLength: 1000 }, "md:col-span-4")}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-gray-200">
            <label className="flex items-center gap-2"><input type="radio" name="partner-recourse" checked={form.recourse} onChange={() => set({ recourse: true })} />{tx("With recourse")}</label>
            <label className="flex items-center gap-2"><input type="radio" name="partner-recourse" checked={!form.recourse} onChange={() => set({ recourse: false })} />{tx("Without recourse")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.partnerCollects} onChange={(e) => set({ partnerCollects: e.target.checked })} />{tx("The partner collects from customers")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />{tx("In use")}</label>
          </div>
          <p className={HINT}>{tx(form.recourse ? "If a customer doesn't pay, you pay the partner back." : "The invoices are sold: if a customer doesn't pay, it is the partner's loss.")}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{tx("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{tx("Save")}</button>
          </div>
        </div>
      )}

      <div className={`${CARD} overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <h2 className={CARD_TITLE}>{tx("Finance partners")}</h2>
          {canChange && !form && <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm(EMPTY)}><Plus className="h-4 w-4" /> {tx("Add partner")}</button>}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tx("Name")}</th><th className={TH}>{tx("Terms")}</th><th className={`${TH} text-end`}>{tx("Limit ({currency})", { currency: base })}</th>
                <th className={`${TH} text-end`}>{tx("Out now")}</th><th className={`${TH} text-end`}>{tx("Free")}</th><th className={TH} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {partners === null ? <tr><td className={TD} colSpan={6}>{tx("Loading…")}</td></tr>
                : partners.length === 0 ? <tr><td className={TD} colSpan={6}>{tx("No finance partners yet.")}</td></tr>
                  : partners.map((p) => (
                    <tr key={p.id}>
                      <td className={TD}><span className="font-semibold">{p.name}</span>
                        <span className={`block ${HINT}`}>{!p.active ? tx("No longer used") : [p.contactName, p.contactPhone].filter(Boolean).join(" · ")}</span></td>
                      <td className={TD}>
                        {[p.advancePercent != null && `${tx("Advance")} ${p.advancePercent}%`, p.feePercent != null && `${tx("Fee")} ${p.feePercent}%`,
                          p.flatFee ? money(p.flatFee, base) : null].filter(Boolean).join(" · ")}
                        <span className={`block ${HINT}`}>{tx(p.recourse ? "With recourse" : "Without recourse")} · {tx(p.partnerCollects ? "Partner collects" : "You collect")}</span>
                      </td>
                      <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{p.creditLimit == null ? tx("No limit noted") : money(p.creditLimit, base)}</td>
                      <td className={`${TD} whitespace-nowrap text-end tabular-nums`}>{money(p.used, base)}</td>
                      <td className={`${CELL} whitespace-nowrap text-end tabular-nums ${p.free != null && p.free < 0 ? "font-semibold text-rose-600 dark:text-rose-400" : PLAIN}`}>{p.free == null ? "—" : money(p.free, base)}</td>
                      <td className={`${TD} text-end`}>
                        {canChange && (
                          <button type="button" className={ROW_ICON_BUTTON} aria-label={tx("Edit")} onClick={() => setForm({
                            id: p.id, name: p.name, contactName: text(p.contactName), contactEmail: text(p.contactEmail), contactPhone: text(p.contactPhone), payTo: text(p.payTo),
                            bankAccountId: text(p.bankAccountId), creditLimit: text(p.creditLimit), advancePercent: text(p.advancePercent), feePercent: text(p.feePercent),
                            flatFee: text(p.flatFee), recourse: p.recourse, partnerCollects: p.partnerCollects, active: p.active, notes: text(p.notes), onlinePlatform: text(p.onlinePlatform), onlineAccount: text(p.onlineAccount),
                          })}><Pencil className="h-4 w-4" /></button>
                        )}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
