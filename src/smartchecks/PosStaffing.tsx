import { useState } from "react";
import { language } from "../i18n/i18n";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Till Report: how many tills to open per weekday and hour, per store (smart check pos.staffing). */

type Day = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";
interface Cell { day: Day; hour: number; average: number; busy: number; opened: number; tills: number; more: boolean; fewer: boolean; beyondTills: boolean }
interface Store { warehouseId: number | null; tills: string[]; activeTills: number; openDays: number; peak: Cell | null; more: number; fewer: number;
  shortCells: number; tillHoursSuggested: number; tillHoursOpened: number; cells: Cell[] }
interface Result { from: string; to: string; perTill: number; perTillEntered: boolean; perTillSeen: number | null; tillHoursSeen: number; stores: Store[] }
interface View { on: boolean; result: Result | null }

const DAYS: Day[] = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
// 5 January 2026 was a Monday: the weekday names come from the browser in the page's language
const dayName = (d: Day) => new Intl.DateTimeFormat(language() === "ar" ? "ar" : "en", { weekday: "short" }).format(new Date(2026, 0, 5 + DAYS.indexOf(d)));
const hourName = (h: number) => `${String(h).padStart(2, "0")}:00`;
const TONE = (c: Cell) => c.beyondTills ? "bg-rose-200 text-rose-900 dark:bg-rose-900/60 dark:text-rose-100"
  : c.more ? "bg-amber-200 text-amber-900 dark:bg-amber-800/60 dark:text-amber-100"
    : c.fewer ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100"
      : c.tills > 0 ? "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200" : "text-slate-300 dark:text-gray-600";
const fmt = (n: number) => n.toLocaleString(language() === "ar" ? "ar" : "en", { maximumFractionDigits: 1 });

export default function PosStaffing() {
  const [entered, setEntered] = useState("");
  const [perTill, setPerTill] = useState<number | null>(null);
  const view = useCheck<View>(`/v1/api/sales/pos/report/staffing${perTill ? `?perTill=${perTill}` : ""}`);
  if (!view?.on || !view.result || view.result.stores.length === 0) return null;
  const r = view.result;
  const more = r.stores.reduce((a, s) => a + s.more, 0);
  const fewer = r.stores.reduce((a, s) => a + s.fewer, 0);
  const summary = more > 0 ? st("{n} hours a week need more tills than were opened", { n: more })
    : fewer > 0 ? st("{n} hours a week could do with fewer tills", { n: fewer }) : st("Tills opened match the sales by hour.");
  return (
    <FoldBox name="pos-staffing" title={st("Tills per hour")} summary={summary} warn={more > 0}>
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <label className="text-xs text-slate-600 dark:text-gray-300">
          <span className="block">{st("Sales one till takes an hour")}</span>
          <input type="number" min={1} max={1000} value={entered} placeholder={String(r.perTill)} onChange={(e) => setEntered(e.target.value)}
            className="mt-1 w-28 rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm dark:border-gray-700 dark:bg-gray-900" />
        </label>
        <button type="button" className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700"
          onClick={() => { const n = Number(entered); setPerTill(n >= 1 && n <= 1000 ? Math.round(n) : null); }}>{st("Work out again")}</button>
        <span className={NOTE}>
          {r.perTillEntered ? st("As entered.")
            : r.perTillSeen == null ? st("Too few till-hours to learn from ({n}): 20 used.", { n: r.tillHoursSeen })
              : st("Busy till-hours reached {seen} sales; {used} used.", { seen: r.perTillSeen, used: r.perTill })}
        </span>
      </div>
      {r.stores.map((s) => {
        const hours = [...new Set(s.cells.map((c) => c.hour))].sort((a, b) => a - b);
        const days = DAYS.filter((d) => s.cells.some((c) => c.day === d));
        const at = (d: Day, h: number) => s.cells.find((c) => c.day === d && c.hour === h);
        return (
          <div key={s.warehouseId ?? s.tills.join()} className="mt-3 first:mt-0" data-pos-staffing>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200"><bdi>{s.tills.join(language() === "ar" ? "، " : ", ")}</bdi></h3>
            <p className={NOTE}>
              {st("{suggested} till-hours a week suggested against {opened} opened; {active} active tills; busiest {day} {hour} (about {busy} sales).", {
                suggested: s.tillHoursSuggested, opened: fmt(s.tillHoursOpened), active: s.activeTills,
                day: s.peak ? dayName(s.peak.day) : "—", hour: s.peak ? hourName(s.peak.hour) : "", busy: s.peak?.busy ?? 0,
              })}
              {s.shortCells > 0 && <> {st("In {n} hours even every active till isn't enough.", { n: s.shortCells })}</>}
            </p>
            <div className="mt-1 overflow-x-auto" dir="ltr">
              <table className="text-[11px] tabular-nums">
                <thead>
                  <tr>
                    <th />
                    {hours.map((h) => <th key={h} className="px-1 font-normal text-slate-500 dark:text-gray-400">{String(h).padStart(2, "0")}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d}>
                      <th className="pe-2 text-start font-normal text-slate-500 dark:text-gray-400">{dayName(d)}</th>
                      {hours.map((h) => {
                        const c = at(d, h);
                        return (
                          <td key={h} className="p-0.5">
                            {c && (
                              <span className={`block min-w-6 rounded px-1 py-0.5 text-center ${TONE(c)}`}
                                title={st("{day} {hour}: on average {avg} sales, {busy} on a busy week; {opened} tills opened, {tills} suggested", {
                                  day: dayName(d), hour: hourName(h), avg: fmt(c.average), busy: c.busy, opened: fmt(c.opened), tills: c.tills,
                                })}>{c.tills}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <p className={`${NOTE} mt-2`}>
        <span className="me-2 rounded bg-amber-200 px-1 text-amber-900">{st("more than opened")}</span>
        <span className="me-2 rounded bg-emerald-100 px-1 text-emerald-900">{st("fewer than opened")}</span>
        <span className="me-2 rounded bg-rose-200 px-1 text-rose-900">{st("more than the store has")}</span>
      </p>
      <p className={`${NOTE} mt-1`}>
        {st("From the till sales of the last 8 whole weeks ({from} to {to}), per store (the tills of one warehouse), counting only the days it sold anything. Each cell plans for a busy week: the 80th of every hundred of that weekday and hour's sales. Tills = those sales ÷ what one till takes an hour, rounded up. One till's figure: as entered, else the 90th of every hundred of the till-hours that sold anything (from 30), never under 20. Hover a cell for its figures. It changes nothing.", { from: r.from, to: r.to })}
      </p>
    </FoldBox>
  );
}
