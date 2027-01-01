import React, { useEffect, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { ChevronDownIcon, ChevronRightIcon, DocumentArrowDownIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import MonthSwitcher from "../../components/common/MonthSwitcher";
import ToolbarSelect from "../../components/common/ToolbarSelect";
import { apiError } from "../../utils/apiError";
import { todayIso } from "../../utils/localDate";
import { CARD, CARD_TITLE, PAGE_BODY, TOOL_BUTTON } from "./hrmsUi";
import { t } from "../../i18n/i18n";
import { money as wholeMoney, monthLabel, shortMoney } from "./taxTracker";
import { companyFinancialYearStart } from "../../company/companyApi";
import { companyCurrency } from "../../company/format";
import CurrenciesNote from "./CurrenciesNote";
import DepartmentDonut from "./DepartmentDonut";
import { currenciesOf, payCurrency } from "./payCurrency";
import LoadProblem from "../../components/common/LoadProblem";

interface Amounts {
  gross: number;
  incomeTax: number;
  otherDeductions: number;
  netPaid: number;
  employerContributions: number;
  costToCompany: number;
}
interface EmployeeRow {
  employeeId: number;
  employeeCode?: string;
  employeeName: string;
  designation?: string;
  yearlyCtc?: number | null;
  monthsPaid: number;
  amounts: Amounts;
  // The department these salaries were paid under (an employee who moved has a row in each)
  department?: string;
  // Each month with a salary ("YYYY-MM") and its amounts; they add up to amounts
  byMonth?: Record<string, Amounts>;
  // Where these salaries were paid (the employee's location at the time)
  location?: string;
  // What the yearly CTC is in; after a change of currency that isn't what these salaries were paid in
  ctcCurrency?: string | null;
}
interface DepartmentRow {
  department: string;
  // One paid in two currencies has a row for each
  currency?: string | null;
  employees: number;
  averageCtc: number;
  amounts: Amounts;
  people: EmployeeRow[];
  byMonth?: Record<string, Amounts>;
}
interface Report {
  month: string;
  period: "MONTH" | "YTD" | "RANGE";
  from: string;
  to: string;
  department?: string | null;
  employees: number;
  totals: Amounts;
  departments: DepartmentRow[];
  allDepartments: string[];
  byMonth?: Record<string, Amounts>;
  location?: string | null;
  groupBy?: GroupBy;
  allLocations?: string[];
  // The totals of each currency; amounts in different currencies are never added up
  byCurrency?: { currency?: string | null; employees: number; amounts: Amounts; byMonth?: Record<string, Amounts> }[];
}

/** The report in one currency: what the page shows, and a sheet of the export. */
interface Part {
  currency: string;
  departments: DepartmentRow[];
  totals: Amounts;
  employees: number;
  byMonth?: Record<string, Amounts>;
}
const partOf = (report: Report, currency: string): Part => {
  const own = report.byCurrency?.find((c) => payCurrency(c.currency) === currency);
  return own
    ? { currency, departments: report.departments.filter((d) => payCurrency(d.currency) === currency), totals: own.amounts, employees: own.employees, byMonth: own.byMonth }
    : { currency, departments: report.departments, totals: report.totals, employees: report.employees, byMonth: report.byMonth };
};

const Metric: React.FC<{ label: string; value: string; note: string }> = ({ label, value, note }) => (
  <div className={`${CARD} p-3`}>
    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-gray-400">{label}</div>
    <div className="mt-0.5 text-xl font-semibold text-slate-900 dark:text-white tabular-nums">{value}</div>
    <div className="text-[11px] text-slate-500 dark:text-gray-400">{note}</div>
  </div>
);

const NUM = "px-3 py-2 text-right tabular-nums";

// Month: the chosen month. Quarter / Year: the company's financial quarter / year holding it, up to that month.
// Year to date: April up to the month (as before). Custom: any range of whole months (at most 24).
type Period = "MONTH" | "QUARTER" | "YEAR" | "YTD" | "CUSTOM";
const PERIODS: { value: Period; label: string }[] = [
  { value: "MONTH", label: "Month" },
  { value: "QUARTER", label: "Quarter" },
  { value: "YEAR", label: "Year" },
  { value: "YTD", label: "Year to date" },
  { value: "CUSTOM", label: "Custom" },
];
type View = "department" | "employee";
type AmountKey = keyof Amounts;
type SortKey = "employeeName" | "department" | "location" | AmountKey;
// The rows of the department view: by department (as before), by location, or by both ("Engineering · Bengaluru")
type GroupBy = "DEPARTMENT" | "LOCATION" | "DEPARTMENT_LOCATION";
const GROUPS: { value: GroupBy; label: string }[] = [
  { value: "DEPARTMENT", label: "Department" },
  { value: "LOCATION", label: "Location" },
  { value: "DEPARTMENT_LOCATION", label: "Department and location" },
];
// The figure Show months splits by month (one at a time keeps a long range readable)
const AMOUNTS: { value: AmountKey; label: string }[] = [
  { value: "costToCompany", label: "Cost to company" },
  { value: "gross", label: "Gross" },
  { value: "netPaid", label: "Net paid" },
  { value: "incomeTax", label: "Income tax" },
  { value: "employerContributions", label: "Employer PF/ESI" },
  { value: "otherDeductions", label: "Other deductions" },
];

/** Every month from {@code from} to {@code to}, in order. */
const monthsBetween = (from: string, to: string) => {
  const list: string[] = [];
  for (let m = from; m <= to && list.length < 60; m = addMonths(m, 1)) list.push(m);
  return list;
};

const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** The first month of the company's financial quarter or year that holds {@code ym}. */
const periodStart = (ym: string, period: "QUARTER" | "YEAR") => {
  const startMonth = companyFinancialYearStart(); // 1–12
  const offset = (Number(ym.slice(5, 7)) - startMonth + 12) % 12; // months since the financial year began
  return addMonths(ym, -(period === "YEAR" ? offset : offset % 3));
};
const rowId = (department: string) => `dept-row-${department.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

/**
 * Salary cost for finance, by department (with each department's people) or by employee, with totals: a month, the
 * company's financial quarter or year, the year to date or any range of months; all departments or one.
 */
const DepartmentSalaryPage: React.FC = () => {
  const thisMonth = todayIso().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [period, setPeriod] = useState<Period>("MONTH");
  const [customFrom, setCustomFrom] = useState(() => addMonths(thisMonth, -2));
  const [customTo, setCustomTo] = useState(thisMonth);
  const [view, setView] = useState<View>("department");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "costToCompany", desc: true });
  const [showMonths, setShowMonths] = useState(false);
  const [amountKey, setAmountKey] = useState<AmountKey>("costToCompany");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("DEPARTMENT");
  const [currency, setCurrency] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [again, setAgain] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());

  // Month and year to date go as before; the other periods as a range of months
  const range: { from: string; to: string } | null =
    period === "QUARTER" || period === "YEAR" ? { from: periodStart(month, period), to: month }
      : period === "CUSTOM" ? { from: customFrom, to: customTo } : null;
  const rangeFrom = range?.from;
  const rangeTo = range?.to;

  useEffect(() => {
    if (period === "CUSTOM" && (!customFrom || !customTo)) return;
    setLoading(true);
    const params = rangeFrom && rangeTo ? { from: rangeFrom, to: rangeTo } : { month, period };
    axios.get<Report>("/v1/api/payroll/department-salary", {
      params: { ...params, ...(department ? { department } : {}), ...(location ? { location } : {}),
        ...(groupBy !== "DEPARTMENT" ? { groupBy } : {}), companyCurrency: companyCurrency() },
    })
      .then((res) => {
        setReport(res.data);
        // One group left: show its people straight away
        const groups = new Set((res.data?.departments ?? []).map((d) => d.department));
        setOpen(groups.size === 1 && (department || location) ? groups : new Set());
      })
      .catch((error) => {
        setReport(null);
        setLoadError(apiError(error, "Department salaries could not be loaded"));
      })
      .finally(() => setLoading(false));
  }, [month, period, department, location, groupBy, rangeFrom, rangeTo, customFrom, customTo, again]);

  // One currency at a time, the company's own first
  const currencies = currenciesOf((report?.byCurrency ?? []).map((c) => c.currency));
  const paidIn = currencies.includes(currency) ? currency : currencies[0] ?? companyCurrency();
  const shown = report ? partOf(report, paidIn) : null;
  const money = (value: number | null | undefined) => wholeMoney(value, paidIn);
  // Headline figures: ₹16.8 L / ₹1.2 Cr in an Indian company, AED 168K / SAR 1.2M elsewhere
  const lakhs = (value: number | null | undefined) => shortMoney(value, paidIn);
  const ctcOf = (p: EmployeeRow) => (p.yearlyCtc ? shortMoney(p.yearlyCtc, payCurrency(p.ctcCurrency)) : "–");

  // What the department view's rows are
  const groupLabel = GROUPS.find((g) => g.value === groupBy)?.label ?? "Department";

  const periodLabel = report ? (report.from !== report.to ? `${monthLabel(report.from)} – ${monthLabel(report.to)}` : monthLabel(report.to)) : "";
  const manyMonths = !!report && report.from !== report.to;
  // Show months: one column per month of the range for the chosen amount, then the total
  const monthsOn = showMonths && manyMonths;
  const monthList = report && monthsOn ? monthsBetween(report.from, report.to) : [];
  const amountLabel = AMOUNTS.find((a) => a.value === amountKey)?.label ?? "";
  const monthValue = (byMonth: Record<string, Amounts> | undefined, m: string) => {
    const a = byMonth?.[m];
    return a ? Number(a[amountKey]) || 0 : null;
  };

  // Employee-wise: every department's people in one list, sorted by the chosen column
  const peopleOf = (departments: DepartmentRow[]): EmployeeRow[] => departments.flatMap((d) => d.people.map((p) => ({ ...p, department: p.department ?? d.department }))).sort((a, b) => {
    const k = sort.key;
    const diff = k === "employeeName" || k === "department" || k === "location"
      ? String(a[k] ?? "").localeCompare(String(b[k] ?? ""))
      : (Number(a.amounts[k]) || 0) - (Number(b.amounts[k]) || 0);
    return sort.desc ? -diff : diff;
  });
  const sortedPeople = peopleOf(shown?.departments ?? []);
  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "employeeName" && key !== "department" && key !== "location" }));
  const SortHead: React.FC<{ k: SortKey; label: string; left?: boolean }> = ({ k, label, left }) => (
    <th className={`${left ? "px-3 py-2 text-left" : NUM} font-medium`} aria-sort={sort.key === k ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => sortBy(k)} className="hover:text-cyan-700">
        {label}{sort.key === k ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  // A slice (or legend row) clicked: open that department's people below, bring the row into view and flash it
  const [flash, setFlash] = useState<string | null>(null);
  const showDepartment = (name: string) => {
    setOpen(new Set([name])); // only the chosen department stays open; the one shown before closes
    setFlash(name);
    window.setTimeout(() => setFlash((current) => (current === name ? null : current)), 1600);
    window.setTimeout(() => document.getElementById(rowId(name))?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };

  const toggle = (name: string) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });

  const exportExcel = () => {
    if (!report) return;
    const file = `Department_Salary_${report.from !== report.to ? `${report.from}_to_${report.to}` : report.to}`;
    // Bare numbers, so a sheet for each currency, the one on screen first, that says which (unless it can only be the company's)
    const book = XLSX.utils.book_new();
    const parts = [paidIn, ...currencies.filter((code) => code !== paidIn)].map((code) => partOf(report, code));
    const addSheet = (rows: (string | number)[][], name: string, code: string) =>
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), parts.length > 1 || code !== companyCurrency() ? `${name} ${code}` : name);
    // A CTC in another currency than the sheet's says so
    const ctcCell = (p: EmployeeRow, code: string): string | number =>
      !p.yearlyCtc ? "" : payCurrency(p.ctcCurrency) === code ? p.yearlyCtc : wholeMoney(p.yearlyCtc, payCurrency(p.ctcCurrency));
    if (monthsOn) {
      const cellsOf = (byMonth: Record<string, Amounts> | undefined, total: Amounts) =>
        [...monthList.map((m) => monthValue(byMonth, m) ?? ""), Number(total[amountKey]) || 0];
      const head = [...monthList.map((m) => monthLabel(m)), "Total"];
      for (const part of parts) {
        const sheet: (string | number)[][] = [[`${amountLabel} by month`, periodLabel]];
        if (view === "employee") {
          sheet.push(["Employee code", "Employee", "Department", "Location", ...head]);
          for (const p of peopleOf(part.departments)) sheet.push([p.employeeCode ?? "", p.employeeName, p.department ?? "", p.location ?? "", ...cellsOf(p.byMonth, p.amounts)]);
          sheet.push(["Total", "", "", "", ...cellsOf(part.byMonth, part.totals)]);
        } else {
          sheet.push([groupLabel, "Employee code", "Employee", ...head]);
          for (const d of part.departments) {
            for (const p of d.people) sheet.push([d.department, p.employeeCode ?? "", p.employeeName, ...cellsOf(p.byMonth, p.amounts)]);
            sheet.push([`${d.department} total`, "", "", ...cellsOf(d.byMonth, d.amounts)]);
          }
          sheet.push(["Total", "", "", ...cellsOf(part.byMonth, part.totals)]);
        }
        addSheet(sheet, "By month", part.currency);
      }
      XLSX.writeFile(book, `${file}_${view === "employee" ? "by_employee_" : ""}by_month.xlsx`);
      return;
    }
    if (view === "employee") {
      for (const part of parts) {
        const flat: (string | number)[][] = [["Employee code", "Employee", "Department", "Location", "Designation", "Months paid", "Gross", "Income tax",
          "Other deductions", "Net paid", "Employer PF/ESI", "Cost to company", "Yearly CTC"]];
        for (const p of peopleOf(part.departments)) {
          flat.push([p.employeeCode ?? "", p.employeeName, p.department ?? "", p.location ?? "", p.designation ?? "", p.monthsPaid, p.amounts.gross, p.amounts.incomeTax,
            p.amounts.otherDeductions, p.amounts.netPaid, p.amounts.employerContributions, p.amounts.costToCompany, ctcCell(p, part.currency)]);
        }
        flat.push(["Total", "", "", "", "", part.employees, part.totals.gross, part.totals.incomeTax, part.totals.otherDeductions,
          part.totals.netPaid, part.totals.employerContributions, part.totals.costToCompany, ""]);
        addSheet(flat, "Employee salary", part.currency);
      }
      XLSX.writeFile(book, `${file}_by_employee.xlsx`);
      return;
    }
    for (const part of parts) {
      const rows: (string | number)[][] = [[groupLabel, "Employee code", "Employee", "Designation", "Months paid", "Gross", "Income tax",
        "Other deductions", "Net paid", "Employer PF/ESI", "Cost to company", "Yearly CTC"]];
      for (const d of part.departments) {
        for (const p of d.people) {
          rows.push([d.department, p.employeeCode ?? "", p.employeeName, p.designation ?? "", p.monthsPaid, p.amounts.gross, p.amounts.incomeTax,
            p.amounts.otherDeductions, p.amounts.netPaid, p.amounts.employerContributions, p.amounts.costToCompany, ctcCell(p, part.currency)]);
        }
        rows.push([`${d.department} total`, "", "", "", d.employees, d.amounts.gross, d.amounts.incomeTax, d.amounts.otherDeductions,
          d.amounts.netPaid, d.amounts.employerContributions, d.amounts.costToCompany, d.averageCtc]);
      }
      rows.push(["Total", "", "", "", part.employees, part.totals.gross, part.totals.incomeTax, part.totals.otherDeductions,
        part.totals.netPaid, part.totals.employerContributions, part.totals.costToCompany, ""]);
      addSheet(rows, "Department salary", part.currency);
    }
    XLSX.writeFile(book, `${file}.xlsx`);
  };

  // The month-by-month table (both views): the first column stays put while the months scroll sideways. Its cells
  // take the card's own background (the theme tints cards), passed down through the table, body and rows.
  const INHERIT = "[background-color:inherit]";
  const STICKY = `sticky left-0 z-10 ${INHERIT}`;
  const monthCells = (byMonth: Record<string, Amounts> | undefined, total: Amounts) => (
    <>
      {monthList.map((m) => {
        const v = monthValue(byMonth, m);
        return <td key={m} className={NUM}>{v === null ? <span className="text-slate-400">–</span> : money(v)}</td>;
      })}
      <td className={`${NUM} font-semibold`}>{money(Number(total[amountKey]) || 0)}</td>
    </>
  );
  const monthsTable = shown && monthsOn ? (
    <div className={`${CARD} overflow-x-auto`}>
      <div className="px-3 pt-3 text-xs text-slate-500 dark:text-gray-400">{t(amountLabel)} {t("by month")} · {periodLabel}</div>
      <table className={`w-full text-sm ${INHERIT}`}>
        <thead className={INHERIT}>
          <tr className={`border-b border-slate-200 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400 ${INHERIT}`}>
            {view === "employee" ? (
              <>
                <SortHead k="employeeName" label={t("Employee")} left />
                <SortHead k="department" label={t("Department")} left />
                <SortHead k="location" label={t("Location")} left />
              </>
            ) : (
              <>
                <th className={`${STICKY} px-3 py-2 text-left font-medium`}>{t(groupLabel)}</th>
                <th className={`${NUM} font-medium`}>{t("People")}</th>
              </>
            )}
            {monthList.map((m) => <th key={m} className={`${NUM} font-medium whitespace-nowrap`}>{monthLabel(m)}</th>)}
            {view === "employee" ? <SortHead k={amountKey} label={t("Total")} /> : <th className={`${NUM} font-medium`}>{t("Total")}</th>}
          </tr>
        </thead>
        <tbody className={`text-slate-800 dark:text-gray-200 ${INHERIT}`}>
          {view === "employee" ? sortedPeople.map((p) => (
            <tr key={`${p.employeeId}-${p.department}`} className={`border-b border-slate-100 dark:border-gray-800 ${INHERIT}`}>
              <td className={`${STICKY} px-3 py-2`}>
                <div className="whitespace-nowrap text-slate-900 dark:text-white">{p.employeeName}</div>
                <div className="text-[11px] text-slate-500 dark:text-gray-400">{p.employeeCode}</div>
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{p.department}</td>
              <td className="px-3 py-2 whitespace-nowrap">{p.location ?? "–"}</td>
              {monthCells(p.byMonth, p.amounts)}
            </tr>
          )) : shown.departments.map((d) => {
            const expanded = open.has(d.department);
            return (
              <React.Fragment key={d.department}>
                <tr id={rowId(d.department)} className={`border-b border-slate-100 dark:border-gray-800 ${INHERIT}`}>
                  <td className={`${STICKY} px-3 py-2`}>
                    <button type="button" onClick={() => toggle(d.department)} aria-expanded={expanded}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-slate-900 hover:text-cyan-700 dark:text-white">
                      {expanded ? <ChevronDownIcon className="h-3.5 w-3.5" /> : <ChevronRightIcon className="h-3.5 w-3.5" />}
                      {d.department}
                    </button>
                  </td>
                  <td className={NUM}>{d.employees}</td>
                  {monthCells(d.byMonth, d.amounts)}
                </tr>
                {expanded && d.people.map((p) => (
                  <tr key={p.employeeId} className="border-b border-slate-100 bg-slate-50/70 text-[13px] dark:border-gray-800 dark:bg-[#1f1f1f]">
                    <td className="sticky left-0 z-10 bg-slate-50 py-1.5 pl-9 pr-3 dark:bg-[#1f1f1f]">
                      <div className="whitespace-nowrap text-slate-800 dark:text-gray-200">{p.employeeName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-gray-400">{[p.employeeCode, `${p.monthsPaid} ${t("months")}`].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className={NUM}></td>
                    {monthCells(p.byMonth, p.amounts)}
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
          <tr className={`font-semibold text-slate-900 dark:text-white ${INHERIT}`}>
            <td className={`${STICKY} px-3 py-2`}>{t("Total")}{view === "employee" ? ` (${shown.employees})` : ""}</td>
            <td className={view === "employee" ? "px-3 py-2" : NUM}>{view === "employee" ? "" : shown.employees}</td>
            {view === "employee" && <td className="px-3 py-2"></td>}
            {monthCells(shown.byMonth, shown.totals)}
          </tr>
        </tbody>
      </table>
    </div>
  ) : null;

  return (
    <>
      <PageMeta title={t("Department Salary")} description="Salary cost by department or employee for a month, quarter, year or range of months" />
      <PageBreadcrumb
        pageTitle="Department Salary"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {period === "CUSTOM" ? (
              <div className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-gray-300">
                <input type="month" aria-label={t("From month")} value={customFrom} max={customTo || thisMonth}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 dark:border-gray-700 dark:bg-[#191919]" />
                <span>–</span>
                <input type="month" aria-label={t("To month")} value={customTo} min={customFrom} max={thisMonth}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 dark:border-gray-700 dark:bg-[#191919]" />
              </div>
            ) : (
              <MonthSwitcher value={month} onChange={setMonth} max={thisMonth} ariaLabel={t("Month")} />
            )}
            <div role="radiogroup" aria-label={t("Period")} className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white/80 p-0.5 text-xs font-semibold dark:border-gray-700 dark:bg-[#191919]">
              {PERIODS.map((p) => (
                <button key={p.value} type="button" role="radio" aria-checked={period === p.value} onClick={() => setPeriod(p.value)}
                  className={`h-7 rounded-full px-3 transition ${period === p.value ? "bg-cyan-600 text-white" : "text-slate-600 hover:text-slate-900 dark:text-gray-300"}`}>
                  {t(p.label)}
                </button>
              ))}
            </div>
            <ToolbarSelect aria-label={t("Department")} value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">{t("All departments")}</option>
              {(report?.allDepartments ?? []).map((d) => <option key={d} value={d}>{d}</option>)}
            </ToolbarSelect>
            <ToolbarSelect aria-label={t("Location")} value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">{t("All locations")}</option>
              {(report?.allLocations ?? []).map((l) => <option key={l} value={l}>{l === "No location" ? t(l) : l}</option>)}
            </ToolbarSelect>
            {currencies.length > 1 && (
              <ToolbarSelect aria-label={t("Currency")} value={paidIn} onChange={(e) => setCurrency(e.target.value)}>
                {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
              </ToolbarSelect>
            )}
            <button type="button" className={TOOL_BUTTON} onClick={exportExcel} disabled={!shown || shown.departments.length === 0}>
              <DocumentArrowDownIcon className="h-3.5 w-3.5" />{t("Export")}
            </button>
          </div>
        }
      />
      <div className={PAGE_BODY}>
        {loading && !report ? (
          <div className={`${CARD} p-8 text-center text-sm text-slate-500`}>{t("Loading…")}</div>
        ) : !report || !shown ? (
          <LoadProblem message={loadError ?? "Department salaries could not be loaded."} onRetry={() => setAgain((n) => n + 1)} size="page" card />
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Metric label={t("Employees paid")} value={String(shown.employees)}
                note={`${shown.departments.length} ${shown.departments.length === 1 ? t("department") : t("departments")} · ${periodLabel}`} />
              <Metric label={t("Gross pay")} value={lakhs(shown.totals.gross)} note={t("before deductions")} />
              <Metric label={t("Net paid")} value={lakhs(shown.totals.netPaid)} note={`${t("income tax")} ${lakhs(shown.totals.incomeTax)}`} />
              <Metric label={t("Cost to company")} value={lakhs(shown.totals.costToCompany)} note={t("gross + employer PF/ESI")} />
            </div>

            <CurrenciesNote className="mb-4" paid={(report.byCurrency ?? []).map((c) => ({ currency: c.currency, amount: c.amounts.netPaid }))} shown={paidIn} />

            {shown.departments.length === 0 ? (
              <div className={`${CARD} p-8 text-center text-sm text-slate-500`}>
                {t("No payroll has been run for")} {periodLabel}{department || location ? ` (${[department, location].filter(Boolean).join(", ")})` : ""}.
              </div>
            ) : (
              <>
                <div className={`${CARD} mb-4 p-4`}>
                  <div className="mb-3 flex items-baseline justify-between">
                    <div className={CARD_TITLE}>{t(groupBy === "LOCATION" ? "Cost to company by location"
                      : groupBy === "DEPARTMENT_LOCATION" ? "Cost to company by department and location" : "Cost to company by department")}</div>
                    <span className="text-xs text-slate-500 dark:text-gray-400">{periodLabel}</span>
                  </div>
                  <DepartmentDonut currency={paidIn} totalLabel={t("Total")} onSelect={showDepartment}
                    slices={shown.departments.map((d) => ({
                      name: d.department,
                      value: Number(d.amounts.costToCompany) || 0,
                      colorIndex: Math.max(0, (groupBy === "DEPARTMENT" ? report.allDepartments : [...shown.departments.map((x) => x.department)].sort())
                        .findIndex((n) => n.toLowerCase() === d.department.toLowerCase())),
                    }))} />
                </div>

                {/* The table's own controls: the view, and the month-by-month breakdown for a range */}
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <div role="radiogroup" aria-label={t("View")} className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white/80 p-0.5 text-xs font-semibold dark:border-gray-700 dark:bg-[#191919]">
                    {(["department", "employee"] as const).map((v) => (
                      <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}
                        className={`h-7 rounded-full px-3 transition ${view === v ? "bg-cyan-600 text-white" : "text-slate-600 hover:text-slate-900 dark:text-gray-300"}`}>
                        {v === "department" ? t("By department") : t("By employee")}
                      </button>
                    ))}
                  </div>
                  {view === "department" && (
                    <ToolbarSelect aria-label={t("Group by")} value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
                      {GROUPS.map((g) => <option key={g.value} value={g.value}>{t("Group by")}: {t(g.label)}</option>)}
                    </ToolbarSelect>
                  )}
                  {manyMonths && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-gray-300">
                      <input type="checkbox" checked={showMonths} onChange={(e) => setShowMonths(e.target.checked)} />
                      {t("Show months")}
                    </label>
                  )}
                  {monthsOn && (
                    <ToolbarSelect aria-label={t("Amount")} value={amountKey} onChange={(e) => setAmountKey(e.target.value as AmountKey)}>
                      {AMOUNTS.map((a) => <option key={a.value} value={a.value}>{t(a.label)}</option>)}
                    </ToolbarSelect>
                  )}
                </div>
                {monthsTable ?? (view === "employee" ? (
                <div className={`${CARD} overflow-x-auto`}>
                  <table className="w-full min-w-[860px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
                        <SortHead k="employeeName" label={t("Employee")} left />
                        <SortHead k="department" label={t("Department")} left />
                        <SortHead k="location" label={t("Location")} left />
                        {manyMonths && <th className={`${NUM} font-medium`}>{t("Months")}</th>}
                        <SortHead k="gross" label={t("Gross")} />
                        <SortHead k="incomeTax" label={t("Income tax")} />
                        <SortHead k="netPaid" label={t("Net paid")} />
                        <SortHead k="costToCompany" label={t("Cost to company")} />
                        <th className={`${NUM} font-medium`}>{t("Yearly CTC")}</th>
                      </tr>
                    </thead>
                    <tbody className="text-slate-800 dark:text-gray-200">
                      {sortedPeople.map((p) => (
                        <tr key={`${p.employeeId}-${p.department}`} className="border-b border-slate-100 dark:border-gray-800">
                          <td className="px-3 py-2">
                            <div className="text-slate-900 dark:text-white">{p.employeeName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-gray-400">{[p.employeeCode, p.designation].filter(Boolean).join(" · ")}</div>
                          </td>
                          <td className="px-3 py-2">{p.department}</td>
                          <td className="px-3 py-2">{p.location ?? "–"}</td>
                          {manyMonths && <td className={NUM}>{p.monthsPaid}</td>}
                          <td className={NUM}>{money(p.amounts.gross)}</td>
                          <td className={NUM}>{money(p.amounts.incomeTax)}</td>
                          <td className={NUM}>{money(p.amounts.netPaid)}</td>
                          <td className={NUM}>{money(p.amounts.costToCompany)}</td>
                          <td className={NUM}>{ctcOf(p)}</td>
                        </tr>
                      ))}
                      <tr className="font-semibold text-slate-900 dark:text-white">
                        <td className="px-3 py-2">{t("Total")} ({shown.employees})</td>
                        <td className="px-3 py-2"></td>
                        <td className="px-3 py-2"></td>
                        {manyMonths && <td className={NUM}></td>}
                        <td className={NUM}>{money(shown.totals.gross)}</td>
                        <td className={NUM}>{money(shown.totals.incomeTax)}</td>
                        <td className={NUM}>{money(shown.totals.netPaid)}</td>
                        <td className={NUM}>{money(shown.totals.costToCompany)}</td>
                        <td className={NUM}></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                ) : (
                <div className={`${CARD} overflow-x-auto`}>
                  <table className="w-full min-w-[760px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
                        <th className="px-3 py-2 text-left font-medium">{t(groupLabel)}</th>
                        <th className={`${NUM} font-medium`}>{t("People")}</th>
                        <th className={`${NUM} font-medium`}>{t("Gross")}</th>
                        <th className={`${NUM} font-medium`}>{t("Income tax")}</th>
                        <th className={`${NUM} font-medium`}>{t("Net paid")}</th>
                        <th className={`${NUM} font-medium`}>{t("Cost to company")}</th>
                        <th className={`${NUM} font-medium`}>{t("Avg yearly CTC")}</th>
                      </tr>
                    </thead>
                    <tbody className="text-slate-800 dark:text-gray-200">
                      {shown.departments.map((d) => {
                        const expanded = open.has(d.department);
                        return (
                          <React.Fragment key={d.department}>
                            <tr id={rowId(d.department)}
                              className={`border-b border-slate-100 transition-colors duration-700 dark:border-gray-800 ${flash === d.department ? "bg-cyan-100/70 dark:bg-cyan-900/40" : ""}`}>
                              <td className="px-3 py-2">
                                <button type="button" onClick={() => toggle(d.department)} aria-expanded={expanded}
                                  className="inline-flex items-center gap-1.5 font-medium text-slate-900 hover:text-cyan-700 dark:text-white">
                                  {expanded ? <ChevronDownIcon className="h-3.5 w-3.5" /> : <ChevronRightIcon className="h-3.5 w-3.5" />}
                                  {d.department}
                                </button>
                              </td>
                              <td className={NUM}>{d.employees}</td>
                              <td className={NUM}>{money(d.amounts.gross)}</td>
                              <td className={NUM}>{money(d.amounts.incomeTax)}</td>
                              <td className={NUM}>{money(d.amounts.netPaid)}</td>
                              <td className={NUM}>{money(d.amounts.costToCompany)}</td>
                              <td className={NUM}>{d.averageCtc ? lakhs(d.averageCtc) : "–"}</td>
                            </tr>
                            {expanded && d.people.map((p) => (
                              <tr key={p.employeeId} className="border-b border-slate-100 bg-slate-50/70 text-[13px] dark:border-gray-800 dark:bg-[#1f1f1f]">
                                <td className="py-1.5 pl-9 pr-3">
                                  <div className="text-slate-800 dark:text-gray-200">{p.employeeName}</div>
                                  <div className="text-[11px] text-slate-500 dark:text-gray-400">
                                    {[p.employeeCode, p.designation, groupBy !== "LOCATION" && groupBy !== "DEPARTMENT_LOCATION" ? p.location : "", manyMonths ? `${p.monthsPaid} ${t("months")}` : ""].filter(Boolean).join(" · ")}
                                  </div>
                                </td>
                                <td className={NUM}></td>
                                <td className={NUM}>{money(p.amounts.gross)}</td>
                                <td className={NUM}>{money(p.amounts.incomeTax)}</td>
                                <td className={NUM}>{money(p.amounts.netPaid)}</td>
                                <td className={NUM}>{money(p.amounts.costToCompany)}</td>
                                <td className={NUM}>{ctcOf(p)}</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        );
                      })}
                      <tr className="font-semibold text-slate-900 dark:text-white">
                        <td className="px-3 py-2">{t("Total")}</td>
                        <td className={NUM}>{shown.employees}</td>
                        <td className={NUM}>{money(shown.totals.gross)}</td>
                        <td className={NUM}>{money(shown.totals.incomeTax)}</td>
                        <td className={NUM}>{money(shown.totals.netPaid)}</td>
                        <td className={NUM}>{money(shown.totals.costToCompany)}</td>
                        <td className={NUM}></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                ))}
                <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
                  {t("Each salary counts in the department it was paid under. Cost to company is gross pay plus the employer's PF and ESI.")}
                </p>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default DepartmentSalaryPage;
