import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { language, t } from "../i18n/i18n";

/**
 * At the till, a van's too: what the chosen customer usually takes and is due for (smart check field.order-suggestion).
 * One click adds the usual quantity, or what is left here. Nothing without a connection or while the check is off.
 */

interface Item {
  productId: number; quantity: number; unitCode: string | null; factor: number; everyDays: number; daysAgo: number; times: number; runOut: boolean; free: number | null;
}
interface View { on: boolean; usual: number; notYet: number; items: Item[] }
interface Known { id: number; productName?: string | null; uom?: string | null; stockItem?: boolean | null; active?: boolean | null; units?: { unitCode: string }[] | null }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Usual order": "الطلب المعتاد",
  "Add all": "إضافة الكل",
  "Add {item}": "إضافة {item}",
  "every {d} days, last {n} days ago": "كل {d} يومًا، وآخر مرة قبل {n} يومًا",
  "probably sold out": "نفد غالبًا",
  "only {n} here": "المتوفر هنا {n} فقط",
  "none here": "غير متوفر هنا",
  "Nothing usual is due yet.": "لم يحن موعد أي صنف معتاد بعد.",
  "Bought too recently to be due: {n}": "أصناف اشتُريت حديثًا ولم يحن موعدها: {n}",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

export default function UsualOrder<P extends Known>({ customerId, warehouseId, onSale, products, onAdd }: {
  customerId: number | null; warehouseId: number | null | undefined; onSale: number[]; products: P[]; onAdd: (product: P, unitCode: string | null, quantity: number) => Promise<void>;
}) {
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const off = useRef(false);

  useEffect(() => {
    setView(null);
    if (!customerId || off.current) return undefined;
    let live = true;
    axios.get<View>("/v1/api/sales/pos/usual-order", { params: { customerId, warehouseId: warehouseId ?? undefined } })
      .then((r) => {
        if (!live) return;
        if (r.data?.on === false) off.current = true;
        setView(r.data?.on && Array.isArray(r.data.items) ? r.data : null);
      })
      .catch(() => { if (live) setView(null); });
    return () => { live = false; };
  }, [customerId, warehouseId]);

  if (!view || view.usual === 0) return null;
  const offered = view.items.filter((i) => !onSale.includes(i.productId)).flatMap((i) => {
    const product = products.find((p) => p.id === i.productId);
    if (!product || product.active === false) return [];
    // A unit the product no longer has: the same in pieces
    const unitCode = i.unitCode && (product.units ?? []).some((x) => x.unitCode === i.unitCode) ? i.unitCode : null;
    const each = unitCode ? Number(i.factor) : 1;
    const wanted = unitCode ? Number(i.quantity) : Number(i.quantity) * Number(i.factor);
    const here = product.stockItem === false || i.free == null ? null : Math.max(0, Number.isInteger(wanted) ? Math.floor(Number(i.free) / each) : Number(i.free) / each);
    return [{ i, product, unitCode, wanted, here, add: here == null ? wanted : Math.min(wanted, here) }];
  });
  const ready = offered.filter((o) => o.add > 0);
  const addAll = async () => {
    setBusy(true);
    try { for (const o of ready) await onAdd(o.product, o.unitCode, o.add); } finally { setBusy(false); }
  };
  if (offered.length === 0 && view.items.length > 0) return null;
  return (
    <div className="rounded-lg border border-cyan-200 p-3 dark:border-cyan-900" data-smart-check="usual-order">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-gray-200">{tr("Usual order")}</span>
        {ready.length > 1 && (
          <button type="button" disabled={busy} onClick={() => void addAll()} className="min-h-8 text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400">{tr("Add all")}</button>
        )}
      </div>
      {view.items.length === 0 && <p className="text-xs text-slate-500 dark:text-gray-400">{tr("Nothing usual is due yet.")}</p>}
      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {offered.map((o) => {
          const name = o.product.productName ?? "";
          return (
            <li key={o.i.productId} className="flex items-center justify-between gap-2 py-1.5 text-xs text-slate-600 dark:text-gray-300">
              <div className="min-w-0 break-words">
                <span className="font-medium text-slate-800 dark:text-gray-100"><bdi>{o.wanted}</bdi> {t(o.unitCode ?? o.product.uom ?? "")} · <bdi>{name}</bdi></span>
                <span className="block">
                  {tr("every {d} days, last {n} days ago", { d: o.i.everyDays, n: o.i.daysAgo })}
                  {o.i.runOut && <> · <span className="text-amber-700 dark:text-amber-300">{tr("probably sold out")}</span></>}
                  {o.here != null && o.here < o.wanted && <> · <span className="text-rose-700 dark:text-rose-300">{o.here > 0 ? tr("only {n} here", { n: o.here }) : tr("none here")}</span></>}
                </span>
              </div>
              <button type="button" disabled={busy || o.add <= 0} aria-label={tr("Add {item}", { item: name })} onClick={() => void onAdd(o.product, o.unitCode, o.add)}
                className="shrink-0 rounded-full border border-cyan-300 px-3 py-1.5 font-medium text-cyan-800 hover:bg-cyan-50 disabled:opacity-40 dark:border-cyan-700 dark:text-cyan-300 dark:hover:bg-cyan-950/40">
                + <bdi>{o.add > 0 ? o.add : o.wanted}</bdi>
              </button>
            </li>
          );
        })}
      </ul>
      {view.notYet > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{tr("Bought too recently to be due: {n}", { n: view.notYet })}</p>}
    </div>
  );
}
