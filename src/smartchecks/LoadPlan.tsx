import { useEffect, useState } from "react";
import axios from "axios";
import { Truck } from "lucide-react";
import { Link } from "react-router-dom";
import { ToasterService } from "../Services/ToasterService";
import { formatTime } from "../company/format";
import { apiError } from "../pages/Delivery/deliveryShared";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/**
 * Delivery Runs: the day's open orders fitted into the free vehicles by weight, volume and drop order. It only proposes;
 * each load becomes a run with one click. Shows nothing while the check is off.
 */

const RUNS = "/v1/api/delivery/runs";

interface Drop {
  sequence: number; orderId: number; deliveryOrderNumber: string; customerName: string | null; address: string | null; kg: number; weightKnown: boolean;
  m3: number; volumeKnown: boolean; eta: string | null; windowFrom: string | null; windowTo: string | null; late: boolean; nowOn: string | null;
}
interface Load {
  vehicleId: number; plate: string; type: string | null; capacityKg: number; capacityM3: number | null; kg: number; m3: number; km: number; finishAt: string | null;
  late: number; weightUnknown: number; volumeUnknown: number; drops: Drop[];
}
interface View {
  on: boolean; goodsRead: boolean; date: string; startTime: string; hours: number; startKnown: boolean; orders: number; loads: Load[];
  left: { orderId: number; deliveryOrderNumber: string; customerName: string | null; kg: number | null; m3: number | null; reason: string }[];
  vehiclesOut: { vehicleId: number; plate: string; reason: string }[];
  missing: { productId: number; product: string; orders: number; volumeOnly: boolean }[]; moreMissing: number;
}

const INPUT = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";
const LABEL = "mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300";
const LEFT: Record<string, string> = {
  TOO_BIG: "more than any free vehicle holds; split it", NO_ROOM: "no room or time left", LATER: "not planned: more than 200 orders are due",
};
const OUT: Record<string, string> = { NO_CAPACITY: "no capacity entered", HAS_RUN: "already has a run that day", NOT_IN_USE: "not in use" };
// Kept together left to right, also in Arabic text
const kilos = (v: number) => `\u2066${count(v)} kg\u2069`;
const count = (v: number, digits = 1) => Number(v).toLocaleString("en", { maximumFractionDigits: digits });

/** How full it is; the known part only, when some weights aren't entered. */
function Bar({ label, value, limit, unit, unknown }: { label: string; value: number; limit: number; unit: string; unknown: number }) {
  const percent = limit > 0 ? Math.round((value / limit) * 100) : 0;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-600 dark:text-gray-300">
        <span>{label}</span>
        <span><bdi dir="ltr">{unknown > 0 ? "≥ " : ""}{count(value, 2)} / {count(limit, 2)} {unit}</bdi> · {percent}%</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-gray-700" role="img" aria-label={`${label} ${percent}%`}>
        <div className={`h-full rounded-full ${unknown > 0 ? "bg-amber-500" : "bg-cyan-600"}`} style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
    </div>
  );
}

export default function LoadPlan({ date, canCreate, onMade }: { date: string; canCreate: boolean; onMade: () => void }) {
  const on = useCheck<{ on: boolean }>(`${RUNS}/load-plan/on`)?.on;
  const [start, setStart] = useState("08:00");
  const [hours, setHours] = useState("9");
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);

  // Another day's plan is not this day's
  useEffect(() => { setView(null); }, [date]);

  if (!on) return null;

  const suggest = () => {
    setBusy(true);
    axios.get<View>(`${RUNS}/load-plan`, { params: { date, startTime: start || undefined, hours: hours || undefined } })
      .then((r) => setView(r.data.date === date ? r.data : null))
      .catch((e) => ToasterService.error(apiError(e, st("The load plan could not be made"))))
      .finally(() => setBusy(false));
  };

  // One after the other: a run that can't be made (an order was just taken) stops the rest, and the made ones stay
  const make = async (loads: Load[]) => {
    if (!view) return;
    setBusy(true);
    let made = 0;
    try {
      for (const load of loads) {
        await axios.post(RUNS, { vehicleId: load.vehicleId, runDate: date, startTime: view.startTime, deliveryOrderIds: load.drops.map((d) => d.orderId) }, { quiet: true } as object);
        made += 1;
        setView((v) => (v ? { ...v, loads: v.loads.filter((l) => l.vehicleId !== load.vehicleId) } : v));
      }
      ToasterService.success(st("Runs made: {n}", { n: made }));
    } catch (e) {
      ToasterService.error(apiError(e, st("The run could not be made. Suggest the loads again.")));
    } finally {
      setBusy(false);
      if (made > 0) onMade();
    }
  };

  return (
    <div className={`${CARD} mb-4 p-4`} data-smart-check="load-plan">
      <h2 className={CARD_TITLE}>{st("Load plan")}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{st("Fits the open orders into the free vehicles by weight, volume and drop order. Nothing is saved until you make the runs.")}</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="w-32">
          <label className={LABEL} htmlFor="lp-start">{st("Leaves at")}</label>
          <input id="lp-start" type="time" className={INPUT} value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="w-36">
          <label className={LABEL} htmlFor="lp-hours">{st("Longest run (hours)")}</label>
          <input id="lp-hours" type="number" min={1} max={16} className={INPUT} value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
        <button type="button" className={view ? SECONDARY_BUTTON : PRIMARY_BUTTON} disabled={busy} onClick={suggest}><Truck size={14} /> {st("Suggest loads")}</button>
        {canCreate && view && view.loads.length > 1 && (
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => make(view.loads)}>{st("Make all {n} runs", { n: view.loads.length })}</button>
        )}
      </div>

      {view && !view.goodsRead && <p className="mt-3 text-sm text-amber-800 dark:text-amber-300" role="alert">{st("The product weights could not be read. Try again in a moment.")}</p>}
      {view && view.goodsRead && (
        <div className="mt-4 space-y-4">
          {view.orders === 0 && <p className="text-sm text-slate-500 dark:text-gray-400">{st("No open orders are due by this day.")}</p>}
          {view.loads.some((l) => l.weightUnknown > 0) && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200" role="alert">
              {st("Some weights are not known, so a vehicle could be heavier than shown. Check before it leaves.")}
            </p>
          )}
          {!view.startKnown && view.loads.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-gray-400">{st("No start point is set, so the drive to the first stop is not counted. Set it in the settings under the runs.")}</p>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {view.loads.map((l) => (
              <section key={l.vehicleId} className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-gray-700" aria-label={l.plate}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-white/90"><bdi>{l.plate}</bdi></h3>
                  {canCreate && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => make([l])} aria-label={`${st("Make this run")}: ${l.plate}`}>{st("Make this run")}</button>}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                  {[st("Stops: {n}", { n: l.drops.length }), `${count(l.km)} ${st("km")}`, l.finishAt ? st("done about {time}", { time: formatTime(l.finishAt) }) : "",
                    l.late > 0 ? st("late stops: {n}", { n: l.late }) : ""].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-2 flex flex-wrap gap-4">
                  <Bar label={st("Weight")} value={l.kg} limit={l.capacityKg} unit="kg" unknown={l.weightUnknown} />
                  {l.capacityM3 != null && <Bar label={st("Volume")} value={l.m3} limit={l.capacityM3} unit="m³" unknown={l.volumeUnknown} />}
                </div>
                <ol className="mt-3 divide-y divide-slate-100 dark:divide-gray-800">
                  {l.drops.map((d) => (
                    <li key={d.orderId} className="flex gap-2 py-1.5 text-sm">
                      <span className="w-5 shrink-0 text-end text-xs font-semibold leading-5 text-slate-400">{d.sequence}</span>
                      <span className="min-w-0 flex-1">
                        <span className="text-slate-800 dark:text-gray-100"><bdi className="font-medium">{d.deliveryOrderNumber}</bdi> · {d.customerName}</span>
                        <span className="block break-words text-xs text-slate-500 dark:text-gray-400">
                          {[d.weightKnown ? kilos(d.kg) : st("weight not known"), d.eta ? formatTime(d.eta) : st("no map pin"), d.late ? st("after its window") : "",
                            d.nowOn ? st("now on {plate}", { plate: d.nowOn }) : ""].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
                {l.drops.length > 1 && <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">{st("Load stop {last} first and stop 1 last, so each drop is at the door.", { last: l.drops.length })}</p>}
              </section>
            ))}
          </div>
          {view.left.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-300">{st("Not on a vehicle: {n}", { n: view.left.length })}</h3>
              <ul className="mt-1 max-h-48 space-y-1 overflow-y-auto text-xs text-slate-600 dark:text-gray-300">
                {view.left.map((o) => (
                  <li key={o.orderId}><bdi className="font-medium">{o.deliveryOrderNumber}</bdi> · {o.customerName}{o.kg != null && o.kg > 0 ? ` · ${kilos(o.kg)}` : ""}: {st(LEFT[o.reason] ?? o.reason)}</li>
                ))}
              </ul>
            </div>
          )}
          {view.missing.length > 0 && (
            <div className="text-xs text-slate-600 dark:text-gray-300">
              <h3 className="font-semibold">{st("Enter the weight or volume of these products")}</h3>
              <p className="mt-1 break-words">
                {view.missing.map((m) => `${m.product}${m.volumeOnly ? ` (${st("volume")})` : ""}`).join(", ")}{view.moreMissing > 0 ? ` ${st("and {n} more", { n: view.moreMissing })}` : ""}
                {" "}<Link to="/products" className="font-medium text-cyan-700 underline dark:text-cyan-300">{st("Open Products")}</Link>
              </p>
            </div>
          )}
          {view.vehiclesOut.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {st("Vehicles left out")}: {view.vehiclesOut.map((v) => `${v.plate} (${st(OUT[v.reason] ?? v.reason)})`).join(", ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
