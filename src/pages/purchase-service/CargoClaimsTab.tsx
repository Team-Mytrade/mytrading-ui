import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, FileText, Plus, Trash2, Upload } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney, formatNumber } from "../../company/format";
import {
  BankAccountOption, CLAIM_REASONS, CLAIM_STATUS_LABEL, CLAIM_STATUS_TONE, CargoClaim, ClaimSuggestion, ClaimSummary, DOCUMENT_KINDS,
  DOCUMENT_LABEL, REASON_LABEL, claimApi,
} from "../../purchase/cargoInsuranceApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { askConfirm, askText } from "../../Services/dialogs";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const today = () => new Date().toISOString().slice(0, 10);

const money = (v: number | null | undefined, currency: string | null) => (v == null ? "—" : formatMoney(v, { currency: currency ?? companyCurrency() }));

function StatusBadge({ c }: { c: CargoClaim }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${CLAIM_STATUS_TONE[c.status] ?? ""}`}>{t(CLAIM_STATUS_LABEL[c.status] ?? c.status)}</span>
      {c.overdue && <span className="whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">{t("Open {days} days", { days: c.daysOpen })}</span>}
    </span>
  );
}

type LineForm = { purchaseOrderLineItemId: number; label: string; shipped: number; accepted: number; rejected: number; claimedBefore: number; unitCost: number; reason: string; quantity: string; note: string };

/** A new claim from a shipment, or a draft being changed: the shipment's lines with what came of each. */
function ClaimForm({ shipmentId, claim, onDone, onCancel }: { shipmentId: number; claim: CargoClaim | null; onDone: (c: CargoClaim) => void; onCancel: () => void }) {
  const [suggestion, setSuggestion] = useState<ClaimSuggestion | null>(null);
  const [lines, setLines] = useState<LineForm[]>([]);
  const [lossDate, setLossDate] = useState(claim?.lossDate ?? today());
  const [cause, setCause] = useState(claim?.cause ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    claimApi.suggestion(shipmentId).then((s) => {
      setSuggestion(s);
      setLines(s.lines.map((l) => {
        const mine = claim?.lines.filter((c) => c.purchaseOrderLineItemId === l.purchaseOrderLineItemId) ?? [];
        const before = l.claimedBefore - mine.reduce((sum, c) => sum + c.quantity, 0);
        return {
          purchaseOrderLineItemId: l.purchaseOrderLineItemId, label: [l.productCode, l.productName].filter(Boolean).join(" · "), shipped: l.shipped,
          accepted: l.accepted, rejected: l.rejected, claimedBefore: before, unitCost: l.unitCost,
          reason: mine[0]?.reason ?? l.suggestedReason, quantity: String(mine.length ? mine.reduce((s, c) => s + c.quantity, 0) : l.suggestedQuantity || ""),
          note: mine[0]?.note ?? "",
        };
      }));
    }).catch((err) => { ToasterService.error(t("A claim can't be opened"), t(errorText(err, ""))); onCancel(); });
  }, [shipmentId, claim, onCancel]);

  const currency = suggestion?.currency ?? null;
  const loss = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * l.unitCost, 0);
  const insured = suggestion && suggestion.goodsValue > 0 ? loss * suggestion.sumInsured / suggestion.goodsValue : loss;
  const deductible = suggestion?.deductiblePercent ? suggestion.sumInsured * suggestion.deductiblePercent / 100 : 0;
  const claimed = Math.max(0, insured - deductible);
  const set = (i: number, patch: Partial<LineForm>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const save = async () => {
    setBusy(true);
    try {
      const body = {
        shipmentId, lossDate: lossDate || null, cause: cause.trim() || null,
        lines: lines.filter((l) => Number(l.quantity) > 0).map((l) => ({ purchaseOrderLineItemId: l.purchaseOrderLineItemId, reason: l.reason, quantity: Number(l.quantity), note: l.note.trim() || null })),
      };
      const saved = claim ? await claimApi.update(claim.id, body) : await claimApi.create(body);
      ToasterService.success(t(claim ? "Claim saved" : "Claim {number} opened", { number: saved.claimNumber }));
      onDone(saved);
    } catch (err) {
      ToasterService.error(t("The claim could not be saved"), t(errorText(err, "")));
    } finally {
      setBusy(false);
    }
  };

  if (!suggestion) return <div className={`${CARD} p-4 text-sm text-slate-500`}>{t("Loading…")}</div>;
  return (
    <div className={`${CARD} space-y-4 p-4`} data-claim-form>
      <div>
        <h2 className={CARD_TITLE}>{claim ? t("Change claim {number}", { number: claim.claimNumber }) : t("Open a claim on shipment {number}", { number: suggestion.shipmentNumber })}</h2>
        <p className="mt-1 text-xs text-slate-500">
          {t("Policy {policy} with {insurer}: sum insured {sum}", { policy: suggestion.policyNumber, insurer: suggestion.insurerName, sum: money(suggestion.sumInsured, currency) })}
          {suggestion.deductiblePercent ? " · " + t("deductible {amount} per loss", { amount: money(deductible, currency) }) : ""}
          {suggestion.claimedBefore > 0 ? " · " + t("already claimed {amount}", { amount: money(suggestion.claimedBefore, currency) }) : ""}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label><span className={LABEL}>{t("Date of the loss")}</span><input type="date" className={INPUT} value={lossDate} max={today()} onChange={(e) => setLossDate(e.target.value)} /></label>
        <label className="sm:col-span-2"><span className={LABEL}>{t("What happened")}</span><input className={INPUT} value={cause} maxLength={500} onChange={(e) => setCause(e.target.value)} placeholder={t("e.g. cartons crushed, container wet")} data-claim-cause /></label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-50 dark:bg-white/5">
            <tr>
              <th className={TH}>{t("Product")}</th>
              <th className={TH}>{t("Shipped")}</th>
              <th className={TH}>{t("Accepted")}</th>
              <th className={TH}>{t("Rejected")}</th>
              <th className={TH}>{t("Quantity claimed")}</th>
              <th className={TH}>{t("What happened")}</th>
              <th className={TH}>{t("Loss at cost")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.purchaseOrderLineItemId} className="border-t border-slate-100 dark:border-gray-800">
                <td className={TD}>{l.label}{l.claimedBefore > 0 && <span className="block text-xs text-slate-500">{t("{count} on other claims", { count: l.claimedBefore })}</span>}</td>
                <td className={TD}>{formatNumber(l.shipped)}</td>
                <td className={TD}>{formatNumber(l.accepted)}</td>
                <td className={TD}>{formatNumber(l.rejected)}</td>
                <td className={TD}><input className={`${INPUT} w-20`} inputMode="numeric" dir="ltr" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value.replace(/[^0-9]/g, "") })} data-claim-qty={i} /></td>
                <td className={TD}>
                  <select className={`${INPUT} w-36`} value={l.reason} onChange={(e) => set(i, { reason: e.target.value })}>
                    {CLAIM_REASONS.map((r) => <option key={r} value={r}>{t(REASON_LABEL[r])}</option>)}
                  </select>
                </td>
                <td className={`${TD} whitespace-nowrap`}>{money((Number(l.quantity) || 0) * l.unitCost, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-4 dark:bg-white/5" data-claim-amounts>
        <div><span className={LABEL}>{t("Loss at cost")}</span>{money(loss, currency)}</div>
        <div><span className={LABEL}>{t("At the insured value")}</span>{money(insured, currency)}</div>
        <div><span className={LABEL}>{t("Less the deductible")}</span>{money(deductible, currency)}</div>
        <div><span className={LABEL}>{t("To claim")}</span><b>{money(claimed, currency)}</b></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || loss <= 0} onClick={save} data-claim-save>{claim ? t("Save") : t("Open the claim")}</button>
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
      </div>
    </div>
  );
}

/** One claim: its goods, documents, and the next step with the insurer. */
function ClaimDetail({ id, onBack, onChanged }: { id: number; onBack: () => void; onChanged: () => void }) {
  const { canCreate, canUpdate, canApprove } = usePermissions("PURCHASE");
  const [claim, setClaim] = useState<CargoClaim | null>(null);
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState<"survey" | "agree" | "pay" | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [banks, setBanks] = useState<BankAccountOption[]>([]);
  const [kind, setKind] = useState("SURVEY_REPORT");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { claimApi.get(id).then(setClaim).catch(() => onBack()); }, [id, onBack]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (step === "pay") claimApi.bankAccounts().then(setBanks).catch(() => setBanks([])); }, [step]);

  const act = async (work: () => Promise<unknown>, failed: string, done: string) => {
    setBusy(true);
    try {
      const r = await work();
      ToasterService.success(t(done));
      if (r && typeof r === "object" && "claimNumber" in (r as object)) setClaim(r as CargoClaim); else load();
      setStep(null);
      onChanged();
      return true;
    } catch (err) {
      ToasterService.error(t(failed), t(errorText(err, "")));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const ask = async (text: string) => { const v = await askText(text); return v && v.trim() ? v.trim() : null; };

  if (!claim) return <div className={`${CARD} p-4 text-sm text-slate-500`}>{t("Loading…")}</div>;
  if (editing) return <ClaimForm shipmentId={claim.shipmentId} claim={claim} onDone={(c) => { setClaim(c); setEditing(false); onChanged(); }} onCancel={() => setEditing(false)} />;
  const c = claim;
  const open = ["SUBMITTED", "SURVEYED"].includes(c.status);
  const canDocs = ["DRAFT", "SUBMITTED", "SURVEYED", "AGREED"].includes(c.status);

  const openDoc = async (docId: number) => {
    try {
      const blob = await claimApi.openDocument(c.id, docId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      ToasterService.error(t("The document could not be opened"), t(errorText(err, "")));
    }
  };
  const upload = (file: File | undefined) => { if (file) act(() => claimApi.upload(c.id, kind, file), "The document could not be added", "Document added"); };

  return (
    <div className="space-y-4" data-claim-detail={c.status}>
      <div className={`${CARD} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={`${CARD_TITLE} flex flex-wrap items-center gap-2`}>
            <button type="button" className="text-slate-500 hover:text-slate-800" onClick={onBack} aria-label={t("Back")}><ArrowLeft className="h-4 w-4 rtl:rotate-180" /></button>
            <span dir="ltr">{c.claimNumber}</span> <StatusBadge c={c} />
          </h2>
          <span className="text-xs text-slate-500">{t("Shipment {shipment} · policy {policy} · {insurer}", { shipment: c.shipmentNumber, policy: c.policyNumber, insurer: c.insurerName })}</span>
        </div>
        {c.cause && <p className="text-sm text-slate-700 dark:text-gray-200">{c.cause}</p>}
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div><span className={LABEL}>{t("Date of the loss")}</span>{formatDate(c.lossDate)}</div>
          <div><span className={LABEL}>{t("Loss at cost")}</span>{money(c.lossValue, c.currency)}</div>
          <div><span className={LABEL}>{t("At the insured value")}</span>{money(c.insuredLoss, c.currency)}</div>
          <div><span className={LABEL}>{t("Less the deductible")}</span>{money(c.deductible, c.currency)}</div>
          <div><span className={LABEL}>{t("Claimed")}</span><b>{money(c.claimedAmount, c.currency)}</b></div>
        </div>
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {c.submittedAt && <div><span className={LABEL}>{t("Sent to the insurer")}</span>{formatDate(c.submittedAt)}{c.insurerReference && <span className="block text-xs text-slate-500" dir="ltr">{c.insurerReference}</span>}</div>}
          {c.surveyor && <div><span className={LABEL}>{t("Survey")}</span>{c.surveyor} · {formatDate(c.surveyDate)}{c.surveyNotes && <span className="block text-xs text-slate-500">{c.surveyNotes}</span>}</div>}
          {c.agreedAmount != null && <div><span className={LABEL}>{t("Agreed")}</span>{money(c.agreedAmount, c.currency)} · {formatDate(c.agreedOn)}{c.currency !== companyCurrency() && <span className="block text-xs text-slate-500">{money(c.agreedBase, companyCurrency())}</span>}</div>}
          {c.paidOn && <div><span className={LABEL}>{t("Paid")}</span>{money(c.paidBase, companyCurrency())} · {formatDate(c.paidOn)}{c.bankAccountName && <span className="block text-xs text-slate-500">{c.bankAccountName}</span>}</div>}
          {c.closedReason && <div><span className={LABEL}>{t(CLAIM_STATUS_LABEL[c.status] ?? c.status)}</span>{c.closedReason}</div>}
        </div>

        {step === null ? (
          <div className="flex flex-wrap gap-2">
            {c.status === "DRAFT" && canCreate && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setEditing(true)}>{t("Change")}</button>}
            {c.status === "DRAFT" && canUpdate && (
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} data-claim-submit
                onClick={async () => { const ref = await askText(t("The insurer's claim reference, if they gave one")); if (ref !== null) act(() => claimApi.submit(c.id, ref.trim() || null), "The claim could not be sent", "Claim sent to the insurer"); }}>
                {t("Sent to the insurer")}
              </button>
            )}
            {open && canUpdate && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => { setF({ surveyDate: today() }); setStep("survey"); }} data-claim-survey>{t("Record the survey")}</button>}
            {open && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => { setF({ amount: String(c.claimedAmount), date: today() }); setStep("agree"); }} data-claim-agree>{t("Insurer agreed")}</button>}
            {c.status === "AGREED" && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => { setF({ date: today(), received: String(c.agreedBase ?? "") }); setStep("pay"); }} data-claim-pay>{t("Insurer paid")}</button>}
            {open && canApprove && (
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} data-claim-refuse
                onClick={async () => { const r = await ask(t("Why did the insurer refuse claim {number}?", { number: c.claimNumber })); if (r) act(() => claimApi.refuse(c.id, r), "The claim could not be changed", "Claim marked refused"); }}>
                {t("Insurer refused")}
              </button>
            )}
            {(c.status === "DRAFT" || open) && canUpdate && (
              <button type="button" className={SECONDARY_BUTTON} disabled={busy}
                onClick={async () => { const r = await ask(t("Why is claim {number} withdrawn?", { number: c.claimNumber })); if (r) act(() => claimApi.withdraw(c.id, r), "The claim could not be changed", "Claim withdrawn"); }}>
                {t("Withdraw")}
              </button>
            )}
            {c.status === "DRAFT" && canCreate && (
              <button type="button" className={SECONDARY_BUTTON} disabled={busy}
                onClick={async () => { if (await askConfirm(t("Delete draft claim {number}?", { number: c.claimNumber }), "Delete")) act(() => claimApi.remove(c.id), "The claim could not be deleted", "Claim deleted").then((ok) => ok && onBack()); }}>
                {t("Delete")}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-claim-step={step}>
            {step === "survey" && (
              <div className="grid gap-3 sm:grid-cols-3">
                <label><span className={LABEL}>{t("Surveyor")}</span><input className={INPUT} value={f.surveyor ?? ""} onChange={(e) => setF({ ...f, surveyor: e.target.value })} data-claim-surveyor /></label>
                <label><span className={LABEL}>{t("Survey date")}</span><input type="date" className={INPUT} max={today()} value={f.surveyDate ?? ""} onChange={(e) => setF({ ...f, surveyDate: e.target.value })} /></label>
                <label><span className={LABEL}>{t("What the surveyor found")}</span><input className={INPUT} value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
              </div>
            )}
            {step === "agree" && (
              <>
                <p className="text-xs text-slate-500">{t("The agreed amount becomes a receivable from {insurer} in the books.", { insurer: c.insurerName })}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label><span className={LABEL}>{t("Agreed amount ({currency})", { currency: c.currency ?? "" })}</span><input className={INPUT} inputMode="decimal" dir="ltr" value={f.amount ?? ""} onChange={(e) => setF({ ...f, amount: e.target.value })} data-claim-agreed-amount /></label>
                  <label><span className={LABEL}>{t("Agreed on")}</span><input type="date" className={INPUT} max={today()} value={f.date ?? ""} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
                  <label><span className={LABEL}>{t("Insurer's reference")}</span><input className={INPUT} dir="ltr" value={f.ref ?? c.insurerReference ?? ""} onChange={(e) => setF({ ...f, ref: e.target.value })} /></label>
                </div>
              </>
            )}
            {step === "pay" && (
              <>
                <p className="text-xs text-slate-500">{t("Booked as receivable: {amount}. A difference from what the bank received goes to insurance recoveries.", { amount: money(c.agreedBase, companyCurrency()) })}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label><span className={LABEL}>{t("Bank account")}</span>
                    <select className={INPUT} value={f.bank ?? ""} onChange={(e) => setF({ ...f, bank: e.target.value })} data-claim-bank>
                      <option value="">{t("Choose…")}</option>
                      {banks.map((b) => <option key={b.id} value={b.id}>{b.name}{b.currency ? ` (${b.currency})` : ""}</option>)}
                    </select>
                  </label>
                  <label><span className={LABEL}>{t("Received ({currency})", { currency: companyCurrency() })}</span><input className={INPUT} inputMode="decimal" dir="ltr" value={f.received ?? ""} onChange={(e) => setF({ ...f, received: e.target.value })} data-claim-received /></label>
                  <label><span className={LABEL}>{t("Paid on")}</span><input type="date" className={INPUT} max={today()} value={f.date ?? ""} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} data-claim-step-save onClick={() => {
                if (step === "survey") act(() => claimApi.survey(c.id, { surveyor: (f.surveyor ?? "").trim(), surveyDate: f.surveyDate || null, notes: (f.notes ?? "").trim() || null }), "The survey could not be saved", "Survey recorded");
                if (step === "agree") act(() => claimApi.agree(c.id, { amount: Number(f.amount), date: f.date || null, insurerReference: (f.ref ?? "").trim() || null }), "The agreement could not be recorded", "Agreed amount booked");
                if (step === "pay") act(() => claimApi.pay(c.id, { date: f.date || null, bankAccountId: Number(f.bank), received: Number(f.received) }), "The payment could not be recorded", "Payment booked");
              }}>{t("Save")}</button>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setStep(null)}>{t("Cancel")}</button>
            </div>
          </div>
        )}
      </div>

      <div className={CARD}>
        <div className="border-b border-slate-100 p-4 dark:border-gray-800"><h3 className={CARD_TITLE}>{t("Goods claimed")}</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-white/5">
              <tr><th className={TH}>{t("Product")}</th><th className={TH}>{t("Order")}</th><th className={TH}>{t("What happened")}</th><th className={TH}>{t("Quantity")}</th><th className={TH}>{t("Unit cost")}</th><th className={TH}>{t("Loss at cost")}</th></tr>
            </thead>
            <tbody>
              {c.lines.map((l) => (
                <tr key={l.id} className="border-t border-slate-100 dark:border-gray-800">
                  <td className={TD}>{[l.productCode, l.productName].filter(Boolean).join(" · ")}{l.note && <span className="block text-xs text-slate-500">{l.note}</span>}</td>
                  <td className={`${TD} whitespace-nowrap`}>{l.poNumber}</td>
                  <td className={TD}>{t(REASON_LABEL[l.reason] ?? l.reason)}</td>
                  <td className={TD}>{formatNumber(l.quantity)}</td>
                  <td className={TD}>{money(l.unitCost, c.currency)}</td>
                  <td className={TD}>{money(l.lossValue, c.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`${CARD} space-y-3 p-4`} data-claim-documents>
        <h3 className={CARD_TITLE}>{t("Documents")}</h3>
        <p className="text-xs text-slate-500">{t("The survey report, photos, the bill of lading or waybill, the invoice and packing list, letters with the insurer. Up to 10 MB each.")}</p>
        {c.documents.length === 0 ? <p className="text-sm text-slate-500">{t("No documents yet.")}</p> : (
          <ul className="divide-y divide-slate-100 dark:divide-gray-800">
            {c.documents.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <button type="button" className="flex items-center gap-2 text-cyan-700 hover:underline" onClick={() => openDoc(d.id)}>
                  <FileText className="h-4 w-4" /> <span dir="ltr">{d.fileName}</span>
                </button>
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  {t(DOCUMENT_LABEL[d.kind] ?? d.kind)} · {formatNumber(Math.ceil(d.sizeBytes / 1024))} KB
                  {canCreate && ["DRAFT", "SUBMITTED", "SURVEYED"].includes(c.status) && (
                    <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Remove")}
                      onClick={async () => { if (await askConfirm(t("Remove {name}?", { name: d.fileName }), "Remove")) act(() => claimApi.removeDocument(c.id, d.id), "The document could not be removed", "Document removed"); }}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {canCreate && canDocs && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="w-56"><span className={LABEL}>{t("Document")}</span>
              <select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}>
                {DOCUMENT_KINDS.map((k) => <option key={k} value={k}>{t(DOCUMENT_LABEL[k])}</option>)}
              </select>
            </label>
            <label className={`${SECONDARY_BUTTON} cursor-pointer`}>
              <Upload className="h-4 w-4" /> {t("Add a file")}
              <input type="file" className="hidden" disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,.txt"
                onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} data-claim-upload />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

/** Purchase → Cargo Insurance → Claims (10.22 step 2): every claim, what's open, and the report by insurer and reason. */
export default function CargoClaimsTab() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [claims, setClaims] = useState<CargoClaim[] | null>(null);
  const [summary, setSummary] = useState<ClaimSummary | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const selected = params.get("claim") ? Number(params.get("claim")) : null;
  const newFor = params.get("shipment") ? Number(params.get("shipment")) : null;

  const load = useCallback(() => {
    claimApi.list().then(setClaims).catch((err) => { setClaims([]); ToasterService.error(t("Claims could not be loaded"), t(errorText(err, ""))); });
    claimApi.summary().then(setSummary).catch(() => setSummary(null));
  }, []);
  useEffect(() => { load(); }, [load]);

  const go = useCallback((next: Record<string, string>) => setParams({ tab: "claims", ...next }, { replace: true }), [setParams]);
  const back = useCallback(() => go({}), [go]);
  const shown = useMemo(() => (claims ?? []).filter((c) => filter === "all" || ["DRAFT", "SUBMITTED", "SURVEYED", "AGREED"].includes(c.status)), [claims, filter]);

  if (newFor) return <ClaimForm shipmentId={newFor} claim={null} onDone={(c) => { load(); go({ claim: String(c.id) }); }} onCancel={back} />;
  if (selected) return <ClaimDetail id={selected} onBack={back} onChanged={load} />;

  return (
    <div className="space-y-4">
      {summary && (summary.byInsurer.length > 0 || summary.byReason.length > 0) && (
        <div className="grid gap-4 xl:grid-cols-3" data-claim-summary>
          <div className={`${CARD} xl:col-span-2`}>
            <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-gray-800">
              <h3 className={CARD_TITLE}>{t("By insurer")}</h3>
              {summary.overdue > 0 && <span className="flex items-center gap-1 text-xs font-medium text-red-700"><AlertTriangle className="h-3.5 w-3.5" />{t("{count} open 60 days or more", { count: summary.overdue })}</span>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-white/5"><tr><th className={TH}>{t("Insurer")}</th><th className={TH}>{t("Claims")}</th><th className={TH}>{t("Open")}</th><th className={TH}>{t("Claimed")}</th><th className={TH}>{t("Agreed")}</th><th className={TH}>{t("Received")}</th><th className={TH}>{t("Refused")}</th></tr></thead>
                <tbody>
                  {summary.byInsurer.map((r) => (
                    <tr key={r.insurerName + r.currency} className="border-t border-slate-100 dark:border-gray-800">
                      <td className={TD}>{r.insurerName}</td><td className={TD}>{formatNumber(r.claims)}</td><td className={TD}>{formatNumber(r.open)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{money(r.claimed, r.currency)}</td><td className={`${TD} whitespace-nowrap`}>{money(r.agreed, r.currency)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{money(r.paidBase, companyCurrency())}</td><td className={TD}>{formatNumber(r.refused)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className={CARD}>
            <div className="border-b border-slate-100 p-4 dark:border-gray-800"><h3 className={CARD_TITLE}>{t("By what happened")}</h3></div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-white/5"><tr><th className={TH}>{t("What happened")}</th><th className={TH}>{t("Lines")}</th><th className={TH}>{t("Quantity")}</th><th className={TH}>{t("Loss at cost")}</th></tr></thead>
                <tbody>
                  {summary.byReason.map((r) => (
                    <tr key={r.reason + r.currency} className="border-t border-slate-100 dark:border-gray-800">
                      <td className={TD}>{t(REASON_LABEL[r.reason] ?? r.reason)}</td><td className={TD}>{formatNumber(r.lines)}</td><td className={TD}>{formatNumber(r.quantity)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{money(r.lossValue, r.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 dark:border-gray-800">
          <div>
            <h2 className={CARD_TITLE}>{t("Claims")}</h2>
            <p className="mt-1 text-xs text-slate-500">{t("A claim is opened from an insured shipment, under Inbound Shipments.")}</p>
          </div>
          <select className={`${INPUT} w-40`} value={filter} onChange={(e) => setFilter(e.target.value as "open" | "all")} data-claim-filter>
            <option value="open">{t("Open claims")}</option>
            <option value="all">{t("All claims")}</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full" data-claims>
            <thead className="bg-slate-50 dark:bg-white/5">
              <tr><th className={TH}>{t("Claim")}</th><th className={TH}>{t("Shipment")}</th><th className={TH}>{t("Insurer")}</th><th className={TH}>{t("Date of the loss")}</th><th className={TH}>{t("Claimed")}</th><th className={TH}>{t("Agreed")}</th><th className={TH}>{t("Status")}</th></tr>
            </thead>
            <tbody>
              {claims === null ? (
                <tr><td className={TD} colSpan={7}>{t("Loading…")}</td></tr>
              ) : shown.length === 0 ? (
                <tr><td className={TD} colSpan={7}>{filter === "open" ? t("No claim is open.") : t("No claim yet.")}</td></tr>
              ) : shown.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 dark:border-gray-800">
                  <td className={TD}><button type="button" className="whitespace-nowrap font-medium text-cyan-700 hover:underline" dir="ltr" onClick={() => go({ claim: String(c.id) })}>{c.claimNumber}</button></td>
                  <td className={TD}><button type="button" className="whitespace-nowrap text-cyan-700 hover:underline" onClick={() => navigate(`/purchase-service/shipments?id=${c.shipmentId}`)}>{c.shipmentNumber}</button></td>
                  <td className={TD}>{c.insurerName}<span className="block text-xs text-slate-500" dir="ltr">{c.policyNumber}</span></td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(c.lossDate)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{money(c.claimedAmount, c.currency)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{money(c.agreedAmount, c.currency)}</td>
                  <td className={TD}><StatusBadge c={c} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** On a shipment's cargo insurance: its claims, and opening one once the goods have left. */
export function ShipmentClaims({ shipmentId, canOpen }: { shipmentId: number; canOpen: boolean }) {
  const navigate = useNavigate();
  const [claims, setClaims] = useState<CargoClaim[]>([]);
  useEffect(() => { claimApi.forShipment(shipmentId).then(setClaims).catch(() => setClaims([])); }, [shipmentId]);
  if (!canOpen && claims.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-slate-100 pt-2 dark:border-gray-800" data-shipment-claims>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Claims")}</span>
        {canOpen && (
          <button type="button" className={SECONDARY_BUTTON} onClick={() => navigate(`/purchase-service/cargo-insurance?tab=claims&shipment=${shipmentId}`)} data-open-claim>
            <Plus className="h-4 w-4" /> {t("Open a claim")}
          </button>
        )}
      </div>
      {claims.map((c) => (
        <button key={c.id} type="button" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1 text-start text-sm hover:bg-slate-50 dark:hover:bg-white/5"
          onClick={() => navigate(`/purchase-service/cargo-insurance?tab=claims&claim=${c.id}`)}>
          <span className="font-medium text-cyan-700" dir="ltr">{c.claimNumber}</span>
          <span className="text-slate-600 dark:text-gray-300">{money(c.claimedAmount, c.currency)}</span>
          <StatusBadge c={c} />
        </button>
      ))}
    </div>
  );
}
