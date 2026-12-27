import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRightOnRectangleIcon, ChatBubbleLeftEllipsisIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_PLAIN, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
import { formatDate, formatMoney, todayIso } from "../../../company/format";
import { formatEnumLabel } from "../../Invoice/invoiceEnums";
import { t } from "../../../i18n/i18n";
import { NothingAtAll } from "../../../consent/ContactConsent";
import { addressesOf, useBlocked } from "../../../consent/consentApi";
import { addressText, customerCurrency, customerName, phoneDigits, repApi, RepCustomer, RepInvoice, repKey, RepOrderSummary, RepProduct, repRights, repTenant } from "./repApi";
import { readStored } from "../../../offline/sendOnce";
import RepCollect from "./RepCollect";
import RepOrder from "./RepOrder";
import { useTextMatch } from "../../../names/arabicNames";

const LIST_SIZE = 50;
// Neither may be sold to; money may still be taken
const NO_ORDERS = ["BLOCKED", "INACTIVE"];

/**
 * Rep Mode (backlog 9.1.3 step 3): a sales person's phone at the customer's. Find the customer, see what they owe, take
 * an order or a payment. Full screen, like Driver Mode; the address keeps where you are, so Back works.
 */
export default function RepMode() {
  const { access, user, logout } = useContext(AuthContext);
  const userId = String(user?.userId || user?.id || "");
  const tenant = repTenant(access);
  const rights = repRights(access);
  const [params, setParams] = useSearchParams();
  const customerId = Number(params.get("customer")) || null;
  const screen = params.get("do");
  const go = (customer: number | null, what?: "order" | "collect") =>
    setParams(customer ? { customer: String(customer), ...(what ? { do: what } : {}) } : {});

  const [customers, setCustomers] = useState<RepCustomer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [salesPersonId, setSalesPersonId] = useState<number | null>(null);
  const [everyone, setEveryone] = useState(false);
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<RepProduct[] | null>(null);
  const [productsFailed, setProductsFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      // Not being a sales person oneself only means there's no "my customers"
      const [list, mine] = await Promise.all([repApi.customers(), repApi.mySalesPerson(userId, access.employeeId).catch(() => null)]);
      setCustomers(list.sort((a, b) => customerName(a).localeCompare(customerName(b))));
      setSalesPersonId(mine);
    } catch {
      setFailed(true);
    }
  }, [userId, access.employeeId]);
  useEffect(() => { if (tenant) void load(); }, [load, tenant]);

  const loadProducts = useCallback(async () => {
    setProductsFailed(false);
    try {
      setProducts(await repApi.products());
    } catch {
      setProductsFailed(true);
    }
  }, []);
  useEffect(() => { if (screen === "order" && !products) void loadProducts(); }, [screen, products, loadProducts]);

  const customer = customers?.find((c) => c.id === customerId) ?? null;
  const mine = useMemo(() => (salesPersonId == null ? [] : (customers ?? []).filter((c) => c.salesPersonId === salesPersonId)), [customers, salesPersonId]);
  const pool = useMemo(() => (mine.length > 0 && !everyone ? mine : customers ?? []), [mine, everyone, customers]);
  const matches = useTextMatch(search);
  const found = useMemo(() => pool.filter((c) => matches(c.customerName, c.tradeName, c.customerCode, c.phone)), [pool, matches]);

  const ordering = screen === "order" && customer && rights.order && !NO_ORDERS.includes(customer.status ?? "");
  const collecting = screen === "collect" && customer && rights.collect;
  const title = ordering ? t("New order") : collecting ? t("Collect payment") : t("Rep Mode");

  return (
    <div className="sales-phone min-h-screen bg-slate-100 text-slate-800 dark:bg-gray-950 dark:text-gray-100">
      <PageMeta title={t("Rep Mode")} description="Orders and collections at the customer's" />
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white shadow">
        <div className="flex min-w-0 items-center gap-2">
          {customerId ? (
            <button type="button" onClick={() => go(ordering || collecting ? customerId : null)} className="rounded-lg p-1 hover:bg-white/10" aria-label={t("Back")}>
              <ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" />
            </button>
          ) : (
            <Link to="/" className="rounded-lg p-1 hover:bg-white/10" title={t("Back to myTrading")} aria-label={t("Back to myTrading")}>
              <ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" />
            </Link>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">{title}</p>
            <p className="truncate text-xs text-slate-300">{customer ? customerName(customer) : user?.fullName || user?.username}</p>
          </div>
        </div>
        {!customerId && (
          <button type="button" onClick={() => logout()} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white">
            <ArrowRightOnRectangleIcon className="h-4 w-4" /> {t("Sign out")}
          </button>
        )}
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-24">
        {!tenant ? (
          <Notice tone="slate">{t("Choose a company first.")}</Notice>
        ) : failed ? (
          <Notice tone="red">
            {t("The customers couldn't be read.")} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button>
          </Notice>
        ) : !customers ? (
          <div className={`${PHONE_CARD} text-center text-sm text-slate-500`}>{t("Loading…")}</div>
        ) : customerId && !customer ? (
          <Notice tone="amber">{t("This customer isn't in the list any more.")}</Notice>
        ) : ordering ? (
          productsFailed ? (
            <Notice tone="red">
              {t("The products couldn't be read.")} <button type="button" className="font-semibold underline" onClick={() => void loadProducts()}>{t("Try again")}</button>
            </Notice>
          ) : (
            <RepOrder key={customer.id} customer={customer} products={products} tenant={tenant} userId={userId} salesPersonId={salesPersonId} onClose={() => go(customer.id)} />
          )
        ) : collecting ? (
          <RepCollect key={customer.id} customer={customer} tenant={tenant} userId={userId}
            // What they owe has changed
            onClose={() => { go(customer.id); void load(); }} />
        ) : customer ? (
          <CustomerCard key={customer.id} customer={customer} tenant={tenant} userId={userId} rights={rights} onOrder={() => go(customer.id, "order")} onCollect={() => go(customer.id, "collect")} />
        ) : (
          <>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Name, code or phone")} aria-label={t("Find a customer")} className={PHONE_INPUT} autoComplete="off" />
            {mine.length > 0 && (
              <div className="grid grid-cols-2 gap-2 text-sm" role="group" aria-label={t("Which customers")}>
                {[false, true].map((all) => (
                  <button key={String(all)} type="button" aria-pressed={everyone === all} onClick={() => setEveryone(all)}
                    className={`rounded-xl px-3 py-2 font-medium ${everyone === all ? "bg-cyan-600 text-white" : "bg-white dark:bg-gray-900"}`}>
                    {all ? t("All customers") : t("My customers")}
                  </button>
                ))}
              </div>
            )}
            <ul className="space-y-2">
              {found.slice(0, LIST_SIZE).map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => go(c.id)} className={`${PHONE_CARD} flex w-full items-center gap-3 text-start`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{customerName(c)}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {[c.customerCode, c.phone].filter(Boolean).join(" · ")}
                        {readStored(repKey(tenant, userId, "order-sent", c.id)) || readStored(repKey(tenant, userId, "receipt-sent", c.id))
                          ? <span className="font-semibold text-amber-700"> · {t("not answered yet")}</span>
                          : readStored(repKey(tenant, userId, "order", c.id)) ? <span className="text-cyan-700"> · {t("order not sent")}</span> : null}
                      </span>
                    </span>
                    {Number(c.outstandingBalance) > 0 && <span className="shrink-0 text-sm font-medium">{formatMoney(c.outstandingBalance, { currency: c.currencyCode })}</span>}
                    <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400 rtl:rotate-180" />
                  </button>
                </li>
              ))}
            </ul>
            {found.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{t("No customers found.")}</p>}
            {found.length > LIST_SIZE && <p className="text-center text-xs text-slate-500">{t("{count} more: type to find them.", { count: found.length - LIST_SIZE })}</p>}
          </>
        )}
      </main>
    </div>
  );
}

function CustomerCard({ customer, tenant, userId, rights, onOrder, onCollect }: {
  customer: RepCustomer; tenant: string; userId: string; rights: ReturnType<typeof repRights>; onOrder: () => void; onCollect: () => void;
}) {
  const [invoices, setInvoices] = useState<RepInvoice[] | null | "failed">(null);
  const [orders, setOrders] = useState<RepOrderSummary[] | null | "failed">(null);
  useEffect(() => {
    let live = true;
    if (rights.invoices) repApi.openInvoices(customer.id).then((r) => live && setInvoices(r)).catch(() => live && setInvoices("failed"));
    repApi.orders(customer.id).then((r) => live && setOrders(r)).catch(() => live && setOrders("failed"));
    return () => { live = false; };
  }, [customer.id, rights.invoices]);

  const phone = phoneDigits(customer.phone);
  const nothing = useBlocked(addressesOf([], [customer.phone]), true);
  const address = addressText(customer);
  // The balance and limit are kept in the customer's currency
  const owed = Number(customer.outstandingBalance) || 0;
  const limit = customer.creditLimit == null ? null : Number(customer.creditLimit);
  const today = todayIso();
  const overdue = Array.isArray(invoices) ? invoices.filter((i) => i.dueDate && i.dueDate < today) : [];
  const blocked = NO_ORDERS.includes(customer.status ?? "");
  const link = "flex flex-col items-center gap-1 rounded-xl border border-slate-200 px-2 py-2.5 text-xs font-medium dark:border-gray-700";
  const orderSent = !!readStored(repKey(tenant, userId, "order-sent", customer.id));
  const receiptSent = !!readStored(repKey(tenant, userId, "receipt-sent", customer.id));

  return (
    <div className="space-y-4">
      <section className={PHONE_CARD}>
        <p className="text-lg font-semibold">{customerName(customer)}</p>
        <p className="text-xs text-slate-500">{[customer.customerCode, customer.paymentTerms].filter(Boolean).join(" · ")}</p>
        {address && <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{address}</p>}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {phone && <a className={link} href={`tel:${phone}`}><PhoneIcon className="h-5 w-5 text-cyan-600" />{t("Call")}{nothing("CALL", customer.phone) && <NothingAtAll calls />}</a>}
          {phone && nothing("WHATSAPP", customer.phone) && <span className={`${link} text-slate-400`}><ChatBubbleLeftEllipsisIcon className="h-5 w-5" />WhatsApp<NothingAtAll /></span>}
          {phone && !nothing("WHATSAPP", customer.phone) && <a className={link} href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><ChatBubbleLeftEllipsisIcon className="h-5 w-5 text-cyan-600" />WhatsApp</a>}
          {address && <a className={link} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer"><MapPinIcon className="h-5 w-5 text-cyan-600" />{t("Map")}</a>}
        </div>
      </section>

      {customer.figuresShown !== false && <section className={`${PHONE_CARD} grid grid-cols-2 gap-3 text-sm`}>
        <div><p className="text-xs text-slate-500">{t("Owes")}</p><p className="text-lg font-semibold">{formatMoney(owed, { currency: customer.currencyCode })}</p></div>
        <div>
          <p className="text-xs text-slate-500">{t("Available credit")}</p>
          <p className={`text-lg font-semibold ${limit != null && limit - owed <= 0 ? "text-rose-600" : ""}`}>{limit == null ? t("No limit") : formatMoney(Math.max(0, limit - owed), { currency: customer.currencyCode })}</p>
        </div>
        {overdue.length > 0 && <p className="col-span-2 font-medium text-rose-600">{t(overdue.length === 1 ? "{count} overdue invoice" : "{count} overdue invoices", { count: overdue.length })}</p>}
      </section>}

      {blocked && <Notice tone="red">{t("This customer is {status}: no new orders.", { status: t(formatEnumLabel(customer.status ?? "")) })}</Notice>}
      {customer.status === "CREDIT_HOLD" && <Notice tone="amber">{t("This customer is on credit hold.")}</Notice>}
      {(orderSent || receiptSent) && (
        <Notice tone="amber">{orderSent ? t("An order was sent and not answered yet. Open New order to send it again.") : t("A payment was sent and not answered yet. Open Collect payment to send it again.")}</Notice>
      )}

      <div className="grid grid-cols-2 gap-3">
        {rights.order && !blocked && <button type="button" className={PHONE_PRIMARY} onClick={onOrder}>{t("New order")}</button>}
        {rights.collect && <button type="button" className={rights.order && !blocked ? PHONE_PLAIN : PHONE_PRIMARY} onClick={onCollect}>{t("Collect payment")}</button>}
      </div>
      {!rights.order && !rights.collect && <Notice tone="slate">{t("Your role can look at customers here, but not take orders or payments.")}</Notice>}

      {rights.invoices && (
        <section className={PHONE_CARD}>
          <p className="text-sm font-semibold">{t("Open invoices")}</p>
          {invoices === null ? <p className="mt-1 text-sm text-slate-500">{t("Loading…")}</p>
            : invoices === "failed" ? <p className="mt-1 text-sm text-rose-600">{t("The open invoices couldn't be read.")}</p>
              : invoices.length === 0 ? <p className="mt-1 text-sm text-slate-500">{t("None")}</p>
                : (
                  <ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-gray-800">
                    {invoices.map((i) => (
                      <li key={i.id} className="flex justify-between gap-3 py-2">
                        <span><span className="block font-medium">{i.invoiceNumber}</span><span className={`block text-xs ${i.dueDate && i.dueDate < today ? "text-rose-600" : "text-slate-500"}`}>{t("Due")} {formatDate(i.dueDate)}</span></span>
                        <span>{formatMoney(i.balanceAmount, { currency: i.currencyCode || customerCurrency(customer) })}</span>
                      </li>
                    ))}
                  </ul>
                )}
        </section>
      )}

      <section className={PHONE_CARD}>
        <p className="text-sm font-semibold">{t("Last orders")}</p>
        {orders === null ? <p className="mt-1 text-sm text-slate-500">{t("Loading…")}</p>
          : orders === "failed" ? <p className="mt-1 text-sm text-rose-600">{t("The orders couldn't be read.")}</p>
            : orders.length === 0 ? <p className="mt-1 text-sm text-slate-500">{t("None")}</p>
              : (
                <ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-gray-800">
                  {orders.slice(0, 6).map((o) => (
                    <li key={o.id} className="flex justify-between gap-3 py-2">
                      <span>
                        <span className="block font-medium">{o.orderNumber}</span>
                        <span className="block text-xs text-slate-500">{formatDate(o.orderDate)} · {t(formatEnumLabel(o.status))}{o.creditHold && o.status === "DRAFT" ? ` · ${t("Credit hold")}` : ""}</span>
                      </span>
                      <span>{formatMoney(o.grandTotal, { currency: o.currencyCode || customerCurrency(customer) })}</span>
                    </li>
                  ))}
                </ul>
              )}
      </section>
    </div>
  );
}
