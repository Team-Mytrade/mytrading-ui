import { companyCurrency, formatMoney, type MoneyOptions } from "../../company/format";

/** What was paid in one currency (a payroll run's `totals`). Amounts in different currencies are never added up. */
export interface CurrencyAmount {
  currency?: string | null;
  amount?: number | null;
}

/** The currency a salary is paid in; the company's own when none was recorded with it. */
export const payCurrency = (currency?: string | null): string => String(currency ?? "").trim().toUpperCase() || companyCurrency();

/** The currencies in use: the company's own first, then by code. */
export const currenciesOf = (currencies: (string | null | undefined)[]): string[] => {
  const own = companyCurrency();
  return [...new Set(currencies.map(payCurrency))].sort((a, b) => Number(b === own) - Number(a === own) || a.localeCompare(b));
};

/** One total per currency, in that order. */
export const totalPerCurrency = <T,>(items: T[], currency: (item: T) => string | null | undefined, amount: (item: T) => unknown): { currency: string; amount: number }[] =>
  currenciesOf(items.map(currency)).map((code) => ({
    currency: code,
    amount: items.reduce((total, item) => (payCurrency(currency(item)) === code ? total + (Number(amount(item)) || 0) : total), 0),
  }));

/** "₹1,04,500.00 · QAR 10,660.00": a figure for each currency. */
export const moneyPerCurrency = (amounts: CurrencyAmount[], options: Omit<MoneyOptions, "currency"> = {}): string => {
  const totals = totalPerCurrency(amounts, (a) => a.currency, (a) => a.amount);
  const paid = totals.filter((total) => total.amount !== 0);
  return (paid.length ? paid : totals.slice(0, 1)).map((total) => formatMoney(total.amount, { ...options, currency: total.currency })).join(" · ")
    || formatMoney(0, options);
};

/** What a payroll run pays, by currency; its one total when the service sends no split. */
export const runPay = (totals: CurrencyAmount[] | null | undefined, total?: number | null): CurrencyAmount[] =>
  totals?.length ? totals : [{ amount: total ?? 0 }];

/**
 * A report's rows with one per key and currency, the fields in `add` added up: salaries without a currency belong to the
 * company's own.
 */
export const oneRowPerCurrency = <T extends { currency?: string | null }>(rows: T[], key: (row: T) => string, add: (keyof T)[]): (T & { currency: string })[] => {
  const merged = new Map<string, T & { currency: string }>();
  rows.forEach((row) => {
    const currency = payCurrency(row.currency);
    const id = `${currency}|${key(row)}`;
    const kept = merged.get(id);
    if (!kept) return void merged.set(id, { ...row, currency });
    add.forEach((field) => { kept[field] = ((Number(kept[field]) || 0) + (Number(row[field]) || 0)) as (T & { currency: string })[keyof T]; });
  });
  return [...merged.values()];
};
