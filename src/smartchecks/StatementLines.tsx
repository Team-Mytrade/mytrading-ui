import { useState } from "react";
import axios from "axios";
import { X } from "lucide-react";
import { smallerPhoto } from "../pages/product-catalogue/smallerPhoto";
import { formatMoney } from "../company/format";
import { st } from "./smartCheckWords";

/**
 * A vendor's statement that came as a PDF or photo (ap.statement-match): AI reads it into lines, the person checks them
 * here, and Compare with their statement goes on as with an Excel file.
 */

export const READING_API = "/v1/api/invoice/accounts-payable/statement-match/reading";
export const SCANS = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
export const isScan = (file: File) => /^(application\/pdf|image\/)/.test(file.type) || /\.(pdf|jpe?g|png|webp|gif)$/i.test(file.name);

export interface ReadingStatus { available: boolean; configured: boolean; message: string | null; usedThisMonth: number; monthlyLimit: number | null }
type Check = "DATE" | "BALANCE" | "UNCLEAR";
type Note = "NOT_A_STATEMENT" | "OTHER_VENDOR" | "OPEN_ITEMS" | "SEVERAL_CURRENCIES" | "MOST_LINES_ONLY";
interface Reading {
  fileName: string; kind: "ACCOUNT" | "OPEN_ITEMS" | "OTHER"; vendorOnIt: string | null; currency: string | null; opening: number | null; closing: number | null;
  lines: { date: string | null; reference: string | null; description: string | null; billed: number; paid: number; check: Check | null }[];
  leftOut: number; notes: Note[];
}

export interface ScanLine { id: number; date: string; reference: string; description: string; billed: string; paid: string; check: Check | null }
export interface Scan {
  names: string[]; account: boolean; vendorOnIt: string | null; currency: string | null; opening: number | null; closing: number | null;
  lines: ScanLine[]; leftOut: number; notes: Note[];
}

// The AI service refuses a picture over about 5 MB, and a phone's photo often is
const BIG_PHOTO = 3 * 1024 * 1024;
const shown = (v: number) => (v ? String(v) : "");

/** Reads one file; before: the pages read so far, which the new lines are added to. */
export const readScan = async (file: File, vendorId: string, before: Scan | null): Promise<Scan> => {
  const body = new FormData();
  const photo = file.size > BIG_PHOTO && !/pdf/i.test(`${file.type} ${file.name.slice(-4)}`);
  body.append("file", photo ? await smallerPhoto(file, 2400) : file, photo ? file.name.replace(/\.\w+$/, ".jpg") : file.name);
  body.append("vendorId", vendorId);
  const { data } = await axios.post<Reading>(READING_API, body, { quiet: true, headers: { "Content-Type": "multipart/form-data" } } as object);
  const from = before?.lines.length ? Math.max(...before.lines.map((l) => l.id)) + 1 : 1;
  const lines = data.lines.map((l, i) => ({
    id: from + i, date: l.date ?? "", reference: l.reference ?? "", description: l.description ?? "", billed: shown(l.billed), paid: shown(l.paid), check: l.check,
  }));
  return {
    names: [...(before?.names ?? []), data.fileName],
    account: data.kind === "ACCOUNT" && (before?.account ?? true),
    vendorOnIt: before?.vendorOnIt ?? data.vendorOnIt,
    currency: before?.currency ?? data.currency,
    // The first page has the opening balance, the last one the closing
    opening: before ? before.opening : data.opening,
    closing: data.closing ?? before?.closing ?? null,
    lines: [...(before?.lines ?? []), ...lines],
    leftOut: (before?.leftOut ?? 0) + data.leftOut,
    notes: [...new Set([...(before?.notes ?? []), ...data.notes])],
  };
};

const amount = (l: ScanLine) => Math.round(((Number(l.billed) || 0) - Math.abs(Number(l.paid) || 0)) * 1000) / 1000;

/** What Compare is sent: the lines with a date and an amount. */
export const scanLines = (scan: Scan) =>
  scan.lines.filter((l) => l.date && amount(l)).map((l) => ({ date: l.date, reference: l.reference.trim() || null, description: l.description.trim() || null, amount: amount(l) }));

const CHECK: Record<Check, string> = {
  DATE: "Check the date", BALANCE: "The amounts don't lead to the balance printed on this line", UNCLEAR: "Hard to read: check this line",
};
const NOTE: Record<Note, string> = {
  NOT_A_STATEMENT: "This doesn't look like a statement of account.",
  OTHER_VENDOR: "The statement is from {name}, not from the vendor you chose.",
  OPEN_ITEMS: "It lists unpaid invoices only, so your payments and paid bills will show as not on their statement.",
  SEVERAL_CURRENCIES: "It has accounts in more than one currency; only the longest one was read.",
  MOST_LINES_ONLY: "It is long: only the first 500 lines were read. Read the later pages as another file.",
};

const FIELD = "h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200";
const TH = "px-2 py-1.5 text-start font-medium";
const TD = "px-2 py-1 align-top";

export default function StatementLines({ scan, onChange }: { scan: Scan; onChange: (next: Scan) => void }) {
  const toCheck = scan.lines.filter((l) => l.check).length;
  const [onlyThose, setOnlyThose] = useState(false);
  const money = (v: number) => formatMoney(v, scan.currency ?? undefined);
  const edit = (id: number, next: Partial<ScanLine>) => onChange({ ...scan, lines: scan.lines.map((l) => (l.id === id ? { ...l, ...next } : l)) });
  const billed = scan.lines.reduce((sum, l) => sum + (Number(l.billed) || 0), 0);
  const paid = scan.lines.reduce((sum, l) => sum + Math.abs(Number(l.paid) || 0), 0);
  const end = scan.opening == null ? null : scan.opening + billed - paid;
  const agrees = end != null && scan.closing != null && Math.abs(end - scan.closing) < 0.1;
  const rows = onlyThose && toCheck > 0 ? scan.lines.filter((l) => l.check) : scan.lines;

  return (
    <div className="space-y-3">
      {scan.notes.map((n) => (
        <p key={n} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {st(NOTE[n], { name: scan.vendorOnIt ?? "" })}
        </p>
      ))}
      {scan.account && end != null && scan.closing != null && scan.lines.length > 0 && (
        <p className={agrees ? "text-emerald-700 dark:text-emerald-400" : "text-amber-800 dark:text-amber-300"}>
          {st(agrees ? "Opening {opening} + billed {billed} - paid {paid} = {end}, as printed on the statement."
            : "Opening {opening} + billed {billed} - paid {paid} = {end}, but the statement ends with {closing}: a line is missing or misread.",
          { opening: money(scan.opening ?? 0), billed: money(billed), paid: money(paid), end: money(end), closing: money(scan.closing) })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500 dark:text-gray-400">
        <span>
          {st("Lines read: {n}.", { n: scan.lines.length })} {scan.leftOut > 0 && st("Left out (no date or amount, or a total): {n}.", { n: scan.leftOut })}
        </span>
        {toCheck > 0 && (
          <label className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
            <input type="checkbox" name="only-to-check" checked={onlyThose} onChange={(e) => setOnlyThose(e.target.checked)} />
            {st("Show only the lines to check ({n})", { n: toCheck })}
          </label>
        )}
      </div>
      {rows.length > 0 && (
        <div className="max-h-80 overflow-auto rounded-lg border border-slate-200 dark:border-gray-700">
          <table className="w-full min-w-[720px] text-xs" data-statement-lines>
            <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-[#222222] dark:text-gray-400">
              <tr>
                <th className={`${TH} w-36`}>{st("Date")}</th>
                <th className={`${TH} w-40`}>{st("Document number")}</th>
                <th className={TH}>{st("Description")}</th>
                <th className={`${TH} w-28 !text-end`}>{st("Billed to us")}</th>
                <th className={`${TH} w-28 !text-end`}>{st("Paid or credited")}</th>
                <th className="w-8"><span className="sr-only">{st("Remove")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {rows.map((l) => (
                <tr key={l.id} className={l.check ? "bg-amber-50 dark:bg-amber-950/40" : undefined}>
                  <td className={TD}><input type="date" aria-label={st("Date")} className={FIELD} value={l.date} onChange={(e) => edit(l.id, { date: e.target.value, check: null })} /></td>
                  <td className={TD}><input aria-label={st("Document number")} className={FIELD} value={l.reference} maxLength={60} onChange={(e) => edit(l.id, { reference: e.target.value })} /></td>
                  <td className={TD}>
                    <input aria-label={st("Description")} className={FIELD} value={l.description} maxLength={200} onChange={(e) => edit(l.id, { description: e.target.value })} />
                    {l.check && (
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-amber-800 dark:text-amber-300">
                        {st(CHECK[l.check])}
                        {l.date && <button type="button" className="font-medium underline" onClick={() => edit(l.id, { check: null })}>{st("It is right")}</button>}
                      </span>
                    )}
                  </td>
                  {(["billed", "paid"] as const).map((key) => (
                    <td key={key} className={TD}>
                      <input type="number" step="any" inputMode="decimal" aria-label={st(key === "billed" ? "Billed to us" : "Paid or credited")} className={`${FIELD} text-end`} value={l[key]}
                        onChange={(e) => edit(l.id, { [key]: e.target.value, check: null })} />
                    </td>
                  ))}
                  <td className={TD}>
                    <button type="button" title={st("Remove")} aria-label={st("Remove")} className="flex h-8 w-6 items-center justify-center text-slate-400 hover:text-rose-600"
                      onClick={() => onChange({ ...scan, lines: scan.lines.filter((x) => x.id !== l.id) })}>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
