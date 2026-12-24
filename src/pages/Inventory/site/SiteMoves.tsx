import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownTrayIcon, ChevronLeftIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { AuthContext } from "../../../context/AuthContext";
import { getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { formatDateTime } from "../../../company/format";
import { noAnswer, offlineOwner } from "../../../offline/store";
import { newReference, readStored, writeStored } from "../../../offline/sendOnce";
import {
  discardMove, fetchSitePack, MoveKind, onHandNow, packTooOld, projectsFor, QueuedMove, queueMove, readSitePack, retryMove, saveSitePack,
  sendQueuedMoves, SentMove, SitePack, useQueuedMoves,
} from "../../../offline/siteMoves";
import { matchScan, useBarcodeScanner } from "../../../scan/scan";
import { apiError } from "../../../utils/apiError";
import { language, t } from "../../../i18n/i18n";
import { usePwa } from "../../../pwa/pwa";
import DictateButton from "../../../voice/DictateButton";
import SayValueButton from "../../../voice/SayValueButton";
import { useTextMatch } from "../../../names/arabicNames";

const SEND_EVERY_MS = 30 * 1000;
const FOUND_SIZE = 8;

// This page's own Arabic (the shared dictionary holds only the menu name)
const MOVE_AR: Record<string, string> = {
  "It couldn't be loaded.": "تعذّر التحميل.",
  "Site Store": "مخزن الموقع",
  "Store": "المخزن",
  "Choose the store you work from": "اختر المخزن الذي تعمل منه",
  "Issue to project": "صرف لمشروع",
  "Return from site": "مرتجع من الموقع",
  "Transfer": "تحويل",
  "Project cost code": "رمز تكلفة المشروع",
  "Choose the cost code": "اختر رمز التكلفة",
  "To store": "إلى المخزن",
  "Choose where the goods go": "اختر وجهة البضاعة",
  "Product name, code or barcode": "اسم المنتج أو رمزه أو الباركود",
  "On hand {qty}": "المتوفر {qty}",
  "More than the phone shows on hand. It is kept, and checked when it is sent.": "أكثر من المتوفر على الهاتف. سيُحفظ ويُراجع عند الإرسال.",
  "Note (optional)": "ملاحظة (اختياري)",
  "Save": "حفظ",
  "Saved on this phone. It is sent as soon as there is a connection.": "حُفظ على هذا الهاتف. يُرسل فور توفر الاتصال.",
  "Add at least one item.": "أضف صنفًا واحدًا على الأقل.",
  "No product matches {code}.": "لا يوجد منتج يطابق {code}.",
  "The data on this phone was downloaded {when}, more than 3 days ago. Connect and download it again before moving stock.":
    "نُزّلت البيانات على هذا الهاتف {when}، قبل أكثر من 3 أيام. اتصل ونزّلها مجددًا قبل نقل المخزون.",
  "Ready: this store can be used without a connection for the next 3 days.": "جاهز: يمكن استخدام هذا المخزن دون اتصال خلال الأيام الثلاثة القادمة.",
  "There's no connection, and this store wasn't downloaded to this device. Connect and tap Get ready for offline first.":
    "لا يوجد اتصال، ولم يُنزّل هذا المخزن على هذا الجهاز. اتصل وانقر «جهّز للعمل دون اتصال» أولًا.",
  "{number} saved: {title}": "حُفظ {number}: {title}",
  "{count} line(s) to check: the stock wasn't there when it arrived": "{count} سطر للمراجعة: لم يكن المخزون متوفرًا عند وصوله",
  "{count} item(s)": "{count} صنف",
  "Discard this move? Nothing of it was saved.": "هل تريد تجاهل هذه الحركة؟ لم يُحفظ منها شيء.",
  "Your role doesn't move stock. Ask your administrator if it should.": "دورك لا يسمح بنقل المخزون. اسأل المسؤول إن كان ينبغي ذلك.",
  "There's no connection. You're working from what was downloaded {when}; moves are sent when it's back.":
    "لا يوجد اتصال. أنت تعمل مما نُزّل {when}؛ وتُرسل الحركات عند عودته.",
  "No project uses this store as its site store, so every project is shown.": "لا يوجد مشروع يستخدم هذا المخزن مخزنًا لموقعه، لذا تظهر كل المشاريع.",
  "Batch and serial items aren't here: move them on Stock Movements with their numbers.": "أصناف الدفعات والأرقام التسلسلية غير موجودة هنا: انقلها من حركات المخزون مع أرقامها.",
};
const mt = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? MOVE_AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

interface Line { productId: number; quantity: string }

/**
 * Site Store (backlog 10.15 LEAD-13 step 1): issue stock to a project's cost code, take it back from site, or move it
 * to another store, on the phone with or without a connection. Saved moves wait on the device and are sent as soon as
 * there's a connection (siteMoves.ts); each is taken once, and a line whose stock isn't there is kept and checked.
 */
export default function SiteMoves() {
  const { access, user } = useContext(AuthContext);
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const owner = offlineOwner(tenant, String(user?.userId || user?.id || ""));
  const canMove = hasPermission(access, "INVENTORY:CREATE") && !pageDenied(access, "/site-moves", "CREATE");
  const { offline } = usePwa();
  const queued = useQueuedMoves(tenant ? owner : null);
  const storeKey = `site-moves:${owner}:store`;

  const [pack, setPack] = useState<SitePack | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [packAt, setPackAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [storeId, setStoreId] = useState<number | null>(() => readStored<number>(storeKey));
  const [kind, setKind] = useState<MoveKind>("ISSUE");
  const [costCodeId, setCostCodeId] = useState<string>("");
  const [toStore, setToStore] = useState<string>("");
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<{ tone: "green" | "red" | "amber"; text: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sent, setSent] = useState<SentMove[]>([]);
  const [discarding, setDiscarding] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tenant) return;
    setProblem(null);
    const saved = await readSitePack(owner);
    setPackAt(saved?.at ?? null);
    try {
      const fresh = await fetchSitePack(storeId ? [storeId] : []);
      setPack(fresh);
      setFrom(null);
      // Asked to be ready before: kept up to date
      if (saved) setPackAt((await saveSitePack(owner, fresh).catch(() => saved)).at);
    } catch (error) {
      if (!noAnswer(error)) {
        setProblem(apiError(error, mt("It couldn't be loaded.")));
      } else if (saved) {
        setPack(saved.data);
        setFrom(saved.at);
      } else {
        setProblem(mt("There's no connection, and this store wasn't downloaded to this device. Connect and tap Get ready for offline first."));
      }
    }
  }, [owner, tenant, storeId]);
  useEffect(() => void load(), [load]);

  const waiting = queued.some((q) => !q.refused);
  const send = useCallback(async () => {
    const done = await sendQueuedMoves(owner);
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
  useEffect(() => { if (!offline && from != null) void load(); }, [offline, from, load]);

  const getReady = async () => {
    if (!storeId) return;
    setDownloading(true);
    setNotice(null);
    try {
      const fresh = await fetchSitePack([storeId]);
      const saved = await saveSitePack(owner, fresh);
      setPack(fresh);
      setFrom(null);
      setPackAt(saved.at);
      setNotice({ tone: "green", text: mt("Ready: this store can be used without a connection for the next 3 days.") });
    } catch (error) {
      setNotice({ tone: "red", text: noAnswer(error) ? t("There's no connection, so nothing could be downloaded") : t("This device couldn't keep the download (a private window, or no space left)") });
    } finally {
      setDownloading(false);
    }
  };

  const chooseStore = (id: number | null) => {
    setStoreId(id);
    writeStored(storeKey, id);
    setLines([]);
    setCostCodeId("");
    setToStore("");
  };

  const store = pack?.warehouses.find((w) => w.id === storeId) ?? null;
  const projects = useMemo(() => (pack && storeId ? projectsFor(pack, storeId) : []), [pack, storeId]);
  const ownProject = !!pack && !!storeId && pack.projects.some((p) => p.warehouseIds.includes(storeId));
  const costCodes = projects.flatMap((p) => p.costCodes.map((c) => ({ ...c, label: `${p.code} / ${c.code} ${c.name}` })));
  const products = useMemo(() => pack?.products ?? [], [pack]);
  const productOf = (id: number) => products.find((p) => p.id === id);
  const onHand = (productId: number) => (pack && storeId ? onHandNow(pack, storeId, productId, queued) : null);
  const tooOld = from != null && packTooOld(from);

  const add = (productId: number, quantity = 1) => {
    setLines((all) => {
      const at = all.findIndex((l) => l.productId === productId);
      if (at < 0) return [...all, { productId, quantity: String(quantity) }];
      return all.map((l, i) => (i === at ? { ...l, quantity: String((Number(l.quantity) || 0) + quantity) } : l));
    });
    setSearch("");
  };
  useBarcodeScanner((code) => {
    const match = matchScan(products, code);
    if (!match) {
      setNotice({ tone: "amber", text: mt("No product matches {code}.", { code }) });
      return;
    }
    const factor = match.unitCode ? Number(match.product.units?.find((u) => u.unitCode === match.unitCode)?.factor ?? 1) : 1;
    add(match.product.id, factor);
  }, !!pack && !!storeId && canMove);

  const matches = useTextMatch(search);
  const found = useMemo(() => {
    if (!search.trim()) return [];
    return products.filter((p) => matches(`${p.productCode ?? ""} ${p.productName ?? ""} ${p.barcode ?? ""}`)).slice(0, FOUND_SIZE);
  }, [products, search, matches]);

  const save = async () => {
    setNotice(null);
    if (!storeId || !pack) return;
    if (tooOld) {
      setNotice({ tone: "red", text: mt("The data on this phone was downloaded {when}, more than 3 days ago. Connect and download it again before moving stock.", { when: formatDateTime(new Date(from!)) }) });
      return;
    }
    const kept = lines.map((l) => ({ productId: l.productId, quantity: Math.floor(Number(l.quantity)) })).filter((l) => l.quantity > 0);
    if (!kept.length) {
      setNotice({ tone: "red", text: mt("Add at least one item.") });
      return;
    }
    const code = costCodes.find((c) => String(c.id) === costCodeId) ?? null;
    if (kind !== "TRANSFER" && !code) {
      setNotice({ tone: "red", text: mt("Choose the cost code") });
      return;
    }
    const target = pack.warehouses.find((w) => String(w.id) === toStore) ?? null;
    if (kind === "TRANSFER" && !target) {
      setNotice({ tone: "red", text: mt("Choose where the goods go") });
      return;
    }
    const title = kind === "TRANSFER" ? `${store?.name ?? ""} → ${target?.name ?? ""}`
      : `${mt(kind === "ISSUE" ? "Issue to project" : "Return from site")}: ${code?.label ?? ""}`;
    try {
      await queueMove({
        reference: newReference(), owner, title, at: Date.now(),
        body: {
          kind, warehouseId: storeId, toWarehouseId: kind === "TRANSFER" ? target!.id : null,
          costCentreId: kind === "TRANSFER" ? null : code!.costCentreId, costCode: kind === "TRANSFER" ? null : code!.label,
          madeAt: new Date().toISOString(), note: note.trim() || null,
          lines: kept.map((l) => ({ ...l, onHandSeen: onHand(l.productId) })),
        },
      });
      setLines([]);
      setNote("");
      setNotice({ tone: "green", text: mt("Saved on this phone. It is sent as soon as there is a connection.") });
      if (!offline) void send();
    } catch {
      setNotice({ tone: "red", text: t("This device couldn't keep the download (a private window, or no space left)") });
    }
  };

  const kinds: [MoveKind, string][] = [["ISSUE", "Issue to project"], ["RETURN", "Return from site"], ["TRANSFER", "Transfer"]];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 dark:bg-gray-950 dark:text-gray-100">
      <PageMeta title={mt("Site Store")} description="Issue to projects, returns from site and transfers on the phone, with or without a connection" />
      <header className="sticky top-0 z-30 flex items-center gap-2 bg-slate-900 px-4 py-3 text-white shadow">
        <Link to="/" className="rounded-lg p-1 hover:bg-white/10" title={t("Back to myTrading")} aria-label={t("Back to myTrading")}><ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" /></Link>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{mt("Site Store")}</p>
          <p className="truncate text-xs text-slate-300">{store?.name || user?.fullName || user?.username}</p>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-24">
        {!tenant ? <Notice tone="slate">{t("Choose a company first.")}</Notice>
          : !canMove ? <Notice tone="slate">{mt("Your role doesn't move stock. Ask your administrator if it should.")}</Notice>
            : (
              <>
                {from != null && <Notice tone="amber">{mt("There's no connection. You're working from what was downloaded {when}; moves are sent when it's back.", { when: formatDateTime(new Date(from)) })}</Notice>}
                {problem && <Notice tone="red">{problem} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button></Notice>}
                {sent.length > 0 && (
                  <Notice tone="green">
                    <ul>{sent.map((s) => (
                      <li key={s.moveNumber}>{mt("{number} saved: {title}", { number: s.moveNumber, title: s.title })}
                        {s.toCheck > 0 ? ` · ${mt("{count} line(s) to check: the stock wasn't there when it arrived", { count: s.toCheck })}` : ""}</li>
                    ))}</ul>
                  </Notice>
                )}

                {queued.length > 0 && <Queue queued={queued} discarding={discarding} setDiscarding={setDiscarding} />}

                {pack && (
                  <section className={`${PHONE_CARD} space-y-3`}>
                    <div>
                      <label className={PHONE_LABEL} htmlFor="site-store">{mt("Store")}</label>
                      <select id="site-store" className={PHONE_INPUT} value={storeId ?? ""} onChange={(e) => chooseStore(e.target.value ? Number(e.target.value) : null)}>
                        <option value="">{mt("Choose the store you work from")}</option>
                        {pack.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name || w.code}</option>)}
                      </select>
                    </div>
                    {storeId && (
                      <>
                        {from == null && (
                          <button type="button" className={`${PHONE_PLAIN} !py-2.5 !text-sm`} disabled={downloading} onClick={() => void getReady()}>
                            <ArrowDownTrayIcon className="h-4 w-4" /> {downloading ? t("Downloading…") : t("Get ready for offline")}
                          </button>
                        )}
                        {from == null && packAt && <p className="px-1 text-xs text-slate-500">{t("Downloaded for offline {when}. Download it again just before you go out of reach.", { when: formatDateTime(new Date(packAt)) })}</p>}
                        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("Type")}>
                          {kinds.map(([value, label]) => (
                            <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)}
                              className={`${kind === value ? PHONE_PRIMARY : PHONE_PLAIN} !px-2 !py-2 !text-sm`}>{mt(label)}</button>
                          ))}
                        </div>
                        {kind === "TRANSFER" ? (
                          <div>
                            <label className={PHONE_LABEL} htmlFor="site-to">{mt("To store")}</label>
                            <select id="site-to" className={PHONE_INPUT} value={toStore} onChange={(e) => setToStore(e.target.value)}>
                              <option value="">{mt("Choose where the goods go")}</option>
                              {pack.warehouses.filter((w) => w.id !== storeId).map((w) => <option key={w.id} value={w.id}>{w.name || w.code}</option>)}
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label className={PHONE_LABEL} htmlFor="site-code">{mt("Project cost code")}</label>
                            <select id="site-code" className={PHONE_INPUT} value={costCodeId} onChange={(e) => setCostCodeId(e.target.value)}>
                              <option value="">{mt("Choose the cost code")}</option>
                              {costCodes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                            </select>
                            {!ownProject && projects.length > 0 && <p className="mt-1 px-1 text-xs text-slate-500">{mt("No project uses this store as its site store, so every project is shown.")}</p>}
                          </div>
                        )}

                        <div>
                          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={mt("Product name, code or barcode")} aria-label={mt("Product name, code or barcode")}
                            className={PHONE_INPUT} autoComplete="off" />
                          {found.length > 0 && (
                            <ul className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-gray-800 dark:border-gray-700 dark:bg-gray-900">
                              {found.map((p) => (
                                <li key={p.id}>
                                  <button type="button" className="flex w-full justify-between gap-2 px-3 py-2 text-start text-sm" onClick={() => add(p.id)}>
                                    <span className="truncate">{p.productName} <span className="text-slate-500">{p.productCode}</span></span>
                                    <span className="shrink-0 text-xs text-slate-500">{mt("On hand {qty}", { qty: onHand(p.id) ?? "?" })}</span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="mt-1 px-1 text-xs text-slate-500">{mt("Batch and serial items aren't here: move them on Stock Movements with their numbers.")}</p>
                        </div>

                        {lines.length > 0 && (
                          <ul className="space-y-2">
                            {lines.map((l) => {
                              const product = productOf(l.productId);
                              const have = onHand(l.productId);
                              const over = kind !== "RETURN" && have != null && Number(l.quantity) > have;
                              return (
                                <li key={l.productId} className="rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-line={product?.productCode}>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="min-w-0 basis-full sm:flex-1 sm:basis-32">
                                      <span className="block truncate text-sm font-medium">{product?.productName ?? `#${l.productId}`}</span>
                                      <span className="block text-xs text-slate-500">{product?.productCode} · {mt("On hand {qty}", { qty: have ?? "?" })}</span>
                                    </span>
                                    <input type="number" inputMode="numeric" min={1} step={1} value={l.quantity} aria-label={t("Quantity")}
                                      onChange={(e) => setLines((all) => all.map((x) => (x.productId === l.productId ? { ...x, quantity: e.target.value } : x)))}
                                      className={`${PHONE_INPUT} !w-20 text-end`} />
                                    <SayValueButton kind="number" whole label={`${t("Quantity")}, ${product?.productName ?? ""}`} value={l.quantity}
                                      onValue={(quantity) => setLines((all) => all.map((x) => (x.productId === l.productId ? { ...x, quantity } : x)))} />
                                    <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" aria-label={t("Remove")}
                                      onClick={() => setLines((all) => all.filter((x) => x.productId !== l.productId))}><TrashIcon className="h-5 w-5" /></button>
                                  </div>
                                  {over && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{mt("More than the phone shows on hand. It is kept, and checked when it is sent.")}</p>}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={mt("Note (optional)")} aria-label={mt("Note (optional)")} className={PHONE_INPUT} maxLength={500} />
                        <DictateButton value={note} maxLength={500} onChange={setNote} />
                        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
                        <button type="button" className={PHONE_PRIMARY} onClick={() => void save()} disabled={tooOld}>{mt("Save")}</button>
                        {tooOld && <Notice tone="red">{mt("The data on this phone was downloaded {when}, more than 3 days ago. Connect and download it again before moving stock.", { when: formatDateTime(new Date(from!)) })}</Notice>}
                      </>
                    )}
                  </section>
                )}
                {!pack && !problem && <div className={`${PHONE_CARD} text-center text-sm text-slate-500`}>{t("Loading…")}</div>}
              </>
            )}
      </main>
    </div>
  );
}

function Queue({ queued, discarding, setDiscarding }: { queued: QueuedMove[]; discarding: string | null; setDiscarding: (reference: string | null) => void }) {
  return (
    <section aria-label={t("Not sent yet")}>
      <h2 className="mb-2 px-1 text-sm font-semibold">{t("Not sent yet")} <span className="font-normal text-slate-500">· {queued.length}</span></h2>
      <ul className="space-y-2">
        {queued.map((q) => (
          <li key={q.reference} className={PHONE_CARD} data-queued={q.reference}>
            <p className="font-semibold">{q.title}</p>
            <p className="text-xs text-slate-500">{formatDateTime(new Date(q.at))} · {mt("{count} item(s)", { count: q.body.lines.length })}</p>
            {q.refused ? (
              <>
                <div className="mt-2"><Notice tone="red">{q.refused}</Notice></div>
                {discarding === q.reference ? (
                  <div className="mt-2"><Notice tone="red">
                    <p>{mt("Discard this move? Nothing of it was saved.")}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" className={PHONE_PLAIN} onClick={() => setDiscarding(null)}>{t("Keep it")}</button>
                      <button type="button" className={PHONE_PLAIN} onClick={() => { setDiscarding(null); void discardMove(q); }}>{t("Discard it")}</button>
                    </div>
                  </Notice></div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <button type="button" className={`${PHONE_PLAIN} !py-2 !text-sm`} onClick={() => void retryMove(q)}>{t("Send again")}</button>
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
