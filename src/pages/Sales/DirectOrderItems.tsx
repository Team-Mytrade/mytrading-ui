// Short path S1: products put on an order straight from the catalogue, without a quotation. Their prices are the customer's own,
// their price list's or the catalogue's, and can't be typed.
import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { PATH_INPUT, pathWords } from "../../shortpaths/ShortPathDialog";
import { pricingApi } from "../../sales/pricingApi";
import { useTextMatch } from "../../names/arabicNames";
import AmountTap from "../../smartchecks/AmountTap";
import { MOST_CLOSE, amountFor, closeNote, useCloseProducts, type AmountOffer } from "../../smartchecks/plainSearch";

export interface CatalogueProduct {
  id: number; productCode?: string | null; productName?: string | null; barcode?: string | null; uom?: string | null; salesUnit?: string | null;
  units?: { unitCode: string }[] | null; taxCode?: string | null; active?: boolean;
}
export interface DirectLine { key: string; productId: string; uom: string; quantity: string }

const td = pathWords({
  "Add a product": "أضف منتجًا",
  "Name, code or barcode": "الاسم أو الرمز أو الباركود",
  "Choose the customer first: prices are theirs.": "اختر العميل أولًا: الأسعار تخصه.",
  "Also close": "نتائج قريبة",
  "Chosen for these words before": "اختير لهذه الكلمات من قبل",
  "Nothing found.": "لم يُعثر على شيء.",
  "The products couldn't be loaded.": "تعذّر تحميل المنتجات.",
  "Getting the prices…": "جارٍ جلب الأسعار…",
  "The prices couldn't be read, so the order can't be saved yet.": "تعذّرت قراءة الأسعار، فلا يمكن حفظ الأمر بعد.",
  "Try again": "أعد المحاولة",
  "{products} has no price. Set one in Price Lists, or remove the line.": "لا يوجد سعر لـ {products}. حدده في قوائم الأسعار، أو احذف البند.",
  "Prices come from the customer's price list or the catalogue.": "تأتي الأسعار من قائمة أسعار العميل أو من الكتالوج.",
  "Leave Quotation empty to order without one: choose the customer here and add the products under Items.":
    "اترك عرض السعر فارغًا للطلب بدونه: اختر العميل هنا وأضف المنتجات ضمن الأصناف.",
  "Unit Price (from the price list)": "سعر الوحدة (من قائمة الأسعار)",
  "The prices aren't in yet": "الأسعار لم تصل بعد",
  "Wait a moment and save again.": "انتظر لحظة ثم احفظ مرة أخرى.",
});
export const directWords = {
  hint: () => td("Leave Quotation empty to order without one: choose the customer here and add the products under Items."),
  unitPrice: () => td("Unit Price (from the price list)"),
  notPriced: () => ({ title: td("The prices aren't in yet"), text: td("Wait a moment and save again.") }),
};

/** What the lines are priced for; the form compares it before saving, so a changed quantity never goes with its old price. */
export const priceKey = (customerId: string, currency: string, date: string, lines: DirectLine[]) =>
  JSON.stringify([customerId, currency, date, lines.map((l) => [l.key, l.productId, l.uom, Number(l.quantity) || 0])]);

export default function DirectOrderItems({ customerId, currency, date, lines, pricedFor, onAdd, onAmount, onPrices }: {
  customerId: string; currency: string; date: string; lines: (DirectLine & { productName: string; unitPrice: string })[];
  pricedFor: string; onAdd: (product: CatalogueProduct, unit: string) => void;
  /** The amount typed with a product just added, taken with a tap: for the line it was added as. */
  onAmount: (key: string, quantity: number, unit: string) => void;
  /** The price of each line by its key (null: none known), and what they were asked for. */
  onPrices: (prices: Record<string, number | null>, key: string) => void;
}) {
  const [products, setProducts] = useState<CatalogueProduct[]>([]);
  const [productsFailed, setProductsFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    axios.get<CatalogueProduct[]>("/v1/api/common/products")
      .then((r) => setProducts(Array.isArray(r.data) ? r.data.filter((p) => p.active !== false) : []))
      .catch(() => setProductsFailed(true));
  }, []);

  const wanted = priceKey(customerId, currency, date, lines);
  const priced = pricedFor === wanted;
  useEffect(() => {
    if (priced || lines.length === 0 || !customerId) return;
    let live = true;
    const timer = window.setTimeout(() => {
      pricingApi.prices(Number(customerId), currency, date, lines.map((l) => ({ productId: Number(l.productId), unitCode: l.uom || null, quantity: Number(l.quantity) || 1 })))
        .then((found) => {
          if (!live) return;
          setFailed(false);
          onPrices(Object.fromEntries(lines.map((l, i) => [l.key, found[i]?.unitPrice ?? null])), wanted);
        })
        .catch(() => { if (live) setFailed(true); });
    }, 350);
    return () => { live = false; window.clearTimeout(timer); };
    // The lines are in wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, priced, again]);

  const finds = useTextMatch(search);
  const matches = useMemo(() => (search.trim() ? products.filter((p) => finds(p.productCode, p.productName, p.barcode)).slice(0, 8) : []), [search, finds, products]);
  // Found by the words in another order or spelling (smart check portal.product-search): Enter never adds one of these
  const found = useCloseProducts(search, matches.length, customerId);
  const close = useMemo(() => found.ids.map((id) => products.find((p) => String(p.id) === id))
    .filter((p): p is CatalogueProduct => !!p && !matches.includes(p)).slice(0, MOST_CLOSE), [found, products, matches]);
  const add = (product: CatalogueProduct) => {
    const unit = product.salesUnit && product.units?.some((u) => u.unitCode === product.salesUnit) ? product.salesUnit : product.uom ?? "";
    onAdd(product, unit);
    // Not for one that was on the order already: it got one more
    const typed = close.includes(product) && !lines.some((l) => l.productId === String(product.id)) ? amountFor(product, found.amounts) : null;
    setOffer(typed && { ...typed, productId: String(product.id) });
    setSearch("");
  };
  const [offer, setOffer] = useState<(AmountOffer & { productId: string }) | null>(null);
  // Until its quantity or unit is changed
  const offered = offer && lines.find((l) => l.productId === offer.productId && Number(l.quantity) === 1 && !(offer.quantity === 1 && l.uom === offer.unit));
  const noPrice = priced ? lines.filter((l) => !(Number(l.unitPrice) > 0)).map((l) => l.productName) : [];

  if (!customerId) return <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">{td("Choose the customer first: prices are theirs.")}</p>;
  return (
    <div className="space-y-2">
      <label className="block text-xs text-slate-600 dark:text-slate-300">{td("Add a product")}
        <span className="relative block">
          <input className={`${PATH_INPUT} pe-9`} value={search} placeholder={td("Name, code or barcode")} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (matches.length === 1) add(matches[0]); } }} />
          <MagnifyingGlassIcon className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </span>
      </label>
      {search.trim() && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
          {[...matches, ...close].map((p, i) => (
            <li key={p.id} data-close-product={i >= matches.length || undefined}>
              {i === matches.length && <div className="px-3 pb-1 pt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{td("Also close")}</div>}
              <button type="button" onClick={() => add(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm text-slate-800 hover:bg-cyan-50 dark:text-slate-100 dark:hover:bg-cyan-950/40">
                <span>{p.productName}{i >= matches.length && found.learned.includes(String(p.id)) && <span data-learned className="block text-xs text-slate-500 dark:text-slate-400">{td("Chosen for these words before")}</span>}</span><span className="text-xs text-slate-500 dark:text-slate-400">{p.productCode}</span>
              </button>
            </li>
          ))}
          {close.length > 0 && closeNote(found) && <li data-close-note className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{closeNote(found)}</li>}
          {matches.length === 0 && close.length === 0 && <li className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">{td(productsFailed ? "The products couldn't be loaded." : "Nothing found.")}</li>}
        </ul>
      )}
      {offer && offered && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <span>{offered.productName}</span>
          <AmountTap offer={offer} onUse={() => { onAmount(offered.key, offer.quantity, offer.unit); setOffer(null); }} />
        </p>
      )}
      {lines.length > 0 && !priced && !failed && <p className="text-xs text-slate-500 dark:text-slate-400">{td("Getting the prices…")}</p>}
      {failed && !priced && (
        <p className="text-sm text-rose-700 dark:text-rose-300">{td("The prices couldn't be read, so the order can't be saved yet.")}{" "}
          <button type="button" className="font-semibold underline" onClick={() => { setFailed(false); setAgain((n) => n + 1); }}>{td("Try again")}</button></p>
      )}
      {noPrice.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">{td("{products} has no price. Set one in Price Lists, or remove the line.", { products: noPrice.join(", ") })}</p>}
      <p className="text-xs text-slate-500 dark:text-slate-400">{td("Prices come from the customer's price list or the catalogue.")}</p>
    </div>
  );
}