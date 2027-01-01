import React, { useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Building2,
  DollarSign,
  UserCheck,
  CreditCard,
  FileText,
  TrendingUp,
  FolderOpen,
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  BarChart3,
  UserPlus,
  UserMinus,
  ShieldAlert,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from "recharts";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import {
  CHART_GRID, CHART_GRID_V, CHART_AXIS, CHART_HOVER, CHART_COLORS, ChartBox, DashboardLayout, EmptyState, KpiCard, ModuleTiles, Panel, TABLE_CELL, TABLE_HEAD,
  countOf, formatDate, formatMoney, formatNumber, getList, isoDate, listOf, parseDate, titleCase, useDashboardSources,
} from "../Dashboard/dashboardKit";

import { cardPath } from "../Dashboard/cardViews";
import { t } from "../../i18n/i18n";
import CurrencyChoice from "./CurrencyChoice";
import { currenciesOf, moneyPerCurrency, runPay, totalPerCurrency, type CurrencyAmount } from "./payCurrency";
// Live HRMS and payroll overview built from the payroll service.

interface Employee {
  id: number;
  department?: { id?: number; name?: string } | null;
  joiningDate?: string;
  exitDate?: string;
  active?: boolean;
  isActive?: boolean;
  salary?: unknown;
}

interface PayrollBatch {
  batchReference?: string;
  salaryMonth?: string | [number, number];
  employeeCount?: number;
  totalSalaryAmount?: number;
  /** What the run pays in each currency (the total adds them up). */
  totals?: CurrencyAmount[] | null;
  status?: string;
  startDate?: string;
  completedDate?: string;
}

interface DepartmentSummary {
  departmentName?: string;
  currency?: string | null;
  totalEmployees?: number;
  totalNetSalary?: number;
}

const PAYROLL = "/v1/api/payroll";

/** salaryMonth arrives as "2026-06" (or [2026, 6] if dates are written as arrays). */
const monthOf = (batch: PayrollBatch) => {
  const m = batch.salaryMonth;
  if (Array.isArray(m)) return `${m[0]}-${String(m[1]).padStart(2, "0")}`;
  return String(m ?? "").slice(0, 7);
};
const monthLabel = (key: string, withYear = false) => {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key || "—";
  return new Date(y, m - 1, 1).toLocaleString(undefined, withYear ? { month: "long", year: "numeric" } : { month: "short" });
};

const SOURCES = {
  // Employees are in the common service, their salaries in payroll
  employees: async () => {
    const [employees, salaries] = await Promise.all([
      getList<Employee>(`/v1/api/common/employee/all?includeInactive=true`),
      getList<{ employeeId?: number }>(`${PAYROLL}/employee-salaries`),
    ]);
    const withSalary = new Map(salaries.map((s) => [s.employeeId, s]));
    return employees.map((e) => ({ ...e, salary: withSalary.get(e.id) }));
  },
  departments: () => countOf(`/v1/api/common/department/listAll`),
  // Payroll runs, plus the department split of the latest completed run
  payroll: async () => {
    const batches = await getList<PayrollBatch>(`${PAYROLL}/getPayrollBatchInfo`);
    const latest = [...batches].filter((b) => b.status === "COMPLETED").sort((a, b) => monthOf(b).localeCompare(monthOf(a)))[0];
    let byDepartment: DepartmentSummary[] = [];
    if (latest) {
      try {
        const { data } = await axios.get(`${PAYROLL}/reports/department-summary`, { params: { payrollMonth: monthOf(latest) } });
        byDepartment = listOf<DepartmentSummary>(data);
      } catch {
        byDepartment = []; // the chart falls back to headcount by department
      }
    }
    return { batches, latest, byDepartment };
  },
  structures: () => countOf(`${PAYROLL}/salary-structures`),
  documents: () => countOf(`${PAYROLL}/empdocuments/getAllEmployeeDocs`),
  // Expired or expiring within 30 days (HR-1)
  expiring: () => countOf(`${PAYROLL}/empdocuments/expiring?withinDays=30`),
};
const LABELS: Record<keyof typeof SOURCES, string> = {
  employees: "employees",
  departments: "departments",
  payroll: "payroll runs",
  structures: "salary structures",
  documents: "employee documents",
  expiring: "expiring documents",
};

const isActive = (e: Employee) => (e.active ?? e.isActive) !== false;

const PayrollHrmsDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { loading, data, failed } = useDashboardSources(SOURCES, LABELS);

  const employees = (data.employees as Employee[] | undefined) ?? [];
  const payroll = data.payroll as { batches: PayrollBatch[]; latest?: PayrollBatch; byDepartment: DepartmentSummary[] } | undefined;
  const batches = payroll?.batches ?? [];
  const latest = payroll?.latest;
  const departments = typeof data.departments === "number" ? data.departments : null;
  const active = employees.filter(isActive);

  const today = new Date();
  const monthKey = isoDate(today).slice(0, 7);
  const in30Days = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);

  // Salaries paid in several currencies: the charts show one at a time, the company's own first
  const [chosenCurrency, setChosenCurrency] = useState("");
  const payOf = (run: PayrollBatch) => runPay(run.totals, run.totalSalaryAmount);
  const trendMonths = useMemo(() => {
    const byMonth = new Map<string, PayrollBatch[]>();
    batches.filter((b) => b.status === "COMPLETED").forEach((b) => byMonth.set(monthOf(b), [...(byMonth.get(monthOf(b)) ?? []), b]));
    return [...byMonth.keys()].sort().slice(-6).map((key) => ({ key, runs: byMonth.get(key)! }));
  }, [batches]);
  const currencies = currenciesOf([
    ...trendMonths.flatMap(({ runs }) => runs.flatMap(payOf)).filter((pay) => Number(pay.amount)).map((pay) => pay.currency),
    ...(payroll?.byDepartment ?? []).map((d) => d.currency),
  ]);
  const currency = currencies.includes(chosenCurrency) ? chosenCurrency : currencies[0];
  const several = currencies.length > 1;
  const inCurrency = <T,>(items: T[], code: (item: T) => string | null | undefined, amount: (item: T) => unknown) =>
    totalPerCurrency(items, code, amount).find((total) => total.currency === currency)?.amount ?? 0;
  // A month with several runs (a correction, a full and final) is their sum
  const trend = trendMonths.map(({ key, runs }) => ({
    month: monthLabel(key),
    amount: inCurrency(runs.flatMap(payOf), (pay) => pay.currency, (pay) => pay.amount),
    employees: runs.reduce((people, run) => people + (Number(run.employeeCount) || 0), 0),
  }));

  // Net payroll per department for the latest run; headcount per department when there is no run yet
  const departmentChart = useMemo(() => {
    if (payroll?.byDepartment?.length) {
      return [...new Set(payroll.byDepartment.map((d) => d.departmentName || "Unassigned"))]
        .map((name) => ({ name, rows: payroll.byDepartment.filter((d) => (d.departmentName || "Unassigned") === name) }))
        .map(({ name, rows }) => ({
          name,
          value: totalPerCurrency(rows, (d) => d.currency, (d) => d.totalNetSalary).find((total) => total.currency === currency)?.amount ?? 0,
          count: totalPerCurrency(rows, (d) => d.currency, (d) => d.totalEmployees).find((total) => total.currency === currency)?.amount ?? 0,
        }))
        .filter((d) => !several || d.count > 0)
        .sort((a, b) => b.value - a.value).slice(0, 6);
    }
    const byDept = new Map<string, number>();
    active.forEach((e) => {
      const name = e.department?.name || "Unassigned";
      byDept.set(name, (byDept.get(name) ?? 0) + 1);
    });
    return [...byDept.entries()].map(([name, count]) => ({ name, value: count, count })).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [payroll, active, currency, several]);
  const departmentChartIsMoney = Boolean(payroll?.byDepartment?.length);

  const recentRuns = [...batches].sort((a, b) => monthOf(b).localeCompare(monthOf(a)) || String(b.startDate ?? "").localeCompare(String(a.startDate ?? ""))).slice(0, 4);

  const attention = [
    { title: "Salary not set", count: active.filter((e) => !e.salary).length, icon: CreditCard, tone: "text-blue-600 bg-blue-50", route: "/employeeSalary" },
    { title: "No department", count: active.filter((e) => !e.department).length, icon: Building2, tone: "text-orange-600 bg-orange-50", route: "/employeeRecords" },
    { title: "Joined this month", count: employees.filter((e) => String(e.joiningDate ?? "").slice(0, 7) === monthKey).length, icon: UserPlus, tone: "text-emerald-600 bg-emerald-50", route: "/employeeRecords" },
    {
      title: "Leaving in 30 days",
      count: employees.filter((e) => {
        const exit = parseDate(e.exitDate);
        return exit !== null && exit >= new Date(today.getFullYear(), today.getMonth(), today.getDate()) && exit <= in30Days;
      }).length,
      icon: UserMinus, tone: "text-purple-600 bg-purple-50", route: "/exit-management",
    },
    { title: "Documents expiring in 30 days", count: typeof data.expiring === "number" ? (data.expiring as number) : 0, icon: ShieldAlert, tone: "text-red-600 bg-red-50", route: "/expiring-documents" },
  ];

  const count = (key: "structures" | "documents") => (typeof data[key] === "number" ? (data[key] as number) : null);
  const tiles = [
    { name: "Employee Records", count: data.employees ? employees.length : null, icon: Users, route: "/employeeRecords", tone: "blue" as const },
    { name: "Departments", count: departments, icon: Building2, route: "/employeeDepartments", tone: "emerald" as const },
    { name: "Compensation", icon: DollarSign, route: "/employeeCompensation", tone: "orange" as const },
    { name: "Employee Salary", count: data.employees ? active.filter((e) => e.salary).length : null, icon: CreditCard, route: "/employeeSalary", tone: "purple" as const },
    { name: "Salary Structure", count: count("structures"), icon: FileText, route: "/salaryStructure", tone: "indigo" as const },
    { name: "Payslips", icon: Calendar, route: "/employeePayslips", tone: "pink" as const },
    { name: "Payroll Summary", icon: BarChart3, route: "/payrollSummary", tone: "teal" as const },
    { name: "Documents", count: count("documents"), icon: FolderOpen, route: "/employeeDocuments", tone: "red" as const },
  ];

  const latestMonth = latest ? monthOf(latest) : "";
  const summaryPath = latestMonth ? `/payrollSummary?month=${latestMonth}` : "/payrollSummary";
  const latestPay = latest ? payOf(latest) : [];
  const latestCount = Number(latest?.employeeCount) || 0;
  // One currency: the run's total over its people. Several: each currency over the people paid in it that month.
  const netByCurrency = totalPerCurrency(payroll?.byDepartment ?? [], (d) => d.currency, (d) => d.totalNetSalary);
  const peopleByCurrency = totalPerCurrency(payroll?.byDepartment ?? [], (d) => d.currency, (d) => d.totalEmployees);
  const averagePay: CurrencyAmount[] = new Set(latestPay.map((pay) => pay.currency)).size > 1
    ? netByCurrency.map((net, i) => ({ currency: net.currency, amount: peopleByCurrency[i].amount ? net.amount / peopleByCurrency[i].amount : 0 }))
    : latestPay.map((pay) => ({ currency: pay.currency, amount: latestCount ? Number(pay.amount) / latestCount : 0 }));
  // Two or more figures in a card made for one: smaller, and whole on hover
  const figures = (text: string) => (text.includes(" · ") ? <span className="text-base" title={text}>{text}</span> : text);

  return (
    <>
      <PageMeta title={t("HRMS Dashboard")} description="Payroll and employee overview" />
      <PageBreadcrumb pageTitle="HRMS Dashboard" />

      <DashboardLayout
        failed={failed}
        links={<ModuleTiles tiles={tiles} loading={loading} />}
        kpis={
          <>
          <KpiCard label={t("Active Employees")} value={data.employees ? formatNumber(active.length) : "—"} hint={data.employees ? `${formatNumber(employees.length)} on record` : undefined} icon={Users} tone="blue" loading={loading} to={cardPath("employees-active")} />
          <KpiCard label={t("Monthly Payroll")} value={latest ? figures(moneyPerCurrency(latestPay, { compact: true })) : "—"} hint={latest ? `Last run: ${monthLabel(latestMonth, true)}` : t("No completed payroll run yet")} icon={TrendingUp} tone="emerald" loading={loading} to={summaryPath} />
          <KpiCard label={t("Avg Salary")} value={latest && latestCount && averagePay.length ? figures(moneyPerCurrency(averagePay, { whole: true })) : "—"} hint={latest ? `${formatNumber(latestCount)} employees paid` : undefined} icon={DollarSign} tone="orange" loading={loading} to={summaryPath} />
          <KpiCard label={t("Departments")} value={departments === null ? "—" : formatNumber(departments)} icon={Building2} tone="purple" loading={loading} to="/employeeDepartments" />
          </>
        }
      >
          <Panel title={t("Payroll Trend")} subtitle={t("Completed payroll runs (last 6)")} icon={TrendingUp} iconClass="text-emerald-500"
            action={<CurrencyChoice currencies={currencies} value={currency} onChange={setChosenCurrency} />}>
            {trend.length === 0 ? (
              <EmptyState loading={loading}>{t("No completed payroll runs yet.")}</EmptyState>
            ) : (
              <ChartBox><ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend}>
                  <defs>
                    <linearGradient id="payrollGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...CHART_GRID} />
                  <XAxis dataKey="month" {...CHART_AXIS} />
                  <YAxis {...CHART_AXIS} tickFormatter={(v) => formatMoney(Number(v), currency, true)} width={70} />
                  <Tooltip {...CHART_HOVER}
                    formatter={(value, _name, item) => [`${formatMoney(Number(value), currency)}${several ? "" : ` · ${item?.payload?.employees ?? 0} employees`}`, "Payroll"]} />
                  <Area type="monotone" dataKey="amount" stroke="#10b981" strokeWidth={2} fill="url(#payrollGradient)" />
                </AreaChart>
              </ResponsiveContainer></ChartBox>
            )}
          </Panel>

          <Panel title={t("By Department")} subtitle={departmentChartIsMoney ? `Net payroll, ${monthLabel(latestMonth, true)}` : t("Active employees per department")} icon={Building2} iconClass="text-cyan-500"
            action={departmentChartIsMoney && <CurrencyChoice currencies={currencies} value={currency} onChange={setChosenCurrency} />}>
            {departmentChart.length === 0 ? (
              <EmptyState loading={loading}>{t("No employees yet.")}</EmptyState>
            ) : (
              <ChartBox><ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentChart} layout="vertical" margin={{ left: 60 }}>
                  <CartesianGrid {...CHART_GRID_V} />
                  <XAxis type="number" {...CHART_AXIS} allowDecimals={false}
                    tickFormatter={(v) => (departmentChartIsMoney ? formatMoney(Number(v), currency, true) : String(v))} />
                  <YAxis type="category" dataKey="name" {...CHART_AXIS} width={100} />
                  <Tooltip {...CHART_HOVER}
                    formatter={(value, _name, item) => departmentChartIsMoney
                      ? [`${formatMoney(Number(value), currency)} · ${item?.payload?.count ?? 0} employees`, "Net payroll"]
                      : [value, "Employees"]} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={28}>
                    {departmentChart.map((d, index) => <Cell key={d.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer></ChartBox>
            )}
          </Panel>

          <Panel title={t("Recent Payroll Runs")} subtitle={t("Latest batches from the payroll engine")} bodyClass="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-800">
              <thead className="bg-gray-50 dark:bg-gray-800/60">
                <tr>
                  <th className={TABLE_HEAD}>{t("Month")}</th>
                  <th className={TABLE_HEAD}>{t("Processed")}</th>
                  <th className={TABLE_HEAD}>{t("Total")}</th>
                  <th className={TABLE_HEAD}>{t("Employees")}</th>
                  <th className={TABLE_HEAD}>{t("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {recentRuns.length === 0 && (
                  <tr><td colSpan={5} className={`${TABLE_CELL} text-center`}>{t(loading ? "Loading…" : "No payroll runs yet.")}</td></tr>
                )}
                {recentRuns.map((run) => (
                  <tr key={run.batchReference ?? monthOf(run)} className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40">
                    <td className={`${TABLE_CELL} font-medium text-gray-900 dark:text-white`}>{monthLabel(monthOf(run), true)}</td>
                    <td className={TABLE_CELL}>{formatDate(run.completedDate || run.startDate)}</td>
                    <td className={`${TABLE_CELL} font-medium text-gray-900 dark:text-white`}>
                      {run.status !== "COMPLETED" && !Number(run.totalSalaryAmount) ? "—" : moneyPerCurrency(payOf(run), { compact: true })}
                    </td>
                    <td className={TABLE_CELL}>{formatNumber(Number(run.employeeCount) || 0)}</td>
                    <td className={TABLE_CELL}>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${run.status === "COMPLETED" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
                        {run.status === "COMPLETED" ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                        {titleCase(run.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title={t("Needs Attention")} subtitle={t("From the employee records")} icon={AlertCircle} iconClass="text-amber-500">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {attention.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.title} type="button" onClick={() => navigate(item.route)}
                    className="flex items-center gap-3 rounded-lg border border-gray-100 p-3 text-left transition hover:shadow-sm dark:border-gray-800">
                    <div className={`rounded-lg p-2 ${item.tone}`}><Icon className="h-5 w-5" /></div>
                    <div>
                      <p className="text-xl font-bold text-gray-900 dark:text-white">{loading ? "…" : data.employees ? formatNumber(item.count) : "—"}</p>
                      <p className="text-xs text-gray-500">{item.title}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 flex items-center gap-1 text-xs text-gray-400">
              <UserCheck className="h-3.5 w-3.5" /> {t("Salary and department counts cover active employees only.")}
            </p>
          </Panel>
      </DashboardLayout>
    </>
  );
};

export default PayrollHrmsDashboard;
