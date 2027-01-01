import React, { useState, useEffect } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { ChartBarIcon, DocumentArrowDownIcon, BanknotesIcon, UsersIcon } from "@heroicons/react/24/outline";
import * as XLSX from "xlsx";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { ToasterService } from "../../Services/ToasterService";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import StatsCard from "../../components/common/Statscard";
import { usePermissions } from "../../access/usePermissions";
import { CARD, CARD_TITLE, PAGE_BODY, STATS_ROW, TOOL_BUTTON } from "./hrmsUi";
import MonthSwitcher from "../../components/common/MonthSwitcher";
import { todayIso } from "../../utils/localDate";
import { formatMoney, formatNumber as companyFormatNumber } from "../../company/format";

import { t } from "../../i18n/i18n";
import CurrencyChoice from "./CurrencyChoice";
import { currenciesOf, moneyPerCurrency, oneRowPerCurrency, payCurrency } from "./payCurrency";
import LoadProblem from "../../components/common/LoadProblem";
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

// The month's figures: one row for each currency the salaries were paid in
type MonthFigures = { currency?: string | null } & Record<string, number | string | null | undefined>;
const FIGURES = ['totalEmployees', 'totalGrossSalary', 'totalNetSalary', 'totalEarnings', 'totalDeductions', 'totalPfEmployee', 'totalPfEmployer',
    'totalProfessionalTax', 'totalTds', 'totalWorkingDays', 'totalLossOfPayDays'];

const PayrollSummaryPage: React.FC = () => {
  const { canExport } = usePermissions();
    // ?month=2026-12 opens that month (the HRMS dashboard's cards)
    const [params] = useSearchParams();
    const [salaryMonth, setSalaryMonth] = useState(() => {
        const asked = params.get("month") ?? "";
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(asked)) return asked;
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    
    const [overallSalarySummary, setOverallSalarySummary] = useState<any>(null);
    const [currency, setCurrency] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (salaryMonth) {
            fetchSummary();
        }
    }, [salaryMonth]);

    const fetchSummary = async () => {
        setLoading(true);
        setError(null);
        try {
            const summaryRes = await axios.get(`/v1/api/payroll/reports/getPayrollSummary`, { 
                params: { payrollMonth: salaryMonth } 
            });
            
            if (summaryRes.status === 200 || summaryRes.status === 201) {
                let data = summaryRes.data;
                if (Array.isArray(data)) {
                    if (data.length === 1 && typeof data[0] === 'object') {
                        data = data[0]; 
                    } else {
                        data = data.reduce((acc, curr) => {
                            if (typeof curr === 'object' && curr !== null) {
                                return { ...acc, ...curr };
                            }
                            return acc;
                        }, {});
                    }
                }
                setOverallSalarySummary(data);
            } else {
                throw new Error("Failed to fetch salary summary.");
            }
        } catch (err: any) {
            console.error("Failed to fetch salary summary:", err);
            setError("The salary summary could not be loaded. It may not be generated yet.");
            setOverallSalarySummary(null);
        } finally {
            setLoading(false);
        }
    };

    const handleExportDetailedReport = async () => {
        try {
            const response = await axios.get(`/v1/api/payroll/reports/getPayrollDetailReportByMonth`, {
                params: { payrollMonth: salaryMonth }
            });
            
            const data = response.data;
            if (!data || !Array.isArray(data) || data.length === 0) {
                ToasterService.warning("No detailed report data found for this month");
                return;
            }

            const ws = XLSX.utils.json_to_sheet(data);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Detailed Report");
            XLSX.writeFile(wb, `Payroll_Detailed_Report_${salaryMonth}.xlsx`);
            
            ToasterService.success("Detailed report exported successfully");
        } catch (error) {
            console.error("Error exporting detailed report:", error);
            ToasterService.error("Failed to export detailed report");
        }
    };

    // Paid in more than one currency: the cards have a figure for each, the charts and the breakdown show one at a time
    const byCurrency = oneRowPerCurrency<MonthFigures>(Array.isArray(overallSalarySummary?.byCurrency) ? overallSalarySummary.byCurrency : [], () => '', FIGURES);
    const currencies = currenciesOf(byCurrency.map((row) => row.currency));
    const several = byCurrency.length > 1;
    const shownCurrency = several ? (currencies.includes(currency) ? currency : currencies[0]) : payCurrency(overallSalarySummary?.currency ?? byCurrency[0]?.currency);
    const shown = several ? byCurrency.find((row) => row.currency === shownCurrency) : overallSalarySummary;
    const breakdown = !shown ? [] : [
        { name: 'PF (Employee)', value: shown.totalPfEmployee || 0 },
        { name: 'TDS', value: shown.totalTds || 0 },
        { name: 'Professional Tax', value: shown.totalProfessionalTax || 0 },
    ].filter(d => d.value > 0);
    const total = (field: string) => several
        ? moneyPerCurrency(byCurrency.map((row) => ({ currency: row.currency, amount: Number(row[field]) || 0 })))
        : formatCurrency(overallSalarySummary[field]);

    const formatCurrency = (val: any) => {
        if (val === null || val === undefined || isNaN(val)) return formatMoney(0, { currency: shownCurrency });
        return formatMoney(Number(val), { currency: shownCurrency });
    };

    const formatNumber = (val: any) => {
        if (val === null || val === undefined || isNaN(val)) return '0';
        return companyFormatNumber(Number(val));
    };

    return (
        <>
            <PageMeta title={t("Payroll Summary")} description="Overview of company payroll metrics" />
            <PageBreadcrumb
                pageTitle="Payroll Summary"
                actions={
                    <div className="flex items-center gap-2">
                        <MonthSwitcher value={salaryMonth} onChange={setSalaryMonth} max={todayIso().slice(0, 7)} ariaLabel={t("Payroll month")} />
                        {canExport && (
                            <button type="button" onClick={handleExportDetailedReport} className={TOOL_BUTTON}>
                                <DocumentArrowDownIcon className="h-3.5 w-3.5" />
                                {t("Export Excel")}
                            </button>
                        )}
                    </div>
                }
            />

            <div className={PAGE_BODY}>
                {loading ? (
                    <div className={`${CARD} py-12 text-center text-sm text-gray-500 dark:text-gray-400`}>{t("Loading summary...")}</div>
                ) : error ? (
                    <LoadProblem message={error} onRetry={fetchSummary} size="page" card />
                ) : !overallSalarySummary || Object.keys(overallSalarySummary).length === 0 ? (
                    <div className={`${CARD} flex flex-col items-center justify-center py-14 text-center`}>
                        <ChartBarIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
                        <p className="text-sm text-gray-500 dark:text-slate-400">{`No summary data available for ${salaryMonth}.`}</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className={STATS_ROW}>
                            <StatsCard label={t("Total Gross")} value={total('totalGrossSalary')} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<BanknotesIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Total Net")} value={total('totalNetSalary')} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<BanknotesIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Total Deductions")} value={total('totalDeductions')} gradient="from-red-50 to-rose-50" borderColor="border-red-100" labelColor="text-red-600" icon={<ChartBarIcon className="h-5 w-5" />} />
                            <StatsCard label={t("Employees")} value={formatNumber(overallSalarySummary.totalEmployees)} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" icon={<UsersIcon className="h-5 w-5" />} onRefresh={fetchSummary} />
                        </div>
                        {several && (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                                {t("Charts and breakdown in")}
                                <CurrencyChoice currencies={currencies} value={shownCurrency} onChange={setCurrency} />
                            </div>
                        )}
                        {/* Charts Section */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* Salary Overview Bar Chart */}
                            <div className={`${CARD} p-4`}>
                                <h3 className={`${CARD_TITLE} mb-4`}>{t("Earnings vs Deductions")}</h3>
                                <div className="h-80 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={[
                                                { name: 'Total Gross', value: shown.totalGrossSalary || 0 },
                                                { name: 'Net Salary', value: shown.totalNetSalary || 0 },
                                                { name: 'Deductions', value: shown.totalDeductions || 0 }
                                            ]}
                                            margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" className="dark:stroke-[#2a2a2a]" />
                                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                                            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} tickFormatter={(val) => formatMoney(Number(val), { currency: shownCurrency, compact: true })} />
                                            <Tooltip 
                                                formatter={(value: any) => formatCurrency(value)}
                                                contentStyle={{ borderRadius: '8px', border: 'none', backgroundColor: '#191919', color: '#fff', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.2)' }}
                                            />
                                            <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={60}>
                                                {
                                                    [0, 1, 2].map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={index === 0 ? '#06b6d4' : index === 1 ? '#10b981' : '#f43f5e'} />
                                                    ))
                                                }
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            {/* Deductions Breakdown Pie Chart */}
                            <div className={`${CARD} p-4`}>
                                <h3 className={`${CARD_TITLE} mb-4`}>{t("Deductions Breakdown")}</h3>
                                <div className="h-80 w-full flex items-center justify-center">
                                    {breakdown.length === 0 ? (
                                        <p className="text-sm text-gray-500 dark:text-gray-400">{t("No PF, TDS or professional tax in this month's salaries")}</p>
                                    ) : (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={breakdown}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={70}
                                                outerRadius={110}
                                                paddingAngle={5}
                                                dataKey="value"
                                                nameKey="name"
                                            >
                                                {breakdown.map((d, index) => <Cell key={d.name} fill={COLORS[index]} />)}
                                            </Pie>
                                            <Tooltip 
                                                formatter={(value: any) => formatCurrency(value)}
                                                contentStyle={{ borderRadius: '8px', border: 'none', backgroundColor: '#191919', color: '#fff', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.2)' }}
                                            />
                                            <Legend verticalAlign="bottom" height={36}/>
                                        </PieChart>
                                    </ResponsiveContainer>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Secondary Metrics Grid */}
                        <div className={`${CARD} p-4`}>
                            <h3 className={`${CARD_TITLE} mb-4`}>{t("Detailed Breakdown")}</h3>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-y-8 gap-x-6">
                                <div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("Total Earnings")}</div>
                                    <div className="text-xl font-medium text-gray-900 dark:text-white">{formatCurrency(shown.totalEarnings)}</div>
                                </div>
                                <div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("Total Deductions")}</div>
                                    <div className="text-xl font-medium text-gray-900 dark:text-white">{formatCurrency(shown.totalDeductions)}</div>
                                </div>
                                <div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("PF (Employee)")}</div>
                                    <div className="text-xl font-medium text-gray-900 dark:text-white">{formatCurrency(shown.totalPfEmployee)}</div>
                                </div>
                                <div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("PF (Employer)")}</div>
                                    <div className="text-xl font-medium text-gray-900 dark:text-white">{formatCurrency(shown.totalPfEmployer)}</div>
                                </div>
                                <div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("TDS")}</div>
                                    <div className="text-xl font-medium text-gray-900 dark:text-white">{formatCurrency(shown.totalTds)}</div>
                                </div>
                                <div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("Professional Tax")}</div>
                                    <div className="text-xl font-medium text-gray-900 dark:text-white">{formatCurrency(shown.totalProfessionalTax)}</div>
                                </div>
                                
                                {shown.totalWorkingDays !== undefined && (
                                    <div>
                                        <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("Working Days")}</div>
                                        <div className="text-xl font-medium text-gray-900 dark:text-white">{formatNumber(shown.totalWorkingDays)}</div>
                                    </div>
                                )}
                                {shown.totalLossOfPayDays !== undefined && (
                                    <div>
                                        <div className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t("Loss of Pay Days")}</div>
                                        <div className="text-xl font-medium text-gray-900 dark:text-white">{formatNumber(shown.totalLossOfPayDays)}</div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
};

export default PayrollSummaryPage;
