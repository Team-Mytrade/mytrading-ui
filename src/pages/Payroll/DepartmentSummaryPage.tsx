import React, { useState, useEffect } from "react";
import axios from "axios";
import { BuildingOfficeIcon, ChartBarIcon, UserGroupIcon, BanknotesIcon } from "@heroicons/react/24/outline";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import Table from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import { CARD, CARD_TITLE, PAGE_BODY, STATS_ROW } from "./hrmsUi";
import MonthSwitcher from "../../components/common/MonthSwitcher";
import ToolbarSelect from "../../components/common/ToolbarSelect";
import { todayIso } from "../../utils/localDate";
import { formatMoney, formatNumber as companyFormatNumber } from "../../company/format";

import { t } from "../../i18n/i18n";
import CurrencyChoice from "./CurrencyChoice";
import { currenciesOf, moneyPerCurrency, oneRowPerCurrency } from "./payCurrency";
import LoadProblem from "../../components/common/LoadProblem";
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658'];

// One department (or location) in one currency
interface DepartmentRow {
    id?: number;
    departmentName?: string;
    department?: string;
    currency?: string | null;
    employeeCount?: number;
    totalEmployees?: number;
    totalGrossSalary?: number;
    grossSalary?: number;
    totalNetSalary?: number;
    netSalary?: number;
    totalEarnings?: number;
    totalDeductions?: number;
    deductions?: number;
    averageGrossSalary?: number;
    averageNetSalary?: number;
}

const DepartmentSummaryPage: React.FC = () => {
    const [salaryMonth, setSalaryMonth] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    const [departmentSummary, setDepartmentSummary] = useState<DepartmentRow[]>([]);
    // Narrow to one location, and group by department (as before), location, or both ("Engineering · Bengaluru")
    const [location, setLocation] = useState("");
    const [groupBy, setGroupBy] = useState<"DEPARTMENT" | "LOCATION" | "DEPARTMENT_LOCATION">("DEPARTMENT");
    const [locations, setLocations] = useState<string[]>([]);
    const groupLabel = groupBy === "LOCATION" ? "Location" : groupBy === "DEPARTMENT_LOCATION" ? "Department and location" : "Department";
    const [currency, setCurrency] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (salaryMonth) {
            fetchDepartmentSummary();
        }
    }, [salaryMonth, location, groupBy]);

    // The month's locations, for the filter
    useEffect(() => {
        if (!salaryMonth) return;
        axios.get(`/v1/api/payroll/reports/department-summary`, { params: { payrollMonth: salaryMonth, groupBy: "LOCATION" } })
            .then((res) => setLocations((Array.isArray(res.data) ? res.data : []).map((r: any) => r.departmentName).filter(Boolean).filter((name: string, i: number, all: string[]) => all.indexOf(name) === i).sort()))
            .catch(() => setLocations([]));
    }, [salaryMonth]);

    const fetchDepartmentSummary = async () => {
        setLoading(true);
        setError(null);
        try {
            const deptRes = await axios.get(`/v1/api/payroll/reports/department-summary`, {
                params: { payrollMonth: salaryMonth, ...(location ? { location } : {}), ...(groupBy !== "DEPARTMENT" ? { groupBy } : {}) }
            });

            if (deptRes.status === 200 || deptRes.status === 201) {
                const data = deptRes.data;
                setDepartmentSummary(Array.isArray(data) ? data : []);
            } else {
                throw new Error("Failed to fetch department summary.");
            }
        } catch (err: any) {
            console.error("Failed to fetch department summary:", err);
            setError("The department summary could not be loaded");
            setDepartmentSummary([]);
        } finally {
            setLoading(false);
        }
    };

    const formatCurrency = (val: number | null | undefined, code: string) => {
        if (val === null || val === undefined || isNaN(val)) return formatMoney(0, { currency: code });
        return formatMoney(Number(val), { currency: code });
    };

    const formatNumber = (val: any) => {
        if (val === null || val === undefined || isNaN(val)) return '0';
        return companyFormatNumber(Number(val));
    };

    // A department paid in more than one currency has a row for each, next to each other; they are never added up
    const nameOf = (d: DepartmentRow): string => d.departmentName || d.department || 'Unknown';
    const byCurrency = oneRowPerCurrency<DepartmentRow>(departmentSummary, nameOf, ['employeeCount', 'totalEmployees', 'totalGrossSalary', 'grossSalary', 'totalNetSalary', 'netSalary',
        'totalEarnings', 'totalDeductions', 'deductions']);
    const departments = [...new Set(byCurrency.map(nameOf))];
    const currencies = currenciesOf(byCurrency.map((d) => d.currency));
    const rows = departments.flatMap((name) => currencies.flatMap((code) => byCurrency.filter((d) => nameOf(d) === name && d.currency === code)));
    const shownCurrency = currencies.includes(currency) ? currency : currencies[0];
    const inShownCurrency = rows.filter((d) => d.currency === shownCurrency);
    const employeesOf = (d: DepartmentRow): number => d.employeeCount || d.totalEmployees || 0;
    const totalEmployees = rows.reduce((sum, d) => sum + employeesOf(d), 0);
    const totalGross = moneyPerCurrency(rows.map((d) => ({ currency: d.currency, amount: d.totalGrossSalary || d.grossSalary })));
    const totalNet = moneyPerCurrency(rows.map((d) => ({ currency: d.currency, amount: d.totalNetSalary || d.netSalary })));
    const headcount = departments.map((name) => ({ name, value: rows.filter((d) => nameOf(d) === name).reduce((sum, d) => sum + employeesOf(d), 0) })).filter((d) => d.value > 0);
    // The drawer lists every field: the ones without a column as text with the row's currency
    const tableRows = rows.map((d, i) => {
        const average = (total?: number) => formatCurrency(employeesOf(d) ? (total || 0) / employeesOf(d) : 0, d.currency);
        return {
            ...d, id: d.id || i,
            ...(d.totalEarnings == null ? {} : { totalEarnings: formatCurrency(d.totalEarnings, d.currency) }),
            ...(d.averageGrossSalary == null ? {} : { averageGrossSalary: average(d.totalGrossSalary) }),
            ...(d.averageNetSalary == null ? {} : { averageNetSalary: average(d.totalNetSalary) }),
        };
    });

    return (
        <>
            <PageMeta title={t("Department Summary")} description="Overview of department-wise payroll metrics" />
            <PageBreadcrumb
                pageTitle="Department Summary"
                actions={
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <MonthSwitcher value={salaryMonth} onChange={setSalaryMonth} max={todayIso().slice(0, 7)} ariaLabel={t("Payroll month")} />
                        <ToolbarSelect aria-label={t("Location")} value={location} onChange={(e) => setLocation(e.target.value)}>
                            <option value="">{t("All locations")}</option>
                            {locations.map((l) => <option key={l} value={l}>{l === "No location" ? t(l) : l}</option>)}
                        </ToolbarSelect>
                        <ToolbarSelect aria-label={t("Group by")} value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}>
                            <option value="DEPARTMENT">{t("Group by")}: {t("Department")}</option>
                            <option value="LOCATION">{t("Group by")}: {t("Location")}</option>
                            <option value="DEPARTMENT_LOCATION">{t("Group by")}: {t("Department and location")}</option>
                        </ToolbarSelect>
                    </div>
                }
            />

            <div className={PAGE_BODY}>
                {loading ? (
                    <div className={`${CARD} py-12 text-center text-sm text-gray-500 dark:text-gray-400`}>{t("Loading department summary...")}</div>
                ) : error ? (
                    <LoadProblem message={error} onRetry={fetchDepartmentSummary} size="page" card />
                ) : departmentSummary.length === 0 ? (
                    <div className={`${CARD} flex flex-col items-center justify-center py-14 text-center`}>
                        <ChartBarIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
                        <p className="text-sm text-gray-500 dark:text-slate-400">{`No department summary data available for ${salaryMonth}.`}</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className={STATS_ROW}>
                            <StatsCard label={t("Departments")} value={departments.length} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<BuildingOfficeIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Employees")} value={formatNumber(totalEmployees)} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<UserGroupIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Payroll Cost (Gross)")} value={totalGross} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" icon={<BanknotesIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Net Paid")} value={totalNet} gradient="from-blue-50 to-cyan-50" borderColor="border-blue-100" labelColor="text-blue-600" icon={<BanknotesIcon className="h-5 w-5" />} onRefresh={fetchDepartmentSummary} />
                        </div>

                        {/* Charts Section */}
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            {/* Bar Chart */}
                            <div className={`${CARD} p-4 lg:col-span-2`}>
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className={CARD_TITLE}>{t("Salary Breakdown by Department")}</h3>
                                    <CurrencyChoice currencies={currencies} value={shownCurrency} onChange={setCurrency} />
                                </div>
                                <div className="h-80 w-full overflow-x-auto overflow-y-hidden custom-scrollbar">
                                    <div style={{ minWidth: `${Math.max(100, inShownCurrency.length * 15)}%`, height: '100%' }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart
                                                data={inShownCurrency.map(d => ({
                                                    name: nameOf(d),
                                                    Gross: d.totalGrossSalary || d.grossSalary || 0,
                                                    Net: d.totalNetSalary || d.netSalary || 0
                                                }))}
                                                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                                            >
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" className="dark:stroke-[#2a2a2a]" />
                                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} tickFormatter={(val) => formatMoney(Number(val), { currency: shownCurrency, compact: true })} />
                                                <Tooltip
                                                    formatter={(value: any) => formatCurrency(value, shownCurrency)}
                                                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                                />
                                                <Legend wrapperStyle={{ paddingTop: '20px' }} />
                                                <Bar dataKey="Gross" fill="#06b6d4" radius={[4, 4, 0, 0]} maxBarSize={50} />
                                                <Bar dataKey="Net" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={50} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            </div>

                            {/* Pie Chart */}
                            <div className={`${CARD} p-4`}>
                                <h3 className={`${CARD_TITLE} mb-4`}>{t("Employee Distribution")}</h3>
                                <div className="flex h-80 w-full items-center justify-center">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={headcount}
                                                cx="50%"
                                                cy="45%"
                                                innerRadius={60}
                                                outerRadius={95}
                                                paddingAngle={5}
                                                dataKey="value"
                                                nameKey="name"
                                            >
                                                {headcount.map((_, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                formatter={(value: any) => [value, 'Employees']}
                                                contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                            />
                                            <Legend
                                                content={(props: any) => {
                                                    const { payload } = props;
                                                    return (
                                                        <ul className="custom-scrollbar mt-4 flex max-h-24 flex-wrap justify-center gap-2 overflow-y-auto p-2 text-xs text-gray-600 dark:text-gray-400">
                                                            {payload.map((entry: any, index: number) => (
                                                                <li key={`item-${index}`} className="flex items-center whitespace-nowrap">
                                                                    <span className="mr-1.5 h-3 w-3 rounded-full" style={{ backgroundColor: entry.color }}></span>
                                                                    {entry.value}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    );
                                                }}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {/* Data Table Section */}
                        <Table
                            data={tableRows}
                            columns={[
                                { key: "departmentName", label: groupLabel, render: (row: any) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{row.departmentName || row.department || 'Unknown'}</span> },
                                { key: "employeeCount", label: "Employees", render: (row: any) => formatNumber(row.employeeCount || row.totalEmployees), className: "text-right text-slate-600 dark:text-slate-300", headerClassName: "text-right" },
                                { key: "totalGrossSalary", label: "Total Gross", render: (row) => formatCurrency(row.totalGrossSalary || row.grossSalary, row.currency), detailFormatter: (row) => formatCurrency(row.totalGrossSalary || row.grossSalary, row.currency), className: "text-right text-slate-700 dark:text-slate-300", headerClassName: "text-right" },
                                { key: "totalDeductions", label: "Total Deductions", render: (row) => formatCurrency(row.totalDeductions || row.deductions, row.currency), detailFormatter: (row) => formatCurrency(row.totalDeductions || row.deductions, row.currency), className: "text-right text-slate-700 dark:text-slate-300", headerClassName: "text-right" },
                                { key: "totalNetSalary", label: "Net Salary", render: (row) => formatCurrency(row.totalNetSalary || row.netSalary, row.currency), detailFormatter: (row) => formatCurrency(row.totalNetSalary || row.netSalary, row.currency), className: "text-right font-semibold text-slate-900 dark:text-white", headerClassName: "text-right" },
                            ]}
                            hiddenDetailKeys={["totalEmployees"]}
                            searchable={false}
                        />
                    </div>
                )}
            </div>
        </>
    );
};

export default DepartmentSummaryPage;
