import { useEffect, useState } from "react";
import axios from "axios";
import { Leaf } from "lucide-react";
import { useLanguage } from "../../i18n/i18n";
import { CO2_API, RunCo2 as RunCo2View, basisText, co2Text, kmText, tc, unitText } from "../reports/center/fuelCo2Shared";

const n = (value: number | null | undefined, digits = 2) => (value == null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: digits }));

/**
 * A run's fuel and CO2 (LEAD-17 step 2) under its stops: from the trip's GPS km once driven, from the planned km until then,
 * shared over its deliveries. Hidden when it can't be read; an estimate, said so.
 */
export default function RunCo2({ runId, status }: { runId: number; status: string }) {
  useLanguage();
  const [view, setView] = useState<RunCo2View | null>(null);

  // Looked at again when the run starts or ends: its figures move from the plan to the trip
  useEffect(() => {
    let live = true;
    setView(null);
    axios.get<RunCo2View>(`${CO2_API}/runs/${runId}`, { quiet: true } as object)
      .then((r) => { if (live) setView(r.data); })
      .catch(() => { if (live) setView(null); });
    return () => { live = false; };
  }, [runId, status]);

  if (!view) return null;
  const trip = view.trip;
  const unit = trip ? unitText(trip.unit) : "";

  return (
    <div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-white">
          <Leaf size={14} className="text-emerald-600" /> {tc("Fuel and CO2 of the run")}
        </h3>
        {trip && (
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {co2Text(trip.kgCo2)}
            <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-gray-800 dark:text-gray-300">
              {tc(view.planned ? "Planned" : "Worked out from the GPS km")}
            </span>
          </span>
        )}
      </div>
      {trip && trip.per100Km != null && trip.fuel != null && (
        <p className="mt-1 text-xs text-slate-600 dark:text-gray-300" dir="auto">
          {tc("{per100} {unit} / 100 km × {km} = {fuel} {unit}", { per100: n(trip.per100Km), unit, km: kmText(trip.km), fuel: n(trip.fuel) })}
          {trip.factor != null && trip.kgCo2 != null ? ` × ${n(trip.factor, 4)} = ${co2Text(trip.kgCo2)}` : ""}
        </p>
      )}
      {trip && <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{basisText(trip.basis)}</p>}
      {view.note && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{tc(view.note)}</p>}
      {trip && trip.shares.length > 0 && trip.kgCo2 != null && (
        <div className="mt-2 overflow-x-auto">
          <p className="text-xs text-slate-500 dark:text-gray-400">{tc(trip.sharedBy === "KM" ? "Shared by the km to each stop" : "Shared equally")}</p>
          <table className="mt-1 min-w-full text-xs">
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {trip.shares.map((s) => (
                <tr key={s.deliveryOrderId}>
                  <td className="py-1 pe-3 font-medium text-slate-700 dark:text-gray-200">{s.number ?? s.deliveryOrderId}</td>
                  <td className="py-1 pe-3 text-slate-600 dark:text-gray-300">{s.customerName ?? ""}</td>
                  <td className="py-1 pe-3 text-end text-slate-600 dark:text-gray-300">{kmText(s.km)}</td>
                  <td className="py-1 text-end font-medium text-slate-800 dark:text-white">{co2Text(s.kgCo2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-400 dark:text-gray-500">{tc("An estimate. See the Fuel and CO2 report for the period.")}</p>
    </div>
  );
}
