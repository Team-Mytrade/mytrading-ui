// Bank accounts and cash boxes (invoice service /bank-accounts): types, defaults for receipts and payments
// (the picker is BankAccountField), and reading bank statement files for reconciliation.
import { useEffect, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { INVOICE_API, dateLabel, money } from "./invoiceShared";
import { t } from "../../i18n/i18n";

export const BANK_API = `${INVOICE_API}/bank-accounts`;

export type BankAccountKind = "BANK" | "CASH";

export interface BankAccount {
  id: number;
  accountName: string;
  kind: BankAccountKind;
  bankName?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  swiftCode?: string | null;
  currency?: string | null;
  generalAccountId: number;
  generalAccountCode: string;
  generalAccountName: string;
  openingDate: string;
  openingBalance?: number | null;
  active: boolean;
  defaultAccount: boolean;
  // In the company's currency (the ledger), and in the account's own
  bookBalance: number;
  balanceInCurrency?: number;
}

export interface BookLine {
  id: number;
  journalEntryId: number;
  entryNumber: string;
  date: string;
  description?: string | null;
  narration?: string | null;
  amount: number;
  sourceModule?: string | null;
  automatic: boolean;
}

export interface StatementLine {
  id: number;
  date: string;
  description?: string | null;
  reference?: string | null;
  amount: number;
  balance?: number | null;
  importBatch?: string | null;
  matched: boolean;
  posted: boolean;
  matches: BookLine[];
  /** Why an open line is still open, with up to three ways to clear it (LEAD-4); none on matched lines. */
  hint?: MatchHint | null;
}

/** ONE: the same amount; SET: lines adding up to it; CARD: card takings less the fee; CHARGE: less bank charges; FAR: the same amount weeks away. */
export type SuggestionKind = "ONE" | "SET" | "CARD" | "CHARGE" | "FAR";

export interface MatchSuggestion {
  kind: SuggestionKind;
  entryLineIds: number[];
  booksTotal: number;
  /** Statement − books: negative is what the bank kept (card fees, charges). */
  difference: number;
  from: string;
  to: string;
}

export type HintReason = "READY" | "SEVERAL" | "SETS" | "CARD" | "CHARGE" | "FAR" | "NOTHING" | "PAYOUT";

export interface MatchHint {
  reason: HintReason;
  count: number;
  suggestions: MatchSuggestion[];
  /** The bank rule Auto-match would post it with (LEAD-4 step 2). */
  rule?: RuleHit | null;
  /** Customers (money in) or vendors (money out) the line names, when nothing in the books is near it. */
  parties?: PartyProposal[];
  /** Card, gateway or marketplace payouts of this amount (step 3). */
  payouts?: PayoutView[];
}

export type PayoutStatus = "READY" | "MATCHED" | "BOOKS_DIFFER" | "REFUNDS_MISSING" | "SPLIT" | "NO_TAKINGS" | "NOT_POSTED";

/**
 * A payout into the account (LEAD-4 step 3): CARD / GATEWAY from a settlement report (key SET:…), MARKETPLACE a posted
 * Amazon / noon payout (key MKT:<id>). net is the bank line; booksTotal what its open book lines come to.
 */
export interface PayoutView {
  key: string;
  kind: "CARD" | "GATEWAY" | "MARKETPLACE";
  label: string;
  reference?: string | null;
  payoutDate?: string | null;
  takingsFrom: string;
  takingsTo: string;
  lines: number;
  gross: number;
  fees: number;
  refunds: number;
  net: number;
  booksTotal: number;
  status: PayoutStatus;
  statementLineId?: number | null;
  entryLineIds: number[];
  bankFrom: string;
  bankTo: string;
}

/** What stops a payout being matched, in words. */
export const payoutProblem = (p: PayoutView, currency?: string | null): string => {
  const days = p.takingsFrom === p.takingsTo ? dateLabel(p.takingsFrom) : `${dateLabel(p.takingsFrom)} – ${dateLabel(p.takingsTo)}`;
  switch (p.status) {
    case "READY": return t("Ready: Auto-match takes it when one bank line fits");
    case "MATCHED": return t("Matched");
    case "BOOKS_DIFFER": return p.kind === "MARKETPLACE"
      ? t("Its entries in the books come to {books}, not the payout of {net}", { books: money(p.booksTotal, currency), net: money(p.net, currency) })
      : t("The books have {books} of {kind} receipts on {days}; the report {gross}. Record or correct the receipts first.", {
        books: money(p.booksTotal, currency), kind: t(p.kind === "GATEWAY" ? "online" : "card"), days, gross: money(p.gross, currency),
      });
    case "REFUNDS_MISSING": return t("The report has refunds of {refunds} the books don't have on {days}: record the refunds first", {
      refunds: money(p.refunds, currency), days,
    });
    case "SPLIT": return t("Takings of {days} were paid out in more than one payout: match each by hand", { days });
    case "NO_TAKINGS": return t("No {kind} receipts in the books on {days}", { kind: t(p.kind === "GATEWAY" ? "online" : "card"), days });
    case "NOT_POSTED": return t("Not posted yet: post it on Marketplace Payouts and it is matched to its bank line");
    default: return "";
  }
};

export const BANK_MATCHING_API = `${BANK_API}/matching`;

/** How much of an account's statement is matched (Bank & Cash); openOverDays: open more than 7 days. */
export interface MatchingView {
  bankAccountId: number;
  statementLines: number;
  matched: number;
  open: number;
  openOverDays: number;
  oldestOpen?: string | null;
  lastStatementDate?: string | null;
  alerted?: string | null;
}

export interface RuleHit {
  ruleId: number;
  name: string;
  accountId: number;
  accountCode: string;
  accountName: string;
}

/** RECEIPT: from a customer, on their open invoices; PAYMENT: to a vendor, on their bills. unallocated: their credit / advance. */
export interface PartyProposal {
  kind: "RECEIPT" | "PAYMENT";
  partyId: number;
  partyName: string;
  matchedBy: "NUMBER" | "NAME" | "LEARNED";
  allocations: { documentId: number; number: string; dueDate?: string | null; balance: number; amount: number }[];
  unallocated: number;
}

/** What Auto-match did: matched = oneToOne + sets + cardTakings + byRules + payouts; cardFees posted to Card fees. */
export interface AutoMatchResult {
  matched: number;
  oneToOne: number;
  sets: number;
  cardTakings: number;
  cardFees: number;
  byRules?: number;
  payouts?: number;
}

/** Auto-match's result in words: "3 line(s) matched: 1 one to one, …"; empty when nothing was matched. */
export const autoMatchSummary = (result: AutoMatchResult | null | undefined, currency?: string | null): string => {
  if (!result?.matched) return "";
  const parts = [
    result.oneToOne ? t("{count} one to one", { count: result.oneToOne }) : "",
    result.sets ? t("{count} as sets of entries", { count: result.sets }) : "",
    result.cardTakings ? t("{count} card payouts, fees {fees}", { count: result.cardTakings, fees: money(result.cardFees, currency) }) : "",
    result.payouts ? t("{count} settlement payouts", { count: result.payouts }) : "",
    result.byRules ? t("{count} posted by bank rules", { count: result.byRules }) : "",
  ].filter(Boolean);
  const fees = !result.cardTakings && result.payouts && result.cardFees > 0.0005 ? `, ${t("fees {fees}", { fees: money(result.cardFees, currency) })}` : "";
  return `${t("{count} line(s) matched", { count: result.matched })}: ${parts.join(", ")}${fees}`;
};

/** A statement import (step 3: Auto-match runs straight after; none when nothing new came in). */
export interface StatementImportResult {
  imported: number;
  duplicates: number;
  skipped: number;
  autoMatch?: AutoMatchResult | null;
}

/** Words in the statement text (all of them, any order) and an optional amount range post a line to an account. */
export interface BankRule {
  id: number;
  name: string;
  /** null: every bank account */
  bankAccountId?: number | null;
  bankAccountName?: string | null;
  matchText: string;
  /** IN, OUT or null for both */
  direction?: "IN" | "OUT" | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  generalAccountId: number;
  accountCode?: string | null;
  accountName?: string | null;
  description?: string | null;
  active: boolean;
  timesUsed: number;
  lastUsedOn?: string | null;
}

export type BankRuleRequest = Omit<BankRule, "id" | "bankAccountName" | "accountCode" | "accountName" | "timesUsed" | "lastUsedOn">;

export const BANK_RULES_API = `${BANK_API}/rules`;

const MONTH_WORDS = /^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)$/;

/** A rule's words from a statement line: words without digits, not month names, at most three ("SERVICE CHARGES DEC 2026" → "SERVICE CHARGES"). */
export const ruleTextFrom = (description?: string | null) =>
  (description ?? "")
    .toUpperCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2 && !/\d/.test(word) && !MONTH_WORDS.test(word))
    .slice(0, 3)
    .join(" ");

export interface Reconciliation {
  account: BankAccount;
  asOf: string;
  bookBalance: number;
  unclearedBook: number;
  unrecordedStatement: number;
  expectedStatementBalance: number;
  statementBalance?: number | null;
  statementBalanceDate?: string | null;
  difference?: number | null;
  statementLines: StatementLine[];
  unmatchedBookLines: BookLine[];
}

export const bankAccountName = (accounts: BankAccount[] | null, id?: number | null) => {
  const account = id != null ? accounts?.find((a) => a.id === id) : undefined;
  return account ? bankAccountLabel(account) : null;
};

// "Emirates NBD current · ••5678"
export const bankAccountLabel = (account: Pick<BankAccount, "accountName" | "accountNumber" | "kind">) =>
  account.kind === "BANK" && account.accountNumber
    ? `${account.accountName} · ••${account.accountNumber.slice(-4)}`
    : account.accountName;

// Same rule as the service: methods with "CASH" in them are cash, the rest go through a bank
export const kindForMethod = (method?: string | null): BankAccountKind =>
  method && method.toUpperCase().includes("CASH") ? "CASH" : "BANK";

export const defaultBankAccountId = (accounts: BankAccount[], method?: string | null): string => {
  const kind = kindForMethod(method);
  const pick = accounts.find((a) => a.active && a.kind === kind && a.defaultAccount) ?? accounts.find((a) => a.active && a.kind === kind);
  return pick ? String(pick.id) : "";
};

/** The company's bank accounts and cash boxes; null while loading, [] when none are set up (or can't be read). */
export const useBankAccounts = (): BankAccount[] | null => {
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  useEffect(() => {
    let alive = true;
    axios
      .get<BankAccount[]>(BANK_API)
      .then((res) => alive && setAccounts(Array.isArray(res.data) ? res.data : []))
      .catch(() => alive && setAccounts([]));
    return () => {
      alive = false;
    };
  }, []);
  return accounts;
};

/* ================= Statement files ================= */

export type DateOrder = "DMY" | "MDY" | "YMD";

export interface StatementColumns {
  date: number;
  description: number;
  reference: number;
  // Either one signed amount column, or money out and money in columns
  amount: number;
  moneyOut: number;
  moneyIn: number;
  balance: number;
}

export interface ParsedStatementLine {
  date: string | null;
  description: string | null;
  reference: string | null;
  amount: number | null;
  balance: number | null;
}

/** The first sheet of a CSV or Excel file as rows of cells (text as written, Excel dates as dates). */
export const readStatementFile = async (file: File): Promise<unknown[][]> => {
  const data = await file.arrayBuffer();
  const text = /\.(csv|txt)$/i.test(file.name);
  // CSV is read as text so "05/10/2026" isn't turned into a US date
  const book = text
    ? XLSX.read(new TextDecoder().decode(data), { type: "string", raw: true })
    : XLSX.read(data, { type: "array", cellDates: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "" });
};

/** The header row: the first with a "date" cell and at least three filled cells (banks put account details above). */
export const findHeaderRow = (rows: unknown[][]): number => {
  const index = rows.findIndex((row) => row.filter((cell) => String(cell ?? "").trim()).length >= 3
    && row.some((cell) => /date/i.test(String(cell ?? ""))));
  return index >= 0 ? index : 0;
};

/** Columns guessed from the header names; -1 where none fits. */
export const guessColumns = (header: unknown[]): StatementColumns => {
  const names = header.map((cell) => String(cell ?? "").trim().toLowerCase());
  const find = (pattern: RegExp, except?: RegExp) => names.findIndex((name) => pattern.test(name) && !(except && except.test(name)));
  const date = (() => {
    const txn = find(/(transaction|txn|posting|tran)\s*date/);
    return txn >= 0 ? txn : find(/date/, /value/);
  })();
  return {
    date: date >= 0 ? date : find(/date/),
    description: find(/desc|narration|particular|details|remark|memo/),
    reference: find(/ref|cheque|chq|instrument/),
    amount: find(/^(amount|amt|transaction amount)( \(.*\))?$/),
    moneyOut: find(/debit|withdraw|money out|paid out|payments?\b|^dr\b/),
    moneyIn: find(/credit|deposit|money in|paid in|receipts?\b|^cr\b/),
    balance: find(/balance/),
  };
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** A statement date as yyyy-mm-dd: Excel dates, ISO text, or day/month/year in the order given ("28-Oct-2026" too). */
export const parseStatementDate = (value: unknown, order: DateOrder): string | null => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  if (typeof value === "number" && value > 20000 && value < 80000) {
    const d = XLSX.SSF.parse_date_code(value);
    return d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : null;
  }
  const text = String(value ?? "").trim().split(/[ T]\d{1,2}:\d{2}/)[0];
  if (!text) return null;
  const parts = text.split(/[/\-.\s,]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const named = parts.findIndex((p) => MONTHS.includes(p.slice(0, 3).toLowerCase()) && /^[a-z]/i.test(p));
  let y: number, m: number, d: number;
  if (named >= 0) {
    m = MONTHS.indexOf(parts[named].slice(0, 3).toLowerCase()) + 1;
    const rest = parts.filter((_, i) => i !== named).map(Number);
    [d, y] = rest[0] > 31 ? [rest[1], rest[0]] : [rest[0], rest[1]];
  } else {
    const nums = parts.slice(0, 3).map(Number);
    if (nums.some(Number.isNaN)) return null;
    if (order === "YMD" || nums[0] > 31) [y, m, d] = nums;
    else if (order === "MDY") [m, d, y] = nums;
    else [d, m, y] = nums;
  }
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1900)) return null;
  const check = new Date(y, m - 1, d);
  return check.getMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
};

/** An amount as the bank wrote it: "1,234.50", "(25.00)", "25.00-", "1.234,50", "250.00 DR". */
export const parseStatementAmount = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let text = String(value ?? "").trim();
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1); }
  if (/\bdr\.?$/i.test(text)) { negative = true; text = text.replace(/\bdr\.?$/i, ""); }
  text = text.replace(/\bcr\.?$/i, "");
  if (/-\s*$/.test(text)) { negative = true; text = text.replace(/-\s*$/, ""); }
  if (/^\s*-/.test(text)) { negative = !negative; text = text.replace(/^\s*-/, ""); }
  text = text.replace(/[^\d.,]/g, "");
  if (!text) return null;
  // Comma as the decimal mark when it comes last with 1–2 digits after it
  if (/,\d{1,2}$/.test(text) && (text.includes(".") || !/,\d{3}/.test(text))) text = text.replace(/\./g, "").replace(",", ".");
  else text = text.replace(/,/g, "");
  const number = Number(text);
  if (!Number.isFinite(number)) return null;
  return negative ? -number : number;
};

/** The data rows under the header as statement lines (money in positive); blank rows are dropped. */
export const toStatementLines = (rows: unknown[][], headerRow: number, columns: StatementColumns, order: DateOrder): ParsedStatementLine[] => {
  const cell = (row: unknown[], index: number) => (index >= 0 ? row[index] : undefined);
  const text = (row: unknown[], index: number) => {
    const value = String(cell(row, index) ?? "").trim();
    return value || null;
  };
  return rows
    .slice(headerRow + 1)
    .filter((row) => row.some((value) => String(value ?? "").trim()))
    .map((row) => {
      let amount: number | null;
      if (columns.amount >= 0) {
        amount = parseStatementAmount(cell(row, columns.amount));
      } else {
        const out = parseStatementAmount(cell(row, columns.moneyOut));
        const into = parseStatementAmount(cell(row, columns.moneyIn));
        amount = out == null && into == null ? null : (into ?? 0) - Math.abs(out ?? 0);
      }
      return {
        date: parseStatementDate(cell(row, columns.date), order),
        description: text(row, columns.description),
        reference: text(row, columns.reference),
        amount,
        balance: parseStatementAmount(cell(row, columns.balance)),
      };
    });
};

/* ================= Card and gateway settlement reports (LEAD-4 step 3) ================= */

export type SettlementSource = "CARD" | "GATEWAY";

/** Columns of a settlement report; -1 where there is none. feeTax: VAT / GST charged on the fees, added to them. */
export interface SettlementColumns {
  takingsDate: number;
  terminal: number;
  gross: number;
  refunds: number;
  fees: number;
  feeTax: number;
  net: number;
  payoutDate: number;
  payoutRef: number;
}

/** One line as sent: fees or net may be empty (the server works it out from the rest). */
export interface SettlementRow {
  takingsDate: string | null;
  terminal: string | null;
  gross: number | null;
  fees: number | null;
  refunds: number | null;
  net: number | null;
  payoutDate: string | null;
  payoutRef: string | null;
}

export interface SettlementImportResult {
  imported: number;
  duplicates: number;
  payouts: number;
  autoMatch?: AutoMatchResult | null;
}

/** Acquirers and gateways name their columns differently; -1 where none fits. */
export const guessSettlementColumns = (header: unknown[]): SettlementColumns => {
  const names = header.map((cell) => String(cell ?? "").trim().toLowerCase());
  const find = (pattern: RegExp, except?: RegExp) => names.findIndex((name) => pattern.test(name) && !(except && except.test(name)));
  const payoutDate = find(/(payout|settle\w*|credit\w*|value|paid|deposit\w*)\s*date/);
  const takings = (() => {
    const named = find(/(transaction|txn|sale|sales|trade|takings|batch)\s*date/);
    return named >= 0 ? named : names.findIndex((name, index) => /date/.test(name) && index !== payoutDate);
  })();
  return {
    takingsDate: takings,
    terminal: find(/terminal|\btid\b|outlet|store|\bmid\b|merchant id/),
    gross: find(/gross|sales amount|transaction amount|txn amount|total sales|takings/, /net|fee|refund/),
    refunds: find(/refund|return|chargeback/, /fee/),
    fees: find(/fee|commission|mdr|discount|charges?\b/, /vat|tax|gst|refund/),
    feeTax: find(/vat|tax|gst/, /net|gross/),
    net: find(/\bnet\b|settled amount|settlement amount|payout amount|credited|amount paid/),
    payoutRef: find(/(payout|settlement|deposit|transfer)\s*(ref|id|no|number)|\butr\b|batch\s*(no|number|id)/),
    payoutDate,
  };
};

/** The report's lines under the header; rows without a takings amount or net (and total rows) are left out. */
export const toSettlementRows = (rows: unknown[][], headerRow: number, columns: SettlementColumns, order: DateOrder): SettlementRow[] => {
  const cell = (row: unknown[], index: number) => (index >= 0 ? row[index] : undefined);
  const amount = (row: unknown[], index: number) => (index >= 0 ? parseStatementAmount(cell(row, index)) : null);
  const text = (row: unknown[], index: number) => {
    const value = String(cell(row, index) ?? "").trim();
    return value || null;
  };
  return rows
    .slice(headerRow + 1)
    .filter((row) => row.some((value) => String(value ?? "").trim()))
    .filter((row) => !row.some((value) => /^\s*(grand\s+)?totals?\b/i.test(String(value ?? ""))))
    .map((row) => {
      const fees = amount(row, columns.fees);
      const tax = amount(row, columns.feeTax);
      const refunds = amount(row, columns.refunds);
      return {
        takingsDate: parseStatementDate(cell(row, columns.takingsDate), order),
        terminal: text(row, columns.terminal),
        gross: amount(row, columns.gross),
        // Fees and refunds the way the report writes them (some put a minus): what was taken off
        fees: fees == null && tax == null ? null : Math.round((Math.abs(fees ?? 0) + Math.abs(tax ?? 0)) * 1000) / 1000,
        refunds: refunds == null ? null : Math.abs(refunds),
        net: amount(row, columns.net),
        payoutDate: columns.payoutDate >= 0 ? parseStatementDate(cell(row, columns.payoutDate), order) : null,
        payoutRef: text(row, columns.payoutRef),
      };
    })
    .filter((row) => row.gross != null || row.net != null);
};

/** Takings less refunds and fees is what was paid out (when the report gives both); null when it can't be checked. */
export const settlementAddsUp = (row: SettlementRow): boolean | null => {
  if (row.gross == null || row.fees == null || row.net == null) return null;
  return Math.abs(row.gross - (row.refunds ?? 0) - row.fees - row.net) < 0.0005;
};
