import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDownTrayIcon, ArrowRightOnRectangleIcon, ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_PLAIN } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
import { getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { formatDate, formatDateTime } from "../../../company/format";
import { fetchPending, fetchReceive, readReceivePack, ReceivePack, saveReceivePack } from "../../../offline/packs";
import { discardReceipt, Queued, retryReceipt, sendQueued, SentReceipt, useQueuedReceipts } from "../../../offline/outbox";
import { noAnswer, offlineOwner } from "../../../offline/store";
import { readStored, writeStored } from "../../../offline/sendOnce";
import { apiError } from "../../../utils/apiError";
import { t } from "../../../i18n/i18n";
import { usePwa } from "../../../pwa/pwa";
import ReceiveOrder from "./ReceiveOrder";
import { draftOf, leftOf, ReceiveDraft, receiveDraftKey } from "./receiveRules";
import { useTextMatch } from "../../../names/arabicNames";

const LIST_SIZE = 50;
const SEND_EVERY_MS = 30 * 1000;

/**
 * Receive Goods (backlog 9.1.3 step 4): goods received against purchase orders on the phone, with or without a
 * connection. A saved receipt waits on the device and is sent as soon as there's a connection (outbox.ts); it's saved
 * once even when an answer is lost. Full screen, like Driver Mode and Rep Mode.
 */
export default function ReceiveGoods() {
  const { access, user, logout } = useContext(AuthContext);
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const owner = offlineOwner(tenant, String(user?.userId || user?.id || ""));
  const canReceive = hasPermission(access, "PURCHASE:CREATE")
    && !pageDenied(access, "/purchase-service/goods-receipt-notes", "CREATE") && !pageDenied(access, "/purchase-service/receive", "CREATE");
  const { offline } = usePwa();
  const queued = useQueuedReceipts(tenant ? owner : null);
  const [params, setParams] = useSearchParams();
  const orderId = Number(params.get("order")) || null;

  const [data, setData] = useState<ReceivePack | null>(null);
  // Working from what was downloaded then
  const [from, setFrom] = useState<number | null>(null);
  const [packAt, setPackAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [sent, setSent] = useState<SentReceipt[]>([]);
  const [discarding, setDiscarding] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tenant) return;
    setProblem(null);
    const pack = await readReceivePack(owner);
    setPackAt(pack?.at ?? null);
    try {
      const fresh = await fetchReceive();
      setData(fresh);
      setFrom(null);
      // Asked to be ready before: kept up to date
      if (pack) setPackAt((await saveReceivePack(owner, fresh).catch(() => pack)).at);
    } catch (error) {
      if (!noAnswer(error)) {
        setProblem(apiError(error, t("The purchase orders couldn't be read.")));
      } else if (pack) {
        setData(pack.data);
        setFrom(pack.at);
      } else {
        setProblem(t("There's no connection, and the purchase orders weren't downloaded to this device. Connect and tap Get ready for offline before you receive without one."));
      }
    }
  }, [owner, tenant]);
  useEffect(() => void load(), [load]);

  // What waits is sent at once, when the connection is back, and now and then in between
  const waiting = queued.some((q) => !q.refused);
  const send = useCallback(async () => {
    const done = await sendQueued(owner);
    if (done.length) {
      setSent((all) => [...done, ...all].slice(0, 10));
      void load();
    }
  }, [owner, load]);
  useEffect(() => {
    if (!tenant || !waiting || offline) return;
    void send();
    const timer = window.setInterval(() => void send(), SEND_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [tenant, waiting, offline, send]);
  // Back in reach: the orders as they are now
  useEffect(() => { if (!offline && from != null) void load(); }, [offline, from, load]);

  const getReady = async () => {
    setDownloading(true);
    setNotice(null);
    try {
      const fresh = await fetchReceive();
      const pack = await saveReceivePack(owner, fresh);
      setData(fresh);
      setFrom(null);
      setPackAt(pack.at);
      setNotice({ tone: "green", text: t("Ready: {count} order(s) can be received without a connection for the next 7 days.", { count: fresh.orders.length }) });
    } catch (error) {
      setNotice({ tone: "red", text: noAnswer(error) ? t("There's no connection, so nothing could be downloaded") : t("This device couldn't keep the download (a private window, or no space left)") });
    } finally {
      setDownloading(false);
    }
  };

  const orders = useMemo(() => data?.orders ?? [], [data]);
  const listed = orders.find((o) => o.id === orderId) ?? null;
  // What's left on the open order, read again: the list can be behind what was received
  const [fresh, setFresh] = useState<{ orderId: number; pending: Record<number, number> } | null>(null);
  useEffect(() => {
    if (!orderId || from != null || !data) return;
    let cancelled = false;
    fetchPending(orderId).then((pending) => !cancelled && setFresh({ orderId, pending })).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [orderId, from, data]);
  const order = useMemo(() => listed && fresh?.orderId === listed.id && from == null
    ? { ...listed, lines: listed.lines.map((l) => (l.id in fresh.pending ? { ...l, pending: fresh.pending[l.id], onlyOrdered: false } : l)) }
    : listed, [listed, fresh, from]);
  const matches = useTextMatch(search);
  const found = useMemo(() => {
    const open = orders.filter((o) => o.lines.some((l) => leftOf(o, l, queued) > 0));
    return open.filter((o) => matches(`${o.poNumber} ${o.vendorName} ${o.lines.map((l) => `${l.productCode} ${l.productName}`).join(" ")}`));
  }, [orders, matches, queued]);

  const openAgain = async (entry: Queued) => {
    writeStored(receiveDraftKey(owner, entry.body.purchaseOrderId), draftOf(entry));
    await discardReceipt(entry);
    setParams({ order: String(entry.body.purchaseOrderId) });
  };
  const orderKnown = (entry: Queued) => orders.some((o) => o.id === entry.body.purchaseOrderId);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 dark:bg-gray-950 dark:text-gray-100">
      <PageMeta title={t("Receive Goods")} description="Receive purchase orders on the phone, with or without a connection" />
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white shadow">
        <div className="flex min-w-0 items-center gap-2">
          {orderId ? (
            <button type="button" onClick={() => setParams({})} className="rounded-lg p-1 hover:bg-white/10" aria-label={t("Back")}><ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" /></button>
          ) : (
            <Link to="/" className="rounded-lg p-1 hover:bg-white/10" title={t("Back to myTrading")} aria-label={t("Back to myTrading")}><ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" /></Link>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">{order ? order.poNumber : t("Receive Goods")}</p>
            <p className="truncate text-xs text-slate-300">{order ? order.vendorName : user?.fullName || user?.username}</p>
          </div>
        </div>
        {!orderId && (
          <button type="button" onClick={() => logout()} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white">
            <ArrowRightOnRectangleIcon className="h-4 w-4" /> {t("Sign out")}
          </button>
        )}
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-24">
        {!tenant ? <Notice tone="slate">{t("Choose a company first.")}</Notice>
          : !canReceive ? <Notice tone="slate">{t("Your role doesn't receive goods. Ask your administrator if it should.")}</Notice>
            : (
              <>
                {from != null && <Notice tone="amber">{t("There's no connection. You're working from what was downloaded {when}; receipts are sent when it's back.", { when: formatDateTime(new Date(from)) })}</Notice>}
                {from == null && offline && data && <Notice tone="amber">{t("You're offline. Receipts are kept on this device and sent when the connection is back.")}</Notice>}
                {problem && <Notice tone="red">{problem} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button></Notice>}

                {order && data ? (
                  <ReceiveOrder key={order.id} order={order} products={data.products} warehouses={data.warehouses} owner={owner} queued={queued}
                    onSaved={() => { setParams({}); window.scrollTo(0, 0); }} />
                ) : orderId && data ? (
                  <Notice tone="amber">{t("Nothing is left to receive on this order.")}</Notice>
                ) : (
                  <>
                    {sent.length > 0 && (
                      <Notice tone="green">
                        <ul>{sent.map((s) => <li key={s.receiptNumber}>{t("{number} saved for {order}", { number: s.receiptNumber, order: s.poNumber })}{s.stockPending ? ` · ${t("its stock is posted again from Goods Receipts")}` : ""}</li>)}</ul>
                      </Notice>
                    )}

                    {queued.length > 0 && (
                      <section aria-label={t("Not sent yet")}>
                        <h2 className="mb-2 px-1 text-sm font-semibold">{t("Not sent yet")} <span className="font-normal text-slate-500">· {queued.length}</span></h2>
                        <ul className="space-y-2">
                          {queued.map((q) => (
                            <li key={q.reference} className={PHONE_CARD} data-queued={q.poNumber}>
                              <p className="font-semibold">{q.poNumber} <span className="font-normal text-slate-500">{q.vendorName}</span></p>
                              <p className="text-xs text-slate-500">{formatDateTime(new Date(q.at))} · {t("{count} item(s) received", { count: q.body.items.length })}</p>
                              {q.refused ? (
                                <>
                                  <div className="mt-2"><Notice tone="red">{q.refused}</Notice></div>
                                  {discarding === q.reference ? (
                                    <div className="mt-2"><Notice tone="red">
                                      <p>{t("Discard this receipt? Nothing of it was saved.")}</p>
                                      <div className="mt-2 grid grid-cols-2 gap-2">
                                        <button type="button" className={PHONE_PLAIN} onClick={() => setDiscarding(null)}>{t("Keep it")}</button>
                                        <button type="button" className={PHONE_PLAIN} onClick={() => { setDiscarding(null); void discardReceipt(q); }}>{t("Discard it")}</button>
                                      </div>
                                    </Notice></div>
                                  ) : (
                                    <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                                      <button type="button" className={`${PHONE_PLAIN} !py-2 !text-sm`} onClick={() => void retryReceipt(q)}>{t("Send again")}</button>
                                      {orderKnown(q) && <button type="button" className={`${PHONE_PLAIN} !py-2 !text-sm`} onClick={() => void openAgain(q)}>{t("Change it")}</button>}
                                      <button type="button" className={`${PHONE_PLAIN} !py-2 !text-sm`} onClick={() => setDiscarding(q.reference)}>{t("Discard it")}</button>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">{q.tries > 0 ? t("Sent, but no answer came back. It's sent again by itself, and never saved twice.") : t("Waiting for a connection.")}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {data && (
                      <>
                        <div className="space-y-2">
                          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Order, vendor or product")} aria-label={t("Find an order")} className={PHONE_INPUT} autoComplete="off" />
                          {from == null && (
                            <button type="button" className={`${PHONE_PLAIN} !py-2.5 !text-sm`} disabled={downloading} onClick={() => void getReady()}>
                              <ArrowDownTrayIcon className="h-4 w-4" /> {downloading ? t("Downloading…") : t("Get ready for offline")}
                            </button>
                          )}
                          {from == null && packAt && <p className="px-1 text-xs text-slate-500">{t("Downloaded for offline {when}. Download it again just before you go out of reach.", { when: formatDateTime(new Date(packAt)) })}</p>}
                          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
                        </div>
                        <ul className="space-y-2">
                          {found.slice(0, LIST_SIZE).map((o) => (
                            <li key={o.id}>
                              <button type="button" onClick={() => setParams({ order: String(o.id) })} className={`${PHONE_CARD} flex w-full items-center gap-3 text-start`}>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-semibold">{o.poNumber} <span className="font-normal text-slate-500">{o.vendorName}</span></span>
                                  <span className="block truncate text-xs text-slate-500">
                                    {o.expected ? `${t("Expected")} ${formatDate(o.expected)} · ` : ""}{t("{count} item(s) to come", { count: o.lines.filter((l) => leftOf(o, l, queued) > 0).length })}
                                    {readStored<ReceiveDraft>(receiveDraftKey(owner, o.id)) ? <span className="text-cyan-700"> · {t("started")}</span> : null}
                                  </span>
                                </span>
                                <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400 rtl:rotate-180" />
                              </button>
                            </li>
                          ))}
                        </ul>
                        {found.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{t("No orders with goods to come.")}</p>}
                        {found.length > LIST_SIZE && <p className="text-center text-xs text-slate-500">{t("{count} more: type to find them.", { count: found.length - LIST_SIZE })}</p>}
                      </>
                    )}
                    {!data && !problem && <div className={`${PHONE_CARD} text-center text-sm text-slate-500`}>{t("Loading…")}</div>}
                  </>
                )}
              </>
            )}
      </main>
    </div>
  );
}
