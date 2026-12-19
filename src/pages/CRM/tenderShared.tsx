import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { t } from "../../i18n/i18n";
import { usePipelines } from "./pipelines";

// Tenders (backlog 8.7.3 step 1): shared by the register and the tender page. A tender sits on a deal; the deal follows
// it (found → prospecting, preparing → qualified, submitted → negotiation, won, lost).

export const TENDERS_API = "/v1/api/crm/tenders";

export const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
export const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
export const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
export const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

export const STATUSES: Record<string, { label: string; tone: string }> = {
  IDENTIFIED: { label: "Found", tone: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200" },
  PREPARING: { label: "Preparing", tone: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300" },
  SUBMITTED: { label: "Submitted", tone: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300" },
  AWARDED: { label: "Won", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" },
  LOST: { label: "Lost", tone: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300" },
  NO_BID: { label: "No bid", tone: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" },
  CANCELLED: { label: "Cancelled", tone: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" },
};
export const CLOSED = ["NO_BID", "AWARDED", "LOST", "CANCELLED"];

export interface TenderView {
  id: number; tenderNumber: string; title: string; dealId: number; dealName?: string | null; dealStage?: string | null; customerId?: number | null;
  leadId?: number | null; client?: string | null; owner?: string | null; ownerName?: string | null; clientReference?: string | null; issuedBy?: string | null;
  location?: string | null; issuedOn?: string | null; submissionDue: string; siteVisitAt?: string | null; queriesDue?: string | null;
  bidValidityDays?: number | null; bondAmount?: number | null; bondPercent?: number | null; bondDue?: number | null; estimatedValue?: number | null;
  bidAmount?: number | null; currencyCode?: string | null; status: string; submittedAt?: string | null; submittedBy?: string | null; resultOn?: string | null;
  outcomeReason?: string | null; outcomeNote?: string | null; winnerName?: string | null; winnerAmount?: number | null; daysLeft?: number | null;
  checklistOpen: number; checklistTotal: number; competitorCount: number; notes?: string | null; moves: string[];
}
export interface ChecklistLine {
  id?: number | null; title: string; assignee?: string | null; assigneeName?: string | null; dueOn?: string | null; state: string; doneBy?: string | null;
  doneAt?: string | null; overdue?: boolean;
}
export interface Competitor { id?: number | null; name: string; bidAmount?: number | null; winner?: boolean; note?: string | null; differencePercent?: number | null }
export interface TenderDetail { tender: TenderView; checklist: ChecklistLine[]; competitors: Competitor[]; canChange: boolean }

export const StatusPill = ({ status }: { status: string }) => {
  const s = STATUSES[status] ?? STATUSES.IDENTIFIED;
  return <span data-tender-status={status} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}</span>;
};

/** Days to the deadline while it is worked on: red at 2 days or less, amber within a week. */
export const DaysLeft = ({ days }: { days?: number | null }) => {
  if (days == null) return null;
  const tone = days < 0 ? "bg-rose-600 text-white" : days <= 2 ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
    : days <= 7 ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300";
  const text = days < 0 ? t("Deadline passed") : days === 0 ? t("Due today") : days === 1 ? t("1 day left") : t("{count} days left", { count: String(days) });
  return <span data-tender-days={days} className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{text}</span>;
};

/** A service message without its "field: " part. */
export const messageOf = (message: string) => message.replace(/^[\w.[\]]+:\s*/, "");

export const amount = (v?: number | null, currency?: string | null) =>
  v == null ? "—" : `${currency ? `${currency} ` : ""}${Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={`flex max-h-[88vh] w-full ${wide ? "max-w-3xl" : "max-w-lg"} flex-col rounded-2xl bg-white shadow-xl dark:bg-gray-900`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ── the tender form ──

export interface TenderDraft {
  id?: number;
  // New tenders: on an open deal, or a new deal for a customer or a lead
  on: "NEW" | "DEAL"; dealId: string; clientKind: "CUSTOMER" | "LEAD"; customerId: string; leadId: string; pipelineId: string; owner: string;
  title: string; clientReference: string; issuedBy: string; location: string; issuedOn: string; submissionDue: string; siteVisitAt: string; queriesDue: string;
  bidValidityDays: string; bondKind: "PERCENT" | "AMOUNT"; bond: string; estimatedValue: string; notes: string;
}

const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.toISOString().slice(0, 10)}T12:00`;
};
const local = (v?: string | null) => (v ? v.slice(0, 16) : "");
const text = (v?: string | number | null) => (v == null ? "" : String(v));

export const blankTender = (owner: string): TenderDraft => ({
  on: "NEW", dealId: "", clientKind: "CUSTOMER", customerId: "", leadId: "", pipelineId: "", owner, title: "", clientReference: "", issuedBy: "", location: "",
  issuedOn: "", submissionDue: inDays(14), siteVisitAt: "", queriesDue: "", bidValidityDays: "90", bondKind: "PERCENT", bond: "", estimatedValue: "", notes: "",
});

export const draftOfTender = (v: TenderView): TenderDraft => ({
  id: v.id, on: "DEAL", dealId: String(v.dealId), clientKind: v.customerId ? "CUSTOMER" : "LEAD", customerId: text(v.customerId), leadId: text(v.leadId),
  pipelineId: "", owner: v.owner ?? "", title: v.title, clientReference: text(v.clientReference), issuedBy: text(v.issuedBy), location: text(v.location),
  issuedOn: text(v.issuedOn), submissionDue: local(v.submissionDue), siteVisitAt: local(v.siteVisitAt), queriesDue: text(v.queriesDue),
  bidValidityDays: text(v.bidValidityDays), bondKind: v.bondAmount != null ? "AMOUNT" : "PERCENT", bond: text(v.bondAmount ?? v.bondPercent),
  estimatedValue: text(v.estimatedValue), notes: text(v.notes),
});

const numberOrNull = (v: string) => (v.trim() === "" ? null : Number(v));
const withSeconds = (v: string) => (v ? (v.length === 16 ? `${v}:00` : v) : null);

export const bodyOfTender = (d: TenderDraft) => ({
  dealId: !d.id && d.on === "DEAL" && d.dealId ? Number(d.dealId) : null,
  customerId: !d.id && d.on === "NEW" && d.clientKind === "CUSTOMER" && d.customerId ? Number(d.customerId) : null,
  leadId: !d.id && d.on === "NEW" && d.clientKind === "LEAD" && d.leadId ? Number(d.leadId) : null,
  pipelineId: !d.id && d.on === "NEW" && d.pipelineId ? Number(d.pipelineId) : null,
  owner: !d.id && d.on === "NEW" ? d.owner || null : null,
  currencyCode: null,
  title: d.title, clientReference: d.clientReference, issuedBy: d.issuedBy, location: d.location, issuedOn: d.issuedOn || null,
  submissionDue: withSeconds(d.submissionDue), siteVisitAt: withSeconds(d.siteVisitAt), queriesDue: d.queriesDue || null,
  bidValidityDays: numberOrNull(d.bidValidityDays), bondAmount: d.bondKind === "AMOUNT" ? numberOrNull(d.bond) : null,
  bondPercent: d.bondKind === "PERCENT" ? numberOrNull(d.bond) : null, estimatedValue: numberOrNull(d.estimatedValue), notes: d.notes,
});

interface Named { id: number; name: string }

export function TenderEditor({ draft, saving, error, onChange, onCancel, onSave }: {
  draft: TenderDraft; saving: boolean; error: { field: string; text: string } | null; onChange: (d: TenderDraft) => void; onCancel: () => void; onSave: () => void;
}) {
  const { users } = useUserDirectory();
  const { list: pipelines } = usePipelines();
  const [deals, setDeals] = useState<{ id: number; dealName: string; client?: string | null }[]>([]);
  const [customers, setCustomers] = useState<Named[]>([]);
  const [leads, setLeads] = useState<Named[]>([]);
  const set = (p: Partial<TenderDraft>) => onChange({ ...draft, ...p });
  const creating = !draft.id;
  useEffect(() => {
    if (!creating) return;
    axios.get(`${TENDERS_API}/open-deals`).then((r) => setDeals(Array.isArray(r.data) ? r.data : [])).catch(() => undefined);
    axios.get("/v1/api/common/customers").then((r) => setCustomers((Array.isArray(r.data) ? r.data : [])
      .map((c: { id: number; customerName?: string }) => ({ id: c.id, name: c.customerName ?? `#${c.id}` })))).catch(() => undefined);
    axios.get("/v1/api/crm/leads").then((r) => setLeads((Array.isArray(r.data) ? r.data : [])
      .filter((l: { status?: string; converted?: boolean }) => !l.converted && l.status !== "DISQUALIFIED")
      .map((l: { id: number; name: string; companyName?: string }) => ({ id: l.id, name: l.companyName ? `${l.name} (${l.companyName})` : l.name })))).catch(() => undefined);
  }, [creating]);
  const hint = (field: string) => (error?.field === field ? <p className="mt-1 text-xs text-rose-600" data-tender-error={field}>{t(error.text)}</p> : null);
  const choice = (active: boolean) =>
    `h-8 rounded-lg px-3 text-xs font-medium ${active ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`;
  return (
    <Modal wide title={t(creating ? "New tender" : "Edit tender")} onClose={onCancel}
      footer={<>
        <button type="button" className={BUTTON} onClick={onCancel}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY} disabled={saving} onClick={onSave} data-tender-save>{t(saving ? "Saving…" : "Save")}</button>
      </>}>
      {creating && (
        <div className="space-y-3 rounded-xl border border-gray-100 p-3 dark:border-gray-800">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("Deal")}>
            <button type="button" role="radio" aria-checked={draft.on === "NEW"} className={choice(draft.on === "NEW")} onClick={() => set({ on: "NEW" })} data-tender-on="NEW">{t("Make a new deal")}</button>
            <button type="button" role="radio" aria-checked={draft.on === "DEAL"} className={choice(draft.on === "DEAL")} onClick={() => set({ on: "DEAL" })} data-tender-on="DEAL">{t("On an open deal")}</button>
          </div>
          {draft.on === "DEAL" ? (
            <label className="block">
              <span className={LABEL}>{t("Deal")}</span>
              <select className={INPUT} value={draft.dealId} data-tender-deal
                onChange={(e) => { const d = deals.find((x) => String(x.id) === e.target.value); set({ dealId: e.target.value, title: draft.title || d?.dealName || "" }); }}>
                <option value="">{t("Choose…")}</option>
                {deals.map((d) => <option key={d.id} value={String(d.id)}>{d.dealName}{d.client ? ` · ${d.client}` : ""}</option>)}
              </select>
              {deals.length === 0 && <p className="mt-1 text-xs text-slate-500">{t("Every open deal you can see has a tender already.")}</p>}
              {hint("dealId")}
            </label>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>{t("Client")}</span>
                <div className="flex gap-2">
                  <select aria-label={t("Client is a")} className={`${INPUT} w-32 shrink-0`} value={draft.clientKind} onChange={(e) => set({ clientKind: e.target.value as TenderDraft["clientKind"] })}>
                    <option value="CUSTOMER">{t("Customer")}</option>
                    <option value="LEAD">{t("Lead")}</option>
                  </select>
                  {draft.clientKind === "CUSTOMER" ? (
                    <select aria-label={t("Customer")} className={INPUT} value={draft.customerId} onChange={(e) => set({ customerId: e.target.value })} data-tender-customer>
                      <option value="">{t("Choose…")}</option>
                      {customers.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                    </select>
                  ) : (
                    <select aria-label={t("Lead")} className={INPUT} value={draft.leadId} onChange={(e) => set({ leadId: e.target.value })} data-tender-lead>
                      <option value="">{t("Choose…")}</option>
                      {leads.map((l) => <option key={l.id} value={String(l.id)}>{l.name}</option>)}
                    </select>
                  )}
                </div>
                {hint("customerId")}{hint("leadId")}
              </label>
              <label className="block">
                <span className={LABEL}>{t("Owner")}</span>
                <select className={INPUT} value={draft.owner} onChange={(e) => set({ owner: e.target.value })}>
                  {userOptions(users, draft.owner).map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                </select>
              </label>
              {pipelines.length > 1 && (
                <label className="block">
                  <span className={LABEL}>{t("Pipeline")}</span>
                  <select className={INPUT} value={draft.pipelineId} onChange={(e) => set({ pipelineId: e.target.value })}>
                    <option value="">{t("The default pipeline")}</option>
                    {pipelines.filter((p) => p.id != null).map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={LABEL}>{t("Tender title")}</span>
          <input className={INPUT} maxLength={200} value={draft.title} placeholder={t("e.g. Street lighting, Al Quoz phase 2")} onChange={(e) => set({ title: e.target.value })} data-tender-title />
          {hint("title")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Client's tender number")}</span>
          <input className={INPUT} maxLength={80} value={draft.clientReference} onChange={(e) => set({ clientReference: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Issued by")}</span>
          <input className={INPUT} maxLength={150} value={draft.issuedBy} placeholder={t("The department or consultant")} onChange={(e) => set({ issuedBy: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Submission deadline")}</span>
          <input type="datetime-local" className={INPUT} value={draft.submissionDue} onChange={(e) => set({ submissionDue: e.target.value })} data-tender-due />
          {hint("submissionDue")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Issued on")}</span>
          <input type="date" className={INPUT} value={draft.issuedOn} onChange={(e) => set({ issuedOn: e.target.value })} />
          {hint("issuedOn")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Site visit")}</span>
          <input type="datetime-local" className={INPUT} value={draft.siteVisitAt} onChange={(e) => set({ siteVisitAt: e.target.value })} />
          {hint("siteVisitAt")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Questions by")}</span>
          <input type="date" className={INPUT} value={draft.queriesDue} onChange={(e) => set({ queriesDue: e.target.value })} />
          {hint("queriesDue")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Location")}</span>
          <input className={INPUT} maxLength={150} value={draft.location} onChange={(e) => set({ location: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Bid valid for (days)")}</span>
          <input type="number" min={0} max={730} className={INPUT} value={draft.bidValidityDays} onChange={(e) => set({ bidValidityDays: e.target.value })} />
          {hint("bidValidityDays")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Client's estimate")}</span>
          <input type="number" min={0} step="0.01" className={INPUT} value={draft.estimatedValue} onChange={(e) => set({ estimatedValue: e.target.value })} data-tender-estimate />
          {hint("estimatedValue")}
        </label>
        <label className="block">
          <span className={LABEL}>{t("Bid bond")}</span>
          <div className="flex gap-2">
            <select aria-label={t("Bid bond as")} className={`${INPUT} w-32 shrink-0`} value={draft.bondKind} onChange={(e) => set({ bondKind: e.target.value as TenderDraft["bondKind"] })}>
              <option value="PERCENT">{t("Percent")}</option>
              <option value="AMOUNT">{t("Amount")}</option>
            </select>
            <input type="number" min={0} step="0.01" aria-label={t("Bid bond")} className={INPUT} value={draft.bond} placeholder={t(draft.bondKind === "PERCENT" ? "e.g. 2" : "e.g. 50000")}
              onChange={(e) => set({ bond: e.target.value })} data-tender-bond />
          </div>
          {hint("bondAmount")}{hint("bondPercent")}
        </label>
      </div>
      <label className="block">
        <span className={LABEL}>{t("Notes")}</span>
        <textarea className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white" rows={2} maxLength={1000}
          value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
      {error && !["dealId", "customerId", "leadId", "title", "submissionDue", "issuedOn", "siteVisitAt", "queriesDue", "bidValidityDays", "estimatedValue", "bondAmount", "bondPercent"].includes(error.field) && (
        <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700 dark:bg-rose-900/30 dark:text-rose-300" data-tender-error="other">{t(error.text)}</p>
      )}
    </Modal>
  );
}

/** "field: text" from the service as the field and the text, for showing under the field. */
export const errorOf = (message: string): { field: string; text: string } => {
  const m = /^([\w.[\]]+):\s*(.+)$/.exec(message || "");
  return m ? { field: m[1].replace(/\[\d+\]/g, "").split(".")[0], text: m[2] } : { field: "", text: message };
};
