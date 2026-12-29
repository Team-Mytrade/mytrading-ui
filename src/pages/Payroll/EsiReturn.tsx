import React, { useEffect, useState } from "react";
import axios from "axios";
import { saveAs } from "file-saver";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { PRIMARY_BUTTON } from "./hrmsUi";
import { rupees as money } from "./taxTracker";
import { Findings, Finding } from "./PfReturn";

type Problem = "NO_NUMBER" | "WRONG_NUMBER" | "SAME_NUMBER" | "NOT_APPROVED" | "NOT_PAID" | "WAGE_WORKED_OUT" | "STOPPED_EARLY";

interface Check {
  month: string;
  dueDate: string;
  members: number;
  without: number;
  wages: number;
  employee: number;
  employer: number;
  findings: Finding<Problem>[];
}

const PROBLEM: Record<Problem, string> = {
  NO_NUMBER: "No ESI number: enter it on the employee.",
  WRONG_NUMBER: "The ESI number must be 10 digits: correct it on the employee.",
  SAME_NUMBER: "Another line of this month has the same ESI number.",
  NOT_APPROVED: "The payroll run still waits for approval.",
  NOT_PAID: "Insured before, but not paid this month: run their payroll or record their exit.",
  WAGE_WORKED_OUT: "The wage is worked out from the contribution: compare it with the payslip.",
  STOPPED_EARLY: "ESI stopped inside a contribution period, though it goes on to its end (September or March).",
};

const API = "/v1/api/payroll/statutory/form/esi";

/** A month's ESI contributions: what the sheet will hold, what stops it, and the sheet for ESIC's employer portal. */
const EsiReturn: React.FC<{ month: string; onDownloaded?: () => void }> = ({ month, onDownloaded }) => {
  const [check, setCheck] = useState<Check | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaveOut, setLeaveOut] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    setCheck(null);
    setError(null);
    setLeaveOut(false);
    axios.get<Check>(`${API}/check`, { params: { month } })
      .then((res) => { if (current) setCheck(res.data); })
      .catch((err) => { if (current) setError(apiError(err, t("The ESI contributions could not be checked"))); });
    return () => { current = false; };
  }, [month]);

  const download = async () => {
    try {
      setBusy(true);
      const res = await axios.get<Blob>(API, { params: { month, leaveOut }, responseType: "blob" });
      saveAs(res.data, `ESI_${month}.xls`);
      ToasterService.success(t("ESI sheet downloaded"));
      onDownloaded?.();
    } catch {
      // The answer is a file, so its message can't be shown: the check above says why
      ToasterService.error(t("The ESI sheet could not be downloaded"));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!check) return <p className="text-sm text-slate-500 dark:text-gray-400">{t("Checking…")}</p>;

  const blocking = check.findings.filter((f) => f.blocking);
  const lines = check.members + check.without;
  if (lines === 0 && blocking.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-gray-400">{t("There is no ESI to report for this month.")}</p>;
  }
  const figures: [string, string][] = [
    ["Insured employees", String(check.members)],
    ["Without wages", String(check.without)],
    ["ESI wages", money(check.wages)],
    ["Employee share", money(check.employee)],
    ["Employer share", money(check.employer)],
    ["Due by", new Date(`${check.dueDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })],
  ];
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {figures.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="text-slate-500 dark:text-gray-400">{t(label)}</dt>
            <dd className="font-medium tabular-nums text-slate-900 dark:text-white">{value}</dd>
          </div>
        ))}
      </dl>
      <Findings title={t("To fix first")} findings={blocking} messages={PROBLEM} tone="border-red-500 bg-red-50 text-red-800" />
      <Findings title={t("To check")} findings={check.findings.filter((f) => !f.blocking)} messages={PROBLEM}
        tone="border-amber-500 bg-amber-50 text-amber-800" />
      {blocking.length > 0 && lines > 0 && (
        <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-gray-300">
          <input type="checkbox" className="mt-0.5" checked={leaveOut} onChange={(e) => setLeaveOut(e.target.checked)} />
          {t("Make the sheet without these employees; I'll report them myself on ESIC's portal.")}
        </label>
      )}
      <p className="text-[11px] text-slate-500 dark:text-gray-400">
        {t("An Excel sheet for the monthly contribution upload on ESIC's employer portal. Compare its columns with the portal's sample template before the first upload.")}
      </p>
      <button type="button" className={`${PRIMARY_BUTTON} w-full`} onClick={download} disabled={busy || lines === 0 || (blocking.length > 0 && !leaveOut)}>
        {t("Download the ESI sheet")}
      </button>
    </div>
  );
};

export default EsiReturn;
