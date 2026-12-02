// FIN-8: expense categories, and the profit and loss with and without one-off items. The invoice service says what of each
// account's amount is one-off; leaving it out, and adding accounts up by category, is worked out here.
import { useEffect, useState } from "react";
import axios from "axios";
import { INVOICE_API, Option } from "./invoiceShared";
import { t } from "../../i18n/i18n";

/** What an owner calls an expense, in the order the statements show them. */
export const EXPENSE_CATEGORIES: Option[] = [
  { id: "PEOPLE", name: "Salaries and staff" },
  { id: "RENT", name: "Rent and premises" },
  { id: "UTILITIES", name: "Utilities and telephone" },
  { id: "DELIVERY", name: "Delivery and vehicles" },
  { id: "MARKETING", name: "Sales and marketing" },
  { id: "OFFICE", name: "Office and software" },
  { id: "REPAIRS", name: "Repairs and maintenance" },
  { id: "TRAVEL", name: "Travel and entertainment" },
  { id: "PROFESSIONAL", name: "Professional fees and licences" },
  { id: "INSURANCE", name: "Insurance" },
  { id: "BANK", name: "Bank and finance charges" },
  { id: "LOSSES", name: "Stock and cash losses" },
  { id: "BAD_DEBTS", name: "Bad debts" },
  { id: "DEPRECIATION", name: "Depreciation and assets" },
  { id: "FINES", name: "Fines and penalties" },
  { id: "TAXES", name: "Taxes not recovered" },
  { id: "GOODS", name: "Goods and direct costs" },
  { id: "OTHER", name: "Other expenses" },
];
const ORDER = new Map(EXPENSE_CATEGORIES.map((c, i) => [c.id, i]));

/** A category in the screen's language; one a newer service knows and this screen doesn't shows its code. */
export const categoryName = (code?: string | null): string => {
  const known = EXPENSE_CATEGORIES.find((c) => c.id === code);
  return known ? t(known.name) : code || t("Other expenses");
};

export interface AccountCategory {
  accountId: number;
  accountCode: string;
  accountName: string;
  active: boolean;
  /** The company's own choice, if any; what it is without one; what counts. */
  chosen: string | null;
  automatic: string;
  category: string;
}
export const CATEGORIES_API = `${INVOICE_API}/general-accounts/expense-categories`;

/** The expense accounts' categories: null until they are there, none when they can't be read. Read only while wanted. */
export const useExpenseCategories = (wanted = true): { list: AccountCategory[] | null; reload: () => void } => {
  const [list, setList] = useState<AccountCategory[] | null>(null);
  const [read, setRead] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    axios
      .get<AccountCategory[]>(CATEGORIES_API, { skipSessionExpiredHandling: true } as object)
      .then((r) => alive && setList(Array.isArray(r.data) ? r.data : []))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [wanted, read]);
  return { list, reload: () => setRead((n) => n + 1) };
};

/** The category of an account, from the list; one not in it is among the others. */
export const categoryLookup = (list: AccountCategory[] | null): ((accountId: number) => string) => {
  const by = new Map((list ?? []).map((a) => [a.accountId, a.category]));
  return (accountId) => by.get(accountId) ?? "OTHER";
};

/** Things of accounts gathered by category, in the categories' order; an unknown one is last. */
export const gathered = <T,>(items: T[], accountOf: (item: T) => number, category: (accountId: number) => string): { category: string; items: T[] }[] => {
  const groups = new Map<string, T[]>();
  items.forEach((item) => {
    const key = category(accountOf(item));
    groups.set(key, [...(groups.get(key) ?? []), item]);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99))
    .map(([key, list]) => ({ category: key, items: list }));
};

/* ================= One-off items ================= */

export interface PnlLine {
  accountId: number;
  accountCode: string;
  accountName: string;
  amount: number;
}
export type PnlSection = "REVENUE" | "COST_OF_SALES" | "EXPENSES";
export interface OneOffLine extends PnlLine {
  section: PnlSection;
}
/** The parts of a profit and loss that one-off items are taken out of. */
export interface Pnl {
  revenue: PnlLine[];
  totalRevenue: number;
  costOfSales: PnlLine[];
  totalCostOfSales: number;
  grossProfit: number;
  expenses: PnlLine[];
  totalExpenses: number;
  netProfit: number;
  oneOff?: OneOffLine[];
  oneOffProfit?: number;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;
const none = (value: number) => Math.abs(value) < 0.0005;

/** What one-off items did to the profit (income up, costs down). */
export const oneOffProfit = (pnl?: Pnl | null): number => Number(pnl?.oneOffProfit ?? 0);

/** What a one-off line did to the profit. */
export const effectOf = (line: OneOffLine): number => (line.section === "REVENUE" ? Number(line.amount) : -Number(line.amount));

export const hasOneOff = (...statements: (Pnl | null | undefined)[]): boolean => statements.some((p) => (p?.oneOff ?? []).some((l) => !none(Number(l.amount))));

/** The profit and loss as it would be without the items marked one-off. */
export const withoutOneOff = <T extends Pnl>(pnl: T): T => {
  if (!hasOneOff(pnl)) return pnl;
  const oneOff = pnl.oneOff ?? [];
  const section = (lines: PnlLine[], name: PnlSection): PnlLine[] => {
    const out = new Map(oneOff.filter((l) => l.section === name).map((l) => [l.accountId, l]));
    const here = new Set(lines.map((l) => l.accountId));
    return [
      ...lines.map((l) => ({ ...l, amount: round3(Number(l.amount) - Number(out.get(l.accountId)?.amount ?? 0)) })),
      // An account that came to nothing only because of its one-off part
      ...[...out.values()].filter((l) => !here.has(l.accountId))
        .map((l) => ({ accountId: l.accountId, accountCode: l.accountCode, accountName: l.accountName, amount: round3(-Number(l.amount)) })),
    ]
      .filter((l) => !none(l.amount))
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode, undefined, { numeric: true }));
  };
  const total = (lines: PnlLine[]) => round3(lines.reduce((sum, l) => sum + l.amount, 0));
  const revenue = section(pnl.revenue, "REVENUE"), costOfSales = section(pnl.costOfSales, "COST_OF_SALES"), expenses = section(pnl.expenses, "EXPENSES");
  const totalRevenue = total(revenue), totalCostOfSales = total(costOfSales), totalExpenses = total(expenses);
  const grossProfit = round3(totalRevenue - totalCostOfSales);
  return { ...pnl, revenue, totalRevenue, costOfSales, totalCostOfSales, grossProfit, expenses, totalExpenses, netProfit: round3(grossProfit - totalExpenses), oneOff: [], oneOffProfit: 0 };
};

/** Marks an entry, a bill or an expense entry as one-off, or takes the mark off. */
export const markOneOff = (what: "journal-entries" | "purchase-invoices" | "expenses-revenue", id: number, oneOff: boolean) =>
  axios.put(`${INVOICE_API}/${what}/${id}/one-off`, { oneOff });
