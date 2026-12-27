import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { LockClosedIcon, LockOpenIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../../context/AuthContext";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE } from "./hrmsUi";
import { t } from "../../i18n/i18n";
import { askConfirm, askText } from "../../Services/dialogs";

// A paid month and whether a Super Admin closed it (GET /v1/api/payroll/month-close)
export interface PayrollMonth {
  month: string;
  runs: number;
  employees: number;
  awaitingApproval: boolean;
  status: "OPEN" | "CLOSED";
  closedBy?: string | null;
  closedAt?: string | null;
  reopenedBy?: string | null;
  reopenedAt?: string | null;
  reopenReason?: string | null;
}

const API = "/v1/api/payroll/month-close";

/** Why a button is off in a closed month (the server refuses it anyway). */
export const closedMonthNote = (month: string) =>
  `${t("Payroll for")} ${month} ${t("is closed by a Super Admin; only a Super Admin can reopen it (Month close).")}`;

/** The paid months and which are closed; {@link isClosed} answers for one month. Loads only when {@code enabled}. */
export const usePayrollMonths = (enabled: boolean) => {
  const [months, setMonths] = useState<PayrollMonth[] | null>(null);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const { data } = await axios.get<PayrollMonth[]>(API);
      setMonths(Array.isArray(data) ? data : []);
    } catch {
      setMonths(null);
    }
  }, [enabled]);
  useEffect(() => {
    reload();
  }, [reload]);
  const isClosed = useCallback(
    (month?: string | null) => !!month && !!months?.some((m) => m.month === String(month).slice(0, 7) && m.status === "CLOSED"),
    [months]
  );
  return { months, reload, isClosed };
};

/**
 * Month close: once a month's payroll is processed, a Super Admin closes it and nothing changes its payroll (no run,
 * rollback, run reopening or input files) until a Super Admin reopens it with a reason. Others see where each month
 * stands. docs/PAYROLL-MONTH-CLOSE-DESIGN.md
 */
export default function PayrollMonthCloseCard({ months, reload }: { months: PayrollMonth[] | null; reload: () => void }) {
  const { access } = useContext(AuthContext);
  const superAdmin = !!access?.superAdmin;
  const [busy, setBusy] = useState<string | null>(null);

  const close = async (m: PayrollMonth) => {
    if (!await askConfirm(`${t("Close payroll for")} ${m.month}? ${t("No run, rollback, run reopening or input file can change it until a Super Admin reopens it.")}`)) return;
    setBusy(m.month);
    try {
      await axios.post(`${API}/${m.month}/close`);
      ToasterService.success(`${m.month} ${t("closed")}`);
      reload();
    } catch (err) {
      ToasterService.error(apiError(err, t("The month was not closed.")));
    } finally {
      setBusy(null);
    }
  };

  const reopen = async (m: PayrollMonth) => {
    const reason = await askText(`${t("Reopen payroll for")} ${m.month}? ${t("Why?")}`);
    if (!reason || !reason.trim()) return;
    setBusy(m.month);
    try {
      await axios.post(`${API}/${m.month}/reopen`, null, { params: { reason: reason.trim() } });
      ToasterService.success(`${m.month} ${t("reopened")}`);
      reload();
    } catch (err) {
      ToasterService.error(apiError(err, t("The month was not reopened.")));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`${CARD} mb-6 p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className={CARD_TITLE}>{t("Month close")}</h4>
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {superAdmin
            ? t("Close a paid month so nothing changes its payroll; reopen it (with a reason) to correct it.")
            : t("Only a Super Admin can close or reopen a month.")}
        </p>
      </div>
      {months === null ? (
        <p className="text-sm text-slate-500">{t("The months could not be loaded.")}</p>
      ) : months.length === 0 ? (
        <p className="text-sm text-slate-500">{t("No month has a payroll run yet.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 dark:text-gray-400">
              <tr>
                <th className="py-1.5 pe-3">{t("Month")}</th>
                <th className="py-1.5 pe-3">{t("Runs")}</th>
                <th className="py-1.5 pe-3">{t("Employees")}</th>
                <th className="py-1.5 pe-3">{t("Status")}</th>
                <th className="py-1.5 text-right">{superAdmin ? t("Actions") : ""}</th>
              </tr>
            </thead>
            <tbody className="text-slate-700 dark:text-gray-300">
              {months.map((m) => (
                <tr key={m.month} className="border-t border-slate-100 dark:border-[#2a2a2a]">
                  <td className="py-2 pe-3 font-semibold">{m.month}</td>
                  <td className="py-2 pe-3">{m.runs}</td>
                  <td className="py-2 pe-3">{m.employees}</td>
                  <td className="py-2 pe-3">
                    {m.status === "CLOSED" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 dark:bg-transparent dark:text-rose-400">
                        <LockClosedIcon className="h-3 w-3" /> {t("Closed")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-transparent dark:text-emerald-400">
                        <LockOpenIcon className="h-3 w-3" /> {t("Open")}
                      </span>
                    )}
                    {m.status === "CLOSED" && (
                      <span className="block text-[10px] text-slate-500">
                        {m.closedBy || "—"} · {m.closedAt ? formatDateTime(m.closedAt) : ""}
                      </span>
                    )}
                    {m.status === "OPEN" && m.reopenedAt && (
                      <span className="block text-[10px] text-slate-500">
                        {t("Reopened by")} {m.reopenedBy || "—"} · {formatDateTime(m.reopenedAt)}
                        {m.reopenReason ? ` · ${m.reopenReason}` : ""}
                      </span>
                    )}
                    {m.status === "OPEN" && m.awaitingApproval && (
                      <span className="block text-[10px] text-amber-600">{t("A run waits for approval")}</span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {superAdmin && m.status === "OPEN" && (
                      <button type="button" disabled={busy === m.month || m.awaitingApproval || m.runs === 0} onClick={() => close(m)}
                        title={m.awaitingApproval ? t("Approve or send back the waiting run first") : undefined}
                        className="rounded-full bg-cyan-600 px-3 py-1 font-semibold text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
                        {t("Close month")}
                      </button>
                    )}
                    {superAdmin && m.status === "CLOSED" && (
                      <button type="button" disabled={busy === m.month} onClick={() => reopen(m)}
                        className="rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700 hover:bg-gray-200 disabled:opacity-50 dark:bg-[#222222] dark:text-gray-300">
                        {t("Reopen…")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
