import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { AlertTriangle, BellRing, ChevronDown, ChevronRight, FlaskConical, Landmark, Plus, RefreshCw, Save, Trash2, X, Zap } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMoney, monthNames } from "../../company/format";
import { useTheme } from "../../context/ThemeContext";
import { usePermissions } from "../../access/usePermissions";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { QUIET, withDates } from "./corporateTax/corporateTaxShared";
import { askConfirm } from "../../Services/dialogs";

const BASE = "/v1/api/invoice/cash-flow";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

type Kind = "RECEIVABLES" | "CHEQUES_RECEIVED" | "RECURRING" | "PAYABLES" | "CHEQUES_ISSUED" | "PAYROLL" | "CORPORATE_TAX" | "ONE_OFF"
  | "VAT" | "PURCHASE_ORDERS" | "SALES_ORDERS" | "FINANCE_REPAYMENTS" | "FINANCE_DUE";
interface Changed { change: number; what: "MOVED" | "AMOUNT" | "ADDED" | "LEFT_OUT"; wasDate: string | null; wasAmount: number | null }
interface Item {
  kind: Kind; id: number | null; reference: string | null; party: string | null; partyId: number | null; dueDate: string | null; expectedDate: string | null;
  week: number; currency: string; amount: number; companyAmount: number; overdue: boolean; note: string | null; changed: Changed | null;
}
interface Week { week: number; from: string; to: string; opening: number; inflows: number; outflows: number; closing: number; belowMinimum: boolean; byKind: Record<string, number> }
interface Account { id: number | null; name: string; kind: string; currency: string; balance: number }
interface Forecast {
  asOf: string; until: string; currency: string; minimumBalance: number; openingBalance: number; accounts: Account[]; weeks: Week[]; items: Item[];
  totalInflows: number; totalOutflows: number; closingBalance: number; lowestBalance: number; lowestWeekFrom: string; firstWeekBelowMinimum: string | null;
  doubtful: Item[]; doubtfulTotal: number; laterInflows: number; laterOutflows: number; notes: string[];
}

// What if (LEAD-11): changes tried on today's forecast, nothing saved
type ChangeType = "CUSTOMER_LATE" | "VENDOR_LATE" | "MOVE" | "SALARIES" | "ONE_OFF";
interface Draft {
  key: number; type: ChangeType; partyId: string; days: string; earlier: boolean; noPayment: boolean; item: string; date: string;
  fromMonth: string; percent: string; amount: string; label: string; direction: "IN" | "OUT";
}
interface Effect { change: number; type: ChangeType; items: number; endChange: number }
interface Scenario { base: Forecast; scenario: Forecast; leftOut: Item[]; effects: Effect[] }

// What ifs kept by name, the stress test and the Monday check (LEAD-11 step 3)
interface ChangeBody {
  type: ChangeType; partyId?: number | null; days?: number | null; noPayment?: boolean | null; kind?: Kind | null; id?: number | null;
  dueDate?: string | null; reference?: string | null; date?: string | null; percent?: number | null; amount?: number | null;
  fromMonth?: string | null; label?: string | null; direction?: "IN" | "OUT" | null;
}
interface Saved { id: number; name: string; weeks: number; minimumBalance: number; changes: ChangeBody[]; watched: boolean; alertOpen: boolean }
interface Skipped { change: number; type: ChangeType | null; reason: "PASSED" | "GONE" | "INVALID"; what: string | null }
interface Opened { saved: Saved; scenario: Scenario; changes: ChangeBody[]; skipped: Skipped[] }
interface Watch { watchForecast: boolean; watchStress: boolean; weeks: number; minimumBalance: number; checkedOn: string | null; openAlerts: string[] }
interface Status {
  key: string; scenarioId: number | null; name: string; weeks: number; minimumBalance: number; currency: string | null; lowestBalance: number | null;
  lowestWeekFrom: string | null; firstWeekBelowMinimum: string | null; skipped: Skipped[]; alertOpen: boolean; error: string | null;
}
const WEEKS = [4, 8, 13, 26];

const KIND: Record<Kind, string> = {
  RECEIVABLES: "Customer invoices", CHEQUES_RECEIVED: "Cheques received", RECURRING: "Recurring invoices",
  PAYABLES: "Vendor bills", CHEQUES_ISSUED: "Cheques issued", PAYROLL: "Payroll",
  CORPORATE_TAX: "Corporate Tax", ONE_OFF: "One-off amount",
  // LEAD-11 step 2: what the books don't hold yet
  VAT: "VAT / GST due", PURCHASE_ORDERS: "Purchase orders", SALES_ORDERS: "Sales orders",
  // LEAD-15: finance partners
  FINANCE_REPAYMENTS: "Repayments to finance partners", FINANCE_DUE: "Due from finance partners",
};
// References that carry a period's dates (shown in the company's date format)
const DATED: Kind[] = ["CORPORATE_TAX", "VAT"];
const reference = (i: Item) => (DATED.includes(i.kind) ? withDates(i.reference ?? "") : i.reference);

// How the company files VAT / GST: the forecast counts the tax on its return's due date
type VatPeriod = "MONTHLY" | "QUARTERLY" | "NONE";
interface VatSettings { vatPeriod: VatPeriod; vatFirstMonth: number; saved: boolean; country: string | null }
const VAT_PERIODS: { value: VatPeriod; label: string }[] = [
  { value: "MONTHLY", label: "Monthly" }, { value: "QUARTERLY", label: "Quarterly" }, { value: "NONE", label: "No VAT / GST" },
];
const CHANGES: { type: ChangeType; label: string }[] = [
  { type: "CUSTOMER_LATE", label: "A customer pays late" },
  { type: "VENDOR_LATE", label: "Pay vendors later or earlier" },
  { type: "MOVE", label: "Move a payment" },
  { type: "SALARIES", label: "Salaries change" },
  { type: "ONE_OFF", label: "One-off amount" },
];
const MAX_CHANGES = 20;
// Validated for both themes: the balance in cyan, weeks under the minimum in rose (also labelled); the forecast under a
// what if is a dashed slate line (named in the legend, so never told apart by colour alone)
const COLORS = {
  light: { line: "#0891b2", base: "#64748b", below: "#e11d48", grid: "#e2e8f0", axis: "#64748b", surface: "#ffffff" },
  dark: { line: "#0891b2", base: "#9ca3af", below: "#f43f5e", grid: "#2a2a2a", axis: "#9ca3af", surface: "#191919" },
};

// Notes come joined with "; " (e.g. "Not delivered yet; usually pays 5 days late (3 invoices)"): each part is translated
const LATE_NOTE = /^usually pays (\d+) days late \((\d+) invoices?\)$/;
const AVERAGE_NOTE = /^no history: customers pay (\d+) days late on average$/;
const noteText = (note: string) => note.split("; ").map((part) => {
  const late = LATE_NOTE.exec(part);
  if (late) {
    return late[2] === "1" ? t("usually pays {days} days late (1 invoice)", { days: late[1] })
      : t("usually pays {days} days late ({count} invoices)", { days: late[1], count: late[2] });
  }
  const average = AVERAGE_NOTE.exec(part);
  return average ? t("no history: customers pay {days} days late on average", { days: average[1] }) : t(part);
}).join("; ");

const itemKey = (i: Item) => `${i.kind}|${i.id ?? ""}|${i.dueDate ?? ""}|${i.reference ?? ""}`;
const thisMonth = () => new Date().toISOString().slice(0, 7);
let nextKey = 1;

// A kept (or ready-made) change back in the what if's form
const draftOf = (c: ChangeBody): Draft => ({
  key: nextKey++, type: c.type, partyId: c.partyId != null ? String(c.partyId) : "", days: c.days != null ? String(Math.abs(c.days)) : "30",
  earlier: (c.days ?? 0) < 0, noPayment: !!c.noPayment,
  item: c.type === "MOVE" ? `${c.kind ?? ""}|${c.id ?? ""}|${c.dueDate ?? ""}|${c.reference ?? ""}` : "", date: c.date ?? "",
  fromMonth: c.fromMonth ?? thisMonth(), percent: c.percent != null ? String(c.percent) : "", amount: c.amount != null ? String(c.amount) : "",
  label: c.label ?? "", direction: c.direction ?? "OUT",
});
const skippedText = (s: Skipped) => {
  const what = s.what ? (s.type === "MOVE" ? withDates(s.what) : s.what) : t("A change");
  if (s.reason === "PASSED") return t("{what}: its date has passed", { what });
  if (s.reason === "GONE") return t("{what}: no longer in the forecast within these weeks", { what });
  return t("{what}: can't be tried any more", { what });
};

/**
 * Cash-flow forecast (backlog 7.2.3): the money in the bank and cash accounts today, then week by week from what the
 * books already expect: customer invoices (moved by how late each customer usually pays), cheques, recurring invoices,
 * vendor bills, payroll and UAE Corporate Tax. Every amount comes from a document listed under its week. What if
 * (LEAD-11) tries changes on the same forecast and shows both; nothing changes in the books. Step 3: what ifs kept by
 * name (INVOICE:UPDATE), the ready-made stress test, and the Monday check that raises a bell alert when cash falls short.
 */
export default function CashFlowForecast() {
  const { theme } = useTheme();
  const palette = theme === "dark" ? COLORS.dark : COLORS.light;
  const [weeks, setWeeks] = useState(13);
  const [minimumInput, setMinimumInput] = useState("");
  const [minimum, setMinimum] = useState("");
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  // The changes last tried: the what if is worked out again with them when the weeks or the minimum change
  const [tried, setTried] = useState<unknown[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<number | null>(1);
  const [vat, setVat] = useState<VatSettings | null>(null);
  const { canUpdate } = usePermissions("INVOICE");
  // Kept what ifs: the one opened, the name and Monday tick it is saved with, and what couldn't be tried again
  const [kept, setKept] = useState<Saved[]>([]);
  const [current, setCurrent] = useState<Saved | null>(null);
  const [name, setName] = useState("");
  const [watched, setWatched] = useState(false);
  const [skipped, setSkipped] = useState<Skipped[]>([]);
  // The Monday check: what is watched (as saved, and as edited) and what a check now finds
  const [watch, setWatch] = useState<Watch | null>(null);
  const [watchForm, setWatchForm] = useState({ watchForecast: false, watchStress: false, weeks: 13, minimum: "" });
  const [statuses, setStatuses] = useState<Status[] | null>(null);
  const [checking, setChecking] = useState(false);
  // An opened what if arrives worked out: the reload its new weeks, minimum and changes would start is skipped once
  const skipLoad = useRef(false);

  const load = useCallback(() => {
    setLoading(true);
    const minimumBalance = minimum === "" ? undefined : Number(minimum);
    const request = tried
      // quiet: a what if saves nothing, so no "Saved successfully"
      ? axios.post<Scenario>(`${BASE}/scenario`, { weeks, minimumBalance, changes: tried }, QUIET).then((r) => { setForecast(r.data.base); setScenario(r.data); })
      : axios.get<Forecast>(`${BASE}/forecast`, { params: { weeks, minimumBalance } }).then((r) => { setForecast(r.data); setScenario(null); });
    request
      .catch((err) => {
        if (tried) {
          setTried(null);
          ToasterService.error(t("The what if could not be worked out"), apiError(err, t("Please try again.")));
        } else {
          setForecast(null);
          ToasterService.error(t("The cash-flow forecast could not be worked out"), apiError(err, t("Please try again.")));
        }
      })
      .finally(() => setLoading(false));
  }, [weeks, minimum, tried]);
  useEffect(() => {
    if (skipLoad.current) { skipLoad.current = false; return; }
    load();
  }, [load]);
  const loadKept = useCallback(() => {
    axios.get<Saved[]>(`${BASE}/scenarios`, QUIET).then((r) => setKept(r.data)).catch(() => setKept([]));
  }, []);
  useEffect(() => { loadKept(); }, [loadKept]);
  const showWatch = (w: Watch) => {
    setWatch(w);
    setWatchForm({ watchForecast: w.watchForecast, watchStress: w.watchStress, weeks: w.weeks, minimum: w.minimumBalance ? String(w.minimumBalance) : "" });
  };
  useEffect(() => {
    axios.get<Watch>(`${BASE}/watch`, QUIET).then((r) => showWatch(r.data)).catch(() => setWatch(null));
  }, []);
  // VAT period: shown with the forecast; without it the forecast still works
  useEffect(() => {
    axios.get<VatSettings>(`${BASE}/settings`, QUIET).then((r) => setVat(r.data)).catch(() => setVat(null));
  }, []);
  const saveVat = (vatPeriod: VatPeriod, vatFirstMonth: number) => {
    axios.put<VatSettings>(`${BASE}/settings`, { vatPeriod, vatFirstMonth })
      .then((r) => { setVat(r.data); load(); })
      .catch((err) => ToasterService.error(t("The VAT period could not be saved"), apiError(err, t("Please try again."))));
  };
  // India's GST quarters are fixed (April to June…): no first month to choose there
  const quartersFrom = vat?.vatPeriod === "QUARTERLY" && vat.country !== "IN";
  // The minimum is applied once typing pauses, not on every key
  useEffect(() => {
    const timer = window.setTimeout(() => setMinimum(minimumInput), 500);
    return () => window.clearTimeout(timer);
  }, [minimumInput]);

  const view = scenario?.scenario ?? forecast;
  const money = useCallback((value: number) => formatMoney(value, { currency: forecast?.currency }), [forecast?.currency]);
  const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${money(Math.abs(value))}`;
  const chart = useMemo(() => (view?.weeks ?? []).map((w, n) => ({ ...w, label: formatDate(w.from), baseClosing: scenario ? scenario.base.weeks[n]?.closing : undefined })), [view, scenario]);
  const itemsOf = (week: number) => (view?.items ?? []).filter((i) => i.week === week);

  // Who and what the changes can name: from today's forecast
  const parties = useCallback((kinds: Kind[]) => {
    const seen = new Map<number, string>();
    (forecast?.items ?? []).forEach((i) => { if (kinds.includes(i.kind) && i.partyId != null && !seen.has(i.partyId)) seen.set(i.partyId, i.party ?? `#${i.partyId}`); });
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [forecast]);
  // A late customer or vendor moves their orders too
  const customers = useMemo(() => parties(["RECEIVABLES", "RECURRING", "SALES_ORDERS"]), [parties]);
  const vendors = useMemo(() => parties(["PAYABLES", "PURCHASE_ORDERS"]), [parties]);
  const payments = forecast?.items ?? [];

  const add = (type: ChangeType) => setDrafts((list) => list.length >= MAX_CHANGES ? list : [...list, {
    key: nextKey++, type, partyId: "", days: "30", earlier: false, noPayment: false, item: "", date: "", fromMonth: thisMonth(),
    percent: "", amount: "", label: "", direction: "OUT",
  }]);
  const edit = (key: number, patch: Partial<Draft>) => setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const remove = (key: number) => setDrafts((list) => list.filter((d) => d.key !== key));

  const body = (d: Draft) => {
    const party = d.partyId === "" ? null : Number(d.partyId);
    const number = (value: string) => (value.trim() === "" ? null : Number(value));
    switch (d.type) {
      case "CUSTOMER_LATE": return { type: d.type, partyId: party, days: d.noPayment ? null : Number(d.days), noPayment: d.noPayment };
      case "VENDOR_LATE": return { type: d.type, partyId: party, days: (d.earlier ? -1 : 1) * Number(d.days) };
      case "MOVE": {
        const item = payments.find((i) => itemKey(i) === d.item);
        return { type: d.type, kind: item?.kind ?? null, id: item?.id ?? null, dueDate: item?.dueDate ?? null, reference: item?.reference ?? null, date: d.date || null };
      }
      case "SALARIES": return { type: d.type, fromMonth: d.fromMonth, percent: number(d.percent), amount: number(d.amount) };
      case "ONE_OFF": return { type: d.type, label: d.label, date: d.date || null, amount: number(d.amount), direction: d.direction };
    }
  };
  const tryIt = () => { setSkipped([]); setTried(drafts.map(body)); };
  const clear = () => { setTried(null); setScenario(null); setSkipped([]); };

  // A kept what if, worked out on today's forecast with its own weeks and minimum
  const openKept = (id: number) => {
    setLoading(true);
    axios.post<Opened>(`${BASE}/scenarios/${id}/open`, {}, QUIET)
      .then((r) => {
        const o = r.data;
        const keep = o.saved.minimumBalance ? String(o.saved.minimumBalance) : "";
        skipLoad.current = true;
        setWeeks(o.saved.weeks);
        setMinimumInput(keep);
        setMinimum(keep);
        setDrafts(o.changes.map(draftOf));
        setTried(o.changes);
        setForecast(o.scenario.base);
        setScenario(o.scenario);
        setCurrent(o.saved);
        setName(o.saved.name);
        setWatched(o.saved.watched);
        setSkipped(o.skipped);
      })
      .catch((err) => ToasterService.error(t("The what if could not be opened"), apiError(err, t("Please try again."))))
      .finally(() => setLoading(false));
  };
  // The ready-made stress test on this forecast: its changes go into the what if and are tried
  const stressTest = () => {
    axios.get<ChangeBody[]>(`${BASE}/stress-test`, { ...QUIET, params: { weeks } })
      .then((r) => {
        if (r.data.length === 0) {
          ToasterService.info(t("Nothing to stress"), t("There are no customer amounts, VAT or salaries in these weeks."));
          return;
        }
        setDrafts(r.data.map(draftOf));
        setSkipped([]);
        setCurrent(null);
        setName("");
        setWatched(false);
        setTried(r.data);
      })
      .catch((err) => ToasterService.error(t("The stress test could not be worked out"), apiError(err, t("Please try again."))));
  };
  const saveKept = async () => {
    const request = { name: name.trim(), weeks, minimumBalance: minimum === "" ? 0 : Number(minimum), changes: drafts.map(body), watched };
    const same = kept.find((s) => s.name.toLowerCase() === request.name.replace(/\s+/g, " ").toLowerCase());
    if (same && same.id !== current?.id && !await askConfirm(t("Replace the kept what if \"{name}\"?", { name: same.name }))) return;
    (same ? axios.put<Saved>(`${BASE}/scenarios/${same.id}`, request) : axios.post<Saved>(`${BASE}/scenarios`, request))
      .then((r) => { setCurrent(r.data); setName(r.data.name); loadKept(); })
      .catch((err) => ToasterService.error(t("The what if could not be kept"), apiError(err, t("Please try again."))));
  };
  const deleteKept = async () => {
    if (!current || !await askConfirm(t("Delete the kept what if \"{name}\"?", { name: current.name }), "Delete")) return;
    axios.delete(`${BASE}/scenarios/${current.id}`)
      .then(() => { setCurrent(null); setName(""); setWatched(false); loadKept(); })
      .catch((err) => ToasterService.error(t("The what if could not be deleted"), apiError(err, t("Please try again."))));
  };
  const saveWatch = () => {
    axios.put<Watch>(`${BASE}/watch`, {
      watchForecast: watchForm.watchForecast, watchStress: watchForm.watchStress, weeks: watchForm.weeks,
      minimumBalance: watchForm.minimum === "" ? 0 : Number(watchForm.minimum),
    })
      .then((r) => { showWatch(r.data); setStatuses(null); })
      .catch((err) => ToasterService.error(t("The Monday check could not be saved"), apiError(err, t("Please try again."))));
  };
  const checkNow = () => {
    setChecking(true);
    axios.get<Status[]>(`${BASE}/watch/check`, QUIET)
      .then((r) => setStatuses(r.data))
      .catch((err) => ToasterService.error(t("The check could not be worked out"), apiError(err, t("Please try again."))))
      .finally(() => setChecking(false));
  };
  const watchChanged = watch !== null && (watch.watchForecast !== watchForm.watchForecast || watch.watchStress !== watchForm.watchStress
    || watch.weeks !== watchForm.weeks || String(watch.minimumBalance || "") !== watchForm.minimum);
  const statusName = (s: Status) => (s.key === "FORECAST" ? t("The forecast") : s.key === "STRESS" ? t("The stress test") : s.name);

  const tile = (label: string, value: number, hint?: string, tone = "", was?: number) => (
    <div className={`${CARD} p-4`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{t(label)}</p>
      <p className={`mt-1 text-xl font-semibold ${tone || "text-slate-900 dark:text-white"}`}>{money(value)}</p>
      {was !== undefined && was !== value && <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-gray-400">{t("forecast {amount} ({change})", { amount: money(was), change: signed(value - was) })}</p>}
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );

  const BalanceTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: Week & { baseClosing?: number } }[] }) => {
    if (!active || !payload?.length) return null;
    const w = payload[0].payload;
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-gray-700 dark:bg-[#222222]">
        <p className="font-semibold text-slate-800 dark:text-white">{t("Week {n}", { n: w.week })} · {formatDate(w.from)} – {formatDate(w.to)}</p>
        <p className="text-slate-600 dark:text-gray-300">{t("Money in")}: {money(w.inflows)}</p>
        <p className="text-slate-600 dark:text-gray-300">{t("Money out")}: {money(w.outflows)}</p>
        <p className="font-semibold text-slate-800 dark:text-white">{t("Balance at the end")}: {money(w.closing)}</p>
        {w.baseClosing !== undefined && <p className="text-slate-600 dark:text-gray-300">{t("Forecast")}: {money(w.baseClosing)} ({signed(w.closing - w.baseClosing)})</p>}
        {w.belowMinimum && <p className="mt-0.5 font-semibold text-rose-600 dark:text-rose-400">{t("Below the minimum")}</p>}
      </div>
    );
  };

  // What a what if did to an amount, in words
  const changedText = (i: Item) => {
    const c = i.changed;
    if (!c) return null;
    const parts: string[] = [];
    if (c.what === "ADDED") parts.push(t("added in the what if"));
    if (c.what === "LEFT_OUT") parts.push(t("left out in the what if"));
    if (c.wasDate && c.wasDate !== i.expectedDate && c.what !== "LEFT_OUT") parts.push(t("moved from {date}", { date: formatDate(c.wasDate) }));
    if (c.wasAmount != null && c.wasAmount !== i.amount) parts.push(t("was {amount}", { amount: money(c.wasAmount) }));
    return parts.length ? `${t("Change {n}", { n: c.change })}: ${parts.join(", ")}` : null;
  };

  const effectText = (e: Effect) => e.items === 0
    ? t("Nothing in the forecast matches this change.")
    : t("{n} amount(s); the balance at the end {change}", { n: e.items, change: e.endChange === 0 ? t("doesn't change") : signed(e.endChange) });

  const changeFields = (d: Draft) => {
    switch (d.type) {
      case "CUSTOMER_LATE":
        return (
          <>
            <label className={`${LABEL} w-56`}>{t("Customer")}
              <select className={`${INPUT} mt-1`} value={d.partyId} onChange={(e) => edit(d.key, { partyId: e.target.value })}>
                <option value="">{t("Every customer")}</option>
                {customers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className={`${LABEL} w-32`}>{t("Days later")}
              <input className={`${INPUT} mt-1`} type="number" min={1} max={365} value={d.days} disabled={d.noPayment} onChange={(e) => edit(d.key, { days: e.target.value })} />
            </label>
            <label className="flex items-center gap-1.5 self-center pt-4 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={d.noPayment} onChange={(e) => edit(d.key, { noPayment: e.target.checked })} />{t("Doesn't pay within these weeks")}
            </label>
          </>
        );
      case "VENDOR_LATE":
        return (
          <>
            <label className={`${LABEL} w-56`}>{t("Vendor")}
              <select className={`${INPUT} mt-1`} value={d.partyId} onChange={(e) => edit(d.key, { partyId: e.target.value })}>
                <option value="">{t("Every vendor")}</option>
                {vendors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className={`${LABEL} w-32`}>{t("Pay")}
              <select className={`${INPUT} mt-1`} value={d.earlier ? "earlier" : "later"} onChange={(e) => edit(d.key, { earlier: e.target.value === "earlier" })}>
                <option value="later">{t("later")}</option>
                <option value="earlier">{t("earlier")}</option>
              </select>
            </label>
            <label className={`${LABEL} w-28`}>{t("Days")}
              <input className={`${INPUT} mt-1`} type="number" min={1} max={365} value={d.days} onChange={(e) => edit(d.key, { days: e.target.value })} />
            </label>
          </>
        );
      case "MOVE":
        return (
          <>
            <label className={`${LABEL} min-w-[16rem] flex-1`}>{t("Payment")}
              <select className={`${INPUT} mt-1`} value={d.item} onChange={(e) => edit(d.key, { item: e.target.value })}>
                <option value="">{t("Choose a payment")}</option>
                {payments.map((i) => (
                  <option key={itemKey(i)} value={itemKey(i)}>
                    {[t(KIND[i.kind]), reference(i), i.party, i.expectedDate ? formatDate(i.expectedDate) : null, signed(i.companyAmount)].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${LABEL} w-44`}>{t("New date")}
              <input className={`${INPUT} mt-1`} type="date" min={forecast?.asOf} value={d.date} onChange={(e) => edit(d.key, { date: e.target.value })} />
            </label>
          </>
        );
      case "SALARIES":
        return (
          <>
            <label className={`${LABEL} w-40`}>{t("From the month")}
              <input className={`${INPUT} mt-1`} type="month" value={d.fromMonth} onChange={(e) => edit(d.key, { fromMonth: e.target.value })} />
            </label>
            <label className={`${LABEL} w-32`}>{t("Change %")}
              <input className={`${INPUT} mt-1`} type="number" min={-100} max={500} placeholder="10" value={d.percent} onChange={(e) => edit(d.key, { percent: e.target.value })} />
            </label>
            <label className={`${LABEL} w-44`}>{t("And an amount a month")}
              <input className={`${INPUT} mt-1`} type="number" placeholder="0" value={d.amount} onChange={(e) => edit(d.key, { amount: e.target.value })} />
            </label>
          </>
        );
      case "ONE_OFF":
        return (
          <>
            <label className={`${LABEL} min-w-[12rem] flex-1`}>{t("Name")}
              <input className={`${INPUT} mt-1`} maxLength={80} placeholder={t("e.g. Bank loan, Eid bonus, VAT")} value={d.label} onChange={(e) => edit(d.key, { label: e.target.value })} />
            </label>
            <label className={`${LABEL} w-36`}>{t("In or out")}
              <select className={`${INPUT} mt-1`} value={d.direction} onChange={(e) => edit(d.key, { direction: e.target.value as "IN" | "OUT" })}>
                <option value="IN">{t("Money in")}</option>
                <option value="OUT">{t("Money out")}</option>
              </select>
            </label>
            <label className={`${LABEL} w-36`}>{t("Amount")}
              <input className={`${INPUT} mt-1`} type="number" min={0} value={d.amount} onChange={(e) => edit(d.key, { amount: e.target.value })} />
            </label>
            <label className={`${LABEL} w-44`}>{t("Date")}
              <input className={`${INPUT} mt-1`} type="date" min={forecast?.asOf} value={d.date} onChange={(e) => edit(d.key, { date: e.target.value })} />
            </label>
          </>
        );
    }
  };

  const leftOutTotal = (scenario?.leftOut ?? []).filter((i) => i.expectedDate && view && i.expectedDate <= view.until).reduce((s, i) => s + i.companyAmount, 0);
  const columns = scenario ? 7 : 5;

  return (
    <>
      <PageMeta title={t("Cash Flow Forecast")} description="Money in the bank week by week from what the books expect" />
      <PageBreadcrumb pageTitle="Cash Flow Forecast" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {t("The money in your bank and cash accounts today, then week by week from what the books already expect: customer invoices (moved by how late each customer usually pays), cheques, recurring invoices, vendor bills and payroll; and what they don't hold yet: VAT / GST on its due date, purchase orders not billed and sales orders not invoiced. Open a week to see each amount and where it comes from.")}
        </p>

        <section className={`${CARD} flex flex-wrap items-end gap-3 p-4`}>
          <label className="w-40 text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Look ahead")}
            <select className={`${INPUT} mt-1`} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
              {[4, 8, 13, 26].map((n) => <option key={n} value={n}>{t("{n} weeks", { n })}</option>)}
            </select>
          </label>
          <label className="w-56 text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Keep at least (optional)")}
            <input className={`${INPUT} mt-1`} type="number" min={0} value={minimumInput} placeholder="0" onChange={(e) => setMinimumInput(e.target.value)} />
          </label>
          {vat && (
            <label className="w-44 text-xs font-semibold text-slate-600 dark:text-gray-300" title={canUpdate ? undefined : t("You can't change this")}>{t("VAT period")}
              <select className={`${INPUT} mt-1`} value={vat.vatPeriod} disabled={!canUpdate || loading}
                onChange={(e) => saveVat(e.target.value as VatPeriod, vat.vatFirstMonth || 1)}>
                {VAT_PERIODS.map((p) => <option key={p.value} value={p.value}>{t(p.label)}</option>)}
              </select>
            </label>
          )}
          {vat && quartersFrom && (
            <label className="w-44 text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Quarters start in")}
              <select className={`${INPUT} mt-1`} value={vat.vatFirstMonth} disabled={!canUpdate || loading}
                onChange={(e) => saveVat("QUARTERLY", Number(e.target.value))}>
                {monthNames("long").slice(0, 3).map((name, n) => <option key={name} value={n + 1}>{name}</option>)}
              </select>
            </label>
          )}
          <button type="button" className={SECONDARY_BUTTON} onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {t("Work out again")}
          </button>
          {forecast && <span className="ms-auto text-xs text-slate-400">{t("{from} to {to}, in {currency}", { from: formatDate(forecast.asOf), to: formatDate(forecast.until), currency: forecast.currency })}</span>}
        </section>

        {forecast && (
          <section className={`${CARD} space-y-3 p-4`} aria-label={t("What if")}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`${CARD_TITLE} flex items-center gap-1.5`}><FlaskConical className="h-4 w-4 text-slate-400" />{t("What if")}</h2>
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("Try changes on this forecast to see what they do to the balance. Nothing changes in the books; keep a what if by name to open it again.")}</p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className={`${LABEL} w-64`}>{t("Kept what ifs")}
                <select className={`${INPUT} mt-1`} value={current?.id ?? ""} disabled={loading || kept.length === 0}
                  onChange={(e) => { if (e.target.value) openKept(Number(e.target.value)); }}>
                  <option value="">{kept.length === 0 ? t("None kept yet") : t("Open one…")}</option>
                  {kept.map((s) => (
                    <option key={s.id} value={s.id}>{[s.name, s.watched ? t("checked on Mondays") : null, s.alertOpen ? t("warning out") : null].filter(Boolean).join(" · ")}</option>
                  ))}
                </select>
              </label>
              <button type="button" className={SECONDARY_BUTTON} onClick={stressTest} disabled={loading}><Zap className="h-4 w-4" /> {t("Stress test")}</button>
              <span className="self-center text-xs text-slate-500 dark:text-gray-400">{t("The three biggest customers pay 30 days late, and salaries and VAT go out in the same week.")}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CHANGES.map((c) => (
                <button key={c.type} type="button" className={SECONDARY_BUTTON} onClick={() => add(c.type)} disabled={drafts.length >= MAX_CHANGES}>
                  <Plus className="h-4 w-4" /> {t(c.label)}
                </button>
              ))}
            </div>
            {drafts.length > 0 && (
              <ol className="space-y-2">
                {drafts.map((d, n) => {
                  const effect = scenario && tried?.length === drafts.length ? scenario.effects.find((e) => e.change === n + 1) : undefined;
                  return (
                    <li key={d.key} className="rounded-lg border border-slate-200 p-3 dark:border-gray-700">
                      <div className="flex flex-wrap items-end gap-3">
                        <span className="w-44 self-center text-sm font-semibold text-slate-700 dark:text-gray-200">{n + 1}. {t(CHANGES.find((c) => c.type === d.type)!.label)}</span>
                        {changeFields(d)}
                        <button type="button" className={`${ROW_ICON_BUTTON_DANGER} ms-auto self-center`} onClick={() => remove(d.key)} aria-label={t("Remove the change")} title={t("Remove the change")}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {effect && <p className="mt-1.5 text-xs text-slate-500 dark:text-gray-400">{effectText(effect)}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={PRIMARY_BUTTON} onClick={tryIt} disabled={loading || drafts.length === 0}>{t("Try it")}</button>
              {scenario && <button type="button" className={SECONDARY_BUTTON} onClick={clear}><X className="h-4 w-4" /> {t("Back to the forecast")}</button>}
              {scenario && <span className="text-xs font-medium text-cyan-700 dark:text-cyan-300">{t("Showing the what if next to the forecast.")}</span>}
            </div>
            {drafts.length > 0 && canUpdate && (
              <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3 dark:border-gray-800">
                <label className={`${LABEL} w-64`}>{t("Keep as")}
                  <input className={`${INPUT} mt-1`} maxLength={80} placeholder={t("e.g. Slow first quarter")} value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="flex items-center gap-1.5 self-center pt-4 text-sm text-slate-700 dark:text-gray-200">
                  <input type="checkbox" checked={watched} onChange={(e) => setWatched(e.target.checked)} />{t("Check on Mondays")}
                </label>
                <button type="button" className={SECONDARY_BUTTON} onClick={saveKept} disabled={loading || name.trim() === ""}><Save className="h-4 w-4" /> {t("Keep the what if")}</button>
                {current && <button type="button" className={SECONDARY_BUTTON} onClick={deleteKept}><Trash2 className="h-4 w-4" /> {t("Delete")}</button>}
                <span className="self-center text-xs text-slate-500 dark:text-gray-400">{t("Kept with the weeks and minimum shown.")}</span>
              </div>
            )}
            {skipped.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-semibold">{t("Left out of the kept what if, as they can't be tried on today's forecast:")}</p>
                <ul className="mt-1 list-disc space-y-0.5 ps-4">
                  {skipped.map((s) => <li key={s.change}>{t("Change {n}", { n: s.change })}: {skippedText(s)}</li>)}
                </ul>
              </div>
            )}
            {scenario && scenario.leftOut.length > 0 && (
              <div className="border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
                <p className="font-semibold">{t("Left out in the what if ({total} within these weeks):", { total: money(leftOutTotal) })}</p>
                <ul className="mt-1 space-y-0.5">
                  {scenario.leftOut.map((i, n) => (
                    <li key={`${itemKey(i)}-${n}`}>{i.reference}{i.party ? ` · ${i.party}` : ""} · {i.expectedDate ? formatDate(i.expectedDate) : "—"} · {money(i.companyAmount)}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {watch && (
          <section className={`${CARD} space-y-3 p-4`} aria-label={t("Monday check")}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`${CARD_TITLE} flex items-center gap-1.5`}><BellRing className="h-4 w-4 text-slate-400" />{t("Monday check")}</h2>
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("Every Monday morning the finance managers and company admins get a bell alert when the balance falls below the minimum within the weeks: once, until it is above it again.")}</p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex items-center gap-1.5 self-center pt-4 text-sm text-slate-700 dark:text-gray-200">
                <input type="checkbox" checked={watchForm.watchForecast} disabled={!canUpdate} onChange={(e) => setWatchForm((f) => ({ ...f, watchForecast: e.target.checked }))} />{t("The forecast")}
              </label>
              <label className="flex items-center gap-1.5 self-center pt-4 text-sm text-slate-700 dark:text-gray-200">
                <input type="checkbox" checked={watchForm.watchStress} disabled={!canUpdate} onChange={(e) => setWatchForm((f) => ({ ...f, watchStress: e.target.checked }))} />{t("The stress test")}
              </label>
              <label className={`${LABEL} w-36`}>{t("Look ahead")}
                <select className={`${INPUT} mt-1`} value={watchForm.weeks} disabled={!canUpdate} onChange={(e) => setWatchForm((f) => ({ ...f, weeks: Number(e.target.value) }))}>
                  {WEEKS.map((n) => <option key={n} value={n}>{t("{n} weeks", { n })}</option>)}
                </select>
              </label>
              <label className={`${LABEL} w-48`}>{t("Keep at least")}
                <input className={`${INPUT} mt-1`} type="number" min={0} placeholder="0" value={watchForm.minimum} disabled={!canUpdate}
                  onChange={(e) => setWatchForm((f) => ({ ...f, minimum: e.target.value }))} />
              </label>
              {canUpdate && <button type="button" className={SECONDARY_BUTTON} onClick={saveWatch} disabled={!watchChanged}><Save className="h-4 w-4" /> {t("Save")}</button>}
              <button type="button" className={SECONDARY_BUTTON} onClick={checkNow} disabled={checking}>
                <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} /> {t("Check now")}
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t("Kept what ifs ticked \"Check on Mondays\" are checked too, over their own weeks and minimum.")}
              {watch.checkedOn && <> {t("Last checked on {date}.", { date: formatDate(watch.checkedOn) })}</>}
            </p>
            {statuses && (statuses.length === 0 ? <p className="text-xs text-slate-500 dark:text-gray-400">{t("Nothing is checked on Mondays yet.")}</p> : (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-gray-800">
                {statuses.map((s) => {
                  const amount = (value: number | null) => formatMoney(value ?? 0, { currency: s.currency ?? forecast?.currency });
                  return (
                    <li key={s.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                      <span className="font-medium text-slate-700 dark:text-gray-200" dir="auto">{statusName(s)}</span>
                      <span className="text-xs text-slate-400">{t("{n} weeks", { n: s.weeks })} · {t("at least {amount}", { amount: amount(s.minimumBalance) })}</span>
                      {s.error ? <span className="text-xs text-amber-700 dark:text-amber-300">{t("Couldn't be worked out just now")}</span>
                        : s.firstWeekBelowMinimum ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="h-3 w-3" />{t("falls below it in the week of {date}; lowest {amount}", { date: formatDate(s.firstWeekBelowMinimum), amount: amount(s.lowestBalance) })}
                          </span>
                        ) : <span className="text-xs text-slate-600 dark:text-gray-300">{t("stays above it; lowest {amount} in the week of {date}", { amount: amount(s.lowestBalance), date: formatDate(s.lowestWeekFrom) })}</span>}
                      {s.alertOpen && <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{t("warning out")}</span>}
                      {s.skipped.length > 0 && <span className="text-xs text-slate-500 dark:text-gray-400">{t("{n} kept change(s) left out", { n: s.skipped.length })}</span>}
                    </li>
                  );
                })}
              </ul>
            ))}
          </section>
        )}

        {view === null ? (
          <div className={`${CARD} px-3 py-6 text-center text-sm text-slate-400`}>{loading ? t("Loading...") : t("Nothing to show.")}</div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {tile("In the bank today", view.openingBalance, t("{n} account(s)", { n: view.accounts.length }))}
              {tile("Money in", view.totalInflows, undefined, "", scenario?.base.totalInflows)}
              {tile("Money out", view.totalOutflows, undefined, "", scenario?.base.totalOutflows)}
              {tile("At the end", view.closingBalance, t("lowest {amount} in the week of {date}", { amount: money(view.lowestBalance), date: formatDate(view.lowestWeekFrom) }),
                view.closingBalance < 0 ? "text-rose-600 dark:text-rose-400" : "", scenario?.base.closingBalance)}
            </div>

            {view.firstWeekBelowMinimum && (
              <p className="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
                {scenario
                  ? t("With these changes the balance falls below {minimum} in the week of {date}.", { minimum: money(view.minimumBalance), date: formatDate(view.firstWeekBelowMinimum) })
                  : t("The balance falls below {minimum} in the week of {date}. Chase the invoices due before then, or move bills and orders later.",
                    { minimum: money(view.minimumBalance), date: formatDate(view.firstWeekBelowMinimum) })}
              </p>
            )}

            <section className={`${CARD} p-4`}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className={CARD_TITLE}>{t("Balance at the end of each week")}</h2>
                {scenario && (
                  <ul className="ms-auto flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-gray-300" aria-label={t("Legend")}>
                    <li className="flex items-center gap-1.5"><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke={palette.line} strokeWidth="2" /></svg>{t("What if")}</li>
                    <li className="flex items-center gap-1.5"><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke={palette.base} strokeWidth="2" strokeDasharray="5 3" /></svg>{t("Forecast")}</li>
                    {view.minimumBalance !== 0 && (
                      <li className="flex items-center gap-1.5"><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke={palette.below} strokeWidth="1" strokeDasharray="4 4" /></svg>{t("minimum")}</li>
                    )}
                  </ul>
                )}
              </div>
              <div className="mt-3 h-64" role="img" aria-label={t("Balance at the end of each week")}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                    <CartesianGrid stroke={palette.grid} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: palette.axis }} tickLine={false} axisLine={{ stroke: palette.grid }} />
                    <YAxis tick={{ fontSize: 11, fill: palette.axis }} tickLine={false} axisLine={false} width={90}
                      tickFormatter={(v: number) => formatMoney(v, { currency: view.currency, compact: true })} />
                    <Tooltip content={<BalanceTooltip />} cursor={{ stroke: palette.axis, strokeDasharray: "3 3" }} />
                    {view.minimumBalance !== 0 && (
                      // With a what if the legend names it: a label on the line would run into the dashed forecast
                      <ReferenceLine y={view.minimumBalance} stroke={palette.below} strokeDasharray="4 4"
                        label={scenario ? undefined : { value: t("minimum"), position: "insideTopRight", fontSize: 11, fill: palette.axis }} />
                    )}
                    <ReferenceLine y={0} stroke={palette.axis} strokeOpacity={0.4} />
                    {scenario && (
                      <Line type="linear" dataKey="baseClosing" stroke={palette.base} strokeWidth={2} strokeDasharray="5 3" isAnimationActive={false}
                        dot={false} activeDot={false} />
                    )}
                    <Line type="linear" dataKey="closing" stroke={palette.line} strokeWidth={2} isAnimationActive={false}
                      dot={(props: { cx?: number; cy?: number; index?: number; payload?: Week }) => (
                        <circle key={props.index} cx={props.cx} cy={props.cy} r={4} stroke={palette.surface} strokeWidth={2}
                          fill={props.payload?.belowMinimum ? palette.below : palette.line} />
                      )}
                      activeDot={{ r: 6, stroke: palette.surface, strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <div className={`${CARD} overflow-x-auto`}>
              <table className="w-full min-w-[48rem] divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr>
                    <th className={TH}>{t("Week")}</th><th className={`${TH} text-end`}>{t("Start")}</th><th className={`${TH} text-end`}>{t("Money in")}</th>
                    <th className={`${TH} text-end`}>{t("Money out")}</th><th className={`${TH} text-end`}>{t("End")}</th>
                    {scenario && <><th className={`${TH} text-end`}>{t("Forecast end")}</th><th className={`${TH} text-end`}>{t("Difference")}</th></>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {view.weeks.map((w, index) => {
                    const expanded = open === w.week;
                    const list = itemsOf(w.week);
                    const baseWeek = scenario?.base.weeks[index];
                    const difference = baseWeek ? w.closing - baseWeek.closing : 0;
                    return (
                      <Fragment key={w.week}>
                        <tr className="cursor-pointer hover:bg-slate-50 dark:hover:bg-gray-800/50" onClick={() => setOpen(expanded ? null : w.week)}>
                          <td className={TD}>
                            <span className="flex items-center gap-1">
                              {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />}
                              <span className="font-medium">{t("Week {n}", { n: w.week })}</span>
                              <span className="text-xs text-slate-400">{formatDate(w.from)} – {formatDate(w.to)}</span>
                            </span>
                          </td>
                          <td className={`${TD} text-end`}>{money(w.opening)}</td>
                          <td className={`${TD} text-end`}>{w.inflows ? money(w.inflows) : "—"}</td>
                          <td className={`${TD} text-end`}>{w.outflows ? money(w.outflows) : "—"}</td>
                          <td className={`${TD} text-end font-semibold`}>
                            {money(w.closing)}
                            {w.belowMinimum && <span className="ms-1 inline-flex items-center gap-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400"><AlertTriangle className="h-3 w-3" />{t("below minimum")}</span>}
                          </td>
                          {baseWeek && (
                            <>
                              <td className={`${TD} text-end text-slate-500 dark:text-gray-400`}>{money(baseWeek.closing)}</td>
                              <td className={`${TD} text-end font-medium`}>{difference === 0 ? "—" : signed(difference)}</td>
                            </>
                          )}
                        </tr>
                        {expanded && (
                          <tr className="bg-slate-50/70 dark:bg-gray-900/40">
                            <td colSpan={columns} className="px-3 pb-3 pt-1">
                              {list.length === 0 ? <p className="text-xs text-slate-500">{t("Nothing expected this week.")}</p> : (
                                <table className="w-full text-xs">
                                  <tbody>
                                    {list.map((i, n) => {
                                      const changed = changedText(i);
                                      return (
                                        <tr key={`${i.kind}-${i.id ?? n}-${n}`} className="border-t border-slate-100 first:border-t-0 dark:border-gray-800">
                                          <td className="py-1.5 pe-3 text-slate-500">{t(KIND[i.kind])}</td>
                                          <td className="py-1.5 pe-3"><span className="font-medium text-slate-700 dark:text-gray-200" dir="auto">{reference(i) ?? "—"}</span>
                                            {i.party && <span className="ms-1 text-slate-500">· {i.party}</span>}</td>
                                          <td className="py-1.5 pe-3 whitespace-nowrap text-slate-500">{i.expectedDate ? formatDate(i.expectedDate) : "—"}</td>
                                          <td className="py-1.5 pe-3 text-slate-500">
                                            {i.note ? noteText(i.note) : ""}
                                            {changed && <span className="block font-medium text-cyan-700 dark:text-cyan-300">{changed}</span>}
                                          </td>
                                          <td className={`py-1.5 text-end font-medium whitespace-nowrap ${i.companyAmount < 0 ? "text-slate-700 dark:text-gray-200" : "text-slate-900 dark:text-white"}`}>
                                            {i.companyAmount < 0 ? "−" : "+"}{money(Math.abs(i.companyAmount))}
                                            {i.currency !== view.currency && <span className="block text-[11px] font-normal text-slate-400">{formatMoney(i.amount, { currency: i.currency })}</span>}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className={`${CARD} space-y-2 p-4`}>
                <h2 className={`${CARD_TITLE} flex items-center gap-1.5`}><Landmark className="h-4 w-4 text-slate-400" />{t("Accounts today")}</h2>
                {view.accounts.length === 0 ? <p className="text-xs text-slate-500">{t("No bank or cash accounts yet.")}</p> : (
                  <ul className="space-y-1 text-sm">
                    {view.accounts.map((a, n) => (
                      <li key={a.id ?? `l${n}`} className="flex justify-between gap-2"><span className="text-slate-600 dark:text-gray-300">{a.name}</span><span className="font-medium">{money(a.balance)}</span></li>
                    ))}
                  </ul>
                )}
                {(view.laterInflows !== 0 || view.laterOutflows !== 0) && (
                  <p className="border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-gray-800">
                    {t("Expected after these weeks: {in} in and {out} out.", { in: money(view.laterInflows), out: money(Math.abs(view.laterOutflows)) })}
                  </p>
                )}
              </section>
              <section className={`${CARD} space-y-2 p-4`}>
                <h2 className={CARD_TITLE}>{t("Not counted")}</h2>
                {view.doubtful.length === 0 ? <p className="text-xs text-slate-500">{t("No invoices more than 90 days overdue.")}</p> : (
                  <>
                    <p className="text-xs text-slate-500">{t("Invoices more than 90 days overdue ({total}) are left out: chase them, and count them in once a date is agreed.", { total: money(view.doubtfulTotal) })}</p>
                    <ul className="space-y-1 text-sm">
                      {view.doubtful.map((d, n) => (
                        <li key={`${d.id}-${n}`} className="flex justify-between gap-2">
                          <span className="text-slate-600 dark:text-gray-300">{d.reference}{d.party ? ` · ${d.party}` : ""}<span className="block text-xs text-slate-400">{t("due {date}", { date: formatDate(d.dueDate) })}</span></span>
                          <span className="font-medium">{money(d.companyAmount)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="border-t border-slate-100 pt-2 text-xs text-slate-400 dark:border-gray-800">
                  {t("Not in the forecast yet: social security payments, rent and other costs not entered as bills, and loans.")}
                </p>
                {view.notes.map((note) => <p key={note} className="text-xs text-amber-700 dark:text-amber-300">{noteText(note)}</p>)}
              </section>
            </div>
          </>
        )}
      </div>
    </>
  );
}
