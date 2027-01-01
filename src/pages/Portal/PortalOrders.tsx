import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { ChevronLeft, ChevronRight, Eye, Gift, Minus, Package, Plus, RotateCcw, Search, ShoppingCart, Trash2, Truck, X } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { formatDate, formatMoney, formatNumber, todayIso } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { ProofOfDelivery, useAuthImage } from "../Delivery/proofOfDelivery";
import { closeNote } from "../../smartchecks/plainSearch";
import { DrawerHeader } from "../../components/common/DrawerParts";

// Customer portal → Order / My orders (backlog 8.7.1, dealer portal): the customer's own prices, the offers open to
// it and whether goods are in stock (never how many), and its orders. An order arrives at the company as a draft
// sales order, priced and checked as staff's are, and is confirmed there.

export const PORTAL_SALES = "/v1/api/sales/portal";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
// Without the full width, for quantities and the category list
const SMALL = INPUT.replace("w-full ", "");
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";

export interface Offer { code: string; name: string; kind: string; summary: string; validTo: string | null }
export interface CatalogueProduct {
  productId: number; code: string; name: string; category: string | null; brand: string | null; unit: string | null; price: number | null;
  availability: "IN_STOCK" | "LOW" | "OUT" | "COMING" | null; expectedDate: string | null; offers: string[];
  /** Step 2: the product has a picture (fetched with the sign-in token). */
  picture?: boolean;
  /** COM-1: shown under the usual name; the search finds it too. */
  nameArabic?: string | null;
}
export interface Catalogue {
  enabled: boolean; canOrder: boolean; blockedReason: string | null; customerName: string | null; currency: string;
  minimumOrderValue: number | null; note: string | null; stockShown: boolean; page: number; pageSize: number; total: number;
  categories: string[]; products: CatalogueProduct[]; offers: Offer[];
  /** What of the words searched for the products shown don't have (smart check portal.product-search). */
  leftOut?: string[] | null; missing?: string[] | null;
}
interface OrderLineView {
  productCode: string; productName: string; unit: string | null; quantity: number; delivered: number | null; unitPrice: number | null;
  discount: number | null; lineTotal: number | null; free: boolean; schemeCode: string | null;
}
export interface OrderView {
  id: number; orderNumber: string; orderDate: string; status: string; creditHold: boolean; placedHere: boolean; cancellable: boolean;
  reference: string | null; requestedDate: string | null; currency: string; subTotal: number; discount: number; tax: number; total: number;
  notes: string | null; lines: OrderLineView[];
}
/** Goods sent on an order (step 2). */
export interface DispatchView {
  id: number; dispatchNumber: string; dispatchDate: string | null; transporter: string | null; trackingNumber: string | null; vehicleNumber: string | null;
  lines: { productCode: string | null; productName: string | null; unit: string | null; quantity: number }[];
}
/** An earlier order again, at today's prices. */
export interface Reorder { lines: { product: CatalogueProduct; quantity: number }[]; unavailable: string[] }
/** Order again: what goes into the order being put together (key: a new one each time). */
export interface Prefill extends Reorder { from: string; key: number }
interface CartLine { product: CatalogueProduct; quantity: string }

// In the customer's words, not the company's
const ORDER_STATUS: Record<string, string> = {
  DRAFT: "Received, to be confirmed", CONFIRMED: "Confirmed", APPROVED: "Confirmed", PROCESSING: "Being prepared",
  PARTIALLY_DELIVERED: "Partly delivered", DELIVERED: "Delivered", INVOICED: "Invoiced", CANCELLED: "Cancelled",
};
const ORDER_STATUS_COLORS: Record<string, string> = {
  DRAFT: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300", CONFIRMED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  APPROVED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300", PROCESSING: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  PARTIALLY_DELIVERED: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300", DELIVERED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  INVOICED: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300", CANCELLED: "bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400",
};
const STOCK: Record<string, string> = { IN_STOCK: "In stock", LOW: "Low stock", OUT: "Out of stock", COMING: "Out of stock" };
const STOCK_COLORS: Record<string, string> = {
  IN_STOCK: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300", LOW: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  OUT: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300", COMING: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
};

// "lines: Add at least one product" → the sentence
const said = (err: unknown, fallback: string) => t(errorText(err, fallback).replace(/^[a-zA-Z]+: /, ""));
const newReference = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
const quantityOk = (q: string) => /^\d{1,7}(\.\d{1,3})?$/.test(q.trim()) && Number(q) > 0 && Number(q) <= 1_000_000;
const plusYear = () => { const d = new Date(`${todayIso()}T00:00:00`); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };

export function OrderStatus({ order }: { order: Pick<OrderView, "status" | "creditHold"> }) {
  const label = order.status === "DRAFT" && order.creditHold ? "Waiting for credit approval" : ORDER_STATUS[order.status] ?? order.status;
  const held = order.status === "DRAFT" && order.creditHold;
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${held ? ORDER_STATUS_COLORS.PROCESSING : ORDER_STATUS_COLORS[order.status] ?? "bg-slate-100 text-slate-600"}`}>{t(label)}</span>;
}

function Stock({ product }: { product: CatalogueProduct }) {
  if (!product.availability) return null;
  const text = product.availability === "COMING" && product.expectedDate ? t("Expected {date}", { date: formatDate(product.expectedDate) }) : t(STOCK[product.availability]);
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STOCK_COLORS[product.availability]}`}>{text}</span>;
}

/** A product's picture, small; a click shows it large. */
function Thumb({ product }: { product: CatalogueProduct }) {
  const src = useAuthImage(product.picture ? `${PORTAL_SALES}/products/${product.productId}/picture` : null);
  const [large, setLarge] = useState(false);
  if (!product.picture) {
    return <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-300 dark:bg-gray-800 dark:text-gray-600" aria-hidden><Package className="h-4 w-4" /></div>;
  }
  if (!src) return <div className="h-10 w-10 shrink-0 animate-pulse rounded-lg bg-slate-100 dark:bg-gray-800" aria-label={product.name} />;
  return (
    <>
      <button type="button" className="shrink-0" title={t("Show picture")} aria-label={t("Show picture of {product}", { product: product.name })} onClick={() => setLarge(true)}>
        <img src={src} alt={product.name} className="h-10 w-10 rounded-lg border border-slate-100 object-cover dark:border-gray-800" />
      </button>
      {large && (
        <div data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setLarge(false)}>
          <figure role="dialog" aria-modal="true" aria-label={product.name} className="max-h-full max-w-lg rounded-2xl bg-white p-3 dark:bg-[#181818]" onClick={(e) => e.stopPropagation()}>
            <img src={src} alt={product.name} className="max-h-[70vh] w-full rounded-lg object-contain" />
            <figcaption className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-gray-200">
              <span className="font-medium">{product.name}</span>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setLarge(false)}>{t("Close")}</button>
            </figcaption>
          </figure>
        </div>
      )}
    </>
  );
}

/** Order: the customer's catalogue and its order being put together. */
export function PortalOrdering({ initial, onPlaced, prefill, onWaiting }: { initial: Catalogue; onPlaced: (order: OrderView) => void; prefill?: Prefill | null; onWaiting?: (waiting: boolean) => void }) {
  const [catalogue, setCatalogue] = useState<Catalogue>(initial);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [reference, setReference] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [notes, setNotes] = useState("");
  // One per order being put together: sent again after a lost answer, it finds the same order (no second one)
  const [clientReference, setClientReference] = useState(newReference);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback((s: string, c: string, p: number) => {
    setLoading(true);
    axios.get<Catalogue>(`${PORTAL_SALES}/catalogue`, { params: { search: s || undefined, category: c || undefined, page: p } })
      .then((r) => setCatalogue(r.data))
      .catch((err) => ToasterService.error(t("The products could not be loaded"), said(err, "Please try again.")))
      .finally(() => setLoading(false));
  }, []);

  // Typing: wait a moment before asking; the first page came with the portal
  const shown = useRef("||0");
  useEffect(() => {
    const key = `${search}|${category}|${page}`;
    if (key === shown.current) return;
    const timer = setTimeout(() => { shown.current = key; load(search, category, page); }, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [search, category, page, load]);

  // Not sent yet: asked about before the contact goes on as another customer (7.1.1)
  useEffect(() => { onWaiting?.(cart.length > 0); }, [cart.length, onWaiting]);

  const changeCart = (next: CartLine[]) => {
    setCart(next);
    setClientReference(newReference());
  };
  const add = (product: CatalogueProduct) => {
    const typed = (quantities[product.productId] ?? "").trim() || "1";
    if (!quantityOk(typed)) {
      ToasterService.error(t("Check the quantity"), t("Enter quantities up to 1,000,000 with at most 3 decimals"));
      return;
    }
    const existing = cart.find((l) => l.product.productId === product.productId);
    if (!existing && cart.length >= 100) {
      ToasterService.error(t("Your order is full"), t("Up to 100 products in one order"));
      return;
    }
    changeCart(existing
      ? cart.map((l) => (l === existing ? { ...l, quantity: String(Math.round((Number(l.quantity) + Number(typed)) * 1000) / 1000) } : l))
      : [...cart, { product, quantity: typed }]);
    setQuantities({ ...quantities, [product.productId]: "" });
  };
  const setLine = (productId: number, quantity: string) => changeCart(cart.map((l) => (l.product.productId === productId ? { ...l, quantity } : l)));
  const step = (line: CartLine, by: number) => {
    const next = Math.round((Number(line.quantity || 0) + by) * 1000) / 1000;
    if (next > 0) setLine(line.product.productId, String(next));
  };
  const remove = (productId: number) => changeCart(cart.filter((l) => l.product.productId !== productId));

  // Order again: the earlier order's products join the order being put together (quantities add up)
  const [againFrom, setAgainFrom] = useState<{ from: string; unavailable: string[] } | null>(null);
  const usedPrefill = useRef<number | null>(null);
  useEffect(() => {
    if (!prefill || usedPrefill.current === prefill.key) return;
    usedPrefill.current = prefill.key;
    setCart((current) => {
      let next = [...current];
      for (const line of prefill.lines) {
        const existing = next.find((l) => l.product.productId === line.product.productId);
        if (existing) {
          next = next.map((l) => (l === existing ? { product: line.product, quantity: String(Math.round((Number(l.quantity || 0) + Number(line.quantity)) * 1000) / 1000) } : l));
        } else if (next.length < 100) {
          next.push({ product: line.product, quantity: String(Number(line.quantity)) });
        }
      }
      return next;
    });
    setClientReference(newReference());
    setAgainFrom({ from: prefill.from, unavailable: prefill.unavailable });
  }, [prefill]);

  const total = useMemo(() => cart.reduce((sum, l) => sum + (quantityOk(l.quantity) ? Number(l.quantity) * Number(l.product.price ?? 0) : 0), 0), [cart]);
  const minimum = Number(catalogue.minimumOrderValue ?? 0);
  const allQuantitiesOk = cart.every((l) => quantityOk(l.quantity));
  const belowMinimum = minimum > 0 && total < minimum;
  const dateOk = !requestedDate || (requestedDate >= todayIso() && requestedDate <= plusYear());
  const canPlace = catalogue.canOrder && cart.length > 0 && allQuantitiesOk && !belowMinimum && dateOk && !busy;
  const money = (value: number | null | undefined) => (value == null ? "—" : formatMoney(value, { currency: catalogue.currency }));
  const pages = Math.max(1, Math.ceil(catalogue.total / Math.max(1, catalogue.pageSize)));
  // Pictures column only when some product on the page has one
  const pictures = catalogue.products.some((p) => p.picture);

  const place = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<OrderView>(`${PORTAL_SALES}/orders`, {
        lines: cart.map((l) => ({ productId: l.product.productId, quantity: Number(l.quantity) })),
        reference: reference.trim() || null, notes: notes.trim() || null, requestedDate: requestedDate || null, clientReference,
      }, { quiet: true } as object);
      ToasterService.success(t("Order {number} sent", { number: data.orderNumber }), t("We'll confirm it shortly. You can follow it under My orders."));
      setCart([]);
      setReference("");
      setRequestedDate("");
      setNotes("");
      setClientReference(newReference());
      setAgainFrom(null);
      onPlaced(data);
    } catch (err) {
      ToasterService.error(t("The order could not be sent"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="min-w-0 space-y-4 lg:col-span-2">
        {(catalogue.note || !catalogue.canOrder) && (
          <div className={`${CARD} space-y-1 p-4 text-sm`}>
            {!catalogue.canOrder && catalogue.blockedReason && <p className="font-medium text-amber-700 dark:text-amber-400">{t(catalogue.blockedReason)}</p>}
            {catalogue.note && <p className="whitespace-pre-line text-slate-600 dark:text-gray-300">{catalogue.note}</p>}
          </div>
        )}
        {catalogue.offers.length > 0 && (
          <div className={`${CARD} space-y-2 p-4`}>
            <h2 className={`${CARD_TITLE} flex items-center gap-2`}><Gift className="h-4 w-4 text-cyan-600" /> {t("Offers for you")}</h2>
            <ul className="space-y-1 text-sm">
              {catalogue.offers.map((o) => (
                <li key={o.code} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium text-slate-800 dark:text-white">{o.name}</span>
                  <span className="text-slate-600 dark:text-gray-300">{o.summary}</span>
                  {o.validTo && <span className="text-xs text-slate-500">{t("until {date}", { date: formatDate(o.validTo) })}</span>}
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-500">{t("Offers are applied when we receive your order; free goods are added to it.")}</p>
          </div>
        )}

        <div className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3 dark:border-gray-800">
            <div className="relative min-w-[12rem] flex-1">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
              <input className={INPUT.replace("px-3", "pe-3 ps-9")} placeholder={t("Search by name, code or brand")} aria-label={t("Search products")} value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
            </div>
            {catalogue.categories.length > 1 && (
              <select className={`${SMALL} w-full sm:w-56`} aria-label={t("Category")} value={category} onChange={(e) => { setCategory(e.target.value); setPage(0); }}>
                <option value="">{t("All categories")}</option>
                {catalogue.categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                <th className={TH}>{t("Product")}</th>
                {catalogue.stockShown && <th className={`${TH} hidden sm:table-cell`}>{t("Stock")}</th>}
                <th className={`${TH} text-end`}>{t("Your price")}</th>
                <th className={TH}>{t("Quantity")}</th>
              </tr></thead>
              <tbody className={`divide-y divide-slate-100 dark:divide-gray-800 ${loading ? "opacity-60" : ""}`}>
                {catalogue.products.length > 0 && closeNote(catalogue) && (
                  <tr data-close-note><td colSpan={4} className="bg-amber-50 px-3 py-2 text-xs text-slate-600 dark:bg-amber-950/20 dark:text-gray-300">{closeNote(catalogue)}</td></tr>
                )}
                {catalogue.products.length === 0 && (
                  <tr><td colSpan={4} className="px-3 py-8 text-center text-sm text-slate-400">{t(search || category ? "No products match." : "No products to order yet.")}</td></tr>
                )}
                {catalogue.products.map((p) => (
                  <tr key={p.productId}>
                    <td className={`${TD} min-w-[9rem] sm:min-w-[11rem]`}>
                      <div className="flex items-start gap-2">
                        {pictures && <div className="hidden sm:block"><Thumb product={p} /></div>}
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-white">{p.name}</div>
                          {p.nameArabic && <div dir="rtl" lang="ar" className="w-fit text-sm text-slate-600 dark:text-gray-300">{p.nameArabic}</div>}
                          <div className="text-xs text-slate-500">{[p.code, p.brand].filter(Boolean).join(" · ")}</div>
                          {/* Phones: the stock label under the name, so the quantity fits on screen */}
                          {catalogue.stockShown && p.availability && <div className="mt-1 sm:hidden"><Stock product={p} /></div>}
                          {p.offers.length > 0 && <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-400"><Gift className="h-3 w-3" /> {t("Offer")}</div>}
                          {pictures && p.picture && <div className="mt-1 sm:hidden"><Thumb product={p} /></div>}
                        </div>
                      </div>
                    </td>
                    {catalogue.stockShown && <td className={`${TD} hidden sm:table-cell`}><Stock product={p} /></td>}
                    <td className={`${TD} whitespace-nowrap text-end`}>
                      {p.price == null ? <span className="text-xs text-slate-500">{t("Ask us for a price")}</span> : (
                        <><span className="font-medium">{money(p.price)}</span>{p.unit && <span className="text-xs text-slate-500"> / {p.unit}</span>}</>
                      )}
                    </td>
                    <td className={TD}>
                      {p.price != null && catalogue.canOrder && (
                        <div className="flex items-center gap-1">
                          <input className={`${SMALL} w-16 py-1.5 sm:w-20`} inputMode="decimal" placeholder="1" aria-label={t("Quantity of {product}", { product: p.name })}
                            value={quantities[p.productId] ?? ""} onChange={(e) => setQuantities({ ...quantities, [p.productId]: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter") add(p); }} />
                          <button type="button" className={ROW_ICON_BUTTON} title={t("Add to order")} aria-label={t("Add {product} to order", { product: p.name })} onClick={() => add(p)}>
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 p-3 text-sm text-slate-600 dark:border-gray-800 dark:text-gray-300">
              <button type="button" className={ROW_ICON_BUTTON} disabled={page === 0} aria-label={t("Previous page")} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></button>
              <span>{t("Page {page} of {pages}", { page: catalogue.page + 1, pages })}</span>
              <button type="button" className={ROW_ICON_BUTTON} disabled={page + 1 >= pages} aria-label={t("Next page")} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></button>
            </div>
          )}
        </div>
      </div>

      <div className={`${CARD} h-fit min-w-0 space-y-3 p-4 lg:sticky lg:top-4`}>
        <h2 className={`${CARD_TITLE} flex items-center gap-2`}><ShoppingCart className="h-4 w-4 text-cyan-600" /> {t("Your order")}</h2>
        {againFrom && (
          <div className="space-y-1 rounded-lg bg-cyan-50 p-2 text-xs text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-200">
            <p>{t("Products from order {number} are in your order, at today's prices. Check the quantities and send.", { number: againFrom.from })}</p>
            {againFrom.unavailable.length > 0 && <p className="text-amber-700 dark:text-amber-400">{t("Not available to order now: {products}", { products: againFrom.unavailable.join(", ") })}</p>}
          </div>
        )}
        {cart.length === 0 ? <p className="text-sm text-slate-500">{t("Add products from the list.")}</p> : (
          <ul className="divide-y divide-slate-100 dark:divide-gray-800">
            {cart.map((l) => (
              <li key={l.product.productId} className="space-y-1 py-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800 dark:text-white">{l.product.name}</span>
                  <button type="button" className={ROW_ICON_BUTTON} title={t("Remove")} aria-label={t("Remove {product}", { product: l.product.name })} onClick={() => remove(l.product.productId)}><Trash2 className="h-4 w-4" /></button>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" className={ROW_ICON_BUTTON} aria-label={t("One less")} onClick={() => step(l, -1)}><Minus className="h-3.5 w-3.5" /></button>
                  <input className={`${SMALL} w-20 py-1 text-center ${quantityOk(l.quantity) ? "" : "border-rose-400"}`} inputMode="decimal" aria-label={t("Quantity of {product}", { product: l.product.name })}
                    value={l.quantity} onChange={(e) => setLine(l.product.productId, e.target.value)} />
                  <button type="button" className={ROW_ICON_BUTTON} aria-label={t("One more")} onClick={() => step(l, 1)}><Plus className="h-3.5 w-3.5" /></button>
                  <span className="text-xs text-slate-500">{l.product.unit}</span>
                  <span className="ms-auto whitespace-nowrap text-sm text-slate-700 dark:text-gray-200">{quantityOk(l.quantity) ? money(Number(l.quantity) * Number(l.product.price ?? 0)) : "—"}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-baseline justify-between border-t border-slate-100 pt-2 dark:border-gray-800">
          <span className="text-xs font-semibold text-slate-500">{t("Before tax")}</span>
          <span className="text-lg font-semibold text-slate-900 dark:text-white">{money(total)}</span>
        </div>
        {minimum > 0 && <p className={`text-xs ${belowMinimum && cart.length > 0 ? "font-medium text-amber-700 dark:text-amber-400" : "text-slate-500"}`}>{t("The smallest order is {amount} before tax.", { amount: money(minimum) })}</p>}
        <div>
          <label className={LABEL} htmlFor="po-reference">{t("Your reference (optional)")}</label>
          <input id="po-reference" className={INPUT} maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} placeholder={t("e.g. your PO number")} />
        </div>
        <div>
          <label className={LABEL} htmlFor="po-date">{t("Wanted by (optional)")}</label>
          <input id="po-date" type="date" className={INPUT} min={todayIso()} max={plusYear()} value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="po-notes">{t("Notes for us (optional)")}</label>
          <textarea id="po-notes" className={INPUT} rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <button type="button" className={`${PRIMARY_BUTTON} w-full justify-center`} disabled={!canPlace} onClick={() => void place()}>
          {busy ? t("Sending…") : t("Send order")}
        </button>
        <p className="text-xs text-slate-500">{t("Prices are before tax. We confirm your order, with any offers and tax, before we deliver.")}</p>
      </div>
    </div>
  );
}

/** Goods sent on an order: dispatch, carrier, tracking number, what went, and who received it. */
function Deliveries({ order }: { order: OrderView }) {
  const [dispatches, setDispatches] = useState<DispatchView[] | null>(null);
  const [proofOf, setProofOf] = useState<number | null>(null);
  useEffect(() => {
    setDispatches(null);
    setProofOf(null);
    if (order.status === "DRAFT") { setDispatches([]); return; }
    let cancelled = false;
    axios.get<DispatchView[]>(`${PORTAL_SALES}/orders/${order.id}/dispatches`, { quiet: true } as object)
      .then((r) => !cancelled && setDispatches(Array.isArray(r.data) ? r.data : []))
      .catch(() => !cancelled && setDispatches([]));
    return () => { cancelled = true; };
  }, [order.id, order.status]);

  if (!dispatches || dispatches.length === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-white"><Truck className="h-4 w-4 text-cyan-600" /> {t("Deliveries")}</h3>
      <ul className="space-y-2">
        {dispatches.map((d) => (
          <li key={d.id} className="space-y-1 rounded-lg border border-slate-100 p-3 text-sm dark:border-gray-800">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-medium text-slate-800 dark:text-white">{d.dispatchNumber}{d.dispatchDate ? ` · ${formatDate(d.dispatchDate)}` : ""}</span>
              <button type="button" className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => setProofOf(proofOf === d.id ? null : d.id)}>
                {t(proofOf === d.id ? "Hide proof of delivery" : "Proof of delivery")}
              </button>
            </div>
            {(d.transporter || d.trackingNumber || d.vehicleNumber) && (
              <p className="text-slate-600 dark:text-gray-300">
                {[d.transporter && t("Carrier: {name}", { name: d.transporter }), d.trackingNumber && t("Tracking number: {number}", { number: d.trackingNumber }),
                  d.vehicleNumber && t("Vehicle: {number}", { number: d.vehicleNumber })].filter(Boolean).join(" · ")}
              </p>
            )}
            <p className="text-xs text-slate-500">
              {d.lines.map((l) => `${l.productName ?? l.productCode ?? ""} × ${formatNumber(l.quantity, 3)}${l.unit ? ` ${l.unit}` : ""}`).join(", ")}
            </p>
            {proofOf === d.id && (
              <ProofOfDelivery showEmpty className="pt-1" listUrl={`${PORTAL_SALES}/orders/${order.id}/dispatches/${d.id}/proofs`}
                fileUrl={(p, file) => `${PORTAL_SALES}/orders/${order.id}/dispatches/${d.id}/proofs/${p.id}/files/${file.id}`} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** My orders: what the customer ordered, here or through the company, and how far each has got. */
export function PortalMyOrders({ placed, onReorder }: { placed: OrderView | null; onReorder?: (again: Prefill) => void }) {
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [open, setOpen] = useState<OrderView | null>(null);
  const [cancelling, setCancelling] = useState<OrderView | null>(null);
  const [busy, setBusy] = useState(false);

  const orderAgain = async (order: OrderView) => {
    if (!onReorder) return;
    setBusy(true);
    try {
      const { data } = await axios.get<Reorder>(`${PORTAL_SALES}/orders/${order.id}/reorder`, { quiet: true } as object);
      if (data.lines.length === 0) {
        ToasterService.error(t("Nothing to order again"), t("None of the products on order {number} can be ordered now.", { number: order.orderNumber }));
        return;
      }
      setOpen(null);
      onReorder({ ...data, from: order.orderNumber, key: Date.now() });
    } catch (err) {
      ToasterService.error(t("The order could not be copied"), said(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(() => {
    axios.get<OrderView[]>(`${PORTAL_SALES}/orders`).then((r) => setOrders(r.data))
      .catch((err) => { setOrders([]); ToasterService.error(t("Your orders could not be loaded"), said(err, "Please try again.")); });
  }, []);
  useEffect(() => { load(); }, [load, placed]);

  const cancel = async (order: OrderView) => {
    setBusy(true);
    try {
      const { data } = await axios.post<OrderView>(`${PORTAL_SALES}/orders/${order.id}/cancel`, null, { quiet: true } as object);
      ToasterService.success(t("Order {number} cancelled", { number: data.orderNumber }));
      setOpen(open ? data : null);
      load();
    } catch (err) {
      ToasterService.error(t("The order could not be cancelled"), said(err, "Please try again."));
    } finally {
      setBusy(false);
      setCancelling(null);
    }
  };
  const money = (value: number | null | undefined, currency: string) => (value == null ? "—" : formatMoney(value, { currency }));

  return (
    <>
      <div className={`${CARD} overflow-x-auto`}>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{t("Order")}</th><th className={TH}>{t("Date")}</th><th className={TH}>{t("Your reference")}</th><th className={TH}>{t("Status")}</th>
            <th className={`${TH} text-end`}>{t("Total")}</th><th className={TH} aria-label={t("Actions")} />
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {orders === null && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{t("Loading...")}</td></tr>}
            {orders?.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{t("No orders yet.")}</td></tr>}
            {orders?.map((o) => (
              <tr key={o.id}>
                <td className={TD}>
                  <div className="font-medium">{o.orderNumber}</div>
                  <div className="text-xs text-slate-500">{t(o.placedHere ? "Sent from here" : "Taken by us")}</div>
                </td>
                <td className={`${TD} whitespace-nowrap`}>{formatDate(o.orderDate)}</td>
                <td className={TD}>{o.reference ?? "—"}</td>
                <td className={TD}><OrderStatus order={o} /></td>
                <td className={`${TD} whitespace-nowrap text-end`}>{money(o.total, o.currency)}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>
                  <button type="button" className={ROW_ICON_BUTTON} title={t("View")} aria-label={t("View order {number}", { number: o.orderNumber })} onClick={() => setOpen(o)}><Eye className="h-4 w-4" /></button>
                  {onReorder && o.lines.some((l) => !l.free) && <button type="button" className={ROW_ICON_BUTTON} disabled={busy} title={t("Order again")} aria-label={t("Order {number} again", { number: o.orderNumber })} onClick={() => void orderAgain(o)}><RotateCcw className="h-4 w-4" /></button>}
                  {o.cancellable && <button type="button" className={ROW_ICON_BUTTON} title={t("Cancel order")} aria-label={t("Cancel order {number}", { number: o.orderNumber })} onClick={() => setCancelling(o)}><X className="h-4 w-4" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div data-overlay data-overlay-dim className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => setOpen(null)}>
          <div data-overlay-panel role="dialog" aria-modal="true" aria-label={t("Order {number}", { number: open.orderNumber })} onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-t-2xl bg-white p-5 dark:bg-[#181818] sm:rounded-2xl">
            <DrawerHeader
              title={t("Order {number}", { number: open.orderNumber })}
              subtitle={<><span>{formatDate(open.orderDate)}{open.reference ? ` · ${open.reference}` : ""}</span><OrderStatus order={open} /></>}
              onClose={() => setOpen(null)}
            />
            {(open.requestedDate || open.notes) && (
              <div className="space-y-0.5 text-sm text-slate-600 dark:text-gray-300">
                {open.requestedDate && <p>{t("Wanted by {date}", { date: formatDate(open.requestedDate) })}</p>}
                {open.notes && <p className="whitespace-pre-line">{open.notes}</p>}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                  <th className={TH}>{t("Product")}</th><th className={`${TH} text-end`}>{t("Quantity")}</th><th className={`${TH} text-end`}>{t("Delivered")}</th>
                  <th className={`${TH} text-end`}>{t("Price")}</th><th className={`${TH} text-end`}>{t("Amount")}</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {open.lines.map((l, i) => (
                    <tr key={i}>
                      <td className={TD}>
                        <div className="font-medium">{l.productName}</div>
                        <div className="text-xs text-slate-500">{l.productCode}{l.free ? ` · ${t("Free with offer {code}", { code: l.schemeCode ?? "" })}` : ""}</div>
                      </td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{formatNumber(l.quantity, 3)} {l.unit ?? ""}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{l.delivered ? formatNumber(l.delivered, 3) : "—"}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{l.free ? t("Free") : money(l.unitPrice, open.currency)}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{money(l.lineTotal, open.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="ms-auto w-full max-w-xs space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">{t("Subtotal")}</dt><dd>{money(open.subTotal, open.currency)}</dd></div>
              {Number(open.discount) > 0 && <div className="flex justify-between"><dt className="text-slate-500">{t("Discount")}</dt><dd>−{money(open.discount, open.currency)}</dd></div>}
              <div className="flex justify-between"><dt className="text-slate-500">{t("Tax")}</dt><dd>{money(open.tax, open.currency)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>{t("Total")}</dt><dd>{money(open.total, open.currency)}</dd></div>
            </dl>
            <Deliveries order={open} />
            {open.status === "DRAFT" && <p className="text-xs text-slate-500">{t(open.creditHold ? "This order is over your credit limit. We'll confirm it once a payment arrives or we approve the credit." : "We'll confirm prices, offers and tax when we confirm the order.")}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {open.cancellable && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setCancelling(open)}><X className="h-4 w-4" /> {t("Cancel order")}</button>}
              {onReorder && open.lines.some((l) => !l.free) && (
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void orderAgain(open)}><RotateCcw className="h-4 w-4" /> {t("Order again")}</button>
              )}
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setOpen(null)}>{t("Close")}</button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog isOpen={cancelling != null} variant="danger" title={t("Cancel order {number}?", { number: cancelling?.orderNumber ?? "" })}
        message={t("We haven't confirmed it yet, so it can still be cancelled. This can't be undone; you can send a new order.")}
        confirmLabel={t("Cancel order")} cancelLabel={t("Keep it")} onConfirm={() => cancelling && void cancel(cancelling)} onCancel={() => setCancelling(null)} />
    </>
  );
}
