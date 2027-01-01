import { useEffect, useState } from "react";
import axios from "axios";
import { TrashIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { fieldErrorOf } from "./crmShared";
import { SLA_API } from "./ticketSla";

// CRM Settings → Service levels (backlog 8.6.4 step 1): hours to the first answer and to resolving, per ticket priority
// and, if wanted, per category. CRM admins.

const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800 outline-none focus:border-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const WORDS: Record<string, string> = {
  LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent",
  COMPLAINT: "Complaint", REPAIR: "Repair", INSTALLATION: "Installation", MAINTENANCE: "Maintenance", QUESTION: "Question", RETURN: "Return", OTHER: "Other",
};

interface Row { priority: string; category: string; responseHours: string; resolveHours: string; pauseWhileWaiting: boolean }
interface Policy { priority: string; category?: string | null; responseHours: number; resolveHours: number; pauseWhileWaiting: boolean }
interface Policies { policies: Policy[]; canChange: boolean; priorities: string[]; categories: string[] }

const rowOf = (p: Policy): Row => ({ priority: p.priority, category: p.category ?? "", responseHours: String(p.responseHours),
  resolveHours: String(p.resolveHours), pauseWhileWaiting: p.pauseWhileWaiting });
// A suggestion to start from
const STARTER: Row[] = [
  { priority: "URGENT", category: "", responseHours: "1", resolveHours: "8", pauseWhileWaiting: true },
  { priority: "HIGH", category: "", responseHours: "4", resolveHours: "24", pauseWhileWaiting: true },
  { priority: "MEDIUM", category: "", responseHours: "8", resolveHours: "72", pauseWhileWaiting: true },
  { priority: "LOW", category: "", responseHours: "24", resolveHours: "120", pauseWhileWaiting: true },
];

export default function CrmSla() {
  const [data, setData] = useState<Policies | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  const show = (p: Policies) => {
    setData(p);
    setRows(p.policies.map(rowOf));
  };
  useEffect(() => {
    axios.get<Policies>(SLA_API).then((res) => res.data && show(res.data)).catch(() => undefined);
  }, []);
  if (!data) return null;

  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = async () => {
    try {
      setBusy(true);
      const res = await axios.put<Policies>(SLA_API, rows.map((r) => ({
        priority: r.priority, category: r.category || null, responseHours: Number(r.responseHours) || null,
        resolveHours: Number(r.resolveHours) || null, pauseWhileWaiting: r.pauseWhileWaiting,
      })));
      show(res.data);
      ToasterService.success(t(rows.length ? "Service levels saved" : "Service levels turned off"));
    } catch (err) {
      const message = apiError(err, "The service levels could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  const changed = JSON.stringify(rows) !== JSON.stringify(data.policies.map(rowOf));

  return (
    <section data-sla-settings className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Service levels")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("How soon a ticket gets its first answer and is resolved, by priority. A category can have its own. The person working on a ticket is alerted when time runs short, and the CRM admins too when it runs out. With none, tickets have no service level.")}
      </p>
      {rows.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start text-xs text-slate-500">
                <th className="pb-1 pe-2 text-start font-semibold">{t("Priority")}</th>
                <th className="pb-1 pe-2 text-start font-semibold">{t("Category")}</th>
                <th className="pb-1 pe-2 text-start font-semibold">{t("First answer (hours)")}</th>
                <th className="pb-1 pe-2 text-start font-semibold">{t("Resolved (hours)")}</th>
                <th className="pb-1 pe-2 text-start font-semibold">{t("Stop while waiting on the customer")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} data-sla-row>
                  <td className="py-1 pe-2">
                    <select aria-label={t("Priority")} className={`w-28 ${INPUT}`} value={r.priority} disabled={!data.canChange} onChange={(e) => set(i, { priority: e.target.value })}>
                      {data.priorities.map((p) => <option key={p} value={p}>{t(WORDS[p] ?? p)}</option>)}
                    </select>
                  </td>
                  <td className="py-1 pe-2">
                    <select aria-label={t("Category")} className={`w-36 ${INPUT}`} value={r.category} disabled={!data.canChange} onChange={(e) => set(i, { category: e.target.value })}>
                      <option value="">{t("Any category")}</option>
                      {data.categories.map((c) => <option key={c} value={c}>{t(WORDS[c] ?? c)}</option>)}
                    </select>
                  </td>
                  <td className="py-1 pe-2">
                    <input aria-label={t("First answer (hours)")} type="number" min={1} className={`w-24 ${INPUT}`} value={r.responseHours} disabled={!data.canChange}
                      onChange={(e) => set(i, { responseHours: e.target.value })} />
                  </td>
                  <td className="py-1 pe-2">
                    <input aria-label={t("Resolved (hours)")} type="number" min={1} className={`w-24 ${INPUT}`} value={r.resolveHours} disabled={!data.canChange}
                      onChange={(e) => set(i, { resolveHours: e.target.value })} />
                  </td>
                  <td className="py-1 pe-2 text-center">
                    <input aria-label={t("Stop while waiting on the customer")} type="checkbox" checked={r.pauseWhileWaiting} disabled={!data.canChange}
                      onChange={(e) => set(i, { pauseWhileWaiting: e.target.checked })} />
                  </td>
                  <td className="py-1">
                    {data.canChange && (
                      <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.canChange && (
        <div className="mt-3 flex flex-wrap gap-2">
          {rows.length === 0 ? (
            <button type="button" onClick={() => setRows(STARTER)} data-sla-start
              className="h-9 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">
              {t("Start with suggested levels")}
            </button>
          ) : (
            <button type="button" onClick={() => setRows([...rows, { priority: "HIGH", category: "REPAIR", responseHours: "2", resolveHours: "24", pauseWhileWaiting: true }])}
              className="h-9 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">
              {t("Add a level")}
            </button>
          )}
          <button type="button" disabled={busy || !changed} onClick={save} data-sla-save
            className="h-9 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
            {t(busy ? "Saving…" : "Save")}
          </button>
        </div>
      )}
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {t("Hours are calendar hours from when the ticket is opened. The first comment, answer or status change is the first answer.")}
      </p>
    </section>
  );
}
