import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { CalendarDays, Minus, Pencil, Plus, RefreshCw, Save, Trash2, TrendingUp, X } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatNumber, monthNames } from "../../company/format";
import { useTheme } from "../../context/ThemeContext";
import { usePermissions } from "../../access/usePermissions";
import { branchesApi, Branch } from "../../company/branchesApi";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t, useLanguage } from "../../i18n/i18n";
import { useTextMatch } from "../../names/arabicNames";
import BranchTransfers from "../../smartchecks/BranchTransfers";
import { askConfirm } from "../../Services/dialogs";

/**
 * Seasonal demand forecast (LEAD-10 step 1): the products that sold most with their next 13 weeks, one product's weeks
 * charted with its occasions (Ramadan, the Eids, Diwali, the school start, the company's own events), and the company's
 * events and school start.
 */
const BASE = "/v1/api/inventory/demand-forecast";
const QUIET = { quiet: true } as object;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 align-top text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const COLORS = {
  light: { line: "#0891b2", forecast: "#64748b", area: "#cffafe", grid: "#e2e8f0", axis: "#64748b", surface: "#ffffff" },
  dark: { line: "#0891b2", forecast: "#9ca3af", area: "#164e63", grid: "#2a2a2a", axis: "#9ca3af", surface: "#191919" },
};

type Method = "SEASONAL" | "AVERAGE" | "NO_SALES";
interface OccasionView {
  key: string; kind: string; name: string; date: string; endDate: string; windowStart: string; windowEnd: string; eventId: number | null;
  // step 3: days moved by the company (moon sighting) and the calendar's own date
  movedDays?: number | null; calendarDate?: string;
}
interface AccuracyLine { productId: number; weeks: number; forecast: number; sold: number; accuracy: number | null; bias: number | null }
interface Accuracy { from: string | null; to: string | null; weeks: number; accuracy: number | null; bias: number | null; products: AccuracyLine[] }
const MOST_MOVED = 3;
const ACCURACY_SHOWN = 10;
interface OverviewLine {
  productId: number; method: Method; last13: number; next13: number; changePercent: number | null;
  nextOccasion: string | null; nextOccasionDate: string | null; occasionLift: number | null;
}
interface Overview { branchId: number | null; from: string; to: string; comingUp: OccasionView[]; products: OverviewLine[] }
interface PastWeek { weekStart: string; sold: number; occasion: string | null }
interface FutureWeek { weekStart: string; units: number; occasion: string | null; factor: number }
interface Lift { key: string; name: string; lift: number; samples: number }
interface Result {
  method: Method; weeksOfHistory: number; level: number; history: PastWeek[]; forecast: FutureWeek[]; lifts: Lift[];
  notes: string[]; next13: number; last13: number;
}
interface ProductForecast { productId: number; branchId: number | null; from: string; to: string; forecast: Result; occasions: OccasionView[] }
interface EventView { id: number; name: string; startDate: string; endDate: string }
interface SchoolView { month: number; day: number; off: boolean; fromZone: boolean }
interface Calendar { occasions: OccasionView[]; events: EventView[]; school: SchoolView }
interface Product { id: number; productCode?: string | null; productName?: string | null }
interface EventForm { id: number | null; name: string; startDate: string; endDate: string }

const listOf = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  const page = data as { content?: T[]; data?: T[] } | null;
  return page?.content ?? page?.data ?? [];
};

// Built-in occasions are named in English by the server; the company's own events keep their name
const occasionName = (o: { kind?: string; name: string }) => (o.kind === "COMPANY" ? o.name : t(o.name));
const BUILT_IN = new Set(["Ramadan", "Eid al-Fitr", "Eid al-Adha", "Diwali", "School start"]);
const weekOccasionName = (name: string | null) => (name == null ? "" : BUILT_IN.has(name) ? t(name) : name);
const times = (lift: number) => (lift >= 1 ? t("{x} times a usual week", { x: formatNumber(lift, 2) }) : t("{p}% of a usual week", { p: Math.round(lift * 100) }));

export default function DemandForecast() {
  useLanguage();
  const { theme } = useTheme();
  const palette = theme === "dark" ? COLORS.dark : COLORS.light;
  const { canCreate, canUpdate, canDelete } = usePermissions("INVENTORY");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [products, setProducts] = useState<Map<number, Product>>(new Map());
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<ProductForecast | null>(null);
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<EventForm | null>(null);
  const [school, setSchool] = useState<{ month: string; day: string; off: boolean } | null>(null);

  const branchParam = branchId === "" ? undefined : Number(branchId);

  const loadOverview = useCallback(() => {
    setLoading(true);
    axios.get<Overview>(BASE, { ...QUIET, params: { branchId: branchParam } })
      .then((r) => setOverview(r.data))
      .catch((e) => { setOverview(null); ToasterService.error(apiError(e, t("Could not load the forecast"))); })
      .finally(() => setLoading(false));
  }, [branchParam]);

  const loadCalendar = useCallback(() => {
    axios.get<Calendar>(`${BASE}/calendar`, QUIET).then((r) => setCalendar(r.data)).catch(() => setCalendar(null));
  }, []);

  const [accuracy, setAccuracy] = useState<Accuracy | null>(null);
  useEffect(() => {
    axios.get<Accuracy>(`${BASE}/accuracy`, QUIET).then((r) => setAccuracy(r.data)).catch(() => setAccuracy(null));
  }, []);

  const moveOccasion = (o: OccasionView, delta: number) => {
    const days = (o.movedDays ?? 0) + delta;
    axios.put(`${BASE}/occasions/move`, { key: o.key, date: o.calendarDate ?? o.date, days })
      .then(() => { loadCalendar(); loadOverview(); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not move the date"))));
  };

  useEffect(() => { loadOverview(); }, [loadOverview]);
  useEffect(() => { loadCalendar(); }, [loadCalendar]);
  useEffect(() => {
    branchesApi.list().then(setBranches).catch(() => setBranches([]));
    axios.get("/v1/api/common/products", QUIET)
      .then((r) => setProducts(new Map(listOf<Product>(r.data).map((p) => [p.id, p]))))
      .catch(() => setProducts(new Map()));
  }, []);
  useEffect(() => {
    if (selected == null) { setDetail(null); return; }
    axios.get<ProductForecast>(`${BASE}/products/${selected}`, { ...QUIET, params: { branchId: branchParam } })
      .then((r) => setDetail(r.data))
      .catch((e) => { setDetail(null); ToasterService.error(apiError(e, t("Could not load the forecast"))); });
  }, [selected, branchParam]);

  const name = (id: number) => {
    const p = products.get(id);
    return p ? [p.productCode, p.productName].filter(Boolean).join(" · ") : t("Product #{id}", { id });
  };

  const matches = useTextMatch(search);
  const rows = useMemo(() => {
    const all = overview?.products ?? [];
    return search.trim() ? all.filter((l) => matches(name(l.productId))) : all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview, matches, products]);

  // The page's own words for the forecast (the server's notes are English)
  const notes = useMemo(() => {
    if (!detail) return [];
    const r = detail.forecast;
    const out: string[] = [];
    if (r.method === "NO_SALES") out.push(t("No sales in the weeks read, so nothing is forecast."));
    else if (r.method === "AVERAGE") {
      out.push(t("Only {weeks} weeks of sales so far, under a year: the forecast is the average of the recent weeks, {level} a week, with no seasons until a year has been sold.",
        { weeks: r.weeksOfHistory, level: formatNumber(r.level, 1) }));
    } else {
      out.push(t("Forecast from {weeks} weeks of sales: a usual week now sells about {level}, moved up or down by how the same weeks sold in earlier years.",
        { weeks: r.weeksOfHistory, level: formatNumber(r.level, 1) }));
    }
    if (r.method === "NO_SALES") return out;
    const inForecast = new Set(r.forecast.map((w) => w.occasion).filter(Boolean));
    for (const o of detail.occasions) {
      if (!inForecast.has(o.name)) continue;
      const lift = r.method === "SEASONAL" ? r.lifts.find((l) => l.key === o.key) : undefined;
      const when = t("{name} on {date}", { name: occasionName(o), date: formatDate(o.date) });
      out.push(lift
        ? t("{when}: the last {n} sold {times}.", { when, n: lift.samples, times: times(lift.lift) })
        : t("{when}: no earlier one in the sales, so it is forecast as a usual week.", { when }));
    }
    return out;
  }, [detail]);

  const chart = useMemo(() => {
    if (!detail) return [];
    const past = detail.forecast.history.slice(-52).map((w) => ({ week: w.weekStart, label: formatDate(w.weekStart), sold: w.sold, forecast: null as number | null, occasion: w.occasion }));
    const ahead = detail.forecast.forecast.map((w) => ({ week: w.weekStart, label: formatDate(w.weekStart), sold: null as number | null, forecast: w.units, occasion: w.occasion }));
    // join the two lines at the last past week
    if (past.length && ahead.length) past[past.length - 1].forecast = past[past.length - 1].sold;
    return [...past, ...ahead];
  }, [detail]);

  // Runs of weeks that belong to an occasion, shaded on the chart
  const areas = useMemo(() => {
    const out: { from: string; to: string; name: string }[] = [];
    let start: number | null = null;
    chart.forEach((p, i) => {
      const next = chart[i + 1];
      if (p.occasion && start == null) start = i;
      if (start != null && (!next || next.occasion !== p.occasion)) {
        out.push({ from: chart[start].label, to: p.label, name: weekOccasionName(p.occasion) });
        start = null;
      }
    });
    return out;
  }, [chart]);

  const saveEvent = () => {
    if (!form) return;
    const body = { name: form.name, startDate: form.startDate || null, endDate: form.endDate || null };
    const call = form.id == null ? axios.post(`${BASE}/events`, body) : axios.put(`${BASE}/events/${form.id}`, body);
    call.then(() => { setForm(null); loadCalendar(); loadOverview(); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not save the event"))));
  };

  const deleteEvent = async (e: EventView) => {
    if (!await askConfirm(t("Delete the event {name}?", { name: e.name }), "Delete")) return;
    axios.delete(`${BASE}/events/${e.id}`).then(() => { loadCalendar(); loadOverview(); })
      .catch((err) => ToasterService.error(apiError(err, t("Could not delete the event"))));
  };

  const saveSchool = (reset = false) => {
    if (!school) return;
    const body = reset ? { month: null, day: null, off: false } : { month: Number(school.month), day: Number(school.day), off: school.off };
    axios.put<SchoolView>(`${BASE}/school-start`, body)
      .then(() => { setSchool(null); loadCalendar(); loadOverview(); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not save the school start"))));
  };

  const months = monthNames("long");

  return (
    <div className={PAGE_BODY}>
      <PageMeta title={t("Demand forecast")} description="Sales forecast by product and branch with Ramadan, Eid, Diwali and school seasons" />
      <PageBreadcrumb pageTitle="Demand forecast" />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-60">
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300" htmlFor="df-branch">{t("Branch")}</label>
          <select id="df-branch" className={INPUT} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">{t("All branches")}</option>
            {branches.filter((b) => b.active !== false).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div className="w-72">
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300" htmlFor="df-search">{t("Search")}</label>
          <input id="df-search" className={INPUT} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Product code or name")} />
        </div>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => { loadOverview(); loadCalendar(); }} disabled={loading}>
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> {t("Refresh")}
        </button>
      </div>

      <div className="mb-4"><BranchTransfers branches={branches} /></div>

      {overview && overview.comingUp.length > 0 && (
        <div className={`${CARD} mb-4 p-4`}>
          <h2 className={CARD_TITLE}>{t("Coming up")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {overview.comingUp.slice(0, 8).map((o) => (
              <span key={`${o.key}-${o.date}`} className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-3 py-1 text-xs font-medium text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200">
                <CalendarDays size={12} /> {occasionName(o)} · {formatDate(o.date)}
              </span>
            ))}
          </div>
        </div>
      )}

      {detail && (
        <div className={`${CARD} mb-4 p-4`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className={CARD_TITLE}>{name(detail.productId)}</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                {t("Next 13 weeks: {units}", { units: formatNumber(detail.forecast.next13, 1) })} · {t("Last 13 weeks: {units}", { units: formatNumber(detail.forecast.last13, 0) })}
              </p>
            </div>
            <button type="button" className={ROW_ICON_BUTTON} onClick={() => setSelected(null)} aria-label={t("Close")}><X size={16} /></button>
          </div>
          <div className="mt-3 h-64" role="img" aria-label={t("Units sold each week and the forecast")}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                {areas.map((a) => (
                  <ReferenceArea key={`${a.from}-${a.name}`} x1={a.from} x2={a.to} fill={palette.area} fillOpacity={0.5} stroke="none"
                    label={{ value: a.name, position: "insideTop", fontSize: 10, fill: palette.axis }} />
                ))}
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: palette.axis }} tickLine={false} axisLine={{ stroke: palette.grid }} minTickGap={24} />
                <YAxis tick={{ fontSize: 11, fill: palette.axis }} tickLine={false} axisLine={false} width={50} allowDecimals={false} />
                <Tooltip formatter={(v, key) => [formatNumber(v, 1), key === "sold" ? t("Sold") : t("Forecast")]}
                  labelFormatter={(label, items) => {
                    const occasion = (items?.[0]?.payload as { occasion?: string | null } | undefined)?.occasion;
                    const week = t("Week of {date}", { date: String(label ?? "") });
                    return occasion ? `${week} · ${weekOccasionName(occasion)}` : week;
                  }} />
                <Line type="linear" dataKey="sold" stroke={palette.line} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />
                <Line type="linear" dataKey="forecast" stroke={palette.forecast} strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-gray-400">
            <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-5" style={{ background: palette.line }} /> {t("Sold")}</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-5 border-t-2 border-dashed" style={{ borderColor: palette.forecast }} /> {t("Forecast")}</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-4 rounded-sm" style={{ background: palette.area }} /> {t("Occasion weeks")}</span>
          </div>
          <ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-slate-700 dark:text-gray-200">
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </div>
      )}

      <div className={`${CARD} mb-4 overflow-hidden`}>
        <div className="flex items-center gap-2 p-4">
          <TrendingUp size={16} className="text-cyan-600" />
          <h2 className={CARD_TITLE}>{t("Products that sold most in the last year")}</h2>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-slate-500 dark:text-gray-400">{loading ? t("Loading…") : t("No sales in the last year to forecast from.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead>
                <tr>
                  <th className={TH}>{t("Product")}</th>
                  <th className={`${TH} text-end`}>{t("Sold, last 13 weeks")}</th>
                  <th className={`${TH} text-end`}>{t("Forecast, next 13 weeks")}</th>
                  <th className={`${TH} text-end`}>{t("Change")}</th>
                  <th className={TH}>{t("Next occasion")}</th>
                  <th className={TH}>{t("Forecast from")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {rows.map((l) => (
                  <tr key={l.productId} className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 ${selected === l.productId ? "bg-cyan-50/60 dark:bg-cyan-950/40" : ""}`}
                    onClick={() => setSelected(l.productId)}>
                    <td className={TD}>{name(l.productId)}</td>
                    <td className={`${TD} text-end`}>{formatNumber(l.last13, 0)}</td>
                    <td className={`${TD} text-end font-medium`}>{formatNumber(l.next13, 1)}</td>
                    <td className={`${CELL} text-end ${l.changePercent != null && l.changePercent > 0 ? "text-emerald-700 dark:text-emerald-400" : l.changePercent != null && l.changePercent < 0 ? "text-rose-700 dark:text-rose-400" : PLAIN}`}>
                      {l.changePercent == null ? "—" : `${l.changePercent > 0 ? "+" : ""}${l.changePercent}%`}
                    </td>
                    <td className={TD}>
                      {l.nextOccasion ? (
                        <>
                          {weekOccasionName(l.nextOccasion)} · {formatDate(l.nextOccasionDate)}
                          <span className="ms-1 text-xs text-slate-500 dark:text-gray-400">
                            ({l.occasionLift != null ? `×${formatNumber(l.occasionLift, 2)}` : t("as a usual week")})
                          </span>
                        </>
                      ) : "—"}
                    </td>
                    <td className={TD}>{l.method === "SEASONAL" ? t("Seasons") : l.method === "AVERAGE" ? t("Average (under a year)") : t("No sales")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {accuracy && (
        <div className={`${CARD} mb-4 p-4`}>
          <h2 className={CARD_TITLE}>{t("How accurate the forecast was")}</h2>
          {accuracy.weeks === 0 ? (
            <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">
              {t("Each morning the coming week's forecast is kept; once a kept week has ended it is compared here with what sold.")}
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-700 dark:text-gray-200">
                {t("Over the last {weeks} week(s) ({from} – {to}): {accuracy}% accurate, forecast {bias}.", {
                  weeks: accuracy.weeks, from: formatDate(accuracy.from), to: formatDate(accuracy.to),
                  accuracy: accuracy.accuracy ?? "—",
                  bias: accuracy.bias == null ? "—" : accuracy.bias > 0 ? t("{p}% too high", { p: accuracy.bias })
                    : accuracy.bias < 0 ? t("{p}% too low", { p: -accuracy.bias }) : t("on target"),
                })}
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr>
                      <th className={TH}>{t("Least accurate")}</th>
                      <th className={`${TH} text-end`}>{t("Weeks")}</th>
                      <th className={`${TH} text-end`}>{t("Forecast")}</th>
                      <th className={`${TH} text-end`}>{t("Sold")}</th>
                      <th className={`${TH} text-end`}>{t("Accuracy")}</th>
                      <th className={`${TH} text-end`}>{t("Too high / low")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {accuracy.products.slice(0, ACCURACY_SHOWN).map((l) => (
                      <tr key={l.productId} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => setSelected(l.productId)}>
                        <td className={TD}>{name(l.productId)}</td>
                        <td className={`${TD} text-end`}>{l.weeks}</td>
                        <td className={`${TD} text-end`}>{formatNumber(l.forecast, 1)}</td>
                        <td className={`${TD} text-end`}>{formatNumber(l.sold, 0)}</td>
                        <td className={`${TD} text-end font-medium`}>{l.accuracy == null ? t("none sold") : `${l.accuracy}%`}</td>
                        <td className={`${TD} text-end`}>{l.bias == null ? "—" : `${l.bias > 0 ? "+" : ""}${l.bias}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {calendar && (
        <div className={`${CARD} p-4`}>
          <h2 className={CARD_TITLE}>{t("Occasions and events")}</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
            {t("Ramadan and the Eids follow the Umm al-Qura calendar; a moon sighting can move them by a day. Events with the same name in different years count as one event.")}
            {canUpdate && ` ${t("Use − and + to move a date by a day, up to 3 days.")}`}
          </p>

          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{t("Next 12 months")}</h3>
              <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-gray-800">
                {calendar.occasions.map((o) => (
                  <li key={`${o.key}-${o.date}`} className="flex justify-between gap-3 py-1.5 text-slate-700 dark:text-gray-200">
                    <span>
                      {occasionName(o)}
                      {o.movedDays ? (
                        <span className="ms-1 text-xs text-amber-700 dark:text-amber-300">
                          ({t("moved from {date}", { date: formatDate(o.calendarDate ?? o.date) })})
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-1 text-slate-500 dark:text-gray-400">
                      {formatDate(o.date)}{o.endDate !== o.date ? ` – ${formatDate(o.endDate)}` : ""}
                      {canUpdate && o.kind !== "COMPANY" && (
                        <>
                          <button type="button" className={ROW_ICON_BUTTON} aria-label={t("A day earlier")} title={t("A day earlier")}
                            disabled={(o.movedDays ?? 0) <= -MOST_MOVED} onClick={() => moveOccasion(o, -1)}>
                            <Minus size={12} />
                          </button>
                          <button type="button" className={ROW_ICON_BUTTON} aria-label={t("A day later")} title={t("A day later")}
                            disabled={(o.movedDays ?? 0) >= MOST_MOVED} onClick={() => moveOccasion(o, 1)}>
                            <Plus size={12} />
                          </button>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{t("School start")}</h3>
                {school == null ? (
                  <div className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-gray-200">
                    <span>
                      {calendar.school.off ? t("Not used") : `${calendar.school.day} ${months[calendar.school.month - 1]}`}
                      {!calendar.school.off && calendar.school.fromZone && <span className="ms-1 text-xs text-slate-500 dark:text-gray-400">({t("the usual date for your country")})</span>}
                    </span>
                    {canUpdate && (
                      <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Change the school start")}
                        onClick={() => setSchool({ month: String(calendar.school.month), day: String(calendar.school.day), off: calendar.school.off })}>
                        <Pencil size={14} />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-2 space-y-2">
                    <div className="flex gap-2">
                      <div className="w-24">
                        <label className="mb-1 block text-xs text-slate-600 dark:text-gray-300" htmlFor="df-school-day">{t("Day")}</label>
                        <input id="df-school-day" type="number" min={1} max={31} className={INPUT} value={school.day} disabled={school.off}
                          onChange={(e) => setSchool({ ...school, day: e.target.value })} />
                      </div>
                      <div className="flex-1">
                        <label className="mb-1 block text-xs text-slate-600 dark:text-gray-300" htmlFor="df-school-month">{t("Month")}</label>
                        <select id="df-school-month" className={INPUT} value={school.month} disabled={school.off}
                          onChange={(e) => setSchool({ ...school, month: e.target.value })}>
                          {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                      <input type="checkbox" checked={school.off} onChange={(e) => setSchool({ ...school, off: e.target.checked })} />
                      {t("We don't sell for school")}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={PRIMARY_BUTTON} onClick={() => saveSchool()}><Save size={14} /> {t("Save")}</button>
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => saveSchool(true)}>{t("Use the usual date")}</button>
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => setSchool(null)}>{t("Cancel")}</button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{t("Your events")}</h3>
                  {canCreate && form == null && (
                    <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm({ id: null, name: "", startDate: "", endDate: "" })}>
                      <Plus size={14} /> {t("Add event")}
                    </button>
                  )}
                </div>
                {form && (
                  <div className="mt-2 space-y-2 rounded-lg border border-slate-200 p-3 dark:border-gray-700">
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-gray-300" htmlFor="df-event-name">{t("Name")}</label>
                      <input id="df-event-name" className={INPUT} maxLength={80} value={form.name} placeholder={t("e.g. Summer sale")}
                        onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="mb-1 block text-xs text-slate-600 dark:text-gray-300" htmlFor="df-event-start">{t("First day")}</label>
                        <input id="df-event-start" type="date" className={INPUT} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                      </div>
                      <div className="flex-1">
                        <label className="mb-1 block text-xs text-slate-600 dark:text-gray-300" htmlFor="df-event-end">{t("Last day")}</label>
                        <input id="df-event-end" type="date" className={INPUT} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" className={PRIMARY_BUTTON} onClick={saveEvent}><Save size={14} /> {t("Save")}</button>
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
                    </div>
                  </div>
                )}
                {calendar.events.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">{t("No events yet. Add your sales and exhibitions, past ones too, so the forecast learns what they do.")}</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-gray-800">
                    {calendar.events.map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-3 py-1.5 text-slate-700 dark:text-gray-200">
                        <span>{e.name}</span>
                        <span className="flex items-center gap-2 text-slate-500 dark:text-gray-400">
                          {formatDate(e.startDate)}{e.endDate !== e.startDate ? ` – ${formatDate(e.endDate)}` : ""}
                          {canUpdate && (
                            <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Change")}
                              onClick={() => setForm({ id: e.id, name: e.name, startDate: e.startDate, endDate: e.endDate })}>
                              <Pencil size={14} />
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Delete")} onClick={() => deleteEvent(e)}>
                              <Trash2 size={14} />
                            </button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
