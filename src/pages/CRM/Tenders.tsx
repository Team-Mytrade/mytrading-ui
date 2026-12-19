import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "./crmShared";
import { useMyUsername } from "./crmOwnership";
import {
  BUTTON, CLOSED, DaysLeft, INPUT, Modal, PRIMARY, StatusPill, TENDERS_API, TenderDetail, TenderDraft, TenderEditor, TenderView, amount,
  blankTender, bodyOfTender, errorOf,
} from "./tenderShared";

// CRM → Tenders (backlog 8.7.3 step 1): public and private tenders the company bids for, each on a deal. Deadlines are
// reminded to the deal's owner 7 and 2 days before, on the day, and once after if not submitted.

type Filter = "WORKING" | "SUBMITTED" | "AWARDED" | "CLOSED" | "ALL";
const FILTERS: [Filter, string][] = [["WORKING", "Being worked on"], ["SUBMITTED", "Submitted"], ["AWARDED", "Won"], ["CLOSED", "Lost, no bid, cancelled"], ["ALL", "All"]];
const inFilter = (f: Filter, s: string) =>
  f === "ALL" || (f === "WORKING" ? s === "IDENTIFIED" || s === "PREPARING" : f === "CLOSED" ? CLOSED.includes(s) && s !== "AWARDED" : s === f);

/** The checklist new tenders start with (CRM admins change it). */
function TemplateEditor({ onClose }: { onClose: () => void }) {
  const [lines, setLines] = useState<string[] | null>(null);
  const [custom, setCustom] = useState(false);
  const [canChange, setCanChange] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    axios.get<{ lines: string[]; custom: boolean; canChange: boolean }>(`${TENDERS_API}/checklist-template`)
      .then((r) => { setLines(r.data.lines ?? []); setCustom(!!r.data.custom); setCanChange(!!r.data.canChange); })
      .catch((err) => ToasterService.error(t(apiError(err, "The checklist could not be loaded"))));
  }, []);
  const save = async (next: string[]) => {
    try {
      setSaving(true);
      const r = await axios.put<{ lines: string[]; custom: boolean }>(`${TENDERS_API}/checklist-template`, { lines: next });
      setLines(r.data.lines);
      setCustom(r.data.custom);
      ToasterService.success(t("Checklist saved"));
      onClose();
    } catch (err) {
      ToasterService.error(t(errorOf(apiError(err, "The checklist could not be saved")).text));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={t("Checklist for new tenders")} onClose={onClose}
      footer={canChange ? <>
        {custom && <button type="button" className={BUTTON} disabled={saving} onClick={() => save([])} data-template-reset>{t("Back to the standard list")}</button>}
        <button type="button" className={BUTTON} onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY} disabled={saving || !lines} onClick={() => lines && save(lines)} data-template-save>{t(saving ? "Saving…" : "Save")}</button>
      </> : <button type="button" className={BUTTON} onClick={onClose}>{t("Close")}</button>}>
      <p className="text-xs text-slate-500">{t("Every new tender starts with these lines. Each tender's own list can then be changed on its page.")}</p>
      {lines?.map((line, i) => (
        <div key={i} className="flex items-center gap-2" data-template-line>
          <input aria-label={t("Checklist line")} className={INPUT} maxLength={200} value={line} disabled={!canChange}
            onChange={(e) => setLines(lines.map((x, j) => (j === i ? e.target.value : x)))} />
          {canChange && (
            <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      {canChange && lines && lines.length < 50 && (
        <button type="button" className="h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"
          onClick={() => setLines([...lines, ""])} data-template-add>{t("Add a line")}</button>
      )}
      {!canChange && <p className="text-xs text-slate-500">{t("Only CRM admins can change this list.")}</p>}
    </Modal>
  );
}

export default function Tenders() {
  const navigate = useNavigate();
  const me = useMyUsername();
  const [tenders, setTenders] = useState<TenderView[]>([]);
  const [canCreate, setCanCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("WORKING");
  const [draft, setDraft] = useState<TenderDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [template, setTemplate] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get<{ tenders: TenderView[]; canCreate: boolean }>(TENDERS_API);
      setTenders(res.data.tenders ?? []);
      setCanCreate(!!res.data.canCreate);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The tenders could not be loaded")));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!draft) return;
    try {
      setSaving(true);
      setError(null);
      const res = await axios.post<TenderDetail>(TENDERS_API, bodyOfTender(draft));
      ToasterService.success(t("Tender added"));
      setDraft(null);
      navigate(`/tenders/${res.data.tender.id}`);
    } catch (err) {
      const e = errorOf(apiError(err, "The tender could not be saved"));
      setError(e);
      ToasterService.error(t(e.text));
    } finally {
      setSaving(false);
    }
  };

  const shown = useMemo(() => tenders.filter((x) => inFilter(filter, x.status)), [tenders, filter]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([f]) => [f, tenders.filter((x) => inFilter(f, x.status)).length])), [tenders]);
  const soon = tenders.filter((x) => x.daysLeft != null && x.daysLeft <= 7).length;

  const columns: ColumnDef<TenderView>[] = [
    { key: "tenderNumber", label: t("Tender"), sortable: true, render: (r) => <span className="text-sm"><span className="font-semibold text-slate-900 dark:text-white">{r.tenderNumber}</span>{r.clientReference && <span className="block text-xs text-slate-500">{r.clientReference}</span>}</span> },
    { key: "title", label: t("Title"), sortable: true, render: (r) => <span className="text-sm text-slate-800 dark:text-gray-100">{r.title}</span> },
    { key: "client", label: t("Client"), sortable: true },
    { key: "submissionDue", label: t("Deadline"), sortable: true, render: (r) => <span className="inline-flex flex-col gap-0.5 text-sm">{formatDateTime(r.submissionDue)}<DaysLeft days={r.daysLeft} /></span> },
    { key: "status", label: t("Status"), sortable: true, render: (r) => <StatusPill status={r.status} /> },
    { key: "checklistOpen", label: t("Checklist"), sortable: true, render: (r) => (r.checklistTotal === 0 ? "—"
      : <span className={`text-sm ${r.checklistOpen > 0 && r.daysLeft != null ? "text-amber-700" : "text-slate-600 dark:text-gray-300"}`}>{t("{done} of {all} done", { done: String(r.checklistTotal - r.checklistOpen), all: String(r.checklistTotal) })}</span>) },
    { key: "bidAmount", label: t("Our price"), sortable: true, sortValueGetter: (r) => Number(r.bidAmount ?? r.estimatedValue ?? 0),
      render: (r) => (r.bidAmount != null ? amount(r.bidAmount, r.currencyCode) : r.estimatedValue != null ? <span className="text-xs text-slate-500">{t("Estimate")} {amount(r.estimatedValue, r.currencyCode)}</span> : "—") },
    { key: "ownerName", label: t("Owner"), sortable: true, render: (r) => r.ownerName || r.owner || "—" },
  ];

  return (
    <>
      <PageMeta title={t("Tenders")} description="Tenders the company bids for, with deadlines, checklists and competitors" />
      <PageBreadcrumb pageTitle="Tenders" />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1" role="tablist">
            {FILTERS.map(([f, label]) => (
              <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} data-tender-filter={f}
                className={`h-8 rounded-lg px-3 text-xs font-medium ${filter === f ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`}>
                {t(label)} ({counts[f] ?? 0})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {soon > 0 && <span className="text-xs font-semibold text-amber-700" data-tender-soon>{t(soon === 1 ? "1 deadline within 7 days" : "{count} deadlines within 7 days", { count: String(soon) })}</span>}
            <button type="button" className="h-9 rounded-lg px-3 text-sm font-medium text-cyan-700 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-gray-800" onClick={() => setTemplate(true)} data-tender-template>
              {t("Checklist for new tenders")}
            </button>
            {canCreate && <AddButton label={t("New tender")} onClick={() => { setError(null); setDraft(blankTender(me)); }} />}
          </div>
        </div>
        <ReusableTable data={shown} columns={columns} pageSize={15} defaultSortKey="submissionDue" defaultSortOrder={filter === "WORKING" ? "asc" : "desc"} loading={loading}
          searchFields={["tenderNumber", "title", "client", "clientReference", "issuedBy"]} onRowClick={(r) => navigate(`/tenders/${r.id}`)}
          emptyState={<div className="py-12 text-center text-sm text-slate-500">{t(filter === "WORKING" ? "No tenders being worked on. Add one when you hear of a tender." : "No tenders here.")}</div>} />
        <p className="text-xs text-slate-500">
          {t("Each tender sits on a deal, which follows it: found is prospecting, preparing is qualified, submitted is negotiation, then won or lost. The deal's owner is reminded of the deadline 7 and 2 days before and on the day.")}
        </p>
      </div>
      {draft && <TenderEditor draft={draft} saving={saving} error={error} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />}
      {template && <TemplateEditor onClose={() => setTemplate(false)} />}
    </>
  );
}
