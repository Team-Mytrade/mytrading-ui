import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AlertTriangle, FileSpreadsheet, X } from "lucide-react";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { formatMoney, formatNumber } from "../../company/format";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../CRM/crmShared";
import { t } from "../../i18n/i18n";
import { BoqFileError, readBoqFile, type BoqSheet } from "../../sales/boqFile";
import { boqText as say } from "../../sales/boqWords";
import { candidates, planFill, withChosenColumns, type QuotedItem } from "../../sales/boqLines";
import { BoqFillError, canBeFilled, columnLetter, fillWorkbook, type Filled, type FillProblem } from "../../sales/boqExcel";
import { readUnits } from "../CRM/tenderUnits";
import type { BoqView } from "./BoqSections";

// The client's own Excel filled in with a quotation's rates (docs/BOQ-READING-DESIGN.md §12). The file is chosen again, since
// it is never kept; it is opened and filled in the browser. What is filled and what isn't is shown before the download.

const API = "/v1/api/sales/quotations";
const QUIET = { quiet: true } as object;
const SELECT = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-2 py-1.5 text-start text-[11px] font-semibold uppercase text-slate-500";
const TD = "px-2 py-1.5 align-top";
const SHOWN = 100;

interface Quoted { id: number; quoteNumber?: string; currencyCode?: string; additionalDiscount?: number; items: QuotedItem[] }
interface Opened { name: string; bytes: ArrayBuffer; sheets: BoqSheet[]; view: BoqView; factors: Map<string, number> }
interface Columns { rate: number | null; amount: number | null }

const PROBLEM: Record<FillProblem["why"], string> = {
  HAS_RATE: "A rate is in the file already", FORMULA: "The rate is a formula in the file", MERGED: "The cell is part of a merged one",
};
const key = (product: number, unit: string | null) => `${product}|${(unit ?? "").trim().toLowerCase()}`;

export default function BoqFillDialog({ quotationId, mostRows, onClose }: { quotationId: number; mostRows: number; onClose: () => void }) {
  const [quotation, setQuotation] = useState<Quoted | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [columns, setColumns] = useState<Record<number, Columns>>({});
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState<Filled | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let gone = false;
    axios.get<Quoted>(`${API}/${quotationId}`, QUIET).then((r) => { if (!gone) setQuotation(r.data); })
      .catch((err) => { if (!gone) setProblem(apiError(err, t("Please try again."))); });
    return () => { gone = true; };
  }, [quotationId]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);

  const currency = quotation?.currencyCode;
  const money = (n: number) => formatMoney(n, { currency });

  const choose = async (file: File | undefined) => {
    if (!file || !quotation) return;
    setOpened(null);
    setFilled(null);
    setProblem("");
    if (!canBeFilled(file.name)) { setProblem(say("Only an .xlsx or .xlsm file can be filled in. Open it in Excel, save it as .xlsx and choose that one.")); return; }
    setBusy(true);
    try {
      const read = await readBoqFile(file, mostRows);
      const sheets = withChosenColumns(read.sheets, quotation.items);
      const { data: view } = await axios.post<BoqView>(`${API}/from-request/boq`, { sheets }, QUIET);
      // "Rate only" rows: the rate is for one of their unit, so ours must be the same or have a known size
      const units = [...new Set(candidates(view).filter((c) => c.why === "RATE_ONLY" && c.unit).map((c) => c.unit!.trim()))];
      const products = [...new Set(quotation.items.filter((i) => i.productId && i.boqSource?.includes('"RATE_ONLY"')).map((i) => i.productId!))];
      const asked = products.flatMap((productId) => units.map((unit) => ({ productId, unit })));
      const found = await readUnits(asked.map((a, id) => ({ id, description: "", unit: a.unit, quantity: 1, productId: a.productId })));
      const factors = new Map<string, number>();
      found.forEach((f, i) => {
        if (f.fit && f.fit.state !== "ASK") factors.set(`${key(asked[i].productId, asked[i].unit)}|${f.fit.unitCode.toLowerCase()}`, Number(f.fit.factor) || 1);
      });
      setColumns(Object.fromEntries(view.sheets.map((s, i) => [i, { rate: s.columns?.rate ?? null, amount: s.columns?.amount ?? null }])));
      setOpened({ name: file.name, bytes: await file.arrayBuffer(), sheets, view, factors });
    } catch (err) {
      setProblem(err instanceof BoqFileError ? say(err.message) : say(apiError(err, t("Please try again."))));
    } finally {
      setBusy(false);
    }
  };

  const plan = useMemo(() => (opened && quotation ? planFill(quotation.items, opened.view, opened.sheets,
    (product, theirs, ours) => ((theirs ?? "").trim().toLowerCase() === ours.trim().toLowerCase() ? 1 : opened.factors.get(`${key(product, theirs)}|${ours.trim().toLowerCase()}`) ?? null),
    currency) : null), [opened, quotation, currency]);
  const used = plan ? [...new Set(plan.fills.map((f) => f.sheet))] : [];
  const missing = used.filter((s) => columns[s]?.rate == null && columns[s]?.amount == null);

  // Tried as soon as the columns are known, so that what can't be written is said before the download
  useEffect(() => {
    setFilled(null);
    if (!opened || !plan || plan.fills.length === 0 || missing.length > 0) return undefined;
    let gone = false;
    fillWorkbook(opened.bytes, used.map((s) => ({
      sheet: opened.sheets[s].name, rate: columns[s].rate, amount: columns[s].amount, quantity: opened.view.sheets[s].columns?.quantity ?? null,
      cells: plan.fills.filter((f) => f.sheet === s).map((f) => ({ row: f.row, rate: f.rate, amount: f.amount, formula: f.quantity != null })),
    })), overwrite).then((done) => { if (!gone) setFilled(done); })
      .catch((err) => { if (!gone) setProblem(say(err instanceof BoqFillError ? err.message : "The file couldn't be filled in. Save it again in Excel and try once more.")); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, plan, columns, overwrite]);

  const problemAt = (sheet: number, row: number) => filled?.problems.find((p) => p.sheet === opened?.sheets[sheet].name && p.row === row);
  const good = plan && filled ? plan.fills.filter((f) => !problemAt(f.sheet, f.row)) : [];
  const total = good.reduce((sum, f) => sum + (f.amount ?? 0), 0);
  const quoted = good.reduce((sum, f) => sum + f.quoted, 0);
  const hasRates = filled?.problems.some((p) => p.why === "HAS_RATE");

  const download = () => {
    if (!opened || !filled) return;
    const dot = opened.name.lastIndexOf(".");
    const type = /\.xlsm$/i.test(opened.name) ? "application/vnd.ms-excel.sheet.macroEnabled.12" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([filled.bytes as BlobPart], { type }));
    link.download = `${opened.name.slice(0, dot)} - ${String(quotation?.quoteNumber || quotationId).replace(/[^a-z0-9_-]+/gi, "-")}${opened.name.slice(dot)}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
    ToasterService.success(say("{n} rates are filled in", { n: filled.written }), say("Open the file and look it over before you send it."));
  };

  const letters = (s: number) => {
    const rows = opened?.sheets[s].rows ?? [];
    const wide = Math.min(60, Math.max(0, ...rows.map((r) => r.cells.length)) + 2);
    const header = rows.find((r) => r.cells.filter((c) => c.trim()).length >= 3);
    return Array.from({ length: wide }, (_, c) => ({ c, name: `${columnLetter(c)}${header?.cells[c]?.trim() ? ` · ${header.cells[c].trim().slice(0, 25)}` : ""}` }));
  };

  return (
    <div data-overlay data-fill-dialog role="dialog" aria-modal="true" aria-label={say("Fill in the client's Excel")} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-3" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl bg-white text-sm text-slate-700 shadow-xl dark:bg-[#191919] dark:text-gray-200" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          <h2 className="me-auto font-semibold text-slate-900 dark:text-white">{say("Fill in the client's Excel")} <span className="font-normal text-slate-500">{quotation?.quoteNumber}</span></h2>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3 overflow-y-auto p-4">
          <p className="text-xs text-slate-500">{say("Choose the Excel file the client sent. This quotation's rates go into it, in the client's units, after line discounts and before tax. Nothing else in the file is changed, and the file isn't kept.")}</p>
          <input type="file" accept=".xlsx,.xlsm" disabled={!quotation || busy} aria-label={say("The client's Excel file")} onChange={(e) => choose(e.target.files?.[0])} className="block w-full text-xs" />
          {busy && <p className="text-xs text-slate-500">{say("Reading the file…")}</p>}
          {problem && <p role="alert" className="flex gap-1.5 text-xs text-rose-700 dark:text-rose-300"><AlertTriangle className="h-4 w-4 flex-none" />{problem}</p>}
          {plan && opened && (<>
            <p data-fill-count className="font-medium">{say("{n} of the {all} items in the file have a rate on this quotation.", { n: plan.fills.length, all: plan.ofFile })}</p>
            {used.map((s) => (
              <div key={s} className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold" dir="auto">{opened.sheets[s].name}</span>
                {(["rate", "amount"] as const).map((which) => (
                  <label key={which} className="flex items-center gap-1.5">
                    {say(which === "rate" ? "Rates go in" : "Amounts go in")}
                    <select data-fill-column={which} className={SELECT} value={columns[s]?.[which] ?? ""}
                      onChange={(e) => setColumns((c) => ({ ...c, [s]: { ...c[s], [which]: e.target.value === "" ? null : Number(e.target.value) } }))}>
                      <option value="">{say("no column")}</option>
                      {letters(s).map((l) => <option key={l.c} value={l.c}>{l.name}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            ))}
            {missing.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{say("Choose the column the rates go in.")}</p>}
            {Number(quotation?.additionalDiscount) > 0 && (
              <p data-extra-discount className="text-xs text-amber-700 dark:text-amber-300">{say("The quotation has a discount of {amount} on the whole. It isn't in the rates: tell the client, or give it on the lines.", { amount: money(Number(quotation?.additionalDiscount)) })}</p>
            )}
            {(hasRates || overwrite) && (
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" data-overwrite checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />{say("Write over rates that are in the file already")}</label>
            )}
            {plan.fills.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-gray-800">
                <table className="w-full min-w-[560px] text-xs">
                  <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                    <th className={TH}>{say("Row")}</th><th className={TH}>{say("Item")}</th><th className={TH}>{t("Description")}</th>
                    <th className={`${TH} text-end`}>{t("Quantity")}</th><th className={`${TH} text-end`}>{t("Rate")}</th><th className={`${TH} text-end`}>{t("Amount")}</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {plan.fills.slice(0, SHOWN).map((f) => {
                      const wrong = problemAt(f.sheet, f.row);
                      return (
                        <tr key={`${f.sheet}-${f.row}`} data-fill-row className={wrong ? "opacity-60" : ""}>
                          <td className={TD}>{f.row}</td><td className={TD} dir="auto">{f.item}</td>
                          <td className={TD}><span dir="auto">{f.text.slice(0, 120)}</span>
                            {wrong && <div className="text-rose-700 dark:text-rose-300">{say("Not filled in")}: {say(PROBLEM[wrong.why])}</div>}
                            {f.changed != null && <div className="text-amber-700 dark:text-amber-300">{say("The quotation has another quantity now ({n}); the rate is for the file's", { n: formatNumber(f.changed, 3) })}</div>}
                          </td>
                          <td className={`${TD} text-end`}>{f.quantity == null ? "—" : formatNumber(f.quantity, 3)}</td>
                          <td className={`${TD} text-end font-semibold`}>{formatNumber(f.rate, 3)}</td>
                          <td className={`${TD} text-end`}>{f.amount == null ? "—" : money(f.amount)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {plan.fills.length > SHOWN && <p className="px-2 py-1.5 text-xs text-slate-500">{say("and {n} more", { n: plan.fills.length - SHOWN })}</p>}
              </div>
            )}
            {filled && good.length > 0 && (
              <p data-fill-total className="text-xs">{say("In the file: {file}. The same items on the quotation, before tax: {quoted}.", { file: money(total), quoted: money(quoted) })}{" "}
                {Math.abs(total - quoted) >= 0.005 && <span className="text-slate-500">{say("They differ because rates have three decimals at most.")}</span>}</p>
            )}
            {filled && filled.amountsLeft > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{say("{n} amounts are left as they are in the file: check them.", { n: filled.amountsLeft })}</p>}
            {plan.left.length > 0 && (
              <details data-fill-left open={plan.left.length <= 10} className="text-xs">
                <summary className="cursor-pointer font-semibold">{say("On the quotation but not filled in ({n})", { n: plan.left.length })}</summary>
                <ul className="mt-1 space-y-0.5">{plan.left.map((l, i) => <li key={i}><span dir="auto">{l.name}</span>: <span className="text-slate-500">{say(l.why)}</span></li>)}</ul>
              </details>
            )}
          </>)}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-4 py-3 dark:border-gray-800">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Close")}</button>
          <button type="button" data-fill-download className={PRIMARY_BUTTON} disabled={!filled || filled.written === 0} onClick={download}>{say("Download the filled file")}</button>
        </div>
      </div>
    </div>
  );
}
