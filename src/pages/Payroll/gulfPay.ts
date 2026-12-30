// Gulf payroll (UAE, Saudi Arabia, Qatar, Oman, Bahrain, Kuwait): pay, pension shares and gratuity by calendar year

import type { CurrencyAmount } from "./payCurrency";

export const GULF_PAY_API = "/v1/api/payroll/pay-tracker";

export interface GulfMonthLine {
  month: string;
  status: "ACTUAL" | "FORECAST";
  grossPay: number;
  employeeContribution: number;
  otherDeductions: number;
  takeHome: number;
  employerContribution: number;
  gratuityAccrual: number;
  payslipAvailable: boolean;
  // What the month was paid in; null when none was saved with it. An older payroll-service doesn't send it
  currency?: string | null;
}

/** What one person's months in one currency add up to. */
export interface GulfYearPay {
  currency?: string | null;
  netPaid: number;
  netForecast: number;
  employeeContributionPaid: number;
}

export interface GulfPackageLine {
  name: string;
  yearly: number;
  monthly: number;
}

export interface GulfPayPackage {
  currency?: string;
  fixedPay: GulfPackageLine[];
  fixedPayTotal: number;
  employerContributionYearly: number;
  gratuityYearly: number;
  costToCompany: number;
  gratuityToDate: number;
  scheme?: string | null;
  gccNational: boolean;
}

export interface GulfEmployeePay {
  employeeId: number;
  employeeCode?: string;
  employeeName: string;
  designation?: string;
  department?: string;
  countryCode?: string;
  active: boolean;
  netPaid: number;
  netForecast: number;
  employeeContributionPaid: number;
  employerContributionPaid: number;
  gratuityAccrued: number;
  grossPaid: number;
  monthsPaid: number;
  monthsForecast: number;
  lastPaidMonth?: string | null;
  scheme?: string | null;
}

export interface GulfEmployeeDetail {
  employee: GulfEmployeePay;
  year: number;
  months: GulfMonthLine[];
  years: number[];
  pay: GulfPayPackage;
  // The year in each currency, never added up. An older payroll-service sends only the employee's own figures
  totals?: GulfYearPay[];
}

export interface GulfCompanyMonth {
  month: string;
  status: "ACTUAL" | "FORECAST" | "NONE";
  netPaid: number;
  netForecast: number;
  employeeContribution: number;
  employerContribution: number;
  gratuityAccrual: number;
}

/** All of it is in `currency`, with the employees paid in that: amounts in different currencies are never added up. */
export interface GulfSummary {
  year: number;
  currentMonth: string;
  currency?: string | null;
  // The year's net pay in each currency. An older payroll-service doesn't send it, and its figures are of everyone
  netPaidByCurrency?: CurrencyAmount[];
  employees: number;
  netPaid: number;
  netForecast: number;
  employerContributionPaid: number;
  gratuityAccrued: number;
  months: GulfCompanyMonth[];
  people: GulfEmployeePay[];
  years: number[];
}
