import { useMemo, useState } from "react";
import axios from "axios";
import SearchableSelect from "../components/inputfeild/SearchableSelect";
import DictateButton from "../voice/DictateButton";
import { spokenDate } from "../voice/spokenValues";
import { formatDate, formatNumber, todayIso } from "../company/format";
import { language, t } from "../i18n/i18n";
import { cellInput, NumberCell, type LineItem } from "../pages/Purchase/LineItemsEditor";
import { wholeQuantityProblem } from "../pages/Purchase/lineNumbers";
import NoteFromAi from "./NoteFromAi";
import { useCheck } from "./SmartCheckPanels";
import { amountFor } from "./plainSearch";
import { st } from "./smartCheckWords";

export interface NoteProduct {
  id: string; code?: string | null; name: string; uom: string; purchaseUnit?: string | null; units?: { unitCode: string; factor: number | string }[] | null;
}
interface Item { text: string; quantity: number | null; unit: string | null; unitWord: string | null; products: number[]; sure: boolean; missing: string | null }
interface Reading { items: Item[]; days: { text: string; day: string; before: boolean }[]; places: string[]; notUsed: string[]; cut: boolean; before?: number[] }

/** ask: why the person has to look at the quantity or the unit first. */
interface Line { key: number; item: Item; productId: string; quantity: number | ""; unit: string; ask: string | null; ticked: boolean; changing: boolean }
interface Chosen<T> { value: T; ticked: boolean }

const URL = "/v1/api/purchase/requisition-note";
const MOST_TEXT = 2000;
/** Reading saves nothing: no "Saved successfully" (AuthContext). */
const QUIET = { quiet: true } as object;
/** Weights, lengths and packs whose number is never taken for a number of something else. */
const OWN_NUMBER = ["KILOGRAM", "GRAM", "TON", "LITRE", "MILLILITRE", "METER", "FEET", "DOZEN"];

const unitsOf = (p: NoteProduct | undefined) => [...new Set([p?.uom, ...(p?.units ?? []).map((u) => u.unitCode)].filter((u): u is string => !!u))];

/** The quantity and unit of an item for a product: only what the product is bought in, never converted. */
const amountOf = (item: Item, product: NoteProduct | undefined): Pick<Line, "quantity" | "unit" | "ask"> => {
  const usual = (product?.units?.length ? product.purchaseUnit : null) || product?.uom || "";
  if (item.quantity == null) return { quantity: "", unit: usual, ask: st("How many isn't clear in the note") };
  const written = `\u2068${formatNumber(item.quantity)} ${item.unitWord ?? ""}`.trimEnd() + "\u2069";
  if (item.quantity % 1) return { quantity: "", unit: usual, ask: st("You wrote {amount}. Whole numbers only.", { amount: written }) };
  if (!product) return { quantity: item.quantity, unit: "", ask: null };
  if (!item.unit) {
    // "gloves x 20": 20 what, when it is bought in cartons too?
    return { quantity: item.quantity, unit: product.uom, ask: unitsOf(product).length > 1 ? st("No unit in the note: check it") : null };
  }
  const own = amountFor(product, [{ quantity: item.quantity, unit: item.unit, word: item.unitWord ?? "" }]);
  if (own) return { quantity: item.quantity, unit: own.unit, ask: null };
  return {
    quantity: OWN_NUMBER.includes(item.unit) ? "" : item.quantity, unit: usual,
    ask: st("You wrote {amount}, and it isn't bought in that unit: check it", { amount: written }),
  };
};

const dayBefore = (day: string) => new Date(new Date(`${day}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
const dayText = (day: string) =>
  `${new Date(`${day}T00:00:00Z`).toLocaleDateString(language() === "ar" ? "ar" : "en", { weekday: "short", timeZone: "UTC" })} ${formatDate(day)}`;
const has = (notes: string, text: string) => notes.toLowerCase().includes(text.toLowerCase());

/**
 * Smart check purchase.requisition-from-note: what is needed, typed, pasted or said, proposed as requisition lines
 * (docs/REQUISITION-FROM-NOTE-DESIGN.md). Clear lines come ticked; the others ask. Add only fills in the form.
 */
export default function RequisitionNote({ products, items, date, notes, onAdd }: {
  products: NoteProduct[]; items: LineItem[]; date: string; notes: string;
  onAdd: (add: { items: LineItem[]; date?: string; notes?: string }) => void;
}) {
  const state = useCheck<{ on: boolean }>(URL);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [lines, setLines] = useState<Line[] | null>(null);
  const [days, setDays] = useState<Chosen<string>[]>([]);
  const [place, setPlace] = useState<Chosen<string> | null>(null);
  const [notUsed, setNotUsed] = useState<string[]>([]);
  const [cut, setCut] = useState(false);
  const [before, setBefore] = useState<number[]>([]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const options = useMemo(() => products.map((p) => ({ value: p.id, label: p.code ? `${p.name} (${p.code})` : p.name })), [products]);
  if (!state?.on) return null;

  const onForm = (productId: string) => items.find((i) => productId && String(i.productId) === productId);
  /** Why it can't be added, or null. */
  const stop = (line: Line, all: Line[]): string | null => {
    if (!line.productId) return st("Choose the product");
    if (line.quantity === "" || Number(line.quantity) === 0) return st("Enter the quantity");
    const wrong = wholeQuantityProblem(line.quantity, line.unit);
    if (wrong) return wrong;
    const there = onForm(line.productId);
    if (there && there.unitOfMeasure !== line.unit) return st("Already on this requisition in {unit}. Change it there.", { unit: there.unitOfMeasure });
    if (all.some((o) => o !== line && o.ticked && o.productId === line.productId && o.unit !== line.unit)) return st("Another line has this product in another unit. Keep one.");
    return null;
  };
  const ready = (line: Line, all: Line[]) => !line.ask && !onForm(line.productId) && !stop(line, all);
  const tidy = (all: Line[]) => all.map((l) => (l.ticked && stop(l, all) ? { ...l, ticked: false } : l));
  const change = (key: number, patch: Partial<Line>, tick = false) => setLines((now) => {
    if (!now) return now;
    const next = now.map((l) => (l.key === key ? { ...l, ...patch } : l));
    return tidy(next.map((l) => (l.key === key && tick ? { ...l, ticked: ready(l, next) } : l)));
  });
  const choose = (line: Line, productId: string) => change(line.key, { productId, changing: false, ...amountOf(line.item, byId.get(productId)) }, true);

  /** copiedPlace: where a copied photo or email says it is for, when the rules find no place in the note. */
  const read = async (note: string = text, copiedPlace: string | null = null) => {
    setBusy(true);
    setProblem("");
    try {
      const { data } = await axios.post<Reading>(URL, { text: note }, QUIET);
      const made: Line[] = [];
      data.items.forEach((read, key) => {
        // Only products this form has
        const item = { ...read, products: read.products.filter((id) => byId.has(String(id))) };
        const productId = item.sure && item.products.length === 1 ? String(item.products[0]) : "";
        const line: Line = { key, item, productId, ...amountOf(item, byId.get(productId)), ticked: false, changing: false };
        made.push({ ...line, ticked: ready(line, made) });
      });
      const today = todayIso();
      const left = [...data.notUsed];
      const found = new Set<string>();
      data.days.forEach((d) => {
        const said = spokenDate(d.day, today);
        const day = said && d.before ? dayBefore(said) : said;
        if (day && day >= today) found.add(day);
        else left.push(d.text);
      });
      setDays([...found].filter((d) => d !== date).map((value) => ({ value, ticked: found.size === 1 && !date })));
      const where = data.places.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(", ") || (copiedPlace ?? "");
      setPlace(where && !has(notes, where) ? { value: where, ticked: true } : null);
      setNotUsed(left);
      setCut(data.cut);
      setBefore(data.before ?? []);
      setLines(made);
      if (!made.length) setProblem(st("No items were found in the note."));
    } catch {
      setProblem(st("The note couldn't be read. Try again, or add the lines by hand."));
    } finally {
      setBusy(false);
    }
  };
  const close = () => { setLines(null); setDays([]); setPlace(null); setNotUsed([]); setCut(false); setProblem(""); };
  const withNote = (add: string) => (notes.trim() ? `${notes.trim()}\n${add}` : add);

  const picked = (lines ?? []).filter((l) => l.ticked);
  /** The ticked lines that become one with this one: a product is on a requisition only once. */
  const together = (line: Line) => (line.ticked ? picked.filter((l) => l.productId === line.productId && l.unit === line.unit) : []);
  const day = days.find((d) => d.ticked);
  const add = () => {
    // A line nobody has filled in yet goes; the others stay as they are
    const next = items.filter((i) => String(i.productId || "") || i.remarks);
    picked.forEach((l) => {
      const at = next.findIndex((i) => String(i.productId) === l.productId);
      if (at >= 0) next[at] = { ...next[at], quantity: Number(next[at].quantity) + Number(l.quantity) };
      else {
        next.push({
          productId: l.productId, productName: byId.get(l.productId)?.name, categoryId: "", quantity: Number(l.quantity), unitOfMeasure: l.unit,
          unitPrice: 0, discountAmount: 0, taxAmount: 0, remarks: "",
        });
      }
    });
    onAdd({ items: next, date: day?.value, notes: place?.ticked ? withNote(place.value) : undefined });
    // Lines not added stay, so nothing asked for is forgotten
    const left = (lines ?? []).filter((l) => !l.ticked);
    if (left.length) {
      setLines(left);
      setDays(days.filter((d) => !d.ticked && !day));
      setPlace(null);
    } else {
      close();
      setText("");
    }
  };

  const small = "text-xs text-slate-500 dark:text-gray-400";
  const link = "text-xs font-medium text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-300";
  const tick = "mt-1 h-4 w-4 shrink-0 accent-cyan-600 disabled:opacity-40";

  return (
    <div className="mb-4 rounded-xl border border-cyan-200 bg-cyan-50/60 p-3 text-slate-800 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-gray-100"
      data-smart-check="requisition-from-note">
      <label htmlFor="requisition-note" className="text-sm font-semibold">{st("Write or say what you need")}</label>
      <textarea id="requisition-note" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={MOST_TEXT} disabled={busy}
        placeholder={st("For example: 20 bags cement and 5 rolls red cable 10 mm for site B by Sunday")}
        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222]" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <DictateButton value={text} onChange={setText} maxLength={MOST_TEXT} disabled={busy} canReset={!!text || !!lines}
            resetQuestion={lines ? st("Clear the note and what was read from it? Lines already on the requisition stay.") : undefined}
            onReset={() => { close(); setText(""); }} />
          {/* The copied note goes into the box and is read at once, as if typed */}
          <NoteFromAi disabled={busy || !products.length} onNote={(note, place) => { setText(note); read(note, place); }} />
        </div>
        <button type="button" onClick={() => read()} disabled={busy || !text.trim() || !products.length}
          className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50">
          {busy ? st("Reading the note…") : lines ? st("Read again") : st("Read the note")}
        </button>
      </div>
      {problem && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{problem}</p>}

      {lines && (
        <div className="mt-3 space-y-2" data-note-check>
          {lines.length > 0 && <p className="text-sm font-semibold">{st("What we understood")}</p>}
          {cut && <p className="text-sm text-amber-700 dark:text-amber-300">{st("The note was too long: only its first part was read.")}</p>}
          {lines.map((line) => {
            const product = byId.get(line.productId);
            const why = stop(line, lines);
            const there = onForm(line.productId);
            const offered = line.item.products.map((id) => byId.get(String(id))).filter((p): p is NoteProduct => !!p);
            const asking = line.changing || !(line.item.sure && product);
            return (
              <div key={line.key} data-note-line className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900">
                <input type="checkbox" className={tick} checked={line.ticked} disabled={!!why} aria-label={st("Add this line: {text}", { text: line.item.text })}
                  onChange={(e) => change(line.key, { ticked: e.target.checked })} />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className={`${small} break-words`}>“<bdi>{line.item.text}</bdi>”</p>
                  {!asking && product && (
                    <p className="text-sm font-medium">
                      <bdi>{product.name}</bdi> <span className={small}><bdi>{product.code}</bdi></span>{" "}
                      <button type="button" className={link} onClick={() => change(line.key, { changing: true })}>{st("Change")}</button>
                    </p>
                  )}
                  {asking && (
                    <div className="space-y-1.5">
                      {offered.length > 0 && (
                        <fieldset>
                          <legend className="text-sm font-medium">
                            {line.item.missing ? st("Nothing with {word}. Is it one of these?", { word: `\u2068${line.item.missing}\u2069` })
                              : offered.length > 1 ? st("Which one?") : st("Is it this one?")}
                          </legend>
                          {offered.map((p) => (
                            <label key={p.id} className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                              <input type="radio" name={`note-line-${line.key}`} className="accent-cyan-600" checked={line.productId === p.id} onChange={() => choose(line, p.id)} />
                              <span>
                                <bdi>{p.name}</bdi> <span className={small}><bdi>{p.code}</bdi></span>
                                {before.includes(Number(p.id)) && (
                                  <span data-note-before className="ms-2 inline-block rounded-full bg-cyan-100 px-2 text-xs text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-200">{st("Asked for before")}</span>
                                )}
                              </span>
                            </label>
                          ))}
                        </fieldset>
                      )}
                      {!offered.length && <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{st("Not found in the catalogue")}</p>}
                      <SearchableSelect label={offered.length ? st("Another product") : st("Find a product")} options={options}
                        value={line.item.products.some((id) => String(id) === line.productId) ? "" : line.productId}
                        onChange={(value: string) => { if (value) choose(line, value); }} />
                      {!line.productId && (
                        <button type="button" className={link} onClick={() => {
                          onAdd({ items, notes: has(notes, line.item.text) ? undefined : withNote(line.item.text) });
                          setLines(lines.filter((l) => l !== line));
                        }}>
                          {st("Put the words in Remarks")}
                        </button>
                      )}
                    </div>
                  )}
                  {product && (
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="w-28">
                        <NumberCell key={`${line.key}-${line.productId}`} label={st("Quantity")} value={line.quantity} decimals={0} keepDecimals
                          onValue={(quantity) => { if (quantity !== Number(line.quantity)) change(line.key, { quantity, ask: null }, true); }}
                          error={line.quantity === "" ? null : wholeQuantityProblem(line.quantity, line.unit)} />
                      </div>
                      <select aria-label={st("Unit")} value={line.unit} className={`${cellInput} !w-44`}
                        onChange={(e) => change(line.key, { unit: e.target.value, ask: line.quantity === "" ? line.ask : null }, true)}>
                        {unitsOf(product).map((u) => {
                          const size = product.units?.find((x) => x.unitCode === u && u !== product.uom)?.factor;
                          return <option key={u} value={u}>{size ? `${u} (${Number(size)} ${product.uom})` : u}</option>;
                        })}
                      </select>
                    </div>
                  )}
                  {product && line.ask && <p data-note-ask className="text-xs text-amber-700 dark:text-amber-300">{line.ask}</p>}
                  {together(line).length > 1 && (
                    <p className="text-xs text-amber-700 dark:text-amber-300" data-note-together>
                      {st("In the note more than once, added together: {amount}", { amount: `\u2068${together(line).map((l) => formatNumber(Number(l.quantity))).join(" + ")} ${line.unit}\u2069` })}
                    </p>
                  )}
                  {product && there && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      {st("Already on this requisition: {amount}. Ticked, this is added to it.", { amount: `\u2068${formatNumber(Number(there.quantity) || 0)} ${there.unitOfMeasure}\u2069` })}
                    </p>
                  )}
                  {product && why && line.quantity !== "" && !wholeQuantityProblem(line.quantity, line.unit) && <p className="text-xs text-red-600 dark:text-red-400">{why}</p>}
                </div>
              </div>
            );
          })}
          {days.map((d) => (
            <label key={d.value} className="flex items-start gap-3 px-3 text-sm" data-note-day>
              <input type="checkbox" className={tick} checked={d.ticked}
                onChange={(e) => setDays(days.map((o) => ({ ...o, ticked: o === d && e.target.checked })))} />
              <span>{st("Needed by {day}", { day: `\u2068${dayText(d.value)}\u2069` })}</span>
            </label>
          ))}
          {place && (
            <label className="flex items-start gap-3 px-3 text-sm" data-note-place>
              <input type="checkbox" className={tick} checked={place.ticked} onChange={(e) => setPlace({ ...place, ticked: e.target.checked })} />
              <span>{st("Remarks: {text}", { text: `\u2068${place.value}\u2069` })}</span>
            </label>
          )}
          {notUsed.length > 0 && <p className={`${small} px-3`} data-note-left>{st("Not used: {words}", { words: notUsed.map((w) => `“\u2068${w}\u2069”`).join(", ") })}</p>}
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 bg-cyan-50 py-2 dark:bg-[#0f1f26]">
            <button type="button" onClick={add} disabled={!picked.length && !day && !place?.ticked} data-note-add
              className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50">
              {picked.length === 1 ? st("Add 1 line to the requisition") : picked.length ? st("Add {n} lines to the requisition", { n: picked.length }) : st("Add to the requisition")}
            </button>
            <button type="button" onClick={close} className={link}>{t("Close")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
