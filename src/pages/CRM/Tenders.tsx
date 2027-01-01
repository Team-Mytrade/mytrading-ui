import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";
import { TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { formatDate, formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError, fieldErrorOf } from "./crmShared";
import { useMyUsername } from "./crmOwnership";
import { BondPanel, Pricing, PricingTab } from "./TenderPricing";
import { LostForm, ResultPanel, WonForm, tellDealNote } from "./TenderAward";
import { askConfirm, askText } from "../../Services/dialogs";
import TenderGoNoGo from "../../smartchecks/TenderGoNoGo";
import { useCheck } from "../../smartchecks/SmartCheckPanels";
import TenderReading, { readingText } from "./TenderReading";
import { BoqFileError, isSheetFile, readBoqFile, type BoqColumns, type BoqSheet } from "../../sales/boqFile";
import { PAGES_ACCEPT, isPdf, pagesWanted, readPages, sheetOf, type PagesRead } from "../../sales/boqPages";
import { boqText } from "../../sales/boqWords";
import BoqSections, { BoqProgress, type Boq, type BoqChosen } from "../Sales/BoqSections";
import { BOQ_AI, BOQ_STATE, type BoqAi, type BoqState, type TenderBoqLine, newKey, pagesUrl, readSheets, rememberProducts, suggestProducts, tenderLines } from "./tenderBoq";

// CRM → Tenders (backlog 8.7.3 step 1): the tender register. Each tender has its client, deadline and deal (in a
// Tenders pipeline when the company has one), its bill of quantities (BOQ) imported from Excel, a submission checklist
// and the competitors. Step 2 (TenderPricing.tsx): costs, markup and the bid, and the bid bond from finance.
// Step 3 (TenderAward.tsx): won or lost, and the quotation or project of a won one. The owner is reminded 3 days and 1 day before the deadline. Never deleted: no bid or cancelled.

const API = "/v1/api/crm/tenders";
const CUSTOMERS_API = "/v1/api/common/customers";
const LEADS_API = "/v1/api/crm/leads";
const PRODUCTS_API = "/v1/api/common/products";
const QUIET = { quiet: true } as object;

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const CELL = "h-8 w-full rounded border border-gray-200 bg-white px-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const SMALL = "h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const STATES: Record<string, { label: string; tone: string }> = {
  PREPARING: { label: "Preparing", tone: "bg-cyan-50 text-cyan-700" },
  SUBMITTED: { label: "Submitted", tone: "bg-indigo-50 text-indigo-700" },
  WON: { label: "Won", tone: "bg-emerald-50 text-emerald-700" },
  LOST: { label: "Lost", tone: "bg-gray-100 text-gray-600" },
  NO_BID: { label: "No bid", tone: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-50 text-rose-700" },
};
const CLOSED = ["WON", "LOST", "NO_BID", "CANCELLED"];

interface Tender {
  id: number; tenderNumber: string; reference?: string | null; title: string; customerId?: number | null; leadId?: number | null; clientName: string;
  issuedBy?: string | null; dealId?: number | null; dealName?: string | null; currencyCode?: string | null; status: string; issuedOn?: string | null;
  siteVisitAt?: string | null; questionsBy?: string | null; submissionAt: string; hoursLeft?: number | null; validityDays?: number | null;
  estimatedValue?: number | null; bondAmount?: number | null; bidTotal?: number | null; owner?: string | null; ownerName?: string | null; note?: string | null;
  submittedAt?: string | null; submittedBy?: string | null; closedReason?: string | null; lineCount: number; checksDone: number; checkCount: number;
  awardValue?: number | null; awardReference?: string | null; decidedOn?: string | null; lostReason?: string | null; projectId?: number | null; projectCode?: string | null;
  dealStage?: string | null; quotationId?: number | null; quotationNumber?: string | null;
}
type Line = TenderBoqLine;
interface Check { id?: number; name: string; done: boolean; doneByName?: string | null; doneAt?: string | null }
interface Competitor { id?: number; name: string; bidAmount?: number | string | null; note?: string | null; winner?: boolean }
interface Detail { tender: Tender; lines: Line[]; checks: Check[]; competitors: Competitor[]; dealNote?: string | null }
interface Party { id: number; name: string }
interface Product { id: number; productName: string; active?: boolean; uom?: string | null }
interface Draft {
  id?: number; clientKind: "customer" | "lead" | "typed"; customerId: string; leadId: string; clientName: string; title: string; reference: string; issuedBy: string;
  currencyCode: string; issuedOn: string; siteVisitAt: string; questionsBy: string; submissionAt: string; validityDays: string; estimatedValue: string;
  bondAmount: string; owner: string; note: string; makeDeal: boolean; hasDeal: boolean;
}

const money = (v?: number | null) => (v == null ? "—" : Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 }));
const minutes = (v?: string | null) => (v ? v.slice(0, 16) : "");
const num = (v: string) => (v.trim() === "" ? null : Number(v));
/** The server's message in the user's language; "Not ticked yet: A, B" names the checklist items. */
const say = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  const text = Object.values(fieldErrorOf(message))[0] || message;
  const open = /^Not ticked yet: (.+)$/.exec(text);
  return open ? `${t("Not ticked yet:")} ${open[1].split(", ").map((n) => t(n)).join("، ")}` : t(text);
};

const StatePill = ({ state }: { state: string }) => {
  const s = STATES[state] ?? STATES.PREPARING;
  return <span data-tender-state={state} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}</span>;
};

/** How long is left, while being prepared: red within a day, amber within three. */
const Due = ({ tender }: { tender: Tender }) => {
  if (tender.hoursLeft == null) return <span>{formatDateTime(tender.submissionAt)}</span>;
  const h = tender.hoursLeft;
  const tone = h < 0 ? "text-rose-700" : h < 24 ? "text-rose-600" : h < 72 ? "text-amber-700" : "text-slate-500";
  const left = h < 0 ? t("Deadline passed") : h < 48 ? t("{count} hours left", { count: String(h) }) : t("{count} days left", { count: String(Math.floor(h / 24)) });
  return (
    <span className="inline-flex flex-col">
      <span>{formatDateTime(tender.submissionAt)}</span>
      <span className={`text-xs font-semibold ${tone}`} data-tender-left>{left}</span>
    </span>
  );
};

function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`flex max-h-[90vh] w-full ${wide ? "max-w-6xl" : "max-w-3xl"} flex-col rounded-2xl bg-white shadow-xl dark:bg-gray-900`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T12:00`;
};
const blankDraft = (owner: string): Draft => ({
  clientKind: "customer", customerId: "", leadId: "", clientName: "", title: "", reference: "", issuedBy: "", currencyCode: "", issuedOn: "", siteVisitAt: "",
  questionsBy: "", submissionAt: inDays(14), validityDays: "90", estimatedValue: "", bondAmount: "", owner, note: "", makeDeal: true, hasDeal: false,
});
const draftOf = (x: Tender): Draft => ({
  id: x.id, clientKind: x.customerId ? "customer" : x.leadId ? "lead" : "typed", customerId: x.customerId ? String(x.customerId) : "",
  leadId: x.leadId ? String(x.leadId) : "", clientName: x.clientName ?? "", title: x.title, reference: x.reference ?? "", issuedBy: x.issuedBy ?? "",
  currencyCode: x.currencyCode ?? "", issuedOn: x.issuedOn ?? "", siteVisitAt: minutes(x.siteVisitAt), questionsBy: minutes(x.questionsBy),
  submissionAt: minutes(x.submissionAt), validityDays: x.validityDays == null ? "" : String(x.validityDays),
  estimatedValue: x.estimatedValue == null ? "" : String(x.estimatedValue), bondAmount: x.bondAmount == null ? "" : String(x.bondAmount), owner: x.owner ?? "",
  note: x.note ?? "", makeDeal: false, hasDeal: !!x.dealId,
});

function Editor({ draft, customers, leads, saving, onChange, onCancel, onSave, checklist, canRead, canChecklist, requirements, onRequirements }: {
  draft: Draft; customers: Party[]; leads: Party[]; saving: boolean; onChange: (d: Draft) => void; onCancel: () => void; onSave: () => void;
  checklist: string[]; canRead: boolean; canChecklist: boolean; requirements: string[]; onRequirements: (names: string[]) => void;
}) {
  const [untouched] = useState(() => (draft.id ? null : blankDraft("")));
  const [reviewing, setReviewing] = useState(false);
  const { users } = useUserDirectory();
  const set = (p: Partial<Draft>) => onChange({ ...draft, ...p });
  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <label className="block"><span className={LABEL}>{t(label)}</span>{el}{hint && <span className="mt-1 block text-xs text-slate-500">{t(hint)}</span>}</label>
  );
  const lockClient = !!draft.id && draft.hasDeal;
  return (
    <Modal title={t(draft.id ? "Edit tender" : "New tender")} onClose={onCancel}
      footer={<>
        <button type="button" className={BUTTON} onClick={onCancel}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY} disabled={saving || reviewing} onClick={onSave} data-tender-save>{t(saving ? "Saving…" : "Save")}</button>
      </>}>
      {canRead && (
        <TenderReading form={draft} untouched={untouched} tenderId={draft.id} lockClient={lockClient} customers={customers} leads={leads}
          checklist={[...checklist, ...requirements]} canChecklist={canChecklist} onReview={setReviewing}
          onTake={(patch, names) => { set(patch); if (names.length) onRequirements([...requirements, ...names]); }} />
      )}
      {requirements.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-cyan-800 dark:text-cyan-200" data-tender-requirements>
          {readingText("{n} requirements will be added to the checklist when you save.", { n: requirements.length })}
          <button type="button" className="text-xs underline decoration-dotted" onClick={() => onRequirements([])}>{readingText("Don't add them")}</button>
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {field("Tender title", <input className={INPUT} maxLength={200} value={draft.title} placeholder={t("e.g. Street lighting, Al Quoz")} onChange={(e) => set({ title: e.target.value })} data-tender-title />)}
        {field("Client's tender number", <input className={INPUT} maxLength={100} value={draft.reference} onChange={(e) => set({ reference: e.target.value })} data-tender-reference />)}
        <div className="sm:col-span-2">
          <span className={LABEL}>{t("Client")}</span>
          <div className="mb-2 flex flex-wrap gap-3 text-sm">
            {(["customer", "lead", "typed"] as const).map((k) => (
              <label key={k} className="inline-flex items-center gap-1.5">
                <input type="radio" name="tender-client" checked={draft.clientKind === k} disabled={lockClient} onChange={() => set({ clientKind: k })} />
                {t(k === "customer" ? "A customer" : k === "lead" ? "A lead" : "Not in the CRM yet")}
              </label>
            ))}
          </div>
          {draft.clientKind === "customer" && (
            <select className={INPUT} value={draft.customerId} disabled={lockClient} onChange={(e) => set({ customerId: e.target.value })} data-tender-customer>
              <option value="">{t("Choose…")}</option>
              {customers.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </select>
          )}
          {draft.clientKind === "lead" && (
            <select className={INPUT} value={draft.leadId} disabled={lockClient} onChange={(e) => set({ leadId: e.target.value })} data-tender-lead>
              <option value="">{t("Choose…")}</option>
              {leads.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </select>
          )}
          {draft.clientKind === "typed" && (
            <input className={INPUT} maxLength={200} value={draft.clientName} placeholder={t("The client's name")} onChange={(e) => set({ clientName: e.target.value })} data-tender-client-name />
          )}
        </div>
        {field("Issued by", <input className={INPUT} maxLength={200} value={draft.issuedBy} onChange={(e) => set({ issuedBy: e.target.value })} />, "The authority or consultant, when not the client itself")}
        {field("Issued on", <input type="date" className={INPUT} value={draft.issuedOn} onChange={(e) => set({ issuedOn: e.target.value })} />)}
        {field("Submission deadline", <input type="datetime-local" className={INPUT} value={draft.submissionAt} onChange={(e) => set({ submissionAt: e.target.value })} data-tender-due />)}
        {field("Questions by", <input type="datetime-local" className={INPUT} value={draft.questionsBy} onChange={(e) => set({ questionsBy: e.target.value })} />)}
        {field("Site visit", <input type="datetime-local" className={INPUT} value={draft.siteVisitAt} onChange={(e) => set({ siteVisitAt: e.target.value })} />)}
        {field("Bid valid for (days)", <input type="number" min={1} max={730} className={INPUT} value={draft.validityDays} onChange={(e) => set({ validityDays: e.target.value })} />)}
        {field("Estimated value", <input type="number" min={0} step="0.01" className={INPUT} value={draft.estimatedValue} onChange={(e) => set({ estimatedValue: e.target.value })} data-tender-value />)}
        {field("Bid bond", <input type="number" min={0} step="0.01" className={INPUT} value={draft.bondAmount} onChange={(e) => set({ bondAmount: e.target.value })} />)}
        {field("Currency", <input className={INPUT} maxLength={3} value={draft.currencyCode} placeholder={t("The customer's or the company's")} onChange={(e) => set({ currencyCode: e.target.value.toUpperCase() })} />)}
        {field("Looked after by", (
          <select className={INPUT} value={draft.owner} onChange={(e) => set({ owner: e.target.value })}>
            {userOptions(users, draft.owner).map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
          </select>
        ))}
      </div>
      {!draft.id && draft.clientKind !== "typed" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.makeDeal} onChange={(e) => set({ makeDeal: e.target.checked })} data-tender-make-deal />
          {t("Make its deal (in the Tenders pipeline when there is one)")}
        </label>
      )}
      <label className="block">
        <span className={LABEL}>{t("Note")}</span>
        <textarea className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white" rows={2} maxLength={1000}
          value={draft.note} onChange={(e) => set({ note: e.target.value })} />
      </label>
    </Modal>
  );
}

// ── BOQ import: the first row with a description column is the header; rows with a description but no quantity are section titles ──
const HEADERS: [keyof Line, RegExp][] = [
  ["description", /desc|particular|item description|work|الوصف|البيان/i],
  ["quantity", /qty|quant|الكمية/i],
  ["unit", /^(unit|uom|u\/m)|الوحدة/i],
  ["itemCode", /^(item|no\.?|s\.? ?no|sl|ref|code|#)|رقم|البند/i],
  ["section", /section|bill|group|القسم/i],
];
export function readBoq(rows: unknown[][]): { lines: Line[]; skipped: number } {
  const cell = (v: unknown) => (v == null ? "" : String(v).trim());
  let header = -1;
  const cols: Partial<Record<keyof Line, number>> = {};
  for (let r = 0; r < Math.min(rows.length, 30) && header < 0; r++) {
    const row = rows[r] ?? [];
    const found: Partial<Record<keyof Line, number>> = {};
    row.forEach((v, c) => {
      const text = cell(v);
      if (!text) return;
      for (const [key, re] of HEADERS) {
        if (found[key] == null && re.test(text)) { found[key] = c; break; }
      }
    });
    if (found.description != null && found.quantity != null) { header = r; Object.assign(cols, found); }
  }
  if (header < 0) throw new Error("No header row with a description and a quantity column was found");
  const lines: Line[] = [];
  let section = "";
  let skipped = 0;
  for (const row of rows.slice(header + 1)) {
    const description = cell(row?.[cols.description!]);
    const rawQty = cell(row?.[cols.quantity!]).replace(/,/g, "");
    if (!description && !rawQty) continue;
    const qty = Number(rawQty);
    if (description && (!rawQty || !Number.isFinite(qty))) { section = description.slice(0, 100); continue; }
    if (!description || !(qty > 0)) { skipped++; continue; }
    lines.push({
      section: (cols.section != null ? cell(row?.[cols.section]) : "") || section || null, itemCode: cols.itemCode != null ? cell(row?.[cols.itemCode]) || null : null,
      description: description.slice(0, 1000), unit: cols.unit != null ? cell(row?.[cols.unit]).slice(0, 20) || null : null, quantity: Math.round(qty * 1000) / 1000,
    });
  }
  return { lines, skipped };
}

/** Lines of a long BOQ shown at a time when it is read by the smart check: each has a list of all products */
const PAGE = 100;

function BoqTab({ detail, canEdit, products, onSaved, onDirty }: { detail: Detail; canEdit: boolean; products: Product[]; onSaved: (d: Detail) => void; onDirty: (dirty: boolean) => void }) {
  const [lines, setLines] = useState<Line[]>(detail.lines);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setLines(detail.lines); setDirty(false); }, [detail]);
  const change = (next: Line[]) => { setLines(next); setDirty(true); };
  const setLine = (i: number, p: Partial<Line>) => change(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));

  // Smart check edition.boq-reading: every sheet by its rules, then our products suggested; off: the import below as it was
  const reading = useCheck<BoqState>(canEdit ? BOQ_STATE : null);
  const smart = !!reading?.on;
  const most = reading?.mostLines ?? 200;
  const tenderId = detail.tender.id;
  const [boq, setBoq] = useState<Boq | null>(null);
  const [version, setVersion] = useState(0);
  const [looking, setLooking] = useState<{ done: number; all: number } | null>(null);
  const [only, setOnly] = useState<"ALL" | "CHOOSE" | "NONE" | "QUANTITY" | "CHECK">("ALL");
  const [shown, setShown] = useState(PAGE);
  // The line whose quantity is being typed stays in the list, though the first digit already takes it out of the filter
  const [typing, setTyping] = useState<number | null>(null);
  // A PDF or photo: its table is copied with AI first, some pages at a time
  const [scan, setScan] = useState<File | null>(null);
  const [pagesText, setPagesText] = useState("");
  const [pagesNow, setPagesNow] = useState<{ done: number; all: number } | null>(null);
  const [stopping, setStopping] = useState(false);
  const stop = useRef(false);
  const ai = useCheck<BoqAi>(smart && scan ? BOQ_AI : null);
  // What was read with AI is asked about before it is left, as unsaved lines are
  const unsaved = dirty || !!pagesNow || !!boq?.ai;
  useEffect(() => { onDirty(unsaved); return () => onDirty(false); }, [unsaved, onDirty]);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const readFailed = (err: unknown) => ToasterService.error(boqText("The list couldn't be read"),
    err instanceof BoqFileError ? boqText(err.message) : boqText(apiError(err, "Please try again.")));
  const open = async (name: string, sheets: BoqSheet[], hidden: string[], read: PagesRead | null = null) => {
    const view = await readSheets(tenderId, sheets);
    setBoq({ name, sheets, hidden, view, done: [], ai: read });
    setVersion((v) => v + 1);
  };
  /** before: the pages read already, to go on with the others */
  const readScan = async (before?: PagesRead) => {
    const from = before?.file ?? scan;
    if (!from) return;
    setBusy(true);
    setStopping(false);
    stop.current = false;
    try {
      const wanted = before || !isPdf(from) ? null : pagesWanted(pagesText);
      setPagesNow({ done: 0, all: 0 });
      const got = await readPages(from, wanted, reading?.mostRows ?? 2000, () => stop.current || !here.current, (done, all) => setPagesNow({ done, all }), before, pagesUrl(tenderId));
      if (!here.current) return;
      await open(from.name, [sheetOf(got)], [], got);
      setScan(null);
    } catch (err) {
      if (here.current) readFailed(err);
    } finally {
      setPagesNow(null);
      setBusy(false);
    }
  };
  const readFile = async (f: File) => {
    setBusy(true);
    try {
      const { sheets, hidden } = await readBoqFile(f, reading?.mostRows ?? 2000);
      await open(f.name, sheets, hidden);
    } catch (err) {
      readFailed(err);
    } finally {
      setBusy(false);
    }
  };
  const readAgain = async (sheet: number, columns: BoqColumns) => {
    if (!boq) return;
    setBusy(true);
    try {
      await open(boq.name, boq.sheets.map((s, i) => (i === sheet ? { ...s, columns } : s)), boq.hidden, boq.ai);
    } catch (err) {
      readFailed(err);
    } finally {
      setBusy(false);
    }
  };
  const suggest = async (from: Line[]) => {
    const wanted = from.filter((l) => !l.productId && l.description.trim());
    if (wanted.length === 0) return;
    const ours = new Set(products.map((p) => p.id));
    let filled = 0, choices = 0;
    setLooking({ done: 0, all: wanted.length });
    try {
      await suggestProducts(tenderId, wanted, most, (found, done) => {
        if (!here.current) return;
        found.forEach((s) => { if (s?.product && ours.has(s.product.id)) filled++; else if (s?.choices.some((c) => ours.has(c.id))) choices++; });
        // A line changed meanwhile keeps what the person chose
        setLines((now) => now.map((l) => {
          const s = l.key != null ? found.get(l.key) : undefined;
          if (!s || l.productId) return l;
          const known = s.choices.filter((c) => ours.has(c.id));
          return s.product && ours.has(s.product.id) ? { ...l, productId: s.product.id, choices: known, suggested: s.product.matchedBy === "REMEMBERED" ? "REMEMBERED" : "NAME" }
            : { ...l, choices: known };
        }));
        if (filled > 0) setDirty(true);
        setLooking({ done, all: wanted.length });
      });
      if (here.current) {
        if (filled + choices === 0) ToasterService.info(boqText("No product was found for these lines."));
        else ToasterService.success(boqText("{n} products filled in, {m} lines have choices. Check them and save.", { n: filled, m: choices }));
      }
    } catch (err) {
      if (here.current) ToasterService.error(boqText("The products couldn't be suggested"), boqText(apiError(err, "Please try again.")));
    } finally {
      if (here.current) setLooking(null);
    }
  };
  const suggestAll = () => {
    const keyed = lines.map((l) => (l.key != null ? l : { ...l, key: newKey() }));
    setLines(keyed);
    suggest(keyed);
  };
  const take = async (chosen: BoqChosen[]) => {
    if (!boq) return;
    if (lines.length > 0 && !await askConfirm(t("Replace the {count} lines now in the BOQ?", { count: String(lines.length) }))) return;
    const next = tenderLines(boq, chosen, lines);
    change(next);
    setBoq(null);
    setOnly("ALL");
    setShown(PAGE);
    suggest(next);
  };
  const toChoose = (l: Line) => !l.productId && !!l.choices?.length;
  const noQuantity = (l: Line) => !(Number(l.quantity) > 0);
  // With the last quantity checked, all lines are back
  const filter = only === "CHECK" && typing == null && !lines.some((l) => l.check) ? "ALL" : only;
  const passes = (l: Line) => filter === "ALL" || (filter === "CHOOSE" ? toChoose(l) : filter === "NONE" ? !l.productId : filter === "CHECK" ? !!l.check : noQuantity(l));
  const listed = lines.map((l, i) => ({ l, i })).filter(({ l, i }) => !smart || passes(l) || i === typing);
  const visible = smart ? listed.slice(0, shown) : listed;

  const pick = async (f: File) => {
    if (smart) {
      if (isSheetFile(f)) { setScan(null); readFile(f); } else { setScan(f); setPagesText(""); }
      return;
    }
    try {
      const book = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: true, defval: "" });
      const read = readBoq(rows);
      if (read.lines.length === 0) { ToasterService.error(t("No BOQ lines with a quantity were found in the file")); return; }
      if (lines.length > 0 && !await askConfirm(t("Replace the {count} lines now in the BOQ?", { count: String(lines.length) }))) return;
      change(read.lines);
      ToasterService.success(t("{count} lines read; check them and save", { count: String(read.lines.length) }) + (read.skipped ? ` · ${t("{count} rows skipped", { count: String(read.skipped) })}` : ""));
    } catch (err) {
      ToasterService.error(t(err instanceof Error ? err.message : "The file could not be read"));
    }
  };
  const save = async () => {
    try {
      setBusy(true);
      const body = lines.map((l) => ({ ...l, key: undefined, choices: undefined, suggested: undefined, check: undefined, quantity: Number(l.quantity), productName: products.find((p) => p.id === l.productId)?.productName ?? null }));
      const res = await axios.put<Detail>(`${API}/${detail.tender.id}/lines`, body, QUIET);
      ToasterService.success(t("BOQ saved"));
      if (smart) rememberProducts(tenderId, lines, detail.lines, most);
      onSaved(res.data);
    } catch (err) {
      const message = apiError(err, "The BOQ could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  const progress = pagesNow && <BoqProgress now={pagesNow} stopping={stopping} say={boqText} onStop={() => { stop.current = true; setStopping(true); }} />;
  if (boq) {
    return (
      <div className="space-y-3">
        {progress}
        <BoqSections key={version} tender boq={boq} most={reading?.mostRows ?? 2000} busy={busy} say={boqText} onColumns={readAgain} onLines={take} onClose={() => setBoq(null)}
          onRest={boq.ai ? () => readScan(boq.ai!) : undefined} />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <input ref={file} type="file" accept={smart ? `.xlsx,.xlsm,.xls,.csv,${PAGES_ACCEPT}` : ".xlsx,.xls,.csv"} className="hidden" data-tender-boq-file
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} />
          <button type="button" className={SMALL} disabled={busy || !!looking} onClick={() => file.current?.click()}>{busy && smart ? boqText("Reading…") : smart ? boqText("Import from Excel, PDF or photo") : t("Import from Excel or CSV")}</button>
          <button type="button" className={SMALL} onClick={() => { setOnly("ALL"); setShown(Math.max(shown, lines.length + 1)); change([...lines, { description: "", quantity: "", unit: "" }]); }} data-tender-add-line>{t("Add a line")}</button>
          {smart && lines.some((l) => !l.productId) && (
            <button type="button" className={SMALL} disabled={busy || !!looking} onClick={suggestAll} data-tender-suggest>
              {looking ? boqText("Looking for your products: {done} of {all}", looking) : boqText("Suggest products")}
            </button>
          )}
          <span className="text-xs text-slate-500">{smart ? boqText("Excel and CSV are read without AI, every sheet. A PDF or photo is read with AI. You choose the sections, then check the lines.")
            : t("The file needs a header row with a description and a quantity column; rows without a quantity become section titles.")}</span>
        </div>
      )}
      {canEdit && scan && (progress ?? (
        <div data-tender-boq-scan className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-gray-700">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-700 dark:text-gray-200">
            <bdi className="min-w-0 break-all font-semibold">{scan.name}</bdi>
            {isPdf(scan) && (
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-gray-300">{boqText("Pages (empty: all)")}
                <input dir="ltr" className={`${CELL} !w-28`} value={pagesText} maxLength={60} placeholder={boqText("such as 5-18")} onChange={(e) => setPagesText(e.target.value)} />
              </label>
            )}
          </div>
          {ai?.message ? <p className="text-xs text-amber-700 dark:text-amber-300" data-tender-boq-no-ai>{boqText(ai.message)}</p>
            : <p className="text-xs text-slate-500">{boqText("Claude copies the table out of the file, up to 3 pages at a time; each time is one AI use. The same rules as for Excel then sort it into sections. The file is sent to Anthropic and isn't kept in MyTrade.")}
              {ai && <span className="mt-1 block">{ai.monthlyLimit != null ? boqText("{used} of {limit} AI uses this month.", { used: ai.usedThisMonth, limit: ai.monthlyLimit }) : boqText("{used} AI uses this month.", { used: ai.usedThisMonth })}</span>}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BUTTON} disabled={busy} onClick={() => setScan(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY} disabled={busy || !!ai?.message} onClick={() => readScan()}>{busy ? boqText("Reading…") : boqText("Read the list")}</button>
          </div>
        </div>
      ))}
      {smart && lines.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-gray-300" data-tender-boq-filter>
          <span>{boqText("Show only")}:</span>
          {([["ALL", "All ({n})", lines.length], ["CHOOSE", "To choose ({n})", lines.filter(toChoose).length], ["NONE", "Without a product ({n})", lines.filter((l) => !l.productId).length],
            ["QUANTITY", "Without a quantity ({n})", lines.filter(noQuantity).length], ["CHECK", "Quantity to check ({n})", lines.filter((l) => l.check).length]] as const).filter(([key, , n]) => key === "ALL" || key === filter || n > 0).map(([key, label, n]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setOnly(key); setShown(PAGE); }}
              className={`filter-button rounded-full border px-2.5 py-0.5 ${filter === key ? "border-cyan-600 bg-cyan-50 font-semibold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-200 dark:border-gray-700"}`}>
              {boqText(label, { n })}
            </button>
          ))}
        </div>
      )}
      {lines.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">{t("No BOQ yet.")}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm" data-tender-boq>
            <thead>
              <tr className="text-start text-xs text-slate-500">
                <th className="w-8 py-1 text-start">#</th><th className="w-32 text-start">{t("Section")}</th><th className="w-20 text-start">{t("Item")}</th>
                <th className="text-start">{t("Description")}</th><th className="w-20 text-start">{t("Unit")}</th><th className="w-24 text-start">{t("Quantity")}</th>
                <th className="w-48 text-start">{t("Our product")}</th>{canEdit && <th className="w-8" />}
              </tr>
            </thead>
            <tbody>
              {visible.map(({ l, i }) => (
                <tr key={l.key ?? `i${i}`} className="border-t border-gray-100 align-top dark:border-gray-800" data-tender-line>
                  <td className="py-1 text-xs text-slate-500">{i + 1}</td>
                  {canEdit ? (<>
                    <td className="pe-1"><input aria-label={t("Section")} className={CELL} maxLength={100} value={l.section ?? ""} onChange={(e) => setLine(i, { section: e.target.value })} /></td>
                    <td className="pe-1"><input aria-label={t("Item")} className={CELL} maxLength={50} value={l.itemCode ?? ""} onChange={(e) => setLine(i, { itemCode: e.target.value })} /></td>
                    <td className="pe-1"><input aria-label={t("Description")} className={CELL} maxLength={1000} value={l.description} title={smart ? l.description : undefined} onChange={(e) => setLine(i, { description: e.target.value })} />
                      {smart && l.note && <div dir="auto" className="line-clamp-2 px-1 text-xs text-slate-500" data-tender-line-note>{l.note}</div>}
                      {l.check && <div className="px-1 text-xs text-amber-700 dark:text-amber-300" data-tender-check>{boqText("Page {n}", { n: l.check })}: {boqText("This quantity isn't in the text of its page: check it.")}{" "}
                        <button type="button" className="underline decoration-dotted" onClick={() => setLine(i, { check: undefined })}>{boqText("It's right")}</button></div>}</td>
                    <td className="pe-1"><input aria-label={t("Unit")} className={CELL} maxLength={20} value={l.unit ?? ""} onChange={(e) => setLine(i, { unit: e.target.value })} /></td>
                    <td className="pe-1"><input aria-label={t("Quantity")} type="number" min={0} step="0.001" className={(smart && noQuantity(l)) || l.check ? CELL.replace("border-gray-200", "border-amber-400") : CELL} value={l.quantity} onFocus={() => setTyping(i)} onBlur={() => setTyping(null)} onChange={(e) => setLine(i, { quantity: e.target.value, check: undefined })} /></td>
                    <td className="pe-1">
                      <select aria-label={t("Our product")} className={`${CELL} !py-0 !leading-7`} value={l.productId ? String(l.productId) : ""} onChange={(e) => setLine(i, { productId: e.target.value ? Number(e.target.value) : null, suggested: undefined })}>
                        <option value="">—</option>
                        {products.map((p) => <option key={p.id} value={String(p.id)}>{p.productName}</option>)}
                      </select>
                      {l.productId && l.suggested && <span className="text-xs text-cyan-700 dark:text-cyan-300" data-tender-suggested>{boqText(l.suggested === "REMEMBERED" ? "Chosen before" : "Suggested")}</span>}
                      {toChoose(l) && (
                        <div className="py-0.5 text-xs text-slate-500" data-tender-choices>{boqText("Did they mean:")}{" "}
                          {l.choices?.map((c) => (
                            <button key={c.id} type="button" className="me-2 text-start text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={() => setLine(i, { productId: c.id })}><bdi>{c.name}</bdi></button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td><button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => change(lines.filter((_, j) => j !== i))}><TrashIcon className="h-4 w-4" /></button></td>
                  </>) : (<>
                    <td className="py-1 pe-2 text-xs text-slate-600">{l.section || "—"}</td><td className="pe-2">{l.itemCode || "—"}</td><td className="pe-2">{l.description}</td>
                    <td className="pe-2">{l.unit || "—"}</td><td className="pe-2">{Number(l.quantity).toLocaleString()}</td><td className="pe-2 text-xs">{l.productName || "—"}</td>
                  </>)}
                </tr>
              ))}
            </tbody>
          </table>
          {listed.length > visible.length && (
            <button type="button" className="mt-2 text-xs text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={() => setShown(shown + PAGE)} data-tender-more>
              {boqText("Show {n} more lines", { n: Math.min(PAGE, listed.length - visible.length) })}
            </button>
          )}
        </div>
      )}
      {canEdit && dirty && (
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={() => { setLines(detail.lines); setDirty(false); }}>{t("Undo changes")}</button>
          <button type="button" className={PRIMARY} disabled={busy || !!looking} onClick={save} data-tender-save-boq>{t("Save the BOQ")}</button>
        </div>
      )}
    </div>
  );
}

function ChecklistTab({ detail, canEdit, onSaved }: { detail: Detail; canEdit: boolean; onSaved: (d: Detail) => void }) {
  const [items, setItems] = useState<Check[]>(detail.checks);
  const [busy, setBusy] = useState(false);
  useEffect(() => setItems(detail.checks), [detail]);
  const send = async (next: Check[]) => {
    try {
      setBusy(true);
      const res = await axios.put<Detail>(`${API}/${detail.tender.id}/checks`, next.map((c) => ({ id: c.id ?? null, name: c.name, done: c.done })), QUIET);
      onSaved(res.data);
    } catch (err) {
      const message = apiError(err, "The checklist could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
      setItems(detail.checks);
    } finally {
      setBusy(false);
    }
  };
  const [adding, setAdding] = useState("");
  return (
    <div className="space-y-2" data-tender-checks>
      {items.map((c, i) => (
        <div key={c.id ?? `n${i}`} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800" data-tender-check>
          <input type="checkbox" checked={c.done} disabled={!canEdit || busy} aria-label={c.name}
            onChange={(e) => send(items.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))} />
          <span className={`flex-1 text-sm ${c.done ? "text-slate-500 line-through" : "text-gray-800 dark:text-gray-100"}`}>{t(c.name)}</span>
          {c.done && c.doneByName && <span className="text-xs text-slate-500">{c.doneByName}{c.doneAt ? ` · ${formatDateTime(c.doneAt)}` : ""}</span>}
          {canEdit && <button type="button" aria-label={t("Remove")} disabled={busy} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => send(items.filter((_, j) => j !== i))}><TrashIcon className="h-4 w-4" /></button>}
        </div>
      ))}
      {canEdit && (
        <div className="flex gap-2">
          <input className={INPUT} maxLength={200} value={adding} placeholder={t("Another item, e.g. Chamber of commerce certificate")} onChange={(e) => setAdding(e.target.value)} data-tender-new-check />
          <button type="button" className={SMALL} disabled={busy || !adding.trim()} onClick={() => { send([...items, { name: adding.trim(), done: false }]); setAdding(""); }}>{t("Add")}</button>
        </div>
      )}
    </div>
  );
}

function CompetitorsTab({ detail, canEdit, onSaved }: { detail: Detail; canEdit: boolean; onSaved: (d: Detail) => void }) {
  const [rows, setRows] = useState<Competitor[]>(detail.competitors);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setRows(detail.competitors); setDirty(false); }, [detail]);
  const setRow = (i: number, p: Partial<Competitor>) => { setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r))); setDirty(true); };
  const save = async () => {
    try {
      setBusy(true);
      const body = rows.map((r) => ({ name: r.name, bidAmount: r.bidAmount === "" || r.bidAmount == null ? null : Number(r.bidAmount), note: r.note || null }));
      const res = await axios.put<Detail>(`${API}/${detail.tender.id}/competitors`, body, QUIET);
      ToasterService.success(t("Competitors saved"));
      onSaved(res.data);
    } catch (err) {
      const message = apiError(err, "The competitors could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2" data-tender-competitors>
      <p className="text-xs text-slate-500">{t("Who else is bidding, and their price once the bids are opened.")}</p>
      {detail.tender.bidTotal != null && <p className="text-sm font-semibold text-gray-900 dark:text-white" data-tender-our-bid>{t("Our bid")}: {money(detail.tender.bidTotal)} {detail.tender.currencyCode ?? ""}</p>}
      {rows.length === 0 && !canEdit && <p className="text-sm text-slate-500">{t("None yet.")}</p>}
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2" data-tender-competitor>
          {r.winner && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700" data-tender-competitor-won>{t("Won it")}</span>}
          <input aria-label={t("Competitor")} placeholder={t("Competitor")} disabled={!canEdit} className={`${INPUT} sm:w-64`} maxLength={200} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
          <input aria-label={t("Their bid")} placeholder={t("Their bid")} disabled={!canEdit} type="number" min={0} step="0.01" className={`${INPUT} sm:w-40`} value={r.bidAmount ?? ""} onChange={(e) => setRow(i, { bidAmount: e.target.value })} />
          <input aria-label={t("Note")} placeholder={t("Note")} disabled={!canEdit} className={`${INPUT} sm:flex-1`} maxLength={500} value={r.note ?? ""} onChange={(e) => setRow(i, { note: e.target.value })} />
          {canEdit && <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => { setRows(rows.filter((_, j) => j !== i)); setDirty(true); }}><TrashIcon className="h-4 w-4" /></button>}
        </div>
      ))}
      {canEdit && (
        <div className="flex justify-between gap-2">
          <button type="button" className={SMALL} onClick={() => { setRows([...rows, { name: "", bidAmount: "", note: "" }]); setDirty(true); }} data-tender-add-competitor>{t("Add a competitor")}</button>
          {dirty && <button type="button" className={PRIMARY} disabled={busy} onClick={save} data-tender-save-competitors>{t("Save")}</button>}
        </div>
      )}
    </div>
  );
}

function DetailView({ detail, canUpdate, products, customers, onClose, onEdit, onChanged }: {
  detail: Detail; canUpdate: boolean; products: Product[]; customers: Party[]; onClose: () => void; onEdit: () => void; onChanged: (d: Detail) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState("details");
  const [result, setResult] = useState<"won" | "lost" | null>(null);
  const unsaved = useRef(false);
  const onDirty = useCallback((dirty: boolean) => { unsaved.current = dirty; }, []);
  const leaving = async (go: () => void) => { if (!unsaved.current || await askConfirm(t("Leave without saving your changes?"))) go(); };
  const baseUnits = useMemo(() => new Map(products.filter((p) => p.uom).map((p) => [p.id, p.uom as string])), [products]);
  const [busy, setBusy] = useState(false);
  const x = detail.tender;
  const preparing = x.status === "PREPARING";
  const open = !CLOSED.includes(x.status);
  const act = async (path: string, ok: string, failed: string, ask: string, needsReason: boolean) => {
    let body: object | undefined;
    if (needsReason) {
      const reason = await askText(t(ask));
      if (reason == null) return;
      body = { reason };
    } else if (!await askConfirm(t(ask))) return;
    try {
      setBusy(true);
      const res = await axios.post<Detail>(`${API}/${x.id}/${path}`, body, QUIET);
      ToasterService.success(t(ok));
      tellDealNote(res.data.dealNote);
      onChanged(res.data);
    } catch (err) {
      ToasterService.error(say(err, failed));
    } finally {
      setBusy(false);
    }
  };
  // Submitting fixes the prices: say so when some lines have none
  const submit = async () => {
    let ask = "Mark the tender as submitted to the client? The BOQ is then fixed.";
    try {
      const unpriced = (await axios.get<Pricing>(`${API}/${x.id}/pricing`, QUIET)).data.unpriced;
      if (unpriced > 0) ask = t("{count} BOQ lines have no price, and prices can't change once submitted. Mark it submitted anyway?", { count: String(unpriced) });
    } catch { /* the server still checks what it needs */ }
    act("submit", "Tender submitted", "The tender could not be submitted", ask, false);
  };
  const priced = async () => {
    try {
      onChanged((await axios.get<Detail>(`${API}/${x.id}`)).data);
    } catch { /* saved; the list shows the new bid when it loads again */ }
  };
  const row = (name: string, value?: React.ReactNode) => (
    <div><dt className="text-xs text-slate-500">{t(name)}</dt><dd className="text-sm text-gray-800 dark:text-gray-100">{value || "—"}</dd></div>
  );
  const tabs: [string, string][] = [["details", "Details"], ["boq", `${t("BOQ")} (${detail.lines.length})`], ["pricing", "Pricing"], ["checks", `${t("Checklist")} (${x.checksDone}/${x.checkCount})`], ["competitors", `${t("Competitors")} (${detail.competitors.length})`]];
  return (
    <Modal wide title={`${x.tenderNumber} · ${x.title}`} onClose={() => leaving(onClose)}
      footer={<>
        {canUpdate && open && <button type="button" className={BUTTON} disabled={busy} onClick={() => act("cancel", "Tender cancelled", "The tender could not be cancelled", "The client cancelled the tender? Say why.", true)}>{t("Client cancelled")}</button>}
        {canUpdate && preparing && <button type="button" className={BUTTON} disabled={busy} data-tender-no-bid onClick={() => act("no-bid", "Marked no bid", "The tender could not be marked no bid", "Not bidding? Say why (it helps choose tenders later).", true)}>{t("No bid")}</button>}
        {canUpdate && open && <button type="button" className={BUTTON} onClick={() => leaving(onEdit)} data-tender-edit>{t("Edit")}</button>}
        {canUpdate && preparing && <button type="button" className={PRIMARY} disabled={busy} data-tender-submit onClick={() => leaving(submit)}>{t("Mark submitted")}</button>}
        {canUpdate && x.status === "SUBMITTED" && !result && (<>
          <button type="button" className={BUTTON} disabled={busy} data-tender-lost onClick={() => leaving(() => { setTab("details"); setResult("lost"); })}>{t("We lost")}</button>
          <button type="button" className={PRIMARY} disabled={busy} data-tender-won onClick={() => leaving(() => { setTab("details"); setResult("won"); })}>{t("We won")}</button>
        </>)}
      </>}>
      <div className="flex flex-wrap items-center gap-3">
        <StatePill state={x.status} />
        <span className="text-sm text-slate-600">{x.clientName}</span>
        {x.reference && <span className="text-xs text-slate-500">{t("Client's no.")} {x.reference}</span>}
      </div>
      <div className="flex flex-wrap gap-1 border-b border-gray-100 dark:border-gray-800" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { if (k !== tab) leaving(() => setTab(k)); }} data-tender-tab={k}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-cyan-600 font-semibold text-cyan-700" : "border-transparent text-slate-600 hover:text-gray-900"}`}>
            {t(label)}
          </button>
        ))}
      </div>
      {tab === "details" && (<>
        {result === "won" && <WonForm<Detail> tender={x} customers={customers} onChanged={onChanged} onClose={() => setResult(null)} />}
        {result === "lost" && <LostForm<Detail> tender={x} competitors={detail.competitors} onChanged={onChanged} onClose={() => setResult(null)} />}
        {(x.status === "WON" || x.status === "LOST") && !result && <ResultPanel<Detail> tender={x} competitors={detail.competitors} canUpdate={canUpdate} onChanged={onChanged} onChange={() => setResult("won")} />}
        {preparing && <TenderGoNoGo id={x.id} version={`${detail.lines.length}-${detail.checks.filter((c) => c.done).length}-${detail.competitors.length}-${x.submissionAt ?? ""}-${x.bidTotal ?? ""}`} />}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {row("Submission deadline", <Due tender={x} />)}
          {row("Questions by", x.questionsBy ? formatDateTime(x.questionsBy) : null)}
          {row("Site visit", x.siteVisitAt ? formatDateTime(x.siteVisitAt) : null)}
          {row("Issued on", x.issuedOn ? formatDate(x.issuedOn) : null)}
          {row("Issued by", x.issuedBy)}
          {row("Looked after by", x.ownerName || x.owner)}
          {row("Estimated value", x.estimatedValue != null ? `${money(x.estimatedValue)} ${x.currencyCode ?? ""}` : null)}
          {row("Our bid", x.bidTotal != null ? `${money(x.bidTotal)} ${x.currencyCode ?? ""}` : null)}
          {row("Bid bond", x.bondAmount != null ? `${money(x.bondAmount)} ${x.currencyCode ?? ""}` : null)}
          {row("Bid valid for (days)", x.validityDays != null ? String(x.validityDays) : null)}
          {row("Deal", x.dealId ? <button type="button" className="text-cyan-700 hover:underline" onClick={() => navigate(`/opportunities?editId=${x.dealId}`)} data-tender-deal>{x.dealName || `#${x.dealId}`}</button> : null)}
          {x.submittedAt && row("Submitted", formatDateTime(x.submittedAt))}
          {x.closedReason && x.status !== "LOST" && row("Reason", x.closedReason)}
        </dl>
        <BondPanel tender={x} canUpdate={canUpdate} />
        {x.note && <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-200">{x.note}</p>}
      </>)}
      {tab === "boq" && <BoqTab detail={detail} canEdit={canUpdate && preparing} products={products} onSaved={onChanged} onDirty={onDirty} />}
      {tab === "pricing" && <PricingTab tender={x} lines={detail.lines} canUpdate={canUpdate} baseUnits={baseUnits} onSaved={priced} onDirty={onDirty} />}
      {tab === "checks" && <ChecklistTab detail={detail} canEdit={canUpdate && preparing} onSaved={onChanged} />}
      {tab === "competitors" && <CompetitorsTab detail={detail} canEdit={canUpdate && open} onSaved={onChanged} />}
    </Modal>
  );
}

export default function Tenders() {
  const { canCreate, canUpdate } = usePermissions();
  const [params, setParams] = useSearchParams();
  const [listError, setListError] = useState<unknown>(null);
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [leads, setLeads] = useState<Party[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [open, setOpen] = useState<Detail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  // Read from the tender document (TenderReading), added to the checklist once the tender is saved
  const [requirements, setRequirements] = useState<string[]>([]);
  const [filter, setFilter] = useState("OPEN");
  const me = useMyUsername();

  const load = useCallback(async () => {
    setListError(null);
    try {
      const res = await axios.get<Tender[]>(API);
      setTenders(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setListError(err);
      ToasterService.error(t(apiError(err, "The tenders could not be loaded")));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    axios.get(CUSTOMERS_API).then((r) => setCustomers((Array.isArray(r.data) ? r.data : []).map((c: { id: number; customerName?: string }) => ({ id: c.id, name: c.customerName ?? `#${c.id}` })))).catch(() => undefined);
    axios.get(LEADS_API).then((r) => setLeads((Array.isArray(r.data) ? r.data : []).filter((l: { status?: string }) => l.status !== "CONVERTED")
      .map((l: { id: number; name?: string; companyName?: string }) => ({ id: l.id, name: l.companyName ? `${l.companyName} (${l.name ?? ""})` : l.name ?? `#${l.id}` })))).catch(() => undefined);
    axios.get<Product[]>(PRODUCTS_API).then((r) => setProducts((Array.isArray(r.data) ? r.data : []).filter((p) => p.active !== false))).catch(() => undefined);
  }, [load]);

  const openTender = useCallback(async (id: number) => {
    try {
      setOpen((await axios.get<Detail>(`${API}/${id}`)).data);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The tender could not be opened")));
    }
  }, []);
  // ?open=<id> from the deadline reminder
  useEffect(() => {
    const id = Number(params.get("open"));
    if (id) {
      openTender(id);
      params.delete("open");
      setParams(params, { replace: true });
    }
  }, [params, setParams, openTender]);

  const save = async () => {
    if (!draft) return;
    const body = {
      title: draft.title, reference: draft.reference, issuedBy: draft.issuedBy,
      customerId: draft.clientKind === "customer" && draft.customerId ? Number(draft.customerId) : null,
      leadId: draft.clientKind === "lead" && draft.leadId ? Number(draft.leadId) : null,
      clientName: draft.clientKind === "typed" ? draft.clientName : null, makeDeal: draft.makeDeal,
      currencyCode: draft.currencyCode, issuedOn: draft.issuedOn || null, siteVisitAt: draft.siteVisitAt || null, questionsBy: draft.questionsBy || null,
      submissionAt: draft.submissionAt || null, validityDays: num(draft.validityDays), estimatedValue: num(draft.estimatedValue), bondAmount: num(draft.bondAmount),
      owner: draft.owner, note: draft.note,
    };
    try {
      setSaving(true);
      const res = draft.id ? await axios.put<Detail>(`${API}/${draft.id}`, body, QUIET) : await axios.post<Detail>(API, body, QUIET);
      ToasterService.success(t(draft.id ? "Tender saved" : "Tender made"));
      let saved = res.data;
      if (requirements.length > 0) {
        try {
          saved = (await axios.put<Detail>(`${API}/${saved.tender.id}/checks`,
            [...saved.checks.map((c) => ({ id: c.id ?? null, name: c.name, done: c.done })), ...requirements.map((name) => ({ id: null, name, done: false }))], QUIET)).data;
        } catch (err) {
          ToasterService.error(readingText("The tender is saved, but its requirements couldn't be added to the checklist"), say(err, "The checklist could not be saved"));
        }
        setRequirements([]);
      }
      setDraft(null);
      setOpen(saved);
      load();
    } catch (err) {
      const message = apiError(err, "The tender could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setSaving(false);
    }
  };

  const shown = useMemo(() => tenders.filter((x) => filter === "ALL" || (filter === "OPEN" ? !CLOSED.includes(x.status) : filter === "CLOSED" ? CLOSED.includes(x.status) : x.status === filter)), [tenders, filter]);
  const dueSoon = tenders.filter((x) => x.hoursLeft != null && x.hoursLeft >= 0 && x.hoursLeft < 72).length;

  const columns: ColumnDef<Tender>[] = [
    { key: "tenderNumber", label: t("Tender"), sortable: true },
    { key: "title", label: t("Title"), sortable: true },
    { key: "clientName", label: t("Client"), sortable: true },
    { key: "submissionAt", label: t("Deadline"), sortable: true, render: (r) => <Due tender={r} /> },
    { key: "status", label: t("Status"), sortable: true, render: (r) => <StatePill state={r.status} /> },
    { key: "lineCount", label: t("BOQ lines"), sortable: true },
    { key: "checksDone", label: t("Checklist"), sortable: true, render: (r) => `${r.checksDone}/${r.checkCount}` },
    { key: "estimatedValue", label: t("Estimated value"), sortable: true, render: (r) => (r.estimatedValue == null ? "—" : `${money(r.estimatedValue)} ${r.currencyCode ?? ""}`) },
    { key: "bidTotal", label: t("Our bid"), sortable: true, render: (r) => (r.bidTotal == null ? "—" : `${money(r.bidTotal)} ${r.currencyCode ?? ""}`) },
    { key: "awardValue", label: t("Awarded"), sortable: true, render: (r) => (r.awardValue == null ? "—" : `${money(r.awardValue)} ${r.currencyCode ?? ""}`) },
  ];

  return (
    <>
      <PageMeta title={t("Tenders")} description="Tender register, BOQ and submission checklist" />
      <PageBreadcrumb pageTitle="Tenders"
        actions={canCreate ? <AddButton label={t("New tender")} onClick={() => setDraft(blankDraft(me))} /> : undefined} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {["OPEN", "PREPARING", "SUBMITTED", "CLOSED", "ALL"].map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} data-tender-filter={f}
                className={`filter-button h-8 rounded-lg px-3 text-xs font-medium ${filter === f ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`}>
                {f === "OPEN" ? t("Open") : f === "CLOSED" ? t("Closed") : f === "ALL" ? t("All") : t(STATES[f].label)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            {dueSoon > 0 && <span className="text-xs font-semibold text-amber-700" data-tender-due-soon>{t("{count} due within 3 days", { count: String(dueSoon) })}</span>}
          </div>
        </div>
        <ReusableTable data={shown} loadError={listError} onRetry={load} columns={columns} pageSize={10} defaultSortKey="submissionAt" defaultSortOrder="asc" loading={loading}
          searchFields={["tenderNumber", "title", "clientName", "reference"]} onRowClick={(r) => openTender(r.id)}
          emptyState={<div className="py-12 text-center text-sm text-slate-500">{t("No tenders here.")}</div>} />
      </div>
      {open && !draft && (
        <DetailView detail={open} canUpdate={canUpdate} products={products} customers={customers} onClose={() => setOpen(null)} onEdit={() => setDraft(draftOf(open.tender))}
          onChanged={(d) => { setOpen(d); load(); }} />
      )}
      {draft && <Editor draft={draft} customers={customers} leads={leads} saving={saving} onChange={setDraft} onCancel={() => { setDraft(null); setRequirements([]); }} onSave={save}
        checklist={draft.id && open ? open.checks.map((c) => c.name) : []} canRead={canCreate} canChecklist={canUpdate && (!draft.id || open?.tender.status === "PREPARING")}
        requirements={requirements} onRequirements={setRequirements} />}
    </>
  );
}
