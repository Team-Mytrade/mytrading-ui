import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { FileText, X } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import MonthSwitcher from "../../components/common/MonthSwitcher";
import Table, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { CARD, PAGE_BODY, TOOL_BUTTON } from "./hrmsUi";
import { rupees as money, monthLabel } from "./taxTracker";
import PfReturn from "./PfReturn";
import EsiReturn from "./EsiReturn";
import ProfessionalTaxRegister from "./ProfessionalTaxRegister";
<<<<<<< Updated upstream
=======
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
>>>>>>> Stashed changes

interface Month {
  month: string;
  employees: number;
  awaitingApproval: number;
  pf: number;
  esi: number;
  professionalTax: number;
  incomeTax: number;
}

type NumberState = "OK" | "MISSING" | "WRONG";

interface Person {
  employeeId: number;
  employeeCode?: string | null;
  employeeName: string;
  department?: string | null;
  pf: boolean;
  uan: NumberState;
  pensionMember?: "YES" | "NO" | null;
  esi: boolean;
  esiNumber: NumberState;
  professionalTax: boolean;
}

type Row = Person & { id: number };

const API = "/v1/api/payroll/statutory";

// The month's files, each in its own window
const FILES = [
  { key: "PF", label: "PF return (ECR)", Panel: PfReturn },
  { key: "ESI", label: "ESI contributions", Panel: EsiReturn },
  { key: "PT", label: "Professional tax", Panel: ProfessionalTaxRegister },
] as const;

// The returns are for a month already paid: open on the last one
const lastMonth = () => {
  const d = new Date();
  const m = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
};

const NUMBER: Record<NumberState, { label: string; tone: string }> = {
  OK: { label: "Entered", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  MISSING: { label: "Missing", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  WRONG: { label: "Not valid", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
};

/** Whether the number is there, for someone who needs it. */
const NumberPill: React.FC<{ state: NumberState; needed: boolean }> = ({ state, needed }) => needed ? (
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${NUMBER[state].tone}`}>{t(NUMBER[state].label)}</span>
) : <span className="text-slate-400">—</span>;

const pension = (p: Person) => (!p.pf ? "" : p.pensionMember === "NO" ? "Not a member" : p.pensionMember === "YES" ? "Yes, until 60 (pension deferred)" : "Yes, until 58");
const incomplete = (p: Person) => (p.pf && p.uan !== "OK") || (p.esi && p.esiNumber !== "OK");

/**
 * HRMS → Statutory Compliances (India): what a month's payroll owes EPFO, ESIC, the state and the income tax department,
 * the PF and ESI return files, the professional tax register, and what applies to each employee.
 */
const StatutoryCompliancesPage: React.FC = () => {
  const { canApprove, canExport } = usePermissions();
  const [params, setParams] = useSearchParams();
  // From an employee's page: only them
  const only = Number(params.get("id")) || null;
  const [month, setMonth] = useState(lastMonth);
  const [summary, setSummary] = useState<Month | null>(null);
  const [again, setAgain] = useState(0);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [open, setOpen] = useState<(typeof FILES)[number] | null>(null);

  useEffect(() => {
    let current = true;
    setSummary(null);
    setSummaryError(null);
    axios.get<Month>(`${API}/monthly-summary`, { params: { month } })
      .then((res) => { if (current) setSummary(res.data); })
      .catch((err) => { if (current) setSummaryError(apiError(err, t("The month's amounts could not be loaded"))); });
    return () => { current = false; };
  }, [month, again]);

  useEffect(() => {
    let current = true;
    axios.get<Person[]>(`${API}/people`)
      .then((res) => { if (current) { setPeople(res.data); setPeopleError(null); } })
      .catch((err) => { if (current) setPeopleError(apiError(err, t("The employees could not be loaded"))); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [again]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const change = useCallback(async (person: Person, what: "pf" | "professionalTax", on: boolean) => {
    try {
      setSaving(person.employeeId);
      const res = await axios.put<Person>(`${API}/components/people/${person.employeeId}`, { [what]: on });
      setPeople((all) => all.map((p) => (p.employeeId === person.employeeId ? res.data : p)));
      ToasterService.success(t("Saved. It counts from the next payroll run."));
    } catch (err) {
      ToasterService.error(apiError(err, t("The change could not be saved")));
    } finally {
      setSaving(null);
    }
  }, []);

  const rows = useMemo<Row[]>(() => people
    .filter((p) => (!only || p.employeeId === only) && (!onlyIncomplete || incomplete(p)))
    .map((p) => ({ ...p, id: p.employeeId })), [people, only, onlyIncomplete]);
  const missing = useMemo(() => people.filter(incomplete).length, [people]);

  const columns = useMemo<ColumnDef<Row>[]>(() => {
    const applies = (what: "pf" | "professionalTax", label: string): ColumnDef<Row> => ({
      minWidth: 90,
      key: what,
      label,
      sortValueGetter: (p) => (p[what] ? 1 : 0),
      filterValueGetter: (p) => (p[what] ? "Yes" : "No"),
      filterOptions: [{ label: "Yes", value: "Yes" }, { label: "No", value: "No" }],
      exportValueGetter: (p) => (p[what] ? "Yes" : "No"),
      render: (p) => canApprove ? (
        <input type="checkbox" checked={p[what]} disabled={saving === p.employeeId} aria-label={`${t(label)}: ${p.employeeName}`}
          className="h-4 w-4 accent-cyan-600" onChange={(e) => change(p, what, e.target.checked)} />
      ) : t(p[what] ? "Yes" : "No"),
    });
    const number = (key: "uan" | "esiNumber", label: string, needed: (p: Row) => boolean): ColumnDef<Row> => ({
      key, minWidth: 105,
      label,
      filterValueGetter: (p) => (needed(p) ? NUMBER[p[key]].label : ""),
      filterOptions: Object.values(NUMBER).map((n) => ({ label: n.label, value: n.label })),
      exportValueGetter: (p) => (needed(p) ? NUMBER[p[key]].label : ""),
      render: (p) => <NumberPill state={p[key]} needed={needed(p)} />,
    });
    return [
      {
        key: "employeeName", label: "Employee", minWidth: 190,
        exportValueGetter: (p) => `${p.employeeName}${p.employeeCode ? ` (${p.employeeCode})` : ""}`,
        filterValueGetter: (p) => `${p.employeeName} ${p.employeeCode ?? ""}`,
        render: (p) => (
          <Link to={`/employee-view/${p.employeeId}`} className="font-medium text-cyan-700 hover:underline dark:text-cyan-300">
            {p.employeeName}{p.employeeCode && <span className="ml-1 font-normal text-slate-500 dark:text-gray-400">({p.employeeCode})</span>}
          </Link>
        ),
      },
      { key: "department", label: "Department", minWidth: 110 },
      applies("pf", "PF"),
      number("uan", "UAN", (p) => p.pf),
      { key: "pensionMember", label: "Pension (EPS)", minWidth: 130, filterable: false, exportValueGetter: pension,
        sortValueGetter: pension, render: (p) => (pension(p) ? t(pension(p)) : <span className="text-slate-400">—</span>) },
      { key: "esi", label: "ESI", minWidth: 70, sortValueGetter: (p) => (p.esi ? 1 : 0), exportValueGetter: (p) => (p.esi ? "Yes" : "No"),
        filterValueGetter: (p) => (p.esi ? "Yes" : "No"), filterOptions: [{ label: "Yes", value: "Yes" }, { label: "No", value: "No" }],
        render: (p) => t(p.esi ? "Yes" : "No") },
      number("esiNumber", "ESI number", (p) => p.esi),
      applies("professionalTax", "Professional tax"),
    ];
  }, [canApprove, change, saving]);

  const cards: [string, string][] = summary ? [
    ["Employees paid", String(summary.employees)],
    ["PF", money(summary.pf)],
    ["ESI", money(summary.esi)],
    ["Professional tax", money(summary.professionalTax)],
    ["Income tax (TDS)", money(summary.incomeTax)],
  ] : [];

  return (
    <>
      <PageMeta title={t("Statutory Compliances")} description="PF, ESI and professional tax by month and employee" />
      <PageBreadcrumb pageTitle="Statutory Compliances" actions={
        <>
          <MonthSwitcher value={month} onChange={setMonth} />
          {canExport && FILES.map((file) => (
            <button key={file.key} type="button" className={TOOL_BUTTON} onClick={() => setOpen(file)}><FileText className="h-3.5 w-3.5" />{t(file.label)}</button>
          ))}
        </>
      } />
      <div className={PAGE_BODY}>
        {summaryError && !peopleError && <div className="mb-3"><LoadProblem message={summaryError} onRetry={() => setAgain((n) => n + 1)} size="small" card /></div>}
        <div className="mb-2 grid grid-cols-2 gap-3 md:grid-cols-5">
          {cards.map(([label, value]) => (
            <div key={label} className={`${CARD} p-3`}>
              <div className="text-xs text-slate-500 dark:text-gray-400">{t(label)}</div>
              <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{value}</div>
            </div>
          ))}
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-gray-400">
          {t("PF and ESI are the employees' and the company's shares together.")}
          {!!summary?.awaitingApproval && <> {t("Salaries waiting for approval, not counted:")} {summary.awaitingApproval}.</>}
        </p>

        {peopleError ? <LoadProblem message={peopleError} onRetry={() => setAgain((n) => n + 1)} card /> : (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-gray-300">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-cyan-600" checked={onlyIncomplete} onChange={(e) => setOnlyIncomplete(e.target.checked)} />
                {t("Only employees with a number missing or not valid")} ({missing})
              </label>
              {only && (
                <button type="button" className="font-medium text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setParams({}, { replace: true })}>
                  {t("Show all employees")}
                </button>
              )}
            </div>
            <Table<Row> data={rows} columns={columns} loading={loading} enableRowDetails={false} searchable searchPlaceholder={t("Search employees")} searchFields={["employeeName", "employeeCode", "department"]} />
            <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
              {t("The UAN, the ESI number, ESI itself and pension membership are set on the employee's form: Bank & Salary, Statutory Details.")}
            </p>
          </>
        )}
      </div>

      {open && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div data-overlay-panel role="dialog" aria-modal="true" aria-label={t(open.label)}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white dark:bg-[#191919]">
            <div data-overlay-header className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-gray-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {t(open.label)} · {monthLabel(month)}
              </h3>
              <button type="button" onClick={() => setOpen(null)} aria-label={t("Close")} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-[#2a2a2a]"><X size={18} /></button>
            </div>
            <div className="p-5">
              <open.Panel month={month} onDownloaded={() => setOpen(null)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default StatutoryCompliancesPage;
