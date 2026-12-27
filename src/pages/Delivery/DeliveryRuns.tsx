import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowDown, ArrowUp, Clock, MapPin, Plus, Route as RouteIcon, Save, Settings, Sparkles, Trash2, X } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatNumber, formatTime } from "../../company/format";
import { currentCompanyCountry } from "../../company/companyApi";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t, useLanguage } from "../../i18n/i18n";
import { todayIso } from "../../utils/localDate";
import { DELIVERY_API, apiError, useDeliveryLookups } from "./deliveryShared";
import RunPerformance from "./RunPerformance";
import DriverScores from "../../smartchecks/DriverScores";
import FailedDrops from "../../smartchecks/FailedDrops";
import RunCo2 from "./RunCo2";
import LoadPlan from "../../smartchecks/LoadPlan";
import LateRisk from "../../smartchecks/LateRisk";
import AutoTrips, { MadeByRule, autoTripsLabel } from "./AutoTrips";
import { askConfirm } from "../../Services/dialogs";

/**
 * Delivery runs (LEAD-12 step 1): a vehicle's delivery orders for a day, put in order with a planned arrival at each.
 * Distances are straight lines × 1.3 for roads, at the company's average speed; the map uses OpenStreetMap tiles.
 */

const RUNS = `${DELIVERY_API}/runs`;
const INPUT =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const LABEL = "mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300";

interface OrderView {
  id: number; deliveryOrderNumber: string; customerName: string; status: string; deliveryDate: string | null;
  addressId: number | null; address: string | null; latitude: number | null; longitude: number | null;
  windowFrom: string | null; windowTo: string | null; windowFromAddress: boolean; vehicleId: number | null; vehiclePlate: string | null;
}
// state (step 2): DONE, NO_PIN, LATE, AT_RISK or ON_TIME against the window; liveEta from the van's last GPS point once the run started
interface StopView {
  sequence: number; order: OrderView; plannedEta: string | null; legKm: number | null; waitMinutes: number | null; late: boolean;
  liveEta: string | null; arrivedAt: string | null; state: string; textNote: string | null; trackLink: string | null;
}
interface RunView {
  id: number; vehicleId: number; vehiclePlate: string; runDate: string; startTime: string; warehouseId: number | null;
  startLatitude: number | null; startLongitude: number | null; status: string; plannedKm: number | null; plannedMinutes: number | null;
  finishAt: string | null; optimisedAt: string | null; lateStops: number; unpinnedStops: number; stops: StopView[];
  startedAt: string | null; liveAt: string | null; byRule?: boolean;
}
interface SettingsView {
  averageSpeedKmh: number; stopMinutes: number; startLatitude: number | null; startLongitude: number | null; startName: string | null; fromDefaults: boolean;
  textCustomers: boolean; country: string | null;
  // step 3: learnt each night from finished runs; used* is what runs plan with
  useLearnt: boolean; learntSpeedKmh: number | null; learntStopMinutes: number | null; learntLegs: number | null; learntAt: string | null;
  usedSpeedKmh: number; usedStopMinutes: number;
}

const STATE_STYLE: Record<string, string> = {
  ON_TIME: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  AT_RISK: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  LATE: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  DONE: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300",
  NO_PIN: "bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400",
};
const STATE_LABEL: Record<string, string> = { ON_TIME: "On time", AT_RISK: "Cutting it close", LATE: "Late", DONE: "Done", NO_PIN: "No pin" };

// What the next click on the map sets
type PinMode = { kind: "address"; addressId: number; label: string } | { kind: "start" } | null;

const HOME: Record<string, [L.LatLngTuple, number]> = {
  AED: [[25.2, 55.27], 10], SAR: [[24.71, 46.67], 10], QAR: [[25.29, 51.53], 11], KWD: [[29.37, 47.98], 11],
  BHD: [[26.22, 50.58], 11], OMR: [[23.59, 58.38], 10], INR: [[20.59, 78.96], 5],
};
const hhmm = (time?: string | null) => (time ? time.slice(0, 5) : "");
const windowText = (o: OrderView) =>
  o.windowFrom || o.windowTo ? `${hhmm(o.windowFrom) || "…"} – ${hhmm(o.windowTo) || "…"}` : "";

const stopIcon = (label: string, color: string) =>
  L.divIcon({
    className: "",
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};color:#fff;font:600 12px/26px system-ui;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4)">${label}</div>`,
  });

export default function DeliveryRuns() {
  useLanguage();
  const { canCreate, canUpdate, canDelete, canApprove } = usePermissions();
  const [showAuto, setShowAuto] = useState(false);
  const { vehicles } = useDeliveryLookups(["vehicles"]);
  const [date, setDate] = useState(todayIso());
  const [runs, setRuns] = useState<RunView[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [candidates, setCandidates] = useState<OrderView[]>([]);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [form, setForm] = useState<{ id: number | null; vehicleId: string; startTime: string; orderIds: number[] } | null>(null);
  const [settingsForm, setSettingsForm] = useState<{ speed: string; minutes: string; name: string; texts: boolean; learnt: boolean } | null>(null);
  const [windowFor, setWindowFor] = useState<{ orderId: number; from: string; to: string } | null>(null);
  const [pinMode, setPinMode] = useState<PinMode>(null);
  const [busy, setBusy] = useState(false);

  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const pinModeRef = useRef<PinMode>(null);
  const fittedRef = useRef<string>("");
  pinModeRef.current = pinMode;

  const selected = runs.find((r) => r.id === selectedId) ?? null;
  // A run that has started (its trip began) is followed, not changed
  const editable = canUpdate && selected?.status === "PLANNED";

  const load = useCallback(() => {
    axios.get<RunView[]>(RUNS, { params: { date } }).then((r) => {
      setRuns(r.data);
      setSelectedId((id) => (id != null && r.data.some((x) => x.id === id) ? id : r.data[0]?.id ?? null));
    }).catch((e) => ToasterService.error(apiError(e, t("Could not load the runs"))));
    axios.get<OrderView[]>(`${RUNS}/candidates`, { params: { date } }).then((r) => setCandidates(r.data)).catch(() => setCandidates([]));
  }, [date]);

  useEffect(() => { load(); }, [load]);
  // Today's runs: the live ETAs are worked out again every two minutes on the server, so look again each minute
  const liveDay = date === todayIso();
  useEffect(() => {
    if (!liveDay) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        axios.get<RunView[]>(RUNS, { params: { date }, quiet: true } as object).then((r) => setRuns(r.data)).catch(() => {});
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [liveDay, date]);
  useEffect(() => {
    axios.get<SettingsView>(`${RUNS}/settings`).then((r) => setSettings(r.data)).catch(() => setSettings(null));
  }, []);

  const replace = (run: RunView) => setRuns((all) => all.map((r) => (r.id === run.id ? run : r)));

  // A pin or window changed: the ETAs are worked out again in the same order
  const replan = (run: RunView) =>
    axios.put<RunView>(`${RUNS}/${run.id}/order`, run.stops.map((s) => s.order.id)).then((r) => replace(r.data));

  // --- the map ---
  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const [center, zoom] = HOME[companyCurrency()] ?? HOME.INR;
    const map = L.map(mapEl.current).setView(center, zoom);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      const mode = pinModeRef.current;
      if (!mode) return;
      const latitude = Number(e.latlng.lat.toFixed(6));
      const longitude = Number(e.latlng.lng.toFixed(6));
      setPinMode(null);
      if (mode.kind === "address") {
        axios.put(`${RUNS}/addresses/${mode.addressId}/pin`, { latitude, longitude })
          .then(() => { ToasterService.success(t("Pin set for {name}", { name: mode.label })); setRunsAfterPin(); })
          .catch((err) => ToasterService.error(apiError(err, t("Could not set the pin"))));
      } else {
        setSettingsFromMap(latitude, longitude);
      }
    });
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Callbacks used from the map's click handler (set each render so they see the current state)
  const afterPinRef = useRef<() => void>(() => {});
  const startRef = useRef<(lat: number, lng: number) => void>(() => {});
  const setRunsAfterPin = () => afterPinRef.current();
  const setSettingsFromMap = (lat: number, lng: number) => startRef.current(lat, lng);
  afterPinRef.current = () => {
    if (selected) replan(selected).catch(() => load());
    else load();
  };
  startRef.current = (lat, lng) => {
    const body = { averageSpeedKmh: settings?.fromDefaults ? null : settings?.averageSpeedKmh, stopMinutes: settings?.fromDefaults ? null : settings?.stopMinutes,
      startLatitude: lat, startLongitude: lng, startName: settings?.startName ?? null, textCustomers: settings?.textCustomers ?? true, country: currentCompanyCountry() };
    axios.put<SettingsView>(`${RUNS}/settings`, body).then((r) => { setSettings(r.data); ToasterService.success(t("Start point saved")); })
      .catch((err) => ToasterService.error(apiError(err, t("Could not save the settings"))));
  };

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const points: L.LatLngTuple[] = [];
    const start = selected && selected.startLatitude != null ? [selected.startLatitude, selected.startLongitude] as L.LatLngTuple
      : settings?.startLatitude != null ? [settings.startLatitude, settings.startLongitude!] as L.LatLngTuple : null;
    if (start) {
      L.marker(start, { icon: stopIcon("S", "#334155") }).bindTooltip(settings?.startName || t("Start")).addTo(layer);
      points.push(start);
    }
    for (const s of selected?.stops ?? []) {
      if (s.order.latitude == null || s.order.longitude == null) continue;
      const p: L.LatLngTuple = [s.order.latitude, s.order.longitude];
      const eta = s.liveEta ?? s.plannedEta;
      const color = s.state === "DONE" ? "#94a3b8" : s.state === "LATE" || (!s.liveEta && s.late) ? "#e11d48" : s.state === "AT_RISK" ? "#d97706" : "#0891b2";
      L.marker(p, { icon: stopIcon(String(s.sequence), color) })
        .bindTooltip(`${s.sequence}. ${s.order.customerName}${eta && s.state !== "DONE" ? ` · ${formatTime(eta)}` : ""}`).addTo(layer);
      points.push(p);
    }
    if (points.length > 1) L.polyline(points, { color: "#0891b2", weight: 3, opacity: 0.7, dashArray: "6 6" }).addTo(layer);
    // Fit the map when another run is picked, not on every minute's refresh
    const fitKey = `${selected?.id ?? "none"}:${points.length}`;
    if (points.length && fittedRef.current !== fitKey) {
      map.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 14 });
      fittedRef.current = fitKey;
    }
  }, [selected, settings]);

  useEffect(() => {
    if (mapEl.current) mapEl.current.style.cursor = pinMode ? "crosshair" : "";
  }, [pinMode]);

  // --- actions ---
  const saveRun = () => {
    if (!form) return;
    if (!form.vehicleId) { ToasterService.error(t("Pick the vehicle")); return; }
    setBusy(true);
    const body = { vehicleId: Number(form.vehicleId), runDate: date, startTime: form.startTime || null, deliveryOrderIds: form.orderIds };
    const call = form.id == null ? axios.post<RunView>(RUNS, body) : axios.put<RunView>(`${RUNS}/${form.id}`, body);
    call.then((r) => { setForm(null); setSelectedId(r.data.id); load(); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not save the run"))))
      .finally(() => setBusy(false));
  };

  const optimise = (run: RunView) => {
    setBusy(true);
    axios.post<RunView>(`${RUNS}/${run.id}/optimise`).then((r) => replace(r.data))
      .catch((e) => ToasterService.error(apiError(e, t("Could not put the stops in order"))))
      .finally(() => setBusy(false));
  };

  const move = (run: RunView, index: number, by: number) => {
    const ids = run.stops.map((s) => s.order.id);
    const to = index + by;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    axios.put<RunView>(`${RUNS}/${run.id}/order`, ids).then((r) => replace(r.data))
      .catch((e) => ToasterService.error(apiError(e, t("Could not change the order"))));
  };

  const deleteRun = async (run: RunView) => {
    if (!await askConfirm(t("Delete the run for {plate}? Its orders stay on the vehicle.", { plate: run.vehiclePlate }), "Delete")) return;
    axios.delete(`${RUNS}/${run.id}`).then(() => { setSelectedId(null); load(); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not delete the run"))));
  };

  const saveWindow = () => {
    if (!windowFor || !selected) return;
    axios.put(`${RUNS}/orders/${windowFor.orderId}/window`, { from: windowFor.from || null, to: windowFor.to || null })
      .then(() => { setWindowFor(null); return replan(selected); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not save the window"))));
  };

  const saveSettings = () => {
    if (!settingsForm) return;
    const body = { averageSpeedKmh: settingsForm.speed ? Number(settingsForm.speed) : null, stopMinutes: settingsForm.minutes ? Number(settingsForm.minutes) : null,
      startLatitude: settings?.startLatitude ?? null, startLongitude: settings?.startLongitude ?? null, startName: settingsForm.name || null,
      textCustomers: settingsForm.texts, country: currentCompanyCountry(), useLearnt: settingsForm.learnt };
    axios.put<SettingsView>(`${RUNS}/settings`, body).then((r) => { setSettings(r.data); setSettingsForm(null); })
      .catch((e) => ToasterService.error(apiError(e, t("Could not save the settings"))));
  };

  const formChoices = useMemo(() => {
    if (!form) return [];
    const onRun = form.id != null ? (runs.find((r) => r.id === form.id)?.stops.map((s) => s.order) ?? []) : [];
    return [...onRun, ...candidates.filter((c) => !onRun.some((o) => o.id === c.id))];
  }, [form, runs, candidates]);

  return (
    <div className={PAGE_BODY}>
      <PageMeta title={t("Delivery runs")} description="Plan each vehicle's stops for the day with arrival times" />
      <PageBreadcrumb pageTitle="Delivery runs" />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-44">
          <label className={LABEL} htmlFor="dr-date">{t("Day")}</label>
          <input id="dr-date" type="date" className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {canCreate && (
          <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ id: null, vehicleId: "", startTime: "08:00", orderIds: [] })}>
            <Plus size={14} /> {t("Plan a run")}
          </button>
        )}
        <button type="button" className={SECONDARY_BUTTON} onClick={() => setShowAuto(true)}>
          <Clock size={14} /> {autoTripsLabel()}
        </button>
        <span className="text-sm text-slate-500 dark:text-gray-400">
          {t("{n} open order(s) not on a run", { n: candidates.length })}
        </span>
      </div>

      {form && (
        <div className={`${CARD} mb-4 p-4`}>
          <h2 className={CARD_TITLE}>{form.id == null ? t("Plan a run") : t("Change the run")}</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            <div className="w-56">
              <label className={LABEL} htmlFor="dr-vehicle">{t("Vehicle")}</label>
              <select id="dr-vehicle" className={INPUT} value={form.vehicleId} disabled={form.id != null}
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
                <option value="">{t("Pick the vehicle")}</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
              </select>
            </div>
            <div className="w-32">
              <label className={LABEL} htmlFor="dr-start">{t("Leaves at")}</label>
              <input id="dr-start" type="time" className={INPUT} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">{t("Tick the orders for this run. They go on its vehicle, so they show on the driver's phone.")}</p>
          <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-gray-700">
            {formChoices.length === 0 ? (
              <p className="p-3 text-sm text-slate-500 dark:text-gray-400">{t("No open orders are due by this day.")}</p>
            ) : formChoices.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-start gap-2 border-b border-slate-100 px-3 py-2 text-sm last:border-0 dark:border-gray-800">
                <input type="checkbox" className="mt-1" checked={form.orderIds.includes(o.id)}
                  onChange={(e) => setForm({ ...form, orderIds: e.target.checked ? [...form.orderIds, o.id] : form.orderIds.filter((x) => x !== o.id) })} />
                <span className="flex-1">
                  <span className="font-medium text-slate-800 dark:text-white/90">{o.deliveryOrderNumber}</span> · {o.customerName}
                  <span className="block text-xs text-slate-500 dark:text-gray-400">
                    {o.address ?? t("No address")}{windowText(o) ? ` · ${windowText(o)}` : ""}
                    {o.latitude == null ? ` · ${t("no pin")}` : ""}
                    {o.vehiclePlate && o.vehiclePlate !== vehicles.find((v) => String(v.id) === form.vehicleId)?.licensePlate ? ` · ${t("now on {plate}", { plate: o.vehiclePlate })}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveRun}><Save size={14} /> {t("Save")}</button>
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
          </div>
        </div>
      )}

      {showAuto && <AutoTrips open canChange={canApprove} onClose={() => { setShowAuto(false); load(); }} onOpenDay={setDate} />}

      {date >= todayIso() && <LoadPlan date={date} canCreate={canCreate} onMade={load} />}
      <div className="mb-4"><LateRisk /></div>

      <div className="grid gap-4 xl:grid-cols-[18rem_1fr]">
        <div className={`${CARD} p-3`}>
          <h2 className={CARD_TITLE}>{t("Runs on {date}", { date: formatDate(date) })}</h2>
          {runs.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">{t("No runs planned for this day.")}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {runs.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelectedId(r.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-start text-sm ${r.id === selectedId ? "border-cyan-500 bg-cyan-50/60 dark:bg-cyan-950/40" : "border-slate-200 hover:bg-slate-50 dark:border-gray-700 dark:hover:bg-white/5"}`}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-white/90">{r.vehiclePlate}</span>
                      {r.status !== "PLANNED" && (
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${r.status === "DONE" ? STATE_STYLE.DONE : "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300"}`}>
                          {r.status === "DONE" ? t("Done") : t("On the road")}
                        </span>
                      )}
                    </span>
                    <MadeByRule byRule={r.byRule} />
                    {r.status === "STARTED" && r.stops.some((s) => s.state === "LATE" || s.state === "AT_RISK") && (
                      <span className="block text-xs text-rose-700 dark:text-rose-400">
                        {t("{n} running late or close", { n: r.stops.filter((s) => s.state === "LATE" || s.state === "AT_RISK").length })}
                      </span>
                    )}
                    <span className="block text-xs text-slate-500 dark:text-gray-400">
                      {t("{n} stop(s)", { n: r.stops.length })} · {hhmm(r.startTime)}{r.finishAt ? ` – ${formatTime(r.finishAt)}` : ""}
                      {r.plannedKm != null ? ` · ${formatNumber(r.plannedKm, 1)} km` : ""}
                    </span>
                    {(r.lateStops > 0 || r.unpinnedStops > 0) && (
                      <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">
                        {[r.lateStops > 0 ? t("{n} late", { n: r.lateStops }) : "", r.unpinnedStops > 0 ? t("{n} without a pin", { n: r.unpinnedStops }) : ""].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {settings && (
            <div className="mt-4 border-t border-slate-100 pt-3 text-sm dark:border-gray-800">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{t("How runs are planned")}</h3>
                {canUpdate && settingsForm == null && (
                  <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Change")}
                    onClick={() => setSettingsForm({ speed: String(settings.averageSpeedKmh), minutes: String(settings.stopMinutes), name: settings.startName ?? "", texts: settings.textCustomers, learnt: settings.useLearnt })}>
                    <Settings size={14} />
                  </button>
                )}
              </div>
              {settingsForm == null ? (
                <p className="mt-1 text-slate-700 dark:text-gray-200">
                  {t("{speed} km/h on average, {minutes} minutes a stop.", { speed: settings.usedSpeedKmh, minutes: settings.usedStopMinutes })}{" "}
                  {settings.useLearnt && settings.learntSpeedKmh != null ? t("Learnt from {n} deliveries in the last 30 days.", { n: settings.learntLegs ?? 0 }) + " " : ""}
                  {settings.startLatitude != null ? t("Runs start at {name}.", { name: settings.startName || t("the start pin") }) : t("No start point yet: runs start at their first stop.")}{" "}
                  {settings.textCustomers ? t("Customers get a text when the van is on the way.") : t("Customers are not texted.")}
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className={LABEL} htmlFor="dr-speed">{t("km/h")}</label>
                      <input id="dr-speed" type="number" min={5} max={120} className={INPUT} value={settingsForm.speed} onChange={(e) => setSettingsForm({ ...settingsForm, speed: e.target.value })} />
                    </div>
                    <div className="flex-1">
                      <label className={LABEL} htmlFor="dr-minutes">{t("Minutes a stop")}</label>
                      <input id="dr-minutes" type="number" min={0} max={240} className={INPUT} value={settingsForm.minutes} onChange={(e) => setSettingsForm({ ...settingsForm, minutes: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <label className={LABEL} htmlFor="dr-start-name">{t("Start point name")}</label>
                    <input id="dr-start-name" className={INPUT} maxLength={100} value={settingsForm.name} placeholder={t("e.g. Main warehouse")} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} />
                  </div>
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setPinMode({ kind: "start" })}><MapPin size={14} /> {t("Set the start on the map")}</button>
                  <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
                    <input type="checkbox" className="mt-1" checked={settingsForm.texts} onChange={(e) => setSettingsForm({ ...settingsForm, texts: e.target.checked })} />
                    <span>{t("Text customers when the van is on the way, when they are next, and if it runs 30 minutes late (by the company's SMS / WhatsApp channels)")}</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
                    <input type="checkbox" className="mt-1" checked={settingsForm.learnt} onChange={(e) => setSettingsForm({ ...settingsForm, learnt: e.target.checked })} />
                    <span>
                      {t("Use the speed and minutes a stop learnt from finished runs")}
                      <span className="block text-xs text-slate-500 dark:text-gray-400">
                        {settings.learntSpeedKmh != null
                          ? t("Learnt: {speed} km/h, {minutes} minutes a stop, from {n} deliveries.", { speed: settings.learntSpeedKmh, minutes: settings.learntStopMinutes ?? 0, n: settings.learntLegs ?? 0 })
                          : t("Nothing learnt yet: it takes at least 10 deliveries one after another on finished runs.")}
                      </span>
                    </span>
                  </label>
                  <div className="flex gap-2">
                    <button type="button" className={PRIMARY_BUTTON} onClick={saveSettings}><Save size={14} /> {t("Save")}</button>
                    <button type="button" className={SECONDARY_BUTTON} onClick={() => setSettingsForm(null)}>{t("Cancel")}</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className={`${CARD} overflow-hidden`}>
            {pinMode && (
              <div className="flex items-center justify-between gap-2 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                <span>{pinMode.kind === "start" ? t("Click the map where runs start.") : t("Click the map where {name} is.", { name: pinMode.label })}</span>
                <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Cancel")} onClick={() => setPinMode(null)}><X size={14} /></button>
              </div>
            )}
            {/* isolate: the map's own layers stay under dialogs */}
            <div ref={mapEl} className="isolate h-80 w-full" />
          </div>

          {selected && (
            <div className={`${CARD} p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={CARD_TITLE}>{t("{plate} on {date}", { plate: selected.vehiclePlate, date: formatDate(selected.runDate) })}</h2>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {t("Leaves {start}", { start: hhmm(selected.startTime) })}
                    {selected.finishAt ? ` · ${t("last stop done about {time}", { time: formatTime(selected.finishAt) })}` : ""}
                    {selected.plannedKm != null ? ` · ${t("about {km} km", { km: formatNumber(selected.plannedKm, 1) })}` : ""}
                  </p>
                  {selected.startedAt && (
                    <p className="text-xs font-medium text-cyan-700 dark:text-cyan-400">
                      {selected.status === "DONE" ? t("All stops done") : t("On the road since {time}", { time: formatTime(selected.startedAt) })}
                      {selected.liveAt && selected.status !== "DONE" ? ` · ${t("arrival times updated {time}", { time: formatTime(selected.liveAt) })}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {editable && (
                    <>
                      <button type="button" className={PRIMARY_BUTTON} disabled={busy || selected.stops.length < 2} onClick={() => optimise(selected)}>
                        <Sparkles size={14} /> {t("Optimise")}
                      </button>
                      <button type="button" className={SECONDARY_BUTTON}
                        onClick={() => setForm({ id: selected.id, vehicleId: String(selected.vehicleId), startTime: hhmm(selected.startTime), orderIds: selected.stops.map((s) => s.order.id) })}>
                        <RouteIcon size={14} /> {t("Change stops")}
                      </button>
                    </>
                  )}
                  {canDelete && selected.status === "PLANNED" && (
                    <button type="button" className={SECONDARY_BUTTON} onClick={() => deleteRun(selected)}><Trash2 size={14} /> {t("Delete")}</button>
                  )}
                </div>
              </div>
              {selected.unpinnedStops > 0 && (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{t("Stops without a map pin go last and have no arrival time. Set their pin on the map, or it is set from the first proof of delivery there.")}</p>
              )}
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr>
                      <th className={TH}>#</th>
                      <th className={TH}>{t("Order")}</th>
                      <th className={TH}>{t("Address")}</th>
                      <th className={TH}>{t("Window")}</th>
                      <th className={`${TH} text-end`}>{selected.startedAt ? t("Arrives (live)") : t("Arrives")}</th>
                      <th className={`${TH} text-end`}>{t("km")}</th>
                      <th className={TH} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {selected.stops.map((s, i) => (
                      <tr key={s.order.id}>
                        <td className={`${TD} font-semibold`}>{s.sequence}</td>
                        <td className={TD}>
                          <span className="font-medium text-slate-800 dark:text-white/90">{s.order.deliveryOrderNumber}</span>
                          <span className="block text-xs text-slate-500 dark:text-gray-400">{s.order.customerName}</span>
                          {s.textNote && <span className="block text-xs text-slate-400 dark:text-gray-500">{t("Text: {note}", { note: s.textNote })}</span>}
                          {s.trackLink && s.state !== "DONE" && (
                            <button type="button" className="text-xs text-cyan-700 hover:underline dark:text-cyan-400"
                              onClick={() => navigator.clipboard?.writeText(s.trackLink!).then(() => ToasterService.success(t("Tracking link copied")))}>
                              {t("Copy tracking link")}
                            </button>
                          )}
                        </td>
                        <td className={TD}>
                          {s.order.address ?? t("No address")}
                          {s.order.latitude == null && s.order.addressId != null && canUpdate && (
                            <button type="button" className="ms-1 inline-flex items-center gap-1 text-xs text-cyan-700 hover:underline dark:text-cyan-400"
                              onClick={() => setPinMode({ kind: "address", addressId: s.order.addressId!, label: s.order.customerName })}>
                              <MapPin size={12} /> {t("Set pin")}
                            </button>
                          )}
                        </td>
                        <td className={TD}>
                          {windowFor?.orderId === s.order.id ? (
                            <span className="flex items-center gap-1">
                              <input type="time" aria-label={t("From")} className={`${INPUT} h-8 w-24`} value={windowFor.from} onChange={(e) => setWindowFor({ ...windowFor, from: e.target.value })} />
                              <input type="time" aria-label={t("To")} className={`${INPUT} h-8 w-24`} value={windowFor.to} onChange={(e) => setWindowFor({ ...windowFor, to: e.target.value })} />
                              <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Save")} onClick={saveWindow}><Save size={14} /></button>
                              <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Cancel")} onClick={() => setWindowFor(null)}><X size={14} /></button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              {windowText(s.order) || "—"}
                              {s.order.windowFromAddress && <span className="text-xs text-slate-400">({t("usual")})</span>}
                              {editable && (
                                <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Change the window")}
                                  onClick={() => setWindowFor({ orderId: s.order.id, from: hhmm(s.order.windowFrom), to: hhmm(s.order.windowTo) })}>
                                  <Clock size={12} />
                                </button>
                              )}
                            </span>
                          )}
                        </td>
                        {selected.startedAt ? (
                          // On the road: the live arrival (or when it was done) and how it stands against the window
                          <td className={`${TD} text-end`}>
                            {s.state === "DONE" ? (
                              <span className="font-medium">{s.arrivedAt ? formatTime(s.arrivedAt) : "—"}</span>
                            ) : s.liveEta ? (
                              <span className="font-medium">{formatTime(s.liveEta)}</span>
                            ) : "—"}
                            <span className={`ms-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${STATE_STYLE[s.state] ?? STATE_STYLE.NO_PIN}`}>
                              {t(STATE_LABEL[s.state] ?? s.state)}
                            </span>
                            {s.plannedEta && s.state !== "DONE" && (
                              <span className="block text-xs text-slate-500 dark:text-gray-400">{t("planned {time}", { time: formatTime(s.plannedEta) })}</span>
                            )}
                          </td>
                        ) : (
                          <td className={`${TD} text-end`}>
                            {s.plannedEta ? (
                              <span className={s.late ? "font-medium text-rose-700 dark:text-rose-400" : "font-medium"}>{formatTime(s.plannedEta)}</span>
                            ) : "—"}
                            {s.late && <span className="block text-xs text-rose-700 dark:text-rose-400">{t("after the window")}</span>}
                            {!!s.waitMinutes && s.waitMinutes > 0 && <span className="block text-xs text-slate-500 dark:text-gray-400">{t("waits {n} min", { n: s.waitMinutes })}</span>}
                          </td>
                        )}
                        <td className={`${TD} text-end`}>{s.legKm != null ? formatNumber(s.legKm, 1) : "—"}</td>
                        <td className={`${TD} whitespace-nowrap text-end`}>
                          {editable && (
                            <>
                              <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Earlier")} disabled={i === 0} onClick={() => move(selected, i, -1)}><ArrowUp size={14} /></button>
                              <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Later")} disabled={i === selected.stops.length - 1} onClick={() => move(selected, i, 1)}><ArrowDown size={14} /></button>
                              <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Take off the run")}
                                onClick={() => axios.put<RunView>(`${RUNS}/${selected.id}`, { deliveryOrderIds: selected.stops.filter((x) => x.order.id !== s.order.id).map((x) => x.order.id) })
                                  .then(() => load()).catch((e) => ToasterService.error(apiError(e, t("Could not change the run"))))}>
                                <X size={14} />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
                {t("Distances are straight lines plus 30% for roads, so arrival times are a guide; traffic is not known.")}
              </p>
              <RunCo2 runId={selected.id} status={selected.status} />
            </div>
          )}
        </div>
      </div>
      <RunPerformance onOpen={(runDate, runId) => { setDate(runDate); setSelectedId(runId); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
      <DriverScores />
      <FailedDrops />
    </div>
  );
}
