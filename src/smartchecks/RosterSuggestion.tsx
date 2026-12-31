import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { formatDate } from "../company/format";
import { language } from "../i18n/i18n";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { FoldBox, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/**
 * Shift Schedule: a shift's roster for a week, suggested from past attendance, leave, holidays and weekly days off, to
 * change and save (smart check attendance.roster; attendance-service RosterService).
 */

const API = "/v1/api/attendance/roster";
interface ShiftItem { id: number; code: string | null; name: string | null; start: string | null; end: string | null; people: number }
interface Shifts { on: boolean; shifts: ShiftItem[]; nextWeek: string | null }
interface Who { id: number; name: string | null }
type NeedFrom = "HISTORY" | "EVERYONE" | "GIVEN" | "NONE";
interface DayView {
  date: string; closed: "HOLIDAY" | "WEEKLY_OFF" | null; holidayName: string | null; needFrom: NeedFrom; need: number | null; known: number;
  working: Who[]; away: Who[]; waiting: Who[]; shortBy: number; saved: Who[] | null;
}
interface PersonView { id: number; name: string | null; days: number; off: string[]; onLeave: string[]; savedDays: number | null }
interface View { on: boolean; shift: ShiftItem | null; from: string; to: string; days: DayView[]; people: PersonView[]; savedBy: string | null; savedAt: string | null }

const TH = "px-2 py-1.5 text-center text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1 text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const INPUT = "rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const BUTTON = "rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200";
const PRIMARY = "rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-50";
const MOST_DAYS = 6;

const weekday = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(language() === "ar" ? "ar" : "en", { weekday: "short" });
const picksOf = (days: DayView[], from: "saved" | "suggested") =>
  Object.fromEntries(days.map((d) => [d.date, (from === "saved" && d.saved ? d.saved : d.working).map((w) => w.id)]));

export default function RosterSuggestion() {
  const list = useCheck<Shifts>(`${API}/shifts`);
  const [shiftId, setShiftId] = useState<number | null>(null);
  const [from, setFrom] = useState("");
  const [needs, setNeeds] = useState<Record<string, number>>({});
  const [view, setView] = useState<View | null>(null);
  const [picks, setPicks] = useState<Record<string, number[]>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!list?.on) return;
    if (shiftId == null && list.shifts.length) setShiftId((list.shifts.find((s) => s.people > 0) ?? list.shifts[0]).id);
    if (!from && list.nextWeek) setFrom(list.nextWeek);
  }, [list, shiftId, from]);

  const needText = useMemo(() => Object.entries(needs).map(([d, n]) => `${d}:${n}`).join(","), [needs]);
  useEffect(() => {
    if (!list?.on || shiftId == null || !from) return;
    let current = true;
    axios.get<View>(`${API}/${shiftId}`, { params: { from, needs: needText || undefined } })
      .then((r) => {
        if (!current) return;
        setView(r.data);
        setPicks(picksOf(r.data.days, needText ? "suggested" : "saved"));
      })
      .catch((err) => { if (current) ToasterService.error(st("The roster couldn't be worked out"), apiError(err, st("Please try again."))); });
    return () => { current = false; };
  }, [list, shiftId, from, needText]);

  if (!list?.on) return null;
  if (list.shifts.length === 0) {
    return <div className="mb-4"><FoldBox name="roster" title={st("Week roster")} summary={st("No active shift yet")}><p className={NOTE}>{st("Add a shift and put people on it first.")}</p></FoldBox></div>;
  }

  const days = view?.days ?? [];
  const people = view?.people ?? [];
  const picked = (date: string, id: number) => (picks[date] ?? []).includes(id);
  const count = (id: number) => days.filter((d) => picked(d.date, id)).length;
  const short = days.filter((d) => d.need != null && (picks[d.date]?.length ?? 0) < d.need);
  const anySaved = days.some((d) => d.saved != null);
  const changed = days.some((d) => {
    const base = (anySaved ? d.saved ?? [] : d.working).map((w) => w.id).sort().join(",");
    return [...(picks[d.date] ?? [])].sort().join(",") !== base;
  });
  const toggle = (date: string, id: number) =>
    setPicks((p) => ({ ...p, [date]: picked(date, id) ? (p[date] ?? []).filter((x) => x !== id) : [...(p[date] ?? []), id] }));
  const setNeed = (date: string, value: string) =>
    setNeeds((n) => {
      const next = { ...n };
      if (value === "") delete next[date];
      else next[date] = Math.max(0, Math.min(500, Math.round(Number(value))));
      return next;
    });

  const save = async () => {
    if (!view || shiftId == null) return;
    setBusy(true);
    try {
      const { data } = await axios.put<View>(`${API}/${shiftId}`, { from: view.from, days: days.map((d) => ({ date: d.date, employeeIds: picks[d.date] ?? [] })) },
        { quiet: true } as object);
      setView(data);
      setPicks(picksOf(data.days, "saved"));
      setNeeds({});
      ToasterService.success(st("Roster saved"), st("{shift}, {from} to {to}.", { shift: data.shift?.name ?? "", from: formatDate(data.from), to: formatDate(data.to) }));
    } catch (err) {
      ToasterService.error(st("The roster couldn't be saved"), apiError(err, st("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const summary = !view ? st("Working it out…")
    : people.length === 0 ? st("Nobody is on this shift in that week")
    : short.length > 0 ? st("{n} days short of people", { n: short.length })
    : anySaved ? st("Saved by {name}", { name: `\u2068${view.savedBy ?? ""}\u2069` }) : st("Suggested, not saved yet");

  return (
    <div className="mb-4">
      <FoldBox name="roster" title={st("Week roster")} summary={summary} warn={short.length > 0}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {st("Shift")}
            <select className={`${INPUT} mt-1 block`} value={shiftId ?? ""} onChange={(e) => { setShiftId(Number(e.target.value)); setNeeds({}); }}>
              {list.shifts.map((s) => (
                <option key={s.id} value={s.id}>{`\u2068${s.name ?? s.code ?? ""}${s.start ? ` · ${s.start.slice(0, 5)}–${(s.end ?? "").slice(0, 5)}` : ""}\u2069 · ${st("{n} people", { n: s.people })}`}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {st("First day")}
            <input type="date" className={`${INPUT} mt-1 block`} value={from} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setNeeds({}); } }} />
          </label>
          <div className="ms-auto flex gap-2">
            {(changed || Object.keys(needs).length > 0) && (
              <button type="button" className={BUTTON} disabled={busy} onClick={() => { setNeeds({}); if (view) setPicks(picksOf(view.days, "saved")); }}>{st("Undo changes")}</button>
            )}
            {anySaved && view && (
              <button type="button" className={BUTTON} disabled={busy} onClick={() => setPicks(picksOf(view.days, "suggested"))}>{st("Use the suggestion")}</button>
            )}
            <button type="button" className={PRIMARY} disabled={busy || !view || people.length === 0 || (anySaved && !changed)} onClick={() => void save()}>
              {busy ? st("Saving…") : st("Save the roster")}
            </button>
          </div>
        </div>

        {view && people.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-xs" data-roster>
              <thead>
                <tr>
                  <th className={`${TH} text-start`}>{st("Person")}</th>
                  {days.map((d) => (
                    <th key={d.date} className={`${TH} ${d.closed ? "bg-slate-50 dark:bg-[#222222]" : ""}`} data-day={d.date}>
                      <div>{weekday(d.date)}</div>
                      <div className="font-normal">{formatDate(d.date)}</div>
                    </th>
                  ))}
                  <th className={TH}>{st("Days")}</th>
                </tr>
                <tr className="border-t border-slate-100 dark:border-gray-800">
                  <td className={`${TD} text-slate-500`}>{st("Needed")}</td>
                  {days.map((d) => (
                    <td key={d.date} className={`${TD} text-center ${d.closed ? "bg-slate-50 dark:bg-[#222222]" : ""}`}>
                      {d.closed ? (
                        <span className="text-slate-500" title={d.holidayName ?? undefined}>{d.closed === "HOLIDAY" ? st("Holiday") : st("Day off")}</span>
                      ) : (
                        <>
                          <input type="number" min={0} max={500} className={`${INPUT} w-14 text-center`} aria-label={st("Needed on {day}", { day: formatDate(d.date) })}
                            value={needs[d.date] ?? d.need ?? ""} onChange={(e) => setNeed(d.date, e.target.value)} />
                          <div className={`mt-0.5 ${(picks[d.date]?.length ?? 0) < (d.need ?? 0) ? "font-semibold text-rose-700 dark:text-rose-400" : "text-slate-500"}`}>
                            {st("{have} of {need}", { have: picks[d.date]?.length ?? 0, need: d.need ?? 0 })}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {d.needFrom === "HISTORY" ? st("from {n} past days", { n: d.known }) : d.needFrom === "EVERYONE" ? st("too few past days") : st("you set it")}
                          </div>
                        </>
                      )}
                    </td>
                  ))}
                  <td />
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const n = count(p.id);
                  return (
                    <tr key={p.id} className="border-t border-slate-100 dark:border-gray-800" data-person={p.id}>
                      <td className={TD}><bdi>{p.name}</bdi></td>
                      {days.map((d) => {
                        const leave = d.away.some((w) => w.id === p.id);
                        const waiting = d.waiting.some((w) => w.id === p.id) && picked(d.date, p.id);
                        return (
                          <td key={d.date} className={`${TD} text-center ${d.closed ? "bg-slate-50 dark:bg-[#222222]" : ""}`}>
                            {d.closed ? (
                              <span className="text-slate-400" aria-hidden="true">–</span>
                            ) : leave ? (
                              <span className="text-amber-700 dark:text-amber-400">{st("Leave")}</span>
                            ) : (
                              <label className="inline-flex items-center gap-1">
                                <input type="checkbox" checked={picked(d.date, p.id)} onChange={() => toggle(d.date, p.id)}
                                  aria-label={st("{name} works on {day}", { name: p.name ?? "", day: formatDate(d.date) })} />
                                {waiting && <span className="text-amber-700 dark:text-amber-400" title={st("Leave waiting for approval")}>●</span>}
                              </label>
                            )}
                          </td>
                        );
                      })}
                      <td className={`${CELL} text-center tabular-nums ${n > MOST_DAYS ? "font-semibold text-rose-700 dark:text-rose-400" : PLAIN}`}>{n}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {view && (
          <div className="mt-2 space-y-1">
            {short.length > 0 && (
              <p className={WARN}>{st("Short of people on {days}.", { days: short.map((d) => `${weekday(d.date)} ${formatDate(d.date)}`).join(language() === "ar" ? "، " : ", ") })}</p>
            )}
            {people.some((p) => count(p.id) > MOST_DAYS) && <p className={WARN}>{st("Someone works all seven days: everyone needs at least one day off a week.")}</p>}
            {days.some((d) => d.waiting.length > 0) && <p className={NOTE}>{st("● Leave waiting for approval on that day: if it is approved, change the roster.")}</p>}
            <p className={NOTE}>
              {st("How many are needed is the three-quarter mark of how many of this shift's people worked on that weekday in the last 8 weeks, without holidays and weekly days off; with fewer than 3 such days everyone available is put on. You can change any day's number. People on approved leave are left off, nobody gets more than 6 days, and days go first to whoever has the fewest this week, then the fewest in the last 4 weeks. Saving keeps the roster for the week; punches and pay still follow the shift assignment.")}
            </p>
          </div>
        )}
      </FoldBox>
    </div>
  );
}
