import { useEffect, useState } from "react";
import axios from "axios";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";
import { formatDate } from "../company/format";
import { language, t } from "../i18n/i18n";

/**
 * Van Sales, the load sheet form: what the van will probably sell on the day, less what is in it (smart check
 * field.van-load). It only fills the form's lines; nothing moves until the sheet is saved and loaded.
 */

interface Line { productId: number; shops: number; forShops: number; other: number; need: number; inVan: number | null; atHome: number | null; load: number; missing: number }
interface View { on: boolean; day: string; route: number; expected: number; sellingDays: number; stockRead: boolean; lines: Line[] }
export interface SheetLine { productId: string; quantity: string }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Suggested load": "الحمولة المقترحة",
  "Too few sales from this van yet to suggest a load.": "مبيعات هذه الشاحنة قليلة ولا تكفي بعد لاقتراح حمولة.",
  "The van already holds what it will probably sell on {day}.": "في الشاحنة ما يُتوقع بيعه في {day}.",
  "{n} products to load for {day}": "منتجات للتحميل ليوم {day}: {n}",
  "Shops expected: {n} of the {all} that buy from this van regularly.": "المتاجر المتوقعة: {n} من {all} تشتري من هذه الشاحنة بانتظام.",
  "Put these on the sheet": "ضعها في الورقة",
  "Products already on the sheet keep your quantity.": "المنتجات الموجودة في الورقة تبقى بكميتها.",
  "On the sheet now: {n} products added.": "أُضيفت إلى الورقة منتجات: {n}.",
  "Load {n}": "حمّل {n}",
  "will probably sell {n}": "المتوقع بيعه {n}",
  "for {n} shops": "متاجر تأخذه: {n}",
  "other customers {n} a day": "عملاء آخرون {n} في اليوم",
  "in the van {n}": "في الشاحنة {n}",
  "the warehouse is short by {n}": "ينقص المستودع {n}",
  "The stock couldn't be read, so this doesn't take off what is in the van.": "تعذّرت قراءة المخزون، لذلك لم يُطرح ما في الشاحنة.",
  "Another draft sheet for this van isn't counted: {numbers}": "لا تُحسب ورقة تحميل أخرى لا تزال مسودة لهذه الشاحنة: {numbers}",
  "Quantities are in the product's base unit.": "الكميات بالوحدة الأساسية للمنتج.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** drafts: numbers of the van's other sheets not loaded yet. onUse gets the form's lines with the suggestion added. */
export default function VanLoadPlan({ vanId, date, lines, drafts, productName, onUse }: {
  vanId: string; date: string; lines: SheetLine[]; drafts: string[]; productName: (id: number) => string; onUse: (lines: SheetLine[]) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    setView(null);
    setSaid("");
    if (!vanId) return undefined;
    let live = true;
    axios.get<View>(`/v1/api/sales/vans/${vanId}/load-plan`, { params: { date: date || undefined } })
      .then((r) => { if (live) setView(r.data?.on && Array.isArray(r.data.lines) ? r.data : null); })
      .catch(() => { if (live) setView(null); });
    return () => { live = false; };
  }, [vanId, date]);
  if (!view) return null;

  const day = formatDate(view.day);
  const shown = view.lines.filter((l) => l.load > 0 || l.missing > 0);
  const listed = new Set(lines.map((l) => l.productId));
  const toAdd = shown.filter((l) => l.load > 0 && !listed.has(String(l.productId)));
  const summary = view.lines.length === 0 && view.route === 0 ? tr("Too few sales from this van yet to suggest a load.")
    : shown.length === 0 ? tr("The van already holds what it will probably sell on {day}.", { day })
    : tr("{n} products to load for {day}", { n: shown.length, day });
  const use = () => {
    onUse([...lines.filter((l) => l.productId || l.quantity), ...toAdd.map((l) => ({ productId: String(l.productId), quantity: String(l.load) }))]);
    setSaid(tr("On the sheet now: {n} products added.", { n: toAdd.length }));
  };
  return (
    <FoldBox name="van-load-plan" title={tr("Suggested load")} summary={summary}>
      {view.route > 0 && <p className={NOTE}>{tr("Shops expected: {n} of the {all} that buy from this van regularly.", { n: view.expected, all: view.route })}</p>}
      {!view.stockRead && <p className={WARN}>{tr("The stock couldn't be read, so this doesn't take off what is in the van.")}</p>}
      {drafts.length > 0 && <p className={WARN}>{tr("Another draft sheet for this van isn't counted: {numbers}", { numbers: drafts.join(", ") })}</p>}
      {shown.length > 0 && (
        <>
          <ul className="mt-1 max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
            {shown.map((l) => (
              <li key={l.productId} data-van-load-line={l.productId} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <Name>{productName(l.productId)}</Name>
                  <b className="font-semibold text-slate-800 dark:text-white">{tr("Load {n}", { n: l.load })}</b>
                </span>
                <span>
                  {[
                    tr("will probably sell {n}", { n: l.need }),
                    l.shops > 0 ? tr("for {n} shops", { n: l.shops }) : "",
                    Number(l.other) > 0 ? tr("other customers {n} a day", { n: Math.round(Number(l.other) * 10) / 10 }) : "",
                    l.inVan ? tr("in the van {n}", { n: l.inVan }) : "",
                  ].filter(Boolean).join(" · ")}
                  {l.missing > 0 && <> · <span className="text-rose-700 dark:text-rose-300">{tr("the warehouse is short by {n}", { n: l.missing })}</span></>}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" disabled={toAdd.length === 0} onClick={use} data-van-load-use
              className="h-8 rounded-lg border border-cyan-300 px-3 text-xs font-semibold text-cyan-800 hover:bg-cyan-50 disabled:opacity-50 dark:border-cyan-700 dark:text-cyan-300 dark:hover:bg-cyan-950/40">
              {tr("Put these on the sheet")}
            </button>
            <span className={NOTE} role="status">{said || tr("Products already on the sheet keep your quantity.")}</span>
          </div>
          <p className={`${NOTE} mt-1`}>{tr("Quantities are in the product's base unit.")}</p>
        </>
      )}
    </FoldBox>
  );
}
