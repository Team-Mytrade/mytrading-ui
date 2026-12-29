import React, { useEffect, useState } from "react";
import axios from "axios";
import { saveAs } from "file-saver";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { PRIMARY_BUTTON } from "./hrmsUi";
import { rupees as money } from "./taxTracker";
import { Findings, Finding } from "./PfReturn";

type Problem = "NOT_APPROVED" | "TAX_DIFFERS" | "NO_STATE" | "NO_RATES";

interface TaxFinding extends Finding<Problem> {
  state?: string | null;
  taken?: number | null;
  due?: number | null;
}

interface Check {
  month: string;
  tax: number;
  stateOfToday: number;
  states: { state: string; employees: number; taxed: number; wages: number; tax: number; slabs: { amount: number; employees: number; total: number }[] }[];
  findings: TaxFinding[];
}

const PROBLEM: Record<Problem, string> = {
  NOT_APPROVED: "The payroll run still waits for approval.",
  TAX_DIFFERS: "The tax taken isn't what the state's rates give. Correct it as a one-off in the next payroll.",
  NO_STATE: "No state in the address, so no professional tax was taken.",
  NO_RATES: "MyTrade has no professional tax rates for this state: work it out yourself.",
};

const API = "/v1/api/payroll/statutory/form/professional-tax";

const detail = (f: TaxFinding) => f.problem === "TAX_DIFFERS"
  ? `${f.state}: ${t("taken")} ${money(f.taken ?? 0)}, ${t("due")} ${money(f.due ?? 0)}.`
  : f.problem === "NO_RATES" ? `${f.state}.` : "";

/** A month's professional tax by state: who paid which amount, what looks wrong, and the register as an Excel file. */
const ProfessionalTaxRegister: React.FC<{ month: string; onDownloaded?: () => void }> = ({ month, onDownloaded }) => {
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
      .catch((err) => { if (current) setError(apiError(err, t("The professional tax could not be checked"))); });
    return () => { current = false; };
  }, [month]);

  const download = async () => {
    try {
      setBusy(true);
      const res = await axios.get<Blob>(API, { params: { month, leaveOut }, responseType: "blob" });
      saveAs(res.data, `Professional_tax_${month}.xlsx`);
      ToasterService.success(t("Professional tax register downloaded"));
      onDownloaded?.();
    } catch {
      // The answer is a file, so its message can't be shown: the check above says why
      ToasterService.error(t("The professional tax register could not be downloaded"));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!check) return <p className="text-sm text-slate-500 dark:text-gray-400">{t("Checking…")}</p>;

  const blocking = check.findings.filter((f) => f.blocking);
  const toCheck = check.findings.filter((f) => !f.blocking);
  if (check.states.length === 0 && check.findings.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-gray-400">{t("There is no professional tax to report for this month.")}</p>;
  }
  return (
    <div className="space-y-3">
      {check.states.length > 0 && (
        <table className="w-full text-xs tabular-nums text-slate-900 dark:text-white">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 dark:border-gray-700 dark:text-gray-400">
              <th className="py-1 text-start font-medium">{t("Tax per employee")}</th>
              <th className="py-1 text-end font-medium">{t("Employees")}</th>
              <th className="py-1 text-end font-medium">{t("Tax")}</th>
            </tr>
          </thead>
          {check.states.map((s) => (
            <tbody key={s.state}>
              <tr className="font-semibold">
                <td className="pt-2">{s.state}</td>
                <td className="pt-2 text-end">{s.employees}</td>
                <td className="pt-2 text-end">{money(s.tax)}</td>
              </tr>
              {s.slabs.map((slab) => (
                <tr key={slab.amount} className="text-slate-600 dark:text-gray-300">
                  <td className="ps-3">{slab.amount === 0 ? t("No tax") : money(slab.amount)}</td>
                  <td className="text-end">{slab.employees}</td>
                  <td className="text-end">{money(slab.total)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
      <Findings title={t("To fix first")} findings={blocking} messages={PROBLEM} tone="border-red-500 bg-red-50 text-red-800" />
      <Findings title={t("To check")} findings={toCheck} messages={PROBLEM} detail={detail} tone="border-amber-500 bg-amber-50 text-amber-800" />
      {check.stateOfToday > 0 && (
        <p className="text-[11px] text-slate-500 dark:text-gray-400">
          {t("Older salaries listed under the employee's present state:")} {check.stateOfToday}.
        </p>
      )}
      {blocking.length > 0 && check.states.length > 0 && (
        <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-gray-300">
          <input type="checkbox" className="mt-0.5" checked={leaveOut} onChange={(e) => setLeaveOut(e.target.checked)} />
          {t("Make the register without the salaries that wait for approval.")}
        </label>
      )}
      <p className="text-[11px] text-slate-500 dark:text-gray-400">
        {t("The register gives the figures for each state's own return, which you fill in on the state's portal. The due date and the form differ by state.")}
      </p>
      <button type="button" className={`${PRIMARY_BUTTON} w-full`} onClick={download}
        disabled={busy || check.states.length === 0 || (blocking.length > 0 && !leaveOut)}>
        {t("Download the register")}
      </button>
    </div>
  );
};

export default ProfessionalTaxRegister;
