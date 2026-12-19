import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link, useParams } from "react-router-dom";
import { TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { formatDate, formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "./crmShared";
import { useCrmSettings } from "./crmOwnership";
import {
  BUTTON, CLOSED, ChecklistLine, Competitor, DaysLeft, INPUT, LABEL, Modal, PRIMARY, StatusPill, TENDERS_API, TenderDetail, TenderDraft, TenderEditor,
  amount, bodyOfTender, draftOfTender, errorOf, messageOf,
} from "./tenderShared";

// CRM → Tenders → one tender (backlog 8.7.3 step 1): its details, what is left to do before submitting, the other
// bidders, and the moves: submitted (with our price), won, lost (why, and who won), no bid, cancelled, opened again.

// What the button to each status says, by where the tender is now
const moveLabel = (from: string, to: string) => {
  if (CLOSED.includes(from)) return from === "NO_BID" ? "Bid after all" : "Open again";
  switch (to) {
    case "PREPARING": return "Start preparing";
    case "SUBMITTED": return "Mark submitted";
    case "AWARDED": return "Mark won";
    case "LOST": return "Mark lost";
    case "NO_BID": return "Don't bid";
    default: return "Client cancelled";
  }
};
const MOVE_TITLE: Record<string, string> = {
  SUBMITTED: "Mark the tender submitted", AWARDED: "Mark the tender won", LOST: "Mark the tender lost", NO_BID: "Decide not to bid", CANCELLED: "The client cancelled the tender",
};
const CHECK_STATES: Record<string, string> = { OPEN: "To do", DONE: "Done", NOT_NEEDED: "Not needed" };

interface MoveDraft { to: string; bidAmount: string; reason: string; note: string; winnerName: string; winnerAmount: string; resultOn: string }

function MoveDialog({ detail, draft, reasons, names, busy, onChange, onCancel, onSave }: {
  detail: TenderDetail; draft: MoveDraft; reasons: string[]; names: string[]; busy: boolean; onChange: (d: MoveDraft) => void; onCancel: () => void; onSave: () => void;
}) {
  const set = (p: Partial<MoveDraft>) => onChange({ ...draft, ...p });
  const open = detail.checklist.filter((c) => c.state === "OPEN");
  const v = detail.tender;
  const needsReason = ["LOST", "NO_BID", "CANCELLED"].includes(draft.to);
  return (
    <Modal title={t(MOVE_TITLE[draft.to] ?? moveLabel(v.status, draft.to))} onClose={onCancel}
      footer={<>
        <button type="button" className={BUTTON} onClick={onCancel}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY} disabled={busy || (draft.to === "SUBMITTED" && open.length > 0 && !CLOSED.includes(v.status))} onClick={onSave} data-move-save>{t(busy ? "Saving…" : "Save")}</button>
      </>}>
      {draft.to === "SUBMITTED" && !CLOSED.includes(v.status) && (
        <>
          {open.length > 0 && (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200" data-move-open>
              <p className="font-semibold">{t("Finish the checklist first, or mark lines not needed:")}</p>
              <ul className="mt-1 list-disc ps-5">{open.map((c) => <li key={c.id ?? c.title}>{c.title}</li>)}</ul>
            </div>
          )}
          <label className="block">
            <span className={LABEL}>{t("Our price")}{v.currencyCode ? ` (${v.currencyCode})` : ""}</span>
            <input type="number" min={0} step="0.01" className={INPUT} value={draft.bidAmount} onChange={(e) => set({ bidAmount: e.target.value })} data-move-price />
            <p className="mt-1 text-xs text-slate-500">{t("The deal moves to negotiation at this value.")}</p>
          </label>
        </>
      )}
      {draft.to === "AWARDED" && <p className="text-sm text-slate-600 dark:text-gray-300">{t("The deal is marked won. Make the quotation or order from the deal as usual.")}</p>}
      {needsReason && (
        <label className="block">
          <span className={LABEL}>{t("Why")}</span>
          <select className={INPUT} value={draft.reason} onChange={(e) => set({ reason: e.target.value })} data-move-reason>
            <option value="">{t("Choose…")}</option>
            {reasons.map((r) => <option key={r} value={r}>{t(r)}</option>)}
          </select>
        </label>
      )}
      {draft.to === "LOST" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={LABEL}>{t("Who won it")}</span>
            <input className={INPUT} maxLength={150} list="tender-competitor-names" value={draft.winnerName} onChange={(e) => set({ winnerName: e.target.value })} data-move-winner />
            <datalist id="tender-competitor-names">{[...detail.competitors.map((c) => c.name), ...names].filter((n, i, a) => a.indexOf(n) === i).map((n) => <option key={n} value={n} />)}</datalist>
          </label>
          <label className="block">
            <span className={LABEL}>{t("Their price")}</span>
            <input type="number" min={0} step="0.01" className={INPUT} value={draft.winnerAmount} onChange={(e) => set({ winnerAmount: e.target.value })} />
          </label>
        </div>
      )}
      {["AWARDED", "LOST", "CANCELLED"].includes(draft.to) && (
        <label className="block">
          <span className={LABEL}>{t("Decided on")}</span>
          <input type="date" className={INPUT} value={draft.resultOn} onChange={(e) => set({ resultOn: e.target.value })} />
        </label>
      )}
      {needsReason && (
        <label className="block">
          <span className={LABEL}>{t("Note")}</span>
          <textarea className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white" rows={2} maxLength={500}
            value={draft.note} onChange={(e) => set({ note: e.target.value })} />
        </label>
      )}
      {CLOSED.includes(v.status) && <p className="text-sm text-slate-600 dark:text-gray-300">{t("The tender and its deal open again. The result recorded is cleared.")}</p>}
    </Modal>
  );
}

export default function TenderPage() {
  const { id } = useParams<{ id: string }>();
  const { users } = useUserDirectory();
  const { settings } = useCrmSettings();
  const [detail, setDetail] = useState<TenderDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const [checklist, setChecklist] = useState<ChecklistLine[]>([]);
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [dirty, setDirty] = useState<{ checklist: boolean; competitors: boolean }>({ checklist: false, competitors: false });
  const [move, setMove] = useState<MoveDraft | null>(null);
  const [draft, setDraft] = useState<TenderDraft | null>(null);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const show = useCallback((d: TenderDetail) => {
    setDetail(d);
    setChecklist(d.checklist);
    setCompetitors(d.competitors);
    setDirty({ checklist: false, competitors: false });
  }, []);
  useEffect(() => {
    axios.get<TenderDetail>(`${TENDERS_API}/${id}`).then((r) => show(r.data)).catch((err) => {
      if (err?.response?.status === 404) setMissing(true);
      else ToasterService.error(t(apiError(err, "The tender could not be opened")));
    });
    axios.get<string[]>(`${TENDERS_API}/competitor-names`).then((r) => setNames(Array.isArray(r.data) ? r.data : [])).catch(() => undefined);
  }, [id, show]);

  const send = async (call: () => Promise<{ data: TenderDetail }>, ok: string, failed: string, after?: () => void) => {
    try {
      setBusy(true);
      const res = await call();
      show(res.data);
      ToasterService.success(t(ok));
      after?.();
    } catch (err) {
      ToasterService.error(t(messageOf(apiError(err, failed))));
    } finally {
      setBusy(false);
    }
  };

  if (missing) {
    return (
      <>
        <PageBreadcrumb pageTitle="Tender" />
        <p className="py-12 text-center text-sm text-slate-500">{t("This tender isn't there, or you can't see its deal.")} <Link to="/tenders" className="font-medium text-cyan-700 hover:underline">{t("All tenders")}</Link></p>
      </>
    );
  }
  if (!detail) return <p className="py-12 text-center text-sm text-slate-500">{t("Loading…")}</p>;

  const v = detail.tender;
  const closed = CLOSED.includes(v.status);
  const canChange = detail.canChange;
  const row = (name: string, value?: React.ReactNode) => (
    <div><dt className="text-xs text-slate-500">{t(name)}</dt><dd className="text-sm text-gray-800 dark:text-gray-100">{value || "—"}</dd></div>
  );
  const startMove = (to: string) => setMove({
    to, bidAmount: v.bidAmount != null ? String(v.bidAmount) : v.estimatedValue != null ? String(v.estimatedValue) : "", reason: "", note: "",
    winnerName: "", winnerAmount: "", resultOn: new Date().toISOString().slice(0, 10),
  });
  const saveMove = () => move && send(() => axios.post<TenderDetail>(`${TENDERS_API}/${v.id}/status`, {
    status: move.to, bidAmount: move.bidAmount === "" ? null : Number(move.bidAmount), reason: move.reason || null, note: move.note || null,
    winnerName: move.winnerName || null, winnerAmount: move.winnerAmount === "" ? null : Number(move.winnerAmount), resultOn: move.resultOn || null,
  }), "Tender updated", "The tender could not be updated", () => setMove(null));
  const saveDetails = async () => {
    if (!draft) return;
    try {
      setBusy(true);
      setError(null);
      const res = await axios.put<TenderDetail>(`${TENDERS_API}/${v.id}`, bodyOfTender(draft));
      show(res.data);
      setDraft(null);
      ToasterService.success(t("Tender saved"));
    } catch (err) {
      const e = errorOf(apiError(err, "The tender could not be saved"));
      setError(e);
      ToasterService.error(t(e.text));
    } finally {
      setBusy(false);
    }
  };
  const setLine = (i: number, p: Partial<ChecklistLine>) => { setChecklist(checklist.map((x, j) => (j === i ? { ...x, ...p } : x))); setDirty({ ...dirty, checklist: true }); };
  const setRival = (i: number, p: Partial<Competitor>) => { setCompetitors(competitors.map((x, j) => (j === i ? { ...x, ...p } : x))); setDirty({ ...dirty, competitors: true }); };
  const editChecklist = canChange && !closed;
  const bondNote = v.bondAmount == null && v.bondPercent != null ? t("{percent} % of {of}", { percent: String(v.bondPercent), of: t(v.bidAmount != null ? "our price" : "the client's estimate") }) : "";

  return (
    <>
      <PageMeta title={`${v.tenderNumber} · ${v.title}`} description="A tender: details, checklist and competitors" />
      <PageBreadcrumb pageTitle="Tender" />
      <div className="space-y-4" data-tender-page>
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="min-w-0">
            <p className="text-xs text-slate-500"><Link to="/tenders" className="hover:underline">{t("Tenders")}</Link> · {v.tenderNumber}{v.clientReference ? ` · ${v.clientReference}` : ""}</p>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white" data-tender-title>{v.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2"><StatusPill status={v.status} /><DaysLeft days={v.daysLeft} />{v.client && <span className="text-sm text-slate-600 dark:text-gray-300">{v.client}</span>}</div>
          </div>
          {canChange && (
            <div className="flex flex-wrap gap-2" data-tender-moves>
              {v.moves.map((to) => (
                <button key={to} type="button" disabled={busy} data-move={to} onClick={() => startMove(to)}
                  className={to === "SUBMITTED" || to === "AWARDED" ? PRIMARY : BUTTON}>{t(moveLabel(v.status, to))}</button>
              ))}
              <button type="button" className={BUTTON} onClick={() => { setError(null); setDraft(draftOfTender(v)); }} data-tender-edit>{t("Edit")}</button>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {row("Deal", <Link to={`/opportunities?editId=${v.dealId}`} className="text-cyan-700 hover:underline" data-tender-deal-link>{v.dealName || `#${v.dealId}`}</Link>)}
            {row("Owner", v.ownerName || v.owner)}
            {row("Issued by", v.issuedBy)}
            {row("Location", v.location)}
            {row("Submission deadline", formatDateTime(v.submissionDue))}
            {row("Issued on", v.issuedOn ? formatDate(v.issuedOn) : null)}
            {row("Site visit", v.siteVisitAt ? formatDateTime(v.siteVisitAt) : null)}
            {row("Questions by", v.queriesDue ? formatDate(v.queriesDue) : null)}
            {row("Client's estimate", v.estimatedValue != null ? amount(v.estimatedValue, v.currencyCode) : null)}
            {row("Our price", v.bidAmount != null ? amount(v.bidAmount, v.currencyCode) : null)}
            {row("Bid bond", v.bondDue != null ? <span data-tender-bond>{amount(v.bondDue, v.currencyCode)}{bondNote && <span className="block text-xs text-slate-500">{bondNote}</span>}</span> : null)}
            {row("Bid valid for", v.bidValidityDays != null ? t("{count} days", { count: String(v.bidValidityDays) }) : null)}
            {v.submittedAt && row("Submitted", t("{date} by {who}", { date: formatDateTime(v.submittedAt), who: v.submittedBy ?? "—" }))}
            {v.resultOn && row("Decided on", formatDate(v.resultOn))}
            {v.outcomeReason && row("Why", <span data-tender-reason>{t(v.outcomeReason)}{v.outcomeNote && <span className="block text-xs text-slate-500">{v.outcomeNote}</span>}</span>)}
            {v.winnerName && row("Who won it", `${v.winnerName}${v.winnerAmount != null ? ` · ${amount(v.winnerAmount, v.currencyCode)}` : ""}`)}
          </dl>
          {v.notes && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-200">{v.notes}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]" data-tender-checklist>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t("Checklist")} <span className="font-normal text-slate-500">({t("{done} of {all} done", { done: String(v.checklistTotal - v.checklistOpen), all: String(v.checklistTotal) })})</span></h2>
              {editChecklist && dirty.checklist && (
                <button type="button" className={PRIMARY} disabled={busy} data-checklist-save
                  onClick={() => send(() => axios.put<TenderDetail>(`${TENDERS_API}/${v.id}/checklist`, checklist.map((c) => ({ id: c.id ?? null, title: c.title, assignee: c.assignee || null, dueOn: c.dueOn || null, state: c.state }))),
                    "Checklist saved", "The checklist could not be saved")}>{t("Save checklist")}</button>
              )}
            </div>
            {!closed && <p className="mb-2 text-xs text-slate-500">{t("Every line must be done or not needed before the tender can be marked submitted.")}</p>}
            {checklist.length === 0 && <p className="text-sm text-slate-500">{t("No lines.")}</p>}
            <div className="space-y-2">
              {checklist.map((c, i) => (
                <div key={c.id ?? `n${i}`} className="flex flex-wrap items-center gap-2 border-b border-gray-100 pb-2 dark:border-gray-800" data-checklist-line={c.state}>
                  <input aria-label={t("Checklist line")} className={`${INPUT} min-w-[12rem] flex-1 ${c.state !== "OPEN" ? "text-slate-500 line-through" : ""}`} maxLength={200} value={c.title}
                    disabled={!editChecklist} onChange={(e) => setLine(i, { title: e.target.value })} />
                  <select aria-label={t("Who")} className={`${INPUT} w-36`} value={c.assignee ?? ""} disabled={!editChecklist} onChange={(e) => setLine(i, { assignee: e.target.value })}>
                    <option value="">{t("Nobody yet")}</option>
                    {userOptions(users, c.assignee ?? "").map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                  </select>
                  <input type="date" aria-label={t("Due")} className={`${INPUT} w-36 ${c.overdue ? "border-rose-400 text-rose-700" : ""}`} value={c.dueOn ?? ""} disabled={!editChecklist}
                    onChange={(e) => setLine(i, { dueOn: e.target.value })} />
                  <select aria-label={t("State")} className={`${INPUT} w-32`} value={c.state} disabled={!editChecklist} onChange={(e) => setLine(i, { state: e.target.value })} data-checklist-state>
                    {Object.entries(CHECK_STATES).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
                  </select>
                  {editChecklist && (
                    <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => { setChecklist(checklist.filter((_, j) => j !== i)); setDirty({ ...dirty, checklist: true }); }}>
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  )}
                  {c.doneBy && c.state !== "OPEN" && <span className="w-full text-xs text-slate-500">{t("{date} by {who}", { date: formatDateTime(c.doneAt), who: c.doneBy })}</span>}
                </div>
              ))}
            </div>
            {editChecklist && checklist.length < 50 && (
              <button type="button" className="mt-2 h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200" data-checklist-add
                onClick={() => { setChecklist([...checklist, { title: "", state: "OPEN" }]); setDirty({ ...dirty, checklist: true }); }}>{t("Add a line")}</button>
            )}
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]" data-tender-competitors>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t("Other bidders")} <span className="font-normal text-slate-500">({competitors.length})</span></h2>
              {canChange && dirty.competitors && (
                <button type="button" className={PRIMARY} disabled={busy} data-competitors-save
                  onClick={() => send(() => axios.put<TenderDetail>(`${TENDERS_API}/${v.id}/competitors`, competitors.map((c) => ({ id: c.id ?? null, name: c.name, bidAmount: c.bidAmount ?? null, note: c.note || null }))),
                    "Bidders saved", "The bidders could not be saved")}>{t("Save bidders")}</button>
              )}
            </div>
            <p className="mb-2 text-xs text-slate-500">{t("Who else bid, and at what price once the bids are opened. The Tender win-loss report adds them up by competitor.")}</p>
            <datalist id="tender-rival-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
            {competitors.length === 0 && <p className="text-sm text-slate-500">{t("None yet.")}</p>}
            <div className="space-y-2">
              {competitors.map((c, i) => (
                <div key={c.id ?? `n${i}`} className="flex flex-wrap items-center gap-2 border-b border-gray-100 pb-2 dark:border-gray-800" data-competitor={c.winner ? "winner" : "other"}>
                  <input aria-label={t("Competitor")} list="tender-rival-names" className={`${INPUT} min-w-[10rem] flex-1`} maxLength={150} value={c.name} disabled={!canChange}
                    onChange={(e) => setRival(i, { name: e.target.value })} />
                  <input type="number" min={0} step="0.01" aria-label={t("Their price")} placeholder={t("Their price")} className={`${INPUT} w-36`} value={c.bidAmount ?? ""} disabled={!canChange}
                    onChange={(e) => setRival(i, { bidAmount: e.target.value === "" ? null : Number(e.target.value), differencePercent: null })} />
                  {c.winner && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">{t("Won it")}</span>}
                  {c.differencePercent != null && (
                    <span className={`text-xs font-medium ${c.differencePercent < 0 ? "text-rose-600" : "text-emerald-700"}`} data-competitor-difference={c.differencePercent}
                      title={t("Their price against ours")}>
                      {c.differencePercent < 0 ? t("{percent} % cheaper", { percent: String(Math.abs(c.differencePercent)) }) : t("{percent} % dearer", { percent: String(c.differencePercent) })}
                    </span>
                  )}
                  {canChange && (
                    <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => { setCompetitors(competitors.filter((_, j) => j !== i)); setDirty({ ...dirty, competitors: true }); }}>
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  )}
                  <input aria-label={t("Note")} placeholder={t("Note")} className={`${INPUT} w-full`} maxLength={300} value={c.note ?? ""} disabled={!canChange} onChange={(e) => setRival(i, { note: e.target.value })} />
                </div>
              ))}
            </div>
            {canChange && competitors.length < 30 && (
              <button type="button" className="mt-2 h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200" data-competitor-add
                onClick={() => { setCompetitors([...competitors, { name: "" }]); setDirty({ ...dirty, competitors: true }); }}>{t("Add a bidder")}</button>
            )}
          </section>
        </div>
      </div>
      {move && <MoveDialog detail={detail} draft={move} reasons={settings.lostReasons} names={names} busy={busy} onChange={setMove} onCancel={() => setMove(null)} onSave={saveMove} />}
      {draft && <TenderEditor draft={draft} saving={busy} error={error} onChange={setDraft} onCancel={() => setDraft(null)} onSave={saveDetails} />}
    </>
  );
}
