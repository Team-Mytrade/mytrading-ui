import ExpenseCodingAi from "./ExpenseCodingAi";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { AlertTriangle, BookOpen, CheckCircle2, Info } from "lucide-react";
import { companyCurrency, formatDate, formatMoney } from "../company/format";
import { CARD, CARD_TITLE, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { st } from "./smartCheckWords";

/**
 * Smart checks where people decide (margin guard, unusual order, vendor scorecard, price variance, accruals, tax codes).
 * They only warn. A check that is off, or that can't be read or seen by this person, shows nothing.
 */

export function useCheck<T>(url: string | null): T | null {
  const [found, setFound] = useState<{ url: string; data: T } | null>(null);
  useEffect(() => {
    if (!url) return undefined;
    let current = true;
    axios.get<T>(url).then((r) => { if (current) setFound({ url, data: r.data }); }).catch(() => undefined);
    return () => { current = false; };
  }, [url]);
  // Never another record's answer while this one's is on its way
  return found && found.url === url ? found.data : null;
}

type Tone = "warn" | "fine" | "note";
const TONE: Record<Tone, { box: string; icon: typeof Info }> = {
  warn: { box: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200", icon: AlertTriangle },
  fine: { box: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", icon: CheckCircle2 },
  note: { box: "border-slate-200 bg-slate-50 text-slate-600 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-300", icon: Info },
};

export function Box({ tone, title, lines, after, name }: { tone: Tone; title?: string; lines: ReactNode[]; after?: ReactNode; name: string }) {
  const Icon = TONE[tone].icon;
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${TONE[tone].box}`} data-smart-check={name} role={tone === "warn" ? "alert" : undefined}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {lines.length > 1 ? <ul className="list-disc space-y-0.5 ps-4">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : lines.map((l, i) => <p key={i}>{l}</p>)}
        {after && <p className="opacity-80">{after}</p>}
      </div>
    </div>
  );
}

const quantity = (v: number | null | undefined) => (v == null ? "" : Number(v).toLocaleString("en", { maximumFractionDigits: 3 }));

/* ---------------- Sales order, before it is confirmed ---------------- */

interface OrderView {
  currencyCode: string | null;
  margin: { floorPercent: number | null; checked: boolean; below: { line: number; item: string; price: number; floorPrice: number | null; marginPercent: number | null }[] } | null;
  unusual: { earlierOrders: number; enough: boolean; findings: { kind: string; line: number | null; item: string | null; now: number | null; usual: number | null; text: string | null }[] } | null;
}

export function OrderChecks({ orderId }: { orderId: number }) {
  const view = useCheck<OrderView>(`/v1/api/sales/sales-orders/${orderId}/checks`);
  if (!view || (!view.margin && !view.unusual)) return null;
  const money = (v: number | null) => formatMoney(Number(v ?? 0), view.currencyCode ?? undefined);
  const warnings: string[] = [];
  const notes: string[] = [];
  const { margin, unusual } = view;
  if (margin) {
    if (margin.floorPercent == null) notes.push(st("No margin floor is set yet. A sales approver can set it in Pricing rules."));
    else {
      margin.below.forEach((l) => warnings.push(
        st("Line {line} ({item}) sells at {price}, below your margin floor of {floor}%.", { line: l.line, item: l.item, price: money(l.price), floor: margin.floorPercent ?? 0 })
        + (l.floorPrice != null && l.marginPercent != null ? ` ${st("Its margin is {margin}%. A price of {keeps} keeps the floor.", { margin: l.marginPercent, keeps: money(l.floorPrice) })}` : "")));
      if (!margin.checked) notes.push(st("The margin couldn't be checked right now."));
      else if (margin.below.length === 0) notes.push(st("Every line keeps the margin floor of {floor}%.", { floor: margin.floorPercent }));
    }
  }
  if (unusual) {
    unusual.findings.forEach((f) => {
      const item = f.item ?? "";
      if (f.kind === "QUANTITY") warnings.push(st("{item}: {now} ordered, usually {usual} (base units).", { item, now: quantity(f.now), usual: quantity(f.usual) }));
      if (f.kind === "NEW_ITEM") warnings.push(st("{item}: not ordered by this customer in the last twelve months.", { item }));
      if (f.kind === "TOTAL") warnings.push(st("The order is {now} in all, usually {usual}.", { now: money(f.now), usual: money(f.usual) }));
      if (f.kind === "NEW_ADDRESS") warnings.push(st("A delivery address this customer hasn't used before: {text}.", { text: f.text ?? "" }));
      if (f.kind === "RUSH") warnings.push(st("Days until it is wanted: {now}, usually {usual}.", { now: quantity(f.now), usual: quantity(f.usual) }));
    });
    if (!unusual.enough) notes.push(st("Too few earlier orders ({n}) to say what is usual for this customer.", { n: unusual.earlierOrders }));
    else if (unusual.findings.length === 0) notes.push(st("Nothing unusual against the customer's last {n} orders.", { n: unusual.earlierOrders }));
  }
  const open = (margin && (margin.floorPercent == null || !margin.checked)) || (unusual && !unusual.enough);
  return (
    <div className="space-y-2">
      {warnings.length > 0 && <Box name="order" tone="warn" title={st("Worth a look before you confirm")} lines={warnings} />}
      {notes.length > 0 && <Box name="order-notes" tone={open ? "note" : "fine"} title={warnings.length === 0 ? st("Checked before you confirm") : undefined} lines={notes} />}
    </div>
  );
}

/* ---------------- Purchase ---------------- */

interface PriceView {
  on: boolean; limitPercent: number; ratesKnown: boolean;
  lines: { line: number; item: string; price: number; usual: number | null; percent: number | null; earlier: number; high: boolean; last: number | null; lastVendor: string | null; lastDate: string | null }[];
}

export function PurchasePriceCheck({ orderId }: { orderId: number | null }) {
  const view = useCheck<PriceView>(orderId ? `/v1/api/purchase/purchase-orders/${orderId}/price-check` : null);
  if (!view?.on || view.lines.length === 0) return null;
  const money = (v: number | null) => formatMoney(Number(v ?? 0), companyCurrency());
  const high = view.lines.filter((l) => l.high);
  const unknown = view.lines.filter((l) => l.usual == null).length;
  const lines = high.map((l) => st("Line {line} ({item}): {price}, {percent}% above the usual {usual}.", { line: l.line, item: l.item, price: money(l.price), percent: l.percent ?? 0, usual: money(l.usual) })
    + (l.last != null && l.lastDate ? ` ${st("Last paid {last} to {vendor} on {date}.", { last: money(l.last), vendor: l.lastVendor ?? "", date: formatDate(l.lastDate) })}` : ""));
  if (high.length === 0 && unknown < view.lines.length) lines.push(st("No price is {limit}% or more above what the item usually costs.", { limit: view.limitPercent }));
  if (unknown > 0) lines.push(st("Lines with no earlier purchases to compare with: {n}.", { n: unknown }));
  return (
    <Box name="price" tone={high.length ? "warn" : unknown === view.lines.length || !view.ratesKnown ? "note" : "fine"} title={st("Prices against the last twelve months")} lines={lines}
      after={!view.ratesKnown ? st("Exchange rates couldn't be read, so only orders in the same currency were compared.")
        : high.length ? st("Prices in the company's currency, per the line's unit, after discount.") : undefined} />
  );
}

interface ScorecardView {
  on: boolean;
  vendors: { vendorId: number; receipts: number; onTimePercent: number | null; averageDaysLate: number | null; rejectedPercent: number | null; returnedPercent: number | null;
    priceTrendPercent: number | null; itemsCompared: number; score: number | null; grade: string | null }[];
}
const GRADE: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800", B: "bg-cyan-100 text-cyan-800", C: "bg-amber-100 text-amber-800", D: "bg-rose-100 text-rose-800",
};
const TH = "px-3 py-2 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-xs text-slate-700 dark:text-gray-200";

/** The number of vendors is in the address, so the cards are read again when one is added. */
export function VendorScorecards({ rfqId, vendors }: { rfqId: number; vendors: { vendorId: number; vendorName: string | null }[] }) {
  const view = useCheck<ScorecardView>(`/v1/api/purchase/rfqs/${rfqId}/scorecards?vendors=${vendors.length}`);
  if (!view?.on || view.vendors.length === 0) return null;
  const percent = (v: number | null) => (v == null ? "–" : `${v}%`);
  return (
    <div className={`${CARD} overflow-hidden`} data-smart-check="scorecards">
      <div className="border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h3 className={CARD_TITLE}>{st("Vendors in the last twelve months")}</h3>
        <p className="text-xs text-slate-500">{st("The price trend is the last six months against the six before, for the same items.")}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>{["Vendor", "Grade", "Receipts", "On time", "Rejected", "Sent back", "Price trend"].map((h) => <th key={h} className={TH}>{st(h)}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.vendors.map((v) => (
              <tr key={v.vendorId}>
                <td className={`${TD} font-medium`}>{vendors.find((x) => x.vendorId === v.vendorId)?.vendorName ?? v.vendorId}</td>
                <td className={TD}>
                  {v.grade ? <span className={`rounded-full px-2 py-0.5 font-semibold ${GRADE[v.grade] ?? ""}`}>{v.grade} · {v.score}</span>
                    : <span className="text-slate-400">{st("Too few receipts")}</span>}
                </td>
                <td className={TD}>{v.receipts}</td>
                <td className={TD}>
                  {percent(v.onTimePercent)}
                  {!!v.averageDaysLate && <div className="text-[11px] text-slate-500">{st("Average days late: {n}", { n: v.averageDaysLate })}</div>}
                </td>
                <td className={TD}>{percent(v.rejectedPercent)}</td>
                <td className={TD}>{percent(v.returnedPercent)}</td>
                <td className={TD}>
                  <span dir="ltr" className={(v.priceTrendPercent ?? 0) > 0 ? "text-rose-600" : (v.priceTrendPercent ?? 0) < 0 ? "text-emerald-700" : ""}>
                    {v.priceTrendPercent == null ? "–" : `${v.priceTrendPercent > 0 ? "+" : ""}${v.priceTrendPercent}%`}
                  </span>
                  {v.itemsCompared > 0 && <div className="text-[11px] text-slate-500">{st("Items compared: {n}", { n: v.itemsCompared })}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Tax codes: a draft invoice, a vendor's bill ---------------- */

interface TaxView { on: boolean; productsRead: boolean; findings: { kind: string; line: number | null; item: string | null; has: string | null; expected: string | null }[] }

const TAX_WORDS: Record<string, string> = {
  CODE_DIFFERS: "Line {line} ({item}) has tax code {has}; the item's own is {expected}.",
  NO_CODE: "Line {line} ({item}) has no tax code and is taxed at {has}; the item's own code is {expected}.",
  RATE_DIFFERS: "Line {line} ({item}) is taxed at {has}, but its code is {expected}.",
  TAX_ON_TAX_FREE: "Line {line} ({item}) is taxed at {has} although the supply is tax-free ({expected}).",
  CUSTOMER_ABROAD: "The customer is in {has}, and tax is charged as for a sale at home. Is it an export?",
  EXPORT_AT_HOME: "The sale is marked as an export, but it goes to {has}, your own country.",
  NOT_REGISTERED: "Tax is charged, but the company is set up without tax registration.",
  NO_TAX_NUMBER: "Tax is charged, but the company's tax number is missing in Company Settings.",
  NO_PLACE: "The place of supply is missing, so CGST/SGST or IGST can't be told for sure.",
  PLACE_DIFFERS: "The place of supply is {has}, but the customer's GSTIN is of {expected}.",
  NO_HSN: "No HSN/SAC code on line {has}.",
  BILL_RATE_HIGH: "The tax is {has} of the bill, more than your highest rate of {expected}.",
  BILL_TAX_FROM_ABROAD: "The vendor is in {has}, but the bill carries local tax. Tax from abroad can't be claimed.",
  BILL_NO_REVERSE_CHARGE: "The vendor is in {has} and charged no tax. A service from abroad usually needs reverse charge.",
  BILL_VENDOR_NO_NUMBER: "The bill has tax, but the vendor has no tax number on file. Without one the tax can't be claimed.",
  BILL_STATE_DIFFERS: "The bill is kept as {has}, but the vendor's GSTIN makes it {expected}.",
};
const SUPPLY: Record<string, string> = { EXPORT: "Export", RE_EXPORT: "Re-export", DESIGNATED_ZONE: "Designated zone" };

const taxLines = (view: TaxView) => view.findings.filter((f) => TAX_WORDS[f.kind]).map((f) => st(TAX_WORDS[f.kind], {
  line: f.line ?? "", item: f.item ?? "", has: f.has ?? "", expected: f.kind === "TAX_ON_TAX_FREE" ? st(SUPPLY[f.expected ?? ""] ?? "") : f.expected ?? "",
}));

export function InvoiceTaxCheck({ invoiceId, version }: { invoiceId: number; version?: string }) {
  const view = useCheck<TaxView>(`/v1/api/invoice/invoices/${invoiceId}/tax-check${version ? `?v=${encodeURIComponent(version)}` : ""}`);
  if (!view?.on) return null;
  const lines = taxLines(view);
  const unread = view.productsRead ? undefined : st("The items' own tax codes couldn't be read, so the lines weren't compared with them.");
  if (lines.length > 0) return <Box name="tax" tone="warn" title={st("Tax: worth a look before you issue")} lines={lines} after={unread} />;
  return unread ? <Box name="tax" tone="note" lines={[unread]} /> : <Box name="tax" tone="fine" lines={[st("The tax codes fit the items and the customer.")]} />;
}

interface BillView { on: boolean; amount: number; usual: number | null; percent: number | null; earlier: number; high: boolean }

/** A saved bill: its tax, and its amount against what the vendor usually bills. */
export function BillChecks({ billId }: { billId: number }) {
  const tax = useCheck<TaxView>(`/v1/api/invoice/purchase-invoices/${billId}/tax-check`);
  const price = useCheck<BillView>(`/v1/api/invoice/purchase-invoices/${billId}/price-check`);
  const lines = tax?.on ? taxLines(tax) : [];
  if (price?.on && price.high) {
    const money = (v: number | null) => formatMoney(Number(v ?? 0), companyCurrency());
    lines.unshift(st("{amount} before tax, {percent}% above the usual {usual} of this vendor's last {n} bills.",
      { amount: money(price.amount), percent: price.percent ?? 0, usual: money(price.usual), n: price.earlier }));
  }
  return lines.length === 0 ? null : <Box name="bill" tone="warn" title={st("Worth a look on this bill")} lines={lines} />;
}

/* ---------------- Coding: how the same was booked before, while a bill or expense is typed ---------------- */

export interface CodingField { field: "COST_CENTRE" | "TAX_RATE" | "REVERSE_CHARGE" | "CREDIT_DAYS" | "CATEGORY" | "ACCOUNT"; value: string; label: string | null; times: number; outOf: number }

const CODING_NAME: Record<CodingField["field"], string> = {
  COST_CENTRE: "Cost centre", TAX_RATE: "Tax rate", REVERSE_CHARGE: "Reverse charge", CREDIT_DAYS: "Due after", CATEGORY: "Category", ACCOUNT: "Ledger account",
};

/**
 * What the form could take over: isSet tells what it holds already (not offered again), use puts one in. Nothing is
 * filled in by itself. label: the form's own name for a value (a category).
 */
function Coding({ url, isSet, use, label }: { url: string | null; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void; label?: (f: CodingField) => string }) {
  const view = useCheck<{ on: boolean; fields: CodingField[] }>(url);
  const open = view?.on ? view.fields.filter((f) => !isSet(f)) : [];
  if (open.length === 0) return null;
  const text = (f: CodingField) => (f.field === "TAX_RATE" ? `${f.value}%` : f.field === "CREDIT_DAYS" ? st("{n} days", { n: f.value }) : f.field === "REVERSE_CHARGE" ? st("Yes") : f.label ?? label?.(f) ?? f.value);
  return (
    <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900 dark:border-cyan-900/50 dark:bg-cyan-950/30 dark:text-cyan-200" data-smart-check="coding">
      <p className="font-semibold">{st("As booked before")}</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {open.map((f) => (
          <button key={f.field} type="button" onClick={() => use(f)} title={st("Click to use it")}
            className="rounded-full border border-cyan-300 bg-white px-2.5 py-1 text-start text-xs hover:bg-cyan-100 dark:border-cyan-800 dark:bg-[#222222]">
            {st(CODING_NAME[f.field])}: <span className="font-semibold">{text(f)}</span> <span className="opacity-70">({st("{n} of {all}", { n: f.times, all: f.outOf })})</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function BillCoding({ vendorId, isSet, use }: { vendorId?: string; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void }) {
  return <Coding url={vendorId ? `/v1/api/invoice/purchase-invoices/coding?vendorId=${encodeURIComponent(vendorId)}` : null} isSet={isSet} use={use} />;
}

export function ExpenseCoding({ type, description, isSet, use, label }: { type: string; description: string; isSet: (f: CodingField) => boolean; use: (f: CodingField) => void; label: (f: CodingField) => string }) {
  // Asked once typing pauses, not on every key
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setAsked(description.trim()), 500);
    return () => window.clearTimeout(timer);
  }, [description]);
  return (
    <>
      <Coding url={asked.length >= 3 ? `/v1/api/invoice/expenses-revenue/coding?type=${type}&description=${encodeURIComponent(asked.slice(0, 200))}` : null} isSet={isSet} use={use} label={label} />
      <ExpenseCodingAi type={type} description={asked} isSet={isSet} use={use} label={label} />
    </>
  );
}

/* ---------------- When open customer invoices will probably be paid ---------------- */

export interface PayDate { invoiceId: number; expected: string; from: string | null; to: string | null; basis: "PROMISE" | "CUSTOMER" | "COMPANY" | "DUE" | "PAST"; sure: "HIGH" | "MEDIUM" | "LOW"; usualDays: number | null; payments: number }
interface PayDatesView { on: boolean; accuracy: { invoices: number; daysOff: number; dueDaysOff: number } | null; invoices: PayDate[] }

/** By invoice; null while the check is off or can't be read, so the page shows no column for it. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePayDates(): { byInvoice: Map<number, PayDate>; accuracy: PayDatesView["accuracy"] } | null {
  const view = useCheck<PayDatesView>("/v1/api/invoice/accounts-receivable/pay-dates");
  return useMemo(() => (view?.on ? { byInvoice: new Map(view.invoices.map((i) => [i.invoiceId, i])), accuracy: view.accuracy } : null), [view]);
}

export function ExpectedPayDate({ date }: { date?: PayDate }) {
  if (!date) return <span className="text-sm text-slate-400">–</span>;
  const why = date.basis === "PROMISE" ? st("promised")
    : date.basis === "PAST" ? st("later than they have paid before")
    : date.basis === "DUE" ? st("no payments to go by")
    : date.basis === "COMPANY" ? st("from all customers' payments")
    : date.usualDays == null ? "" : date.usualDays > 0 ? st("usually {n} days late", { n: date.usualDays }) : date.usualDays < 0 ? st("usually {n} days early", { n: -date.usualDays }) : st("usually on time");
  return (
    <span className="text-sm text-slate-700 dark:text-gray-200">
      {formatDate(date.expected)}
      <span className={`block text-xs ${date.basis === "PAST" ? "font-semibold text-amber-700" : "text-slate-500"}`}>{why}</span>
      {date.from && date.to && date.from !== date.to && <span className="block text-xs text-slate-400">{st("likely {from} to {to}", { from: formatDate(date.from), to: formatDate(date.to) })}</span>}
    </span>
  );
}

export function PayDateAccuracy({ accuracy }: { accuracy: PayDatesView["accuracy"] }) {
  return (
    <p className="text-xs text-slate-500 dark:text-gray-400" data-smart-check="pay-dates">
      {accuracy ? st("Expected dates tried on the last {n} paid invoices: half were within {days} days of the real one (the due date alone: {due} days).", { n: accuracy.invoices, days: accuracy.daysOff, due: accuracy.dueDaysOff })
        : st("Expected dates come from when earlier invoices were paid. Too few are paid yet to say how close they are.")}
    </p>
  );
}

/* ---------------- Month close ---------------- */

interface Suggestion { kind: "BILL" | "EXPENSE"; name: string; amount: number; months: number; lastDate: string; expenseAccountId: number | null; expenseAccount: string | null; entryNumber: string | null }
interface AccrualView { on: boolean; month: string; entryDate: string; reverseOn: string; liabilityAccountId: number | null; liabilityAccount: string | null; suggestions: Suggestion[] }

/** What the journal entry form is filled in with when a suggestion is opened (Journal Entries reads it from the link). */
export interface AccrualDraft { entryDate: string; reverseOn: string; description: string; amount: number; expenseAccountId: number | null; liabilityAccountId: number | null }

/** version: changes when the month is checked again. */
export function AccrualSuggestions({ month, version, canCreate }: { month: string; version: number; canCreate: boolean }) {
  const navigate = useNavigate();
  const view = useCheck<AccrualView>(month ? `/v1/api/invoice/month-close/accruals?month=${month}&v=${version}` : null);
  if (!view?.on) return null;
  const open = (s: Suggestion) => {
    const accrual: AccrualDraft = {
      entryDate: view.entryDate, reverseOn: view.reverseOn, description: st("Accrual: {name}, {month}", { name: s.name, month: view.month }), amount: s.amount,
      expenseAccountId: s.expenseAccountId, liabilityAccountId: view.liabilityAccountId,
    };
    navigate("/journalEntries", { state: { accrual } });
  };
  return (
    <div className={`${CARD} p-4`} data-smart-check="accruals">
      <h3 className={CARD_TITLE}>{st("Accrual suggestions")}</h3>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {view.suggestions.length === 0 ? st("Nothing that usually comes is missing this month.")
          : st("Bills and expenses that usually come and aren't in for this month. Open one as a journal entry: it is dated the month's last day and reverses itself on the first of the next month.")}
        {" "}{st("Goods received and not billed are in the books already, so they are not listed.")}
      </p>
      {view.suggestions.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
          {view.suggestions.map((s) => (
            <li key={`${s.kind}-${s.name}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="text-xs text-slate-600 dark:text-gray-300">
                <div className="text-sm font-semibold text-slate-800 dark:text-white">{s.name} <span className="text-xs font-normal text-slate-500">· {st(s.kind === "BILL" ? "Bill" : "Expense")}</span></div>
                {st("In {n} of the last 6 months, last on {date}", { n: s.months, date: formatDate(s.lastDate) })}
                {s.expenseAccount ? ` · ${s.expenseAccount}` : ""}
              </div>
              <div className="flex items-center gap-3">
                <div className="text-end">
                  <div className="text-[11px] text-slate-500">{st("Usual month")}</div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-white">{formatMoney(s.amount, companyCurrency())}</div>
                </div>
                {s.entryNumber ? <span className="text-xs font-medium text-emerald-700">{st("Accrued already: {number}", { number: s.entryNumber })}</span>
                  : canCreate && <button type="button" className={SECONDARY_BUTTON} onClick={() => open(s)}><BookOpen className="h-4 w-4" /> {st("Open as journal entry")}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
