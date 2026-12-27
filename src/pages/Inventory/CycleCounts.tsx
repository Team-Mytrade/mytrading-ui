import { FormEvent, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { CalendarPlus, CheckCircle2, Circle, Clock, Download, MapPin, Save, Send, X } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { Notice, PHONE_GREEN, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY, PHONE_RED, Sheet } from "../../components/phone/PhoneUi";
import CountExplain from "../../smartchecks/CountExplain";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { formatDate, formatDateTime, formatMoney, formatNumber, todayIso, weekdayName } from "../../company/format";
import { discardCount, downloadCountPack, forgetItem, postCount, queueCount, readCountPack, retryCount, saveCountPack, sendQueuedCounts, useQueuedCounts, type CountPack } from "../../offline/countQueue";
import { fetchProducts, fetchWarehouses, readProductsPack, readWarehousesPack, type PackProduct, type PackWarehouse } from "../../offline/packs";
import { newReference } from "../../offline/sendOnce";
import { noAnswer, offlineOwner, savePack } from "../../offline/store";
import { matchScan, useBarcodeScanner, type ScanMatch } from "../../scan/scan";
import { CameraScanButton } from "../../scan/CameraScan";
import { apiError } from "../../utils/apiError";
import { useLanguage } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { ct } from "./cycleCountText";

/**
 * Inventory → Cycle Counts (INV-2, backlog 9.3.13): the day's list of what is due in a warehouse, in bin order,
 * counted item by item on a phone or with a scanner. The service never sends what the books say to whoever counts. A
 * difference within the plan's limits is booked by the service at once; a larger one waits for an approver who didn't
 * count it: approve, count again or reject, here or on the Approvals page. Without a connection the newest list is
 * counted from what was downloaded, and the counts are sent later (countQueue.ts).
 */
const API = "/v1/api/inventory/cycle-counts";
const INPUT = "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const STATUS: Record<string, string> = { OPEN: "Being counted", DONE: "All counted", CLOSED: "Closed before it was finished" };
// A Monday: the plan's weekdays are 1 (Monday) to 7 (Sunday)
const DAY = (n: number) => new Date(2024, 0, n);

interface CountList { id: number; warehouseId: number; countDate: string; status: "OPEN" | "DONE" | "CLOSED"; total: number; counted: number; differences: number | null; waiting: number | null }
interface Item {
  id: number; productId: number; batchId: number | null; batchNumber: string | null; abcClass: string | null; tracking: "PIECES" | "BATCH" | "SERIAL"; bins: string | null;
  status: "OPEN" | "COUNTED" | "SKIPPED"; counted: number | null; countedAt: string | null; countedByName: string | null; note: string | null;
  expected: number | null; difference: number | null; differenceValue: number | null; missingSerials: string[] | null; extraSerials: string[] | null;
  booking: "MATCHED" | "WAITING" | "BOOKED" | "REJECTED" | "RECOUNT" | null; decidedByName: string | null; decidedAt: string | null; decisionNote: string | null;
  adjustmentId: number | null; settled: boolean; mine: boolean; recountNote: string | null;
}
interface Detail { list: CountList; items: Item[] }
interface Plan { active: boolean; classADays: number | null; classBDays: number | null; classCDays: number | null; dailyMax: number | null; weekDays: number[]; autoPercent: number | null; autoAmount: number | null }
interface PlanView { warehouseId: number; plan: Plan; workload: { classA: number; classB: number; classC: number; due: number; neededPerDay: number } }

const quiet = { quiet: true } as object;
const nameOf = (product: PackProduct | undefined, id: number) => (product ? `${product.productCode ?? ""} · ${product.productName ?? ""}` : `#${id}`);

/** The warehouse's lists, and the newest one's items. */
const fetchNewest = async (warehouseId: string): Promise<{ lists: CountList[]; detail: Detail | null }> => {
  const lists = (await axios.get<CountList[]>(API, { params: { warehouseId }, ...quiet })).data;
  return { lists, detail: lists.length ? (await axios.get<Detail>(`${API}/${lists[0].id}`, quiet)).data : null };
};
/** Kept on the device without what the books say: whoever counts mustn't find it there. */
const forDevice = ({ lists, detail }: { lists: CountList[]; detail: Detail | null }): CountPack<CountList, Detail> => {
  const bare = (list: CountList): CountList => ({ ...list, differences: null, waiting: null });
  return {
    lists: lists.map(bare),
    detail: detail && {
      list: bare(detail.list),
      items: detail.items.map((i) => ({ ...i, expected: null, difference: null, differenceValue: null, missingSerials: null, extraSerials: null })),
    },
  };
};

/** What is found of one item: a quantity per unit (a carton's barcode adds a carton), or its serial numbers. */
function CountSheet({ owner, listId, item, product, products, scanned, onClose, onSaved, onKept }: {
  owner: string; onKept: () => void; listId: number; item: Item; product: PackProduct | undefined; products: PackProduct[]; scanned: ScanMatch<PackProduct> | null; onClose: () => void; onSaved: (item: Item) => void;
}) {
  const units = useMemo(() => [{ unitCode: "", factor: 1 }, ...(product?.units ?? [])], [product]);
  const [quantities, setQuantities] = useState<Record<string, string>>(scanned && item.tracking === "PIECES" ? { [scanned.unitCode ?? ""]: "1" } : {});
  const [serials, setSerials] = useState<string[]>([]);
  const [serial, setSerial] = useState("");
  const [none, setNone] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const bySerial = item.tracking === "SERIAL";
  const unit = product?.uom || ct("base units");

  const entered = units.some((u) => (quantities[u.unitCode] ?? "") !== "");
  // Rounded to the units' own decimals: 0.1 × 3 isn't 0.30000000000000004
  const total = Math.round(units.reduce((sum, u) => sum + (Number(quantities[u.unitCode]) || 0) * Number(u.factor), 0) * 1e6) / 1e6;
  const ready = bySerial ? serials.length > 0 || none : entered && Number.isInteger(total) && total >= 0;

  const addSerial = (raw: string) => {
    const value = raw.trim().replace(/\s+/g, " ");
    if (!value) return;
    setNone(false);
    setSerials((now) => (now.some((s) => s.toLowerCase() === value.toLowerCase()) ? now : [value, ...now]));
  };
  const scan = (raw: string) => {
    if (busy) return;
    if (bySerial) return addSerial(raw);
    const found = matchScan(products, raw);
    if (!found) return ToasterService.error(ct("No product with the barcode or code {code}", { code: raw }));
    if (found.product.id !== item.productId) return ToasterService.error(ct("This is {name}, not the item being counted", { name: found.product.productName ?? raw }));
    const code = found.unitCode ?? "";
    setQuantities((now) => ({ ...now, [code]: String((Number(now[code]) || 0) + 1) }));
  };
  useBarcodeScanner(scan, true, () => {
    const saved = quantities;
    return () => setQuantities(saved);
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setProblem("");
    const at = Date.now();
    const reference = newReference();
    const body = { counted: bySerial ? null : total, serials: bySerial ? serials : null, note: note.trim() || null };
    try {
      const saved = (await postCount<Item>(listId, item.id, body, reference)).data;
      // An older count of it that still waited here is over
      await forgetItem(owner, item.id).catch(() => undefined);
      ToasterService.success(ct("Count saved"));
      onSaved(saved);
    } catch (err) {
      if (!noAnswer(err)) {
        setProblem(apiError(err, ct("The count could not be saved")));
        setBusy(false);
        return;
      }
      try {
        await queueCount({ reference, owner, title: `${nameOf(product, item.productId)} · ${bySerial ? ct("{n} serial number(s)", { n: serials.length }) : formatNumber(total, 0)}`, at, listId, itemId: item.id, body }, navigator.onLine ? 1 : 0);
        ToasterService.success(ct("No connection: the count is kept on this device and sent later"));
        onKept();
      } catch {
        setProblem(ct("No answer came back, and this device couldn't keep the count. Check the connection and save it again."));
        setBusy(false);
      }
    }
  };

  return (
    <Sheet title={nameOf(product, item.productId)} onClose={onClose}>
      <form className="space-y-4" onSubmit={save}>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> <bdi dir={item.bins ? "ltr" : undefined}>{item.bins ?? ct("Not in a bin")}</bdi></span>
          {item.tracking === "BATCH" && <span>{item.batchNumber ? ct("Batch {batch}", { batch: item.batchNumber }) : ct("Outside any batch")}</span>}
        </p>
        {problem && <Notice tone="red">{problem}</Notice>}
        {bySerial ? (
          <>
            <div>
              <label className={PHONE_LABEL} htmlFor="cc-serial">{ct("Serial number")}</label>
              <div className="flex gap-2">
                <input id="cc-serial" className={PHONE_INPUT} dir="ltr" value={serial} maxLength={100} autoComplete="off" autoFocus onChange={(e) => setSerial(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSerial(serial); setSerial(""); } }} />
                <button type="button" className={SECONDARY_BUTTON} disabled={!serial.trim()} onClick={() => { addSerial(serial); setSerial(""); }}>{ct("Add")}</button>
                <CameraScanButton onScan={scan} />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{ct("Scan every serial number there; the same one twice counts once.")}</p>
            </div>
            <p className="text-sm font-semibold">{ct("{n} serial number(s)", { n: serials.length })}</p>
            {serials.length > 0 ? (
              <ul className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                {serials.map((s) => (
                  <li key={s} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-sm dark:bg-gray-800">
                    <bdi dir="ltr">{s}</bdi>
                    <button type="button" aria-label={ct("Remove {serial}", { serial: s })} className="rounded p-0.5 text-slate-400 hover:text-red-600" onClick={() => setSerials((now) => now.filter((x) => x !== s))}><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            ) : (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={none} onChange={(e) => setNone(e.target.checked)} /> {ct("None of them is here")}</label>
            )}
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              {units.map((u, index) => (
                <div key={u.unitCode || "base"}>
                  <label className={PHONE_LABEL} htmlFor={`cc-qty-${index}`}>{ct("Quantity")} · {u.unitCode ? `${u.unitCode} (${formatNumber(u.factor, 6)})` : unit}</label>
                  <input id={`cc-qty-${index}`} type="number" inputMode="decimal" min={0} step="any" className={PHONE_INPUT} value={quantities[u.unitCode] ?? ""} autoFocus={index === 0}
                    onChange={(e) => setQuantities((now) => ({ ...now, [u.unitCode]: e.target.value.replace("-", "") }))} />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold">{entered ? ct("Total: {n} {unit}", { n: formatNumber(total, 6), unit }) : <span className="font-normal text-slate-500 dark:text-gray-400">{ct("Enter 0 when there is none.")}</span>}</span>
              <CameraScanButton onScan={scan} />
            </div>
            {entered && !Number.isInteger(total) && <Notice tone="amber">{ct("The total must be a whole number of {unit}", { unit })}</Notice>}
          </>
        )}
        <div>
          <label className={PHONE_LABEL} htmlFor="cc-note">{ct("Note (optional)")}</label>
          <input id="cc-note" className={PHONE_INPUT} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </div>
        <button type="submit" className={PHONE_PRIMARY} disabled={!ready || busy}><Save className="h-5 w-5" /> {busy ? ct("Saving…") : ct("Save the count")}</button>
      </form>
    </Sheet>
  );
}

/** What becomes of a difference over the limits (INVENTORY:APPROVE, not whoever counted it; anyone may ask for a recount). */
function DecisionSheet({ listId, item, product, onClose, onSaved }: { listId: number; item: Item; product: PackProduct | undefined; onClose: () => void; onSaved: (item: Item) => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const decide = async (what: "approve" | "recount" | "reject") => {
    if (what === "reject" && !note.trim()) return setProblem(ct("Give the reason."));
    setBusy(true);
    setProblem("");
    try {
      const saved = (await axios.post<Item>(`${API}/${listId}/items/${item.id}/${what}`, { note: note.trim() || null }, quiet)).data;
      ToasterService.success(ct(what === "approve" ? "Difference booked" : what === "recount" ? "Asked for a recount" : "Difference rejected"));
      onSaved(saved);
    } catch (err) {
      setProblem(noAnswer(err) ? ct("No answer came back. Close this and open the list again to see whether it went through.") : apiError(err, ct("The decision could not be saved")));
      setBusy(false);
    }
  };
  return (
    <Sheet title={nameOf(product, item.productId)} onClose={() => { if (!busy) onClose(); }}>
      <div className="space-y-4">
        <Results item={item} />
        {item.difference != null && item.difference !== 0 && <CountExplain listId={listId} itemId={item.id} version={`${item.counted ?? ""}-${item.difference}`} />}
        {item.note && <p className="text-sm italic text-slate-500 dark:text-gray-400">{item.note}</p>}
        {problem && <Notice tone="red">{problem}</Notice>}
        {item.mine && <Notice tone="amber">{ct("You counted this yourself, so someone else must approve or reject it.")}</Notice>}
        <div>
          <label className={PHONE_LABEL} htmlFor="cc-decision">{ct("Reason or note (needed to reject)")}</label>
          <input id="cc-decision" className={PHONE_INPUT} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{ct("With a recount, whoever counts sees this note; don't write what the books say.")}</p>
        </div>
        {!item.mine && <button type="button" className={`${PHONE_GREEN} w-full`} disabled={busy} onClick={() => void decide("approve")}>{ct("Approve and change the stock")}</button>}
        <div className={`grid gap-3 ${item.mine ? "" : "grid-cols-2"}`}>
          <button type="button" className={PHONE_PLAIN} disabled={busy} onClick={() => void decide("recount")}>{ct("Ask for a recount")}</button>
          {!item.mine && <button type="button" className={PHONE_RED} disabled={busy} onClick={() => void decide("reject")}>{ct("Reject")}</button>}
        </div>
      </div>
    </Sheet>
  );
}

const signed = (n: number) => (n > 0 ? `+${formatNumber(n, 0)}` : formatNumber(n, 0));

/** What a count found against the books; empty for whoever counts, since the service leaves it out. */
function Results({ item }: { item: Item }) {
  return (
    <>
      <p className="flex flex-wrap gap-x-3 text-xs text-slate-600 dark:text-gray-300">
        <span className="font-semibold">{ct("Counted: {n}", { n: formatNumber(item.counted, 0) })}</span>
        <span className="text-slate-400">{ct("by {name}, {when}", { name: item.countedByName ?? "—", when: formatDateTime(item.countedAt) })}</span>
        {item.expected != null && <span>{ct("Books: {n}", { n: formatNumber(item.expected, 0) })}</span>}
        {item.difference != null && item.difference !== 0 && (
          <span className={`font-semibold ${item.difference < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
            {ct("Difference: {n}", { n: `\u2066${signed(item.difference)}\u2069` })}{item.differenceValue != null && <> · <bdi>{formatMoney(item.differenceValue)}</bdi></>}
          </span>
        )}
      </p>
      {!!item.missingSerials?.length && <p className="mt-1 break-words text-xs text-red-600 dark:text-red-400">{ct("Missing: {serials}", { serials: item.missingSerials.join(", ") })}</p>}
      {!!item.extraSerials?.length && <p className="mt-1 break-words text-xs text-amber-700 dark:text-amber-300">{ct("Not in the books here: {serials}", { serials: item.extraSerials.join(", ") })}</p>}
    </>
  );
}

/** Booked, waiting or rejected: for approvers. */
function Outcome({ item }: { item: Item }) {
  if (item.booking === "WAITING") return <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">{ct("Waiting for approval")}</p>;
  if (item.booking !== "BOOKED" && item.booking !== "REJECTED") return null;
  const name = item.decidedByName ?? "—";
  return (
    <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
      {item.booking === "REJECTED" ? ct("Rejected by {name}; the stock stays as it was", { name })
        : item.decidedByName ? ct("Booked as ADJ-{id}, approved by {name}", { id: item.adjustmentId ?? "", name }) : ct("Booked as ADJ-{id}, within the limits", { id: item.adjustmentId ?? "" })}
      {item.decisionNote && <> · <span className="italic">{item.decisionNote}</span></>}
    </p>
  );
}

/** How often this warehouse's items are counted (INVENTORY:APPROVE). */
function PlanForm({ view, onSaved }: { view: PlanView; onSaved: (view: PlanView) => void }) {
  const [plan, setPlan] = useState<Plan>(view.plan);
  const [busy, setBusy] = useState(false);
  const { workload } = view;
  const number = (key: "classADays" | "classBDays" | "classCDays" | "dailyMax", label: string, max: number) => (
    <div>
      <label className={LABEL} htmlFor={`cc-${key}`}>{ct(label)}</label>
      <input id={`cc-${key}`} type="number" min={1} max={max} required className={INPUT} value={plan[key] ?? ""} onChange={(e) => setPlan({ ...plan, [key]: e.target.value === "" ? null : Number(e.target.value) })} />
    </div>
  );
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const saved = (await axios.put<PlanView>(`${API}/plan`, plan, { params: { warehouseId: view.warehouseId }, ...quiet })).data;
      setPlan(saved.plan);
      onSaved(saved);
      ToasterService.success(ct("Count plan saved"));
    } catch (err) {
      ToasterService.error(ct("The count plan could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={`${CARD} max-w-3xl space-y-4 p-4`} onSubmit={save}>
      <label className={`flex items-center gap-2 ${CARD_TITLE}`}>
        <input type="checkbox" className="h-4 w-4" checked={plan.active} onChange={(e) => setPlan({ ...plan, active: e.target.checked })} /> {ct("Count this warehouse a little every day")}
      </label>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {ct("A list is made each morning of what is due. A items are those that make up the first 80% of the cost of sales of the last 12 months, B the next 15%, C the rest and what didn't sell.")}
      </p>
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {number("classADays", "Count A items every (days)", 730)}
        {number("classBDays", "Count B items every (days)", 730)}
        {number("classCDays", "Count C items every (days)", 730)}
        {number("dailyMax", "Items a day at most", 500)}
      </div>
      <div>
        <p className={LABEL}>{ct("Change the stock without asking when the difference is at most")}</p>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL} htmlFor="cc-autoPercent">{ct("% of the book stock")}</label>
            <input id="cc-autoPercent" type="number" min={0} max={100} step="0.01" required className={INPUT} value={plan.autoPercent ?? ""} onChange={(e) => setPlan({ ...plan, autoPercent: e.target.value === "" ? null : Number(e.target.value) })} />
          </div>
          <div>
            <label className={LABEL} htmlFor="cc-autoAmount">{ct("and worth (company currency)")}</label>
            <input id="cc-autoAmount" type="number" min={0} step="0.01" required className={INPUT} value={plan.autoAmount ?? ""} onChange={(e) => setPlan({ ...plan, autoAmount: e.target.value === "" ? null : Number(e.target.value) })} />
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{ct("Anything larger, a difference in serial numbers and items without a cost wait for someone who didn't count them. 0 in either: everything waits.")}</p>
      </div>
      <fieldset>
        <legend className={LABEL}>{ct("Count on")}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <label key={day} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4" checked={plan.weekDays.includes(day)}
                onChange={(e) => setPlan({ ...plan, weekDays: e.target.checked ? [...plan.weekDays, day].sort() : plan.weekDays.filter((d) => d !== day) })} /> {weekdayName(DAY(day), "long")}
            </label>
          ))}
        </div>
      </fieldset>
      <Notice tone={workload.neededPerDay > (view.plan.dailyMax ?? 0) ? "amber" : "slate"}>
        <p>{ct("In stock here: {a} A, {b} B and {c} C items; {due} due now.", { a: workload.classA, b: workload.classB, c: workload.classC, due: workload.due })}</p>
        <p>{ct("To keep up, about {n} items must be counted each counting day.", { n: formatNumber(workload.neededPerDay, 1) })}
          {workload.neededPerDay > (view.plan.dailyMax ?? 0) && <> {ct("That is more than the most a day, so some C items will wait longer. Raise it, or count less often.")}</>}</p>
      </Notice>
      <button type="submit" className={PRIMARY_BUTTON} disabled={busy || plan.weekDays.length === 0}><Save className="h-4 w-4" /> {busy ? ct("Saving…") : ct("Save the plan")}</button>
    </form>
  );
}

export default function CycleCounts() {
  useLanguage();
  const { canCreate, canApprove } = usePermissions("INVENTORY");
  const { access, user } = useContext(AuthContext);
  const owner = offlineOwner(access.superAdmin ? getSelectedTenant() : access.tenantId, String(user?.userId || user?.id || ""));
  const queued = useQueuedCounts(owner);
  // No connection: when the list shown was downloaded; undefined: it wasn't
  const [offlineFrom, setOfflineFrom] = useState<number | null | undefined>(null);
  const [packAt, setPackAt] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const turn = useRef(0);
  const [products, setProducts] = useState<PackProduct[]>([]);
  const [warehouses, setWarehouses] = useState<PackWarehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [tab, setTab] = useState<"list" | "plan">("list");
  const [lists, setLists] = useState<CountList[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [open, setOpen] = useState<{ item: Item; scanned: ScanMatch<PackProduct> | null } | null>(null);
  const [deciding, setDeciding] = useState<Item | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const loadBase = useCallback(async () => {
    const [savedProducts, savedWarehouses] = await Promise.all([readProductsPack(owner), readWarehousesPack(owner)]).catch(() => [null, null]);
    const [productList, warehouseList] = await Promise.allSettled([fetchProducts(), fetchWarehouses()]);
    if (productList.status === "fulfilled") {
      setProducts(productList.value);
      if (savedProducts) void savePack(owner, "products", productList.value).catch(() => undefined);
    } else if (noAnswer(productList.reason)) setProducts(savedProducts?.data ?? []);
    else ToasterService.error(ct("Could not load the products"));
    const found = warehouseList.status === "fulfilled" ? warehouseList.value : noAnswer(warehouseList.reason) ? savedWarehouses?.data ?? [] : null;
    if (!found) return ToasterService.error(ct("Could not load the warehouses"));
    if (warehouseList.status === "rejected" && !found.length) setOfflineFrom(undefined);
    setWarehouses(found);
    if (found.length) setWarehouseId((now) => now || String(found[0].id));
  }, [owner]);
  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  const showList = useCallback((id: number) => axios.get<Detail>(`${API}/${id}`, quiet).then((r) => setDetail(r.data))
    .catch((err) => ToasterService.error(ct("Could not load the count lists"), apiError(err, ""))), []);

  /** The newest list: from the service, or what was downloaded when there's no connection. */
  const load = useCallback(async (id: string) => {
    // An answer for the warehouse chosen before never shows under this one
    const mine = ++turn.current;
    const pack = await readCountPack<CountList, Detail>(owner, Number(id)).catch(() => null);
    try {
      const newest = await fetchNewest(id);
      if (mine !== turn.current) return;
      setLists(newest.lists);
      setDetail(newest.detail);
      setOfflineFrom(null);
      setPackAt(pack?.at ?? null);
      // Made ready before: kept current
      if (pack) void saveCountPack(owner, Number(id), forDevice(newest)).then((kept) => { if (mine === turn.current) setPackAt(kept.at); }).catch(() => undefined);
    } catch (err) {
      if (mine !== turn.current) return;
      if (noAnswer(err)) {
        setOfflineFrom(pack?.at);
        setPackAt(pack?.at ?? null);
        setLists(pack?.data.lists ?? []);
        setDetail(pack?.data.detail ?? null);
        setTab("list");
        return;
      }
      setLists([]);
      ToasterService.error(ct("Could not load the count lists"), apiError(err, ""));
    }
  }, [owner]);

  useEffect(() => {
    if (!warehouseId) return undefined;
    let current = true;
    setLists(null);
    setDetail(null);
    setPlan(null);
    void load(warehouseId);
    if (canApprove) {
      axios.get<PlanView>(`${API}/plan`, { params: { warehouseId }, ...quiet }).then((r) => { if (current) setPlan(r.data); })
        .catch((err) => { if (current && !noAnswer(err)) ToasterService.error(ct("Could not load the count plan"), apiError(err, "")); });
    }
    return () => { current = false; };
  }, [warehouseId, canApprove, load]);

  const sendNow = useCallback(async () => {
    setSending(true);
    try {
      const sent = await sendQueuedCounts(owner);
      if (sent) ToasterService.success(ct("{n} count(s) sent", { n: sent }));
    } finally {
      setSending(false);
    }
  }, [owner]);
  useEffect(() => {
    void sendNow();
    // Back in reach: what waits goes, and the list is the service's again
    const back = () => {
      void loadBase();
      if (warehouseId) void load(warehouseId);
      void sendNow();
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [sendNow, loadBase, load, warehouseId]);
  // Something went, from here or by itself: the list shows it as counted
  const waitedBefore = useRef(0);
  useEffect(() => {
    if (queued.length < waitedBefore.current && warehouseId) void load(warehouseId);
    waitedBefore.current = queued.length;
  }, [queued.length, warehouseId, load]);
  const queuedOf = useMemo(() => Object.fromEntries(queued.map((q) => [q.itemId, q])) as Record<number, (typeof queued)[number] | undefined>, [queued]);
  const refused = queued.filter((q) => q.refused);
  const toSend = queued.length - refused.length;

  const getReady = async () => {
    setBusy(true);
    try {
      const kept = await downloadCountPack(owner, Number(warehouseId), forDevice(await fetchNewest(warehouseId)));
      setPackAt(kept.at);
      ToasterService.success(ct("This list is on the device: it can be counted without a connection"));
    } catch (err) {
      ToasterService.error(ct("It could not be downloaded"), noAnswer(err) ? "" : apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const productOf = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])) as Record<number, PackProduct | undefined>, [products]);
  const list = detail?.list ?? null;
  const canCount = canCreate && !!list && list.status !== "CLOSED" && list.id === lists?.[0]?.id;
  const offline = offlineFrom !== null;
  const todayMade = !!lists?.some((l) => l.countDate === todayIso());

  const find = (raw: string) => {
    const value = raw.trim();
    if (!value || !detail || !canCount) return;
    const found = matchScan(products, value);
    if (!found) return ToasterService.error(ct("No product with the barcode or code {code}", { code: value }));
    const lines = detail.items.filter((i) => i.productId === found.product.id);
    const item = lines.find((i) => i.status === "OPEN") ?? lines.find((i) => !i.settled);
    if (!item) return ToasterService.error(ct(lines.length ? "{name} is counted and settled" : "{name} is not on this list", { name: found.product.productName ?? value }));
    setOpen({ item, scanned: found });
  };
  useBarcodeScanner(find, tab === "list" && !open && !deciding);

  const makeToday = async () => {
    setBusy(true);
    try {
      const made = (await axios.post<Detail>(`${API}/lists`, null, { params: { warehouseId }, ...quiet })).data;
      if (String(made.list.warehouseId) === warehouseId) {
        setDetail(made);
        setLists((await axios.get<CountList[]>(API, { params: { warehouseId } })).data);
      }
    } catch (err) {
      ToasterService.error(ct("The list could not be made"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const saved = (item: Item) => {
    setOpen(null);
    setDeciding(null);
    if (!detail) return;
    // Shown at once; the list's own figures come from the service
    setDetail({ ...detail, items: detail.items.map((i) => (i.id === item.id ? item : i)) });
    if (detail.list.id === lists?.[0]?.id) void load(warehouseId);
    else void showList(detail.list.id);
  };

  return (
    <>
      <PageMeta title={ct("Cycle Counts")} description="Count a warehouse a little every day" />
      <PageBreadcrumb pageTitle="Cycle Counts" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem]">
            <label className={LABEL} htmlFor="cc-warehouse">{ct("Warehouse")}</label>
            <select id="cc-warehouse" className={INPUT} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              {!warehouseId && <option value="">{ct("Choose the warehouse")}</option>}
              {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.code ? `${w.code} · ` : ""}{w.name}</option>)}
            </select>
          </div>
          {tab === "list" && !offline && lists && lists.length > 0 && (
            <div className="min-w-[14rem]">
              <label className={LABEL} htmlFor="cc-list">{ct("List")}</label>
              <select id="cc-list" className={INPUT} value={list ? String(list.id) : ""} onChange={(e) => void showList(Number(e.target.value))}>
                {lists.map((l) => <option key={l.id} value={String(l.id)}>{formatDate(l.countDate)} · {ct(STATUS[l.id === list?.id ? list.status : l.status])}{(l.id === list?.id ? list.waiting : l.waiting) ? ` · ${ct("{n} waiting for approval", { n: (l.id === list?.id ? list.waiting : l.waiting) ?? 0 })}` : ""}</option>)}
              </select>
            </div>
          )}
          {canApprove && !offline && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm dark:border-gray-700 dark:bg-[#191919]">
              {(["list", "plan"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 font-medium ${tab === k ? "bg-cyan-600 text-white" : "text-slate-600 dark:text-gray-300"}`}>
                  {ct(k === "list" ? "Count list" : "Count plan")}
                </button>
              ))}
            </div>
          )}
          {tab === "list" && canApprove && !offline && plan?.plan.active && lists && !todayMade && (
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void makeToday()}><CalendarPlus className="h-4 w-4" /> {ct("Make today's list")}</button>
          )}
          {tab === "list" && canCreate && !offline && list && (
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} title={packAt ? formatDateTime(new Date(packAt)) : undefined} onClick={() => void getReady()}>
              {packAt ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Download className="h-4 w-4" />} {ct(busy ? "Downloading…" : "Get ready for offline")}
            </button>
          )}
        </div>

        {offline && (
          <Notice tone="amber">{offlineFrom ? ct("You're offline. This is the list downloaded {when}; what you count is kept on this device and sent when the connection is back.", { when: formatDateTime(new Date(offlineFrom)) })
            : ct("You're offline, and this warehouse wasn't made ready for that. Open it with a connection first.")}</Notice>
        )}
        {toSend > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-semibold text-amber-700 dark:text-amber-400">{ct("{n} count(s) on this device wait to be sent.", { n: toSend })}</span>
            <button type="button" className={SECONDARY_BUTTON} disabled={sending} onClick={() => void sendNow()}><Send className="h-4 w-4" /> {ct(sending ? "Sending…" : "Send now")}</button>
          </div>
        )}
        {refused.length > 0 && (
          <ul className={`${CARD} divide-y divide-slate-100 dark:divide-gray-800`}>
            {refused.map((q) => (
              <li key={q.reference} className="flex flex-wrap items-center gap-3 px-3 py-3 text-sm sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800 dark:text-gray-100">{q.title}</p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">{formatDateTime(new Date(q.at))}</p>
                  <p className="text-xs text-red-600 dark:text-red-400">{ct("Refused: {why}", { why: q.refused ?? "" })}</p>
                </div>
                <button type="button" className={SECONDARY_BUTTON} onClick={() => void retryCount(q).then(sendNow)}>{ct("Send again")}</button>
                <button type="button" className={SECONDARY_BUTTON} onClick={() => void discardCount(q)}>{ct("Discard")}</button>
              </li>
            ))}
          </ul>
        )}

        {tab === "plan" && canApprove && (plan ? <PlanForm key={plan.warehouseId} view={plan} onSaved={setPlan} /> : <p className="text-sm text-slate-400">{ct("Loading…")}</p>)}

        {tab === "list" && (!detail || !list ? (offlineFrom === undefined ? null :
          <div className={`${CARD} px-4 py-10 text-center text-sm text-slate-500 dark:text-gray-400`}>
            {warehouseId && lists === null ? ct("Loading…") : <><p className="font-semibold">{ct("No count list yet")}</p><p>{ct("Lists are made each morning once the count plan of this warehouse is switched on.")}</p></>}
          </div>
        ) : (
          <>
            <p className="text-sm text-slate-700 dark:text-gray-200" role="status">
              <span className="font-semibold">{ct("{date}: {counted} of {total} counted", { date: formatDate(list.countDate), counted: list.counted, total: list.total })}</span>
              {list.differences != null && list.differences > 0 && <span className="text-red-600 dark:text-red-400"> · {ct("{n} with a difference", { n: list.differences })}</span>}
              {!!list.waiting && <span className="font-semibold text-amber-700 dark:text-amber-400"> · {ct("{n} waiting for approval", { n: list.waiting })}</span>}
            </p>
            {canCount && (
              <>
                <form className="flex max-w-xl items-end gap-2" onSubmit={(e) => { e.preventDefault(); find(code); setCode(""); }}>
                  <div className="flex-1">
                    <label className={LABEL} htmlFor="cc-code">{ct("Scan or type a barcode or product code")}</label>
                    <input id="cc-code" className={INPUT} value={code} autoComplete="off" placeholder={ct("Scan, or type and press Enter")} onChange={(e) => setCode(e.target.value)} />
                  </div>
                  <CameraScanButton onScan={find} />
                </form>
                <p className="text-xs text-slate-500 dark:text-gray-400">{ct("Tap an item, or scan it, and enter what is there. The list doesn't show what the books say, so count everything you find.")}</p>
              </>
            )}
            {canApprove && <p className="text-xs text-slate-500 dark:text-gray-400">{ct("A difference within the plan's limits changes the stock at once. A larger one waits here and on Approvals for someone who didn't count it.")}</p>}

            <ul className={`${CARD} divide-y divide-slate-100 dark:divide-gray-800`}>
              {detail.items.map((item) => {
                const kept = queuedOf[item.id];
                const waits = !!kept && !kept.refused;
                const counted = item.status === "COUNTED";
                return (
                  <li key={item.id} className="flex items-start gap-3 px-3 py-3 sm:px-4">
                    {waits ? <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" /> : counted ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300 dark:text-gray-600" />}
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium text-slate-800 dark:text-gray-100">{nameOf(productOf[item.productId], item.productId)}</p>
                      <p className="flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-gray-400">
                        <span><bdi dir={item.bins ? "ltr" : undefined}>{item.bins ?? ct("Not in a bin")}</bdi></span>
                        {item.tracking === "BATCH" && <span>{item.batchNumber ? ct("Batch {batch}", { batch: item.batchNumber }) : ct("Outside any batch")}</span>}
                        {item.tracking === "SERIAL" && <span>{ct("By serial number")}</span>}
                        {item.abcClass && <span>{ct("Class {letter}", { letter: item.abcClass })}</span>}
                      </p>
                      <div className="mt-1">
                        {waits ? <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">{ct("Counted, waiting to be sent")}</p>
                          : counted ? <Results item={item} />
                          : item.booking === "RECOUNT" || item.recountNote ? <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">{ct("Count it again")}{item.recountNote && <>: <span className="font-normal italic">{item.recountNote}</span></>}</p>
                            : <p className="text-xs text-slate-400">{ct(item.status === "SKIPPED" ? "Not counted" : "To count")}</p>}
                        {!waits && <Outcome item={item} />}
                      </div>
                      {item.note && <p className="mt-1 text-xs italic text-slate-500 dark:text-gray-400">{item.note}</p>}
                    </div>
                    {canApprove && !offline && !waits && item.booking === "WAITING" && <button type="button" className={PRIMARY_BUTTON} onClick={() => setDeciding(item)}>{ct("Decide")}</button>}
                    {canCount && !item.settled && <button type="button" className={counted || waits ? SECONDARY_BUTTON : PRIMARY_BUTTON} onClick={() => setOpen({ item, scanned: null })}>{ct(counted || waits ? "Count again" : "Count")}</button>}
                  </li>
                );
              })}
            </ul>
          </>
        ))}
      </div>
      {open && list && (
        <CountSheet key={open.item.id} owner={owner} onKept={() => setOpen(null)} listId={list.id} item={open.item} product={productOf[open.item.productId]} products={products} scanned={open.scanned} onClose={() => setOpen(null)} onSaved={saved} />
      )}
      {deciding && list && <DecisionSheet key={`d${deciding.id}`} listId={list.id} item={deciding} product={productOf[deciding.productId]} onClose={() => setDeciding(null)} onSaved={saved} />}
    </>
  );
}
