import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatAmount, formatDate, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { putQuoteRequestDraft } from "../../sales/quoteRequestDraft";
import { apiError, fieldErrorOf } from "./crmShared";
import { useCrmSettings } from "./crmOwnership";
import { askConfirm } from "../../Services/dialogs";
import AwardUnits from "./AwardUnits";
import { useCheck } from "../../smartchecks/SmartCheckPanels";
import { BOQ_STATE, type BoqState } from "./tenderBoq";
import { quotationLines, readUnits, toShow, type AwardedLine, type UnitRow } from "./tenderUnits";

// CRM → Tenders, the result (backlog 8.7.3 step 3). Submitted → Won (the awarded value and letter) or Lost (why, who won
// and at what price). The deal follows on the server; when it can't, the answer says why (dealNote). A won tender's
// priced BOQ goes to a new quotation (its sales order is made from that) or to a project in finance.

const API = "/v1/api/crm/tenders";
const QUIET = { quiet: true } as object;
const INPUT = "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const SMALL = "h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

export interface ResultTender {
  id: number; tenderNumber: string; title: string; reference?: string | null; status: string; customerId?: number | null; leadId?: number | null; clientName: string;
  dealId?: number | null; currencyCode?: string | null; bidTotal?: number | null; submittedAt?: string | null; closedReason?: string | null; awardValue?: number | null;
  awardReference?: string | null; decidedOn?: string | null; lostReason?: string | null; projectId?: number | null; projectCode?: string | null; quotationId?: number | null;
  quotationNumber?: string | null;
}
interface Rival { name: string; bidAmount?: number | string | null; winner?: boolean }
interface Contract { customerId?: number | null; currency?: string | null; awardValue: number; total: number; unpriced: number; lines: AwardedLine[] }

const num = (v: string) => (v.trim() === "" ? null : Number(v));
const say = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  const text = Object.values(fieldErrorOf(message))[0] || message;
  const taken = /^Project (\S+) already exists$/.exec(text);
  return taken ? t("Project {code} already exists", { code: taken[1] }) : t(text);
};
const field = (label: string, el: React.ReactNode, hint?: string) => (
  <label className="block"><span className={LABEL}>{t(label)}</span>{el}{hint && <span className="mt-1 block text-xs text-slate-500">{t(hint)}</span>}</label>
);

/** Why the deal stayed as it was, after the result was saved. */
export const tellDealNote = (note?: string | null) => {
  if (note) ToasterService.warning(t("The tender is saved, but its deal did not follow"), t(note));
};

/** Posts a result; the detail comes back, with the deal's note told. */
const useResult = <D,>(tender: ResultTender, onChanged: (d: D) => void) => {
  const [busy, setBusy] = useState(false);
  const send = async (path: string, body: object | undefined, ok: string, failed: string) => {
    try {
      setBusy(true);
      const res = await axios.post<D>(`${API}/${tender.id}/${path}`, body, QUIET);
      ToasterService.success(t(ok));
      tellDealNote((res.data as { dealNote?: string | null }).dealNote);
      onChanged(res.data);
      return true;
    } catch (err) {
      ToasterService.error(say(err, failed));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, send };
};

/** Won: the awarded value and the client's letter. Also corrects an award already recorded. */
export function WonForm<D>({ tender, customers, onChanged, onClose }: { tender: ResultTender; customers: { id: number; name: string }[]; onChanged: (d: D) => void; onClose: () => void }) {
  const { busy, send } = useResult<D>(tender, onChanged);
  const value = tender.awardValue ?? tender.bidTotal;
  const [form, setForm] = useState({ value: value == null ? "" : String(value), reference: tender.awardReference ?? "", on: tender.decidedOn ?? todayIso(), customerId: "" });
  const typed = !tender.customerId && !tender.leadId;
  const save = async () => {
    const body = { awardValue: num(form.value), reference: form.reference || null, decidedOn: form.on || null, customerId: form.customerId ? Number(form.customerId) : null };
    if (await send("won", body, "Award saved", "The award could not be saved")) onClose();
  };
  const changed = tender.bidTotal != null && num(form.value) != null && Math.abs(Number(form.value) - tender.bidTotal) > 0.0005;
  return (
    <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900 dark:bg-gray-800" data-tender-won-form>
      <p className="text-sm font-semibold text-gray-900 dark:text-white">{t(tender.status === "WON" ? "Change the award" : "We won the tender")}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {field(tender.currencyCode ? `${t("Awarded value")} (${tender.currencyCode})` : "Awarded value",
          <input type="number" min={0} step="0.01" className={INPUT} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} data-tender-award-value />)}
        {field("Letter of award no.", <input className={INPUT} maxLength={100} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} data-tender-award-reference />)}
        {field("Awarded on", <input type="date" className={INPUT} value={form.on} min={tender.submittedAt?.slice(0, 10)} max={todayIso()} onChange={(e) => setForm({ ...form, on: e.target.value })} />)}
        {typed && field("Customer", (
          <select className={INPUT} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} data-tender-award-customer>
            <option value="">{t("Not yet")}</option>
            {customers.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
          </select>
        ), "The client's record, needed for its quotation or project")}
      </div>
      {changed && <p className="text-xs text-slate-600 dark:text-gray-300" data-tender-award-changed>{t("The bid was {bid}. Every price of the BOQ changes by the same share in the quotation or project.", { bid: formatAmount(tender.bidTotal, tender.currencyCode) })}</p>}
      <div className="flex gap-2">
        <button type="button" className={PRIMARY} disabled={busy} onClick={save} data-tender-save-won>{t(busy ? "Saving…" : "Save")}</button>
        <button type="button" className={BUTTON} onClick={onClose}>{t("Cancel")}</button>
      </div>
    </div>
  );
}

/** Lost: why, and who won at what price when that is known. */
export function LostForm<D>({ tender, competitors, onChanged, onClose }: { tender: ResultTender; competitors: Rival[]; onChanged: (d: D) => void; onClose: () => void }) {
  const { busy, send } = useResult<D>(tender, onChanged);
  const { settings } = useCrmSettings();
  const [form, setForm] = useState({ reason: "", note: "", winner: "", price: "", on: todayIso() });
  const pick = (winner: string) => {
    const known = competitors.find((c) => c.name.toLowerCase() === winner.trim().toLowerCase());
    setForm({ ...form, winner, price: known?.bidAmount != null && known.bidAmount !== "" ? String(known.bidAmount) : form.price });
  };
  const save = async () => {
    const body = { reason: form.reason, note: form.note || null, winnerName: form.winner || null, winnerAmount: num(form.price), decidedOn: form.on || null };
    if (await send("lost", body, "Result saved", "The result could not be saved")) onClose();
  };
  return (
    <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800" data-tender-lost-form>
      <p className="text-sm font-semibold text-gray-900 dark:text-white">{t("We lost the tender")}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        {field("Why", (
          <select className={INPUT} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} data-tender-lost-reason>
            <option value="">{t("Choose…")}</option>
            {settings.lostReasons.map((r) => <option key={r} value={r}>{t(r)}</option>)}
          </select>
        ))}
        {field("Who won", (<>
          <input className={INPUT} maxLength={200} list={`tender-rivals-${tender.id}`} value={form.winner} placeholder={t("If you know")} onChange={(e) => pick(e.target.value)} data-tender-winner />
          <datalist id={`tender-rivals-${tender.id}`}>{competitors.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        </>))}
        {field("Winning price", <input type="number" min={0} step="0.01" className={INPUT} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} data-tender-winner-price />)}
        {field("Decided on", <input type="date" className={INPUT} value={form.on} min={tender.submittedAt?.slice(0, 10)} max={todayIso()} onChange={(e) => setForm({ ...form, on: e.target.value })} />)}
      </div>
      {field("Note", <input className={INPUT} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} data-tender-lost-note />)}
      <div className="flex gap-2">
        <button type="button" className={PRIMARY} disabled={busy || !form.reason} onClick={save} data-tender-save-lost>{t(busy ? "Saving…" : "Save")}</button>
        <button type="button" className={BUTTON} onClick={onClose}>{t("Cancel")}</button>
      </div>
    </div>
  );
}

/** The recorded result: what was won and where it went, or who won it. */
export function ResultPanel<D>({ tender, competitors, canUpdate, onChanged, onChange }: {
  tender: ResultTender; competitors: Rival[]; canUpdate: boolean; onChanged: (d: D) => void; onChange: () => void;
}) {
  const navigate = useNavigate();
  const { busy, send } = useResult<D>(tender, onChanged);
  const sales = usePermissions("SALES");
  const [reading, setReading] = useState(false);
  const [project, setProject] = useState<{ code: string; name: string; startDate: string; endDate: string } | null>(null);
  const [mayMake, setMayMake] = useState<boolean | null>(null);
  /** The awarded BOQ while its units are looked at */
  const [units, setUnits] = useState<{ contract: Contract; rows: UnitRow[] } | null>(null);
  const won = tender.status === "WON";
  const currency = tender.currencyCode ?? companyCurrency();
  const winner = competitors.find((c) => c.winner);

  const contract = async () => {
    try {
      setReading(true);
      return (await axios.get<Contract>(`${API}/${tender.id}/contract`, QUIET)).data;
    } catch (err) {
      ToasterService.error(say(err, "The awarded BOQ could not be read"));
      return null;
    } finally {
      setReading(false);
    }
  };
  const quote = async () => {
    const c = await contract();
    if (!c) return;
    if (!c.customerId) {
      ToasterService.error(t("The client isn't a customer yet"), t(tender.leadId ? "Convert its lead to a customer first." : "Choose the customer under Change the award first."));
      return;
    }
    if (c.unpriced > 0 && !await askConfirm(t("{count} BOQ lines have no price and go to the quotation at zero. Go on?", { count: String(c.unpriced) }))) return;
    let rows: UnitRow[];
    try {
      setReading(true);
      rows = await readUnits(c.lines);
    } catch (err) {
      ToasterService.error(say(err, "The units of the BOQ could not be checked; try again shortly"));
      return;
    } finally {
      setReading(false);
    }
    if (rows.some(toShow)) setUnits({ contract: c, rows });
    else openQuotation(c, rows);
  };
  const boqReading = useCheck<BoqState>(tender.status === "WON" ? BOQ_STATE : null);
  const openQuotation = (c: Contract, rows: UnitRow[]) => {
    putQuoteRequestDraft({
      customerId: c.customerId ?? null, dealId: tender.dealId ?? null, subject: tender.title, currencyCode: c.currency ?? null,
      customerReference: tender.awardReference || tender.reference || "", customerReferenceDate: tender.decidedOn ?? "", notes: t("From tender {number}", { number: tender.tenderNumber }),
      lines: quotationLines(rows, !!boqReading?.on),
    });
    navigate("/quotations?fromRequest=1");
  };
  const startProject = async () => {
    const c = await axios.get<{ canMakeProject: boolean }>(`${API}/${tender.id}/contract`, QUIET).then((r) => r.data).catch((err) => { ToasterService.error(say(err, "The awarded BOQ could not be read")); return null; });
    if (!c) return;
    setMayMake(c.canMakeProject);
    if (!c.canMakeProject) return;
    const n = /^TND-\d\d(\d\d)-0*(\d+)$/.exec(tender.tenderNumber);
    setProject({ code: n ? `T${n[1]}-${n[2]}` : "", name: tender.title.slice(0, 150), startDate: "", endDate: "" });
  };
  const makeProject = async () => {
    if (!project) return;
    if (await send("project", { code: project.code, name: project.name, startDate: project.startDate || null, endDate: project.endDate || null }, "Project made", "The project could not be made")) setProject(null);
  };
  const takeBack = async () => {
    if (await askConfirm(t("Take the result back? The tender waits for its result again, and its deal goes back to Negotiation."))) send("take-back", undefined, "Result taken back", "The result could not be taken back");
  };
  const otherCurrency = !!tender.currencyCode && tender.currencyCode !== companyCurrency();

  return (
    <div className={`space-y-3 rounded-lg border p-3 text-sm ${won ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900" : "border-gray-200 bg-gray-50 dark:border-gray-700"} dark:bg-gray-800`} data-tender-result={tender.status}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {won ? (<>
          <span className="font-semibold text-emerald-800 dark:text-emerald-300" data-tender-award>{t("Awarded")}: {formatAmount(tender.awardValue, currency)} {currency}</span>
          {tender.bidTotal != null && tender.awardValue != null && Math.abs(tender.bidTotal - tender.awardValue) > 0.0005 && <span className="text-xs text-slate-500">{t("Our bid")}: {formatAmount(tender.bidTotal, currency)}</span>}
          {tender.awardReference && <span className="text-xs text-slate-500">{t("Letter of award no.")} {tender.awardReference}</span>}
        </>) : (<>
          <span className="font-semibold text-gray-900 dark:text-white">{t("Lost")}{tender.lostReason ? `: ${t(tender.lostReason)}` : ""}</span>
          {winner && <span data-tender-won-by>{t("Won by {name}", { name: winner.name })}{winner.bidAmount != null && winner.bidAmount !== "" ? ` · ${formatAmount(winner.bidAmount, currency)} ${currency}` : ""}</span>}
          {winner?.bidAmount != null && winner.bidAmount !== "" && !!tender.bidTotal && (
            <span className="text-xs text-slate-500" dir="auto">{t("{percent}% against our bid", { percent: `${Number(winner.bidAmount) > tender.bidTotal ? "+" : ""}${(((Number(winner.bidAmount) - tender.bidTotal) / tender.bidTotal) * 100).toFixed(1)}` })}</span>
          )}
          {tender.closedReason && <span className="text-slate-600 dark:text-gray-300">{tender.closedReason}</span>}
        </>)}
        {tender.decidedOn && <span className="text-xs text-slate-500">{formatDate(tender.decidedOn)}</span>}
      </div>
      {won && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {tender.quotationNumber && <button type="button" className="font-semibold text-cyan-700 hover:underline" onClick={() => navigate("/quotations")} data-tender-quotation>{t("Quotation")} {tender.quotationNumber}</button>}
          {tender.projectId && <button type="button" className="font-semibold text-cyan-700 hover:underline" onClick={() => navigate(`/projects?project=${tender.projectId}`)} data-tender-project>{t("Project")} {tender.projectCode}</button>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {won && sales.canCreate && <button type="button" className={SMALL} disabled={busy || reading || !!units} onClick={quote} data-tender-make-quotation>{t(tender.quotationNumber ? "Make another quotation" : "Make a quotation")}</button>}
        {won && canUpdate && !tender.projectId && !project && mayMake !== false && !otherCurrency && <button type="button" className={SMALL} disabled={busy} onClick={startProject} data-tender-start-project>{t("Make a project")}</button>}
        {won && canUpdate && !tender.projectId && <button type="button" className={SMALL} disabled={busy} onClick={onChange} data-tender-change-award>{t("Change the award")}</button>}
        {canUpdate && !tender.projectId && <button type="button" className={SMALL} disabled={busy} onClick={takeBack} data-tender-take-back>{t("Take the result back")}</button>}
        {won && mayMake === false && <span className="text-xs text-slate-500">{t("Only a finance admin can make the project; ask one to open this tender.")}</span>}
        {won && otherCurrency && !tender.projectId && <span className="text-xs text-slate-500">{t("Projects are kept in {currency}; this tender is in {other}, so make a quotation.", { currency: companyCurrency(), other: tender.currencyCode ?? "" })}</span>}
      </div>
      {won && units && <AwardUnits rows={units.rows} currency={units.contract.currency ?? companyCurrency()} onChange={(rows) => setUnits({ ...units, rows })}
        onGo={() => openQuotation(units.contract, units.rows)} onClose={() => setUnits(null)} />}
      {project && (
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4" data-tender-project-form>
          {field("Project code", <input className={INPUT} maxLength={12} value={project.code} onChange={(e) => setProject({ ...project, code: e.target.value.toUpperCase() })} data-tender-project-code />)}
          {field("Project name", <input className={INPUT} maxLength={150} value={project.name} onChange={(e) => setProject({ ...project, name: e.target.value })} />)}
          {field("Starts", <input type="date" className={INPUT} value={project.startDate} onChange={(e) => setProject({ ...project, startDate: e.target.value })} />)}
          {field("Ends", <input type="date" className={INPUT} value={project.endDate} onChange={(e) => setProject({ ...project, endDate: e.target.value })} />)}
          <p className="text-xs text-slate-500 sm:col-span-3">{t("It gets the awarded value as its contract, the priced BOQ to claim from, and the bid's costs as its budget.")}</p>
          <div className="flex gap-2">
            <button type="button" className={PRIMARY} disabled={busy || !project.code.trim()} onClick={makeProject} data-tender-make-project>{t("Make the project")}</button>
            <button type="button" className={BUTTON} onClick={() => setProject(null)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
