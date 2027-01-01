import { useEffect, useState } from "react";
import axios from "axios";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";
import { formatDate, formatNumber } from "../../company/format";
import { t, useLanguage } from "../../i18n/i18n";
import { DELIVERY_API, apiError } from "./deliveryShared";

/**
 * Planned against actual (LEAD-12 step 3): finished and running runs over the last 7 or 30 days. A delivered stop is on time
 * when it was done inside its window, or within 30 minutes of its planned arrival when it has none.
 */

interface RunLine {
  id: number; runDate: string; vehiclePlate: string; status: string; stops: number; delivered: number; judged: number; onTime: number;
  plannedKm: number | null; actualKm: number | null; plannedMinutes: number | null; actualMinutes: number | null; averageEtaErrorMinutes: number | null;
}
interface Performance {
  from: string; to: string; runs: number; stops: number; delivered: number; judged: number; onTime: number; onTimePercent: number | null;
  plannedKm: number; actualKm: number; averageEtaErrorMinutes: number | null; lines: RunLine[];
}

const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const isoDaysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const hours = (minutes: number | null) => (minutes == null ? "—" : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`);

export default function RunPerformance({ onOpen }: { onOpen: (runDate: string, runId: number) => void }) {
  useLanguage();
  const [days, setDays] = useState(7);
  const [data, setData] = useState<Performance | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios.get<Performance>(`${DELIVERY_API}/runs/performance`, { params: { from: isoDaysAgo(days - 1), to: isoDaysAgo(0) }, quiet: true } as object)
      .then((r) => { setData(r.data); setError(null); })
      .catch((e) => { setData(null); setError(apiError(e, t("Could not load planned against actual"))); });
  }, [days]);

  const tile = (label: string, value: string, note?: string) => (
    <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-gray-700">
      <span className="block text-xs text-slate-500 dark:text-gray-400">{label}</span>
      <span className="block text-lg font-semibold text-slate-800 dark:text-white/90">{value}</span>
      {note && <span className="block text-xs text-slate-500 dark:text-gray-400">{note}</span>}
    </div>
  );

  return (
    <div className={`${CARD} mt-4 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>{t("Planned against actual")}</h2>
        <div className="flex gap-1" role="group" aria-label={t("Period")}>
          {[7, 30].map((n) => (
            <button key={n} type="button" onClick={() => setDays(n)}
              className={`filter-button rounded-lg px-3 py-1 text-sm ${days === n ? "bg-cyan-600 text-white" : "border border-slate-300 text-slate-700 dark:border-gray-700 dark:text-gray-200"}`}>
              {t("Last {n} days", { n })}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-rose-700 dark:text-rose-400">{error}</p>}
      {data && (data.runs === 0 ? (
        <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">{t("No run has gone out in this period.")}</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            {tile(t("On time"), data.onTimePercent == null ? "—" : `${data.onTimePercent}%`, t("{n} of {m} deliveries", { n: data.onTime, m: data.judged }))}
            {tile(t("Delivered"), formatNumber(data.delivered, 0), t("{n} stop(s) on {m} run(s)", { n: data.stops, m: data.runs }))}
            {tile(t("Km driven"), data.actualKm > 0 ? formatNumber(data.actualKm, 1) : "—", data.actualKm > 0 ? t("{km} km planned", { km: formatNumber(data.plannedKm, 1) }) : t("once runs are done"))}
            {tile(t("Arrival off by"), data.averageEtaErrorMinutes == null ? "—" : t("{n} min", { n: data.averageEtaErrorMinutes }), t("on average, against the plan"))}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[44rem]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-gray-700">
                  <th className={TH}>{t("Day")}</th>
                  <th className={TH}>{t("Vehicle")}</th>
                  <th className={`${TH} text-end`}>{t("Delivered")}</th>
                  <th className={`${TH} text-end`}>{t("On time")}</th>
                  <th className={`${TH} text-end`}>{t("Km planned / driven")}</th>
                  <th className={`${TH} text-end`}>{t("Hours planned / taken")}</th>
                  <th className={`${TH} text-end`}>{t("Arrival off by")}</th>
                </tr>
              </thead>
              <tbody>
                {data.lines.map((l) => (
                  <tr key={l.id} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-gray-800 dark:hover:bg-white/5"
                    onClick={() => onOpen(l.runDate, l.id)}>
                    <td className={TD}>{formatDate(l.runDate)}</td>
                    <td className={TD}>
                      {l.vehiclePlate}
                      {l.status === "STARTED" && <span className="ms-2 text-xs text-cyan-700 dark:text-cyan-300">{t("On the road")}</span>}
                    </td>
                    <td className={`${TD} text-end`}>{l.delivered} / {l.stops}</td>
                    <td className={`${CELL} text-end ${l.judged > 0 && l.onTime < l.judged ? "text-amber-700 dark:text-amber-300" : PLAIN}`}>
                      {l.judged > 0 ? `${l.onTime} / ${l.judged}` : "—"}
                    </td>
                    <td className={`${TD} text-end`}>
                      {l.plannedKm != null ? formatNumber(l.plannedKm, 1) : "—"} / {l.actualKm != null ? formatNumber(l.actualKm, 1) : "—"}
                    </td>
                    <td className={`${TD} text-end`}>{hours(l.plannedMinutes)} / {hours(l.actualMinutes)}</td>
                    <td className={`${TD} text-end`}>{l.averageEtaErrorMinutes == null ? "—" : t("{n} min", { n: l.averageEtaErrorMinutes })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
            {t("A delivery is on time when it was done inside its window, or within 30 minutes of the planned arrival when it has none. Stops without a pin aren't counted.")}
          </p>
        </>
      ))}
    </div>
  );
}
