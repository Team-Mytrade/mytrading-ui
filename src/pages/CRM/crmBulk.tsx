import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { userOptions, useUserDirectory } from "../../access/useUserDirectory";
import { CrmMergeDialog, MERGE_MAX } from "./crmMerge";
import { useCrmSettings } from "./crmOwnership";
import { DEAL_STAGE_OPTIONS, LEAD_STATUS_OPTIONS, OPEN_DEAL_STATUS_OPTIONS, apiError, fieldErrorOf } from "./crmShared";

// The same change to many leads or deals, or many customers into a segment (backlog 8.4.6 / X6). The server treats each
// record by the rules of a single change and skips the ones it refuses, with the reason.

/** How many records one change takes (the server's limit too). */
export const BULK_MAX = 100;

export interface BulkRow {
  id: number;
  name: string;
  /** A won deal: said before deleting, since it counts as a sale in the reports. */
  won?: boolean;
}

interface Result {
  changed: number;
  unchanged: number;
  skipped: { id: number; reason: string }[];
}

type Action = "owner" | "assign" | "merge" | "status" | "stage" | "delete" | "segment";

const INPUT =
  "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};

// Above the table's full screen (100), under the toasts and confirmations
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="crm-bulk-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="crm-bulk-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}>
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/** Which records it will change: the first few by name, and how many more. */
function Names({ rows }: { rows: BulkRow[] }) {
  return (
    <p className="text-xs text-slate-500 dark:text-gray-400">
      {rows.slice(0, 5).map((row) => row.name).join(", ")}
      {rows.length > 5 ? ` ${t("and {count} more", { count: String(rows.length - 5) })}` : ""}
    </p>
  );
}

/** Sends the change and says what came of it; the records that were skipped stay selected. */
function useBulk(rows: BulkRow[], onDone: (keep: number[]) => void) {
  const [saving, setSaving] = useState(false);
  const [skipped, setSkipped] = useState<{ name: string; reason: string }[] | null>(null);
  const run = async (send: () => Promise<{ data: Result }>, close: () => void) => {
    try {
      setSaving(true);
      const { data } = await send();
      close();
      const done = t("{count} changed", { count: String(data.changed) })
        + (data.unchanged > 0 ? `, ${t("{count} already so", { count: String(data.unchanged) })}` : "");
      if (data.skipped.length > 0) {
        // Named before the list is read again: a deleted record is gone from it by then
        const names = new Map(rows.map((row) => [row.id, row.name]));
        setSkipped(data.skipped.map((s) => ({ name: names.get(s.id) ?? `#${s.id}`, reason: s.reason })));
        ToasterService.warning(`${done}, ${t("{count} skipped", { count: String(data.skipped.length) })}`);
      } else {
        ToasterService.success(done);
      }
      onDone(data.skipped.map((s) => s.id));
    } catch (err) {
      // No answer: some may have changed, so the list is read again and the selection kept
      ToasterService.error(messageOf(err, "The change could not be completed. Check the list: some records may have changed."));
      onDone(rows.map((row) => row.id));
    } finally {
      setSaving(false);
    }
  };
  const report = skipped && (
    <Dialog title={t("Not changed")} onClose={() => setSkipped(null)}>
      <ul className="space-y-2">
        {skipped.map((s, i) => (
          <li key={i} className="rounded-lg border border-slate-200 px-3 py-2 dark:border-[#333]">
            <p className="text-sm font-medium text-slate-800 dark:text-gray-100">{s.name}</p>
            <p className="text-xs text-slate-500 dark:text-gray-400">{t(s.reason)}</p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">{t("They are still selected.")}</p>
    </Dialog>
  );
  return { saving, run, report };
}

function Bar({ count, onClear, children }: { count: number; onClear: () => void; children: React.ReactNode }) {
  return (
    <div className="my-1 flex flex-wrap items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 dark:border-cyan-900 dark:bg-cyan-950/30" data-crm-bulk>
      <span className="text-sm font-semibold text-cyan-900 dark:text-cyan-100">{t("{count} selected", { count: String(count) })}</span>
      {count >= BULK_MAX && <span className="text-xs text-cyan-800 dark:text-cyan-200">{t("({count} is the most at once)", { count: String(BULK_MAX) })}</span>}
      <div className="flex flex-wrap gap-2">{children}</div>
      <button type="button" onClick={onClear} className="ms-auto text-xs font-semibold text-cyan-800 hover:underline dark:text-cyan-200">
        {t("Clear selection")}
      </button>
    </div>
  );
}

const BUTTON = "h-8 rounded-lg border border-cyan-300 bg-white px-3 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-transparent dark:text-cyan-100";

function Footer({ saving, disabled, danger, label, onCancel, onOk }: {
  saving: boolean; disabled?: boolean; danger?: boolean; label: string; onCancel: () => void; onOk: () => void;
}) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button type="button" onClick={onCancel} disabled={saving} className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">
        {t("Cancel")}
      </button>
      <button type="button" onClick={onOk} disabled={saving || disabled}
        className={`h-9 rounded-lg px-4 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-cyan-600 hover:bg-cyan-700"}`}>
        {saving ? t("Saving…") : label}
      </button>
    </div>
  );
}

/** What can be done with the selected leads or deals, by the person's rights on the page. */
export function CrmBulkBar({ kind, rows, onClear, onDone }: {
  kind: "lead" | "deal"; rows: BulkRow[]; onClear: () => void; onDone: (keep: number[]) => void;
}) {
  const { canUpdate, canDelete } = usePermissions();
  const { users } = useUserDirectory();
  const { settings } = useCrmSettings();
  const [action, setAction] = useState<Action | null>(null);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const { saving, run, report } = useBulk(rows, onDone);
  const api = `/v1/api/crm/${kind}s`;
  const ids = rows.map((row) => row.id);
  const won = rows.filter((row) => row.won).length;
  const close = () => setAction(null);
  const open = (next: Action, first = "") => {
    setValue(first);
    setReason("");
    setAction(next);
  };
  const lost = value === "LOST" || value === "DISQUALIFIED";
  const choices = action === "stage"
    ? DEAL_STAGE_OPTIONS.filter((o) => o.id !== "WON")
    : kind === "lead" ? LEAD_STATUS_OPTIONS : OPEN_DEAL_STATUS_OPTIONS;
  const change = () => run(() => axios.put<Result>(`${api}/bulk`, {
    ids,
    action: action?.toUpperCase(),
    owner: action === "owner" ? value || null : null,
    status: action === "status" ? value : null,
    stage: action === "stage" ? value : null,
    lostReason: lost ? reason : null,
  }), close);

  return (
    <>
      {rows.length > 0 && (canUpdate || canDelete) && (
        <Bar count={rows.length} onClear={onClear}>
          {canUpdate && <button type="button" className={BUTTON} onClick={() => open("owner")}>{t("Give to…")}</button>}
          {canUpdate && kind === "lead" && settings.canChange && <button type="button" className={BUTTON} onClick={() => open("assign")}>{t("Assign by rules…")}</button>}
          {canUpdate && kind === "deal" && <button type="button" className={BUTTON} onClick={() => open("stage")}>{t("Move to stage…")}</button>}
          {canUpdate && <button type="button" className={BUTTON} onClick={() => open("status")}>{t("Change status…")}</button>}
          {canUpdate && canDelete && kind === "lead" && rows.length > 1 && rows.length <= MERGE_MAX && (
            <button type="button" className={BUTTON} onClick={() => open("merge")}>{t("Merge…")}</button>
          )}
          {canDelete && (
            <button type="button" onClick={() => open("delete")}
              className="h-8 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-transparent dark:text-red-300">
              {t("Delete")}
            </button>
          )}
        </Bar>
      )}
      {action === "owner" && (
        <Dialog title={t("Give {count} to…", { count: String(rows.length) })} onClose={close}>
          <Names rows={rows} />
          <label className="block">
            <span className={LABEL}>{t("Owner")}</span>
            <select className={INPUT} value={value} onChange={(e) => setValue(e.target.value)}>
              {userOptions(users).map((o) => <option key={o.id} value={o.id}>{o.id ? o.name : t(o.name)}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500">{t("The new owner gets one bell alert for all of them.")}</p>
          <Footer saving={saving} label={t("Give {count}", { count: String(rows.length) })} onCancel={close} onOk={change} />
        </Dialog>
      )}
      {action === "merge" && (
        <CrmMergeDialog kind="leads" ids={ids} onClose={close} onDone={() => {
          close();
          onDone([]);
        }} />
      )}
      {action === "assign" && (
        <Dialog title={t("Assign {count} by the rules?", { count: String(rows.length) })} onClose={close}>
          <Names rows={rows} />
          <p className="text-sm text-slate-700 dark:text-gray-200">
            {t("Unassigned leads go to people by the rules in CRM → Lead Assignment. Those that have an owner are skipped. Each new owner gets a bell alert.")}
          </p>
          <Footer saving={saving} label={t("Assign {count}", { count: String(rows.length) })} onCancel={close} onOk={change} />
        </Dialog>
      )}
      {(action === "status" || action === "stage") && (
        <Dialog title={t(action === "stage" ? "Move {count} to a stage" : "Change the status of {count}", { count: String(rows.length) })} onClose={close}>
          <Names rows={rows} />
          <label className="block">
            <span className={LABEL}>{t(action === "stage" ? "Stage" : "Status")}</span>
            <select className={INPUT} value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">{t("Choose…")}</option>
              {choices.map((o) => <option key={o.id} value={o.id}>{t(String(o.name))}</option>)}
            </select>
          </label>
          {lost && (
            <label className="block">
              <span className={LABEL}>{t("Lost reason")} *</span>
              <select className={INPUT} value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">{t("Choose…")}</option>
                {settings.lostReasons.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          )}
          <p className="text-xs text-slate-500">
            {t(kind === "lead" ? "Leads that are already customers are skipped."
              : action === "stage" ? "Won and lost deals are skipped, and so is a deal whose customer's credit needs a look. Deals are marked won one at a time."
                : "Won and lost deals are skipped. A cancelled deal gives back any stock held for it.")}
          </p>
          <Footer saving={saving} disabled={!value || (lost && !reason)} label={t("Change {count}", { count: String(rows.length) })} onCancel={close} onOk={change} />
        </Dialog>
      )}
      {action === "delete" && (
        <Dialog title={t("Delete {count}?", { count: String(rows.length) })} onClose={close}>
          <Names rows={rows} />
          {won > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">{t("{count} of them are won: deleting them takes them out of your sales reports.", { count: String(won) })}</p>}
          <p className="text-sm text-slate-700 dark:text-gray-200">{t("This cannot be undone. Records with documents, notes or other work are skipped.")}</p>
          <Footer danger saving={saving} label={t("Delete {count}", { count: String(rows.length) })} onCancel={close}
            onOk={() => run(() => axios.post<Result>(`${api}/bulk-delete`, { ids }), close)} />
        </Dialog>
      )}
      {report}
    </>
  );
}

/** Puts the selected customers into a segment. */
export function SegmentBulkBar({ rows, onClear, onDone }: { rows: BulkRow[]; onClear: () => void; onDone: (keep: number[]) => void }) {
  const { canCreate } = usePermissions("CRM");
  const [asking, setAsking] = useState(false);
  const [segments, setSegments] = useState<{ id: number; name: string; active?: boolean }[] | null>(null);
  const [segment, setSegment] = useState("");
  const { saving, run, report } = useBulk(rows, onDone);
  useEffect(() => {
    if (!asking) return;
    setSegment("");
    axios.get("/v1/api/crm/segments")
      .then((res) => setSegments(Array.isArray(res.data) ? res.data : []))
      .catch((err) => {
        setSegments([]);
        ToasterService.error(apiError(err, "Failed to load segments"));
      });
  }, [asking]);
  const close = () => setAsking(false);

  return (
    <>
      {rows.length > 0 && canCreate && (
        <Bar count={rows.length} onClear={onClear}>
          <button type="button" className={BUTTON} onClick={() => setAsking(true)}>{t("Add to segment…")}</button>
        </Bar>
      )}
      {asking && (
        <Dialog title={t("Add {count} to a segment", { count: String(rows.length) })} onClose={close}>
          <Names rows={rows} />
          <label className="block">
            <span className={LABEL}>{t("Segment")}</span>
            <select className={INPUT} value={segment} onChange={(e) => setSegment(e.target.value)} disabled={segments === null}>
              <option value="">{segments === null ? t("Loading…") : t("Choose…")}</option>
              {(segments ?? []).filter((s) => s.active !== false).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500">{t("Inactive customers are skipped.")}</p>
          <Footer saving={saving} disabled={!segment} label={t("Add {count}", { count: String(rows.length) })} onCancel={close}
            onOk={() => run(() => axios.post<Result>(`/v1/api/crm/segments/${segment}/customers/bulk`, { ids: rows.map((row) => row.id) }), close)} />
        </Dialog>
      )}
      {report}
    </>
  );
}
