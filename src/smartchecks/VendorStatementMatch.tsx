import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { FileSearch } from "lucide-react";
import PaginatedPopup from "../components/common/unpopup";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../pages/Invoice/invoiceShared";
import { DateOrder, findHeaderRow, parseStatementAmount, parseStatementDate, readStatementFile } from "../pages/Invoice/bankShared";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { formatDate, formatMoney } from "../company/format";
import StatementLines, { isScan, READING_API, ReadingStatus, readScan, Scan, scanLines, SCANS } from "./StatementLines";
import { st } from "./smartCheckWords";

/**
 * Vendor statement match (smart check, on the Vendor Ledger): the vendor's own statement, read from its Excel or CSV file
 * here in the browser, or from a PDF or photo by AI (StatementLines), against our books. The file isn't kept; nothing is
 * posted or changed.
 */

const API = "/v1/api/invoice/accounts-payable/statement-match";
// Comparing saves nothing, so no "Saved successfully"
const QUIET = { quiet: true } as object;

interface Ours { date: string | null; type: string; number: string | null; amount: number }
type State = "MATCHED" | "NUMBER_DIFFERS" | "TOGETHER" | "TAX_KEPT" | "AMOUNT_DIFFERS" | "TWICE" | "NOT_IN_BOOKS";
interface Row { line: number; date: string; reference: string | null; description: string | null; amount: number; state: State; ours: Ours[]; difference: number; hint: "WAITING" | "CANCELLED" | "NETTED" | null }
interface Left { date: string; type: string; number: string | null; amount: number; why: "NOT_ON_STATEMENT" | "DUPLICATE" | "ON_ITS_WAY" }
interface View {
  on: boolean; from: string; to: string; currency: string | null; currencies: string[]; theirBalance: number | null; ourBalance: number | null; explained: number; unexplained: number | null; rows: Row[]; left: Left[];
}

/** Columns of the file; -1: none. billed raises what we owe, paid lowers it; or one signed amount. */
interface Columns { date: number; reference: number; description: number; billed: number; paid: number; amount: number; balance: number }

const COLUMN_NAMES: [keyof Columns, string][] = [
  ["date", "Date"], ["reference", "Document number"], ["description", "Description"], ["billed", "Billed to us (their debit)"], ["paid", "Paid or credited (their credit)"],
  ["amount", "Or one amount column"], ["balance", "Balance"],
];

const guess = (header: unknown[]): Columns => {
  const names = header.map((cell) => String(cell ?? "").trim().toLowerCase());
  const taken = new Set<number>();
  const find = (pattern: RegExp, except?: RegExp) => {
    const at = names.findIndex((name, i) => !taken.has(i) && pattern.test(name) && !(except && except.test(name)));
    if (at >= 0) taken.add(at);
    return at;
  };
  const balance = find(/balance|outstanding/);
  const date = find(/date/, /due|value/);
  const billed = find(/debit|billed|charges?\b|invoice amount|^dr\b/);
  const paid = find(/credit|paid|payments?\b|received|receipts?\b|^cr\b/, /terms|limit|note/);
  const amount = billed >= 0 || paid >= 0 ? -1 : find(/amount|amt|value/, /date/);
  const reference = find(/invoice|document|doc\b|voucher|vch|ref|number|\bno\b|\bno\./, /date|type|amount/);
  return { date, reference, description: find(/desc|narration|particular|details|remark|memo|type/), billed, paid, amount, balance };
};

/** Lines that carry a balance or a total, not a document. */
const NOT_A_LINE = /opening|closing|brought forward|carried forward|\b[bc]\/f\b|\b[bc]\/d\b|\btotal/i;

interface Line { date: string; reference: string | null; description: string | null; amount: number }

const readLines = (rows: unknown[][], header: number, c: Columns, order: DateOrder) => {
  const cell = (row: unknown[], i: number) => (i >= 0 ? row[i] : undefined);
  const text = (row: unknown[], i: number) => String(cell(row, i) ?? "").trim() || null;
  const lines: Line[] = [];
  let leftOut = 0;
  let balance: number | null = null;
  rows.slice(header + 1).filter((row) => row.some((v) => String(v ?? "").trim())).forEach((row) => {
    const at = parseStatementAmount(cell(row, c.balance));
    const named = NOT_A_LINE.test(`${text(row, c.description) ?? ""} ${text(row, c.reference) ?? ""}`);
    const date = parseStatementDate(cell(row, c.date), order);
    if (at != null && (date || !named)) balance = at;
    const billed = parseStatementAmount(cell(row, c.billed)) ?? 0;
    const paid = Math.abs(parseStatementAmount(cell(row, c.paid)) ?? 0);
    const amount = c.amount >= 0 ? parseStatementAmount(cell(row, c.amount)) ?? 0 : billed - paid;
    if (named || !date || !amount) leftOut += 1;
    else lines.push({ date, reference: text(row, c.reference), description: text(row, c.description), amount: Math.round(amount * 1000) / 1000 });
  });
  return { lines, leftOut, balance: balance as number | null };
};

const HINT: Record<string, string> = {
  WAITING: "It is here, but still a draft or waiting for approval.", CANCELLED: "It was cancelled here.", NETTED: "Our bill already left this return out.",
};
const STATE: Record<State, string> = {
  MATCHED: "Matched", NUMBER_DIFFERS: "Same amount and day, but another number here", TOGETHER: "Several payments of ours as one", TAX_KEPT: "Less the tax or discount we kept back",
  AMOUNT_DIFFERS: "Amount differs", TWICE: "On the statement twice", NOT_IN_BOOKS: "Not in our books",
};
const WHY: Record<Left["why"], string> = { NOT_ON_STATEMENT: "Not on their statement", DUPLICATE: "Entered here twice?", ON_ITS_WAY: "Paid just before the statement ended: probably on its way" };
const TYPE: Record<string, string> = { BILL: "Bill", PAYMENT: "Payment", DEBIT_NOTE: "Debit note", ADVANCE: "Advance" };
const TROUBLE: State[] = ["NOT_IN_BOOKS", "AMOUNT_DIFFERS", "TWICE", "NUMBER_DIFFERS"];

const SELECT = "h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200";
const TH = "px-2 py-1.5 text-start font-medium";
const TD = "px-2 py-1.5 align-top";

export default function VendorStatementMatch({ vendorId, vendorName, canCompare, canExport }: { vendorId: string; vendorName?: string; canCompare: boolean; canExport: boolean }) {
  const [offered, setOffered] = useState(false);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<{ name: string; rows: unknown[][] } | null>(null);
  const [header, setHeader] = useState(0);
  const [columns, setColumns] = useState<Columns | null>(null);
  const [order, setOrder] = useState<DateOrder>("DMY");
  const [balance, setBalance] = useState<string | null>(null);
  const [currency, setCurrency] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [reading, setReading] = useState<ReadingStatus | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [scanning, setScanning] = useState(false);
  const opened = useRef(0); // an answer for the dialog before this one is dropped

  useEffect(() => {
    if (!canCompare) return undefined;
    let current = true;
    axios.get<View>(API).then((r) => { if (current) setOffered(Boolean(r.data?.on)); }).catch(() => undefined);
    return () => { current = false; };
  }, [canCompare]);

  const read = useMemo(() => (file && columns ? readLines(file.rows, header, columns, order) : null), [file, header, columns, order]);
  if (!offered || !vendorId) return null;

  const start = () => {
    setFile(null); setColumns(null); setScan(null); setBalance(null); setCurrency(""); setView(null); setScanning(false); setOpen(true);
    opened.current += 1;
    // Without an answer only Excel and CSV are offered
    axios.get<ReadingStatus>(READING_API).then((r) => setReading(r.data ?? null)).catch(() => setReading(null));
  };
  const readWithAi = async (chosen: File, before: Scan | null) => {
    const during = opened.current;
    setScanning(true);
    setView(null);
    try {
      const next = await readScan(chosen, vendorId, before);
      if (during !== opened.current) return;
      setFile(null);
      setColumns(null);
      setBalance(null);
      setScan(next);
    } catch (err) {
      if (during === opened.current) ToasterService.error(apiError(err, st("The statement couldn't be read")));
    } finally {
      if (during === opened.current) setScanning(false);
    }
  };
  const addPages = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (chosen) readWithAi(chosen, scan);
  };
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    if (isScan(chosen)) {
      if (reading?.available) readWithAi(chosen, null);
      else ToasterService.error(st("A PDF or photo can't be read right now. Use an Excel or CSV file."));
      return;
    }
    try {
      const rows = await readStatementFile(chosen);
      const at = findHeaderRow(rows);
      setScan(null);
      setFile({ name: chosen.name, rows });
      setHeader(at);
      setColumns(guess(rows[at] ?? []));
      setBalance(null);
      setView(null);
    } catch {
      ToasterService.error(st("The file couldn't be read. Use an Excel or CSV file."));
    }
  };
  const change = (next: Partial<Columns>) => { setColumns((c) => (c ? { ...c, ...next } : c)); setBalance(null); setView(null); };
  const printed = scan ? scan.closing : read?.balance;
  const theirs = balance ?? (printed != null ? String(printed) : "");
  const lines = scan ? scanLines(scan) : read?.lines ?? [];
  const compare = async (inCurrency = currency) => {
    if (lines.length === 0) return;
    setBusy(true);
    try {
      const { data } = await axios.post<View>(API, { vendorId: Number(vendorId), currency: inCurrency || scan?.currency || null, balance: parseStatementAmount(theirs), lines }, QUIET);
      if (!data?.on) { setOpen(false); setOffered(false); return; } // switched off meanwhile
      setView(data);
      setCurrency(data.currency ?? "");
    } catch (err) {
      ToasterService.error(apiError(err, st("The statement couldn't be compared")));
    } finally {
      setBusy(false);
    }
  };

  const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0), view?.currency ?? undefined);
  // Agrees, but our document has a date after the statement ends: our balance of that day is without it
  const later = (r: Row) => (view && r.state !== "TAX_KEPT" ? r.ours.find((o) => o.date && o.date > view.to)?.date ?? null : null);
  const trouble = view ? [...TROUBLE.flatMap((s) => view.rows.filter((r) => r.state === s)), ...view.rows.filter((r) => !TROUBLE.includes(r.state) && later(r))] : [];
  const fine = view ? view.rows.length - trouble.length : 0;
  const oursText = (r: Row) => r.ours.map((o) => `${st(TYPE[o.type] ?? o.type)} ${o.number ?? ""}`.trim()).join(", ");
  const note = (r: Row) => {
    const date = later(r);
    return [st(STATE[r.state]), r.hint ? st(HINT[r.hint]) : "", date ? st("Dated {date} here, after their statement ends", { date: formatDate(date) }) : ""].filter(Boolean).join(". ");
  };

  const download = () => {
    if (!view) return;
    const table: (string | number)[][] = [[st("Date"), st("Document"), st("On the statement"), st("In our books"), st("Difference"), st("What we found")]];
    trouble.forEach((r) => table.push([r.date, r.reference ?? r.description ?? "", r.amount, r.ours.reduce((sum, o) => sum + o.amount, 0), r.difference, note(r)]));
    view.left.forEach((l) => table.push([l.date, l.number ?? "", 0, l.amount, -l.amount, st(WHY[l.why])]));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(table), "Differences");
    XLSX.writeFile(book, `statement-differences-${view.to}.xlsx`);
  };

  const names = (file?.rows[header] ?? []) as unknown[];
  return (
    <>
      <button type="button" onClick={start} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-cyan-300 bg-cyan-50 px-3 text-sm font-medium text-cyan-800 hover:bg-cyan-100">
        <FileSearch className="h-4 w-4" aria-hidden="true" />
        {st("Compare with their statement")}
      </button>
      <PaginatedPopup
        isOpen={open}
        title={st("Compare with their statement")}
        subtitle={vendorName}
        onClose={() => setOpen(false)}
        maxWidthClassName="max-w-5xl"
        content={
          <div className="space-y-4 px-4 py-4 text-xs text-slate-700 sm:px-5 dark:text-gray-300" data-smart-check="statement-match">
            <div className="flex flex-wrap items-center gap-3">
              <label className={`${SECONDARY_BUTTON} cursor-pointer`}>
                {st(file || scan ? "Choose another file" : reading?.available ? "Choose the statement (Excel, CSV, PDF or photo)" : "Choose the statement (Excel or CSV)")}
                <input type="file" accept={`.csv,.txt,.xls,.xlsx${reading?.available ? `,${SCANS}` : ""}`} className="sr-only" disabled={scanning} onChange={choose} />
              </label>
              {scan && (
                <label className={`${SECONDARY_BUTTON} cursor-pointer`}>
                  {st("Add more pages")}
                  <input type="file" accept={SCANS} className="sr-only" disabled={scanning} onChange={addPages} />
                </label>
              )}
              <span className="text-slate-500">
                {scan ? scan.names.join(", ") : file ? file.name : st(reading?.available
                  ? "Excel and CSV files are read here. A PDF or photo is sent to Anthropic to be read, one AI use each. The file isn't kept, and nothing is posted or changed."
                  : "It is read here and not kept. Nothing is posted or changed.")}
              </span>
            </div>
            {!scan && !file && reading && !reading.available && reading.configured && reading.message && (
              <p className="text-slate-500">{st("A PDF or photo can be read with AI, but not now:")} {st(reading.message)}</p>
            )}
            {scanning && <p role="status" className="text-cyan-800 dark:text-cyan-300">{st("Reading the statement. A long one takes a minute or two.")}</p>}

            {scan && (
              <>
                <StatementLines scan={scan} onChange={(next) => { setScan(next); setView(null); }} />
                <div className="flex flex-wrap items-end gap-3">
                  <label className="w-52 space-y-1">
                    <span className="block text-slate-500">{st("Their closing balance (optional)")}</span>
                    <input className={SELECT} name="their-balance" inputMode="decimal" value={theirs} onChange={(e) => { setBalance(e.target.value); setView(null); }} />
                  </label>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || scanning || lines.length === 0} onClick={() => compare()}>{st("Compare")}</button>
                  {scan.lines.length > lines.length && <span className="text-amber-800 dark:text-amber-300">{st("Lines without a date or an amount aren't compared: {n}.", { n: scan.lines.length - lines.length })}</span>}
                </div>
              </>
            )}

            {file && columns && read && (
              <>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {COLUMN_NAMES.map(([key, name]) => (
                    <label key={key} className="space-y-1">
                      <span className="block text-slate-500">{st(name)}</span>
                      <select className={SELECT} name={`column-${key}`} value={columns[key]} onChange={(e) => change({ [key]: Number(e.target.value) })}>
                        <option value={-1}>{st("None")}</option>
                        {names.map((cell, i) => <option key={i} value={i}>{String(cell ?? "").trim() || `#${i + 1}`}</option>)}
                      </select>
                    </label>
                  ))}
                  <label className="space-y-1">
                    <span className="block text-slate-500">{st("Dates are written")}</span>
                    <select className={SELECT} name="date-order" value={order} onChange={(e) => { setOrder(e.target.value as DateOrder); setView(null); }}>
                      <option value="DMY">{st("day/month/year")}</option>
                      <option value="MDY">{st("month/day/year")}</option>
                      <option value="YMD">{st("year-month-day")}</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block text-slate-500">{st("Their closing balance (optional)")}</span>
                    <input className={SELECT} name="their-balance" inputMode="decimal" value={theirs} onChange={(e) => { setBalance(e.target.value); setView(null); }} />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || scanning || read.lines.length === 0} onClick={() => compare()}>{st("Compare")}</button>
                  <span className="text-slate-500">
                    {st("Lines read: {n}.", { n: read.lines.length })} {read.leftOut > 0 && st("Left out (no date or amount, or a total): {n}.", { n: read.leftOut })}
                  </span>
                </div>
              </>
            )}

            {view && view.on && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  {([["They say you owe", view.theirBalance], ["Your books say", view.ourBalance], ["Difference", view.theirBalance != null && view.ourBalance != null ? view.theirBalance - view.ourBalance : null]] as [string, number | null][]).map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-slate-200 px-3 py-2 dark:border-gray-700">
                      <p className="text-slate-500">{st(label)}</p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{value == null ? "—" : money(value)}</p>
                    </div>
                  ))}
                </div>
                <p>
                  {st("Statement of {from} to {to}: {n} of {all} lines agree with the books.", { from: formatDate(view.from), to: formatDate(view.to), n: fine, all: view.rows.length })}{" "}
                  {view.unexplained != null && (Math.abs(view.unexplained) < 0.1
                    ? st("The differences below explain the whole difference between the balances.")
                    : st("The differences below leave {amount} unexplained: it was there before the first line of this statement.", { amount: money(view.unexplained) }))}
                </p>
                {scan?.currency && view.currency && scan.currency !== view.currency && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">{st("The statement is in {theirs}, but these documents here are in {ours}.", { theirs: scan.currency, ours: view.currency })}</p>
                )}
                {view.currencies.length > 1 && (
                  <label className="flex items-center gap-2">
                    <span>{st("This vendor's documents are in several currencies, so the balances aren't compared. Compared in:")}</span>
                    <select className={`${SELECT} !w-24`} name="currency" value={currency} onChange={(e) => compare(e.target.value)}>
                      {view.currencies.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                )}
                {trouble.length + view.left.length === 0 ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">{st("Nothing differs in this period.")}</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-gray-700">
                    <table className="w-full min-w-[640px] text-xs">
                      <thead className="bg-slate-50 text-slate-500 dark:bg-[#222222]">
                        <tr>{["Date", "Document", "On the statement", "In our books", "What we found"].map((h, i) => <th key={h} className={`${TH} ${i === 2 || i === 3 ? "!text-end" : ""}`}>{st(h)}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                        {trouble.map((r) => (
                          <tr key={`s${r.line}`}>
                            <td className={`${TD} whitespace-nowrap`}>{formatDate(r.date)}</td>
                            <td className={TD}><span className="font-semibold">{r.reference ?? "—"}</span>{r.description && <span className="block text-slate-500">{r.description}</span>}</td>
                            <td className={`${TD} text-end`}>{money(r.amount)}</td>
                            <td className={`${TD} text-end`}>{r.ours.length ? <>{money(r.ours.reduce((sum, o) => sum + o.amount, 0))}<span className="block text-slate-500">{oursText(r)}</span></> : "—"}</td>
                            <td className={TD}>{note(r)}</td>
                          </tr>
                        ))}
                        {view.left.map((l, i) => (
                          <tr key={`o${i}`}>
                            <td className={`${TD} whitespace-nowrap`}>{formatDate(l.date)}</td>
                            <td className={TD}><span className="font-semibold">{l.number ?? "—"}</span><span className="block text-slate-500">{st(TYPE[l.type] ?? l.type)}</span></td>
                            <td className={`${TD} text-end`}>—</td>
                            <td className={`${TD} text-end`}>{money(l.amount)}</td>
                            <td className={TD}>{st(WHY[l.why])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {canExport && trouble.length + view.left.length > 0 && <button type="button" className={SECONDARY_BUTTON} onClick={download}>{st("Download the differences (Excel)")}</button>}
              </>
            )}
          </div>
        }
      />
    </>
  );
}
