import { ReactNode, useState } from "react";
import { formatDate, formatDateTime } from "../company/format";
import { CARD, CARD_TITLE } from "../pages/Payroll/hrmsUi";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Punches to check: punches that can't be right as they stand (places, times, shared devices). Shows nothing while the check is off. */

interface View {
  on: boolean; days: number; punches: number; noPlace: number; terminals: number;
  places: { employeeId: number; employeeName: string | null; from: string; to: string; minutes: number; km: number }[];
  stretches: { employeeId: number; employeeName: string | null; in: string; out: string; hours: number }[];
  devices: { deviceName: string | null; people: string[]; others: number; days: number; last: string; minutes: number }[];
}

const duration = (minutes: number) => (minutes < 60 ? st("{n} min", { n: minutes }) : st("{h} h {m} min", { h: Math.floor(minutes / 60), m: minutes % 60 }));
const km = (value: number) => `\u2066${Number(value).toLocaleString("en", { maximumFractionDigits: 0 })} km\u2069`;

/** The kind of device, from the browser's own long description. */
const device = (name: string | null) => {
  const n = name ?? "";
  if (/iPhone|iPad/.test(n)) return "iPhone / iPad";
  if (/Android/.test(n)) return "Android";
  if (/Windows/.test(n)) return "Windows";
  if (/Mac OS/.test(n)) return "Mac";
  return st("A device");
};

function Group({ title, items }: { title: string; items: ReactNode[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-300">{title} ({items.length})</h3>
      <ul className="mt-1 max-h-64 divide-y divide-slate-100 overflow-y-auto text-sm text-slate-700 dark:divide-gray-800 dark:text-gray-200">
        {items.map((item, i) => <li key={i} className="break-words py-1.5">{item}</li>)}
      </ul>
    </section>
  );
}

export default function PunchChecks() {
  const [days, setDays] = useState(14);
  const view = useCheck<View>(`/v1/api/attendance/dashboard/punch-checks?days=${days}`);
  // While another period is read the box stays, so the choice doesn't jump away
  const [seen, setSeen] = useState(false);
  if (view?.on && !seen) setSeen(true);
  if (view ? !view.on : !seen) return null;
  const none = view && view.places.length + view.stretches.length + view.devices.length === 0;
  return (
    <div className={`${CARD} mt-4 p-4`} data-smart-check="punch-checks">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>{st("Unusual punches")}</h2>
        <select className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
          aria-label={st("Period")} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 14, 31].map((n) => <option key={n} value={n}>{st("Last {n} days", { n })}</option>)}
        </select>
      </div>
      {view && (
        <div className="mt-3 space-y-4">
          {none && <p className="text-sm text-slate-500 dark:text-gray-400">{st("Nothing unusual in {n} punches.", { n: view.punches })}</p>}
          <Group title={st("Too far apart for the time")} items={view.places.map((p) => (
            <><b className="font-medium">{p.employeeName ?? `#${p.employeeId}`}</b>: {st("{km} apart in {time}", { km: km(p.km), time: duration(p.minutes) })}
              <span className="block text-xs text-slate-500 dark:text-gray-400">{formatDateTime(p.from)} → {formatDateTime(p.to)}</span></>))} />
          <Group title={st("Longer than 18 hours without a check-out")} items={view.stretches.map((s) => (
            <><b className="font-medium">{s.employeeName ?? `#${s.employeeId}`}</b>: {st("{n} hours", { n: s.hours })}
              <span className="block text-xs text-slate-500 dark:text-gray-400">{formatDateTime(s.in)} → {formatDateTime(s.out)}</span></>))} />
          <Group title={st("One device, several people")} items={view.devices.map((d) => (
            <><b className="font-medium">{d.people.join(", ")}</b>{d.others > 0 ? ` ${st("and {n} outside your team", { n: d.others })}` : ""}
              <span className="block text-xs text-slate-500 dark:text-gray-400">
                {[device(d.deviceName), st("days: {n}", { n: d.days }), st("last {date}", { date: formatDate(d.last) }), st("closest punches {time} apart", { time: duration(d.minutes) })].join(" · ")}
              </span></>))} />
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {st("There can be a good reason: ask the person first. Nothing was changed and nobody was told.")}
            {view.noPlace > 0 ? ` ${st("Punches without a location, so their place can't be checked: {n} of {all}.", { n: view.noPlace, all: view.punches })}` : ""}
            {view.terminals > 0 ? ` ${st("Devices with 5 or more people are taken as shared terminals and left out: {n}.", { n: view.terminals })}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
