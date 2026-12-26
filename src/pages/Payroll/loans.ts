import { useEffect, useState } from "react";
import axios, { AxiosRequestConfig } from "axios";
import { formatMoney, formatMonth, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";

// Loans and salary advances paid back from salaries (payroll service, /v1/api/payroll/loans)
export const LOANS_API = "/v1/api/payroll/loans";
export const MY_LOANS_API = "/v1/api/payroll/my-loans";
// Loans and advances employees ask for themselves
export const LOAN_REQUESTS_API = `${LOANS_API}/requests`;
export const MY_LOAN_REQUESTS_API = "/v1/api/payroll/my-loan-requests";

// No "Saved" toast: these calls report their own outcome
export const QUIET = { quiet: true } as AxiosRequestConfig;

export type LoanType = "LOAN" | "ADVANCE";
export type LoanStatus = "ACTIVE" | "CLOSED" | "CANCELLED";

export interface LoanEntry {
  id: number;
  kind: "PAID_OUT" | "SALARY" | "REPAYMENT" | "WRITE_OFF";
  amount: number;
  date: string | null;
  month: string | null;
  run: string | null;
  note: string | null;
  cancelled: boolean;
  books: "PENDING" | "POSTED" | null;
  booksError: string | null;
  by: string | null;
}

export interface EmployeeLoan {
  id: number;
  employeeId: number;
  employeeCode: string | null;
  employeeName: string | null;
  department: string | null;
  employed: boolean;
  type: LoanType;
  amount: number;
  balance: number;
  repaid: number;
  instalment: number;
  currency: string | null;
  givenOn: string;
  payout: "BANK" | "EARLIER";
  reason: string | null;
  agreedOn: string | null;
  status: LoanStatus;
  closedOn: string | null;
  nextMonth: string | null;
  nextAmount: number | null;
  lastMonth: string | null;
  skippedMonths: string[];
  waitingForBooks: boolean;
  booksError: string | null;
  createdBy: string | null;
  entries: LoanEntry[] | null;
  schedule: { month: string; amount: number; owedAfter: number }[] | null;
}

export interface LoanList {
  loans: EmployeeLoan[];
  owed: Record<string, number>;
}

/** What may be taken from an employee's pay each month. */
export interface LoanLimits {
  employeeId: number;
  employee: string;
  countryCode: string | null;
  currency: string | null;
  monthlyPay: number;
  mostForLoans: number | null;
  mostWithAgreement: number | null;
  mostInAll: number;
  alreadyTaken: number;
  nextMonth: string;
  agreementNeeded: boolean;
  leaving: boolean;
}

export type RequestStatus = "WAITING" | "APPROVED" | "REFUSED" | "WITHDRAWN";

/** A loan or advance an employee asks for; approved, it becomes a loan (loanId). */
export interface LoanRequest {
  id: number;
  employeeId: number;
  employeeCode: string | null;
  employeeName: string | null;
  department: string | null;
  type: LoanType;
  amount: number;
  instalment: number;
  currency: string | null;
  firstMonth: string;
  reason: string | null;
  agreedOn: string;
  askedOn: string | null;
  status: RequestStatus;
  decidedBy: string | null;
  decidedOn: string | null;
  answer: string | null;
  loanId: number | null;
  own: boolean;
}

export interface LoanRequestSettings {
  askForLoans: boolean;
  askForAdvances: boolean;
}

export interface LoanRequestList {
  waiting: LoanRequest[];
  decided: LoanRequest[];
  settings: LoanRequestSettings;
}

/** What the signed-in employee may ask for (nothing where the company takes no requests), and what they asked for. */
export interface MyLoanRequests {
  canAskFor: LoanType[];
  limits: LoanLimits | null;
  requests: LoanRequest[];
}

export const TYPE_LABEL: Record<LoanType, string> = { LOAN: "Loan", ADVANCE: "Salary advance" };

export const ENTRY_LABEL: Record<LoanEntry["kind"], string> = {
  PAID_OUT: "Paid out",
  SALARY: "From the salary",
  REPAYMENT: "Repaid",
  WRITE_OFF: "Written off",
};

export const STATUS_CHIP: Record<LoanStatus, { label: string; className: string }> = {
  ACTIVE: { label: "Being paid back", className: "border-cyan-100 bg-cyan-50 text-cyan-700 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-300" },
  CLOSED: { label: "Closed", className: "border-emerald-100 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelled", className: "border-slate-200 bg-slate-100 text-slate-600 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-400" },
};

export const REQUEST_CHIP: Record<RequestStatus, { label: string; className: string }> = {
  WAITING: { label: "Waiting for HR", className: "border-amber-100 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300" },
  APPROVED: { label: "Approved", className: STATUS_CHIP.CLOSED.className },
  REFUSED: { label: "Not approved", className: "border-red-100 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" },
  WITHDRAWN: { label: "Taken back", className: STATUS_CHIP.CANCELLED.className },
};

export const loanMoney = (amount: number | null | undefined, currency?: string | null) => formatMoney(amount ?? 0, { currency });

/** "AED 12,000.00 · QAR 500.00": one figure per currency, never added up across them. */
export const perCurrency = (totals: Record<string, number>): string => {
  const parts = Object.entries(totals).filter(([, amount]) => Number(amount) !== 0);
  return parts.length ? parts.map(([currency, amount]) => loanMoney(amount, currency || null)).join(" · ") : loanMoney(0);
};

/** "2026-12" plus 3 → "2027-03". */
export const addMonths = (month: string, count: number): string => {
  const [year, value] = month.split("-").map(Number);
  const index = year * 12 + (value - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
};

/** The months an instalment can be taken from: from the given one on. */
export const monthsFrom = (first: string, count = 24): string[] => Array.from({ length: count }, (_, i) => addMonths(first, i));

export const thisMonth = () => todayIso().slice(0, 7);

/** How many salaries it takes to pay an amount back; 0 until both are known. Worked out in cents, as amounts are decimals. */
export const instalmentsNeeded = (amount: number, instalment: number): number => {
  const owed = Math.round(amount * 100);
  const each = Math.round(instalment * 100);
  return owed > 0 && each > 0 ? Math.ceil(owed / each) : 0;
};

/** "12 instalments; the last from the salary of Nov 2027" */
export const paidBackIn = (owed: number, instalment: number, first: string) => {
  const count = instalmentsNeeded(owed, instalment);
  if (!count || !first) return "";
  if (count > 120) return t("It would take more than ten years; choose a higher instalment");
  return count === 1
    ? `${t("Paid back at once, from the salary of")} ${formatMonth(first)}`
    : `${count} ${t("instalments; the last from the salary of")} ${formatMonth(addMonths(first, count - 1))}`;
};

export const monthOptions = (first: string) => monthsFrom(first).map((month) => ({ id: month, name: formatMonth(month) }));

interface BankAccount {
  id: number;
  accountName: string;
  bankName?: string;
  currency?: string;
  active?: boolean;
}

/** Finance's bank accounts for a pick list; empty without access to them (the money then moves on finance's own Bank account). */
export const useBankAccounts = (wanted: boolean) => {
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!wanted) return;
    axios.get<BankAccount[]>("/v1/api/invoice/bank-accounts", QUIET).then(
      (r) => setAccounts((Array.isArray(r.data) ? r.data : []).filter((a) => a.active !== false)
        .map((a) => ({ id: String(a.id), name: [a.accountName, a.bankName, a.currency].filter(Boolean).join(" · ") }))),
      () => setAccounts([]));
  }, [wanted]);
  return accounts;
};

// What payroll wrote when the law allowed less than the instalment, with the amounts in the company's format and language
const LESS_TAKEN = /^The instalment is (\d+(?:\.\d+)?); no more than \d+(?:\.\d+)? could be taken/;

export const entryNote = (note: string, currency: string | null): string => {
  const less = LESS_TAKEN.exec(note);
  return less ? t("Less than the instalment of {amount}: the law allows no more this month").replace("{amount}", loanMoney(Number(less[1]), currency)) : t(note);
};

export const loanTitle = (loan: EmployeeLoan) => `${t(TYPE_LABEL[loan.type])} · ${loan.employeeName || loan.employeeCode || loan.employeeId}`;
