import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet } from "lucide-react";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { formatNumber } from "../../company/format";
import type { BoqColumns, BoqRow, BoqSheet } from "../../sales/boqFile";

export interface BoqLine {
  row: number; item: string | null; description: string; unit: string | null; quantity: number; theirRate: number | null; heading: string | null;
  work: boolean; ditto: string | null;
}
interface SheetView { name: string; columns: BoqColumns | null; items: number; problem: "NO_COLUMNS" | "QUANTITY" | null; first: BoqRow[] }
interface NotUsed { sheet: number; row: number; why: string; text: string; section: string | null; description: string | null; item?: string | null; unit?: string | null }
export interface BoqView {
  sheets: SheetView[];
  sections: { sheet: number; number: string | null; title: string | null; lines: { line: BoqLine; reference: string | null }[] }[];
  notUsed: NotUsed[];
}
/** A bill of quantities being worked through; done: the sections already opened as a quotation. */
export interface Boq { name: string; sheets: BoqSheet[]; hidden: string[]; view: BoqView; done: string[] }
/** sheet, section, why: where it stood, and why it has no quantity of its own (a tender keeps these) */
export interface BoqChosen { line: BoqLine; reference: string | null; sheet?: number; section?: string | null; why?: string; item?: string | null }

type Say = (text: string, vars?: Record<string, string | number>) => string;

const WHY: Record<string, string> = {
  LUMP_SUM: "Lump sum, no quantity", RATE_ONLY: "Rate only", TOTAL: "Total", NO_QUANTITY: "No quantity", HIDDEN: "Hidden row", TEXT: "Text", OTHER: "Other",
};
/** What a person may still add: these are asked for, only without a quantity */
const CAN_ADD = ["LUMP_SUM", "RATE_ONLY"];
const COLUMNS: { key: keyof BoqColumns; label: string }[] = [
  { key: "description", label: "Description" }, { key: "quantity", label: "Quantity" }, { key: "unit", label: "Unit" }, { key: "item", label: "Item number" },
  { key: "rate", label: "Their rate" },
];
const NONE: BoqColumns = { description: null, quantity: null, unit: null, item: null, rate: null };
const letter = (c: number): string => (c >= 26 ? letter(Math.floor(c / 26) - 1) : "") + String.fromCharCode(65 + (c % 26));
const SELECT = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

/**
 * The sections of a bill of quantities, to choose which go on this quotation (docs/BOQ-READING-DESIGN.md §4.2), or into a
 * tender's BOQ: everything the client asks a price for belongs there, so lump sums are ticked at first.
 */
export default function BoqSections({ boq, most, busy, say, tender = false, onColumns, onLines, onClose }: {
  boq: Boq; most: number; busy: boolean; say: Say; tender?: boolean;
  onColumns: (sheet: number, columns: BoqColumns) => void;
  onLines: (lines: BoqChosen[], keys: string[]) => void;
  onClose: () => void;
}) {
  const { view } = boq;
  // A section longer than one quotation takes is offered in parts
  const parts = useMemo(() => view.sections.flatMap((s, i) => {
    const out: { key: string; sheet: number; title: string; own: string | null; lines: BoqChosen[] }[] = [];
    for (let at = 0; at < s.lines.length; at += most) {
      const lines = s.lines.slice(at, at + most);
      const title = s.title ?? say("Without a title");
      out.push({ key: `${s.sheet}-${i}-${at}`, sheet: s.sheet, own: s.title, title: s.lines.length > most ? `${title} (${at + 1}–${at + lines.length})` : title, lines });
    }
    return out;
  }), [view, most, say]);
  const all = parts.reduce((n, p) => n + p.lines.length, 0);
  const [ticked, setTicked] = useState<string[]>(() => (all <= most ? parts.filter((p) => !boq.done.includes(p.key)).map((p) => p.key) : []));
  const canAdd = tender ? [...CAN_ADD, "NO_QUANTITY"] : CAN_ADD;
  const [added, setAdded] = useState<string[]>(() => (tender ? view.notUsed.filter((n) => n.why === "LUMP_SUM").map((n) => `${n.sheet}-${n.row}`) : []));
  const [showNotUsed, setShowNotUsed] = useState(false);
  const [editing, setEditing] = useState<number | null>(() => {
    const at = view.sheets.findIndex((s) => s.problem);
    return all === 0 && at >= 0 ? at : null;
  });
  const [columns, setColumns] = useState<BoqColumns>(() => (editing != null ? view.sheets[editing].columns : null) ?? NONE);

  const chosen = parts.filter((p) => ticked.includes(p.key));
  const extra = view.notUsed.filter((n) => added.includes(`${n.sheet}-${n.row}`));
  const count = chosen.reduce((n, p) => n + p.lines.length, 0) + extra.length;
  const counts = Object.keys(WHY).map((why) => ({ why, n: view.notUsed.filter((u) => u.why === why).length })).filter((c) => c.n > 0);
  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  const show = () => onLines([
    ...chosen.flatMap((p) => p.lines.map((l) => ({ ...l, sheet: p.sheet, section: p.own }))),
    ...extra.map((n) => ({
      line: { row: n.row, item: tender ? n.item ?? null : null, description: n.description ?? n.text, unit: tender ? n.unit ?? null : null, quantity: 1, theirRate: null, heading: null, work: false, ditto: null },
      reference: n.section, sheet: n.sheet, section: n.section, why: n.why, item: n.item ?? null,
    })),
  ], chosen.map((p) => p.key));
  const change = (sheet: number) => { setEditing(sheet); setColumns(view.sheets[sheet].columns ?? NONE); };

  const sheet = editing != null ? view.sheets[editing] : null;
  const wide = sheet ? Math.max(1, ...sheet.first.map((r) => r.cells.length)) : 0;

  return (
    <section className={`${CARD} space-y-3 p-4`} data-boq>
      <h2 className={`${CARD_TITLE} flex flex-wrap items-center gap-1.5`}>
        <FileSpreadsheet className="h-4 w-4 text-slate-400" /><span dir="auto" className="min-w-0 break-words">{boq.name}</span>
        <span className="text-xs font-normal text-slate-500">{say("Read without AI: check each line.")}</span>
      </h2>

      <div className="flex flex-wrap gap-2 text-xs text-slate-600 dark:text-gray-300" data-boq-sheets>
        {view.sheets.map((s, i) => (
          <span key={i} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 ${s.problem === "QUANTITY" ? "border-amber-300 dark:border-amber-700" : "border-slate-200 dark:border-gray-700"}`}>
            <span dir="auto" className="font-semibold">{s.name}</span>
            <span>{s.problem === "QUANTITY" ? say("Which column is the quantity?") : s.items > 0 ? say("{n} items", { n: s.items }) : say("no items")}</span>
            <button type="button" className="text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={() => change(i)}>{say("Columns")}</button>
          </span>
        ))}
        {boq.hidden.length > 0 && <span className="self-center">{say("Hidden sheets aren't read")}: {boq.hidden.join(", ")}</span>}
      </div>

      {sheet && editing != null && (
        <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-boq-columns>
          <p className="text-xs text-slate-600 dark:text-gray-300">
            {sheet.problem === "NO_COLUMNS" ? say("No list of items was found. Show which columns hold the description and the quantity.") : say("Which column is which?")}
          </p>
          <div className="overflow-x-auto">
            <table className="text-xs" dir="ltr">
              <thead><tr>{Array.from({ length: wide }, (_, c) => <th key={c} className="px-2 py-0.5 text-slate-500">{letter(c)}</th>)}</tr></thead>
              <tbody>
                {sheet.first.slice(0, 8).map((r) => (
                  <tr key={r.row} className="border-t border-slate-100 dark:border-gray-800">
                    {Array.from({ length: wide }, (_, c) => <td key={c} dir="auto" className="max-w-[14rem] truncate px-2 py-0.5 text-slate-700 dark:text-gray-200">{r.cells[c] ?? ""}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {COLUMNS.map((c) => (
              <label key={c.key} className="text-xs text-slate-600 dark:text-gray-300">
                <span className="block">{say(c.label)}</span>
                <select className={`${SELECT} !pe-7`} value={columns[c.key] ?? ""} onChange={(e) => setColumns({ ...columns, [c.key]: e.target.value === "" ? null : Number(e.target.value) })}>
                  <option value="">—</option>
                  {Array.from({ length: wide }, (_, i) => <option key={i} value={i}>{letter(i)}</option>)}
                </select>
              </label>
            ))}
            <button type="button" className={SECONDARY_BUTTON} disabled={busy || columns.description == null || columns.quantity == null || columns.description === columns.quantity}
              onClick={() => onColumns(editing, columns)}>{say("Read again")}</button>
            <button type="button" className="px-1 py-2 text-xs text-slate-500 underline decoration-dotted" onClick={() => setEditing(null)}>{say("Close")}</button>
          </div>
        </div>
      )}

      {parts.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="font-semibold">{say("Sections")}</span>
            {all > most && <span>{say(tender ? "A tender takes at most {n} lines: leave out a section." : "One quotation takes at most {n} lines: choose the sections for this one.", { n: most })}</span>}
          </div>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-gray-800 dark:border-gray-700">
            {parts.map((p) => (
              <li key={p.key}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-slate-700 dark:text-gray-200" data-boq-section>
                  <input type="checkbox" checked={ticked.includes(p.key)} onChange={() => setTicked(toggle(ticked, p.key))} />
                  <span dir="auto" className="min-w-0 flex-1 break-words">{p.title}
                    {view.sheets.length > 1 && <span className="text-xs text-slate-400"> · {view.sheets[p.sheet]?.name}</span>}
                  </span>
                  {boq.done.includes(p.key) && <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />{say("Opened")}</span>}
                  <span className="text-xs text-slate-500">{say("{n} items", { n: p.lines.length })}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {counts.length > 0 && (
        <div className="text-xs text-slate-600 dark:text-gray-300" data-boq-not-used>
          <span className="font-semibold">{say("Not used")}:</span> {counts.map((c) => `${say(WHY[c.why])} ${formatNumber(c.n)}`).join(" · ")}{" "}
          <button type="button" className="text-cyan-700 underline decoration-dotted dark:text-cyan-300" onClick={() => setShowNotUsed(!showNotUsed)}>{say(showNotUsed ? "Hide" : "Show")}</button>
          {showNotUsed && (
            <ul className="mt-1 max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-gray-700">
              {view.notUsed.map((n) => {
                const key = `${n.sheet}-${n.row}`;
                return (
                  <li key={key} className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 break-words"><span className="text-slate-400">{say("Row {n}", { n: n.row })} · {say(WHY[n.why] ?? "Other")}: </span><bdi>{n.text}</bdi></span>
                    {canAdd.includes(n.why) && (
                      <label className="flex flex-none items-center gap-1"><input type="checkbox" checked={added.includes(key)} onChange={() => setAdded(toggle(added, key))} />{say("Add")}</label>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {tender && counts.some((c) => canAdd.includes(c.why)) && <p className="text-xs text-slate-500">{say("Lump sums go in as 1 LS. An item without a quantity needs one before the BOQ is saved.")}</p>}
      {count > most && (
        <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5 flex-none" />
          {tender ? say("A tender takes at most {n} lines: leave out a section.", { n: most })
            : say("{n} lines are chosen; one quotation takes at most {most}. Leave out a section and quote it next.", { n: count, most })}</p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-gray-800">
        <span className="me-auto text-xs text-slate-500">{say("{n} lines chosen", { n: count })}</span>
        <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{say(tender ? "Cancel" : "Start again")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || count === 0 || count > most} onClick={show} data-boq-show>{busy ? say("Reading…") : say(tender ? "Put in the BOQ" : "Show the lines")}</button>
      </div>
    </section>
  );
}
