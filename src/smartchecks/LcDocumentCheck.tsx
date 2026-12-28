import { type ReactNode, useEffect, useState } from "react";
import { formatDate, formatMoney } from "../company/format";
import { FoldBox, Group, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

interface Finding { code: string; level: "STOP" | "LOOK"; documentType: string | null; on: string | null; limit: string | null; amount: number | null; allowed: number | null; text: string | null; expected: string | null }
interface View {
  on: boolean; shipmentsRead: boolean; shippedOn: string | null; shipmentNumber: string | null; presentOn: string | null; deadline: string | null;
  byShipment: boolean; passed: number; findings: Finding[];
}
interface Papers {
  shippedOn: string; presentOn: string; clean: string; transhipped: string; freight: string; invoiceNumber: string; invoiceDate: string;
  invoiceAmount: string; invoiceCurrency: string; incoterm: string; insuredAmount: string; insuredCurrency: string; insuredOn: string;
}
const BLANK: Papers = {
  shippedOn: "", presentOn: "", clean: "", transhipped: "", freight: "", invoiceNumber: "", invoiceDate: "", invoiceAmount: "", invoiceCurrency: "",
  incoterm: "", insuredAmount: "", insuredCurrency: "", insuredOn: "",
};
const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];

// Kept left to right inside Arabic sentences
const ltr = (v: string) => `\u2066${v}\u2069`;
const day = (v: string | null) => ltr(formatDate(v ?? ""));

/**
 * Smart check trade.lc-check: an open LC's terms against what the vendor's papers say, before they go to the bank.
 * What is typed here is only compared, never kept. `documentName` gives a document type its name.
 */
export default function LcDocumentCheck({ lc, documentName }: { lc: { id: number; currency: string }; documentName: (type: string) => string }) {
  const base = `/v1/api/invoice/letters-of-credit/${lc.id}/document-check`;
  const [papers, setPapers] = useState<Papers>(BLANK);
  const [asked, setAsked] = useState<{ query: string; lc: unknown; url: string | null }>({ query: "", lc, url: null });
  const query = new URLSearchParams(Object.entries(papers).map(([k, v]) => [k, v.trim()])
    .filter(([k, v]) => v !== "" && !(k.endsWith("Amount") && !(Number(v) > 0)))).toString();
  // Asked once typing pauses, and again when the LC was changed (`turn` only makes the address new)
  useEffect(() => {
    if (asked.query === query && asked.lc === lc) return undefined;
    const timer = window.setTimeout(() => setAsked({ query, lc, url: `${base}?${query}${query ? "&" : ""}turn=${Date.now()}` }), 600);
    return () => window.clearTimeout(timer);
  }, [asked, base, lc, query]);
  const first = useCheck<View>(base);
  const later = useCheck<View>(asked.url);
  if (!first?.on) return null;
  const current = asked.query === query && asked.lc === lc ? (asked.url ? later : first) : null;
  const view = current?.on ? current : null;

  const m = (v: number | null) => ltr(formatMoney(v ?? 0, lc.currency));
  const say = (f: Finding): ReactNode => {
    const doc = f.documentType ? documentName(f.documentType) : "";
    const has = ltr(f.text ?? "");
    const expected = ltr(f.expected ?? "");
    switch (f.code) {
      case "SHIPPED_LATE": return st("Shipped on {date}, after the latest shipment date {limit}.", { date: day(f.on), limit: day(f.limit) });
      case "SHIPS_LATE": return st("The shipment is planned to leave on {date}, after the latest shipment date {limit}. Ask for an amendment, or an earlier sailing.", { date: day(f.on), limit: day(f.limit) });
      case "PRESENTED_LATE": return st("Presented on {date}: more than 21 days after shipment. The last day was {limit}, unless the LC gives another number of days.", { date: day(f.on), limit: day(f.limit) });
      case "EXPIRED": return st("Presented on {date}, after the LC expired on {limit}.", { date: day(f.on), limit: day(f.limit) });
      case "DEADLINE_NEAR": return st("Little time left: the documents must reach the bank by {limit}.", { limit: day(f.limit) });
      case "PART_SHIPMENTS": return st("The LC allows no part shipments, and there are {n} shipments or payments for it.", { n: f.amount ?? 0 });
      case "NOT_CLEAN": return st("{doc}: it notes damage or a defect. Banks only take a clean one.", { doc });
      case "TRANSHIPPED": return st("{doc}: it shows transhipment, which the LC doesn't allow. Banks still take it for goods in containers or by air when one document covers the whole way.", { doc });
      case "FREIGHT_DIFFERS": return st("{doc}: freight is marked {has}, but the LC's delivery term means {expected}.", {
        doc, has: f.text === "PREPAID" ? st("prepaid") : st("to collect"), expected: f.expected === "PREPAID" ? st("prepaid") : st("to collect"),
      });
      case "SHIPMENT_TERM_DIFFERS": return st("The shipment's delivery term differs from the LC's: {has}, the LC says {expected}.", { has, expected });
      case "OTHER_TRANSPORT": return st("Shipment {has} needs this paper, and the LC doesn't list it: {doc}.", { has, doc });
      case "INVOICE_CURRENCY": return st("{doc}: it is in {has}, the LC is in {expected}.", { doc, has, expected });
      case "DATED_AFTER": return st("{doc}: dated {date}, after the documents are presented ({limit}).", { doc, date: day(f.on), limit: day(f.limit) });
      case "INVOICE_TERM_DIFFERS": return st("{doc}: the delivery term is {has}, the LC says {expected}.", { doc, has, expected });
      case "OVER_AMOUNT": return st("{doc}: {amount} is more than the {limit} left under the LC.", { doc, amount: m(f.amount), limit: m(f.allowed) });
      case "SHORT_AMOUNT": return st("{doc}: {amount} is well below the LC's amount, and part shipments aren't allowed (at least {limit} expected).", { doc, amount: m(f.amount), limit: m(f.allowed) });
      case "BILL_DIFFERS": return st("{doc}: {amount} here, but bill {has} is entered with {limit}.", { doc, has, amount: m(f.amount), limit: m(f.allowed) });
      case "INSURANCE_NOT_ASKED": return st("With {has} the vendor insures the goods, but the LC doesn't ask for an insurance paper.", { has });
      case "INSURED_CURRENCY": return st("{doc}: the cover is in {has}, the LC is in {expected}.", { doc, has, expected });
      case "UNDER_INSURED": return st("{doc}: covers {amount}. Banks expect at least 110% of the invoice, {limit}.", { doc, amount: m(f.amount), limit: m(f.allowed) });
      case "INSURED_LATE": return st("{doc}: dated {date}, after shipment on {limit}, unless it says the cover began by then.", { doc, date: day(f.on), limit: day(f.limit) });
      case "DISCREPANT": return st("{doc}: marked discrepant: {has}", { doc, has: f.text ?? "" });
      case "AWAITED": return st("{doc}: not received yet.", { doc });
      default: return null;
    }
  };
  const items = (level: Finding["level"]) => (view?.findings ?? []).filter((f) => f.level === level)
    .map((f, i) => ({ key: `${f.code}-${i}`, node: <span data-finding={f.code}>{say(f)}</span> }));
  const stop = items("STOP");
  const look = items("LOOK");
  const summary = !view ? st("Comparing…") : [
    stop.length ? st("The bank would likely refuse: {n}", { n: stop.length }) : null,
    look.length ? st("To look at: {n}", { n: look.length }) : null,
    !stop.length && !look.length ? st("Nothing found against the terms so far") : null,
    view.deadline ? st("documents due at the bank by {limit}", { limit: day(view.deadline) }) : null,
  ].filter(Boolean).join(" · ");

  const set = (key: keyof Papers, value: string) => setPapers((p) => ({ ...p, [key]: value }));
  const field = (key: keyof Papers, label: string, input: ReactNode) => (
    <div><label className="mb-0.5 block text-xs font-medium text-slate-600 dark:text-gray-300" htmlFor={`lcc-${key}`}>{label}</label>{input}</div>
  );
  const typed = (key: keyof Papers, label: string, type: "date" | "number" | "text", maxLength?: number) => field(key, label, (
    <input id={`lcc-${key}`} className={INPUT} type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined}
      maxLength={maxLength} value={papers[key]} onChange={(e) => set(key, e.target.value)} />
  ));
  const choice = (key: keyof Papers, label: string, options: [string, string][]) => field(key, label, (
    <select id={`lcc-${key}`} className={INPUT} value={papers[key]} onChange={(e) => set(key, e.target.value)}>
      <option value="">—</option>
      {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  ));
  const yesNo: [string, string][] = [["true", st("Yes")], ["false", st("No")]];

  return (
    <FoldBox name="lc-check" title={st("Check against the LC's terms")} summary={summary} warn={stop.length > 0}>
      <p className={NOTE}>{st("Enter what the papers say, as they come in. Nothing typed here is kept, and empty boxes aren't compared.")}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {typed("shippedOn", st("Shipped on"), "date")}
        {typed("presentOn", st("Goes to the bank on"), "date")}
        {choice("clean", st("Transport document is clean"), yesNo)}
        {choice("transhipped", st("Shows transhipment"), yesNo)}
        {choice("freight", st("Freight"), [["PREPAID", st("prepaid")], ["COLLECT", st("to collect")]])}
        {typed("invoiceNumber", st("Invoice number"), "text", 60)}
        {typed("invoiceDate", st("Invoice date"), "date")}
        {typed("invoiceAmount", st("Invoice amount"), "number")}
        {typed("invoiceCurrency", st("Invoice currency"), "text", 3)}
        {choice("incoterm", st("Delivery term on the invoice"), TERMS.map((v) => [v, v]))}
        {typed("insuredAmount", st("Insured amount"), "number")}
        {typed("insuredCurrency", st("Insurance currency"), "text", 3)}
        {typed("insuredOn", st("Insurance dated"), "date")}
      </div>
      <Group title={st("The bank would likely refuse")} items={stop} />
      <Group title={st("Look at")} items={look} />
      {view && (
        <p className={`mt-2 ${NOTE}`}>
          {[
            view.shipmentNumber && view.shippedOn ? st("Shipped on {date} taken from shipment {has}.", { date: day(view.shippedOn), has: ltr(view.shipmentNumber) }) : null,
            view.shipmentsRead ? null : st("The order's shipments couldn't be read, so only what is typed is compared."),
            st("{n} points agree.", { n: view.passed }),
            st("By the banks' usual rules (UCP 600). The bank decides, and the LC's own wording comes first: goods, ports, names and special conditions are not compared."),
          ].filter(Boolean).join(" ")}
        </p>
      )}
    </FoldBox>
  );
}
