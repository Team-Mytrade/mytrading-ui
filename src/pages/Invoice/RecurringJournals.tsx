import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowPathIcon, PauseIcon, PencilSquareIcon, PlayIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { CostCentre, GeneralAccount, INVOICE_API, accountLabel, apiError, costCentreLabel, dateLabel, money, todayInput } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { branchLabel, useMyBranches } from "../../company/branchesApi";
import { t } from "../../i18n/i18n";

interface TemplateLine {
  generalAccountId: number;
  debit: number;
  credit: number;
  narration?: string | null;
  costCentreId?: number | null;
}

interface Template {
  id: number;
  name: string;
  description?: string | null;
  frequency: string;
  startDate: string;
  endDate?: string | null;
  nextDate?: string | null;
  status: "ACTIVE" | "PAUSED" | "ENDED";
  branchId?: number | null;
  reverseNextDay: boolean;
  entriesMade: number;
  lastEntryNumber?: string | null;
  lastError?: string | null;
  lines: TemplateLine[];
}

const API = `${INVOICE_API}/journal-entries/recurring`;
const FREQUENCIES = [
  { id: "MONTHLY", name: "Monthly" },
  { id: "QUARTERLY", name: "Quarterly" },
  { id: "HALF_YEARLY", name: "Half-yearly" },
  { id: "YEARLY", name: "Yearly" },
];
const STATUS_TONES: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PAUSED: "bg-amber-50 text-amber-700 border-amber-200",
  ENDED: "bg-gray-100 text-gray-500 border-gray-200",
};

type LineForm = { generalAccountId: string; debit: string; credit: string; narration: string; costCentreId: string };
const blankLine = (): LineForm => ({ generalAccountId: "", debit: "", credit: "", narration: "", costCentreId: "" });
const emptyForm = () => ({
  name: "", description: "", frequency: "MONTHLY", startDate: todayInput(), endDate: "", branchId: "", reverseNextDay: false,
  lines: [blankLine(), blankLine()],
});

// Amounts compared in fils / paise so 0.1 + 0.2 balances against 0.3
const cents = (value: string | number) => Math.round(Number(value || 0) * 100);
const totalOf = (template: Template) => template.lines.reduce((sum, line) => sum + Number(line.debit || 0), 0);

/**
 * Recurring journals (FIN-2), the second tab of Journal Entries: the same entry posted every month, quarter, half year
 * or year (rent or salary accruals, a monthly provision). Each entry is an ordinary journal entry; "reverse the next
 * day" makes each one reverse itself, as accruals do. Posted on the next date by a job that runs every hour.
 */
const RecurringJournals: React.FC<{ accounts: GeneralAccount[]; centres: CostCentre[]; onPosted: () => void }> = ({ accounts, centres, onPosted }) => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const { branches } = useMyBranches();
  const [listError, setListError] = useState<unknown>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Template | null>(null);

  const fetchAll = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const { data } = await axios.get<Template[]>(API);
      setTemplates(Array.isArray(data) ? data : []);
    } catch (err) {
      setListError(err);
      ToasterService.error(apiError(err, "Could not load the recurring journals"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const accountName = (id: number) => {
    const account = accounts.find((a) => a.id === id);
    return account ? accountLabel(account) : `#${id}`;
  };

  // Only active accounts that accept postings, plus whatever an edited template already uses
  const accountOptions = useMemo(() => {
    const used = new Set(form.lines.map((line) => line.generalAccountId));
    return accounts
      .filter((a) => (a.isActive !== false && a.allowTransactions !== false) || used.has(String(a.id)))
      .map((a) => ({ id: String(a.id), name: accountLabel(a) }));
  }, [accounts, form.lines]);

  const centreOptions = useMemo(() => {
    const used = new Set(form.lines.map((line) => line.costCentreId));
    return centres.filter((c) => c.active || used.has(String(c.id))).map((c) => ({ id: String(c.id), name: costCentreLabel(c) }));
  }, [centres, form.lines]);

  const takesCentre = (accountId: string) => {
    const type = accounts.find((a) => String(a.id) === accountId)?.accountType;
    return type === "INCOME" || type === "EXPENSE";
  };

  const totals = useMemo(() => {
    const debit = form.lines.reduce((sum, line) => sum + cents(line.debit), 0);
    const credit = form.lines.reduce((sum, line) => sum + cents(line.credit), 0);
    return { debit: debit / 100, credit: credit / 100, difference: (debit - credit) / 100 };
  }, [form.lines]);

  const openForm = (template?: Template) => {
    setEditing(template ?? null);
    setForm(template ? {
      name: template.name,
      description: template.description ?? "",
      frequency: template.frequency,
      startDate: template.startDate,
      endDate: template.endDate ?? "",
      branchId: template.branchId != null ? String(template.branchId) : "",
      reverseNextDay: template.reverseNextDay,
      lines: template.lines.map((l) => ({
        generalAccountId: String(l.generalAccountId),
        debit: Number(l.debit) ? String(l.debit) : "",
        credit: Number(l.credit) ? String(l.credit) : "",
        narration: l.narration ?? "",
        costCentreId: l.costCentreId != null ? String(l.costCentreId) : "",
      })),
    } : emptyForm());
    setShowForm(true);
  };

  const setLine = (index: number, patch: Partial<LineForm>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)) }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return ToasterService.error(t("Name the recurring journal"));
    const filled = form.lines.filter((line) => line.generalAccountId || Number(line.debit) || Number(line.credit));
    if (filled.length < 2) return ToasterService.error(t("An entry needs at least two lines: one debit and one credit"));
    const problem = filled.findIndex((line) => !line.generalAccountId || (Number(line.debit) > 0) === (Number(line.credit) > 0));
    if (problem >= 0) return ToasterService.error(t("Line {n}: choose the account and enter either a debit or a credit", { n: problem + 1 }));
    if (totals.difference !== 0) return ToasterService.error(t("Debits and credits differ by {amount}", { amount: money(Math.abs(totals.difference)) }));
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      frequency: form.frequency,
      startDate: form.startDate,
      endDate: form.endDate || null,
      branchId: form.branchId ? Number(form.branchId) : null,
      reverseNextDay: form.reverseNextDay,
      lines: filled.map((line) => ({
        generalAccountId: Number(line.generalAccountId),
        debit: Number(line.debit) || 0,
        credit: Number(line.credit) || 0,
        narration: line.narration.trim() || null,
        costCentreId: line.costCentreId && takesCentre(line.generalAccountId) ? Number(line.costCentreId) : null,
      })),
    };
    setBusy(true);
    try {
      if (editing) await axios.put(`${API}/${editing.id}`, body);
      else await axios.post(API, body);
      ToasterService.success(t(editing ? "Recurring journal saved" : "Recurring journal set up"),
        editing ? undefined : t("The first entry is posted on {date}.", { date: dateLabel(form.startDate) }));
      setShowForm(false);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save the recurring journal"));
    } finally {
      setBusy(false);
    }
  };

  const act = async (template: Template, action: "pause" | "resume") => {
    try {
      await axios.post(`${API}/${template.id}/${action}`);
      ToasterService.success(`${template.name}: ${t(action === "pause" ? "paused" : "resumed")}`);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not change the recurring journal"));
    }
  };

  const runNow = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<{ posted: string[]; reversed: string[]; failed: string[] }>(`${API}/run`);
      const done = [...data.posted, ...data.reversed];
      if (done.length === 0 && data.failed.length === 0) ToasterService.success(t("Nothing is due"));
      if (data.posted.length) ToasterService.success(t("{n} entr(y/ies) posted", { n: data.posted.length }), data.posted.join(", "));
      if (data.reversed.length) ToasterService.success(t("{n} reversal(s) posted", { n: data.reversed.length }), data.reversed.join(", "));
      if (data.failed.length) ToasterService.error(t("Some couldn't be posted"), data.failed.join("; "));
      await fetchAll();
      onPosted();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not post the due entries"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await axios.delete(`${API}/${deleting.id}`);
      ToasterService.success(t("Recurring journal deleted; the entries it posted stay"));
      setDeleting(null);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not delete the recurring journal"));
    }
  };

  const columns: ColumnDef<Template>[] = [
    {
      key: "name", label: "Name", sortable: true,
      render: (row) => (
        <span className="text-sm">
          <span className="font-medium text-slate-800">{row.name}</span>
          <span className="block text-xs text-slate-400">
            {row.lines.map((line) => accountName(line.generalAccountId)).slice(0, 3).join(", ")}{row.lines.length > 3 ? "…" : ""}
          </span>
        </span>
      ),
    },
    {
      key: "frequency", label: "Every", sortable: true,
      render: (row) => (
        <span className="text-sm text-slate-600">
          {t(FREQUENCIES.find((f) => f.id === row.frequency)?.name ?? row.frequency)}
          {row.reverseNextDay && <span className="block text-xs text-slate-400">{t("Reverses the next day")}</span>}
        </span>
      ),
    },
    { key: "amount", label: "Amount", headerClassName: "text-right", className: "text-right", sortValueGetter: totalOf,
      render: (row) => <span className="text-sm font-semibold text-slate-900">{money(totalOf(row))}</span> },
    {
      key: "nextDate", label: "Next entry", sortable: true,
      render: (row) => (
        <span className="text-sm text-slate-600">
          {row.status === "ENDED" ? "—" : dateLabel(row.nextDate)}
          <span className="block text-xs text-slate-400">
            {row.endDate ? `${t("until")} ${dateLabel(row.endDate)}` : ""}
            {row.branchId != null && branches.length > 0 ? `${row.endDate ? " · " : ""}${branchLabel(branches, row.branchId)}` : ""}
          </span>
        </span>
      ),
    },
    {
      key: "lastEntryNumber", label: "Posted so far",
      render: (row) => (
        <span className="text-sm text-slate-600">
          {row.entriesMade} {row.lastEntryNumber ? `· ${row.lastEntryNumber}` : ""}
          {row.lastError && <span className="block max-w-[220px] truncate text-xs text-red-600" title={row.lastError}>{row.lastError}</span>}
        </span>
      ),
    },
    {
      key: "status", label: "Status", sortable: true,
      render: (row) => (
        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONES[row.status] ?? ""}`}>
          {t(row.status === "ACTIVE" ? "Active" : row.status === "PAUSED" ? "Paused" : "Ended")}
        </span>
      ),
    },
    {
      key: "actions", label: "Actions", headerClassName: "text-right", className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-0.5">
          {canUpdate && row.status === "ACTIVE" && (
            <button type="button" onClick={() => void act(row, "pause")} className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600"
              title={t("Pause")} aria-label={t("Pause")}><PauseIcon className="h-4 w-4" /></button>
          )}
          {canUpdate && row.status === "PAUSED" && (
            <button type="button" onClick={() => void act(row, "resume")} className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
              title={t("Resume")} aria-label={t("Resume")}><PlayIcon className="h-4 w-4" /></button>
          )}
          {canUpdate && (
            <button type="button" onClick={() => openForm(row)} className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600"
              title={t("Edit")} aria-label={t("Edit")}><PencilSquareIcon className="h-4 w-4" /></button>
          )}
          {canDelete && (
            <button type="button" onClick={() => setDeleting(row)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
              title={t("Delete")} aria-label={t("Delete")}><TrashIcon className="h-4 w-4" /></button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-slate-500">
          {t("Each one posts its entry on its next date (checked every hour); missed periods are caught up. An entry can reverse itself the next day, as accruals do. Each entry is an ordinary journal entry.")}
        </p>
        <div className="flex gap-2">
          {canCreate && (
            <button type="button" onClick={() => void runNow()} disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
              <ArrowPathIcon className="h-4 w-4" /> {t("Post due entries now")}
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={() => openForm()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 text-sm font-medium text-white hover:bg-cyan-700">
              <PlusIcon className="h-4 w-4" /> {t("New recurring journal")}
            </button>
          )}
        </div>
      </div>

      <ReusableTable
        data={templates}
        loadError={listError}
        onRetry={fetchAll}
        columns={columns}
        pageSize={10}
        searchable
        searchPlaceholder={t("Search recurring journals…")}
        searchFields={["name", "description"]}
        loading={loading}
        emptyState={<p className="py-8 text-center text-sm text-gray-500">{t("No recurring journals yet")}</p>}
      />

      <PaginatedPopup
        isOpen={showForm}
        title={editing ? `${t("Edit")} ${editing.name}` : t("New recurring journal")}
        subtitle={t("Entries already posted stay as they are; a new start date restarts the schedule.")}
        onClose={() => setShowForm(false)}
        maxWidthClassName="max-w-4xl"
        content={
          <form onSubmit={save} className="flex flex-col">
            <div className="max-h-[65dvh] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <FloatingInput label={t("Name (e.g. Office rent accrual)")} name="name" required value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                <FloatingInput label={t("Entry description (blank: the name)")} name="description" value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                <FloatingSelect1 label={t("Every")} name="frequency" value={form.frequency} options={FREQUENCIES} includeEmptyOption={false}
                  onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))} />
                {branches.length > 0 ? (
                  <FloatingSelect1 label={t("Branch")} name="branchId" value={form.branchId}
                    options={[{ id: "", name: t(editing ? "Keep its branch" : "My default branch") },
                      ...branches.filter((b) => b.active || String(b.id) === form.branchId).map((b) => ({ id: String(b.id), name: `${b.code} · ${b.name}` }))]}
                    includeEmptyOption={false}
                    onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))} />
                ) : <span />}
                <FloatingInput label={t("First entry on")} name="startDate" type="date" required value={form.startDate}
                  onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
                <FloatingInput label={t("Last entry by (optional)")} name="endDate" type="date" value={form.endDate}
                  onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.reverseNextDay} onChange={(e) => setForm((f) => ({ ...f, reverseNextDay: e.target.checked }))} />
                {t("Reverse each entry the next day (an accrual: the real bill is booked when it comes)")}
              </label>

              <div className="space-y-2">
                {form.lines.map((line, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border border-slate-100 p-2 sm:grid-cols-[2fr_1fr_1fr_1.5fr_1.5fr_auto] sm:border-0 sm:p-0">
                    <FloatingSelect1 label={t("Account")} name={`account_${index}`} value={line.generalAccountId} options={accountOptions}
                      onChange={(e) => setLine(index, { generalAccountId: e.target.value })} />
                    <FloatingInput label={t("Debit")} name={`debit_${index}`} type="number" value={line.debit}
                      onChange={(e) => setLine(index, { debit: e.target.value, credit: e.target.value ? "" : line.credit })} />
                    <FloatingInput label={t("Credit")} name={`credit_${index}`} type="number" value={line.credit}
                      onChange={(e) => setLine(index, { credit: e.target.value, debit: e.target.value ? "" : line.debit })} />
                    <FloatingInput label={t("Narration")} name={`narration_${index}`} value={line.narration}
                      onChange={(e) => setLine(index, { narration: e.target.value })} />
                    {takesCentre(line.generalAccountId) ? (
                      <FloatingSelect1 label={t("Cost centre")} name={`centre_${index}`} value={line.costCentreId} options={centreOptions}
                        onChange={(e) => setLine(index, { costCentreId: e.target.value })} />
                    ) : <span />}
                    <button type="button" disabled={form.lines.length <= 2}
                      onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((_, i) => i !== index) }))}
                      className="self-center rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30" title={t("Remove line")}>
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <button type="button" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, blankLine()] }))}
                    className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline">
                    <PlusIcon className="h-3.5 w-3.5" /> {t("Add line")}
                  </button>
                  <span className={`text-sm font-medium ${totals.difference === 0 ? "text-emerald-700" : "text-amber-700"}`}>
                    {t("Debit")} {money(totals.debit)} · {t("Credit")} {money(totals.credit)}
                    {totals.difference !== 0 && ` · ${t("off by")} ${money(Math.abs(totals.difference))}`}
                  </span>
                </div>
              </div>
            </div>
            <DialogFooter onCancel={() => setShowForm(false)} submitLabel={editing ? "Save" : "Set up"} busy={busy} />
          </form>
        }
      />

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        title={t("Delete recurring journal")}
        message={`${t("Delete")} ${deleting?.name ?? ""}? ${t("No more entries are posted from it; the ones it posted stay.")}`}
        confirmLabel={t("Delete")}
        variant="danger"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default RecurringJournals;
