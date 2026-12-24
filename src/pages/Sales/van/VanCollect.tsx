import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowDownTrayIcon, ChevronLeftIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
import { getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { formatDateTime, formatMoney } from "../../../company/format";
import { noAnswer, offlineOwner } from "../../../offline/store";
import { newReference, readStored, writeStored } from "../../../offline/sendOnce";
import {
  collectPackTooOld, CollectMethod, discardCollection, fetchVanPack, owedNow, QueuedCollection, queueCollection, readVanPack, retryCollection,
  saveVanPack, sendQueuedCollections, SentCollection, useQueuedCollections, VanPack,
} from "../../../offline/vanCollect";
import { apiError } from "../../../utils/apiError";
import { language, t } from "../../../i18n/i18n";
import { usePwa } from "../../../pwa/pwa";
import DictateButton from "../../../voice/DictateButton";
import SayValueButton from "../../../voice/SayValueButton";
import { useTextMatch } from "../../../names/arabicNames";

const SEND_EVERY_MS = 30 * 1000;
const FOUND_SIZE = 8;

// This page's own Arabic (the shared dictionary holds only the menu name)
const COLLECT_AR: Record<string, string> = {
  "It couldn't be loaded.": "تعذّر التحميل.",
  "Van Collect": "تحصيل الشاحنة",
  "Van": "الشاحنة",
  "Choose your van": "اختر شاحنتك",
  "Customer name, code or phone": "اسم العميل أو رمزه أو هاتفه",
  "Owes {amount}": "عليه {amount}",
  "Credit limit {amount}": "حد الائتمان {amount}",
  "{customer} owes nothing on open invoices.": "لا توجد مستحقات على {customer} في الفواتير المفتوحة.",
  "Invoice": "الفاتورة",
  "Oldest first": "الأقدم أولًا",
  "Amount": "المبلغ",
  "Cash": "نقدًا",
  "Cheque": "شيك",
  "Card": "بطاقة",
  "Cheque number": "رقم الشيك",
  "Cheque date": "تاريخ الشيك",
  "Bank": "البنك",
  "Note (optional)": "ملاحظة (اختياري)",
  "Collect": "تحصيل",
  "Enter the amount collected.": "أدخل المبلغ المحصّل.",
  "Enter the cheque number.": "أدخل رقم الشيك.",
  "Choose the customer who paid.": "اختر العميل الذي دفع.",
  "More than the phone shows owed. It is kept; finance checks it when it arrives and the office sees it if it doesn't fit.":
    "أكثر من المستحق الظاهر على الهاتف. سيُحفظ، وتراجعه المالية عند وصوله ويراه المكتب إن لم يطابق.",
  "Saved on this phone. It is sent as soon as there is a connection.": "حُفظ على هذا الهاتف. يُرسل فور توفر الاتصال.",
  "{number} saved: {title}": "حُفظ {number}: {title}",
  "receipt {number}": "إيصال {number}",
  "finance hasn't taken it yet; the office sees it": "لم تستلمه المالية بعد؛ ويراه المكتب",
  "Discard this collection? Only do so if the money was given back.": "هل تريد تجاهل هذا التحصيل؟ لا تفعل ذلك إلا إذا أُعيد المال.",
  "Your role doesn't collect payments. Ask your administrator if it should.": "دورك لا يسمح بالتحصيل. اسأل المسؤول إن كان ينبغي ذلك.",
  "No van is set up yet. An administrator sets vans up on Van Sales.": "لم تُعدّ أي شاحنة بعد. يُعدّها المسؤول من مبيعات الشاحنات.",
  "Ready: this van's customers can be collected from without a connection for the next 3 days.":
    "جاهز: يمكن التحصيل من عملاء هذه الشاحنة دون اتصال خلال الأيام الثلاثة القادمة.",
  "There's no connection, and this van wasn't downloaded to this device. Connect and tap Get ready for offline first.":
    "لا يوجد اتصال، ولم تُنزّل هذه الشاحنة على هذا الجهاز. اتصل وانقر «جهّز للعمل دون اتصال» أولًا.",
  "There's no connection. You're working from what was downloaded {when}; collections are sent when it's back.":
    "لا يوجد اتصال. أنت تعمل مما نُزّل {when}؛ وتُرسل التحصيلات عند عودته.",
  "The data on this phone was downloaded {when}, more than 3 days ago. Connect and download it again before collecting.":
    "نُزّلت البيانات على هذا الهاتف {when}، قبل أكثر من 3 أيام. اتصل ونزّلها مجددًا قبل التحصيل.",
  "The van's shift isn't open. Open it on the till before going out; a collection that arrives with it closed joins its last shift.":
    "وردية الشاحنة غير مفتوحة. افتحها من نقطة البيع قبل الخروج؛ والتحصيل الذي يصل وهي مغلقة يُضاف إلى آخر وردية.",
  "Only the first 500 customers are on the phone.": "يظهر على الهاتف أول 500 عميل فقط.",
  "None of the customers are this van's sales person's, so everyone is here.": "لا يوجد عملاء لمندوب هذه الشاحنة، لذا يظهر الجميع.",
  "To sell, open the van's till: it works without a connection too.": "للبيع افتح نقطة بيع الشاحنة: تعمل دون اتصال أيضًا.",
  "Open the till": "افتح نقطة البيع",
};
const ct = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? COLLECT_AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

interface VanRow { id: number; code: string; name: string; active?: boolean | null }
const money = (currency: string, n: number) => formatMoney(n, currency);
const METHODS: [CollectMethod, string][] = [["CASH", "Cash"], ["CHEQUE", "Cheque"], ["CARD", "Card"]];

/**
 * Van Collect (backlog 10.15 LEAD-13 step 3): money a van's rep takes from customers on the road, with or without a
 * connection. The van's customers and what they owe are downloaded first; each collection waits on the phone and is
 * sent as soon as there's a connection (vanCollect.ts), taken once. Selling is the van's till, which works offline too.
 */
export default function VanCollect() {
  const { access, user } = useContext(AuthContext);
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const owner = offlineOwner(tenant, String(user?.userId || user?.id || ""));
  const canCollect = hasPermission(access, "SALES:CREATE") && !pageDenied(access, "/van-collect", "CREATE");
  const { offline } = usePwa();
  const queued = useQueuedCollections(tenant ? owner : null);
  const vanKey = `van-collect:${owner}:van`;

  const [vans, setVans] = useState<VanRow[] | null>(null);
  const [vanId, setVanId] = useState<number | null>(() => readStored<number>(vanKey));
  const [pack, setPack] = useState<VanPack | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [packAt, setPackAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<CollectMethod>("CASH");
  const [cheque, setCheque] = useState({ number: "", date: "", bank: "" });
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<{ tone: "green" | "red" | "amber"; text: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sent, setSent] = useState<SentCollection[]>([]);
  const [discarding, setDiscarding] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant || !canCollect) return;
    axios.get<VanRow[]>("/v1/api/sales/vans", { quiet: true } as object)
      .then((r) => setVans((Array.isArray(r.data) ? r.data : []).filter((v) => v.active !== false)))
      .catch(() => setVans(null));
  }, [tenant, canCollect]);

  const load = useCallback(async () => {
    if (!tenant || !vanId) return;
    setProblem(null);
    const saved = await readVanPack(owner, vanId);
    setPackAt(saved?.at ?? null);
    try {
      const fresh = await fetchVanPack(vanId);
      setPack(fresh);
      setFrom(null);
      // Asked to be ready before: kept up to date
      if (saved) setPackAt((await saveVanPack(owner, fresh).catch(() => saved)).at);
    } catch (error) {
      if (!noAnswer(error)) {
        setProblem(apiError(error, ct("It couldn't be loaded.")));
      } else if (saved) {
        setPack(saved.data);
        setFrom(saved.at);
      } else {
        setProblem(ct("There's no connection, and this van wasn't downloaded to this device. Connect and tap Get ready for offline first."));
      }
    }
  }, [owner, tenant, vanId]);
  useEffect(() => void load(), [load]);

  const waiting = queued.some((q) => !q.refused);
  const send = useCallback(async () => {
    const done = await sendQueuedCollections(owner);
    if (done.length) setSent((all) => [...done, ...all].slice(0, 10));
  }, [owner]);
  useEffect(() => {
    if (!tenant || !waiting || offline) return;
    void send();
    const timer = window.setInterval(() => void send(), SEND_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [tenant, waiting, offline, send]);
  useEffect(() => { if (!offline && from != null) void load(); }, [offline, from, load]);

  const getReady = async () => {
    if (!vanId) return;
    setDownloading(true);
    setNotice(null);
    try {
      const fresh = await fetchVanPack(vanId);
      const saved = await saveVanPack(owner, fresh);
      setPack(fresh);
      setFrom(null);
      setPackAt(saved.at);
      setNotice({ tone: "green", text: ct("Ready: this van's customers can be collected from without a connection for the next 3 days.") });
    } catch (error) {
      setNotice({ tone: "red", text: noAnswer(error) ? t("There's no connection, so nothing could be downloaded") : t("This device couldn't keep the download (a private window, or no space left)") });
    } finally {
      setDownloading(false);
    }
  };

  const chooseVan = (id: number | null) => {
    setVanId(id);
    writeStored(vanKey, id);
    setPack(null);
    setCustomerId(null);
  };

  const customer = pack?.customers.find((c) => c.id === customerId) ?? null;
  const left = customer ? owedNow(customer, queued) : 0;
  const nothingOwed = ct("{customer} owes nothing on open invoices.", { customer: customer?.name || customer?.code || t("Customer") });
  const tooOld = from != null && collectPackTooOld(from);
  const matches = useTextMatch(search);
  const found = useMemo(() => {
    if (!search.trim() || !pack) return [];
    return pack.customers.filter((c) => matches(`${c.code ?? ""} ${c.name ?? ""} ${c.phone ?? ""}`)).slice(0, FOUND_SIZE);
  }, [pack, search, matches]);

  const choose = (id: number) => {
    setCustomerId(id);
    setSearch("");
    setInvoiceId("");
    setAmount("");
    setNotice(null);
  };

  const save = async () => {
    setNotice(null);
    if (!pack || !vanId) return;
    if (tooOld) {
      setNotice({ tone: "red", text: ct("The data on this phone was downloaded {when}, more than 3 days ago. Connect and download it again before collecting.", { when: formatDateTime(new Date(from!)) }) });
      return;
    }
    if (!customer) {
      setNotice({ tone: "red", text: ct("Choose the customer who paid.") });
      return;
    }
    const value = Math.round(Number(amount) * 1000) / 1000;
    if (!(value > 0)) {
      setNotice({ tone: "red", text: left <= 0 ? nothingOwed : ct("Enter the amount collected.") });
      return;
    }
    if (method === "CHEQUE" && !cheque.number.trim()) {
      setNotice({ tone: "red", text: ct("Enter the cheque number.") });
      return;
    }
    const title = `${customer.name ?? customer.code ?? ""} · ${money(pack.currencyCode, value)} ${ct(METHODS.find(([m]) => m === method)![1]).toLowerCase()}`;
    try {
      await queueCollection({
        reference: newReference(), owner, title, at: Date.now(),
        body: {
          vanId, customerId: customer.id, amount: value, method, invoiceId: invoiceId ? Number(invoiceId) : null,
          chequeNumber: method === "CHEQUE" ? cheque.number.trim() : null, chequeDate: method === "CHEQUE" && cheque.date ? cheque.date : null,
          chequeBank: method === "CHEQUE" ? cheque.bank.trim() || null : null, note: note.trim() || null,
        },
      });
      setAmount("");
      setInvoiceId("");
      setNote("");
      setCheque({ number: "", date: "", bank: "" });
      setNotice({ tone: "green", text: ct("Saved on this phone. It is sent as soon as there is a connection.") });
      if (!offline) void send();
    } catch {
      setNotice({ tone: "red", text: t("This device couldn't keep the download (a private window, or no space left)") });
    }
  };

  const van = vans?.find((v) => v.id === vanId) ?? null;

  return (
    <div className="sales-phone min-h-screen bg-slate-100 text-slate-800 dark:bg-gray-950 dark:text-gray-100">
      <PageMeta title={ct("Van Collect")} description="Collect payments from customers on the road, with or without a connection" />
      <header className="sticky top-0 z-30 flex items-center gap-2 bg-slate-900 px-4 py-3 text-white shadow">
        <Link to="/" className="rounded-lg p-1 hover:bg-white/10" title={t("Back to myTrading")} aria-label={t("Back to myTrading")}><ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" /></Link>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{ct("Van Collect")}</p>
          <p className="truncate text-xs text-slate-300">{pack?.vanName || van?.name || user?.fullName || user?.username}</p>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-24">
        {!tenant ? <Notice tone="slate">{t("Choose a company first.")}</Notice>
          : !canCollect ? <Notice tone="slate">{ct("Your role doesn't collect payments. Ask your administrator if it should.")}</Notice>
            : (
              <>
                {from != null && <Notice tone="amber">{ct("There's no connection. You're working from what was downloaded {when}; collections are sent when it's back.", { when: formatDateTime(new Date(from)) })}</Notice>}
                {problem && <Notice tone="red">{problem} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button></Notice>}
                {sent.length > 0 && (
                  <Notice tone="green">
                    <ul>{sent.map((s) => (
                      <li key={s.collectionNumber}>{ct("{number} saved: {title}", { number: s.collectionNumber, title: s.title })} · {s.receiptNumber
                        ? ct("receipt {number}", { number: s.receiptNumber }) : ct("finance hasn't taken it yet; the office sees it")}</li>
                    ))}</ul>
                  </Notice>
                )}

                {queued.length > 0 && <Queue pack={pack} queued={queued} discarding={discarding} setDiscarding={setDiscarding} />}

                <section className={`${PHONE_CARD} space-y-3`}>
                  <div>
                    <label className={PHONE_LABEL} htmlFor="collect-van">{ct("Van")}</label>
                    {vans && vans.length === 0 ? <p className="text-sm text-slate-500">{ct("No van is set up yet. An administrator sets vans up on Van Sales.")}</p> : (
                      <select id="collect-van" className={PHONE_INPUT} value={vanId ?? ""} onChange={(e) => chooseVan(e.target.value ? Number(e.target.value) : null)}>
                        <option value="">{ct("Choose your van")}</option>
                        {(vans ?? []).map((v) => <option key={v.id} value={v.id}>{v.name || v.code}</option>)}
                        {/* Offline the list can't load: the van chosen before is still there */}
                        {!vans && vanId && <option value={vanId}>{pack?.vanName ?? `#${vanId}`}</option>}
                      </select>
                    )}
                  </div>
                  {pack && (
                    <>
                      {from == null && (
                        <button type="button" className={`${PHONE_PLAIN} !py-2.5 !text-sm`} disabled={downloading} onClick={() => void getReady()}>
                          <ArrowDownTrayIcon className="h-4 w-4" /> {downloading ? t("Downloading…") : t("Get ready for offline")}
                        </button>
                      )}
                      {from == null && packAt && <p className="px-1 text-xs text-slate-500">{t("Downloaded for offline {when}. Download it again just before you go out of reach.", { when: formatDateTime(new Date(packAt)) })}</p>}
                      {!pack.shiftOpen && <Notice tone="amber">{ct("The van's shift isn't open. Open it on the till before going out; a collection that arrives with it closed joins its last shift.")}</Notice>}
                      {!pack.onlyTheirs && <p className="px-1 text-xs text-slate-500">{ct("None of the customers are this van's sales person's, so everyone is here.")}</p>}
                      {pack.cut && <p className="px-1 text-xs text-slate-500">{ct("Only the first 500 customers are on the phone.")}</p>}
                      <p className="px-1 text-xs text-slate-500">{ct("To sell, open the van's till: it works without a connection too.")} <Link to="/sales-pos" className="font-semibold text-cyan-700 underline">{ct("Open the till")}</Link></p>

                      <div>
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={ct("Customer name, code or phone")} aria-label={ct("Customer name, code or phone")}
                          className={PHONE_INPUT} autoComplete="off" />
                        {found.length > 0 && (
                          <ul className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-gray-800 dark:border-gray-700 dark:bg-gray-900">
                            {found.map((c) => (
                              <li key={c.id}>
                                <button type="button" className="flex w-full justify-between gap-2 px-3 py-2 text-start text-sm" onClick={() => choose(c.id)}>
                                  <span className="truncate">{c.name} <span className="text-slate-500">{c.code}</span></span>
                                  <span className="shrink-0 text-xs text-slate-500">{ct("Owes {amount}", { amount: money(pack.currencyCode, owedNow(c, queued)) })}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {customer && (
                        <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-customer={customer.code}>
                          <div>
                            <p className="font-semibold">{customer.name}</p>
                            <p className="text-xs text-slate-500">{customer.code}{customer.phone ? ` · ${customer.phone}` : ""}
                              {customer.creditLimit != null ? ` · ${ct("Credit limit {amount}", { amount: money(pack.currencyCode, customer.creditLimit) })}` : ""}</p>
                            <p className="mt-1 text-sm font-medium">{left > 0 ? ct("Owes {amount}", { amount: money(pack.currencyCode, left) }) : nothingOwed}</p>
                          </div>
                          {customer.invoices.length > 0 && (
                            <div>
                              <label className={PHONE_LABEL} htmlFor="collect-invoice">{ct("Invoice")}</label>
                              <select id="collect-invoice" className={PHONE_INPUT} value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
                                <option value="">{ct("Oldest first")}</option>
                                {customer.invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} · {money(pack.currencyCode, i.balance)}{i.dueDate ? ` · ${i.dueDate}` : ""}</option>)}
                              </select>
                            </div>
                          )}
                          <div>
                            <label className={PHONE_LABEL} htmlFor="collect-amount">{ct("Amount")} ({pack.currencyCode})</label>
                            <div className="flex flex-wrap items-center gap-2">
                              <input id="collect-amount" type="number" inputMode="decimal" min={0} step="0.001" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${PHONE_INPUT} !w-auto min-w-0 flex-1`} />
                              <SayValueButton kind="number" label={ct("Amount")} value={amount} onValue={setAmount} />
                            </div>
                            {left > 0 && Number(amount) > left + 0.0005 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{ct("More than the phone shows owed. It is kept; finance checks it when it arrives and the office sees it if it doesn't fit.")}</p>}
                          </div>
                          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("Payment method")}>
                            {METHODS.map(([value, label]) => (
                              <button key={value} type="button" role="radio" aria-checked={method === value} onClick={() => setMethod(value)}
                                className={`${method === value ? PHONE_PRIMARY : PHONE_PLAIN} !px-2 !py-2 !text-sm`}>{ct(label)}</button>
                            ))}
                          </div>
                          {method === "CHEQUE" && (
                            <div className="grid grid-cols-2 gap-2">
                              <input value={cheque.number} onChange={(e) => setCheque((c) => ({ ...c, number: e.target.value }))} placeholder={ct("Cheque number")} aria-label={ct("Cheque number")} className={`${PHONE_INPUT} col-span-2`} maxLength={60} />
                              <div className="col-span-2 flex flex-wrap items-center gap-2">
                                <input type="date" value={cheque.date} onChange={(e) => setCheque((c) => ({ ...c, date: e.target.value }))} aria-label={ct("Cheque date")} className={`${PHONE_INPUT} !w-auto min-w-0 flex-1`} />
                                <SayValueButton kind="date" label={ct("Cheque date")} value={cheque.date} onValue={(date) => setCheque((c) => ({ ...c, date }))} />
                              </div>
                              <input value={cheque.bank} onChange={(e) => setCheque((c) => ({ ...c, bank: e.target.value }))} placeholder={ct("Bank")} aria-label={ct("Bank")} className={`${PHONE_INPUT} col-span-2`} maxLength={100} />
                            </div>
                          )}
                          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={ct("Note (optional)")} aria-label={ct("Note (optional)")} className={PHONE_INPUT} maxLength={400} />
                          <DictateButton value={note} maxLength={400} onChange={setNote} />
                          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
                          <button type="button" className={PHONE_PRIMARY} onClick={() => void save()} disabled={tooOld}>{ct("Collect")}</button>
                        </div>
                      )}
                      {!customer && notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
                      {tooOld && <Notice tone="red">{ct("The data on this phone was downloaded {when}, more than 3 days ago. Connect and download it again before collecting.", { when: formatDateTime(new Date(from!)) })}</Notice>}
                    </>
                  )}
                  {vanId && !pack && !problem && <p className="text-center text-sm text-slate-500">{t("Loading…")}</p>}
                </section>
              </>
            )}
      </main>
    </div>
  );
}

function Queue({ pack, queued, discarding, setDiscarding }: { pack: VanPack | null; queued: QueuedCollection[]; discarding: string | null; setDiscarding: (reference: string | null) => void }) {
  const refusalText = (entry: QueuedCollection) => {
    if (!entry.refused || pack?.vanId !== entry.body.vanId) return entry.refused;
    const customer = pack.customers.find((c) => c.id === entry.body.customerId);
    if (customer && Number(customer.owed) === 0 && entry.body.amount > 0 && /^Enter the amount collected\.?$/i.test(entry.refused)) {
      return ct("{customer} owes nothing on open invoices.", { customer: customer.name || customer.code || t("Customer") });
    }
    return entry.refused;
  };
  return (
    <section aria-label={t("Not sent yet")}>
      <h2 className="mb-2 px-1 text-sm font-semibold">{t("Not sent yet")} <span className="font-normal text-slate-500">· {queued.length}</span></h2>
      <ul className="space-y-2">
        {queued.map((q) => (
          <li key={q.reference} className={PHONE_CARD} data-queued={q.reference}>
            <p className="font-semibold">{q.title}</p>
            <p className="text-xs text-slate-500">{formatDateTime(new Date(q.at))}</p>
            {q.refused ? (
              <>
                <div className="mt-2"><Notice tone="red">{refusalText(q)}</Notice></div>
                {discarding === q.reference ? (
                  <div className="mt-2"><Notice tone="red">
                    <p>{ct("Discard this collection? Only do so if the money was given back.")}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" className={PHONE_PLAIN} onClick={() => setDiscarding(null)}>{t("Keep it")}</button>
                      <button type="button" className={PHONE_PLAIN} onClick={() => { setDiscarding(null); void discardCollection(q); }}>{t("Discard it")}</button>
                    </div>
                  </Notice></div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <button type="button" className={`${PHONE_PLAIN} !py-2 !text-sm`} onClick={() => void retryCollection(q)}>{t("Send again")}</button>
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
  );
}
