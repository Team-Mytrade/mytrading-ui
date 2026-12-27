import { companyCurrency, formatDate, formatMoney, formatNumber } from "../company/format";

/**
 * Smart check "assistant.attention": the rules behind "What needs me today". Each source's rows become items with a
 * reason and a score; no AI. The score is a starting point for the kind of work (someone or some money is waiting now),
 * more for each day late, and up to 15 more for the largest amounts of the same kind.
 */

export type TodayKind = "approval" | "order" | "owed" | "bill" | "cash" | "stock" | "shipment" | "task";

export interface Reason { text: string; vars?: Record<string, string | number> }

export interface TodayItem {
  /** Stays the same from one reading to the next, so "Not today" keeps it away. */
  id: string;
  kind: TodayKind;
  title: string;
  who?: string;
  why: Reason;
  /** As shown, in its own currency. */
  amount?: string;
  /** In the company's currency, to compare with others of its kind; none when it is in another one. */
  value?: number;
  daysLate: number;
  score: number;
  route: string;
  action: string;
  /** Tasks: the activity to mark done. */
  taskId?: number;
}

type Row = Record<string, unknown>;
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const text = (v: unknown) => (v == null ? "" : String(v));
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(text(v)) ? text(v).slice(0, 10) : "");

/** Whole days from one yyyy-mm-dd to another; below zero when `to` is earlier. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

const whole = (value: number, currency?: string) => formatMoney(value, { currency, whole: true });
const lateBy = (days: number, late: string, oneLate: string, today: string): Reason =>
  days > 1 ? { text: late, vars: { n: days } } : days === 1 ? { text: oneLate } : { text: today };

/** Confirmed orders promised for today or earlier with goods still to go out. */
export const lateOrders = (rows: Row[], today: string): TodayItem[] =>
  rows.filter((o) => ["CONFIRMED", "APPROVED", "PROCESSING", "PARTIALLY_DELIVERED"].includes(text(o.status)) && !o.closedAt
    && day(o.expectedDeliveryDate) !== "" && day(o.expectedDeliveryDate) <= today).map((o): TodayItem => {
    const late = daysBetween(day(o.expectedDeliveryDate), today);
    const currency = text(o.currencyCode);
    return {
      id: `order:${text(o.id)}`, kind: "order", title: text(o.orderNumber) || `#${text(o.id)}`, who: text(o.customerName),
      why: lateBy(late, "Promised {n} days ago, not all sent", "Promised yesterday, not all sent", "Promised for today, not all sent"),
      amount: whole(num(o.grandTotal), currency || undefined),
      value: !currency || currency === companyCurrency() ? num(o.grandTotal) : undefined,
      daysLate: late, score: late > 0 ? 60 + Math.min(late * 2, 20) : 50,
      route: `/sales-orders?order=${text(o.id)}`, action: "Open order",
    };
  });

/** Overdue invoices, one item per customer (the finance report gives them in the company's currency). */
export const owedByCustomer = (rows: Row[], today: string): TodayItem[] => {
  const byCustomer = new Map<string, { total: number; invoices: number; late: number }>();
  rows.forEach((r) => {
    if (num(r.balanceAmount) <= 0 || !day(r.dueDate)) return;
    const name = text(r.customerName) || "—";
    const sum = byCustomer.get(name) ?? { total: 0, invoices: 0, late: 0 };
    byCustomer.set(name, { total: sum.total + num(r.balanceAmount), invoices: sum.invoices + 1, late: Math.max(sum.late, daysBetween(day(r.dueDate), today)) });
  });
  return [...byCustomer].filter(([, s]) => s.late > 0).map(([name, s]): TodayItem => ({
    id: `owed:${name}`, kind: "owed", title: name,
    why: s.invoices === 1 ? { text: "1 invoice, {n} days late", vars: { n: s.late } } : { text: "{count} invoices, the oldest {n} days late", vars: { count: s.invoices, n: s.late } },
    amount: whole(s.total), value: s.total, daysLate: s.late, score: 40 + Math.min(s.late / 3, 20), route: "/collections", action: "Collect",
  }));
};

/** Vendors' bills overdue or due within three days, one item per vendor. */
export const billsByVendor = (rows: Row[], today: string): TodayItem[] => {
  const byVendor = new Map<string, { name: string; total: number; bills: number; late: number }>();
  rows.forEach((r) => {
    const due = day(r.dueDate);
    if (num(r.balance) <= 0 || !due || daysBetween(today, due) > 3) return;
    const vendor = r.vendor as Row | null | undefined;
    const key = text(vendor?.id ?? vendor?.name);
    const sum = byVendor.get(key) ?? { name: text(vendor?.name) || "—", total: 0, bills: 0, late: -99 };
    byVendor.set(key, { ...sum, total: sum.total + num(r.companyBalance ?? r.balance), bills: sum.bills + 1, late: Math.max(sum.late, daysBetween(due, today)) });
  });
  return [...byVendor].map(([key, s]): TodayItem => ({
    id: `bill:${key}`, kind: "bill", title: s.name,
    why: s.late > 0 ? { text: "Bills to pay: {count}, the oldest {n} days late", vars: { count: s.bills, n: s.late } }
      : s.late === 0 ? { text: "Bills to pay: {count}, the first due today", vars: { count: s.bills } }
        : { text: "Bills to pay: {count}, the first due in {n} days", vars: { count: s.bills, n: -s.late } },
    amount: whole(s.total), value: s.total, daysLate: Math.max(s.late, 0),
    score: s.late >= 0 ? 45 + Math.min(s.late, 15) : 35, route: "/accountsPayable", action: "Pay",
  }));
};

/** The cash-flow forecast: the first of the next four weeks that ends under the company's minimum. */
export const cashShort = (forecast: Row | null, today: string): TodayItem[] => {
  const from = day(forecast?.firstWeekBelowMinimum);
  if (!forecast || !from || daysBetween(today, from) >= 28) return [];
  const minimum = num(forecast.minimumBalance);
  const currency = text(forecast.currency) || undefined;
  return [{
    id: `cash:${from}`, kind: "cash", title: minimum > 0 ? "Cash falls under your minimum" : "Cash runs out",
    why: minimum > 0
      ? { text: "In the week of {date}. Lowest {lowest}, minimum {minimum}.", vars: { date: formatDate(from), lowest: whole(num(forecast.lowestBalance), currency), minimum: whole(minimum, currency) } }
      : { text: "In the week of {date}. Lowest {lowest}.", vars: { date: formatDate(from), lowest: whole(num(forecast.lowestBalance), currency) } },
    daysLate: 0, score: daysBetween(today, from) < 14 ? 85 : 65, route: "/cashFlowForecast", action: "See forecast",
  }];
};

/**
 * Products with nothing left to sell in all warehouses together, when the company keeps them (a reorder level) or orders
 * already hold what there is.
 */
export const stockOuts = (levels: Row[], products: Row[], canReorder: boolean): TodayItem[] => {
  const names = new Map(products.map((p) => [num(p.id), text(p.productName) || text(p.productCode)]));
  const byProduct = new Map<number, { available: number; reserved: number; kept: boolean }>();
  levels.forEach((s) => {
    const id = num(s.productId);
    const sum = byProduct.get(id) ?? { available: 0, reserved: 0, kept: false };
    byProduct.set(id, {
      available: sum.available + num(s.available ?? num(s.quantity) - num(s.reserved)), reserved: sum.reserved + num(s.reserved),
      kept: sum.kept || num(s.reorderLevel) > 0,
    });
  });
  return [...byProduct].filter(([, s]) => s.available <= 0 && (s.kept || s.reserved > 0)).map(([id, s]): TodayItem => ({
    id: `stock:${id}`, kind: "stock", title: names.get(id) || `#${id}`,
    why: s.reserved > 0 ? { text: "Nothing left to sell: orders hold all {n}", vars: { n: formatNumber(s.reserved, 3) } } : { text: "None left in any warehouse" },
    daysLate: 0, score: s.reserved > 0 ? 55 : 50, route: canReorder ? "/purchase-service/reorder" : "/stock-level", action: canReorder ? "Reorder" : "Open",
  }));
};

/** Inbound shipments past their arrival date. */
export const lateShipments = (rows: Row[], today: string): TodayItem[] =>
  rows.filter((s) => s.overdue === true).map((s): TodayItem => {
    const late = day(s.eta) ? Math.max(daysBetween(day(s.eta), today), 0) : 0;
    return {
      id: `shipment:${text(s.id)}`, kind: "shipment", title: text(s.shipmentNumber) || `#${text(s.id)}`, who: text(s.vendorName),
      why: late > 0 ? { text: "Was due to arrive {n} days ago", vars: { n: late } } : { text: "Late to arrive" },
      daysLate: late, score: 40 + Math.min(late, 15), route: "/purchase-service/shipments", action: "Open",
    };
  });

/** The person's own CRM tasks, late or due today. */
export const myTasks = (rows: Row[], today: string): TodayItem[] =>
  rows.filter((task) => task.late === true || (day(task.due) !== "" && day(task.due) <= today)).map((task): TodayItem => {
    const late = day(task.due) ? Math.max(daysBetween(day(task.due), today), 0) : 0;
    return {
      id: `task:${text(task.id)}`, kind: "task", title: text(task.title), who: text(task.about),
      why: late > 0 ? { text: "Your task, {n} days late", vars: { n: late } } : task.late === true ? { text: "Your task, its time has passed" } : { text: "Your task for today" },
      daysLate: late, score: (task.late === true || late > 0 ? 45 : 40) + Math.min(late, 10),
      route: text(task.link).startsWith("/") ? text(task.link) : "/activities", action: "Mark done", taskId: num(task.id),
    };
  });

/** Highest score first, with up to 15 for how large an amount is among its kind; then the latest, then by name. */
export const rank = (items: TodayItem[]): TodayItem[] => {
  const largest = new Map<TodayKind, number>();
  items.forEach((i) => largest.set(i.kind, Math.max(largest.get(i.kind) ?? 0, i.value ?? 0)));
  return items.map((i) => ({ ...i, score: i.score + (i.value && i.value > 0 ? (15 * i.value) / (largest.get(i.kind) || 1) : 0) }))
    .sort((a, b) => b.score - a.score || b.daysLate - a.daysLate || a.title.localeCompare(b.title));
};

/**
 * The few shown first: at most `perKind` of one kind, so many late orders don't push out the one payment to approve.
 * Places still free go to the next in line.
 */
export const leading = (ranked: TodayItem[], places = 5, perKind = 2): TodayItem[] => {
  const taken = new Map<TodayKind, number>();
  const first = new Set<TodayItem>();
  for (const item of ranked) {
    if (first.size === places) break;
    const n = taken.get(item.kind) ?? 0;
    if (n < perKind) { first.add(item); taken.set(item.kind, n + 1); }
  }
  for (const item of ranked) {
    if (first.size >= places) break;
    first.add(item);
  }
  return ranked.filter((i) => first.has(i));
};
