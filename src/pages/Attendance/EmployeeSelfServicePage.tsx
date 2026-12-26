import { useCurrentEmployee } from "../../access/useCurrentEmployee";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { 
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, Plus, 
  Sparkles, CheckCircle2, AlertCircle, FileText, Gift, Briefcase, UserCheck,
  Maximize2, Minimize2, X, Loader2,
  CalendarDays, Cake, PartyPopper,
} from 'lucide-react';
import PageMeta from '../../components/common/PageMeta';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import { ToasterService } from '../../Services/ToasterService';
import { todayIso } from "../../utils/localDate";
import {
  apiError, CalendarDay, DAY_KIND_BADGE, dayKind, fetchLeaveBalances, fetchMonth, formatDays, freeDays,
  hoursOf, LeaveBalance, leaveTypeLabel, monthBeforeJoining, punch, timeOf, useJoiningDate,
} from "./attendanceApi";
import { approvedAtOnce } from './LeaveRule';
import { formatTime, leadingDays, weekdayLabels, liveMonthNames } from "../../company/format";
import HijriMonthCaption from "../../components/common/HijriMonthCaption";
import CompOffRequestModal from "./CompOffRequestModal";
import MyCompOffsCard from "./MyCompOffsCard";

import { t } from "../../i18n/i18n";
import SubmitButton from "../../components/common/SubmitButton";
type DayStatus = 'TODAY' | 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'LEAVE' | 'HOLIDAY' | 'WEEK_OFF' | 'ON_DUTY' | 'WFH' | 'REGULAR';

/** Short codes on the small calendar (the large one shows the full label). */
const SHORT_CODE: Record<string, string> = {
  PRESENT: 'P', LATE: 'LT', HALF_DAY: 'HD', LEAVE: 'L', ABSENT: 'A', HOLIDAY: 'H', WEEK_OFF: 'WO', ON_DUTY: 'OD', WFH: 'WFH',
};

/** Each status has its own look on the calendar: tinted cell, coloured left edge and a labelled badge. */
const STATUS_LOOK: Record<string, { cell: string; accent: string; badge: string; label: string }> = {
  PRESENT: { cell: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900', accent: 'border-l-emerald-500', badge: 'bg-emerald-600 text-white', label: 'Present' },
  LATE: { cell: 'bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900', accent: 'border-l-amber-500', badge: 'bg-amber-500 text-white', label: 'Late' },
  HALF_DAY: { cell: 'bg-sky-50 border-sky-200 dark:bg-sky-950/30 dark:border-sky-900', accent: 'border-l-sky-500', badge: 'bg-sky-600 text-white', label: 'Half day' },
  LEAVE: { cell: 'bg-violet-50 border-violet-200 dark:bg-violet-950/30 dark:border-violet-900', accent: 'border-l-violet-500', badge: 'bg-violet-600 text-white', label: 'Leave' },
  ABSENT: { cell: 'bg-rose-50 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900', accent: 'border-l-rose-500', badge: 'bg-rose-600 text-white', label: 'Absent' },
  HOLIDAY: { cell: 'bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:border-orange-900', accent: 'border-l-orange-400', badge: 'bg-orange-500 text-white', label: 'Holiday' },
  WEEK_OFF: { cell: 'bg-slate-100 border-slate-200 dark:bg-[#1c1c1c] dark:border-[#303030]', accent: 'border-l-slate-400', badge: 'bg-slate-500 text-white', label: 'Week off' },
  ON_DUTY: { cell: 'bg-cyan-50 border-cyan-200 dark:bg-cyan-950/30 dark:border-cyan-900', accent: 'border-l-cyan-500', badge: 'bg-cyan-600 text-white', label: 'On duty' },
  WFH: { cell: 'bg-teal-50 border-teal-200 dark:bg-teal-950/30 dark:border-teal-900', accent: 'border-l-teal-500', badge: 'bg-teal-600 text-white', label: 'WFH' },
  // bg-[#fff], not bg-white: the app-wide card tint (index.css) would otherwise colour plain days like Present ones
  TODAY: { cell: 'bg-[#fff] border-slate-200 dark:bg-[#222222] dark:border-[#303030]', accent: 'border-l-transparent', badge: 'bg-[rgb(var(--brand-600,0_151_167))] text-white', label: 'Today' },
  REGULAR: { cell: 'bg-[#fff] border-slate-200 dark:bg-[#222222] dark:border-[#303030]', accent: 'border-l-transparent', badge: '', label: '' },
};

/** Leave balance pills in the greeting: one soft colour per leave type, grey when nothing is left. */
const LEAVE_TONE: Record<string, string> = {
  CASUAL: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
  SICK: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
  EARNED: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
  BIRTHDAY: 'bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-300 dark:ring-fuchsia-900',
  COMPENSATORY_OFF: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
  DEFAULT: 'bg-cyan-50 text-cyan-800 ring-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:ring-cyan-900',
  EMPTY: 'bg-slate-50 text-slate-400 ring-slate-200 dark:bg-[#1c1c1c] dark:text-gray-500 dark:ring-[#303030]',
};

/** A legend entry's colour: a plain dot in the status's colour (the badge's background). */
const LegendDot: React.FC<{ status: string }> = ({ status }) => {
  const colour = (STATUS_LOOK[status]?.badge || '').split(' ').find((c) => c.startsWith('bg-')) || 'bg-slate-400';
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${colour}`} aria-hidden="true" />;
};

export interface CalendarDayItem {
  date: string;
  dayNumber: number;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' | 'HOLIDAY' | 'WEEK_OFF';
  inTime?: string;
  outTime?: string;
  workedMinutes?: number;
  lateMinutes?: number;
  holidayName?: string;
  leaveType?: string;
}

/** Status words for the day details panel. */
const DAY_STATUS_TEXT: Record<string, string> = {
  PRESENT: 'Present', LATE: 'Late', HALF_DAY: 'Half day', ABSENT: 'Absent', ON_LEAVE: 'On leave', LEAVE: 'On leave',
  HOLIDAY: 'Holiday', WEEKLY_OFF: 'Weekly off', WEEK_OFF: 'Weekly off', ON_DUTY: 'On duty', WFH: 'Work from home',
  CHECKED_IN: 'Checked in',
};

/** One day of the attendance calendar: punches, hours and why the day counts the way it does. */
const DayDetailsPanel: React.FC<{
  date: string;
  day?: CalendarDay;
  minDate?: string;
  onPick: (date: string) => void;
  onClose: () => void;
  /** A weekly off or holiday worked: ask for comp off for it. */
  onRequestCompOff?: (date: string) => void;
}> = ({ date, day, minDate, onPick, onClose, onRequestCompOff }) => {
  const status = day?.weeklyOff && !day?.inTime ? 'WEEKLY_OFF' : (day?.status ?? '');
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-[#303030] text-xs">
      <span className="text-slate-500 dark:text-gray-400">{t(label)}</span>
      <span className="font-medium text-slate-800 dark:text-gray-100 text-right">{value}</span>
    </div>
  );
  const longDate = new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <aside className="absolute inset-0 z-10 w-full md:static md:inset-auto md:z-auto md:w-72 shrink-0 border-l border-slate-100 dark:border-[#303030] bg-white dark:bg-[#191919] p-4 overflow-y-auto" aria-label={t("Day details")}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <input
          type="date"
          value={date}
          min={minDate}
          onChange={(e) => onPick(e.target.value)}
          aria-label={t("Pick a date")}
          className="px-2 py-1 text-xs border border-slate-200 dark:border-[#303030] rounded-lg bg-white dark:bg-[#222222] text-slate-800 dark:text-white"
        />
        <button type="button" onClick={onClose} title={t("Close")} className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-[#222222]">
          <X className="w-4 h-4" />
        </button>
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{longDate}</h3>
      {status && (
        <span className="mt-1 inline-block rounded-full bg-slate-100 dark:bg-[#222222] px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-gray-200">
          {t(DAY_STATUS_TEXT[status] ?? status)}
        </span>
      )}
      <div className="mt-3">
        {row("In time", timeOf(day?.inTime) || "—")}
        {row("Out time", timeOf(day?.outTime) || "—")}
        {row("Hours worked", day?.workedMinutes ? hoursOf(day.workedMinutes) : "—")}
        {row("Late by", day?.lateMinutes ? `${day.lateMinutes}m` : "—")}
        {row("Early exit", day?.earlyExitMinutes ? `${day.earlyExitMinutes}m` : "—")}
        {row("Overtime", day?.overtimeMinutes ? hoursOf(day.overtimeMinutes) : "—")}
        {day?.leaveType && row("Leave", `${leaveTypeLabel(day.leaveType)}${day.halfDayLeave ? ` (${t("half day")})` : ''}`)}
        {day?.holidayName && row("Holiday", day.holidayName)}
        {day?.attendanceMode && row("Mode", day.attendanceMode.replace(/_/g, ' '))}
        {day?.regularized && row("Regularized", t("Yes"))}
      </div>
      {!day && <p className="mt-3 text-xs text-slate-400">{t("No attendance recorded for this day.")}</p>}
      {onRequestCompOff && day?.inTime && (day.weeklyOff || day.holidayName) && date <= todayIso() && (
        <button type="button" onClick={() => onRequestCompOff(date)}
          className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 dark:bg-violet-950/30 dark:hover:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900 cursor-pointer">
          <Gift className="w-3.5 h-3.5" /> {t("Request comp off for this day")}
        </button>
      )}
    </aside>
  );
};

type CelebrationRow = { employeeId: number; employeeName: string; designation?: string; date?: string; yearsCompleted?: number };

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';

/** Highlights: who has a birthday or work anniversary today, and who joined this month. */
const CelebrationsList: React.FC<{
  data: { birthday: CelebrationRow[]; workAnniversary: CelebrationRow[]; newJoinee: CelebrationRow[] } | null;
  failed: boolean;
}> = ({ data, failed }) => {
  const box = "p-3 bg-slate-50/70 dark:bg-[#222222] rounded-xl border border-slate-200/60 dark:border-[#303030]";
  if (failed || !data) {
    return (
      <div className={`${box} flex items-start gap-3`}>
        <Gift className="w-4.5 h-4.5 text-slate-500 dark:text-gray-400 shrink-0 mt-0.5" />
        <p className="text-[11px] text-slate-500 dark:text-gray-400">
          {failed ? t("Today's celebrations could not be loaded.") : t("Loading today's celebrations…")}
        </p>
      </div>
    );
  }
  const groups = [
    { key: 'birthday', title: t("Birthdays today"), icon: <Cake className="w-4 h-4 text-pink-500" />, rows: data.birthday,
      note: () => t("Happy birthday!"), tint: "bg-pink-100 text-pink-700 dark:bg-pink-950/40 dark:text-pink-300" },
    { key: 'anniversary', title: t("Work anniversaries today"), icon: <PartyPopper className="w-4 h-4 text-amber-500" />, rows: data.workAnniversary,
      note: (r: CelebrationRow) => `${r.yearsCompleted ?? 1} ${t(r.yearsCompleted === 1 ? "year" : "years")}`, tint: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
    { key: 'joinee', title: t("New this month"), icon: <UserCheck className="w-4 h-4 text-cyan-600" />, rows: data.newJoinee,
      note: (r: CelebrationRow) => (r.date ? `${t("Joined")} ${new Date(`${r.date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : t("Joined this month")),
      tint: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300" },
  ].filter((g) => g.rows.length > 0);

  if (groups.length === 0) {
    return (
      <div className={`${box} flex items-start gap-3`}>
        <Gift className="w-4.5 h-4.5 text-slate-500 dark:text-gray-400 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs font-bold text-slate-800 dark:text-white">{t("Today's Celebration")}</h4>
          <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">{t("No birthdays or work anniversaries today.")}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.key} className={box}>
          <h4 className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
            {g.icon}{g.title}
            <span className="font-normal text-slate-400">({g.rows.length})</span>
          </h4>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {g.rows.map((r) => (
              <li key={`${g.key}-${r.employeeId}`} className="flex min-w-0 items-center gap-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${g.tint}`}>
                  {initialsOf(r.employeeName)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-slate-800 dark:text-gray-100">{r.employeeName}</span>
                  <span className="block truncate text-[11px] text-slate-500 dark:text-gray-400">
                    {[r.designation, g.note(r)].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

const EmployeeSelfServicePage: React.FC = () => {
  const navigate = useNavigate();
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [activeRequestFilter, setActiveRequestFilter] = useState<string>('ALL');
  const [showRequestDropdown, setShowRequestDropdown] = useState<boolean>(false);
  // Comp-off request: open (with the worked day picked on the calendar, if any); bump to reload "My comp offs"
  const [compOffRequest, setCompOffRequest] = useState<{ date?: string } | null>(null);
  const [compOffRefresh, setCompOffRefresh] = useState(0);
  const [isCalendarExpanded, setIsCalendarExpanded] = useState<boolean>(false);
  // The day opened in the calendar's details panel (yyyy-mm-dd)
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // User Profile
  // Own employee identity from the login token (no hard-coded ids)
  const currentUser = useCurrentEmployee();

  // The employee comes from the login token; never guessed from names
  const resolvedEmpId = currentUser.id;

  const monthNames = liveMonthNames("long");

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const todayStr = todayIso();

  // The calendar starts at the month the employee joined; nothing can be requested before the joining date
  const joiningDate = useJoiningDate(undefined, currentUser.hasEmployee);
  const prevMonthBlocked = monthBeforeJoining(year, month - 1, joiningDate);
  const handlePrevMonth = () => {
    if (prevMonthBlocked) return;
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // The month as the server resolves it: punches, approved leave, holidays, weekly offs, absences
  const [monthDays, setMonthDays] = useState<CalendarDay[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState<boolean>(false);

  // 1-Click Punch & Quick Leave States
  const [isPunching, setIsPunching] = useState<boolean>(false);
  const [isApplyLeaveModalOpen, setIsApplyLeaveModalOpen] = useState<boolean>(false);
  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'CASUAL',
    fromDate: todayIso(),
    toDate: todayIso(),
    reason: ''
  });
  const [isSubmittingLeave, setIsSubmittingLeave] = useState<boolean>(false);

  // Today's birthdays and work anniversaries, and this month's new joiners (only your own company's people)
  type Celebration = { employeeId: number; employeeName: string; designation?: string; date?: string; yearsCompleted?: number };
  const [celebrations, setCelebrations] = useState<{ birthday: Celebration[]; workAnniversary: Celebration[]; newJoinee: Celebration[] } | null>(null);
  const [celebrationsFailed, setCelebrationsFailed] = useState(false);
  useEffect(() => {
    axios.get('/v1/api/common/employee/dashboard/celebrations')
      .then((res) => setCelebrations({
        birthday: res.data?.birthday ?? [],
        workAnniversary: res.data?.workAnniversary ?? [],
        newJoinee: res.data?.newJoinee ?? [],
      }))
      .catch(() => setCelebrationsFailed(true));
  }, []);

  // Lock body scroll when calendar or apply leave modal is open
  useEffect(() => {
    if (isCalendarExpanded || isApplyLeaveModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isCalendarExpanded, isApplyLeaveModalOpen]);

  const fetchCalendarData = useCallback(async () => {
    if (!currentUser.hasEmployee) return;
    setLoadingCalendar(true);
    try {
      const [daysRes, balRes] = await Promise.allSettled([fetchMonth(year, month + 1), fetchLeaveBalances(resolvedEmpId)]);
      setMonthDays(daysRes.status === 'fulfilled' ? daysRes.value : []);
      setBalances(balRes.status === 'fulfilled' ? balRes.value : []);
      if (daysRes.status === 'rejected') {
        ToasterService.error(apiError(daysRes.reason, 'Could not load your attendance.'));
      }
    } finally {
      setLoadingCalendar(false);
    }
  }, [resolvedEmpId, currentUser.hasEmployee, year, month]);

  useEffect(() => {
    fetchCalendarData();
  }, [fetchCalendarData]);

  // Offer only the leave types the employee actually has
  useEffect(() => {
    if (balances.length && !balances.some((b) => b.leaveType === leaveForm.leaveType)) {
      setLeaveForm((prev) => ({ ...prev, leaveType: balances[0].leaveType }));
    }
  }, [balances, leaveForm.leaveType]);

  // Today's punch state, kept separately so it stays right while another month is shown
  const [todayDay, setTodayDay] = useState<CalendarDay | null>(null);
  const refreshToday = useCallback(async () => {
    if (!currentUser.hasEmployee) return;
    try {
      const now = new Date();
      const days = await fetchMonth(now.getFullYear(), now.getMonth() + 1);
      setTodayDay(days.find((d) => d.date === todayStr) ?? null);
    } catch {
      setTodayDay(null);
    }
  }, [currentUser.hasEmployee, todayStr]);

  useEffect(() => {
    refreshToday();
  }, [refreshToday]);

  const isCheckedIn = todayDay?.status === 'CHECKED_IN';
  const isCheckedOut = !isCheckedIn && Boolean(todayDay?.outTime);
  // A full day of approved leave: no check-in that day (the server refuses it too); a half day still can
  const onLeaveToday = !isCheckedIn && todayDay?.status === 'ON_LEAVE' && !todayDay?.halfDayLeave;
  const todayInFormatted = timeOf(todayDay?.inTime) || null;

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t('Good morning');
    if (hour < 17) return t('Good afternoon');
    return t('Good evening');
  }, []);

  const handleWebPunch = async (punchType: 'CHECK_IN' | 'CHECK_OUT') => {
    setIsPunching(true);
    try {
      const res = await punch(punchType === 'CHECK_IN' ? 'in' : 'out');
      ToasterService.success(res?.message || (punchType === 'CHECK_IN' ? 'Checked in.' : 'Checked out.'));
      await Promise.all([refreshToday(), fetchCalendarData()]);
    } catch (err: any) {
      ToasterService.error(apiError(err, 'Could not record your attendance.'));
    } finally {
      setIsPunching(false);
    }
  };

  const handleApplyLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveForm.fromDate || !leaveForm.toDate) {
      ToasterService.error('Please select both From and To dates.');
      return;
    }
    if (leaveForm.toDate < leaveForm.fromDate) {
      ToasterService.error('End Date cannot be before Start Date.');
      return;
    }
    if (!leaveForm.reason.trim()) {
      ToasterService.error('Please give a reason.');
      return;
    }

    setIsSubmittingLeave(true);
    try {
      // The server counts the working days and checks the balance
      const res = await axios.post('/v1/api/attendance/leave-requests', {
        leaveType: leaveForm.leaveType,
        fromDate: leaveForm.fromDate,
        toDate: leaveForm.toDate,
        halfDay: false,
        reason: leaveForm.reason.trim(),
      });
      const approved = approvedAtOnce(res.data);
      if (approved) ToasterService.success(approved.title, approved.text);
      else ToasterService.success(`Leave request for ${formatDays(res.data?.totalDays)} day(s) sent for approval.`);
      setIsApplyLeaveModalOpen(false);
      setLeaveForm({
        leaveType: balances[0]?.leaveType || 'CASUAL',
        fromDate: todayIso(),
        toDate: todayIso(),
        reason: ''
      });
      fetchCalendarData();
    } catch (err: any) {
      ToasterService.error(apiError(err, 'Could not submit the leave request.'));
    } finally {
      setIsSubmittingLeave(false);
    }
  };

  const calendarDays = useMemo(() => {
    const totalDays = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = leadingDays(year, month);
    const prevMonthLastDate = new Date(year, month, 0).getDate();

    const days: { 
      dayNumber: number; 
      currentMonth: boolean; 
      dateStr: string;
      status?: DayStatus;
      details?: string;
      inTime?: string | null;
      outTime?: string | null;
      workedMinutes?: number;
      lateMinutes?: number | null;
      badgeText?: string;
    }[] = [];

    // Previous month padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        dayNumber: prevMonthLastDate - i,
        currentMonth: false,
        dateStr: ''
      });
    }

    const todayStr = todayIso();

    // Current month days, as the server resolved them
    for (let i = 1; i <= totalDays; i++) {
      const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      const isToday = dStr === todayStr;
      const server = monthDays.find((d) => d.date === dStr);
      const kind = dayKind(server);

      let dayStatus: DayStatus = 'REGULAR';
      let dayDetails = '';
      let badge: string | undefined = DAY_KIND_BADGE[kind] || undefined;
      const inTimeVal = server?.inTime ?? null;
      const outTimeVal = server?.outTime ?? null;
      const workedMins = server?.workedMinutes ?? undefined;
      const lateMins = server?.lateMinutes ?? null;

      switch (kind) {
        case 'PRESENT':
        case 'CHECKED_IN':
          dayStatus = 'PRESENT';
          badge = 'P';
          dayDetails = `Present (${timeOf(inTimeVal) || 'checked in'}${outTimeVal && kind === 'PRESENT' ? ` - ${timeOf(outTimeVal)}` : ''})`;
          break;
        case 'LATE':
          dayStatus = 'LATE';
          badge = 'LATE';
          dayDetails = `Late by ${lateMins || 0}m (${timeOf(inTimeVal)})`;
          break;
        case 'HALF_DAY':
          dayStatus = 'HALF_DAY';
          dayDetails = `Half day (${hoursOf(workedMins)} worked)`;
          break;
        case 'ABSENT':
          dayStatus = 'ABSENT';
          dayDetails = 'Absent';
          break;
        case 'LEAVE':
          dayStatus = 'LEAVE';
          dayDetails = `${leaveTypeLabel(server?.leaveType) || 'On'} leave${server?.halfDayLeave ? ' (half day)' : ''}`;
          break;
        case 'HOLIDAY':
          dayStatus = 'HOLIDAY';
          dayDetails = server?.holidayName || 'Holiday';
          break;
        case 'WEEK_OFF':
          dayStatus = 'WEEK_OFF';
          badge = undefined;
          dayDetails = 'Weekly off';
          break;
        case 'ON_DUTY':
          dayStatus = 'ON_DUTY';
          dayDetails = 'On duty';
          break;
        case 'WFH':
          dayStatus = 'WFH';
          dayDetails = 'Work from home';
          break;
        default:
          dayStatus = isToday ? 'TODAY' : 'REGULAR';
          badge = undefined;
          dayDetails = isToday ? 'Today' : '';
      }
      if (server?.regularized && dayDetails) dayDetails += ' · regularized';

      days.push({
        dayNumber: i,
        currentMonth: true,
        dateStr: dStr,
        status: dayStatus,
        details: dayDetails,
        inTime: inTimeVal,
        outTime: outTimeVal,
        workedMinutes: workedMins,
        lateMinutes: lateMins,
        badgeText: badge
      });
    }

    return days;
  }, [year, month, monthDays]);

  // Filtered days based on filter pills
  const filteredCalendarDays = useMemo(() => {
    if (activeRequestFilter === 'ALL') return calendarDays;
    return calendarDays.map(day => {
      if (!day.currentMonth) return day;
      if (activeRequestFilter === 'PRESENT' && day.status !== 'PRESENT' && day.status !== 'TODAY') return { ...day, status: 'REGULAR' as const };
      if (activeRequestFilter === 'ABSENT' && day.status !== 'ABSENT') return { ...day, status: 'REGULAR' as const };
      if (activeRequestFilter === 'LATE' && day.status !== 'LATE') return { ...day, status: 'REGULAR' as const };
      if (activeRequestFilter === 'LEAVE' && day.status !== 'LEAVE') return { ...day, status: 'REGULAR' as const };
      if (activeRequestFilter === 'HOLIDAY' && day.status !== 'HOLIDAY') return { ...day, status: 'REGULAR' as const };
      return day;
    });
  }, [calendarDays, activeRequestFilter]);

  const handleSelectRequestType = (type: string) => {
    setShowRequestDropdown(false);
    if (type === 'On Duty') {
      navigate('/att_requests');
    } else if (type === 'Attendance Regularization') {
      navigate('/att_timesheetManagement');
    } else if (type === 'Apply Leave') {
      navigate('/att_leaveRequest');
    } else if (type === 'Comp Off') {
      setCompOffRequest({});
    }
  };

  return (
    <>
      <PageMeta title={t("Employee Self Service")} description="Self Service portal for leave and attendance requests" />
      <PageBreadcrumb pageTitle="Self Service" />

      <div className="max-w-7xl mx-auto pb-8 space-y-5 animate-in fade-in duration-200">
        
        {/* Top Minimal Welcome Card with 1-Click Web Punch & Quick Apply Leave */}
        <div className="bg-white dark:bg-[#191919] rounded-2xl border border-slate-200/80 dark:border-[#303030] shadow-2xs overflow-hidden transition-all">
        <div className="p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#222222] border border-slate-200/80 dark:border-[#303030] flex items-center justify-center text-slate-700 dark:text-gray-200 font-bold text-sm shrink-0 shadow-2xs">
              {currentUser.name ? currentUser.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() : 'RH'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">{currentUser.name}</h1>
                <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#222222] text-slate-600 dark:text-gray-300 border border-slate-200/60 dark:border-[#303030]">
                  {currentUser.code}
                </span>
                {isCheckedIn ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    {t("Clocked In")} {todayInFormatted ? `at ${todayInFormatted}` : ''}
                  </span>
                ) : onLeaveToday ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-50 border border-violet-200 text-violet-700 dark:bg-violet-950/40 dark:border-violet-800 dark:text-violet-300">
                    {t("On leave today")}{todayDay?.leaveType ? ` (${leaveTypeLabel(todayDay.leaveType)})` : ''}
                  </span>
                ) : isCheckedOut ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-[#222222] border border-slate-200 dark:border-[#303030] text-slate-700 dark:text-gray-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400" />
                    {t("Clocked Out for Today")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-[#222222] border border-slate-200 dark:border-[#303030] text-slate-600 dark:text-gray-400">
                    {t("Not Clocked In Yet")}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                {greeting}{currentUser.name ? `, ${currentUser.name.split(' ')[0]}` : ''}! {t("Hope you have an awesome day.")}
              </p>
            </div>
          </div>

          {/* Action Buttons: Minimal Clean Styling */}
          <div className="flex items-center gap-2.5 w-full md:w-auto self-end md:self-center justify-end">
            <button
              onClick={() => setIsApplyLeaveModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#222222] hover:bg-slate-50 dark:hover:bg-[#2a2a2a] active:scale-95 border border-slate-200 dark:border-[#303030] text-slate-700 dark:text-gray-200 transition shadow-2xs cursor-pointer"
              title={t("Apply Leave")}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("Apply Leave")}</span>
            </button>

            {isCheckedIn ? (
              <button
                onClick={() => handleWebPunch('CHECK_OUT')}
                disabled={isPunching}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-60 bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 transition shadow-2xs cursor-pointer"
                title={t("Clock Out")}
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-slate-900 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-900"></span>
                </span>
                <span>{t("Clock Out")}</span>
              </button>
            ) : (
              <button
                onClick={() => handleWebPunch('CHECK_IN')}
                disabled={isPunching || !currentUser.hasEmployee || onLeaveToday}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-60 disabled:cursor-not-allowed bg-cyan-600 hover:bg-cyan-700 active:scale-95 text-white transition shadow-xs cursor-pointer"
                title={onLeaveToday ? 'You are on leave today' : 'Clock In'}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t("Clock In")}</span>
              </button>
            )}
          </div>
        </div>

          {/* Leave balance: its own highlighted strip, one coloured pill per leave type */}
          <div className="flex flex-wrap items-center gap-2 border-t border-cyan-100 bg-cyan-50/60 px-4 py-2.5 sm:px-5 dark:border-[#303030] dark:bg-cyan-950/20">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-cyan-800 dark:text-cyan-300">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{t("Leave balance")}
            </span>
            {balances.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-gray-400">{t('No leave policy assigned yet')}</span>
            ) : balances.map((b) => {
              const days = freeDays(b);
              // Each type its own colour; a type with nothing left is greyed out
              const tone = days > 0 ? (LEAVE_TONE[b.leaveType] || LEAVE_TONE.DEFAULT) : LEAVE_TONE.EMPTY;
              return (
                <span key={b.id} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs ring-1 ring-inset ${tone}`}
                  title={`${leaveTypeLabel(b.leaveType)}: ${formatDays(days)} ${t("day(s) left")}`}>
                  <strong className="font-bold tabular-nums">{formatDays(days)}</strong>
                  {leaveTypeLabel(b.leaveType)}
                </span>
              );
            })}
          </div>
        </div>

        {/* 2-Column Main Layout matching Screenshot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          
          {/* Left Column: Feed & Highlights */}
          <div className="lg:col-span-7 space-y-4">
            
            {/* Highlights Card */}
            <div className="bg-white dark:bg-[#191919] p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-[#303030] shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#303030] pb-2.5">
                <h3 className="text-xs font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">{t("Highlights")}</h3>
              </div>

              <CelebrationsList data={celebrations} failed={celebrationsFailed} />
            </div>

            {currentUser.hasEmployee && resolvedEmpId != null && (
              <MyCompOffsCard
                employeeId={resolvedEmpId}
                available={(() => {
                  const b = balances.find((x) => x.leaveType === 'COMPENSATORY_OFF');
                  return b ? freeDays(b) : null;
                })()}
                onRequest={() => setCompOffRequest({})}
                refreshKey={compOffRefresh}
              />
            )}

            {/* Activity Feed Card */}
            <div className="bg-white dark:bg-[#191919] p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-[#303030] shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#303030] pb-2.5">
                <h3 className="text-xs font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">{t("Feed")}</h3>
                <span className="text-xs font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition">{t("Refresh feed")}</span>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50/70 dark:bg-[#222222] rounded-xl border border-slate-100 dark:border-[#303030] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-white">{t("Operational Support Update")}</span>
                    <span className="text-[10px] text-slate-400 dark:text-gray-500 font-mono">{t("1 year ago")}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-gray-300">{t("Moving forward, access all organizational updates via TEKInsider")}</p>
                </div>
              </div>
            </div>

          </div>

          {/* Right Column: Attendance Calendar & Raise Request Popover */}
          <div className="lg:col-span-5 space-y-4">
            
            {/* Interactive Calendar Card */}
            <div className="bg-white dark:bg-[#191919] p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-[#303030] shadow-2xs space-y-3 relative">
              
              {/* Calendar Header with Navigation & Dropdown trigger */}
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#303030] pb-2.5">
                <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#222222] px-2 py-0.5 rounded-xl border border-slate-200/70 dark:border-[#303030] shadow-2xs">
                  <button 
                    type="button" 
                    onClick={handlePrevMonth}
                    disabled={prevMonthBlocked}
                    className="p-1 hover:bg-white dark:hover:bg-[#2a2a2a] rounded-md text-slate-600 dark:text-gray-300 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider min-w-[110px] text-center">
                    {monthNames[month]} {year}<HijriMonthCaption year={year} month={month} />
                  </span>
                  <button 
                    type="button" 
                    onClick={handleNextMonth}
                    className="p-1 hover:bg-white dark:hover:bg-[#2a2a2a] rounded-md text-slate-600 dark:text-gray-300 transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {/* Expand Calendar Button */}
                  <button
                    type="button"
                    onClick={() => setIsCalendarExpanded(true)}
                    className="p-1.5 text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#222222] rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                    title={t("Expand Calendar View")}
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>

                  {/* Dropdown Menu Trigger */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowRequestDropdown(prev => !prev)}
                      className="p-1.5 text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#222222] rounded-xl text-sm font-semibold flex items-center justify-center transition cursor-pointer"
                      title={t("Raise Request Options")}
                    >
                      <span className="leading-none text-base font-bold">⋮</span>
                    </button>

                  {/* Professional Raise Request Dropdown Menu */}
                  {showRequestDropdown && (
                    <>
                      <div 
                        className="fixed inset-0 z-40" 
                        onClick={() => setShowRequestDropdown(false)} 
                      />
                      
                      <div className="absolute right-0 top-8 w-60 bg-white dark:bg-[#191919] rounded-xl shadow-2xl border border-slate-200 dark:border-[#303030] z-50 py-1.5 text-xs animate-in zoom-in-95 fade-in duration-150 ring-1 ring-black/5 divide-y divide-slate-100 dark:divide-[#303030]">
                        <div className="px-3.5 py-2 flex items-center justify-between bg-slate-50 dark:bg-[#222222]">
                          <span className="text-[10px] font-bold tracking-wider text-slate-400 dark:text-gray-400 uppercase">
                            {t("Raise Request For")}
                          </span>
                          <span className="text-[9px] font-semibold bg-slate-200 dark:bg-[#303030] text-slate-700 dark:text-gray-200 px-1.5 py-0.5 rounded-full">
                            {t("Fast Action")}
                          </span>
                        </div>

                        <div className="py-1">
                          <button
                            type="button"
                            onClick={() => handleSelectRequestType('On Duty')}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#222222] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white font-medium flex items-center gap-3 transition-colors group cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-2xs">
                              <Clock className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{t("On duty")}</div>
                              <div className="text-[10px] text-slate-400 dark:text-gray-500 font-normal">{t("Official client & site visits")}</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectRequestType('Attendance Regularization')}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#222222] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white font-medium flex items-center gap-3 transition-colors group cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 group-hover:bg-sky-600 group-hover:text-white transition-all shadow-2xs">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{t("Attendance regularization")}</div>
                              <div className="text-[10px] text-slate-400 dark:text-gray-500 font-normal">{t("Correct missed check-ins/outs")}</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectRequestType('Apply Leave')}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#222222] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white font-medium flex items-center gap-3 transition-colors group cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 group-hover:bg-purple-600 group-hover:text-white transition-all shadow-2xs">
                              <Briefcase className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{t("Apply leave")}</div>
                              <div className="text-[10px] text-slate-400 dark:text-gray-500 font-normal">{t("Casual, sick & earned leave")}</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectRequestType('Comp Off')}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-[#222222] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white font-medium flex items-center gap-3 transition-colors group cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 group-hover:bg-violet-600 group-hover:text-white transition-all shadow-2xs">
                              <Gift className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{t("Comp off")}</div>
                              <div className="text-[10px] text-slate-400 dark:text-gray-500 font-normal">{t("Worked a weekly off or holiday")}</div>
                            </div>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
                </div>
              </div>

              {/* Minimal Live Leave Quotas Bar */}
              <div className="flex items-center justify-between gap-1 bg-slate-50/80 dark:bg-[#222222] px-2.5 py-1.5 rounded-xl border border-slate-200/60 dark:border-[#303030] text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[9px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider mr-0.5">{t("Quotas:")}</span>
                  {balances.length === 0 && (
                    <span className="text-[9.5px] text-slate-400 dark:text-gray-500">{t("No leave policy assigned")}</span>
                  )}
                  {balances.map((b) => (
                    <div key={b.id} title={`${leaveTypeLabel(b.leaveType)}: ${formatDays(freeDays(b))} free of ${formatDays(b.allocatedLeaves)}${b.pendingApprovalLeaves ? `, ${formatDays(b.pendingApprovalLeaves)} waiting for approval` : ''}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#191919] border border-slate-200 dark:border-[#303030] text-[9.5px] font-semibold text-slate-700 dark:text-gray-200 shadow-2xs">
                      <span className="font-bold text-slate-400 dark:text-gray-500">{leaveTypeLabel(b.leaveType)}</span>
                      <span className="font-mono text-slate-900 dark:text-white font-bold">{formatDays(freeDays(b))}</span>
                      <span className="text-slate-400 dark:text-gray-500 text-[8.5px]">/{formatDays(b.allocatedLeaves)}d</span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/att_leaveRequest')}
                  className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-[10px] font-semibold transition shadow-xs shrink-0 cursor-pointer"
                >
                  {t("+ Apply")}
                </button>
              </div>

              {/* Month Days Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-medium text-slate-400 dark:text-gray-500 py-1 px-1 mb-1">
                {weekdayLabels("min").map((d) => <span key={d}>{d}</span>)}
              </div>

              {/* Month Days Matrix with Clean Minimal Aesthetic */}
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {filteredCalendarDays.map((day, idx) => {
                  if (!day.currentMonth) {
                    return (
                      <div key={idx} className="min-h-8 p-1 text-[11px] text-slate-300 dark:text-gray-600 bg-slate-50/50 dark:bg-[#191919]/40 rounded-lg border border-slate-100 dark:border-[#303030]/60 flex items-start justify-center font-medium">
                        {day.dayNumber}
                      </div>
                    );
                  }

                  const isToday = day.dateStr === todayStr;
                  const look = STATUS_LOOK[day.status as string] ?? STATUS_LOOK.REGULAR;
                  const code = SHORT_CODE[day.status as string];

                  return (
                    <div
                      key={idx}
                      onClick={() => setIsCalendarExpanded(true)}
                      title={day.details || `${isToday ? 'Today: ' : 'Date: '}${day.dateStr} (Click to expand details)`}
                      className={`h-8 px-1.5 py-1 rounded-lg border border-l-[3px] text-left flex items-center justify-between transition-all cursor-pointer hover:scale-102 overflow-hidden relative ${look.cell} ${look.accent} ${isToday ? 'ring-2 ring-[rgb(var(--brand-300,77_208_225))]' : ''}`}
                    >
                      <span className={`text-[11px] leading-none shrink-0 ${
                        isToday ? 'w-5 h-5 rounded-full bg-[rgb(var(--brand-600,0_151_167))] text-white font-semibold text-[10px] flex items-center justify-center shadow-2xs' : 'font-bold text-slate-800 dark:text-gray-100'
                      }`}>
                        {day.dayNumber}
                      </span>
                      {code && (
                        <span className={`text-[8px] font-bold px-1 py-0.5 rounded uppercase leading-none shrink-0 ${look.badge}`}>{code}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Legend: the same colours and short codes as the days */}
              <div className="pt-3 border-t border-slate-100 dark:border-gray-800 flex items-center text-[10px] text-slate-600 dark:text-gray-400 font-medium flex-wrap gap-x-2.5 gap-y-1">
                {['PRESENT', 'LATE', 'HALF_DAY', 'LEAVE', 'ABSENT', 'HOLIDAY', 'WEEK_OFF', 'ON_DUTY', 'WFH'].map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <LegendDot status={s} />
                    {t(STATUS_LOOK[s].label)}
                  </span>
                ))}
              </div>

            </div>

          </div>

        </div>

        {/* Full-Screen Expanded Minimalist Calendar Modal */}
        {isCalendarExpanded && typeof document !== 'undefined' && createPortal(
          <div data-overlay-dim data-overlay 
            className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 animate-in fade-in duration-150"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsCalendarExpanded(false);
            }}
          >
            <div data-overlay-panel 
              className="bg-white dark:bg-[#191919] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-[#303030] w-full max-w-6xl h-[94vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              
              {/* Minimalist Modal Header */}
              <div data-overlay-header className="px-6 py-3 border-b border-slate-100 dark:border-[#303030] flex items-center justify-between bg-white dark:bg-[#191919] shrink-0">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white tracking-tight leading-none">{t("Attendance Calendar")}</h2>
                  <p className="text-[11px] text-slate-400 dark:text-gray-500 mt-1">{t("Monthly breakdown, punch records, and leave history")}</p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center bg-slate-50 dark:bg-[#222222] border border-slate-200/70 dark:border-[#303030] rounded-lg p-0.5">
                    <button 
                      type="button" 
                      onClick={handlePrevMonth}
                      disabled={prevMonthBlocked}
                      className="p-1 hover:bg-white dark:hover:bg-[#2a2a2a] hover:shadow-2xs rounded-md text-slate-500 dark:text-gray-300 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-semibold text-slate-800 dark:text-white min-w-[110px] text-center">
                      {monthNames[month]} {year}<HijriMonthCaption year={year} month={month} />
                    </span>
                    <button 
                      type="button" 
                      onClick={handleNextMonth}
                      className="p-1 hover:bg-white dark:hover:bg-[#2a2a2a] hover:shadow-2xs rounded-md text-slate-500 dark:text-gray-300 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => setIsCalendarExpanded(false)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#222222] rounded-lg transition-colors cursor-pointer"
                    title={t("Close")}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Minimalist Legend Bar */}
              <div className="px-6 py-2 bg-slate-50/50 dark:bg-[#222222] border-b border-slate-100 dark:border-[#303030] flex items-center justify-end flex-wrap gap-3.5 text-[11px] text-slate-500 dark:text-gray-400 font-normal shrink-0">
                {['PRESENT', 'LATE', 'HALF_DAY', 'LEAVE', 'ABSENT', 'HOLIDAY', 'WEEK_OFF', 'ON_DUTY', 'WFH'].map((s) => (
                  <div key={s} className="flex items-center gap-1.5">
                    <LegendDot status={s} />
                    {t(STATUS_LOOK[s].label)}
                  </div>
                ))}
              </div>

              <div className="relative flex-1 flex min-h-0 overflow-hidden">
              {/* Minimal Calendar Grid Container */}
              <div className="p-2 sm:p-3 flex-1 flex flex-col overflow-hidden bg-slate-50/30 dark:bg-[#141414] min-h-0">
                {/* Weekday Labels */}
                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-slate-400 dark:text-gray-500 uppercase tracking-wider py-1 shrink-0 mb-1">
                  {weekdayLabels().map((d) => <span key={d}>{d}</span>)}
                </div>

                {/* Minimal Month Days Matrix */}
                <div 
                  className="grid grid-cols-7 gap-1.5 text-left flex-1 h-full min-h-0"
                  style={{ gridTemplateRows: `repeat(${Math.ceil(filteredCalendarDays.length / 7) || 5}, minmax(0, 1fr))` }}
                >
                  {filteredCalendarDays.map((day, idx) => {
                    if (!day.currentMonth) {
                      return (
                        <div key={idx} className="h-full min-h-0 p-2 text-[10px] text-slate-300 dark:text-gray-600 bg-slate-50/40 dark:bg-[#191919]/40 rounded-xl border border-slate-100 dark:border-[#303030]/50 flex items-start justify-start font-medium">
                          {day.dayNumber}
                        </div>
                      );
                    }

                    const isToday = day.dateStr === todayStr;
                    const look = STATUS_LOOK[day.status as string] ?? STATUS_LOOK.REGULAR;
                    const cardStyle = `border border-l-[3px] ${look.cell} ${look.accent} hover:shadow-2xs text-slate-800 dark:text-white ${isToday ? 'ring-2 ring-[rgb(var(--brand-300,77_208_225))]' : ''}`;
                    const numBadgeStyle = isToday
                      ? 'w-5 h-5 rounded-full bg-[rgb(var(--brand-600,0_151_167))] text-white font-semibold text-[10px] flex items-center justify-center shrink-0 shadow-2xs'
                      : 'text-slate-800 dark:text-gray-100 font-bold text-xs sm:text-[13px]';

                    const inFormatted = day.inTime ? (day.inTime.includes('T') ? formatTime(day.inTime) : day.inTime) : null;
                    const outFormatted = day.outTime ? (day.outTime.includes('T') ? formatTime(day.outTime) : day.outTime) : null;

                    return (
                      <div
                        key={idx}
                        role="button"
                        tabIndex={0}
                        title={day.details || `Date: ${day.dateStr}`}
                        onClick={() => setSelectedDate(day.dateStr)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDate(day.dateStr); } }}
                        className={`h-full min-h-0 p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer overflow-hidden ${cardStyle} ${selectedDate === day.dateStr ? 'ring-2 ring-cyan-500' : ''}`}
                      >
                        {/* Day Card Header: Day Number + Minimal Status Badge */}
                        <div className="flex items-center justify-between gap-1 leading-none shrink-0 mb-0.5">
                          <span className={`leading-none ${numBadgeStyle}`}>
                            {day.dayNumber}
                          </span>

                          {look.label && (
                            <span className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide ${look.badge}`}>
                              {t(look.label)}
                            </span>
                          )}
                        </div>

                        {/* Minimalist Punch Times & Details */}
                        <div className="flex flex-col gap-0.5 mt-auto pt-1 border-t border-slate-100 dark:border-[#303030] shrink-0">
                          {inFormatted && (
                            <div className="flex items-center justify-between text-[8px] sm:text-[8.5px] leading-tight">
                              <span className="text-[7.5px] font-medium text-slate-400 dark:text-gray-500">{t("In")}</span>
                              <span className="font-mono font-medium text-slate-700 dark:text-gray-200 truncate pl-1">{inFormatted}</span>
                            </div>
                          )}

                          {outFormatted && (
                            <div className="flex items-center justify-between text-[8px] sm:text-[8.5px] leading-tight">
                              <span className="text-[7.5px] font-medium text-slate-400 dark:text-gray-500">{t("Out")}</span>
                              <span className="font-mono font-medium text-slate-700 dark:text-gray-200 truncate pl-1">{outFormatted}</span>
                            </div>
                          )}

                          {!inFormatted && !outFormatted && day.details && day.details !== 'Today' && (
                            <div className={`text-[8px] font-medium truncate ${
                              day.status === 'LEAVE' ? 'text-purple-600 dark:text-purple-400' :
                              day.status === 'HOLIDAY' ? 'text-amber-600 dark:text-amber-400' :
                              day.status === 'ABSENT' ? 'text-rose-600 dark:text-rose-400' :
                              'text-slate-500 dark:text-gray-400'
                            }`} title={day.details}>
                              {day.details}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {selectedDate && (
                <DayDetailsPanel
                  date={selectedDate}
                  day={monthDays.find((d) => d.date === selectedDate)}
                  minDate={joiningDate || undefined}
                  onPick={(next) => {
                    if (!next) return;
                    const [y, m] = next.split('-').map(Number);
                    if (y !== year || m - 1 !== month) setCurrentDate(new Date(y, m - 1, 1));
                    setSelectedDate(next);
                  }}
                  onClose={() => setSelectedDate(null)}
                  onRequestCompOff={(date) => setCompOffRequest({ date })}
                />
              )}
              </div>

            </div>
          </div>,
          document.body
        )}

        {compOffRequest && typeof document !== 'undefined' && (
          <CompOffRequestModal
            date={compOffRequest.date}
            onClose={() => setCompOffRequest(null)}
            onSubmitted={() => setCompOffRefresh((n) => n + 1)}
          />
        )}

        {/* Quick Apply Leave Modal */}
        {isApplyLeaveModalOpen && typeof document !== 'undefined' && createPortal(
          <div data-overlay-dim data-overlay 
            className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsApplyLeaveModalOpen(false);
            }}
          >
            <div data-overlay-panel 
              className="bg-white dark:bg-[#191919] rounded-2xl shadow-2xl border border-gray-200 dark:border-[#303030] max-w-md w-full overflow-hidden ring-1 ring-black/10 animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div data-overlay-header className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 dark:border-[#303030] bg-gray-50/70 dark:bg-[#222222]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">{t("Apply Leave")}</h3>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">{t("Quick 1-click leave application")}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsApplyLeaveModalOpen(false)}
                  className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#222222] transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleApplyLeaveSubmit} className="p-5 space-y-4">
                {/* Available Leave Balances */}
                {balances.length === 0 ? (
                  <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-xl">
                    {t("No leave policy is assigned to you yet. Ask HR to assign one before applying.")}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-[#222222] p-2.5 rounded-xl border border-slate-200/60 dark:border-[#303030] text-center">
                    {balances.map((b) => (
                      <div key={b.id}>
                        <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-gray-500 block">{leaveTypeLabel(b.leaveType)}</span>
                        <span className="text-xs font-extrabold text-cyan-700 dark:text-cyan-400">{formatDays(freeDays(b))} days</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Leave Type */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Leave Type")}</label>
                  <select
                    value={leaveForm.leaveType}
                    onChange={(e) => setLeaveForm(prev => ({ ...prev, leaveType: e.target.value }))}
                    className="w-full text-xs px-3 py-2 border border-gray-200 dark:border-[#303030] rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-600 bg-white dark:bg-[#222222] text-gray-900 dark:text-white"
                  >
                    {balances.map((b) => (
                      <option key={b.id} value={b.leaveType} className="dark:bg-[#222222]">
                        {leaveTypeLabel(b.leaveType)} leave ({formatDays(freeDays(b))} free)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("From Date")}</label>
                    <input
                      type="date"
                      value={leaveForm.fromDate}
                      min={joiningDate || undefined}
                      onChange={(e) => setLeaveForm(prev => ({ ...prev, leaveDate: e.target.value, fromDate: e.target.value }))}
                      required
                      className="w-full text-xs px-3 py-2 border border-gray-200 dark:border-[#303030] rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-600 bg-white dark:bg-[#222222] text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("To Date")}</label>
                    <input
                      type="date"
                      value={leaveForm.toDate}
                      min={leaveForm.fromDate || joiningDate || undefined}
                      onChange={(e) => setLeaveForm(prev => ({ ...prev, toDate: e.target.value }))}
                      required
                      className="w-full text-xs px-3 py-2 border border-gray-200 dark:border-[#303030] rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-600 bg-white dark:bg-[#222222] text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Reason */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Reason / Note")} *</label>
                  <textarea
                    rows={2}
                    required
                    value={leaveForm.reason}
                    onChange={(e) => setLeaveForm(prev => ({ ...prev, reason: e.target.value }))}
                    placeholder={t("Brief reason for your leave request...")}
                    className="w-full text-xs px-3 py-2 border border-gray-200 dark:border-[#303030] rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-600 bg-white dark:bg-[#222222] text-gray-900 dark:text-white"
                  />
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-[#303030]">
                  <button
                    type="button"
                    onClick={() => setIsApplyLeaveModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#222222] rounded-lg transition cursor-pointer"
                  >
                    {t("Cancel")}
                  </button>
                  <SubmitButton
                    disabled={isSubmittingLeave}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg transition disabled:opacity-50 shadow-2xs cursor-pointer"
                  >
                    {isSubmittingLeave && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{t("Submit Request")}</span>
                  </SubmitButton>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      </div>
    </>
  );
};

export default EmployeeSelfServicePage;
