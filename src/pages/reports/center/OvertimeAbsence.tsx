import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ClockIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, money, monthLabel } from "../../Invoice/invoiceShared";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { language, t } from "../../../i18n/i18n";

interface Cell {
  department?: string | null;
  month: string;
  employees: number;
  overtimePay: number;
  overtimeHours?: number | null;
  lossOfPayDays: number;
  lossOfPayAmount: number;
  sickDays: number;
  sickCost: number;
  budget?: number | null;
}

interface Department {
  department: string;
  employees: number;
  grossPay: number;
  overtimePay: number;
  overtimeHours?: number | null;
  overtimeShare?: number | null;
  lossOfPayDays: number;
  lossOfPayAmount: number;
  sickDays: number;
  sickCost: number;
  budget?: number | null;
  overBudget?: number | null;
  months: Cell[];
}

interface Report {
  months: string[];
  departments: Department[];
  byMonth: Cell[];
  grossPay: number;
  overtimePay: number;
  overtimeHours?: number | null;
  lossOfPayDays: number;
  lossOfPayAmount: number;
  sickDays: number;
  sickCost: number;
  budget?: number | null;
  hoursKnown: boolean;
  currencies: string[];
  warnings: string[];
  // Every location paid in the period, for the filter
  locations?: string[];
}

interface BudgetLine {
  department: string;
  monthlyAmount: number | string;
}

type View = "department" | "month";
const MODULES = ["HRM"];

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Overtime & Absence": "العمل الإضافي والغياب",
  "All departments": "كل الأقسام",
  "All locations": "كل المواقع",
  "Overtime pay": "أجر العمل الإضافي",
  "Overtime hours": "ساعات العمل الإضافي",
  "Loss of pay": "خصم الغياب",
  "Sick leave cost": "تكلفة الإجازة المرضية",
  "Budget": "الميزانية",
  "Over budget": "فوق الميزانية",
  "Under budget": "تحت الميزانية",
  "of gross pay": "من إجمالي الأجر",
  "days": "أيام",
  "hours": "ساعات",
  "By department": "حسب القسم",
  "By month": "حسب الشهر",
  "Overtime pay by department": "أجر العمل الإضافي حسب القسم",
  "Overtime budgets": "ميزانيات العمل الإضافي",
  "Monthly overtime budget": "ميزانية العمل الإضافي الشهرية",
  "Save budgets": "حفظ الميزانيات",
  "Budgets saved": "تم حفظ الميزانيات",
  "Add department": "إضافة قسم",
  "Set budgets": "تحديد الميزانيات",
  "Some payroll runs in this period are waiting for approval, so their salaries are left out.": "بعض مسيرات الرواتب في هذه الفترة بانتظار الموافقة، لذا لم تُحتسب رواتبها.",
  "Overtime hours could not be read from the Attendance module for some months.": "تعذّرت قراءة ساعات العمل الإضافي من وحدة الحضور لبعض الأشهر.",
  "Some months are not locked in the Attendance module yet, so their overtime hours are not counted.": "بعض الأشهر لم تُقفل بعد في وحدة الحضور، لذا لا تُحتسب ساعات عملها الإضافي.",
  "Hours need the Attendance module (its locked months).": "تتطلب الساعات وحدة الحضور (أشهرها المقفلة).",
  "No overtime or absence in approved payroll runs of this period": "لا يوجد عمل إضافي أو غياب في رواتب معتمدة لهذه الفترة",
  "Overtime pay is every earning named overtime in the approved payroll runs; hours come from the Attendance module's locked months. Loss of pay is the pay held back for absent days and unpaid leave; sick leave cost is the paid sick days at the month's gross pay per working day. The budget is each department's monthly overtime budget times the months chosen.":
    "أجر العمل الإضافي هو كل استحقاق باسم العمل الإضافي في الرواتب المعتمدة؛ والساعات من الأشهر المقفلة في وحدة الحضور. خصم الغياب هو الأجر المحتجز عن أيام الغياب والإجازة غير المدفوعة؛ وتكلفة الإجازة المرضية هي أيام المرض المدفوعة بأجر الشهر الإجمالي لكل يوم عمل. والميزانية هي ميزانية القسم الشهرية للعمل الإضافي مضروبة في عدد الأشهر المختارة.",
};
const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const deptLabel = (d?: string | null) => (!d ? "—" : d === "No department" ? t(d) : d);
const qty = (v?: number | null) => (v == null ? "—" : num(v).toLocaleString(undefined, { maximumFractionDigits: 2 }));
const pct = (v?: number | null) => (v == null ? "—" : `${num(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`);

/** Overtime and absence cost by department and month, against overtime budgets (backlog 9.1.18, HR-6). */
const OvertimeAbsence: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "this-year"));
  const [department, setDepartment] = useState(params.get("department") ?? "");
  const [view, setView] = useState<View>("department");
  const [report, setReport] = useState<Report | null>(null);
  const [departments, setDepartments] = useState<string[]>([]);
  const [location, setLocation] = useState(params.get("location") ?? "");
  const [locations, setLocations] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [budgets, setBudgets] = useState<BudgetLine[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const from = period.from.slice(0, 7), to = period.to.slice(0, 7);

  const load = useCallback(async () => {
    if (!from || !to) return;
    try {
      setLoading(true);
      const res = await axios.get<Report>("/v1/api/payroll/reports/overtime-absence", {
        params: { from, to, department: department || undefined, location: location || undefined }, skipSessionExpiredHandling: true,
      } as object);
      const data = res.data && Array.isArray(res.data.departments) ? res.data : null;
      setReport(data);
      if (data && !department && !location) setDepartments(data.departments.map((d) => d.department).sort());
      if (data && Array.isArray(data.locations)) setLocations(data.locations);
    } catch (err) {
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the overtime and absence report"));
    } finally {
      setLoading(false);
    }
  }, [from, to, department, location]);

  useEffect(() => {
    load();
  }, [load]);

  const loadBudgets = useCallback(() => {
    axios.get<BudgetLine[]>("/v1/api/payroll/reports/overtime-absence/budgets", { skipSessionExpiredHandling: true } as object)
      .then((r) => setBudgets(Array.isArray(r.data) ? r.data : [])).catch(() => setBudgets([]));
  }, []);
  useEffect(loadBudgets, [loadBudgets]);

  useSyncedParams(setParams, { from: period.from, to: period.to, department: department || undefined, location: location || undefined });

  const startEditing = () => {
    const known = new Set(budgets.map((b) => b.department));
    const extra = departments.filter((d) => d !== "No department" && !known.has(d)).map((d) => ({ department: d, monthlyAmount: "" }));
    setBudgets([...budgets, ...extra]);
    setEditing(true);
  };

  const saveBudgets = async () => {
    try {
      setSaving(true);
      const lines = budgets.filter((b) => b.department.trim() && String(b.monthlyAmount).trim() !== "")
        .map((b) => ({ department: b.department.trim(), monthlyAmount: Number(b.monthlyAmount) }));
      const res = await axios.put<BudgetLine[]>("/v1/api/payroll/reports/overtime-absence/budgets", lines);
      setBudgets(Array.isArray(res.data) ? res.data : []);
      setEditing(false);
      ToasterService.success(tx("Budgets saved"));
      load();
    } catch (err) {
      ToasterService.error(apiError(err, "Failed to save the overtime budgets"));
    } finally {
      setSaving(false);
    }
  };

  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const cell = (v: React.ReactNode, cls = "text-slate-700") => <span className={`text-sm ${cls}`}>{v}</span>;
  const deptRows = useMemo(() => (report?.departments ?? []).map((d) => ({ ...d, id: d.department })), [report]);
  const monthRows = useMemo(() => (report?.byMonth ?? []).map((c) => ({ ...c, id: c.month })), [report]);
  const chart = (report?.departments ?? []).filter((d) => num(d.overtimePay) > 0).slice(0, 12)
    .map((d) => ({ key: d.department, label: deptLabel(d.department), value: num(d.overtimePay), display: money(d.overtimePay) }));
  const over = report?.budget == null ? null : num(report.overtimePay) - num(report.budget);

  const deptColumns: ColumnDef<Department & { id: string }>[] = [
    { key: "department", label: "Department", sortable: true, render: (r) => <span className="text-sm"><span className="font-semibold text-slate-900">{deptLabel(r.department)}</span><span className="block text-xs text-slate-500">{r.employees} {t("employees")}</span></span> },
    { key: "overtimePay", label: tx("Overtime pay"), ...right, sortValueGetter: (r) => num(r.overtimePay), render: (r) => <span className="text-sm"><span className="font-semibold text-slate-900">{money(r.overtimePay)}</span><span className="block text-xs text-slate-500">{pct(r.overtimeShare)} {tx("of gross pay")}</span></span> },
    { key: "overtimeHours", label: tx("Overtime hours"), ...right, sortValueGetter: (r) => num(r.overtimeHours), render: (r) => cell(qty(r.overtimeHours)) },
    {
      key: "budget", label: tx("Budget"), ...right, sortValueGetter: (r) => num(r.overBudget),
      render: (r) => (r.budget == null ? cell("—", "text-slate-400") : (
        <span className="text-sm">{money(r.budget)}
          <span className={`block text-xs ${num(r.overBudget) > 0 ? "font-semibold text-red-600" : "text-green-700"}`}>
            {num(r.overBudget) > 0 ? `${tx("Over budget")} ${money(r.overBudget)}` : `${tx("Under budget")} ${money(-num(r.overBudget))}`}
          </span>
        </span>
      )),
    },
    { key: "lossOfPayAmount", label: tx("Loss of pay"), ...right, sortValueGetter: (r) => num(r.lossOfPayAmount), render: (r) => <span className="text-sm">{money(r.lossOfPayAmount)}<span className="block text-xs text-slate-500">{qty(r.lossOfPayDays)} {tx("days")}</span></span> },
    { key: "sickCost", label: tx("Sick leave cost"), ...right, sortValueGetter: (r) => num(r.sickCost), render: (r) => <span className="text-sm">{money(r.sickCost)}<span className="block text-xs text-slate-500">{qty(r.sickDays)} {tx("days")}</span></span> },
  ];

  const monthColumns: ColumnDef<Cell & { id: string }>[] = [
    { key: "month", label: "Month", sortable: true, render: (r) => cell(monthLabel(r.month), "font-semibold text-slate-900") },
    { key: "employees", label: "Employees", ...right, render: (r) => cell(r.employees) },
    { key: "overtimePay", label: tx("Overtime pay"), ...right, sortValueGetter: (r) => num(r.overtimePay), render: (r) => cell(money(r.overtimePay), "font-semibold text-slate-900") },
    { key: "overtimeHours", label: tx("Overtime hours"), ...right, sortValueGetter: (r) => num(r.overtimeHours), render: (r) => cell(report?.hoursKnown ? qty(r.overtimeHours) : "—") },
    { key: "lossOfPayAmount", label: tx("Loss of pay"), ...right, sortValueGetter: (r) => num(r.lossOfPayAmount), render: (r) => <span className="text-sm">{money(r.lossOfPayAmount)}<span className="block text-xs text-slate-500">{qty(r.lossOfPayDays)} {tx("days")}</span></span> },
    { key: "sickCost", label: tx("Sick leave cost"), ...right, sortValueGetter: (r) => num(r.sickCost), render: (r) => <span className="text-sm">{money(r.sickCost)}<span className="block text-xs text-slate-500">{qty(r.sickDays)} {tx("days")}</span></span> },
  ];

  const exportDept: ReportColumn<Department & { id: string }>[] = [
    { label: "Department", value: (r) => deptLabel(r.department) },
    { label: "Employees", value: (r) => r.employees, format: "number" },
    { label: tx("Overtime pay"), value: (r) => num(r.overtimePay), format: "money" },
    { label: tx("Overtime hours"), value: (r) => (r.overtimeHours == null ? "" : num(r.overtimeHours)), format: "number" },
    { label: tx("Budget"), value: (r) => (r.budget == null ? "" : num(r.budget)), format: "money" },
    { label: tx("Over budget"), value: (r) => (r.overBudget == null ? "" : num(r.overBudget)), format: "money" },
    { label: `${tx("Loss of pay")} (${tx("days")})`, value: (r) => num(r.lossOfPayDays), format: "number" },
    { label: tx("Loss of pay"), value: (r) => num(r.lossOfPayAmount), format: "money" },
    { label: `${tx("Sick leave cost")} (${tx("days")})`, value: (r) => num(r.sickDays), format: "number" },
    { label: tx("Sick leave cost"), value: (r) => num(r.sickCost), format: "money" },
  ];
  const exportMonth: ReportColumn<Cell & { id: string }>[] = [
    { label: "Month", value: (r) => monthLabel(r.month) },
    { label: "Employees", value: (r) => r.employees, format: "number" },
    { label: tx("Overtime pay"), value: (r) => num(r.overtimePay), format: "money" },
    { label: tx("Overtime hours"), value: (r) => (report?.hoursKnown ? num(r.overtimeHours) : ""), format: "number" },
    { label: `${tx("Loss of pay")} (${tx("days")})`, value: (r) => num(r.lossOfPayDays), format: "number" },
    { label: tx("Loss of pay"), value: (r) => num(r.lossOfPayAmount), format: "money" },
    { label: `${tx("Sick leave cost")} (${tx("days")})`, value: (r) => num(r.sickDays), format: "number" },
    { label: tx("Sick leave cost"), value: (r) => num(r.sickCost), format: "money" },
  ];
  const empty = (
    <div className="flex flex-col items-center justify-center py-8">
      <ClockIcon className="mb-3 h-12 w-12 text-gray-400" />
      <p className="text-sm text-gray-500">{tx("No overtime or absence in approved payroll runs of this period")}</p>
    </div>
  );

  return (
    <>
      <PageMeta title={tx("Overtime & Absence")} description="Overtime and absence cost by department and month" />
      <PageBreadcrumb pageTitle={tx("Overtime & Absence")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={editing ? () => setEditing(false) : startEditing}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              {editing ? t("Cancel") : tx("Set budgets")}
            </button>
            {view === "department"
              ? <ExportButtons modules={MODULES} disabled={loading || deptRows.length === 0} report={{ title: tx("Overtime & Absence"), period, columns: exportDept, rows: deptRows }} />
              : <ExportButtons modules={MODULES} disabled={loading || monthRows.length === 0} report={{ title: tx("Overtime & Absence"), period, columns: exportMonth, rows: monthRows }} />}
          </div>
        }>
          <PeriodPicker value={period} onChange={setPeriod} />
          <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={department} aria-label={t("Department")}
            onChange={(e) => setDepartment(e.target.value)}>
            <option value="">{tx("All departments")}</option>
            {departments.map((d) => <option key={d} value={d}>{deptLabel(d)}</option>)}
          </select>
          {locations.length > 0 && (
            <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={location} aria-label={t("Location")}
              onChange={(e) => setLocation(e.target.value)}>
              <option value="">{tx("All locations")}</option>
              {locations.map((l) => <option key={l} value={l}>{l === "No location" ? t(l) : l}</option>)}
            </select>
          )}
        </FilterBar>

        <ReportWarnings warnings={report?.warnings?.map((w) => tx(w))} />

        {editing && (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">{tx("Overtime budgets")}</h3>
            <div className="space-y-2">
              {budgets.map((b, i) => (
                <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_200px_auto] sm:items-end">
                  <label className="text-xs text-slate-600">{t("Department")}
                    <input className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={b.department}
                      onChange={(e) => setBudgets(budgets.map((x, j) => (j === i ? { ...x, department: e.target.value } : x)))} />
                  </label>
                  <label className="text-xs text-slate-600">{tx("Monthly overtime budget")}
                    <input type="number" min="0" step="0.01" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-right text-sm" value={b.monthlyAmount}
                      onChange={(e) => setBudgets(budgets.map((x, j) => (j === i ? { ...x, monthlyAmount: e.target.value } : x)))} />
                  </label>
                  <button type="button" className="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50" onClick={() => setBudgets(budgets.filter((_, j) => j !== i))}>
                    {t("Remove")}
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                onClick={() => setBudgets([...budgets, { department: "", monthlyAmount: "" }])}>{tx("Add department")}</button>
              <button type="button" disabled={saving} className="rounded-lg bg-cyan-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50"
                onClick={saveBudgets}>{tx("Save budgets")}</button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Overtime pay")} tone="cyan" value={money(report?.overtimePay)}
            hint={report?.hoursKnown ? `${qty(report?.overtimeHours)} ${tx("hours")}` : tx("Hours need the Attendance module (its locked months).")} />
          <TotalCard label={tx("Budget")} tone={over != null && over > 0 ? "red" : "green"} value={report?.budget == null ? "—" : money(report.budget)}
            hint={over == null ? "" : over > 0 ? `${tx("Over budget")} ${money(over)}` : `${tx("Under budget")} ${money(-over)}`} />
          <TotalCard label={tx("Loss of pay")} tone="slate" value={money(report?.lossOfPayAmount)} hint={`${qty(report?.lossOfPayDays)} ${tx("days")}`} />
          <TotalCard label={tx("Sick leave cost")} tone="red" value={money(report?.sickCost)} hint={`${qty(report?.sickDays)} ${tx("days")}`} />
        </div>

        <BarList title={tx("Overtime pay by department")} rows={chart} empty={loading ? "Loading…" : tx("No overtime or absence in approved payroll runs of this period")} />

        <p className="text-xs text-slate-500">
          {tx("Overtime pay is every earning named overtime in the approved payroll runs; hours come from the Attendance module's locked months. Loss of pay is the pay held back for absent days and unpaid leave; sick leave cost is the paid sick days at the month's gross pay per working day. The budget is each department's monthly overtime budget times the months chosen.")}
        </p>

        <div className="flex flex-wrap gap-2">
          {(["department", "month"] as View[]).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${view === v ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              {v === "department" ? tx("By department") : tx("By month")}
            </button>
          ))}
        </div>

        {view === "department"
          ? <ReusableTable data={deptRows} columns={deptColumns} pageSize={25} loading={loading} emptyState={empty} />
          : <ReusableTable data={monthRows} columns={monthColumns} pageSize={25} loading={loading} emptyState={empty} />}
      </div>
    </>
  );
};

export default OvertimeAbsence;
