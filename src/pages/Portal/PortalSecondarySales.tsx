import { useMemo, useState } from "react";
import axios from "axios";
import { ClipboardList, ClipboardPaste, Plus, Send, Trash2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { formatDate, formatMonth, formatNumber } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { PORTAL_SALES } from "./PortalOrders";
import { DrawerHeader } from "../../components/common/DrawerParts";

// Customer portal → My sales (backlog 8.7.1 step 3, secondary sales): a dealer tells the company each month what it sold
// on to shops — the shop, its town, the product and how many — for products it bought from the company. It saves a
// draft and sends it once the month is over; a sent month is changed only after the company reopens it.

export const SECONDARY_API = `${PORTAL_SALES}/secondary-sales`;
const FIELD =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const INPUT = `w-full ${FIELD}`;
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "block text-sm text-slate-700 dark:text-gray-200 sm:table-cell sm:px-3 sm:py-2";
const MAX_LINES = 1000;

interface ProductChoice { productId: number; code: string | null; name: string | null; unit: string | null }
interface LineView { retailer: string; town: string | null; productId: number; productCode: string | null; productName: string | null; unit: string | null; quantity: number }
interface MonthView { period: string; status: string; submittedAt: string | null; lines: number }
export interface DealerView {
  enabled: boolean; period: string | null; status: "NEW" | "DRAFT" | "SUBMITTED" | null; submittedAt: string | null; submittedBy: string | null;
  editable: boolean; sendable: boolean; notes: string | null; lines: LineView[]; products: ProductChoice[];
  retailers: { name: string; town: string | null }[]; months: MonthView[]; periods: string[];
}
interface Line { key: number; retailer: string; town: string; productId: string; quantity: string }

// "lines[2]: Enter the retailer" → "Line 3: …"; "period: Choose a month" → the sentence
const said = (err: unknown, fallback: string) => {
  const text = errorText(err, fallback);
  const line = text.match(/^lines\[(\d+)\]: (.*)$/);
  return line ? t("Line {line}: {problem}", { line: Number(line[1]) + 1, problem: t(line[2]) }) : t(text.replace(/^[a-zA-Z]+: /, ""));
};
const quantityOk = (q: string) => /^\d{1,7}(\.\d{1,3})?$/.test(q.trim()) && Number(q) > 0 && Number(q) <= 1_000_000;
let nextKey = 1;
const toLines = (view: DealerView): Line[] =>
  view.lines.map((l) => ({ key: nextKey++, retailer: l.retailer, town: l.town ?? "", productId: String(l.productId), quantity: String(Number(l.quantity)) }));

const STATUS_COLORS: Record<string, string> = {
  NEW: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300",
  DRAFT: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  SUBMITTED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
};
const statusText = (status: string | null) => t(status === "SUBMITTED" ? "Sent" : status === "DRAFT" ? "Draft, not sent" : "Not started");

/** Rows pasted from a spreadsheet: shop, town, product code, quantity (tabs, semicolons or commas between them). */
const parsePasted = (text: string, products: ProductChoice[]) => {
  const byCode = new Map(products.filter((p) => p.code).map((p) => [String(p.code).trim().toLowerCase(), p]));
  const lines: Line[] = [];
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const cells = (raw.includes("\t") ? raw.split("\t") : raw.includes(";") ? raw.split(";") : raw.split(",")).map((c) => c.trim());
    if (cells.length < 4) { problems.push(t("Row {row}: expected shop, town, product code and quantity", { row: i + 1 })); return; }
    const [retailer, town, code, quantity] = cells;
    const product = byCode.get(code.toLowerCase());
    // A header row is skipped quietly
    if (i === 0 && !product && !quantityOk(quantity)) return;
    if (!retailer) { problems.push(t("Row {row}: no shop", { row: i + 1 })); return; }
    if (!product) { problems.push(t("Row {row}: {code} isn't a product you bought from us", { row: i + 1, code })); return; }
    if (!quantityOk(quantity)) { problems.push(t("Row {row}: check the quantity", { row: i + 1 })); return; }
    lines.push({ key: nextKey++, retailer, town, productId: String(product.productId), quantity: quantity.trim() });
  });
  return { lines, problems };
};

/** My sales: the dealer's monthly report of what it sold on to shops. */
export function PortalSecondarySales({ initial, onChange }: { initial: DealerView; onChange?: (view: DealerView) => void }) {
  const [view, setView] = useState<DealerView>(initial);
  const [lines, setLines] = useState<Line[]>(() => toLines(initial));
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [switchTo, setSwitchTo] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");

  const products = useMemo(() => new Map(view.products.map((p) => [String(p.productId), p])), [view.products]);
  const period = view.period ?? "";
  const month = formatMonth(period);

  const show = (next: DealerView) => {
    setView(next);
    onChange?.(next);
    setLines(toLines(next));
    setNotes(next.notes ?? "");
    setDirty(false);
  };
  const open = async (target: string) => {
    setSwitchTo(null);
    setBusy(true);
    try {
      const { data } = await axios.get<DealerView>(SECONDARY_API, { params: { period: target }, quiet: true } as object);
      show(data);
    } catch (err) {
      ToasterService.error(t("The month could not be opened"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const change = (next: Line[]) => { setLines(next); setDirty(true); };
  const setLine = (key: number, patch: Partial<Line>) => change(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const lineOk = (l: Line) => !!l.retailer.trim() && products.has(l.productId) && quantityOk(l.quantity);
  const allOk = lines.every(lineOk);

  const save = async (send: boolean) => {
    setBusy(true);
    try {
      const body = {
        lines: lines.map((l) => ({ retailer: l.retailer.trim(), town: l.town.trim() || null, productId: Number(l.productId), quantity: Number(l.quantity) })),
        notes: notes.trim() || null,
      };
      const { data } = send
        ? await axios.post<DealerView>(`${SECONDARY_API}/${period}/send`, body, { quiet: true } as object)
        : await axios.put<DealerView>(`${SECONDARY_API}/${period}`, body, { quiet: true } as object);
      show(data);
      ToasterService.success(t(send ? "Your sales for {month} were sent" : "Saved as a draft", { month }), send ? t("Thank you. Ask us if something needs changing.") : undefined);
    } catch (err) {
      ToasterService.error(t(send ? "The report could not be sent" : "The report could not be saved"), said(err, "Please try again."));
    } finally {
      setBusy(false);
      setSending(false);
    }
  };

  const usePasted = () => {
    const { lines: found, problems } = parsePasted(pasted, view.products);
    if (lines.length + found.length > MAX_LINES) {
      ToasterService.error(t("Too many lines"), t("Up to {count} lines in one month's report", { count: MAX_LINES }));
      return;
    }
    if (found.length > 0) change([...lines, ...found]);
    if (problems.length > 0) ToasterService.error(t("{count} rows were not added", { count: problems.length }), problems.slice(0, 5).join(" · "));
    else ToasterService.success(t("{count} lines added", { count: found.length }));
    setPasting(false);
    setPasted("");
  };

  const editable = view.editable;
  const totalQuantity = lines.reduce((sum, l) => sum + (quantityOk(l.quantity) ? Number(l.quantity) : 0), 0);
  const shops = new Set(lines.map((l) => `${l.retailer.trim().toLowerCase()}|${l.town.trim().toLowerCase()}`).filter((k) => k !== "|")).size;

  return (
    <div className="grid gap-4 lg:grid-cols-4">
      <div className="min-w-0 space-y-4 lg:col-span-3">
        <div className={`${CARD} space-y-3 p-4`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className={`${CARD_TITLE} flex items-center gap-2`}><ClipboardList className="h-4 w-4 text-cyan-600" /> {t("Your sales to shops")}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{t("Tell us each month what you sold on: the shop, its town, the product and how many. Only products you bought from us are listed.")}</p>
            </div>
            <div className="w-full sm:w-52">
              <label className={LABEL} htmlFor="ss-month">{t("Month")}</label>
              <select id="ss-month" className={INPUT} value={period} disabled={busy}
                onChange={(e) => (dirty ? setSwitchTo(e.target.value) : void open(e.target.value))}>
                {view.periods.map((p) => <option key={p} value={p}>{formatMonth(p)}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[view.status ?? "NEW"]}`}>{statusText(view.status)}</span>
            {view.status === "SUBMITTED" && view.submittedAt && (
              <span className="text-slate-600 dark:text-gray-300">{t("Sent on {date}. Ask us to reopen it if something needs changing.", { date: formatDate(view.submittedAt) })}</span>
            )}
            {editable && !view.sendable && <span className="text-slate-500">{t("You can send this month's report from the 1st of next month. Save it as a draft until then.")}</span>}
          </div>
        </div>

        {view.products.length === 0 ? (
          <div className={`${CARD} p-6 text-center text-sm text-slate-500`}>{t("You haven't bought products from us in the last 15 months, so there is nothing to report yet.")}</div>
        ) : (
          <div className={`${CARD} overflow-hidden`}>
            <datalist id="ss-retailers">{view.retailers.map((r) => <option key={`${r.name}|${r.town ?? ""}`} value={r.name}>{r.town ?? ""}</option>)}</datalist>
            {/* A table on wider screens; on a phone each line is a small card */}
            <div className="sm:overflow-x-auto">
              <table className="block w-full sm:table sm:min-w-full sm:divide-y sm:divide-slate-100 sm:dark:divide-gray-800">
                <thead className="hidden bg-slate-50 dark:bg-[#222222] sm:table-header-group"><tr>
                  <th className={`${TH} w-[28%]`}>{t("Shop")}</th><th className={`${TH} w-[16%]`}>{t("Town")}</th><th className={`${TH} w-[34%]`}>{t("Product")}</th>
                  <th className={`${TH} text-end`}>{t("Quantity")}</th>{editable && <th className={TH} aria-label={t("Actions")} />}
                </tr></thead>
                <tbody className={`block divide-y divide-slate-100 dark:divide-gray-800 sm:table-row-group ${busy ? "opacity-60" : ""}`}>
                  {lines.length === 0 && (
                    <tr className="block sm:table-row"><td colSpan={5} className="block px-3 py-8 text-center text-sm text-slate-400 sm:table-cell">{t(editable ? "No lines yet. Add a line for each shop and product." : "Nothing was reported for this month.")}</td></tr>
                  )}
                  {lines.map((l, i) => editable ? (
                    <tr key={l.key} className="grid grid-cols-6 gap-2 px-3 py-3 sm:table-row sm:p-0">
                      <td className={`${CELL} col-span-6 sm:min-w-[10rem]`}>
                        <input className={`${INPUT} py-1.5 ${l.retailer.trim() ? "" : "border-rose-300"}`} list="ss-retailers" maxLength={120} placeholder={t("Shop")} aria-label={t("Shop on line {line}", { line: i + 1 })}
                          value={l.retailer} onChange={(e) => {
                            const known = view.retailers.find((r) => r.name === e.target.value);
                            setLine(l.key, { retailer: e.target.value, ...(known && !l.town ? { town: known.town ?? "" } : {}) });
                          }} />
                      </td>
                      <td className={`${CELL} col-span-6 sm:min-w-[7rem]`}>
                        <input className={`${INPUT} py-1.5`} maxLength={80} placeholder={t("Town")} aria-label={t("Town on line {line}", { line: i + 1 })} value={l.town} onChange={(e) => setLine(l.key, { town: e.target.value })} />
                      </td>
                      <td className={`${CELL} col-span-6 sm:min-w-[12rem]`}>
                        <select className={`${INPUT} py-1.5 ${products.has(l.productId) ? "" : "border-rose-300"}`} aria-label={t("Product on line {line}", { line: i + 1 })}
                          value={l.productId} onChange={(e) => setLine(l.key, { productId: e.target.value })}>
                          <option value="">{t("Choose a product")}</option>
                          {view.products.map((p) => <option key={p.productId} value={String(p.productId)}>{p.name}{p.code ? ` (${p.code})` : ""}</option>)}
                        </select>
                      </td>
                      <td className={`${CELL} col-span-5 whitespace-nowrap sm:text-end`}>
                        <input className={`${FIELD} inline-block w-24 py-1.5 text-end ${quantityOk(l.quantity) ? "" : "border-rose-300"}`} inputMode="decimal" placeholder={t("Quantity")} aria-label={t("Quantity on line {line}", { line: i + 1 })}
                          value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                        <span className="ms-1 inline-block min-w-[3.5rem] text-start text-xs text-slate-500">{products.get(l.productId)?.unit ?? ""}</span>
                      </td>
                      <td className={`${CELL} col-span-1 text-end`}>
                        <button type="button" className={ROW_ICON_BUTTON} title={t("Remove")} aria-label={t("Remove line {line}", { line: i + 1 })} onClick={() => change(lines.filter((x) => x.key !== l.key))}><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={l.key} className="grid grid-cols-2 gap-x-2 gap-y-0.5 px-3 py-2 sm:table-row sm:p-0">
                      <td className={`${CELL} font-medium sm:font-normal`}>{l.retailer}</td>
                      <td className={`${CELL} text-end text-slate-500 sm:text-start sm:text-slate-700`}>{l.town || "—"}</td>
                      <td className={CELL}>{products.get(l.productId)?.name ?? view.lines[i]?.productName ?? "—"}</td>
                      <td className={`${CELL} whitespace-nowrap text-end`}>{formatNumber(Number(l.quantity), 3)} <span className="text-xs text-slate-500">{view.lines[i]?.unit ?? ""}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {editable && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-3 dark:border-gray-800">
                <button type="button" className={SECONDARY_BUTTON} disabled={busy || lines.length >= MAX_LINES}
                  onClick={() => { const before = lines[lines.length - 1]; change([...lines, { key: nextKey++, retailer: before?.retailer ?? "", town: before?.town ?? "", productId: "", quantity: "" }]); }}>
                  <Plus className="h-4 w-4" /> {t("Add line")}
                </button>
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setPasting(true)}><ClipboardPaste className="h-4 w-4" /> {t("Paste from a spreadsheet")}</button>
                <span className="ms-auto text-xs text-slate-500">{t("{lines} lines · {shops} shops", { lines: lines.length, shops })}{lines.length > 0 ? ` · ${t("{quantity} in all", { quantity: formatNumber(totalQuantity, 3) })}` : ""}</span>
              </div>
            )}
          </div>
        )}

        {(editable || notes) && view.products.length > 0 && (
          <div className={`${CARD} space-y-3 p-4`}>
            <div>
              <label className={LABEL} htmlFor="ss-notes">{t("Notes for us (optional)")}</label>
              {editable ? <textarea id="ss-notes" className={INPUT} rows={2} maxLength={500} value={notes} onChange={(e) => { setNotes(e.target.value); setDirty(true); }} />
                : <p className="whitespace-pre-line text-sm text-slate-700 dark:text-gray-200">{notes}</p>}
            </div>
            {editable && (
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} disabled={busy || !allOk} onClick={() => void save(false)}>{t("Save draft")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy || !allOk || !view.sendable} onClick={() => setSending(true)}><Send className="h-4 w-4" /> {t("Send report")}</button>
              </div>
            )}
            {editable && !allOk && <p className="text-end text-xs text-amber-700 dark:text-amber-400">{t("Each line needs a shop, a product and a quantity above 0.")}</p>}
          </div>
        )}
      </div>

      <div className={`${CARD} h-fit min-w-0 space-y-2 p-4`}>
        <h3 className="text-sm font-semibold text-slate-800 dark:text-white">{t("Your reports")}</h3>
        {view.months.length === 0 ? <p className="text-sm text-slate-500">{t("None yet.")}</p> : (
          <ul className="space-y-1">
            {view.months.map((m) => (
              <li key={m.period}>
                <button type="button" disabled={busy || m.period === period} onClick={() => (dirty ? setSwitchTo(m.period) : void open(m.period))}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-sm ${m.period === period ? "bg-cyan-50 font-medium text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-200" : "text-slate-700 hover:bg-slate-50 dark:text-gray-200 dark:hover:bg-gray-800"}`}>
                  <span>{formatMonth(m.period)}</span>
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[m.status]}`}>{statusText(m.status)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pasting && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => setPasting(false)}>
          <div data-overlay-panel role="dialog" aria-modal="true" aria-label={t("Paste from a spreadsheet")} onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl space-y-3 rounded-t-2xl bg-white p-5 dark:bg-[#181818] sm:rounded-2xl">
            <DrawerHeader title={t("Paste from a spreadsheet")} onClose={() => setPasting(false)} />
            <p className="text-sm text-slate-600 dark:text-gray-300">{t("Copy four columns from your sheet and paste them here: shop, town, product code, quantity. One row per shop and product.")}</p>
            <textarea className={`${INPUT} font-mono`} rows={8} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label={t("Rows to add")}
              placeholder={"Al Noor Hardware\tDeira\tFB-M8-40\t12"} />
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setPasting(false)}>{t("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={!pasted.trim()} onClick={usePasted}>{t("Add rows")}</button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog isOpen={sending} title={t("Send your sales for {month}?", { month })}
        message={t("{lines} lines to {shops} shops. Once sent you can't change it; ask us to reopen it if something needs changing.", { lines: lines.length, shops })}
        confirmLabel={t("Send report")} cancelLabel={t("Not yet")} onConfirm={() => void save(true)} onCancel={() => setSending(false)} />
      <ConfirmDialog isOpen={switchTo != null} variant="danger" title={t("Leave without saving?")}
        message={t("Your changes to {month} aren't saved.", { month })} confirmLabel={t("Discard changes")} cancelLabel={t("Stay")}
        onConfirm={() => switchTo && void open(switchTo)} onCancel={() => setSwitchTo(null)} />
    </div>
  );
}
