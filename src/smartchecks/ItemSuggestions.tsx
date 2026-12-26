import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { st } from "./smartCheckWords";

/**
 * Quotations and Sales Orders, while the lines are typed in: products often ordered together with them, and others to offer
 * when one is short of stock. One click puts it on the form. Shows nothing while the check is off or has nothing to offer.
 */

interface Together { productId: number; productCode: string | null; productName: string | null; orders: number; withName: string | null; withOrders: number; free: number | null; uom: string | null }
interface Short {
  productId: number; productName: string | null; needed: number; free: number; uom: string | null;
  instead: { productId: number; productCode: string | null; productName: string | null; free: number; uom: string | null }[];
}
interface View { on: boolean; together: Together[]; shortOf: Short[] }

const WAIT = 700;
const count = (v: number) => Number(v).toLocaleString("en", { maximumFractionDigits: 3 });
const BUTTON = "shrink-0 rounded-md border border-cyan-300 px-2 py-0.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-700 dark:text-cyan-300 dark:hover:bg-cyan-950/40";

export default function ItemSuggestions({ lines, onAdd, onReplace }: {
  /** unit: the line's own (CARTON) or its base unit. */
  lines: { productId?: number | string | null; quantity: number | string; unit?: string | null }[];
  onAdd: (productId: number) => void;
  /** Puts another product in the line's place; without it the other one is added. */
  onReplace?: (productId: number, otherId: number) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const off = useRef(false);
  const asked = useMemo(() => {
    const rows = lines.filter((l) => Number(l.productId) > 0).slice(0, 50);
    if (rows.length === 0) return null;
    return new URLSearchParams({
      productIds: rows.map((l) => Number(l.productId)).join(","),
      quantities: rows.map((l) => Number(l.quantity) || 0).join(","),
      units: rows.map((l) => l.unit ?? "").join(","),
    }).toString();
  }, [lines]);

  useEffect(() => {
    if (!asked || off.current) return undefined;
    let current = true;
    // Once the typing stops
    const timer = window.setTimeout(() => {
      axios.get<View>(`/v1/api/sales/item-suggestions?${asked}`)
        .then((r) => {
          if (!current) return;
          if (!r.data?.on) off.current = true;
          setView(r.data?.on ? r.data : null);
        })
        .catch(() => { if (current) setView(null); });
    }, WAIT);
    return () => { current = false; window.clearTimeout(timer); };
  }, [asked]);

  if (!view || !asked) return null;
  // The last answer stays while the next one is on its way, without what the form has or no longer has
  const has = new Set(lines.map((l) => Number(l.productId)));
  const together = view.together.filter((s) => !has.has(s.productId));
  const shortOf = view.shortOf.filter((s) => has.has(s.productId)).map((s) => ({ ...s, instead: s.instead.filter((i) => !has.has(i.productId)) })).filter((s) => s.instead.length > 0);
  if (together.length === 0 && shortOf.length === 0) return null;

  const row = (key: string, code: string | null, name: string | null, note: string, button: string, act: () => void) => (
    <li key={key} className="flex items-center justify-between gap-3 py-1">
      <span className="min-w-0 break-words">
        <span className="text-sm text-slate-800 dark:text-gray-100">{code && name ? <><bdi dir="ltr" className="font-semibold">{code}</bdi> · </> : null}{name ?? code}</span>
        <span className="block text-xs text-slate-500 dark:text-gray-400">{note}</span>
      </span>
      <button type="button" className={BUTTON} onClick={act} aria-label={`${button}: ${name ?? code ?? ""}`}>{button}</button>
    </li>
  );
  const stock = (free: number | null, uom: string | null) => (free == null ? "" : st("{n} free in stock", { n: `${count(free)} ${uom ?? ""}`.trim() }));

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-gray-700 dark:bg-[#222222]" data-smart-check="item-suggestions">
      {shortOf.map((s) => (
        <div key={s.productId}>
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            {st("{item}: {free} free in stock, {needed} needed. Similar items that are there:", { item: s.productName ?? "", free: count(s.free), needed: `${count(s.needed)} ${s.uom ?? ""}`.trim() })}
          </p>
          <ul className="divide-y divide-slate-200 dark:divide-gray-700">
            {s.instead.map((i) => row(`${s.productId}-${i.productId}`, i.productCode, i.productName, stock(i.free, i.uom), st(onReplace ? "Use instead" : "Add"),
              () => (onReplace ? onReplace(s.productId, i.productId) : onAdd(i.productId))))}
          </ul>
        </div>
      ))}
      {together.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-gray-200">{st("Often ordered together")}</p>
          <ul className="divide-y divide-slate-200 dark:divide-gray-700">
            {together.map((s) => row(String(s.productId), s.productCode, s.productName,
              [st("on {n} of {all} orders with {item}", { n: s.orders, all: s.withOrders, item: s.withName ?? "" }), stock(s.free, s.uom)].filter(Boolean).join(" · "),
              st("Add"), () => onAdd(s.productId)))}
          </ul>
        </div>
      )}
    </div>
  );
}
