import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { CheckCircleIcon, MinusIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { formatMoney, formatNumber, roundMoney, todayIso } from "../../../company/format";
import { CameraScanButton } from "../../../scan/CameraScan";
import { matchScan, useBarcodeScanner } from "../../../scan/scan";
import { pricingApi } from "../../../sales/pricingApi";
import { taxRateFromCode } from "../../Purchase/LineItemsEditor";
import { t } from "../../../i18n/i18n";
import { quickOrderSaved } from "../QuickOrder";
import { customerCurrency, customerName, QUIET, RepCustomer, repApi, repKey, RepProduct, SavedOrder } from "./repApi";
import { readStored, useSendOnce, writeStored } from "../../../offline/sendOnce";
import Unsure from "../../../offline/Unsure";
import DictateButton from "../../../voice/DictateButton";
import SayValueButton from "../../../voice/SayValueButton";
import { useTextMatch } from "../../../names/arabicNames";
import AmountTap from "../../../smartchecks/AmountTap";
import { MOST_CLOSE, amountFor, closeNote, useCloseProducts, type AmountOffer } from "../../../smartchecks/plainSearch";

interface Line { productId: number; unitCode: string | null; quantity: string }
interface Draft { lines: Line[]; remarks: string }
interface Price { unitPrice: number | null; source: string; priceListName: string | null }
interface OrderBody {
  customerId: number; orderDate: string; currencyCode: string; salesPersonId: number | null; salesChannelId: number | null; email: string | null;
  paymentTerms: string | null; remarks: string | null; items: unknown[];
}

/** Base units in one of the unit; none for the base unit. Trade schemes count in base units. */
const sizeOf = (product: RepProduct | undefined, unitCode: string | null) => {
  const factor = Number((product?.units ?? []).find((u) => u.unitCode === unitCode)?.factor);
  return factor > 0 ? factor : null;
};
const lineKey = (l: Line) => `${l.productId}|${l.unitCode ?? ""}`;
const PRICE_DELAY_MS = 350;

/**
 * A sales order taken at the customer's (Rep Mode). Prices are the customer's own, their list's or the catalogue's and
 * can't be typed here; the order is saved as a draft for the office to confirm, on credit hold when it goes over the
 * customer's credit. What's entered stays on the device until it's sent.
 */
export default function RepOrder({ customer, products, tenant, userId, salesPersonId, onClose }: {
  customer: RepCustomer; products: RepProduct[] | null; tenant: string; userId: string; salesPersonId: number | null; onClose: () => void;
}) {
  const currency = customerCurrency(customer);
  const draftKey = repKey(tenant, userId, "order", customer.id);
  const [draft, setDraftState] = useState<Draft>(() => readStored<Draft>(draftKey) ?? { lines: [], remarks: "" });
  const [search, setSearch] = useState("");
  const [notFound, setNotFound] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, Price>>({});
  // The lines the prices are for: until they match, the total isn't known and nothing can be sent
  const [pricedFor, setPricedFor] = useState("");
  const [priceFailed, setPriceFailed] = useState(false);
  const [priceTry, setPriceTry] = useState(0);
  const [schemes, setSchemes] = useState<{ code: string; name: string; effect: string }[]>([]);
  // How far over the credit; "some" when the amount isn't shown to this person
  const [over, setOver] = useState<number | "some" | null>(null);
  const [saved, setSaved] = useState<SavedOrder | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);

  const setDraft = useCallback((change: (d: Draft) => Draft) => setDraftState((d) => change(d)), []);
  useEffect(() => {
    writeStored(draftKey, draft.lines.length || draft.remarks ? draft : null);
  }, [draft, draftKey]);

  const post = useCallback(async (body: OrderBody & { clientReference: string }) =>
    (await axios.post<SavedOrder>("/v1/api/sales/sales-orders", body, { params: { tenantId: tenant }, ...QUIET })).data, [tenant]);
  const sender = useSendOnce<OrderBody, SavedOrder>(repKey(tenant, userId, "order-sent", customer.id), post);

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);
  const unitsOf = (p?: RepProduct) => p?.units ?? [];

  /* ---- Adding items ---- */
  const add = useCallback((product: RepProduct, unitCode: string | null) => {
    setSearch("");
    setNotFound(null);
    setDraft((d) => {
      const at = d.lines.findIndex((l) => l.productId === product.id && l.unitCode === unitCode);
      const lines = at >= 0
        ? d.lines.map((l, i) => (i === at ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l))
        : [...d.lines, { productId: product.id, unitCode, quantity: "1" }];
      return { ...d, lines };
    });
  }, [setDraft]);
  // Chosen from the list: in the unit it's usually sold in; scanned: in the unit whose barcode it was
  const choose = (product: RepProduct) =>
    add(product, unitsOf(product).some((u) => u.unitCode === product.salesUnit) ? product.salesUnit ?? null : null);
  const scan = useCallback((code: string) => {
    const found = matchScan(products ?? [], code);
    if (found) add(found.product, found.unitCode);
    else setNotFound(code);
  }, [products, add]);
  const snapshot = useCallback(() => {
    const before = draft;
    return () => setDraftState(before);
  }, [draft]);
  useBarcodeScanner(scan, !!products && !saved && !sender.unsure, snapshot);

  const finds = useTextMatch(search);
  const matches = useMemo(() => {
    if (!search.trim()) return [];
    return (products ?? []).filter((p) => finds(p.productCode, p.productName, p.barcode)).slice(0, 8);
  }, [search, finds, products]);

  // Found by the words in another order or spelling (smart check portal.product-search): Enter never adds one of these
  const found = useCloseProducts(products ? search : "", matches.length, customer.id);
  const close = useMemo(() => found.ids.map((id) => byId.get(Number(id))).filter((p): p is RepProduct => !!p && !matches.includes(p)).slice(0, MOST_CLOSE), [found, byId, matches]);
  const [offer, setOffer] = useState<(AmountOffer & { productId: number }) | null>(null);
  const chooseClose = (product: RepProduct) => {
    // Not for one that was on the order already: it gets one more
    const typed = draft.lines.some((l) => l.productId === product.id) ? null : amountFor(product, found.amounts);
    setOffer(typed && { ...typed, productId: product.id });
    choose(product);
  };
  /** The amount typed with the product of this line, until its quantity is changed. */
  const offerFor = (l: Line) => {
    const unit = l.unitCode ?? byId.get(l.productId)?.uom;
    return offer && offer.productId === l.productId && Number(l.quantity) === 1 && !(offer.quantity === 1 && offer.unit === unit) ? offer : null;
  };

  const setLine = (key: string, patch: Partial<Line>) => setDraft((d) => {
    const changed = d.lines.map((l) => (lineKey(l) === key ? { ...l, ...patch } : l));
    // A unit changed to one the product is already on the order in: one line
    const merged: Line[] = [];
    for (const l of changed) {
      const same = merged.find((m) => lineKey(m) === lineKey(l));
      if (same) same.quantity = String((Number(same.quantity) || 0) + (Number(l.quantity) || 0));
      else merged.push({ ...l });
    }
    return { ...d, lines: merged };
  });
  const step = (line: Line, by: number) => setLine(lineKey(line), { quantity: String(Math.max(0, (Number(line.quantity) || 0) + by)) });
  const remove = (key: string) => setDraft((d) => ({ ...d, lines: d.lines.filter((l) => lineKey(l) !== key) }));

  /* ---- Prices, schemes and credit, a moment after typing ---- */
  // A product that left the catalogue since the draft was kept can't be sold
  const gone = products ? draft.lines.filter((l) => !byId.has(l.productId)) : [];
  const lines = draft.lines.filter((l) => byId.has(l.productId));
  const wanted = JSON.stringify(lines.map((l) => [l.productId, l.unitCode, Number(l.quantity) || 0]));
  const amounts = (l: Line) => {
    const price = prices[lineKey(l)]?.unitPrice;
    const rate = taxRateFromCode(byId.get(l.productId)?.taxCode) ?? 0;
    const taxable = roundMoney((Number(l.quantity) || 0) * (price ?? 0), currency);
    const tax = roundMoney((taxable * rate) / 100, currency);
    return { price: price ?? null, rate, taxable, tax, total: roundMoney(taxable + tax, currency) };
  };
  const total = roundMoney(lines.reduce((sum, l) => sum + amounts(l).total, 0), currency);

  useEffect(() => {
    const asked = JSON.parse(wanted) as [number, string | null, number][];
    if (!products || asked.length === 0) {
      setPrices({});
      setPricedFor(wanted);
      setPriceFailed(false);
      setSchemes([]);
      setOver(null);
      return;
    }
    let live = true;
    const timer = window.setTimeout(async () => {
      try {
        const found = await pricingApi.prices(customer.id, currency, todayIso(),
          asked.map(([productId, unitCode, quantity]) => ({ productId, unitCode, quantity: quantity || 1 })));
        if (!live) return;
        const next: Record<string, Price> = {};
        asked.forEach(([productId, unitCode], i) => {
          const p = found[i];
          next[`${productId}|${unitCode ?? ""}`] = {
            unitPrice: p?.unitPrice == null ? null : Math.round(Number(p.unitPrice) * 10000) / 10000,
            source: p?.source ?? "CATALOGUE", priceListName: p?.priceListName ?? null,
          };
        });
        setPrices(next);
        setPricedFor(wanted);
        setPriceFailed(false);
        const items = asked.map(([productId, unitCode, quantity]) => ({
          itemType: "PRODUCT", productId, quantity, unitCode, unitFactor: sizeOf(byId.get(productId), unitCode), uom: unitCode, unitPrice: next[`${productId}|${unitCode ?? ""}`].unitPrice,
          taxRate: taxRateFromCode(byId.get(productId)?.taxCode) ?? 0,
        }));
        // Neither is needed to send the order: the server applies schemes and checks the credit again
        repApi.schemes(customer.id, currency, todayIso(), items).then((s) => live && setSchemes(s)).catch(() => live && setSchemes([]));
        const value = items.reduce((sum, i) => {
          const taxable = roundMoney(i.quantity * Number(i.unitPrice ?? 0), currency);
          return sum + taxable + roundMoney((taxable * i.taxRate) / 100, currency);
        }, 0);
        repApi.availableCredit(tenant, customer.id, roundMoney(value, currency), currency)
          .then((c) => live && setOver(c.sufficient ? null : c.availableCredit != null ? roundMoney(value - Number(c.availableCredit), currency) : "some"))
          .catch(() => live && setOver(null));
      } catch {
        if (live) setPriceFailed(true);
      }
    }, PRICE_DELAY_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, products, customer.id, currency, tenant, priceTry]);

  const priced = pricedFor === wanted;
  const problem = lines.length === 0 ? null
    : lines.some((l) => !(Number(l.quantity) > 0)) ? t("Every item needs a quantity.")
      : priced && lines.some((l) => amounts(l).price == null) ? t("An item has no price. Remove it or ask the office to price it.")
        : null;
  const ready = !!products && lines.length > 0 && gone.length === 0 && priced && !priceFailed && !problem && !sender.busy;

  const finish = (order: SavedOrder | null) => {
    if (!order) return;
    setDraftState({ lines: [], remarks: "" });
    setSaved(order);
    window.scrollTo(0, 0);
  };
  const save = async () => {
    if (!ready) return;
    finish(await sender.submit({
      customerId: customer.id, orderDate: todayIso(), currencyCode: currency,
      salesPersonId: salesPersonId ?? customer.salesPersonId ?? null, salesChannelId: customer.salesChannelId ?? null,
      email: customer.email || null, paymentTerms: customer.paymentTerms || null, remarks: draft.remarks.trim() || null,
      items: lines.map((l) => {
        const product = byId.get(l.productId)!;
        const a = amounts(l);
        return {
          itemType: "PRODUCT", productId: product.id, productCode: product.productCode, productName: product.productName,
          uom: l.unitCode ?? product.uom ?? null, unitCode: l.unitCode, unitFactor: sizeOf(product, l.unitCode), quantity: Number(l.quantity), unitPrice: a.price,
          taxRate: a.rate, taxCode: product.taxCode || null,
        };
      }),
    }));
  };

  /* ---- Screens ---- */
  if (saved) {
    return (
      <div className="space-y-4">
        <div className={`${PHONE_CARD} text-center`}>
          <CheckCircleIcon className="mx-auto h-12 w-12 text-emerald-500" />
          <p className="mt-2 text-lg font-semibold">{saved.orderNumber}</p>
          <p className="text-sm text-slate-600 dark:text-gray-300">{saved.quickOrder?.outcome === "DONE"
            ? quickOrderSaved(customerName(customer))
            : t("Order saved for {customer}. The office confirms it.", { customer: customerName(customer) })}</p>
          <p className="mt-2 text-2xl font-bold">{formatMoney(saved.grandTotal, { currency: saved.currencyCode || currency })}</p>
        </div>
        {saved.creditHold && (
          <Notice tone="amber">{saved.creditShortfall == null
            ? t("It is over the customer's available credit: it waits on credit hold until someone with approval rights releases it.")
            : t("It is {amount} over the customer's available credit: it waits on credit hold until someone with approval rights releases it.",
              { amount: formatMoney(saved.creditShortfall, { currency: saved.currencyCode || currency }) })}</Notice>
        )}
        <ul className={`${PHONE_CARD} space-y-1 text-sm`}>
          {saved.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span>{i.productName} × {formatNumber(i.quantity, 3)}{i.unitCode ? ` ${i.unitCode}` : ""}{i.schemeCode ? ` · ${i.schemeCode}` : ""}</span>
              <span className="shrink-0">{formatMoney(i.lineTotal, { currency: saved.currencyCode || currency })}</span>
            </li>
          ))}
        </ul>
        <button type="button" className={PHONE_PRIMARY} onClick={onClose}>{t("Done")}</button>
      </div>
    );
  }
  if (sender.unsure) {
    return (
      <Unsure what={t("Order for {customer}", { customer: customerName(customer) })} problem={sender.problem} busy={sender.busy}
        check={t("It may have been saved. Look at this customer's orders first; discard it only if it's there or no longer wanted.")}
        onRetry={async () => finish(await sender.retry())}
        // What was sent, whichever it was, is no longer the draft
        onForget={() => { sender.forget(); setDraftState({ lines: [], remarks: "" }); }} />
    );
  }

  return (
    <div className="space-y-4 pb-32">
      <div className={PHONE_CARD}>
        <label className={PHONE_LABEL} htmlFor="rep-search">{t("Scan or type a barcode, code or name")}</label>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input id="rep-search" ref={searchBox} value={search} autoComplete="off" className={PHONE_INPUT} disabled={!products}
            onChange={(e) => { setSearch(e.target.value); setNotFound(null); }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const found = matchScan(products ?? [], search);
              if (found) add(found.product, found.unitCode);
              else if (matches.length === 1) choose(matches[0]);
              else if (search.trim() && matches.length === 0 && close.length === 0) setNotFound(search.trim());
            }} />
          <CameraScanButton onScan={scan} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-medium dark:border-gray-700" />
        </div>
        {!products && <p className="mt-2 text-sm text-slate-500">{t("Loading…")}</p>}
        {notFound && <div className="mt-2"><Notice tone="red">{t("No product with the code {code}.", { code: notFound })}</Notice></div>}
        {matches.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
            {matches.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => choose(p)} className="flex w-full items-center justify-between gap-3 py-2.5 text-start">
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{p.productName}</span><span className="block text-xs text-slate-500">{p.productCode}</span></span>
                  <PlusIcon className="h-5 w-5 shrink-0 text-cyan-600" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {close.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-semibold text-slate-500">{t("Also close")}</p>
            <ul className="divide-y divide-slate-100 dark:divide-gray-800">
              {close.map((p) => (
                <li key={p.id} data-close-product>
                  <button type="button" onClick={() => chooseClose(p)} className="flex w-full items-center justify-between gap-3 py-2.5 text-start">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{p.productName}</span>
                      <span className="block text-xs text-slate-500">{p.productCode}</span>
                      {found.learned.includes(String(p.id)) && <span data-learned className="block text-xs text-slate-500">{t("Chosen for these words before")}</span>}
                    </span>
                    <PlusIcon className="h-5 w-5 shrink-0 text-cyan-600" />
                  </button>
                </li>
              ))}
            </ul>
            {closeNote(found) && <p data-close-note className="mt-1 text-xs text-slate-500">{closeNote(found)}</p>}
          </div>
        )}
      </div>

      {gone.length > 0 && (
        <Notice tone="amber">
          {t("{count} item(s) kept from before are no longer in the catalogue.", { count: gone.length })}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setDraft((d) => ({ ...d, lines: d.lines.filter((l) => byId.has(l.productId)) }))}>{t("Remove them")}</button>
        </Notice>
      )}

      {lines.map((l) => {
        const product = byId.get(l.productId)!;
        const a = amounts(l);
        const price = prices[lineKey(l)];
        return (
          <div key={lineKey(l)} className={PHONE_CARD} data-line={lineKey(l)}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{product.productName}</p>
                <p className="text-xs text-slate-500">
                  {product.productCode}
                  {price?.source === "PRICE_LIST" && price.priceListName ? ` · ${price.priceListName}` : price?.source === "CUSTOMER" ? ` · ${t("Customer's price")}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => remove(lineKey(l))} aria-label={t("Remove")} className="rounded-lg p-1 text-slate-400 hover:text-rose-600"><TrashIcon className="h-5 w-5" /></button>
            </div>
            {offerFor(l) && (
              <div className="mt-3">
                <AmountTap big offer={offerFor(l)!} onUse={() => {
                  setLine(lineKey(l), { quantity: String(offer!.quantity), unitCode: offer!.unit === product.uom ? null : offer!.unit });
                  setOffer(null);
                }} />
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" aria-label={t("One less")} onClick={() => step(l, -1)} className="rounded-xl border border-slate-300 p-2.5 dark:border-gray-700"><MinusIcon className="h-5 w-5" /></button>
              <input type="number" inputMode="decimal" min={0} step="any" aria-label={t("Quantity")} value={l.quantity} onChange={(e) => setLine(lineKey(l), { quantity: e.target.value })}
                className="w-20 rounded-xl border border-slate-300 px-2 py-2.5 text-center text-base dark:border-gray-700 dark:bg-gray-800" />
              <button type="button" aria-label={t("One more")} onClick={() => step(l, 1)} className="rounded-xl border border-slate-300 p-2.5 dark:border-gray-700"><PlusIcon className="h-5 w-5" /></button>
              {unitsOf(product).length > 0 ? (
                <select aria-label={t("Unit")} value={l.unitCode ?? ""} onChange={(e) => setLine(lineKey(l), { unitCode: e.target.value || null })}
                  className="rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-base dark:border-gray-700 dark:bg-gray-800">
                  <option value="">{product.uom}</option>
                  {unitsOf(product).map((u) => <option key={u.unitCode} value={u.unitCode}>{u.unitCode} ({formatNumber(u.factor, 4)})</option>)}
                </select>
              ) : <span className="text-sm text-slate-500">{product.uom}</span>}
              <SayValueButton kind="number" label={`${t("Quantity")}, ${product.productName}`} value={l.quantity} onValue={(quantity) => setLine(lineKey(l), { quantity })} />
              <span className="ms-auto text-end text-sm">
                <span className="block text-slate-500">{a.price == null ? "—" : formatMoney(a.price, { currency })}</span>
                <span className="block font-semibold">{priced && a.price != null ? formatMoney(a.total, { currency }) : "…"}</span>
              </span>
            </div>
          </div>
        );
      })}

      {schemes.length > 0 && priced && (
        <Notice tone="green">
          <p className="font-semibold">{t("Trade schemes on save:")}</p>
          <ul>{schemes.map((s, i) => <li key={i}>{s.name}: {s.effect}</li>)}</ul>
        </Notice>
      )}
      {over != null && (over === "some" || over > 0) && priced && (
        <Notice tone="amber">{over === "some"
          ? t("This is over the customer's available credit. It will be saved on credit hold until someone with approval rights releases it.")
          : t("This is {amount} over the customer's available credit. It will be saved on credit hold until someone with approval rights releases it.", { amount: formatMoney(over, { currency }) })}</Notice>
      )}
      {priceFailed && (
        <Notice tone="red">
          {t("The prices couldn't be read, so the order can't be sent yet.")}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setPriceTry((n) => n + 1)}>{t("Try again")}</button>
        </Notice>
      )}
      {problem && <Notice tone="red">{problem}</Notice>}
      {sender.problem && <Notice tone="red">{sender.problem}</Notice>}

      {lines.length > 0 && (
        <div className={PHONE_CARD}>
          <label className={PHONE_LABEL} htmlFor="rep-remarks">{t("Customer's order number or a note (optional)")}</label>
          <textarea id="rep-remarks" rows={2} maxLength={250} value={draft.remarks} onChange={(e) => setDraft((d) => ({ ...d, remarks: e.target.value }))} className={PHONE_INPUT} />
          <DictateButton className="mt-2" value={draft.remarks} maxLength={250} onChange={(remarks) => setDraft((d) => ({ ...d, remarks }))} />
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">{t("Total with tax")}</p>
            <p className="truncate text-lg font-bold">{priced ? formatMoney(total, { currency }) : "…"}</p>
          </div>
          <button type="button" className={`${PHONE_PLAIN} !w-auto`} onClick={onClose}>{t("Later")}</button>
          <button type="button" className={`${PHONE_PRIMARY} !w-auto px-5`} disabled={!ready} onClick={save}>{sender.busy ? t("Sending…") : t("Send order")}</button>
        </div>
      </div>
    </div>
  );
}
