import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { MapPin, RefreshCw } from "lucide-react";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import { companyCurrency, formatDate, formatTime, todayIso } from "../../../company/format";
import { addDays } from "../../../company/periods";
import { isRightToLeft, useLanguage } from "../../../i18n/i18n";
import { VISIT_REPORT_API, VisitLine, VisitPoint, VisitReportData, distanceText, minutesText, repText, statusText, tv } from "./visitShared";

// CRM → Visit map (backlog 8.6.3 step 3): one day of field sales — how far each person has come with their visits, who is
// at a customer now, and where they checked in, in order. The service leaves out the places this person may not see.
// Map tiles: OpenStreetMap, as on Live Tracking.

const REFRESH_MS = 60_000;
// Where the map opens on a day without a place on it: the company's country, by its currency
const HOME: Record<string, [L.LatLngTuple, number]> = {
  AED: [[25.2, 55.27], 9], SAR: [[24.71, 46.67], 6], QAR: [[25.29, 51.53], 9], KWD: [[29.37, 47.98], 9], BHD: [[26.22, 50.58], 10], OMR: [[23.59, 58.38], 7],
  INR: [[20.59, 78.96], 5],
};

type Tone = "now" | "done" | "missed" | "planned";
const TONES: Record<Tone, { fill: string; ink: string; edge: string }> = {
  now: { fill: "#0891b2", ink: "#fff", edge: "#fff" },
  done: { fill: "#047857", ink: "#fff", edge: "#fff" },
  missed: { fill: "#fff", ink: "#b45309", edge: "#d97706" },
  planned: { fill: "#fff", ink: "#334155", edge: "#64748b" },
};
const RANK: Tone[] = ["now", "done", "missed", "planned"];
const toneOf = (v: VisitLine): Tone => (v.status === "CHECKED_IN" ? "now" : v.status === "DONE" ? "done" : v.status === "MISSED" ? "missed" : "planned");

const CHIP: Record<string, string> = {
  CHECKED_IN: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200",
  DONE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  MISSED: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  CANCELLED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200",
  PLANNED: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-200",
};

const initials = (name: string) => name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
const latLng = (p: VisitPoint): L.LatLngTuple => [p.lat, p.lng];

/** A person's visits in the order of the day: those made by when they checked in, then the rest by their planned time. */
interface Round { key: string; name: string; visits: VisitLine[]; made: number; counted: number; order: Map<number, number>; now?: VisitLine; last?: VisitLine }

const roundsOf = (visits: VisitLine[]): Round[] => {
  const by = new Map<string, VisitLine[]>();
  visits.forEach((v) => by.set(v.rep.toLowerCase(), [...(by.get(v.rep.toLowerCase()) ?? []), v]));
  return Array.from(by.entries()).map(([key, list]) => {
    const went = list.filter((v) => v.checkInAt).sort((a, b) => a.checkInAt!.localeCompare(b.checkInAt!) || a.id - b.id);
    const rest = list.filter((v) => !v.checkInAt).sort((a, b) => (a.plannedTime || "99").localeCompare(b.plannedTime || "99") || a.id - b.id);
    return {
      key, name: repText(list[0]), visits: [...went, ...rest], made: went.length, counted: list.filter((v) => v.status !== "CANCELLED").length,
      order: new Map(went.map((v, i) => [v.id, i + 1])), now: went.find((v) => v.status === "CHECKED_IN"), last: went[went.length - 1],
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
};

/** One pin: the visits to a customer near its usual place share one; a check-in far away has its own. */
interface Pin { key: string; at: L.LatLngTuple; tone: Tone; visits: VisitLine[] }

const placeOf = (v: VisitLine): VisitPoint | null => (v.status === "CANCELLED" ? null : v.at ?? v.usual ?? null);
const pinsOf = (visits: VisitLine[]): Pin[] => {
  const pins = new Map<string, Pin>();
  visits.forEach((v) => {
    const place = placeOf(v);
    if (!place) return;
    const key = v.far ? `far:${v.id}` : v.partyKey, tone = toneOf(v), pin = pins.get(key);
    if (!pin) {
      pins.set(key, { key, at: latLng(place), tone, visits: [v] });
      return;
    }
    pin.visits.push(v);
    if (RANK.indexOf(tone) < RANK.indexOf(pin.tone)) pin.tone = tone;
  });
  return Array.from(pins.values());
};

// Names always go in as text, never as HTML
const textBox = (text: string) => {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
};
const pinIcon = (label: string, tone: Tone, far: boolean) => {
  const s = TONES[tone];
  const box = document.createElement("div");
  box.textContent = label;
  box.dataset.pin = tone;
  box.style.cssText = `display:inline-block;transform:translate(-50%,-50%);min-width:26px;height:26px;padding:0 7px;border-radius:9999px;background:${s.fill};color:${s.ink};font:600 12px/22px system-ui;text-align:center;white-space:nowrap;border:2px ${tone === "planned" || tone === "missed" ? "dashed" : "solid"} ${far ? "#f59e0b" : s.edge};box-shadow:0 1px 4px rgba(0,0,0,.45);box-sizing:border-box`;
  return L.divIcon({ className: "", iconSize: [0, 0], html: box });
};

const popupOf = (pin: Pin, order: (v: VisitLine) => number | undefined, open: (v: VisitLine) => void) => {
  const box = document.createElement("div");
  box.dir = isRightToLeft() ? "rtl" : "ltr";
  box.style.cssText = "min-width:180px;font:13px/1.45 system-ui;text-align:start";
  const line = (text: string, style = "") => {
    const p = document.createElement("div");
    p.textContent = text;
    p.style.cssText = style;
    box.appendChild(p);
    return p;
  };
  line(pin.visits[0].partyName || "—", "font-weight:600;font-size:14px");
  pin.visits.forEach((v) => {
    const number = order(v);
    line(`${number ? `${number}. ` : ""}${repText(v)} · ${statusText(v.status)}`, "margin-top:6px;font-weight:500");
    const times = v.checkInAt
      ? `${formatTime(v.checkInAt)}${v.checkOutAt ? ` – ${formatTime(v.checkOutAt)} (${minutesText(v.minutesOnSite)})` : ""}`
      : v.plannedTime ? `${tv("Planned")} ${formatTime(v.plannedTime)}` : "";
    if (times) line(times, "color:#475569");
    if (v.far && v.distanceMeters != null) line(tv("{metres} m from the usual place", { metres: String(v.distanceMeters) }), "color:#b45309;font-weight:500");
    if (v.outcome || v.purpose) line((v.outcome || v.purpose)!.slice(0, 160), "color:#334155");
  });
  const link = document.createElement("button");
  link.type = "button";
  link.textContent = tv("Open on Visits");
  link.style.cssText = "margin-top:8px;color:#0e7490;font-weight:600;text-decoration:underline;cursor:pointer;background:none;border:0;padding:0";
  link.onclick = () => open(pin.visits[0]);
  box.appendChild(link);
  return box;
};

const TOOL = "inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";
const isDay = (text: string | null) => !!text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

export default function VisitMap() {
  const lang = useLanguage();
  const navigate = useNavigate();
  // The day and person are kept in the address, so a link or a reload shows the same
  const [params, setParams] = useSearchParams();
  const asked = params.get("day");
  const day = isDay(asked) ? asked! : todayIso();
  const person = (params.get("rep") ?? "").toLowerCase();
  const [data, setData] = useState<VisitReportData | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [readAt, setReadAt] = useState<Date | null>(null);

  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<number, L.Marker>());
  const fitted = useRef("");
  const wanted = useRef("");

  const go = (next: { day?: string; rep?: string }) => {
    const to = { day: next.day ?? day, rep: next.rep ?? person };
    setParams({ ...(to.day === todayIso() ? {} : { day: to.day }), ...(to.rep ? { rep: to.rep } : {}) }, { replace: true });
  };

  // ── the day's visits ──
  const load = useCallback(async () => {
    wanted.current = day;
    setLoading(true);
    try {
      const res = await axios.get<VisitReportData>(VISIT_REPORT_API, { params: { from: day, to: day, places: true } });
      if (wanted.current !== day) return; // another day was chosen meanwhile
      setData(res.data);
      setReadAt(new Date());
      setFailed(false);
    } catch {
      if (wanted.current === day) setFailed(true);
    } finally {
      if (wanted.current === day) setLoading(false);
    }
  }, [day]);
  useEffect(() => {
    setData(null);
    void load();
  }, [load]);
  // Today goes on: read again each minute while the page is looked at
  useEffect(() => {
    if (day !== todayIso()) return;
    const again = () => { if (document.visibilityState === "visible") void load(); };
    const timer = window.setInterval(again, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [day, load]);

  const rounds = useMemo(() => roundsOf(data?.visits ?? []), [data]);
  const chosen = rounds.find((r) => r.key === person);
  const shown = useMemo(() => (chosen ? [chosen] : rounds), [chosen, rounds]);
  const pins = useMemo(() => pinsOf(shown.flatMap((r) => r.visits)), [shown]);
  const missing = shown.flatMap((r) => r.visits).filter((v) => v.status !== "CANCELLED" && !placeOf(v) && !v.hidden).length;
  const hidden = shown.flatMap((r) => r.visits).filter((v) => v.hidden).length;

  // ── the map ──
  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const map = L.map(mapEl.current).setView(...(HOME[companyCurrency()] ?? HOME.INR));
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    // Leaflet measures its box once: again whenever the page's layout changes it
    const watch = new ResizeObserver(() => map.invalidateSize());
    watch.observe(mapEl.current);
    return () => {
      watch.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current, layer = layerRef.current;
    if (!map || !layer) return;
    // A pin being read stays open when the day is read again
    const openKey = Array.from(markers.current.entries()).find(([, m]) => m.isPopupOpen())?.[0];
    layer.clearLayers();
    markers.current.clear();
    const order = new Map(shown.flatMap((r) => Array.from(r.order.entries())));
    const alone = shown.length === 1;
    if (alone) {
      const way = shown[0].visits.filter((v) => v.at).map((v) => latLng(v.at!));
      if (way.length > 1) L.polyline(way, { color: "#0891b2", weight: 3, opacity: 0.75, dashArray: "6 6", interactive: false }).addTo(layer);
    }
    const bounds: L.LatLngTuple[] = [];
    pins.forEach((pin) => {
      const names = pin.visits.map((v) => [alone ? "" : initials(repText(v)), order.get(v.id) ?? ""].filter((x) => x !== "").join(" ") || "•");
      const label = names.length > 2 ? `${names.slice(0, 2).join(" · ")} +${names.length - 2}` : names.join(" · ");
      const first = pin.visits[0];
      if (first.far && first.usual) {
        // Far away: to where the customer usually is
        L.polyline([pin.at, latLng(first.usual)], { color: "#d97706", weight: 2, dashArray: "2 6", interactive: false }).addTo(layer);
        L.circleMarker(latLng(first.usual), { radius: 6, color: "#d97706", weight: 2, fillColor: "#fff", fillOpacity: 1 })
          .bindTooltip(textBox(tv("The usual place of {name}", { name: first.partyName || "—" }))).addTo(layer);
        bounds.push(latLng(first.usual));
      }
      const marker = L.marker(pin.at, {
        icon: pinIcon(label, pin.tone, first.far), riseOnHover: true, zIndexOffset: pin.tone === "now" ? 1000 : first.far ? 700 : pin.tone === "done" ? 500 : 0, title: first.partyName || "",
        alt: `${first.partyName || ""}: ${pin.visits.map((v) => `${repText(v)}, ${statusText(v.status)}`).join("; ")}`,
      }).bindPopup(popupOf(pin, (v) => order.get(v.id), (v) => navigate(`/crm-visits?day=${v.plannedDate}`)), { maxWidth: 280 }).addTo(layer);
      pin.visits.forEach((v) => markers.current.set(v.id, marker));
      bounds.push(pin.at);
    });
    // Another day or person moves the map; a new reading of the same doesn't
    const view = `${day}|${chosen?.key ?? ""}|${bounds.length ? "places" : ""}`;
    if (data && fitted.current !== view) {
      fitted.current = view;
      if (bounds.length) map.fitBounds(L.latLngBounds(bounds), { padding: [45, 45], maxZoom: 15 });
    }
    if (openKey !== undefined) markers.current.get(openKey)?.openPopup();
  }, [data, pins, shown, chosen, day, navigate, lang]);

  const show = (v: VisitLine) => {
    const map = mapRef.current, marker = markers.current.get(v.id);
    if (!map || !marker) return;
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 14));
    marker.openPopup();
    // On a phone the map is above the list
    if (window.innerWidth < 1024) mapEl.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const today = todayIso();
  const totals = shown.flatMap((r) => r.visits);
  const count = (status: string) => totals.filter((v) => v.status === status).length;
  const farAway = totals.filter((v) => v.far).length;
  const legend: { key: Tone; label: string; n: number }[] = [
    { key: "now", label: day === today ? "At a customer now" : "Not checked out", n: count("CHECKED_IN") },
    { key: "done", label: "Done", n: count("DONE") },
    { key: "planned", label: "To come", n: count("PLANNED") },
    { key: "missed", label: "Missed", n: count("MISSED") },
  ];

  return (
    <>
      <PageMeta title={tv("Visit map")} description={tv("The day's visits on the map: who is where, and how far each person has come")} />
      <PageBreadcrumb pageTitle="Visit map" />
      <div className="flex flex-col gap-3 py-4 lg:h-[calc(100cqh-48px)]" data-visit-map>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={TOOL} aria-label={tv("Previous day")} onClick={() => go({ day: addDays(day, -1) })}><ChevronLeftIcon className="h-4 w-4 rtl:rotate-180" /></button>
            <input type="date" className={`${TOOL} px-3`} aria-label={tv("Day of the visits")} value={day} onChange={(e) => isDay(e.target.value) && go({ day: e.target.value })} />
            <button type="button" className={TOOL} aria-label={tv("Next day")} onClick={() => go({ day: addDays(day, 1) })}><ChevronRightIcon className="h-4 w-4 rtl:rotate-180" /></button>
            {day !== today && <button type="button" className={`${TOOL} px-3 font-medium`} onClick={() => go({ day: today })}>{tv("Today")}</button>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs" data-legend>
            {legend.map((l) => (
              <span key={l.key} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
                <span className="h-3 w-3 rounded-full" style={{ background: TONES[l.key].fill, border: `2px ${l.key === "planned" || l.key === "missed" ? "dashed" : "solid"} ${TONES[l.key].fill === "#fff" ? TONES[l.key].edge : TONES[l.key].fill}` }} />
                {tv(l.label)} <strong data-count={l.key}>{l.n}</strong>
              </span>
            ))}
            {farAway > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                {tv("Far from the usual place")} <strong data-count="far">{farAway}</strong>
              </span>
            )}
            <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> {readAt ? tv("Updated {time}", { time: formatTime(readAt.toISOString()) }) : tv("Refresh")}
            </button>
          </div>
        </div>

        {failed && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {tv("The visits could not be loaded")}{" "}
            <button type="button" className="font-semibold underline" onClick={() => void load()}>{tv("Try again")}</button>
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
          <aside className="order-2 flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-900 lg:order-1">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800 dark:border-gray-800 dark:text-gray-100">
              <span>{day === today ? tv("Today") : formatDate(day)}</span>
              {chosen && <button type="button" className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => go({ rep: "" })} data-everyone>{tv("Show everyone")}</button>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!data ? (
                <p className="p-4 text-sm text-slate-500 dark:text-gray-400">{failed ? "" : tv("Loading…")}</p>
              ) : rounds.length === 0 ? (
                <p className="p-4 text-sm text-slate-500 dark:text-gray-400" data-empty>{tv("No visits on this day.")}</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                  {shown.map((r) => {
                    const open = r.key === chosen?.key || rounds.length === 1;
                    return (
                      <li key={r.key} data-person={r.key}>
                        <button type="button" aria-expanded={open} onClick={() => go({ rep: r.key === chosen?.key ? "" : r.key })}
                          className="w-full px-4 py-3 text-start hover:bg-slate-50 dark:hover:bg-gray-800">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-slate-800 dark:text-gray-100">{r.name}</span>
                            <span className="shrink-0 text-xs text-slate-600 dark:text-gray-300">{tv("{made} of {count} made", { made: r.made, count: r.counted })}</span>
                          </span>
                          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800">
                            <span className="block h-1.5 rounded-full bg-emerald-600" style={{ width: `${r.counted ? (r.made / r.counted) * 100 : 0}%` }} />
                          </span>
                          <span className={`mt-1.5 block truncate text-xs ${r.now ? "font-semibold text-cyan-700 dark:text-cyan-300" : "text-slate-500 dark:text-gray-400"}`} data-where>
                            {r.now ? tv(day === today ? "At {name} since {time}" : "Not checked out of {name}, in at {time}", { name: r.now.partyName || "—", time: formatTime(r.now.checkInAt) })
                              : r.last ? tv("Last at {name}, left at {time}", { name: r.last.partyName || "—", time: formatTime(r.last.checkOutAt) })
                                : tv("Not checked in yet")}
                          </span>
                        </button>
                        {open && (
                          <ol className="space-y-1 px-2 pb-3">
                            {r.visits.map((v) => {
                              const onMap = !!placeOf(v);
                              return (
                                <li key={v.id}>
                                  <button type="button" disabled={!onMap} onClick={() => show(v)} data-visit={v.id}
                                    title={onMap || v.status === "CANCELLED" ? undefined : tv("Not on the map")}
                                    className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-start enabled:hover:bg-slate-50 dark:enabled:hover:bg-gray-800">
                                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-700 dark:bg-gray-700 dark:text-gray-100">{r.order.get(v.id) ?? "–"}</span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm text-slate-800 dark:text-gray-100">{v.partyName}</span>
                                      <span className="block text-xs text-slate-500 dark:text-gray-400">
                                        {v.checkInAt
                                          ? `${formatTime(v.checkInAt)}${v.checkOutAt ? ` – ${formatTime(v.checkOutAt)} · ${minutesText(v.minutesOnSite)}` : ""}`
                                          : v.plannedTime ? formatTime(v.plannedTime) : ""}
                                      </span>
                                      {v.far && v.distanceMeters != null && (
                                        <span className="block text-xs font-semibold text-amber-700 dark:text-amber-300">{tv("{distance} away", { distance: distanceText(v.distanceMeters) })}</span>
                                      )}
                                    </span>
                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${CHIP[v.status] ?? CHIP.PLANNED}`}>{statusText(v.status)}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ol>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="border-t border-slate-100 px-4 py-2.5 text-xs dark:border-gray-800">
              <Link to={`/reports/visits`} className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300">{tv("Visit Report for a longer period")}</Link>
            </div>
          </aside>

          <div className="order-1 flex min-h-0 flex-col gap-2 lg:order-2">
            {/* Leaflet lays its tiles out from the left, on Arabic screens too */}
            <div className="relative min-h-[52vh] flex-1 overflow-hidden rounded-xl border border-slate-200 dark:border-gray-700 lg:min-h-0">
              <div ref={mapEl} dir="ltr" className="absolute inset-0 z-0" role="region" aria-label={tv("Map of the visits")} />
            </div>
            <div className="space-y-0.5 text-xs text-slate-500 dark:text-gray-400" data-notes>
              {rounds.length > 0 && (
                <p className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0" />{shown.length === 1 ? tv("The line joins the check-ins in the order they were made; it is not the road taken.") : tv("Choose a person to see their round in order.")}</p>
              )}
              {missing > 0 && <p data-missing>{tv("Not on the map: {count}. A customer's place is learnt at the first check-in there.", { count: missing })}</p>}
              {hidden > 0 && <p data-hidden>{tv("Where people checked in is shown only to them, whoever manages their team, and CRM administrators. Not shown to you: {count}.", { count: hidden })}</p>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
