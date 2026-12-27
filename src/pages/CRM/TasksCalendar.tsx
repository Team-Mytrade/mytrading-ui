import { useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "@heroicons/react/24/outline";
import { todayIso } from "../../company/format";
import { isOverdue } from "./crmShared";
import { t } from "../../i18n/i18n";

// CRM → Tasks → Calendar (backlog 8.4.4 / A1): the tasks by day, week or month, one person's or everyone's. A pending
// task dragged to another day keeps its time of day; clicking a day adds a task there. Times are the company's (the
// service sends company-local times), so a task's day is the first 10 characters of its time.

export interface CalendarTask {
  id: number;
  title: string;
  activityType?: string;
  priority?: string;
  status?: string;
  scheduledTime?: string;
  completedTime?: string;
  assignedTo?: string;
}

type Mode = "month" | "week" | "day";

interface Props {
  tasks: CalendarTask[];
  people: { id: string; name: string }[];
  canUpdate: boolean;
  canCreate: boolean;
  // day: YYYY-MM-DD
  onMove: (task: CalendarTask, day: string) => void;
  onOpen: (task: CalendarTask) => void;
  onNew: (day: string) => void;
}

const MODE_KEY = "crm.tasksCalendarMode";
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (day: string) => new Date(`${day}T00:00:00`);
const addDays = (day: string, n: number) => {
  const d = fromIso(day);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const dayOf = (task: CalendarTask) => (task.scheduledTime || "").slice(0, 10);
const timeOf = (task: CalendarTask) => (task.scheduledTime || "").slice(11, 16);
// Weeks start on Monday (the Gulf's Sunday-start weeks still read clearly this way)
const weekStart = (day: string) => {
  const d = fromIso(day);
  const back = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - back);
  return iso(d);
};

const chipTone = (task: CalendarTask) =>
  task.status === "COMPLETED" ? "border-emerald-200 bg-emerald-50 text-emerald-800 line-through decoration-emerald-400/60"
    : task.status === "CANCELLED" ? "border-slate-200 bg-slate-50 text-slate-400 line-through"
      : isOverdue(task.scheduledTime, task.status) ? "border-rose-200 bg-rose-50 text-rose-700"
        : task.priority === "HIGH" ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-cyan-200 bg-cyan-50 text-cyan-800";

export default function TasksCalendar({ tasks, people, canUpdate, canCreate, onMove, onOpen, onNew }: Props) {
  const today = todayIso();
  const [mode, setModeState] = useState<Mode>(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      return saved === "week" || saved === "day" ? saved : "month";
    } catch {
      return "month";
    }
  });
  const setMode = (next: Mode) => {
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // storage unavailable: the choice lasts for this page only
    }
  };
  const [anchor, setAnchor] = useState(today);
  const [person, setPerson] = useState("");
  const [dragging, setDragging] = useState<CalendarTask | null>(null);
  const [overDay, setOverDay] = useState<string | null>(null);

  const shown = useMemo(
    () => tasks.filter((task) => task.scheduledTime && (!person || (task.assignedTo || "").toLowerCase() === person.toLowerCase())),
    [tasks, person],
  );
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarTask[]>();
    shown.forEach((task) => {
      const day = dayOf(task);
      map.set(day, [...(map.get(day) ?? []), task]);
    });
    map.forEach((list) => list.sort((a, b) => timeOf(a).localeCompare(timeOf(b))));
    return map;
  }, [shown]);
  const unscheduled = tasks.filter((task) => !task.scheduledTime && task.status === "PENDING"
    && (!person || (task.assignedTo || "").toLowerCase() === person.toLowerCase())).length;

  // The days on screen
  const days = useMemo(() => {
    if (mode === "day") return [anchor];
    if (mode === "week") return Array.from({ length: 7 }, (_, i) => addDays(weekStart(anchor), i));
    const first = `${anchor.slice(0, 7)}-01`;
    const start = weekStart(first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [mode, anchor]);

  const step = (direction: number) => {
    if (mode === "day") setAnchor(addDays(anchor, direction));
    else if (mode === "week") setAnchor(addDays(anchor, 7 * direction));
    else {
      const d = fromIso(`${anchor.slice(0, 7)}-01`);
      d.setMonth(d.getMonth() + direction);
      setAnchor(iso(d));
    }
  };

  const title = mode === "month"
    ? fromIso(anchor).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : mode === "week"
      ? `${fromIso(days[0]).toLocaleDateString(undefined, { day: "numeric", month: "short" })} – ${fromIso(days[6]).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`
      : fromIso(anchor).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const movable = (task: CalendarTask) => canUpdate && task.status !== "COMPLETED" && task.status !== "CANCELLED";

  const drop = (day: string) => {
    const task = dragging;
    setDragging(null);
    setOverDay(null);
    if (task && dayOf(task) !== day) onMove(task, day);
  };

  const chip = (task: CalendarTask, roomy = false) => (
    <button
      key={task.id}
      type="button"
      draggable={movable(task)}
      onDragStart={(e) => {
        setDragging(task);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(task.id));
      }}
      onDragEnd={() => {
        setDragging(null);
        setOverDay(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(task);
      }}
      title={[task.title, task.assignedTo].filter(Boolean).join(" · ")}
      className={`block w-full truncate rounded border px-1.5 py-0.5 text-start text-[11px] font-medium ${chipTone(task)} ${
        movable(task) ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging?.id === task.id ? "opacity-50" : ""} ${roomy ? "py-1.5 text-xs" : ""}`}
    >
      {timeOf(task) && <span className="me-1 tabular-nums opacity-70">{timeOf(task)}</span>}
      {task.title}
      {roomy && task.assignedTo && <span className="ms-1 font-normal opacity-70">· {task.assignedTo}</span>}
    </button>
  );

  const dayCell = (day: string, tall: boolean) => {
    const list = byDay.get(day) ?? [];
    const outside = mode === "month" && day.slice(0, 7) !== anchor.slice(0, 7);
    const limit = mode === "month" ? 3 : 50;
    return (
      <div
        key={day}
        role="gridcell"
        aria-label={`${fromIso(day).toLocaleDateString()}: ${list.length}`}
        onDragOver={(e) => {
          if (!dragging) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (overDay !== day) setOverDay(day);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverDay((d) => (d === day ? null : d));
        }}
        onDrop={(e) => {
          e.preventDefault();
          drop(day);
        }}
        onClick={() => canCreate && onNew(day)}
        className={`group flex flex-col gap-1 border-b border-e border-slate-100 p-1.5 transition dark:border-[#333] ${tall ? "min-h-[260px]" : "min-h-[104px]"} ${
          outside ? "bg-slate-50/60 dark:bg-white/[0.02]" : "bg-white dark:bg-transparent"
        } ${overDay === day ? "bg-cyan-50 ring-2 ring-inset ring-cyan-400 dark:bg-cyan-950/30" : ""} ${canCreate ? "cursor-pointer" : ""}`}
      >
        <div className="flex items-center justify-between">
          <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-semibold ${
            day === today ? "bg-cyan-600 text-white" : outside ? "text-slate-400" : "text-slate-700 dark:text-gray-200"
          }`}>
            {mode === "month" ? fromIso(day).getDate() : fromIso(day).toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}
          </span>
          {canCreate && <PlusIcon className="h-3.5 w-3.5 text-slate-300 opacity-0 transition group-hover:opacity-100" />}
        </div>
        {list.slice(0, limit).map((task) => chip(task, mode !== "month"))}
        {list.length > limit && (
          <button type="button" onClick={(e) => { e.stopPropagation(); setAnchor(day); setMode("day"); }}
            className="text-start text-[11px] font-semibold text-cyan-700 hover:underline">
            {t("+{count} more", { count: String(list.length - limit) })}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#333] dark:bg-[#1f1f1f]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 dark:border-[#333]">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => step(-1)} aria-label={t("Previous")}
            className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-300">
            <ChevronLeftIcon className="h-4 w-4 rtl:rotate-180" />
          </button>
          <button type="button" onClick={() => setAnchor(today)}
            className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-200">
            {t("Today")}
          </button>
          <button type="button" onClick={() => step(1)} aria-label={t("Next")}
            className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-300">
            <ChevronRightIcon className="h-4 w-4 rtl:rotate-180" />
          </button>
          <h3 className="ms-2 text-sm font-semibold text-slate-800 dark:text-gray-100">{title}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label={t("Whose tasks")}
            className="h-8 rounded-lg border border-slate-200 bg-white pl-2 pr-8 text-xs text-slate-700 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
            <option value="">{t("Everyone shown")}</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 dark:border-gray-700" role="group" aria-label={t("Calendar view")}>
            {(["month", "week", "day"] as Mode[]).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
                className={`h-8 px-3 text-xs font-semibold ${mode === m ? "bg-cyan-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50 dark:bg-transparent dark:text-gray-300"}`}>
                {t(m === "month" ? "Month" : m === "week" ? "Week" : "Day")}
              </button>
            ))}
          </div>
        </div>
      </div>

      {mode !== "day" && (
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-[#333] dark:bg-white/[0.03]">
          {days.slice(0, 7).map((day) => (
            <div key={day} className="px-2 py-1.5">{fromIso(day).toLocaleDateString(undefined, { weekday: "short" })}</div>
          ))}
        </div>
      )}
      <div role="grid" aria-label={t("Tasks calendar")} className={`grid ${mode === "day" ? "grid-cols-1" : "grid-cols-7"} border-s border-slate-100 dark:border-[#333]`}>
        {days.map((day) => dayCell(day, mode !== "month"))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-400" />{t("Planned")}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />{t("High priority")}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-400" />{t("Overdue")}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" />{t("Completed")}</span>
        {canUpdate && <span>{t("Drag a pending task to another day to move it; it keeps its time.")}</span>}
        {unscheduled > 0 && <span className="font-semibold text-amber-700">{t("{count} pending task(s) have no time and aren't shown", { count: String(unscheduled) })}</span>}
      </div>
    </div>
  );
}
