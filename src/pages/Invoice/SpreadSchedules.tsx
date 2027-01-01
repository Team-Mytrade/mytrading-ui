import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowPathIcon, CheckCircleIcon, PauseIcon, PencilSquareIcon, PlayIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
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

interface Schedule {
  id: number;
  name: string;
  description?: string | null;
  totalAmount: number;
  months: number;
  startDate: string;
  debitAccountId: number;
  creditAccountId: number;
  costCentreId?: number | null;
  branchId?: number | null;
  status: "ACTIVE" | "PAUSED" | "DONE";
  periodsPosted: number;
  amountPosted: number;
  nextDate?: string | null;
  lastEntryNumber?: string | null;
  lastError?: string | null;
}

const API = `${INVOICE_API}/journal-entries/schedules`;
const STATUS_TONES: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PAUSED: "bg-amber-50 text-amber-700 border-amber-200",
  DONE: "bg-gray-100 text-gray-500 border-gray-200",
};

const emptyForm = () => ({
  name: "", description: "", totalAmount: "", months: "12", startDate: todayInput(), debitAccountId: "", creditAccountId: "",
  costCentreId: "", branchId: "",
});

// The same split as the server's: the total ÷ months rounded (3 decimals only when the total has them), the last the rest
const splitOf = (total: number, months: number) => {
  if (!(total > 0) || !(months >= 1)) return null;
  const decimals = Math.round(total * 1000) % 10 !== 0 ? 3 : 2;
  const factor = 10 ** decimals;
  const each = Math.round((total / months) * factor) / factor;
  const last = Math.round((total - each * (months - 1)) * factor) / factor;
  return { each, last };
};

/**
 * Spread schedules (FIN-2 step 2), the third tab of Journal Entries: an amount spread over months, one entry a month
 * from the debit account to the credit account. A prepaid cost (rent expense ← prepaid rent), an accrual (bonus
 * expense → accrued bonus) or deferred income (deferred income → revenue). The last month takes the rounding.
 */
const SpreadSchedules: React.FC<{ accounts: GeneralAccount[]; centres: CostCentre[]; onPosted: () => void }> = ({ accounts, centres, onPosted }) => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const { branches } = useMyBranches();
  const [listError, setListError] = useState<unknown>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Schedule | null>(null);
  const [finishing, setFinishing] = useState<Schedule | null>(null);

  const fetchAll = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const { data } = await axios.get<Schedule[]>(API);
      setSchedules(Array.isArray(data) ? data : []);
    } catch (err) {
      setListError(err);
      ToasterService.error(apiError(err, "Could not load the spread schedules"));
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

  const accountOptions = useMemo(() => {
    const used = new Set([form.debitAccountId, form.creditAccountId]);
    return accounts
      .filter((a) => (a.isActive !== false && a.allowTransactions !== false) || used.has(String(a.id)))
      .map((a) => ({ id: String(a.id), name: accountLabel(a) }));
  }, [accounts, form.debitAccountId, form.creditAccountId]);

  const centreOptions = useMemo(
    () => centres.filter((c) => c.active || String(c.id) === form.costCentreId).map((c) => ({ id: String(c.id), name: costCentreLabel(c) })),
    [centres, form.costCentreId]
  );

  // A cost centre goes on whichever side is an income or expense account
  const takesCentre = [form.debitAccountId, form.creditAccountId].some((id) => {
    const type = accounts.find((a) => String(a.id) === id)?.accountType;
    return type === "INCOME" || type === "EXPENSE";
  });

  // Once a month is in the books, only the name and description can change
  const started = !!editing && editing.periodsPosted > 0;
  const split = splitOf(Number(form.totalAmount), Number(form.months));

  const openForm = (schedule?: Schedule) => {
    setEditing(schedule ?? null);
    setForm(schedule ? {
      name: schedule.name,
      description: schedule.description ?? "",
      totalAmount: String(schedule.totalAmount),
      months: String(schedule.months),
      startDate: schedule.startDate,
      debitAccountId: String(schedule.debitAccountId),
      creditAccountId: String(schedule.creditAccountId),
      costCentreId: schedule.costCentreId != null ? String(schedule.costCentreId) : "",
      branchId: schedule.branchId != null ? String(schedule.branchId) : "",
    } : emptyForm());
    setShowForm(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return ToasterService.error(t("Name the schedule"));
    if (!split) return ToasterService.error(t("Enter the amount and the number of months"));
    if (!form.debitAccountId || !form.creditAccountId) return ToasterService.error(t("Choose the account debited and the account credited each month"));
    if (form.debitAccountId === form.creditAccountId) return ToasterService.error(t("The debit and credit accounts must differ"));
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      totalAmount: Number(form.totalAmount),
      months: Number(form.months),
      startDate: form.startDate,
      debitAccountId: Number(form.debitAccountId),
      creditAccountId: Number(form.creditAccountId),
      costCentreId: form.costCentreId && takesCentre ? Number(form.costCentreId) : null,
      branchId: form.branchId ? Number(form.branchId) : null,
    };
    setBusy(true);
    try {
      if (editing) await axios.put(`${API}/${editing.id}`, body);
      else await axios.post(API, body);
      ToasterService.success(t(editing ? "Schedule saved" : "Schedule set up"),
        editing ? undefined : t("The first month is posted on {date}.", { date: dateLabel(form.startDate) }));
      setShowForm(false);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save the schedule"));
    } finally {
      setBusy(false);
    }
  };

  const act = async (schedule: Schedule, action: "pause" | "resume") => {
    try {
      await axios.post(`${API}/${schedule.id}/${action}`);
      ToasterService.success(`${schedule.name}: ${t(action === "pause" ? "paused" : "resumed")}`);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not change the schedule"));
    }
  };

  const finish = async () => {
    if (!finishing) return;
    try {
      const { data } = await axios.post<Schedule>(`${API}/${finishing.id}/finish`);
      ToasterService.success(t("{name}: the rest is posted", { name: finishing.name }), data.lastEntryNumber ?? undefined);
      setFinishing(null);
      await fetchAll();
      onPosted();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not post the rest"));
    }
  };

  const runNow = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<{ posted: string[]; failed: string[] }>(`${API}/run`);
      if (data.posted.length === 0 && data.failed.length === 0) ToasterService.success(t("Nothing is due"));
      if (data.posted.length) ToasterService.success(t("{n} entr(y/ies) posted", { n: data.posted.length }), data.posted.join(", "));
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
      ToasterService.success(t("Schedule deleted; the entries it posted stay"));
      setDeleting(null);
      await fetchAll();
    } catch (err) {
      ToasterService.error(apiError(err, "Could not delete the schedule"));
    }
  };

  const columns: ColumnDef<Schedule>[] = [
    {
      key: "name", label: "Name", sortable: true,
      render: (row) => (
        <span className="text-sm">
          <span className="font-medium text-slate-800">{row.name}</span>
          <span className="block text-xs text-slate-400">{accountName(row.debitAccountId)} ← {accountName(row.creditAccountId)}</span>
        </span>
      ),
    },
    {
      key: "totalAmount", label: "Amount", sortable: true, headerClassName: "text-right", className: "text-right",
      render: (row) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{money(row.totalAmount)}</span>
          <span className="block text-xs text-slate-400">{t("over {n} month(s)", { n: row.months })}</span>
        </span>
      ),
    },
    {
      key: "amountPosted", label: "Posted so far", sortable: true,
      render: (row) => (
        <span className="text-sm text-slate-600">
          {row.periodsPosted}/{row.months} · {money(row.amountPosted)}
          <span className="block text-xs text-slate-400">{t("Left")}: {money(Number(row.totalAmount) - Number(row.amountPosted))}</span>
          {row.lastError && <span className="block max-w-[220px] truncate text-xs text-red-600" title={row.lastError}>{row.lastError}</span>}
        </span>
      ),
    },
    {
      key: "nextDate", label: "Next entry", sortable: true,
      render: (row) => (
        <span className="text-sm text-slate-600">
          {row.status === "DONE" ? "—" : dateLabel(row.nextDate)}
          {row.branchId != null && branches.length > 0 && <span className="block text-xs text-slate-400">{branchLabel(branches, row.branchId)}</span>}
        </span>
      ),
    },
    {
      key: "status", label: "Status", sortable: true,
      render: (row) => (
        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONES[row.status] ?? ""}`}>
          {t(row.status === "ACTIVE" ? "Active" : row.status === "PAUSED" ? "Paused" : "Complete")}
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
          {canCreate && row.status !== "DONE" && (
            <button type="button" onClick={() => setFinishing(row)} className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600"
              title={t("Post the rest now")} aria-label={t("Post the rest now")}><CheckCircleIcon className="h-4 w-4" /></button>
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
          {t("Spread a prepaid cost, an accrual or income received in advance over months: one entry a month (checked every hour), the last month taking the rounding. Missed months are caught up.")}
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
              <PlusIcon className="h-4 w-4" /> {t("New spread schedule")}
            </button>
          )}
        </div>
      </div>

      <ReusableTable
        data={schedules}
        loadError={listError}
        onRetry={fetchAll}
        columns={columns}
        pageSize={10}
        searchable
        searchPlaceholder={t("Search spread schedules…")}
        searchFields={["name", "description"]}
        loading={loading}
        emptyState={<p className="py-8 text-center text-sm text-gray-500">{t("No spread schedules yet")}</p>}
      />

      <PaginatedPopup
        isOpen={showForm}
        title={editing ? `${t("Edit")} ${editing.name}` : t("New spread schedule")}
        subtitle={t(started ? "Months are already posted: only the name and description can change." : "Each month: debit the first account, credit the second.")}
        onClose={() => setShowForm(false)}
        maxWidthClassName="max-w-3xl"
        content={
          <form onSubmit={save} className="flex flex-col">
            <div className="max-h-[65dvh] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <FloatingInput label={t("Name (e.g. Warehouse rent 2027)")} name="name" required value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                <FloatingInput label={t("Entry description (blank: the name)")} name="description" value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                <FloatingInput label={t("Amount to spread")} name="totalAmount" type="number" required disabled={started} value={form.totalAmount}
                  onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))} />
                <FloatingInput label={t("Over how many months")} name="months" type="number" required disabled={started} value={form.months}
                  onChange={(e) => setForm((f) => ({ ...f, months: e.target.value }))} />
                <FloatingSelect1 label={t("Each month debit (e.g. rent expense)")} name="debitAccountId" value={form.debitAccountId}
                  options={accountOptions} disabled={started}
                  onChange={(e) => setForm((f) => ({ ...f, debitAccountId: e.target.value }))} />
                <FloatingSelect1 label={t("Each month credit (e.g. prepaid rent)")} name="creditAccountId" value={form.creditAccountId}
                  options={accountOptions} disabled={started}
                  onChange={(e) => setForm((f) => ({ ...f, creditAccountId: e.target.value }))} />
                <FloatingInput label={t("First month on")} name="startDate" type="date" required disabled={started} value={form.startDate}
                  onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
                {takesCentre ? (
                  <FloatingSelect1 label={t("Cost centre")} name="costCentreId" value={form.costCentreId} options={centreOptions} disabled={started}
                    onChange={(e) => setForm((f) => ({ ...f, costCentreId: e.target.value }))} />
                ) : <span />}
                {branches.length > 0 && (
                  <FloatingSelect1 label={t("Branch")} name="branchId" value={form.branchId} disabled={started}
                    options={[{ id: "", name: t(editing ? "Keep its branch" : "My default branch") },
                      ...branches.filter((b) => b.active || String(b.id) === form.branchId).map((b) => ({ id: String(b.id), name: `${b.code} · ${b.name}` }))]}
                    includeEmptyOption={false}
                    onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))} />
                )}
              </div>
              {split && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {Number(form.months) > 1 && split.last !== split.each
                    ? t("{n} entries of {each}, the last {last}.", { n: Number(form.months) - 1, each: money(split.each), last: money(split.last) })
                    : t("{n} entries of {each}.", { n: Number(form.months), each: money(split.each) })}
                </p>
              )}
            </div>
            <DialogFooter onCancel={() => setShowForm(false)} submitLabel={editing ? "Save" : "Set up"} busy={busy} />
          </form>
        }
      />

      <ConfirmDialog
        isOpen={Boolean(finishing)}
        title={t("Post the rest now")}
        message={finishing ? t("Post the {amount} left of {name} in one entry today and end the schedule?", {
          amount: money(Number(finishing.totalAmount) - Number(finishing.amountPosted)), name: finishing.name }) : ""}
        confirmLabel={t("Post the rest")}
        onConfirm={finish}
        onCancel={() => setFinishing(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        title={t("Delete spread schedule")}
        message={`${t("Delete")} ${deleting?.name ?? ""}? ${t("Nothing more is posted from it; the entries it posted stay, and what's left stays in its account.")}`}
        confirmLabel={t("Delete")}
        variant="danger"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default SpreadSchedules;
