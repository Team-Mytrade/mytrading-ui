import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { CalendarIcon, ChatBubbleLeftIcon, ChevronLeftIcon, ChevronRightIcon, EnvelopeIcon, PhoneIcon, PlusIcon, UsersIcon } from "@heroicons/react/24/outline";
import { dateLocale, isCompanyWeekend, leadingDays, startOfCompanyWeek, todayIso, weekdayName } from "../../company/format";
import { isOverdue } from "./crmShared";
import { t } from "../../i18n/i18n";
import "../../styles/TasksCalendar.css";

// CRM → Tasks → Calendar (backlog 8.4.4 / A1): the tasks by day, week or month, one person's or everyone's. A pending
// task dragged to another day keeps its time of day; clicking a day adds a task there. Times are the company's (the
// service sends company-local times), so a task's day is the first 10 characters of its time.
// It fills the window (TasksCalendar.css): a month shows as many tasks a day as its rows have room for.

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
  // The page's own switches (List / Calendar, My tasks / All), at the start of the row of controls
  switches?: ReactNode;
  // The tasks have arrived: before that a day isn't called empty
  loaded: boolean;
  // Shown in place of the days when the tasks couldn't be loaded
  problem?: ReactNode;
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
// Weeks start on the company's first day (Company Settings)
const weekStart = (day: string) => iso(startOfCompanyWeek(fromIso(day)));
const dateText = (day: string, options: Intl.DateTimeFormatOptions) => fromIso(day).toLocaleDateString(dateLocale(), options);

// A task's colour and its word; the order of the words is the order of the key under the calendar
const TONES = { planned: "Planned", high: "High priority", overdue: "Overdue", done: "Completed", cancelled: "Cancelled" };
const toneOf = (task: CalendarTask): keyof typeof TONES =>
  task.status === "COMPLETED" ? "done"
    : task.status === "CANCELLED" ? "cancelled"
      : isOverdue(task.scheduledTime, task.status) ? "overdue"
        : task.priority === "HIGH" ? "high"
          : "planned";

const TYPE_ICONS: Record<string, typeof PhoneIcon> = { CALL: PhoneIcon, MEETING: UsersIcon, EMAIL: EnvelopeIcon };

export default function TasksCalendar({ tasks, people, canUpdate, canCreate, switches, loaded, problem, onMove, onOpen, onNew }: Props) {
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
  const nameOf = (username: string) => people.find((p) => p.id.toLowerCase() === username.toLowerCase())?.name || username;

  // The weeks on screen: a month has the 4, 5 or 6 it needs; a week, or a single day, is one row
  const weeks = useMemo(() => {
    if (mode === "day") return [[anchor]];
    const first = mode === "week" ? anchor : `${anchor.slice(0, 7)}-01`;
    const start = weekStart(first);
    const d = fromIso(first);
    const count = mode === "week" ? 1 : Math.ceil((leadingDays(d.getFullYear(), d.getMonth()) + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) / 7);
    return Array.from({ length: count }, (_, week) => Array.from({ length: 7 }, (_, i) => addDays(start, week * 7 + i)));
  }, [mode, anchor]);
  const days = weeks.flat();

  // How many tasks a day of the month has room for: its height, over the line height the style sheet gives
  const gridRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(2);
  const showsDays = !problem;
  useLayoutEffect(() => {
    const cell = gridRef.current?.querySelector<HTMLElement>("[data-day]");
    if (mode !== "month" || !cell) return;
    const measure = () => {
      const size = (name: string) => parseFloat(getComputedStyle(cell).getPropertyValue(name)) || 20;
      setRoom(Math.max(1, Math.floor((cell.clientHeight - size("--cal-rest")) / size("--cal-line"))));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(cell);
    return () => watch.disconnect();
  }, [mode, weeks.length, showsDays]);

  // Other days start at the top, however far the ones before were scrolled
  useLayoutEffect(() => {
    gridRef.current?.scrollTo({ top: 0 });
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
    ? dateText(anchor, { month: "long", year: "numeric" })
    : mode === "week"
      ? `${dateText(days[0], { day: "numeric", month: "short" })} – ${dateText(days[6], { day: "numeric", month: "short", year: "numeric" })}`
      : dateText(anchor, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  // The "+" buttons are one stop for the Tab key; the arrow keys go from day to day
  const [tabDay, setTabDay] = useState(today);
  const tabStop = [tabDay, today].find((day) => days.includes(day)) ?? (mode === "month" ? `${anchor.slice(0, 7)}-01` : days[0]);
  const walk = (event: KeyboardEvent, day: string) => {
    const ahead = document.documentElement.dir === "rtl" ? -1 : 1;
    const by = ({ ArrowRight: ahead, ArrowLeft: -ahead, ArrowDown: 7, ArrowUp: -7 } as Record<string, number>)[event.key];
    if (!by || mode === "day") return;
    event.preventDefault();
    const next = addDays(day, by);
    if (!days.includes(next)) return;
    setTabDay(next);
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${next}"] [data-add]`)?.focus();
  };

  const movable = (task: CalendarTask) => canUpdate && task.status !== "COMPLETED" && task.status !== "CANCELLED";

  const drop = (day: string) => {
    const task = dragging;
    setDragging(null);
    setOverDay(null);
    if (task && dayOf(task) !== day) onMove(task, day);
  };

  const chip = (task: CalendarTask) => {
    const tone = toneOf(task);
    const who = task.assignedTo ? nameOf(task.assignedTo) : "";
    const Icon = TYPE_ICONS[task.activityType ?? ""] ?? ChatBubbleLeftIcon;
    return (
      <button
        key={task.id}
        type="button"
        className="task-cal__task"
        data-tone={tone}
        data-dragging={dragging?.id === task.id || undefined}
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
        title={[timeOf(task), task.title, who, t(TONES[tone])].filter(Boolean).join(" · ")}
      >
        <span className="task-cal__when">{timeOf(task)}</span>
        {mode !== "month" && <Icon className="task-cal__type" aria-hidden="true" />}
        <span className="task-cal__name" dir="auto">{task.title}</span>
        {mode !== "month" && who && <span className="task-cal__who" dir="auto">{who}</span>}
        {mode === "day" && <span className="task-cal__state">{t(TONES[tone])}</span>}
      </button>
    );
  };

  const addButton = (day: string) => canCreate && (
    <button type="button" data-add className="task-cal__add" tabIndex={day === tabStop ? 0 : -1} onKeyDown={(e) => walk(e, day)}
      aria-label={t("Add a task on {date}", { date: dateText(day, { day: "numeric", month: "long" }) })}
      onClick={(e) => {
        e.stopPropagation();
        onNew(day);
      }}>
      <PlusIcon aria-hidden="true" />
      {mode === "day" && t("Add a task")}
    </button>
  );

  const dayCell = (day: string) => {
    const list = byDay.get(day) ?? [];
    const more = mode === "month" ? list.length - room : 0;
    return (
      <div
        key={day}
        role="gridcell"
        className="task-cal__day"
        data-day={day}
        data-today={day === today || undefined}
        data-weekend={isCompanyWeekend(fromIso(day)) || undefined}
        data-outside={(mode === "month" && day.slice(0, 7) !== anchor.slice(0, 7)) || undefined}
        data-over={overDay === day || undefined}
        data-can-add={canCreate || undefined}
        aria-label={`${dateText(day, { day: "numeric", month: "long", year: "numeric" })}: ${list.length}`}
        aria-current={day === today ? "date" : undefined}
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
      >
        {mode !== "day" && (
          <div className="task-cal__head">
            {mode === "week" && <span className="task-cal__short-day">{weekdayName(fromIso(day))}</span>}
            <span className="task-cal__number" data-now={day === today || undefined}>{fromIso(day).getDate()}</span>
            {mode === "month" && addButton(day)}
            {more > 0 && (
              <button type="button" className="task-cal__more" aria-label={t("+{count} more", { count: String(more) })}
                onClick={(e) => { e.stopPropagation(); setAnchor(day); setMode("day"); }}>
                <span className="task-cal__more-full">{t("+{count} more", { count: String(more) })}</span>
                <span className="task-cal__more-short" dir="ltr">+{more}</span>
              </button>
            )}
          </div>
        )}
        {(more > 0 ? list.slice(0, room) : list).map(chip)}
        {mode === "day" && loaded && list.length === 0 && <p className="task-cal__none"><CalendarIcon aria-hidden="true" />{t("No tasks on this day")}</p>}
        {mode !== "month" && addButton(day)}
      </div>
    );
  };

  return (
    <div className="task-cal">
      <div className="task-cal__bar">
        {switches}
        <div className="task-cal__nav">
          <button type="button" onClick={() => step(-1)} aria-label={t("Previous")}><ChevronLeftIcon className="rtl:rotate-180" /></button>
          <button type="button" className="task-cal__now" onClick={() => setAnchor(today)}>{t("Today")}</button>
          <button type="button" onClick={() => step(1)} aria-label={t("Next")}><ChevronRightIcon className="rtl:rotate-180" /></button>
        </div>
        <h3 className="task-cal__title" aria-live="polite">
          {title}
          {mode === "day" && anchor === today && <span className="task-cal__today">{t("Today")}</span>}
        </h3>
        <div className="task-cal__picks">
          <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label={t("Whose tasks")}>
            <option value="">{t("Everyone shown")}</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 dark:border-gray-700" role="group" aria-label={t("Calendar view")}>
            {(["month", "week", "day"] as Mode[]).map((m) => (
              // "day", not "Day": in Arabic that one is the word of the Today button beside it
              <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
                className={`h-8 px-3 text-xs font-semibold capitalize ${mode === m ? "bg-cyan-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50 dark:bg-transparent dark:text-gray-300"}`}>
                {t(m === "month" ? "Month" : m === "week" ? "Week" : "day")}
              </button>
            ))}
          </div>
        </div>
      </div>

      {problem ? <div className="task-cal__card task-cal__problem">{problem}</div> : <div className="task-cal__card">
        <div ref={gridRef} role="grid" aria-label={t("Tasks calendar")} className="task-cal__grid" data-mode={mode}
          style={{ "--cal-weeks": weeks.length } as CSSProperties}>
          {mode !== "day" && (
            <div role="row" className="task-cal__row">
              {days.slice(0, 7).map((day) => (
                <div key={day} role="columnheader" className="task-cal__weekday">
                  {weekdayName(fromIso(day))}
                  {mode === "week" && <span className="task-cal__number" data-now={day === today || undefined}>{fromIso(day).getDate()}</span>}
                </div>
              ))}
            </div>
          )}
          {weeks.map((week) => <div key={week[0]} role="row" className="task-cal__row">{week.map(dayCell)}</div>)}
        </div>

        <div className="task-cal__foot">
          {Object.entries(TONES).map(([tone, word]) => <span key={tone} className="task-cal__key" data-tone={tone}>{t(word)}</span>)}
          {canUpdate && mode !== "day" && <span className="task-cal__hint">{t("Drag a pending task to another day to move it; it keeps its time.")}</span>}
          {unscheduled > 0 && <span className="task-cal__untimed">{t("{count} pending task(s) have no time and aren't shown", { count: String(unscheduled) })}</span>}
        </div>
      </div>}
    </div>
  );
}
