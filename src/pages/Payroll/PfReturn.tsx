import React, { useEffect, useState } from "react";
import axios from "axios";
import { saveAs } from "file-saver";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { PRIMARY_BUTTON } from "./hrmsUi";
import { rupees as money } from "./taxTracker";

type Problem = "NO_UAN" | "WRONG_UAN" | "SAME_UAN" | "NOT_APPROVED" | "GROSS_BELOW_PF_WAGE" | "PENSION_NOT_SAID" | "PENSION_EXPECTED";

export interface Finding<P extends string> {
  employeeId: number;
  employeeCode?: string | null;
  employeeName: string;
  problem: P;
  blocking: boolean;
}

interface Check {
  month: string;
  dueDate: string;
  members: number;
  epfWages: number;
  employee: number;
  pension: number;
  employerEpf: number;
  findings: Finding<Problem>[];
}

const PROBLEM: Record<Problem, string> = {
  NO_UAN: "No UAN: enter it on the employee.",
  WRONG_UAN: "The UAN must be 12 digits: correct it on the employee.",
  SAME_UAN: "Another line of this month has the same UAN.",
  NOT_APPROVED: "The payroll run still waits for approval.",
  GROSS_BELOW_PF_WAGE: "The gross pay is below the PF wage: check the month's salary.",
  PENSION_NOT_SAID: "Basic pay is above the ceiling: say on the employee whether they are a pension fund member.",
  PENSION_EXPECTED: "Marked as no pension fund member, but basic pay is within the ceiling: EPFO expects pension contributions.",
};

const API = "/v1/api/payroll/statutory/form/pf-ecr";

/** The employees something is wrong with, for a return's check (PF here, ESI in EsiReturn). */
export const Findings = <P extends string, F extends Finding<P> = Finding<P>>({ title, findings, messages, tone, detail }: {
  title: string; findings: F[]; messages: Record<P, string>; tone: string; detail?: (finding: F) => string;
}) => findings.length === 0 ? null : (
  <div className={`rounded-md border-l-4 p-3 text-xs dark:bg-[#222] dark:text-gray-300 ${tone}`}>
    <div className="font-medium">{title}</div>
    <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto">
      {findings.map((f) => (
        <li key={`${f.employeeId}-${f.problem}`}>
          <span className="font-medium">{f.employeeName}{f.employeeCode ? ` (${f.employeeCode})` : ""}</span>: {detail?.(f)} {t(messages[f.problem])}
        </li>
      ))}
    </ul>
  </div>
);

/** A wage month's PF return: what the ECR file will hold, what stops it, and the file for EPFO's employer portal. */
const PfReturn: React.FC<{ month: string; onDownloaded?: () => void }> = ({ month, onDownloaded }) => {
  const [check, setCheck] = useState<Check | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaveOut, setLeaveOut] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    setCheck(null);
    setError(null);
    setLeaveOut(false);
    if (!month) return;
    axios.get<Check>(`${API}/check`, { params: { month } })
      .then((res) => { if (current) setCheck(res.data); })
      .catch((err) => { if (current) setError(apiError(err, t("The PF return could not be checked"))); });
    return () => { current = false; };
  }, [month]);

  const download = async () => {
    try {
      setBusy(true);
      const res = await axios.get<Blob>(API, { params: { month, leaveOut }, responseType: "blob" });
      saveAs(res.data, `PF_ECR_${month}.txt`);
      ToasterService.success(t("ECR downloaded successfully"));
      onDownloaded?.();
    } catch {
      // The answer is a file, so its message can't be shown: the check above says why
      ToasterService.error(t("Error downloading ECR"));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!check) return <p className="text-sm text-slate-500 dark:text-gray-400">{t("Checking…")}</p>;

  const blocking = check.findings.filter((f) => f.blocking);
  const toCheck = check.findings.filter((f) => !f.blocking);
  const nothing = check.members === 0 && blocking.length === 0;
  const figures: [string, string][] = [
    ["Members", String(check.members)],
    ["EPF wages", money(check.epfWages)],
    ["Employee PF", money(check.employee)],
    ["Employer EPF", money(check.employerEpf)],
    ["Pension (EPS)", money(check.pension)],
    ["Due by", new Date(`${check.dueDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })],
  ];

  if (nothing) return <p className="text-sm text-slate-500 dark:text-gray-400">{t("There is no PF to return for this month.")}</p>;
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
      <Findings title={t("To check")} findings={toCheck} messages={PROBLEM} tone="border-amber-500 bg-amber-50 text-amber-800" />
      {blocking.length > 0 && check.members > 0 && (
        <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-gray-300">
          <input type="checkbox" className="mt-0.5" checked={leaveOut} onChange={(e) => setLeaveOut(e.target.checked)} />
          {t("Make the file without these employees; I'll report them in a separate return.")}
        </label>
      )}
      <p className="text-[11px] text-slate-500 dark:text-gray-400">
        {t("A text file for the ECR upload on EPFO's employer portal, with full UANs. The portal checks it again before it makes the challan.")}
      </p>
      <button type="button" className={`${PRIMARY_BUTTON} w-full`} onClick={download}
        disabled={busy || check.members === 0 || (blocking.length > 0 && !leaveOut)}>
        {t("Download the ECR file")}
      </button>
    </div>
  );
};

export default PfReturn;
