import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, currencyChoices } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { bankAccountLabel, useBankAccounts } from "./bankShared";
import { t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

// Finance → Bank Guarantees (backlog 9.3.6 FIN-5): bonds the bank gave for the company (performance, bid, advance
// payment...), the margin it holds and its charges; issue, extend, release or record a claim.

const API = `${INVOICE_API}/bank-guarantees`;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

const TYPES: Record<string, string> = {
  PERFORMANCE: "Performance", BID: "Bid / tender", ADVANCE_PAYMENT: "Advance payment", RETENTION: "Retention", FINANCIAL: "Financial", OTHER: "Other",
};
const STATUS: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: "Draft", tone: "bg-amber-50 text-amber-700" },
  ISSUED: { label: "Issued", tone: "bg-cyan-50 text-cyan-700" },
  RELEASED: { label: "Released", tone: "bg-emerald-50 text-emerald-700" },
  CLAIMED: { label: "Claimed", tone: "bg-rose-50 text-rose-700" },
  CANCELLED: { label: "Cancelled", tone: "bg-slate-100 text-slate-600" },
};

interface Guarantee {
  id: number; guaranteeNumber: string; bankReference: string | null; type: string; status: string; beneficiaryName: string; customerId: number | null;
  contractReference: string | null; bankAccountId: number | null; issuingBank: string | null; currency: string; amount: number;
  issueDate: string; expiryDate: string; claimExpiryDate: string | null; daysLeft: number | null; marginPercent: number; marginAmount: number;
  marginHeld: number; charges: number; extensions: number; claimedAmount: number | null; closedOn: string | null; closeReason: string | null; notes: string | null;
}
type Form = {
  id: number | null; type: string; beneficiaryName: string; contractReference: string; bankAccountId: string; issuingBank: string; bankReference: string;
  currency: string; amount: string; issueDate: string; expiryDate: string; claimExpiryDate: string; marginPercent: string; notes: string;
};
type Step = { kind: "issue" | "extend" | "release" | "claim"; g: Guarantee; a: string; b: string; c: string; d: string };

const empty = (): Form => ({
  id: null, type: "PERFORMANCE", beneficiaryName: "", contractReference: "", bankAccountId: "", issuingBank: "", bankReference: "",
  currency: companyCurrency(), amount: "", issueDate: todayInput(), expiryDate: "", claimExpiryDate: "", marginPercent: "10", notes: "",
});

export default function BankGuarantees() {
  const { canCreate, canUpdate, canDelete, canApprove } = usePermissions("INVOICE");
  const banks = useBankAccounts();
  const [rows, setRows] = useState<Guarantee[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    axios.get<Guarantee[]>(API).then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setRows([]);
      ToasterService.error(t("Bank guarantees could not be loaded"), apiError(err, ""));
    });
  }, []);
  useEffect(load, [load]);

  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const setS = (patch: Partial<Step>) => setStep((s) => (s ? { ...s, ...patch } : s));

  const save = async () => {
    if (!form) return;
    const body = {
      type: form.type, beneficiaryName: form.beneficiaryName, customerId: null, contractReference: form.contractReference || null,
      bankAccountId: form.bankAccountId ? Number(form.bankAccountId) : null, issuingBank: form.issuingBank || null, bankReference: form.bankReference || null,
      currency: form.currency, amount: form.amount === "" ? null : Number(form.amount), issueDate: form.issueDate || null, expiryDate: form.expiryDate || null,
      claimExpiryDate: form.claimExpiryDate || null, marginPercent: form.marginPercent === "" ? 0 : Number(form.marginPercent), notes: form.notes || null,
    };
    try {
      setBusy(true);
      await (form.id ? axios.put(`${API}/${form.id}`, body) : axios.post(API, body));
      ToasterService.success(t("Bank guarantee saved"));
      setForm(null);
      load();
    } catch (err) {
      ToasterService.error(t("The bank guarantee could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (!step) return;
    const num = (v: string) => (v === "" ? null : Number(v));
    const { kind, g } = step;
    const body = kind === "issue" ? { bankReference: step.a || null, charges: num(step.b) }
      : kind === "extend" ? { expiryDate: step.a || null, claimExpiryDate: step.d || null, amount: num(step.b), charges: num(step.c) }
        : kind === "release" ? { releasedOn: step.a || null, reason: step.b || null }
          : { claimedOn: step.a || null, amount: num(step.b), reason: step.c };
    try {
      setBusy(true);
      await axios.post(`${API}/${g.id}/${kind}`, body);
      ToasterService.success(t(kind === "issue" ? "Guarantee issued" : kind === "extend" ? "Guarantee extended" : kind === "release" ? "Guarantee released" : "Claim recorded"));
      setStep(null);
      load();
    } catch (err) {
      ToasterService.error(t("That could not be done"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (g: Guarantee) => {
    if (!await askConfirm(t("Delete draft guarantee {number}?", { number: g.guaranteeNumber }), "Delete")) return;
    try {
      await axios.delete(`${API}/${g.id}`);
      load();
    } catch (err) {
      ToasterService.error(t("The bank guarantee could not be deleted"), apiError(err, ""));
    }
  };

  const edit = (g: Guarantee) => setForm({
    id: g.id, type: g.type, beneficiaryName: g.beneficiaryName, contractReference: g.contractReference ?? "", bankAccountId: g.bankAccountId ? String(g.bankAccountId) : "",
    issuingBank: g.issuingBank ?? "", bankReference: g.bankReference ?? "", currency: g.currency, amount: String(g.amount), issueDate: g.issueDate ?? "",
    expiryDate: g.expiryDate ?? "", claimExpiryDate: g.claimExpiryDate ?? "", marginPercent: String(g.marginPercent ?? 0), notes: g.notes ?? "",
  });

  const issued = (rows ?? []).filter((g) => g.status === "ISSUED");
  const base = companyCurrency();
  const totalHeld = issued.reduce((s, g) => s + Number(g.marginHeld || 0), 0);

  return (
    <>
      <PageMeta title={t("Bank Guarantees")} description="Bank guarantees given for the company" />
      <PageBreadcrumb pageTitle="Bank Guarantees" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {t("Guarantees the bank gave for the company: performance, bid, advance-payment and other bonds. Issuing one moves its margin from the bank account to Bank guarantee margin and books the bank's charges; releasing it brings the margin back; a claim is a cost, paid from the margin first. You are reminded 30, 7 and 0 days before the last claim day.")}
          {issued.length > 0 && (
            <div className="mt-2 font-semibold">{t("{count} issued, margin held {amount}", { count: String(issued.length), amount: money(totalHeld, base) })}</div>
          )}
        </div>

        {form ? (
          <div className={`${CARD} space-y-3 p-4`} data-guarantee-form>
            <div className="flex items-center justify-between">
              <h2 className={CARD_TITLE}>{t(form.id ? "Edit draft guarantee" : "New bank guarantee")}</h2>
              <button type="button" className={ROW_ICON_BUTTON} onClick={() => setForm(null)} aria-label={t("Close")}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <label><span className={LABEL}>{t("Type")}</span>
                <select className={INPUT} value={form.type} onChange={(e) => set({ type: e.target.value })}>
                  {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
                </select>
              </label>
              <label className="md:col-span-2"><span className={LABEL}>{t("Beneficiary")}</span><input className={INPUT} value={form.beneficiaryName} maxLength={200} onChange={(e) => set({ beneficiaryName: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Contract / tender")}</span><input className={INPUT} value={form.contractReference} maxLength={120} onChange={(e) => set({ contractReference: e.target.value })} /></label>
              <label className="md:col-span-2"><span className={LABEL}>{t("Bank account (margin and charges)")}</span>
                <select className={INPUT} value={form.bankAccountId} onChange={(e) => set({ bankAccountId: e.target.value })}>
                  <option value="">{t("Choose…")}</option>
                  {(banks ?? []).filter((b) => b.kind === "BANK").map((b) => <option key={b.id} value={b.id}>{bankAccountLabel(b)}</option>)}
                </select>
              </label>
              <label><span className={LABEL}>{t("Issuing bank")}</span><input className={INPUT} value={form.issuingBank} maxLength={120} onChange={(e) => set({ issuingBank: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Bank's reference")}</span><input className={INPUT} value={form.bankReference} maxLength={60} onChange={(e) => set({ bankReference: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Currency")}</span>
                <select className={INPUT} value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
                  {currencyChoices(form.currency).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label><span className={LABEL}>{t("Amount")}</span><input type="number" min={0} className={INPUT} value={form.amount} onChange={(e) => set({ amount: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Margin %")}</span><input type="number" min={0} max={100} className={INPUT} value={form.marginPercent} onChange={(e) => set({ marginPercent: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Issue date")}</span><input type="date" className={INPUT} value={form.issueDate} onChange={(e) => set({ issueDate: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Expiry date")}</span><input type="date" className={INPUT} value={form.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} /></label>
              <label><span className={LABEL}>{t("Claims until (optional)")}</span><input type="date" className={INPUT} value={form.claimExpiryDate} onChange={(e) => set({ claimExpiryDate: e.target.value })} /></label>
              <label className="md:col-span-4"><span className={LABEL}>{t("Notes")}</span><input className={INPUT} value={form.notes} maxLength={1000} onChange={(e) => set({ notes: e.target.value })} /></label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{busy ? t("Saving…") : t("Save draft")}</button>
            </div>
          </div>
        ) : null}

        {step && (
          <div className={`${CARD} space-y-3 p-4`} data-guarantee-step={step.kind}>
            <div className="flex items-center justify-between">
              <h2 className={CARD_TITLE}>
                {t(step.kind === "issue" ? "Issue {number}" : step.kind === "extend" ? "Extend {number}" : step.kind === "release" ? "Release {number}" : "Record a claim on {number}",
                  { number: step.g.guaranteeNumber })}
              </h2>
              <button type="button" className={ROW_ICON_BUTTON} onClick={() => setStep(null)} aria-label={t("Close")}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              {step.kind === "issue" && (<>
                <label><span className={LABEL}>{t("Bank's reference")}</span><input className={INPUT} value={step.a} onChange={(e) => setS({ a: e.target.value })} /></label>
                <label><span className={LABEL}>{t("Bank charges ({currency})", { currency: base })}</span><input type="number" min={0} className={INPUT} value={step.b} onChange={(e) => setS({ b: e.target.value })} /></label>
              </>)}
              {step.kind === "extend" && (<>
                <label><span className={LABEL}>{t("New expiry date")}</span><input type="date" className={INPUT} value={step.a} onChange={(e) => setS({ a: e.target.value })} /></label>
                <label><span className={LABEL}>{t("Claims until (optional)")}</span><input type="date" className={INPUT} value={step.d} onChange={(e) => setS({ d: e.target.value })} /></label>
                <label><span className={LABEL}>{t("New amount (empty = same)")}</span><input type="number" min={0} className={INPUT} value={step.b} onChange={(e) => setS({ b: e.target.value })} /></label>
                <label><span className={LABEL}>{t("Bank charges ({currency})", { currency: base })}</span><input type="number" min={0} className={INPUT} value={step.c} onChange={(e) => setS({ c: e.target.value })} /></label>
              </>)}
              {step.kind === "release" && (<>
                <label><span className={LABEL}>{t("Released on")}</span><input type="date" className={INPUT} value={step.a} onChange={(e) => setS({ a: e.target.value })} /></label>
                <label className="md:col-span-3"><span className={LABEL}>{t("Reason")}</span><input className={INPUT} value={step.b} maxLength={300} placeholder={t("e.g. Returned by the client")} onChange={(e) => setS({ b: e.target.value })} /></label>
              </>)}
              {step.kind === "claim" && (<>
                <label><span className={LABEL}>{t("Claimed on")}</span><input type="date" className={INPUT} value={step.a} onChange={(e) => setS({ a: e.target.value })} /></label>
                <label><span className={LABEL}>{t("Amount claimed ({currency})", { currency: step.g.currency })}</span><input type="number" min={0} className={INPUT} value={step.b} onChange={(e) => setS({ b: e.target.value })} /></label>
                <label className="md:col-span-2"><span className={LABEL}>{t("Why it was called")}</span><input className={INPUT} value={step.c} maxLength={300} onChange={(e) => setS({ c: e.target.value })} /></label>
              </>)}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep(null)}>{t("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={run}>{t("Confirm")}</button>
            </div>
          </div>
        )}

        <div className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{t("Bank guarantees")}</h2>
            {canCreate && !form && <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm(empty())}><Plus className="h-4 w-4" /> {t("New guarantee")}</button>}
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{t("Guarantee")}</th><th className={TH}>{t("Beneficiary")}</th><th className={`${TH} text-end`}>{t("Amount")}</th>
                  <th className={TH}>{t("Expiry")}</th><th className={`${TH} text-end`}>{t("Margin held")}</th><th className={TH}>{t("Status")}</th><th className={TH} />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {rows === null ? (
                  <tr><td className={TD} colSpan={7}>{t("Loading…")}</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td className={TD} colSpan={7}>{t("No bank guarantees yet.")}</td></tr>
                ) : rows.map((g) => (
                  <tr key={g.id}>
                    <td className={TD}>
                      <span className="font-semibold">{g.guaranteeNumber}</span>
                      <span className="block text-[11px] text-slate-400">{t(TYPES[g.type] ?? g.type)}{g.bankReference ? ` · ${g.bankReference}` : ""}</span>
                    </td>
                    <td className={TD}>{g.beneficiaryName}{g.contractReference ? <span className="block text-[11px] text-slate-400">{g.contractReference}</span> : null}</td>
                    <td className={`${TD} text-end tabular-nums`}>{money(g.amount, g.currency)}</td>
                    <td className={TD}>
                      {dateLabel(g.expiryDate)}
                      {g.daysLeft != null && (
                        <span className={`block text-[11px] ${g.daysLeft <= 7 ? "font-semibold text-rose-600" : "text-slate-400"}`}>
                          {g.daysLeft < 0 ? t("claim period over") : t("{days} days to claim", { days: String(g.daysLeft) })}
                        </span>
                      )}
                    </td>
                    <td className={`${TD} text-end tabular-nums`}>{g.status === "ISSUED" ? money(g.marginHeld, base) : "—"}</td>
                    <td className={TD}>
                      <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS[g.status]?.tone ?? ""}`}>{t(STATUS[g.status]?.label ?? g.status)}</span>
                      {g.claimedAmount != null && <span className="block text-[11px] text-rose-600">{t("Claimed {amount}", { amount: money(g.claimedAmount, g.currency) })}</span>}
                    </td>
                    <td className={`${TD} whitespace-nowrap text-end`}>
                      {g.status === "DRAFT" && canUpdate && <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Edit")} onClick={() => edit(g)}><Pencil className="h-4 w-4" /></button>}
                      {g.status === "DRAFT" && canDelete && <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Delete")} onClick={() => remove(g)}><Trash2 className="h-4 w-4" /></button>}
                      {g.status === "DRAFT" && canApprove && (
                        <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep({ kind: "issue", g, a: g.bankReference ?? "", b: "", c: "", d: "" })}>
                          <CheckCircle2 className="h-4 w-4" /> {t("Issue")}
                        </button>
                      )}
                      {g.status === "ISSUED" && canApprove && (
                        <span className="inline-flex gap-1">
                          <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep({ kind: "extend", g, a: "", b: "", c: "", d: "" })}>{t("Extend")}</button>
                          <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep({ kind: "release", g, a: todayInput(), b: "", c: "", d: "" })}>{t("Release")}</button>
                          <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep({ kind: "claim", g, a: todayInput(), b: "", c: "", d: "" })}>{t("Claim")}</button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
