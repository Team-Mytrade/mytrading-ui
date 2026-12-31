import axios from "axios";
import { apiError } from "../utils/apiError";
import { BoqFileError, type BoqSheet } from "./boqFile";

// A PDF or photographed bill of quantities (smart check edition.boq-reading, docs/BOQ-READING-DESIGN.md §13). The server copies
// its table with AI, at most three pages at a time; the rows then go through the same rules as an Excel file's. The pages are
// asked for here, so that the person sees how far it is, can stop it, and keeps what was read when a later page fails.

/** For a quotation; a tender's go by the CRM (pages/CRM/tenderBoq.ts) */
const API = "/v1/api/sales/quotations/from-request/boq/pages";
/** The files that are read this way */
export const PAGES_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
const QUIET = { quiet: true } as object;
/** Pages for one AI use, as the server reads them */
const TOGETHER = 3;
/** Parts read at the same time */
const SIDE_BY_SIDE = 3;
/** The most pages read in one go; the rest is offered after */
export const MOST_PAGES = 40;
const HEADINGS = ["Item", "Description", "Quantity", "Unit", "Rate", "Amount"];

interface PageRow { page: number; cells: string[]; check: boolean }
interface Part {
  from: number; to: number; pages: number; rows: PageRow[]; scanned: number[]; unread: number[]; headings: string; severalQuantities: boolean;
  usedThisMonth: number;
}

/** What was read of a file so far; its rows in the order of the pages. */
export interface PagesRead {
  file: File;
  /** How many the file has */
  pages: number;
  headings: string;
  rows: PageRow[];
  read: number[];
  /** Asked for and not read yet */
  missing: number[];
  /** Pictures: no quantity could be looked up in the page's own text */
  scanned: number[];
  unread: number[];
  /** Several quantity columns and none a total: no quantity was taken */
  several: boolean;
  /** Why it stopped before the last page; null when the person stopped it or one go was full */
  why: string | null;
  /** As many rows as can be sorted at once: the rest needs a reading of its own */
  full: boolean;
  usedThisMonth: number;
}

export const isPdf = (file: File | null) => !!file && (/\.pdf$/i.test(file.name) || file.type === "application/pdf");
/** Named as a bill of quantities */
export const looksLikeBoq = (file: File | null) => !!file && /(^|[^a-z])(boq|b\.o\.q)([^a-z]|$)|bills?.{0,3}of.{0,3}quantit|كميات/i.test(file.name);

const digits = (text: string) => text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** "5-18, 22" as pages; null for all of them. */
export function pagesWanted(text: string): number[] | null {
  const parts = digits(text).split(/[,،;]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const wanted = new Set<number>();
  parts.forEach((p) => {
    const m = /^(\d{1,4})(?:\s*[-–—]\s*(\d{1,4}))?$/.exec(p);
    const from = Number(m?.[1]), to = Number(m?.[2] ?? m?.[1]);
    if (!m || from < 1 || to < from) throw new BoqFileError("Write the pages like 5-18 or 3, 7, 9.");
    for (let n = from; n <= to; n++) wanted.add(n);
  });
  return [...wanted].sort((a, b) => a - b);
}

/** 1, 2, 3, 7 as "1–3, 7" */
export const pageList = (pages: number[]) => runs(pages, Infinity).map((r) => (r.length > 1 ? `${r[0]}–${r[r.length - 1]}` : String(r[0]))).join(", ");

function runs(pages: number[], most: number): number[][] {
  const out: number[][] = [];
  [...pages].sort((a, b) => a - b).forEach((n) => {
    const last = out[out.length - 1];
    if (last && last[last.length - 1] === n - 1 && last.length < most) last.push(n);
    else out.push([n]);
  });
  return out;
}

/** The row of the sheet a line came from; the first is the headings */
export const pageRow = (ai: PagesRead | null | undefined, row: number) => ai?.rows[row - 2] ?? null;

export const sheetOf = (got: PagesRead): BoqSheet => ({
  name: got.file.name, columns: null,
  rows: [HEADINGS, ...got.rows.map((r) => r.cells)].map((cells, i) => ({ row: i + 1, hidden: false, cells })),
});

/**
 * Reads the pages wanted (null: all), or those still missing of a reading before. It fails only when nothing was read; else
 * what was read comes back with why the rest is missing.
 */
export async function readPages(file: File, wanted: number[] | null, mostRows: number, stopped: () => boolean,
  onPart: (done: number, all: number, usedThisMonth: number) => void, before?: PagesRead, url = API): Promise<PagesRead> {
  if (file.size > 10 * 1024 * 1024) throw new BoqFileError("The file is over 10 MB; upload a smaller scan or only the pages with the list");
  let got: PagesRead = before ? { ...before, why: null, full: false }
    : { file, pages: 0, headings: "", rows: [], read: [], missing: [], scanned: [], unread: [], several: false, why: null, full: false, usedThisMonth: 0 };
  let done = 0;
  let all = 0;
  const ask = async (from: number, to: number) => {
    const body = new FormData();
    body.append("file", file);
    body.append("from", String(from));
    body.append("to", String(to));
    if (got.headings) body.append("headings", got.headings);
    const { data } = await axios.post<Part>(url, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
    const now = Array.from({ length: data.to - data.from + 1 }, (_, i) => data.from + i);
    got = {
      ...got, pages: data.pages, headings: got.headings || data.headings,
      rows: [...got.rows, ...data.rows].sort((a, b) => a.page - b.page),
      read: [...got.read, ...now].sort((a, b) => a - b), missing: got.missing.filter((n) => !now.includes(n)),
      scanned: [...got.scanned, ...data.scanned], unread: [...got.unread, ...data.unread],
      several: got.several || data.severalQuantities, usedThisMonth: Math.max(got.usedThisMonth, data.usedThisMonth),
    };
    done += now.length;
    onPart(done, Math.max(all, done), got.usedThisMonth);
    return data.to;
  };

  if (!before) {
    const first = wanted ? runs(wanted, TOGETHER)[0] : Array.from({ length: TOGETHER }, (_, i) => i + 1);
    await ask(first[0], first[first.length - 1]);
    const asked = wanted ? wanted.filter((n) => n <= got.pages) : Array.from({ length: got.pages }, (_, i) => i + 1);
    got = { ...got, missing: asked.filter((n) => !got.read.includes(n)) };
  }
  const parts = runs(got.missing.slice(0, MOST_PAGES - done), TOGETHER);
  all = done + parts.reduce((n, p) => n + p.length, 0);
  onPart(done, all, got.usedThisMonth);

  let failed: unknown = null;
  const work = async (most: number, enough: () => boolean) => {
    for (let n = 0; n < most && !failed && !stopped() && !enough(); n++) {
      const part = parts.shift();
      if (!part) return;
      try {
        // Fewer pages come back when they hold more than fits in one answer
        for (let from = part[0]; from <= part[part.length - 1] && !failed && !stopped();) from = (await ask(from, part[part.length - 1])) + 1;
      } catch (err) {
        failed = failed ?? err;
      }
    }
  };
  // Until the column headings are found, one after another: the pages after them have none of their own
  await work(2, () => !!got.headings);
  await Promise.all(Array.from({ length: SIDE_BY_SIDE }, () => work(Infinity, () => false)));

  if (got.rows.length >= mostRows) {
    // Whole pages only, so that the next reading starts at the top of one
    const last = got.rows[mostRows - 1].page;
    const over = got.read.filter((n) => n >= last);
    if (over.length < got.read.length) {
      got = { ...got, rows: got.rows.filter((r) => r.page < last), read: got.read.filter((n) => n < last), missing: [...over, ...got.missing].sort((a, b) => a - b),
        scanned: got.scanned.filter((n) => n < last), unread: got.unread.filter((n) => n < last), full: true };
    }
  }
  if (got.rows.length === 0 && !failed) throw new BoqFileError("No list of items was found on these pages.");
  if (got.rows.length === 0) throw failed;
  return failed ? { ...got, why: apiError(failed, "Please try again.") } : got;
}
