import { FormEvent, useState } from "react";
import axios from "axios";
import { apiError } from "../pages/Delivery/deliveryShared";
import { CARD, PRIMARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { readPieces } from "./cutPieces";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Batches: which drum to cut each wanted length from. Closed until opened; nothing while the check is off. It changes no stock. */

interface Cut { length: number; count: number }
interface View {
  pieces: number; wanted: number; keep: number; missing: Cut[]; shortEnds: number; whole: number; free: number; longest: number;
  drums: { batchId: number; batchNumber: string; before: number; cuts: Cut[]; left: number; shortEnd: boolean }[];
}
interface Choice { id: number; name: string }

const NOTE = "text-xs text-slate-500 dark:text-gray-400";
const LABEL = "mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300";
const FIELD = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
// Kept in one piece in Arabic text
const cutsText = (cuts: Cut[]) => cuts.map((c) => `\u2066${c.count} × ${c.length}\u2069`).join(" + ");

export default function CutPlan({ products, warehouses }: { products: Choice[]; warehouses: Choice[] }) {
  const check = useCheck<{ on: boolean }>("/v1/api/inventory/batches/cut-plan/on");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ product: "", warehouse: "", lengths: "", keep: "10" });
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!check?.on) return null;

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => { setForm({ ...form, [key]: e.target.value }); setView(null); setError(""); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { pieces, unread } = readPieces(form.lengths);
    if (unread.length > 0) return setError(st("Can't read: {text}. Write each length as 3 × 45.", { text: unread.join(", ") }));
    if (pieces.length === 0) return setError(st("Enter the lengths to cut"));
    setBusy(true);
    setError("");
    try {
      const { data } = await axios.get<View>("/v1/api/inventory/batches/cut-plan", {
        params: { productId: form.product, warehouseId: form.warehouse, keep: form.keep || undefined, pieces: pieces.map((p) => `${p.length}x${p.count}`).join(",") },
      });
      setView(data);
    } catch (err) {
      setView(null);
      setError(apiError(err, st("The cut plan could not be made")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`mb-4 p-4 ${CARD}`} data-smart-check="cut-plan" aria-label={st("Cut plan")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Cut plan")}</h2>
        <p className={NOTE}>{st("Which drum to cut each length from, with the least left over")}</p>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? st("Hide") : st("Show")}
        </button>
      </div>
      {open && (
        <>
          <form onSubmit={submit} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className={LABEL} htmlFor="cut-product">{st("Product")}</label>
              <select id="cut-product" required className={FIELD} value={form.product} onChange={set("product")}>
                <option value="">{st("Choose")}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="cut-warehouse">{st("Warehouse")}</label>
              <select id="cut-warehouse" required className={FIELD} value={form.warehouse} onChange={set("warehouse")}>
                <option value="">{st("Choose")}</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="cut-lengths">{st("Lengths to cut")}</label>
              <textarea id="cut-lengths" required rows={2} className={FIELD} value={form.lengths} placeholder="3 × 45, 2 × 20.5" onChange={set("lengths")} />
              <p className={NOTE}>{st("Count × length in the stock unit, such as metres. You can paste the Cut lengths of an order.")}</p>
            </div>
            <div>
              <label className={LABEL} htmlFor="cut-keep">{st("Shortest end worth keeping")}</label>
              <input id="cut-keep" type="number" min="0" step="any" className={FIELD} value={form.keep} onChange={set("keep")} />
              <button type="submit" className={`mt-2 ${PRIMARY_BUTTON}`} disabled={busy}>{busy ? st("Planning…") : st("Plan the cuts")}</button>
            </div>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
          {view && (
            <div className="mt-4" role="status">
              {view.missing.length > 0 && (
                <p className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  {st("No drum has room for: {cuts}. Free in this warehouse: {free}; longest drum: {longest}. Lengths are never joined from two drums.",
                    { cuts: cutsText(view.missing), free: view.free, longest: view.longest })}
                </p>
              )}
              <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                {view.drums.map((d) => (
                  <li key={d.batchId} className="py-2 text-sm text-slate-700 dark:text-gray-200">
                    <b className="font-medium"><bdi>{d.batchNumber}</bdi></b>: {st("cut {cuts}", { cuts: cutsText(d.cuts) })}
                    <p className={d.shortEnd ? "text-xs text-amber-800 dark:text-amber-300" : NOTE}>
                      {st("Free now {before}, left {left}", { before: d.before, left: d.left })}{d.shortEnd ? ` · ${st("short end")}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
              {view.drums.length > 0 && <p className={`mt-2 ${NOTE}`}>{st("Left in short ends: {ends}. Drums not touched: {n}.", { ends: view.shortEnds, n: view.whole })}</p>}
              <p className={`mt-1 ${NOTE}`}>{st("Each batch counts as one drum, so give every drum its own batch number. Nothing is reserved or cut in the system; pick these batches when you dispatch.")}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
