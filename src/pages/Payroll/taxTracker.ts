// Tax tracker: income tax (TDS) over the Indian financial year, deducted so far and forecast for the months left
import { companyCurrency, formatMoney } from "../../company/format";

export const TAX_TRACKER_API = "/v1/api/payroll/tax-tracker";

export type MonthStatus = "ACTUAL" | "FORECAST" | "NONE";

export interface EmployeeTax {
  employeeId: number;
  employeeCode?: string;
  employeeName: string;
  designation?: string;
  department?: string;
  active: boolean;
  regime?: "OLD" | "NEW" | null;
  taxPaid: number;
  taxForecast: number;
  projectedAnnualTax: number;
  takeHomePaid: number;
  takeHomeForecast: number;
  grossPaid: number;
  grossForecast: number;
  monthsPaid: number;
  monthsForecast: number;
  lastPaidMonth?: string | null;
}

export interface CompanyMonth {
  month: string;
  status: MonthStatus;
  taxPaid: number;
  taxForecast: number;
  takeHomePaid: number;
  takeHomeForecast: number;
}

export interface TaxSummary {
  financialYear: string;
  currentMonth: string;
  taxPaid: number;
  taxForecast: number;
  projectedAnnualTax: number;
  takeHomePaid: number;
  takeHomeForecast: number;
  employees: number;
  months: CompanyMonth[];
  people: EmployeeTax[];
  financialYears: string[];
}

export interface MonthLine {
  month: string;
  status: "ACTUAL" | "FORECAST";
  grossPay: number;
  providentFund: number;
  esi: number;
  professionalTax: number;
  incomeTax: number;
  otherDeductions: number;
  takeHome: number;
  payslipAvailable: boolean;
  employerPf: number;
  employerEsi: number;
  // Rupees, or what a month on Gulf payroll before a move to India was paid in (null: none was saved with it). Such a
  // month is in none of the totals. An older payroll-service doesn't send it
  currency?: string | null;
}

export interface SalaryLine {
  name: string;
  yearly: number;
  monthly: number;
}

/** What the CTC is made of (fixed pay, employer PF in or on top of it, employer-paid benefits, variable pay target). */
export interface SalaryStructure {
  ctc: number;
  currency?: string;
  fixedPay: SalaryLine[];
  fixedPayTotal: number;
  employerPfYearly: number;
  employerPfInCtc: boolean;
  employerBenefits: SalaryLine[];
  variablePayTarget: number;
  // The CTC includes the variable pay: the fixed salary (paid monthly) is the CTC less it
  variablePayInCtc?: boolean;
  fixedCtc?: number;
  costToCompany: number;
}

export interface EmployeeTaxDetail {
  employee: EmployeeTax;
  financialYear: string;
  months: MonthLine[];
  financialYears: string[];
  salary: SalaryStructure | null;
}

/** "2026-10" → "Oct 2026" (or "Oct" when short). */
export const monthLabel = (month: string, short = false) => {
  const [year, m] = month.split("-").map(Number);
  const name = new Date(year, m - 1, 1).toLocaleString("en", { month: "short" });
  return short ? name : `${name} ${year}`;
};

export const money = (value: number | null | undefined, currency?: string) => formatMoney(Number(value) || 0, { whole: true, currency });

/** India payroll (PF, ESI, professional and income tax) is paid in rupees, whatever the company's own currency is. */
export const rupees = (value: number | null | undefined) => money(value, "INR");

/**
 * Headline amounts: rupees in lakh / crore (₹16.8 L, ₹1.2 Cr) for an Indian company, other currencies compact
 * (AED 168K, SAR 1.2M); under a lakh, the full amount.
 */
export const shortMoney = (value: number | null | undefined, currency: string = companyCurrency()) => {
  const n = Number(value) || 0;
  if (Math.abs(n) < 1e5) return money(n, currency);
  if (companyCurrency() !== "INR" || currency !== "INR") return formatMoney(n, { compact: true, currency });
  return Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : `₹${(n / 1e5).toFixed(1)} L`;
};

/** Share of the year's projected tax already deducted, 0–100. */
export const paidShare = (paid: number, projected: number) =>
  projected > 0 ? Math.min(100, Math.round((paid / projected) * 100)) : 0;

/** Chart colours: validated categorical slots 1 (blue, deducted) and 2 (orange, forecast), stepped per theme. */
export const chartColors = (dark: boolean) => ({
  paid: dark ? "#3987e5" : "#2a78d6",
  forecast: dark ? "#d95926" : "#eb6834",
  grid: dark ? "#2a2a2a" : "#e5e7eb",
  axis: dark ? "#9ca3af" : "#6b7280",
});

export const isDarkTheme = () => typeof document !== "undefined" && document.documentElement.classList.contains("dark");

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
