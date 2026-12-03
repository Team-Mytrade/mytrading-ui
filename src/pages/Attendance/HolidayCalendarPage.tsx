import { ADD_BUTTON_COLORS } from "../../components/common/AddButton";
import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  CalendarDays, Plus, Trash2, Eye, Edit, RotateCw, X, Calendar, Copy, Download, Sparkles, Filter, CheckCircle2, XCircle, FileSpreadsheet, Layers
} from 'lucide-react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import { TOOL_BUTTON } from '../Payroll/hrmsUi';
import PageMeta from '../../components/common/PageMeta';
import ReusableTable, { ColumnDef } from '../../components/common/Table';
import TableToolbar from '../../components/common/TableToolbar';
import { ToasterService } from '../../Services/ToasterService';
import { todayIso } from "../../utils/localDate";
import { useAttendanceSetupRights } from "../../access/useAttendanceSetupRights";
import { apiError } from "./attendanceApi";
import { leadingDays, weekdayLabels, liveMonthNames, formatHijri, hijriDay, hijriEnabled } from "../../company/format";
import HijriMonthCaption from "../../components/common/HijriMonthCaption";
import HolidayListView from "./HolidayListView";

import { t } from "../../i18n/i18n";
import SubmitButton from "../../components/common/SubmitButton";
// Base relative API endpoints (routing via Vite dev proxy)
const BASE_CALENDAR_URL = '/v1/api/attendance/holiday-calendars';

// Interfaces based strictly on provided Backend API Specification
export interface HolidayItem {
  id?: number;
  holidayCalendarId?: number;
  holidayDate: string;
  holidayName: string;
  holidayType: string; // e.g. "NATIONAL", "STATE", "FESTIVAL"
  description?: string;
  optionalHoliday?: boolean;
  active?: boolean;
}

export interface HolidayCalendarModel {
  id?: number;
  calendarCode: string;
  calendarName: string;
  description?: string;
  calendarYear: number;
  active?: boolean;
  holidays?: HolidayItem[];
  totalHolidays?: number;
}

const HolidayCalendarPage: React.FC = () => {
  // Everyone may view holidays here (self-service page); changing them needs ATTENDANCE permissions
  // Changing the attendance set-up is for Attendance administrators; everyone else reads it
  const { canCreate, canDelete, canUpdate } = useAttendanceSetupRights();
  // ── States ─────────────────────────────────────────────────────────────
  const [calendars, setCalendars] = useState<HolidayCalendarModel[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Filters
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modals
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState<boolean>(false);
  const [editingCalendar, setEditingCalendar] = useState<HolidayCalendarModel | null>(null);
  
  const [isHolidayManageModalOpen, setIsHolidayManageModalOpen] = useState<boolean>(false);
  const [activeCalendarForHolidays, setActiveCalendarForHolidays] = useState<HolidayCalendarModel | null>(null);
  
  const [viewingCalendarDetails, setViewingCalendarDetails] = useState<HolidayCalendarModel | null>(null);
  const [inspectedHolidays, setInspectedHolidays] = useState<HolidayItem[]>([]);

  // Calendar Master Form State
  const [calendarForm, setCalendarForm] = useState<{
    calendarCode: string;
    calendarName: string;
    description: string;
    calendarYear: number;
    active: boolean;
  }>({
    calendarCode: '',
    calendarName: '',
    description: '',
    calendarYear: new Date().getFullYear(),
    active: true
  });

  // Child Holidays List Form State
  const [holidaysList, setHolidaysList] = useState<HolidayItem[]>([]);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(false);
  const [validateDuplicates, setValidateDuplicates] = useState<boolean>(true);

  // ── API 1: GET ALL CALENDARS ─────────────────────────────────────────────
  // Endpoint: GET /v1/api/attendance/holiday-calendars
  const fetchCalendars = async () => {
    setLoading(true);
    try {
      const res = await axios.get(BASE_CALENDAR_URL);
      if (Array.isArray(res.data)) {
        setCalendars(res.data);
      } else {
        setCalendars([]);
      }
    } catch (err: any) {
      console.error("Failed to load holiday calendars:", err);
      handleApiError(err, "Failed to load holiday calendars.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendars();
  }, []);

  // Filtered Calendars List
  const filteredCalendars = useMemo(() => {
    return calendars.filter(cal => {
      const matchesYear = yearFilter === 'ALL' || String(cal.calendarYear) === yearFilter;
      const matchesStatus = statusFilter === 'ALL' || (statusFilter === 'ACTIVE' ? cal.active !== false : cal.active === false);
      return matchesYear && matchesStatus;
    });
  }, [calendars, yearFilter, statusFilter]);

  // Available Years for filter pills
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    calendars.forEach(c => { if (c.calendarYear) years.add(String(c.calendarYear)); });
    // This year and next are always offered
    years.add(String(new Date().getFullYear()));
    years.add(String(new Date().getFullYear() + 1));
    return Array.from(years).sort().reverse();
  }, [calendars]);

  // ── API Error Handler Helper ────────────────────────────────────────────
  const handleApiError = (err: any, defaultMsg: string) => {
    const backendMsg = err.response?.data?.message || err.response?.data?.error || err.response?.data?.detail;
    if (backendMsg) {
      ToasterService.error(String(backendMsg));
    } else {
      ToasterService.error(defaultMsg);
    }
  };

  // ── Toggle Calendar Active / Inactive State ─────────────────────────────
  const handleToggleCalendarActive = async (cal: HolidayCalendarModel) => {
    if (!cal.id) return;
    const newStatus = !(cal.active !== false);
    try {
      await axios.put(`${BASE_CALENDAR_URL}/${cal.id}`, {
        ...cal,
        active: newStatus
      });
      ToasterService.success(`Calendar '${cal.calendarCode}' set to ${newStatus ? 'Active' : 'Inactive'}!`);
      setCalendars(prev => prev.map(c => c.id === cal.id ? { ...c, active: newStatus } : c));
    } catch (err: any) {
      handleApiError(err, "Failed to update calendar status.");
    }
  };

  // ── One-Click Duplicate Calendar for Next Year ────────────────────────────
  const handleDuplicateCalendar = async (cal: HolidayCalendarModel) => {
    if (!cal.id) return;
    const nextYear = (cal.calendarYear || new Date().getFullYear()) + 1;
    const codeBase = cal.calendarCode.includes('_') ? cal.calendarCode.substring(0, cal.calendarCode.lastIndexOf('_')) : cal.calendarCode;
    const newCode = `${codeBase}_${nextYear}`;

    try {
      setIsSubmitting(true);
      // 1. Fetch child holidays of existing calendar
      let childHolidays: HolidayItem[] = [];
      try {
        const holRes = await axios.get(`${BASE_CALENDAR_URL}/${cal.id}/holidays`);
        if (Array.isArray(holRes.data)) childHolidays = holRes.data;
      } catch (e) {}

      // 2. Create new calendar for next year
      const createPayload = {
        calendarCode: newCode,
        calendarName: `${cal.calendarName.replace(String(cal.calendarYear), '')} ${nextYear}`.trim(),
        description: cal.description || "Holidays",
        calendarYear: nextYear,
        active: true
      };

      const res = await axios.post(BASE_CALENDAR_URL, createPayload);
      const newCal = res.data;

      // 3. Post holidays for new calendar if available
      if (newCal?.id && childHolidays.length > 0) {
        const clonedHolidays = childHolidays.map(h => {
          const origDate = new Date(h.holidayDate);
          const newDateStr = !isNaN(origDate.getTime()) 
            ? `${nextYear}-${String(origDate.getMonth() + 1).padStart(2, '0')}-${String(origDate.getDate()).padStart(2, '0')}`
            : `${nextYear}-01-01`;
          return {
            holidayCalendarId: newCal.id,
            holidayDate: newDateStr,
            holidayName: h.holidayName,
            holidayType: h.holidayType || "NATIONAL",
            optionalHoliday: Boolean(h.optionalHoliday),
            description: h.description || "Holiday",
            active: true
          };
        });

        await axios.post(`${BASE_CALENDAR_URL}/${newCal.id}/holidays`, {
          replaceExisting: true,
          validateDuplicates: false,
          holidays: clonedHolidays
        });
      }

      ToasterService.success(`Calendar copied to ${nextYear} as '${newCode}'. Check the dates: festivals fall on different days each year.`);
      fetchCalendars();
    } catch (err: any) {
      handleApiError(err, "Failed to duplicate calendar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Export Noticeboard CSV File ──────────────────────────────────────────
  const handleExportCSV = () => {
    if (calendars.length === 0) return ToasterService.error("No holiday calendars available to export.");
    
    let csv = "Calendar Code,Calendar Name,Year,Status,Description\n";
    calendars.forEach(c => {
      csv += `"${c.calendarCode}","${c.calendarName}",${c.calendarYear},"${c.active !== false ? 'Active' : 'Inactive'}","${c.description || ''}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Holiday_Calendars_Noticeboard_${todayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    ToasterService.success("Holiday Noticeboard exported to CSV!");
  };

  // ── API 2 & 3: CREATE / UPDATE CALENDAR MASTER ──────────────────────────
  const handleCalendarSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!calendarForm.calendarCode.trim() || !calendarForm.calendarName.trim()) {
      ToasterService.error("Calendar Code and Name are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingCalendar?.id) {
        const updatePayload = {
          id: editingCalendar.id,
          calendarCode: calendarForm.calendarCode.trim(),
          calendarName: calendarForm.calendarName.trim(),
          description: calendarForm.description || "Holidays",
          calendarYear: Number(calendarForm.calendarYear) || new Date().getFullYear(),
          active: Boolean(calendarForm.active)
        };

        await axios.put(`${BASE_CALENDAR_URL}/${editingCalendar.id}`, updatePayload);
        ToasterService.success("Holiday Calendar updated successfully!");
      } else {
        const createPayload = {
          calendarCode: calendarForm.calendarCode.trim(),
          calendarName: calendarForm.calendarName.trim(),
          description: calendarForm.description || "Holidays",
          calendarYear: Number(calendarForm.calendarYear) || new Date().getFullYear(),
          active: Boolean(calendarForm.active)
        };

        await axios.post(BASE_CALENDAR_URL, createPayload);
        ToasterService.success("Holiday Calendar created successfully!");
      }

      setIsCalendarModalOpen(false);
      resetCalendarForm();
      fetchCalendars();
    } catch (err: any) {
      handleApiError(err, "Failed to save holiday calendar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── API 4: GET BY CALENDAR ID & INSPECT HOLIDAYS ─────────────────────────
  const handleInspectCalendar = async (cal: HolidayCalendarModel) => {
    if (!cal.id) return;
    setViewingCalendarDetails(cal);
    setInspectedHolidays([]);

    try {
      const res = await axios.get(`${BASE_CALENDAR_URL}/${cal.id}/holidays`);
      if (Array.isArray(res.data)) {
        setInspectedHolidays(res.data);
      }
    } catch (err: any) {
      setInspectedHolidays(cal.holidays || []);
    }
  };

  // ── Auto-load holidays helper ──────────────────────────────────────────
  const loadHolidaysForSelectedCalendar = async (calId: number) => {
    const cal = calendars.find(c => c.id === calId);
    if (cal) setActiveCalendarForHolidays(cal);

    try {
      const res = await axios.get(`${BASE_CALENDAR_URL}/${calId}/holidays`);
      if (Array.isArray(res.data)) {
        setHolidaysList(res.data);
      } else {
        setHolidaysList(cal?.holidays || []);
      }
    } catch (e) {
      setHolidaysList(cal?.holidays || []);
    }
  };

  // ── API 5: GET ALL HOLIDAYS BY CALENDAR ID ──────────────────────────────
  const openManageHolidaysModal = async (cal: HolidayCalendarModel) => {
    if (!cal.id) return;
    setActiveCalendarForHolidays(cal);
    setLoading(true);
    setReplaceExisting(true);

    try {
      const res = await axios.get(`${BASE_CALENDAR_URL}/${cal.id}/holidays`);
      if (Array.isArray(res.data)) {
        setHolidaysList(res.data);
      } else {
        setHolidaysList([]);
      }
    } catch (err: any) {
      console.warn("Failed to load holidays for calendar:", err);
      setHolidaysList(cal.holidays || []);
    } finally {
      setLoading(false);
      setIsHolidayManageModalOpen(true);
    }
  };

  // ── API 6: BULK HOLIDAYS CREATE ─────────────────────────────────────────
  // Every holiday row needs its name and date before the list can be saved
  const holidaysIncomplete = holidaysList.length === 0 || holidaysList.some((h) => !h.holidayName.trim() || !h.holidayDate);

  const handleBulkCreateHolidays = async () => {
    if (!activeCalendarForHolidays?.id) return;

    const validHolidays = holidaysList.filter(h => h.holidayName.trim() && h.holidayDate);
    if (validHolidays.length === 0) {
      ToasterService.error("Please add at least one valid holiday date and name.");
      return;
    }

    setIsSubmitting(true);
    try {
      const existingItems = validHolidays.filter(h => h.id);
      const newItems = validHolidays.filter(h => !h.id);
      const failures: string[] = [];

      for (const hItem of existingItems) {
        try {
          const putPayload = {
            id: hItem.id,
            holidayCalendarId: activeCalendarForHolidays.id,
            holidayDate: hItem.holidayDate,
            holidayName: hItem.holidayName.trim(),
            holidayType: hItem.holidayType || "NATIONAL",
            description: hItem.description || "Holiday for celebration",
            optionalHoliday: Boolean(hItem.optionalHoliday),
            active: hItem.active !== false
          };
          await axios.put(
            `${BASE_CALENDAR_URL}/${activeCalendarForHolidays.id}/holidays/${hItem.id}`,
            putPayload
          );
        } catch (putErr: any) {
          failures.push(`${hItem.holidayName}: ${apiError(putErr, 'not saved')}`);
        }
      }

      if (newItems.length > 0) {
        const bulkPayload = {
          replaceExisting: Boolean(replaceExisting),
          validateDuplicates: false,
          holidays: newItems.map(h => ({
            holidayCalendarId: activeCalendarForHolidays.id,
            holidayDate: h.holidayDate,
            holidayName: h.holidayName.trim(),
            holidayType: h.holidayType || "NATIONAL",
            optionalHoliday: Boolean(h.optionalHoliday),
            description: h.description || "N/A",
            active: h.active !== false
          }))
        };

        await axios.post(`${BASE_CALENDAR_URL}/${activeCalendarForHolidays.id}/holidays`, bulkPayload);
      }

      if (failures.length) {
        failures.forEach((f) => ToasterService.error(f));
      } else {
        ToasterService.success("Holidays saved.");
        setIsHolidayManageModalOpen(false);
      }
      fetchCalendars();
    } catch (err: any) {
      handleApiError(err, "Failed to save holidays.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Single Holiday Item
  const handleDeleteSingleHoliday = async (idx: number, hItem: HolidayItem) => {
    if (activeCalendarForHolidays?.id && hItem.id) {
      try {
        await axios.delete(`${BASE_CALENDAR_URL}/${activeCalendarForHolidays.id}/holidays/${hItem.id}`);
        ToasterService.success(`${hItem.holidayName} removed.`);
      } catch (e) {
        ToasterService.error(apiError(e, "Could not remove the holiday."));
        return;
      }
    }
    removeHolidayRow(idx);
  };

  // ── API 8: DELETE CALENDAR ──────────────────────────────────────────────
  const handleDeleteCalendar = async (cal: HolidayCalendarModel) => {
    if (!cal.id) return;
    try {
      await axios.delete(`${BASE_CALENDAR_URL}/${cal.id}`);
      ToasterService.success(`Calendar '${cal.calendarCode}' deleted successfully!`);
      fetchCalendars();
    } catch (err: any) {
      handleApiError(err, "Failed to delete calendar. Make sure child holidays are removed first.");
    }
  };

  // ── Form Helpers ───────────────────────────────────────────────────────
  const openCreateCalendarModal = () => {
    setEditingCalendar(null);
    setCalendarForm({
      calendarCode: '',
      calendarName: '',
      description: '',
      calendarYear: new Date().getFullYear(),
      active: true
    });
    setIsCalendarModalOpen(true);
  };

  const openEditCalendarModal = (cal: HolidayCalendarModel) => {
    setEditingCalendar(cal);
    setCalendarForm({
      calendarCode: cal.calendarCode,
      calendarName: cal.calendarName,
      description: cal.description || '',
      calendarYear: cal.calendarYear,
      active: cal.active !== false
    });
    setIsCalendarModalOpen(true);
  };

  const resetCalendarForm = () => {
    setCalendarForm({
      calendarCode: '',
      calendarName: '',
      description: '',
      calendarYear: new Date().getFullYear(),
      active: true
    });
    setEditingCalendar(null);
  };

  const addHolidayRow = () => {
    setHolidaysList(prev => [
      ...prev,
      {
        holidayDate: selectedDateStr || todayIso(),
        holidayName: '',
        holidayType: 'NATIONAL',
        optionalHoliday: false,
        description: 'N/A',
        active: true
      }
    ]);
  };

  const removeHolidayRow = (idx: number) => {
    setHolidaysList(prev => prev.filter((_, i) => i !== idx));
  };

  const handleHolidayFieldChange = (idx: number, field: keyof HolidayItem, value: any) => {
    setHolidaysList(prev => {
      const updated = [...prev];
      (updated[idx] as any)[field] = value;
      return updated;
    });
  };

  // ── Table Column Definitions ───────────────────────────────────────────
  const columns: ColumnDef<HolidayCalendarModel>[] = [
    {
      key: 'calendarCode',
      label: 'Calendar Code',
      sortable: true,
      render: (row) => (
        <span className="font-mono font-bold text-xs text-cyan-700 dark:text-cyan-400 bg-cyan-50/80 dark:bg-transparent px-2.5 py-1 rounded border border-cyan-200/70 dark:border-transparent whitespace-nowrap">
          {row.calendarCode}
        </span>
      )
    },
    {
      key: 'calendarName',
      label: 'Calendar Name',
      sortable: true,
      render: (row) => (
        <div>
          <span className="font-bold text-xs text-gray-900 dark:text-white block">{row.calendarName}</span>
          <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono">{t("Year:")} {row.calendarYear}</span>
        </div>
      )
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => (
        <span className="text-xs text-gray-600 dark:text-gray-300 truncate max-w-xs block">
          {row.description || 'Holidays'}
        </span>
      )
    },
    {
      key: 'active',
      label: 'Status',
      sortable: true,
      render: (row) => (
        <button
          type="button"
          onClick={() => handleToggleCalendarActive(row)}
          disabled={!canUpdate}
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all shadow-2xs disabled:pointer-events-none ${
            row.active !== false 
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-transparent dark:text-gray-300 dark:border-transparent hover:bg-emerald-100 dark:hover:bg-[#222222]' 
              : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-transparent dark:text-gray-400 dark:border-transparent hover:bg-rose-100 dark:hover:bg-[#222222]'
          }`}
          title={canUpdate ? "Click to toggle Active / Inactive" : undefined}
        >
          {t(row.active !== false ? 'Active' : 'Inactive')}
        </button>
      )
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => handleInspectCalendar(row)}
            className="p-1.5 bg-gray-50 dark:bg-[#222222] hover:bg-gray-100 dark:hover:bg-[#2a2a2a] border border-gray-200 dark:!border-transparent rounded-lg text-gray-600 dark:text-gray-300 transition-colors cursor-pointer"
            title={t("Inspect Calendar & Holiday List")}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canUpdate && (<button
            type="button"
            onClick={() => openManageHolidaysModal(row)}
            className="p-1.5 bg-indigo-50 dark:bg-[#222222] hover:bg-indigo-100 dark:hover:bg-[#2a2a2a] border border-indigo-200 dark:!border-transparent rounded-lg text-indigo-700 dark:text-indigo-400 transition-colors cursor-pointer"
            title={t("Manage Holidays List")}
          >
            <CalendarDays className="w-3.5 h-3.5" />
          </button>)}
          {canCreate && (<button
            type="button"
            onClick={() => handleDuplicateCalendar(row)}
            className="p-1.5 bg-amber-50 dark:bg-[#222222] hover:bg-amber-100 dark:hover:bg-[#2a2a2a] border border-amber-200 dark:!border-transparent rounded-lg text-amber-700 dark:text-amber-400 transition-colors cursor-pointer"
            title={t("Duplicate Calendar for Next Year")}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>)}
          {canUpdate && (<button
            type="button"
            onClick={() => openEditCalendarModal(row)}
            className="p-1.5 bg-cyan-50 dark:bg-[#222222] hover:bg-cyan-100 dark:hover:bg-[#2a2a2a] border border-cyan-200 dark:!border-transparent rounded-lg text-cyan-700 dark:text-cyan-400 transition-colors cursor-pointer"
            title={t("Edit Calendar Master")}
          >
            <Edit className="w-3.5 h-3.5" />
          </button>)}
          {canDelete && (<button
            type="button"
            onClick={() => handleDeleteCalendar(row)}
            className="p-1.5 bg-rose-50 dark:bg-[#222222] hover:bg-rose-100 dark:hover:bg-[#2a2a2a] border border-rose-200 dark:!border-transparent rounded-lg text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
            title={t("Delete Calendar")}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>)}
        </div>
      )
    }
  ];

  // Selected Date & Mini Calendar Month State
  const [miniCalendarDate, setMiniCalendarDate] = useState<Date>(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); }); // opens on the current month
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => todayIso());
  const [selectedCalendarCodeId, setSelectedCalendarCodeId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'manager' | 'table'>('manager');

  // Sync selectedCalendarCodeId when calendars load & auto-fetch holidays
  useEffect(() => {
    if (calendars.length > 0 && !selectedCalendarCodeId) {
      const firstId = calendars[0].id || null;
      setSelectedCalendarCodeId(firstId);
      if (firstId) loadHolidaysForSelectedCalendar(firstId);
    }
  }, [calendars]);

  // Selected calendar details for manager tab
  const activeSelectedCalendar = useMemo(() => {
    return calendars.find(c => c.id === selectedCalendarCodeId) || calendars[0] || null;
  }, [calendars, selectedCalendarCodeId]);

  // Mini Calendar Month Navigation
  const handlePrevMonth = () => {
    setMiniCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setMiniCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // Render Mini Calendar Cells
  const renderMiniCalendar = () => {
    const year = miniCalendarDate.getFullYear();
    const month = miniCalendarDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = leadingDays(year, month);
    const prevMonthDays = new Date(year, month, 0).getDate();

    const cells = [];

    // Prev Month Padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      cells.push(
        <div key={`prev-${i}`} className="flex items-center justify-center py-0.5">
          <span className="text-[9px] text-gray-300 font-mono">{prevMonthDays - i}</span>
        </div>
      );
    }

    // Current Month Days (with the Hijri day under each when the company shows Hijri dates)
    const todayStr = todayIso();
    const showHijri = hijriEnabled();
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;
      const isSelected = dateStr === selectedDateStr;

      // Check if day has holidays
      const dayHolidays = holidaysList.filter(h => h.holidayDate === dateStr);
      const hasNational = dayHolidays.some(h => (h.holidayType || '').toUpperCase() === 'NATIONAL');
      const hasFestival = dayHolidays.some(h => (h.holidayType || '').toUpperCase() === 'FESTIVAL');

      cells.push(
        <div key={`curr-${day}`} className="flex flex-col items-center justify-center py-0.5 relative">
          <button
            type="button"
            onClick={() => setSelectedDateStr(dateStr)}
            className={`w-6.5 h-6.5 rounded-md text-[11px] font-bold transition-all flex items-center justify-center relative ${
              isSelected
                ? 'bg-cyan-600 dark:bg-cyan-500 text-white shadow-xs'
                : isToday
                ? 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800 font-extrabold'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#222222]'
            }`}
          >
            {day}
            {(hasNational || hasFestival) && !isSelected && (
              <span className={`w-1 h-1 rounded-full absolute bottom-0.5 ${hasNational ? 'bg-rose-500' : 'bg-amber-500'}`} />
            )}
          </button>
          {showHijri && <span className="text-[8px] leading-none text-gray-400 dark:text-gray-500">{hijriDay(year, month, day)}</span>}
        </div>
      );
    }

    // Next Month Fill
    const totalCells = Math.ceil((daysInMonth + firstDayIndex) / 7) * 7;
    for (let i = 1; i <= totalCells - (daysInMonth + firstDayIndex); i++) {
      cells.push(
        <div key={`next-${i}`} className="flex items-center justify-center py-0.5">
          <span className="text-[9px] text-gray-300 dark:text-gray-600 font-mono">{i}</span>
        </div>
      );
    }

    return cells;
  };

  const monthNames = liveMonthNames("long");

  return (
    <>
      <PageMeta
        title={t("Holiday Calendar Master")}
        description="Configure company and regional holiday schedules"
      />
      <PageBreadcrumb
        pageTitle="Holiday Calendar Master"
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setActiveTab(activeTab === 'table' ? 'manager' : 'table')} className={TOOL_BUTTON}>
              <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              {activeTab === 'table' ? t('Split Calendar View') : `${t("Master Records")} (${calendars.length})`}
            </button>
            {canCreate && (
              <button type="button" onClick={openCreateCalendarModal} className={`inline-flex h-7 items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-all ${ADD_BUTTON_COLORS}`}>
                <Plus className="w-3.5 h-3.5" />
                {t("Create Calendar")}
              </button>
            )}
          </div>
        }
      />

      <div className="w-full max-w-6xl mx-auto pb-2 animate-in fade-in duration-200 space-y-2.5 px-2 sm:px-4">

        {/* ── MODE 1: SPLIT CALENDAR & MANAGER VIEW ────────────────────── */}
        {activeTab === 'manager' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
            
            {/* LEFT COLUMN: Mini Calendar Widget */}
            <div className="lg:col-span-5 bg-white dark:bg-[#191919] rounded-xl shadow-2xs border border-gray-200/80 dark:!border-transparent p-3 flex flex-col justify-between min-h-[330px]">
              <div>
                {/* Month Header */}
                <div className="flex items-center justify-between mb-1.5 border-b border-gray-100 dark:!border-transparent pb-1.5">
                  <button 
                    type="button" 
                    onClick={handlePrevMonth}
                    className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-[#222222] text-gray-600 dark:text-gray-400 transition-colors font-bold text-xs cursor-pointer"
                  >
                    &lt;
                  </button>
                  <div className="text-center">
                    <h3 className="text-[11px] font-bold text-gray-900 dark:text-white uppercase tracking-wider">
                      {monthNames[miniCalendarDate.getMonth()]} {miniCalendarDate.getFullYear()}<HijriMonthCaption year={miniCalendarDate.getFullYear()} month={miniCalendarDate.getMonth()} />
                    </h3>
                    <span className="text-[9.5px] text-gray-400 dark:text-gray-500 font-mono">{t("Select date to inspect")}</span>
                  </div>
                  <button 
                    type="button" 
                    onClick={handleNextMonth}
                    className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-[#222222] text-gray-600 dark:text-gray-400 transition-colors font-bold text-xs cursor-pointer"
                  >
                    &gt;
                  </button>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 gap-1 text-center text-[9.5px] font-bold text-gray-400 dark:text-gray-500 mb-1">
                  {weekdayLabels("min").map((d) => <span key={d}>{d}</span>)}
                </div>

                {/* Days Matrix */}
                <div className="grid grid-cols-7 gap-1 max-w-xs mx-auto lg:max-w-none">
                  {renderMiniCalendar()}
                </div>
              </div>

              {/* Bottom Legend & Selected Date Holiday Inspector */}
              <div className="mt-2 pt-2 border-t border-gray-100 dark:!border-transparent space-y-2">
                <div className="flex items-center justify-between text-[9.5px] text-gray-500 dark:text-gray-400 font-medium">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-600 dark:bg-cyan-500" /> {t("Selected")}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> {t("National")}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> {t("Festival")}
                  </span>
                </div>

                {/* Selected Date Preview - Clean Minimal Pill */}
                <div className="bg-gray-50/80 dark:bg-[#222222] p-2 rounded-lg border border-gray-200/80 dark:!border-transparent flex items-center justify-between">
                  <div>
                    <span className="text-[9px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider block">{t("Selected Date")}</span>
                    <span className="text-xs font-mono font-bold text-gray-900 dark:text-white">{selectedDateStr}</span>
                    {hijriEnabled() && <span className="block text-[10px] text-gray-500 dark:text-gray-400">{formatHijri(selectedDateStr)}</span>}
                  </div>
                  <span className="text-[9.5px] font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-[#191919] px-2.5 py-0.5 rounded-full border border-gray-200 dark:!border-transparent">
                    {holidaysList.filter(h => h.holidayDate === selectedDateStr).length} Holidays
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Quick Holiday Master & Manager */}
            <div className="lg:col-span-7 bg-white dark:bg-[#191919] rounded-xl shadow-2xs border border-gray-200/80 dark:!border-transparent p-3.5 space-y-3">
              
              {/* Select Calendar Dropdown */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1">{t("Select Holiday Calendar Master *")}</label>
                <select
                  value={selectedCalendarCodeId || ''}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setSelectedCalendarCodeId(id);
                    if (id) loadHolidaysForSelectedCalendar(id);
                  }}
                  className="w-full py-1.5 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:!border-transparent rounded-lg text-xs font-bold text-gray-800 dark:text-gray-200 focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
                >
                  {calendars.map(cal => (
                    <option key={cal.id} value={cal.id} className="dark:bg-[#222222] dark:text-white">
                      {cal.calendarName} ({cal.calendarCode}) — Year {cal.calendarYear}
                    </option>
                  ))}
                </select>
              </div>

              {/* Active Calendar Details Card */}
              {activeSelectedCalendar && (
                <div className="p-2.5 px-3 bg-gray-50/70 dark:bg-[#222222] rounded-xl border border-gray-200/80 dark:!border-transparent space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-400 bg-cyan-50 dark:bg-transparent px-1.5 py-0.2 rounded border border-cyan-200 dark:border-transparent">
                        {activeSelectedCalendar.calendarCode}
                      </span>
                      <h4 className="text-xs font-bold text-gray-900 dark:text-white">{activeSelectedCalendar.calendarName}</h4>
                    </div>
                    {canUpdate && (
                      <button
                        type="button"
                        onClick={() => openManageHolidaysModal(activeSelectedCalendar)}
                        className="px-2 py-0.5 bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white rounded text-[10px] font-bold shadow-2xs flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Edit className="w-2.5 h-2.5" /> {t("Edit Holidays")}
                      </button>
                    )}
                  </div>

                  <p className="text-[10px] text-gray-500 dark:text-gray-400">{activeSelectedCalendar.description || 'Holidays schedule for employees'}</p>
                </div>
              )}

              {/* Holidays List Preview & Quick Add */}
              <div className="space-y-2 pt-1 border-t border-gray-100 dark:!border-transparent">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wider">
                      {t("Holidays Schedule")} ({holidaysList.length})
                    </h4>
                    {selectedDateStr && (
                      <span className="px-2 py-0.5 bg-gray-100 dark:bg-[#222222] text-gray-700 dark:text-gray-300 border border-gray-200 dark:!border-transparent rounded text-[10px] font-mono font-bold">
                        {t("Selected:")} {selectedDateStr}
                      </span>
                    )}
                  </div>

                  {holidaysList.length > 0 && canUpdate && (
                    <button
                      type="button"
                      onClick={addHolidayRow}
                      className="px-2.5 py-1 bg-cyan-50 hover:bg-cyan-100 dark:bg-[#222222] dark:hover:bg-[#2a2a2a] text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:!border-transparent rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> {t("Add Holiday for")} {selectedDateStr || 'Today'}
                    </button>
                  )}
                </div>

                <div className="max-h-52 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
                  {holidaysList.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-gray-500 dark:text-gray-400 italic bg-gray-50/60 dark:bg-[#222222] rounded-xl border border-dashed border-gray-200 dark:!border-transparent space-y-2">
                      <p>{t("No holidays configured for this calendar on")} <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{selectedDateStr}</span>.</p>
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={addHolidayRow}
                          className="px-3 py-1 bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> {t("Create Holiday on")} {selectedDateStr}
                        </button>
                      )}
                    </div>
                  ) : (
                    holidaysList.map((h, idx) => {
                      const isMatchSelected = h.holidayDate === selectedDateStr;

                      return (
                        <div 
                          key={idx} 
                          onClick={() => {
                            if (h.holidayDate) {
                              setSelectedDateStr(h.holidayDate);
                              const d = new Date(h.holidayDate);
                              if (!isNaN(d.getTime())) setMiniCalendarDate(d);
                            }
                          }}
                          className={`p-2.5 rounded-xl border transition-all space-y-2 cursor-pointer ${
                            isMatchSelected 
                              ? 'bg-cyan-50/50 dark:bg-[#222222] border-cyan-300 dark:!border-transparent ring-1 ring-cyan-400/20 shadow-2xs' 
                              : 'bg-gray-50/70 dark:bg-[#222222] border-gray-200 dark:!border-transparent hover:border-gray-300 dark:hover:bg-[#262626]'
                          }`}
                        >
                          {/* Row 1: Name + Date */}
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={h.holidayName}
                              onChange={(e) => handleHolidayFieldChange(idx, 'holidayName', e.target.value)}
                              placeholder={t("Holiday Name (e.g. Independence Day)")}
                              className="flex-1 h-9 px-3 bg-white dark:bg-[#191919] border border-gray-300 dark:!border-transparent rounded-lg text-xs font-semibold text-gray-800 dark:text-gray-100 focus:ring-1 focus:ring-cyan-500 outline-none min-w-0"
                            />
                            <div className="w-36 sm:w-44 h-9 relative flex items-center shrink-0">
                              <input
                                type="date"
                                value={h.holidayDate}
                                onClick={(e) => {
                                  try {
                                    e.currentTarget.showPicker();
                                  } catch {}
                                }}
                                onChange={(e) => {
                                  handleHolidayFieldChange(idx, 'holidayDate', e.target.value);
                                  if (e.target.value) {
                                    setSelectedDateStr(e.target.value);
                                    const d = new Date(e.target.value);
                                    if (!isNaN(d.getTime())) setMiniCalendarDate(d);
                                  }
                                }}
                                className="w-full h-9 pl-3 pr-8 bg-white dark:bg-[#191919] border border-gray-300 dark:!border-transparent rounded-lg text-xs font-mono text-gray-800 dark:text-gray-100 focus:ring-1 focus:ring-cyan-500 cursor-pointer outline-none"
                              />
                              <Calendar className="w-4 h-4 text-gray-400 absolute right-2.5 pointer-events-none" />
                            </div>
                          </div>
                          {/* Row 2: Type + Delete */}
                          <div className="flex items-center gap-2">
                            <select
                              value={h.holidayType}
                              onChange={(e) => handleHolidayFieldChange(idx, 'holidayType', e.target.value)}
                              className="flex-1 h-9 pl-2.5 pr-8 bg-white dark:bg-[#191919] border border-gray-300 dark:!border-transparent rounded-lg text-xs font-bold text-gray-800 dark:text-gray-100 cursor-pointer outline-none focus:ring-1 focus:ring-cyan-500"
                            >
                              <option value="NATIONAL">{t("NATIONAL")}</option>
                              <option value="STATE">{t("STATE")}</option>
                              <option value="FESTIVAL">{t("FESTIVAL")}</option>
                            </select>
                            {canDelete && (<button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSingleHoliday(idx, h);
                              }}
                              className="h-9 w-9 flex items-center justify-center text-rose-500 hover:text-rose-700 bg-white dark:bg-[#191919] hover:bg-rose-50 dark:hover:bg-[#2a2a2a] border border-gray-300 dark:!border-transparent rounded-lg shrink-0 transition-colors shadow-2xs cursor-pointer"
                              title={t("Delete Holiday")}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>)}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {holidaysList.length > 0 && canUpdate && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleBulkCreateHolidays}
                      disabled={isSubmitting || holidaysIncomplete}
                      title={holidaysIncomplete ? t("Fill in the required fields (*) first") : undefined}
                      className="disabled:cursor-not-allowed px-4 py-1.5 bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-600 dark:hover:bg-cyan-500 text-white text-xs font-bold rounded-lg shadow-2xs disabled:opacity-70 transition-colors cursor-pointer"
                    >
                      {t(isSubmitting ? "Saving..." : "Save Holidays Schedule")}
                    </button>
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

        {/* ── MODE 2: FULL WIDTH MASTER RECORDS TABLE ──────────────────── */}
        {activeTab === 'table' && (
          <div className="space-y-3">
            {/* Master Table - Full 100% Width */}
            <div className="bg-white dark:bg-[#191919] rounded-xl shadow-2xs border border-gray-200/80 dark:!border-transparent p-4">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:!border-transparent mb-3">
                <div>
                  <h3 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider">{t("Holiday Calendar Master")}</h3>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">{t("All configured holiday calendars")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <TableToolbar onRefresh={fetchCalendars} />
                </div>
              </div>
              <ReusableTable
                className="dark:border-transparent [&_.common-data-table]:dark:!border-transparent"
                data={filteredCalendars}
                columns={columns}
                loading={loading}
                pageSize={10}
                defaultSortKey="calendarName"
                defaultSortOrder="asc"
              />
            </div>
          </div>
        )}

      </div>

      {/* ── MODAL 1: CREATE / EDIT CALENDAR MASTER ───────────────────────── */}
      {isCalendarModalOpen && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-2xl max-w-lg w-full p-4 sm:p-5 shadow-2xl border border-gray-100 dark:!border-transparent space-y-4 my-4 sm:my-0 max-h-[90vh] overflow-y-auto">
            <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:!border-transparent">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">
                  {t(editingCalendar ? 'Edit Holiday Calendar' : 'Create Holiday Calendar')}
                </h3>
              </div>
              <button type="button" onClick={() => setIsCalendarModalOpen(false)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCalendarSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Calendar Code *")}</label>
                <input
                  type="text"
                  value={calendarForm.calendarCode}
                  onChange={(e) => setCalendarForm(p => ({ ...p, calendarCode: e.target.value }))}
                  className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:!border-transparent rounded-lg text-xs font-bold font-mono text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none"
                  placeholder={t("e.g. IND_Hyd_2026")}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Calendar Name *")}</label>
                <input
                  type="text"
                  value={calendarForm.calendarName}
                  onChange={(e) => setCalendarForm(p => ({ ...p, calendarName: e.target.value }))}
                  className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:!border-transparent rounded-lg text-xs font-semibold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none"
                  placeholder={t("e.g. IND_TS_HYD_2026_Holday_Calendar")}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Calendar Year *")}</label>
                  <input
                    type="number"
                    value={calendarForm.calendarYear}
                    onChange={(e) => setCalendarForm(p => ({ ...p, calendarYear: Number(e.target.value) }))}
                    className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:!border-transparent rounded-lg text-xs font-mono font-bold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Status")}</label>
                  <select
                    value={calendarForm.active ? "true" : "false"}
                    onChange={(e) => setCalendarForm(p => ({ ...p, active: e.target.value === "true" }))}
                    className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:!border-transparent rounded-lg text-xs font-semibold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
                  >
                    <option value="true">{t("Active")}</option>
                    <option value="false">{t("Inactive")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Description")}</label>
                <textarea
                  rows={2}
                  value={calendarForm.description}
                  onChange={(e) => setCalendarForm(p => ({ ...p, description: e.target.value }))}
                  className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:!border-transparent rounded-lg text-xs text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none resize-none"
                  placeholder={t("Holidays")}
                />
              </div>

              <div className="pt-3 border-t border-gray-100 dark:!border-transparent flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCalendarModalOpen(false)}
                  className="px-4 py-2 border border-gray-200 dark:!border-transparent rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  {t("Cancel")}
                </button>
                <SubmitButton
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold disabled:opacity-70 transition-colors cursor-pointer"
                >
                  {t(isSubmitting ? "Saving..." : "Save Calendar")}
                </SubmitButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: MANAGE HOLIDAYS FOR CALENDAR ─────────────────────────── */}
      {isHolidayManageModalOpen && activeCalendarForHolidays && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-2xl max-w-3xl w-full p-4 sm:p-5 shadow-2xl border border-gray-100 dark:!border-transparent space-y-4 my-4 sm:my-0 max-h-[90vh] overflow-y-auto">
            <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:!border-transparent">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">
                  {t("Manage Holidays:")} {activeCalendarForHolidays.calendarName}
                </h3>
                <p className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">{t("Calendar ID:")} {activeCalendarForHolidays.id}</p>
              </div>
              <button type="button" onClick={() => setIsHolidayManageModalOpen(false)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bulk Options Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 dark:bg-[#222222] p-3 rounded-xl border border-gray-200/80 dark:!border-transparent">
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="rounded text-cyan-600 dark:bg-gray-900"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{t("Replace Existing")}</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={validateDuplicates}
                    onChange={(e) => setValidateDuplicates(e.target.checked)}
                    className="rounded text-cyan-600 dark:bg-gray-900"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{t("Validate Duplicates")}</span>
                </label>
              </div>

              <button
                type="button"
                onClick={addHolidayRow}
                className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t("Add Holiday Row")}
              </button>
            </div>

            {/* Holidays Editable Rows */}
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {holidaysList.length === 0 ? (
                <div className="text-center py-6 text-xs text-gray-400">
                  No holidays added yet. Click "+ Add Holiday Row" to begin.
                </div>
              ) : (
                holidaysList.map((h, idx) => (
                  <div key={idx} className="p-2.5 bg-gray-50 dark:bg-[#222222] rounded-xl border border-gray-200 dark:!border-transparent space-y-2">
                    {/* Row 1: Name + Date */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={h.holidayName}
                        onChange={(e) => handleHolidayFieldChange(idx, 'holidayName', e.target.value)}
                        placeholder={t("Holiday Name (e.g. New Year)")}
                        className="flex-1 h-9 px-3 bg-white dark:bg-[#191919] border border-gray-300 dark:!border-transparent rounded-lg text-xs font-semibold text-gray-800 dark:text-gray-100 focus:ring-1 focus:ring-cyan-500 outline-none min-w-0"
                        required
                      />
                      <div className="w-36 sm:w-44 h-9 relative flex items-center shrink-0">
                        <input
                          type="date"
                          value={h.holidayDate}
                          onClick={(e) => {
                            try {
                              e.currentTarget.showPicker();
                            } catch {}
                          }}
                          onChange={(e) => handleHolidayFieldChange(idx, 'holidayDate', e.target.value)}
                          className="w-full h-9 pl-3 pr-8 bg-white dark:bg-[#191919] border border-gray-300 dark:!border-transparent rounded-lg text-xs font-mono text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                          required
                        />
                        <Calendar className="w-4 h-4 text-gray-400 absolute right-2.5 pointer-events-none" />
                      </div>
                    </div>
                    {/* Row 2: Type + Delete */}
                    <div className="flex items-center gap-2">
                      <select
                        value={h.holidayType}
                        onChange={(e) => handleHolidayFieldChange(idx, 'holidayType', e.target.value)}
                        className="flex-1 h-9 pl-2.5 pr-8 bg-white dark:bg-[#191919] border border-gray-300 dark:!border-transparent rounded-lg text-xs font-bold text-gray-800 dark:text-gray-100 cursor-pointer outline-none focus:ring-1 focus:ring-cyan-500"
                      >
                        <option value="NATIONAL">{t("NATIONAL")}</option>
                        <option value="STATE">{t("STATE")}</option>
                        <option value="FESTIVAL">{t("FESTIVAL")}</option>
                      </select>
                      {canDelete && (<button
                        type="button"
                        onClick={() => handleDeleteSingleHoliday(idx, h)}
                        className="h-9 w-9 flex items-center justify-center text-rose-500 hover:text-rose-700 bg-white dark:bg-[#191919] hover:bg-rose-50 dark:hover:bg-[#2a2a2a] border border-gray-300 dark:!border-transparent rounded-lg shrink-0 transition-colors shadow-2xs cursor-pointer"
                        title={t("Remove Holiday")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>)}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:!border-transparent flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsHolidayManageModalOpen(false)}
                className="px-4 py-2 border border-gray-200 dark:!border-transparent rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#222222] transition-colors cursor-pointer"
              >
                {t("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleBulkCreateHolidays}
                disabled={isSubmitting || holidaysIncomplete}
                title={holidaysIncomplete ? t("Fill in the required fields (*) first") : undefined}
                className="disabled:cursor-not-allowed px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold shadow-xs disabled:opacity-70 transition-colors cursor-pointer"
              >
                {t(isSubmitting ? "Saving..." : "Save Holidays")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: VIEW / INSPECT CALENDAR DETAILS ─────────────────────── */}
      {viewingCalendarDetails && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-2xl max-w-md w-full p-4 sm:p-5 shadow-2xl border border-gray-100 dark:!border-transparent space-y-4 my-4 sm:my-0 max-h-[90vh] overflow-y-auto">
            <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:!border-transparent">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">{viewingCalendarDetails.calendarName}</h3>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400 font-mono">{viewingCalendarDetails.calendarCode} • FY {viewingCalendarDetails.calendarYear}</span>
                </div>
              </div>
              <button type="button" onClick={() => setViewingCalendarDetails(null)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-[#222222] rounded-xl border border-gray-200/80 dark:!border-transparent">
                <div>
                  <span className="text-gray-500 dark:text-gray-400 block font-semibold text-[10px] uppercase">{t("Description:")}</span>
                  <span className="font-bold text-gray-800 dark:text-gray-200">{viewingCalendarDetails.description || 'Holidays'}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${viewingCalendarDetails.active !== false ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-transparent dark:text-gray-300 dark:border-transparent' : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-transparent dark:text-gray-400 dark:border-transparent'}`}>
                  {t(viewingCalendarDetails.active !== false ? 'Active' : 'Inactive')}
                </span>
              </div>

              {/* Inspected Child Holidays List */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider block">
                  Holidays Included ({inspectedHolidays.length}):
                </span>
                
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {inspectedHolidays.length === 0 ? (
                    <div className="p-3 text-center text-gray-400 italic bg-gray-50 dark:bg-[#222222] rounded-xl border border-dashed border-gray-200 dark:!border-transparent">
                      {t("No holiday items registered for this calendar. Click Manage Holidays to add.")}
                    </div>
                  ) : (
                    inspectedHolidays.map((h, idx) => {
                      const isNational = (h.holidayType || '').toUpperCase() === 'NATIONAL';
                      const isFestival = (h.holidayType || '').toUpperCase() === 'FESTIVAL';

                      return (
                        <div key={idx} className="p-2 bg-gray-50/80 dark:bg-[#222222] hover:bg-gray-100 dark:hover:bg-[#2a2a2a] rounded-xl border border-gray-200 dark:!border-transparent flex items-center justify-between transition-colors">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-cyan-600 dark:bg-cyan-400 shrink-0" />
                            <div>
                              <span className="font-bold text-gray-900 dark:text-white block text-xs">{h.holidayName}</span>
                              <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono">{h.holidayDate}</span>
                            </div>
                          </div>

                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold font-mono ${
                            isNational 
                              ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-transparent dark:text-gray-400 dark:border-transparent' 
                              : isFestival 
                              ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-transparent dark:text-gray-300 dark:border-transparent' 
                              : 'bg-cyan-50 text-cyan-800 border border-cyan-200 dark:bg-transparent dark:text-gray-300 dark:border-transparent'
                          }`}>
                            {h.holidayType || 'HOLIDAY'}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:!border-transparent flex items-center justify-between">
              {canUpdate && (<button
                type="button"
                onClick={() => {
                  const target = viewingCalendarDetails;
                  setViewingCalendarDetails(null);
                  openManageHolidaysModal(target);
                }}
                className="px-3 py-1.5 bg-cyan-50 hover:bg-cyan-100 dark:bg-[#222222] dark:hover:bg-[#2a2a2a] text-cyan-700 dark:text-cyan-300 rounded-lg text-xs font-bold border border-cyan-200 dark:!border-transparent transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" /> {t("Manage Holiday List")}
              </button>)}

              <button
                type="button"
                onClick={() => setViewingCalendarDetails(null)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-[#222222] dark:hover:bg-[#2a2a2a] text-gray-700 dark:text-gray-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                {t("Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// Employees only read the holidays; the master editor is for those who maintain calendars
const HolidayCalendarRoute: React.FC = () => {
  // Changing the attendance set-up is for Attendance administrators; everyone else reads it
  const { canCreate, canUpdate, canDelete } = useAttendanceSetupRights();
  return canCreate || canUpdate || canDelete ? <HolidayCalendarPage /> : <HolidayListView />;
};

export default HolidayCalendarRoute;
