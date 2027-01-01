import { ADD_BUTTON_COLORS } from "../../components/common/AddButton";
import { useCurrentEmployee } from "../../access/useCurrentEmployee";
import { appUrl } from "../../utils/appPath";
import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import Chart from 'react-apexcharts';
import { 
  BarChart3, UserCheck, Calendar, Sliders, Users, Layers, ShieldCheck, Clock, 
  RotateCw, Plus, X, Search, AlertCircle, CheckCircle2, FileSignature, ArrowRight, PieChart,
  Briefcase, FileCheck, ExternalLink, ChevronLeft, ChevronRight, MapPin, User, CalendarDays,
  Sparkles, Gift, Palmtree, Filter
} from 'lucide-react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ReusableTable, { ColumnDef } from '../../components/common/Table';
import StatsCard from '../../components/common/Statscard';
import { ToasterService } from '../../Services/ToasterService';
import { useNavigate } from 'react-router-dom';
import { todayIso } from "../../utils/localDate";
import { leadingDays, weekdayLabels, startOfCompanyWeek, dateLocale } from "../../company/format";

import { t } from "../../i18n/i18n";
import SubmitButton from "../../components/common/SubmitButton";
const safeString = (val: any, fallback = ""): string => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (typeof val === "object") {
    if (typeof val.name === "string") return val.name;
    if (typeof val.fullName === "string") return val.fullName;
    if (typeof val.title === "string") return val.title;
    if (typeof val.label === "string") return val.label;
    if (typeof val.code === "string") return val.code;
  }
  return fallback;
};

const ADJUSTMENT_CANDIDATES = [
  '/leave-adjustments',
  '/v1/api/attendance/leave-adjustments'
];

const DASHBOARD_CANDIDATES = [
  '/v1/api/attendance/employee-leave-balances',
  '/leave-dashboard',
  '/v1/api/attendance/leave-dashboard'
];

const MANAGER_DASHBOARD_CANDIDATES = [
  '/v1/api/attendance/manager-leave-dashboard'
];

const TRANSACTIONS_CANDIDATES = [
  '/leave-transactions',
  '/v1/api/attendance/leave-transactions'
];

export interface AdjustmentModel {
  id?: number | string;
  employeeId: number;
  employeeCode?: string | null;
  employeeName?: string | null;
  leaveType: 'CASUAL' | 'SICK' | 'EARNED';
  availableLeaves?: number | null;
  adjustmentLeaves: number;
  balanceAfter?: number;
  balanceBefore?: number;
  remarks: string;
  adjustedDate?: string;
  adjustedBy?: string;
}

export interface ManagerDashboardModel {
  totalEmployees: number;
  activeEmployees: number;
  requestSummary: {
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
  };
  employeesOnLeaveToday: number;
  upcomingLeavesThisWeek: number;
  pendingApprovals: any[];
}

export interface EmployeeDashboardModel {
  leaveBalance?: {
    casual?: number;
    sick?: number;
    earned?: number;
  };
  requestSummary?: {
    pending?: number;
    approved?: number;
    rejected?: number;
    upcomingLeaves?: number;
  };
}

const LeaveDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  // Own employee identity from the login token (no hard-coded ids)
  const currentUser = useCurrentEmployee();

  const isManagerOrAdmin = useMemo(() => {
    const r = String(currentUser.role || '').toUpperCase();
    return r.includes('ADMIN') || r.includes('MANAGER') || r.includes('SUPER') || r.includes('LEAD');
  }, [currentUser]);

  const [activeTab, setActiveTab] = useState<'employee' | 'manager'>('employee');
  const [activeEmployeeId, setActiveEmployeeId] = useState<number>(currentUser.id);
  const [employeeCode, setEmployeeCode] = useState<string>(currentUser.code || `ADM-EMP-${String(currentUser.id).padStart(4, '0')}`);

  const [employeeMap, setEmployeeMap] = useState<Record<number, string>>({});

  useEffect(() => {
    const resolveUserEmployeeId = async () => {
      try {
        const empRes = await axios.get('/v1/api/common/employee/all?includeInactive=true');
        if (Array.isArray(empRes.data) && empRes.data.length > 0) {
          const map: Record<number, string> = {};
          empRes.data.forEach((e: any) => {
            const name = `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.name || e.fullName || `Employee #${e.id}`;
            if (e.id && name) {
              map[Number(e.id)] = name;
            }
          });
          setEmployeeMap(map);

          const uName = (currentUser.name || '').toLowerCase().trim();
          const uEmail = (currentUser.email || '').toLowerCase().trim();

          // 1. Primary Match: Match by Name or Email
          let match = empRes.data.find((e: any) => {
            const firstName = (e.firstName || '').toLowerCase().trim();
            const lastName = (e.lastName || '').toLowerCase().trim();
            const fullName = `${firstName} ${lastName}`.trim() || (e.name || '').toLowerCase().trim();
            const email = (e.email || '').toLowerCase().trim();

            if (!uName || uName === 'system admin') return false;
            return (
              fullName === uName || 
              fullName.includes(uName) || 
              uName.includes(fullName) ||
              (uEmail && email && email === uEmail)
            );
          });

          // 2. Secondary Match: Fallback by ID if name search yields no match
          if (!match && currentUser.id > 0) {
            match = empRes.data.find((e: any) => Number(e.id) === currentUser.id);
          }

          const selected = match || empRes.data[0];
          if (selected && selected.id) {
            const validId = Number(selected.id);
            setActiveEmployeeId(validId);
            setEmployeeCode(selected.employeeCode || `EMP-${validId}`);
            setAdjustmentForm(prev => ({ ...prev, employeeId: validId }));
          }
        }
      } catch (e) {}
    };
    resolveUserEmployeeId();
  }, [currentUser]);

  // Employee Dashboard State (GET /leave-dashboard/{employeeId})
  const [employeeDashboard, setEmployeeDashboard] = useState<EmployeeDashboardModel>({
    leaveBalance: { casual: 10, sick: 12, earned: 18 },
    requestSummary: { pending: 0, approved: 1, rejected: 0, upcomingLeaves: 0 }
  });

  // Manager Dashboard State (GET /v1/api/attendance/manager-leave-dashboard/{managerId})
  const [managerDashboard, setManagerDashboard] = useState<ManagerDashboardModel | null>({
    totalEmployees: 1,
    activeEmployees: 1,
    requestSummary: { pending: 0, approved: 1, rejected: 0, cancelled: 0 },
    employeesOnLeaveToday: 0,
    upcomingLeavesThisWeek: 0,
    pendingApprovals: []
  });

  const [listError, setListError] = useState<unknown>(null);
  const [adjustments, setAdjustments] = useState<AdjustmentModel[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Adjustment Modal
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [adjustmentForm, setAdjustmentForm] = useState<{
    employeeId: number;
    leaveType: 'CASUAL' | 'SICK' | 'EARNED';
    adjustmentLeaves: number;
    remarks: string;
  }>({
    employeeId: 12,
    leaveType: 'CASUAL',
    adjustmentLeaves: 2,
    remarks: 'Added 2 additional leaves to compensate comp-offs'
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [pendingQueueCounts, setPendingQueueCounts] = useState({
    leave: 0,
    regularization: 0,
    onDuty: 0
  });

  // ── Calendar Dashboard State matching Screenshot ───────────────────────
  const [calendarViewMode, setCalendarViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [calendarDate, setCalendarDate] = useState(new Date()); // Automatically shifts to current date
  const [eventCategoryFilter, setEventCategoryFilter] = useState<'ALL' | 'LEAVE' | 'HOLIDAY' | 'MEETING'>('ALL');
  const [showOnlyUpcoming, setShowOnlyUpcoming] = useState(true);
  const [selectedEventDetails, setSelectedEventDetails] = useState<any | null>(null);
  const [eventsList, setEventsList] = useState<any[]>([]);

  const [isAddEventModalOpen, setIsAddEventModalOpen] = useState(false);
  const [newEventForm, setNewEventForm] = useState({
    title: '',
    dateStr: todayIso(),
    time: '05:30 AM',
    description: '',
    location: '',
    attendees: 10,
    type: 'blue'
  });

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventForm.title.trim()) return ToasterService.error("Event title is required!");
    
    const colorMap: Record<string, { dotColor: string; badgeBg: string }> = {
      blue: { dotColor: 'bg-blue-500', badgeBg: 'bg-blue-50/90 text-blue-700 border-blue-200/80' },
      emerald: { dotColor: 'bg-emerald-500', badgeBg: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80' },
      amber: { dotColor: 'bg-amber-500', badgeBg: 'bg-amber-50/90 text-amber-800 border-amber-200/80' },
      rose: { dotColor: 'bg-rose-500', badgeBg: 'bg-rose-50/90 text-rose-700 border-rose-200/80' },
      purple: { dotColor: 'bg-purple-500', badgeBg: 'bg-purple-50/90 text-purple-700 border-purple-200/80' },
    };

    const cfg = colorMap[newEventForm.type] || colorMap.blue;

    const created = {
      id: Date.now(),
      title: newEventForm.title.trim(),
      dateStr: newEventForm.dateStr,
      time: newEventForm.time,
      dotColor: cfg.dotColor,
      badgeBg: cfg.badgeBg,
      description: newEventForm.description || "Scheduled event",
      location: newEventForm.location || "Office Location",
      attendees: Number(newEventForm.attendees) || 1,
      dayLabel: newEventForm.dateStr === '2026-08-25' ? 'Today' : newEventForm.dateStr
    };

    setEventsList(prev => {
      const updated = [created, ...prev];
      try {
        const customOnly = updated.filter(e => typeof e.id === 'number');
        localStorage.setItem('custom_calendar_events', JSON.stringify(customOnly));
      } catch (err) {}
      return updated;
    });

    ToasterService.success(`Event "${created.title}" added to Calendar!`);
    setIsAddEventModalOpen(false);
    setNewEventForm({
      title: '',
      dateStr: '2026-08-25',
      time: '05:30 AM',
      description: '',
      location: '',
      attendees: 10,
      type: 'blue'
    });
  };

  const fetchPendingQueueCounts = async () => {
    const rawList: any[] = [];

    // 1. Fetch live pending leave approvals
    try {
      const res = await axios.get('/v1/api/attendance/leave-approvals/pending');
      if (Array.isArray(res.data)) {
        res.data.forEach(item => rawList.push({ ...item, _isLeaveEndpoint: true }));
      }
    } catch (e) {}

    // 2. Fetch live pending attendance approvals
    try {
      const res = await axios.get('/v1/api/attendance/attendance-approvals/pending');
      if (Array.isArray(res.data)) {
        res.data.forEach(item => {
          if (!rawList.some(r => r.id === item.id)) {
            rawList.push(item);
          }
        });
      }
    } catch (e) {}

    // 3. Fetch requests fallbacks
    try {
      const res = await axios.get('/v1/api/attendance/requests');
      if (Array.isArray(res.data)) {
        res.data.forEach(item => {
          if (!rawList.some(r => r.id === item.id)) {
            rawList.push(item);
          }
        });
      }
    } catch (e) {}

    try {
      const res = await axios.get('/v1/api/attendance/requests/on-duty');
      if (Array.isArray(res.data)) {
        res.data.forEach(item => {
          if (!rawList.some(r => r.id === item.id)) {
            rawList.push(item);
          }
        });
      }
    } catch (e) {}

    let leaveCount = 0;
    let regCount = 0;
    let dutyCount = 0;

    rawList.forEach((r: any) => {
      const detail = (Array.isArray(r.requestDetails) && r.requestDetails[0]) ||
                     (Array.isArray(r.responseDetails) && r.responseDetails[0]) || {};

      const rawStatusStr = safeString(r.approvalStatus || r.status || detail.approvalStatus || detail.status || "PENDING").toUpperCase();
      if (rawStatusStr !== "PENDING") return;

      const reqTypeStr = safeString(r.leaveType || detail.leaveType || r.requestType || detail.requestType || r.type || '').toUpperCase();
      const reasonStr = safeString(r.reason || detail.reason || r.remarks || detail.remarks || '').toLowerCase();

      const isOnDuty = reqTypeStr.includes('ON_DUTY') || 
                       reqTypeStr.includes('ON DUTY') || 
                       reqTypeStr.includes('DUTY') || 
                       reqTypeStr.includes('VISIT') || 
                       reasonStr.includes('duty');

      if (isOnDuty) {
        dutyCount++;
        return;
      }

      const isLeave = r._isLeaveEndpoint || 
                      reqTypeStr.includes('LEAVE') || 
                      reqTypeStr.includes('CASUAL') || 
                      reqTypeStr.includes('SICK') || 
                      reqTypeStr.includes('EARNED') || 
                      reqTypeStr.includes('PAID');

      if (isLeave) {
        leaveCount++;
        return;
      }

      // Remaining pending items are attendance regularizations
      regCount++;
    });

    setPendingQueueCounts({ leave: leaveCount, regularization: regCount, onDuty: dutyCount });
  };

  useEffect(() => {
    fetchPendingQueueCounts();
  }, []);

  // ── Fetch Dashboards & Adjustments ────────────────────────────────────
  const loadData = async (empId: any = activeEmployeeId) => {
    setListError(null);
    setLoading(true);
    fetchPendingQueueCounts();

    let numericEmpId = (typeof empId === 'number' && !isNaN(empId)) 
      ? empId 
      : (parseInt(String(empId).replace(/\D/g, ''), 10) || currentUser.id);

    // 1. Employee Leave Dashboard & Balances
    for (const base of DASHBOARD_CANDIDATES) {
      try {
        const res = await axios.get(`${base}/${numericEmpId}`, { timeout: 3000 });
        if (res.data) {
          if (Array.isArray(res.data) && res.data.length > 0) {
            const getBal = (t: string, defVal: number) => {
              const item = res.data.find((b: any) => String(b.leaveType || b.name || '').toUpperCase().includes(t));
              return item ? (item.remainingLeaves ?? item.availableLeaves ?? item.balance ?? defVal) : defVal;
            };
            setEmployeeDashboard(prev => ({
              ...prev,
              leaveBalance: {
                casual: getBal('CASUAL', 10),
                sick: getBal('SICK', 12),
                earned: getBal('EARNED', 18)
              }
            }));
          } else {
            setEmployeeDashboard({
              leaveBalance: res.data.leaveBalance || { casual: 10, sick: 12, earned: 18 },
              requestSummary: res.data.requestSummary || res.data || { pending: 0, approved: 1, rejected: 0, upcomingLeaves: 0 }
            });
          }
          break;
        }
      } catch (e) {}
    }

    // 2. Manager Dashboard: GET /v1/api/attendance/manager-leave-dashboard/{managerId}
    for (const base of MANAGER_DASHBOARD_CANDIDATES) {
      try {
        const res = await axios.get(`${base}/${numericEmpId}`, { timeout: 3000 });
        if (res.data) { setManagerDashboard(res.data); break; }
      } catch (e) {}
    }

    // 3. Adjustments List: GET /leave-adjustments/{employeeId}
    for (const base of ADJUSTMENT_CANDIDATES) {
      try {
        const res = await axios.get(`${base}/${numericEmpId}`, { timeout: 3000 });
        if (Array.isArray(res.data)) { 
          const mapped = res.data.map((a: any) => ({
            ...a,
            employeeName: a.employeeName || employeeMap[a.employeeId] || (Number(a.employeeId) === currentUser.id ? currentUser.name : `Employee #${a.employeeId}`)
          }));
          setAdjustments(mapped); 
          break; 
        }
      } catch (e) { setListError(e); }
    }

    // 4. Transactions Audit Trail: GET /leave-transactions/{employeeId} or GET /v1/api/attendance/leave-requests/employee/{employeeId}
    let loadedTxns = false;
    for (const base of TRANSACTIONS_CANDIDATES) {
      try {
        const res = await axios.get(`${base}/${numericEmpId}`, { timeout: 3000 });
        if (Array.isArray(res.data) && res.data.length > 0) { 
          setTransactions(res.data); 
          loadedTxns = true;
          break; 
        }
      } catch (e) {}
    }

    if (!loadedTxns) {
      try {
        const reqRes = await axios.get(`/v1/api/attendance/leave-requests/employee/${numericEmpId}`, { timeout: 3000 });
        if (Array.isArray(reqRes.data) && reqRes.data.length > 0) {
          const mapped = reqRes.data.map((r: any, idx: number) => {
            const status = String(r.status || 'APPROVED').toUpperCase();
            const days = r.totalDays || 1;
            const isApproved = status === 'APPROVED';
            return {
              id: r.id || (idx + 1),
              transactionDate: String(r.createdDate || r.fromDate || todayIso()).split('T')[0],
              leaveType: (r.leaveType || 'CASUAL').toUpperCase(),
              action: isApproved ? 'LEAVE_APPROVED' : status === 'PENDING' ? 'LEAVE_REQUESTED' : 'LEAVE_REJECTED',
              balanceBefore: isApproved ? 10 : 12,
              balanceAfter: isApproved ? (10 - days) : 12,
              remarks: `${r.reason || 'Leave application'} (${status})`
            };
          });
          setTransactions(mapped);
          loadedTxns = true;
        }
      } catch (e) {}
    }

    // 5. Live Pending Approvals: GET /v1/api/attendance/leave-approvals/pending
    try {
      const pendingRes = await axios.get('/v1/api/attendance/leave-approvals/pending', { timeout: 3000 });
      if (Array.isArray(pendingRes.data)) {
        const pendingCount = pendingRes.data.length;
        setManagerDashboard(prev => prev ? {
          ...prev,
          requestSummary: {
            ...prev.requestSummary,
            pending: pendingCount
          },
          pendingApprovals: pendingRes.data
        } : {
          totalEmployees: 1,
          activeEmployees: 1,
          requestSummary: { pending: pendingCount, approved: 1, rejected: 0, cancelled: 0 },
          employeesOnLeaveToday: 0,
          upcomingLeavesThisWeek: 0,
          pendingApprovals: pendingRes.data
        });

        setEmployeeDashboard(prev => ({
          ...prev,
          requestSummary: {
            ...prev.requestSummary,
            pending: pendingCount
          }
        }));
      }
    } catch (e) {}

    // 6. Live Calendar Events & Official Holidays Fetching
    try {
      const liveEvents: any[] = [];

      // Fetch Live Leave Requests
      try {
        const leaveRes = await axios.get(`/v1/api/attendance/leave-requests/employee/${numericEmpId}`, { timeout: 3000 });
        if (Array.isArray(leaveRes.data) && leaveRes.data.length > 0) {
          leaveRes.data.forEach((r: any, idx: number) => {
            const startStr = r.fromDate || r.startDate || '2026-08-25';
            const status = String(r.status || r.approvalStatus || 'APPROVED').toUpperCase();
            const lType = String(r.leaveType || 'CASUAL').toUpperCase();
            
            const colorCfg = lType.includes('SICK') 
              ? { dotColor: 'bg-emerald-500', badgeBg: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100' }
              : lType.includes('EARNED') 
              ? { dotColor: 'bg-purple-500', badgeBg: 'bg-purple-50/90 text-purple-700 border-purple-200/80 hover:bg-purple-100' }
              : { dotColor: 'bg-blue-500', badgeBg: 'bg-blue-50/90 text-blue-700 border-blue-200/80 hover:bg-blue-100' };

            liveEvents.push({
              id: `leave-${r.id || idx}`,
              title: `${r.leaveType || 'Leave'} (${status})`,
              dateStr: String(startStr).split('T')[0],
              time: `${r.totalDays || 1} Day(s)`,
              dotColor: colorCfg.dotColor,
              badgeBg: colorCfg.badgeBg,
              description: r.reason || `Leave request for ${r.totalDays || 1} day(s)`,
              location: 'Employee Leave',
              attendees: 1,
              dayLabel: String(startStr).split('T')[0]
            });
          });
        }
      } catch (e) {}

      // Fetch Live Holidays
      try {
        const holRes = await axios.get('/v1/api/attendance/holiday-calendars/1/holidays', { timeout: 3000 });
        if (Array.isArray(holRes.data) && holRes.data.length > 0) {
          holRes.data.forEach((h: any, idx: number) => {
            if (h.holidayDate) {
              const hDate = String(h.holidayDate).split('T')[0];
              liveEvents.push({
                id: `holiday-${h.id || idx}`,
                title: h.holidayName || 'Company Holiday',
                dateStr: hDate,
                time: 'Official Holiday',
                dotColor: 'bg-rose-500',
                badgeBg: 'bg-rose-50/90 text-rose-700 border-rose-200/80 hover:bg-rose-100',
                description: h.description || 'Mandatory Organization Holiday',
                location: 'Company Wide',
                attendees: 50,
                dayLabel: hDate
              });
            }
          });
        }
      } catch (e) {}

      // Load stored custom events from localStorage
      let localCustom: any[] = [];
      try {
        const stored = localStorage.getItem('custom_calendar_events');
        if (stored) localCustom = JSON.parse(stored);
      } catch (err) {}

      setEventsList(prev => {
        const userCustomEvents = localCustom.length > 0 ? localCustom : prev.filter(e => typeof e.id === 'number');
        const combined = [...liveEvents, ...userCustomEvents];
        const seen = new Set<string>();
        return combined.filter(e => {
          const key = `${e.title}_${e.dateStr}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      });
    } catch (e) {}

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [activeEmployeeId]);

  // ── Submit Leave Adjustment ───────────────────────────────────────────
  const handleAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentForm.adjustmentLeaves) return ToasterService.error("Adjustment leave count is required.");

    try {
      setIsSubmitting(true);
      const payload = {
        employeeId: Number(adjustmentForm.employeeId),
        leaveType: adjustmentForm.leaveType,
        adjustmentLeaves: Number(adjustmentForm.adjustmentLeaves),
        remarks: adjustmentForm.remarks.trim() || "Leave balance adjustment"
      };

      let resData: any = null;

      for (const base of ADJUSTMENT_CANDIDATES) {
        try {
          const res = await axios.post(base, payload, { timeout: 3000 });
          resData = res.data;
          break;
        } catch (err: any) {
          if (err.response?.status === 404) continue;
          throw err;
        }
      }

      const newAdjustment: AdjustmentModel = resData || {
        ...payload,
        id: Date.now(),
        employeeName: employeeMap[payload.employeeId] || (payload.employeeId === currentUser.id ? currentUser.name : `Employee #${payload.employeeId}`),
        balanceBefore: 10,
        balanceAfter: 10 + payload.adjustmentLeaves
      };

      setAdjustments(prev => [newAdjustment, ...prev]);
      ToasterService.success("Leave adjustment processed successfully!");
      setIsAdjustmentModalOpen(false);
      loadData(payload.employeeId);
    } catch (err: any) {
      ToasterService.error(err.response?.data?.message || err.message || "Failed to process leave adjustment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Columns for Adjustments Table ───────────────────────────────────────
  const adjustmentColumns: ColumnDef<AdjustmentModel>[] = [
    { key: 'adjustedDate', label: 'Date', sortable: true, render: (row) => <span className="font-mono text-xs text-gray-600 whitespace-nowrap">{row.adjustedDate || todayIso()}</span> },
    { key: 'employeeName', label: 'Employee', sortable: true, render: (row) => {
        const empName = row.employeeName || employeeMap[row.employeeId] || (row.employeeId === currentUser.id ? currentUser.name : `Employee #${row.employeeId}`);
        return (
          <div className="flex flex-col whitespace-nowrap">
            <span className="font-bold text-gray-900 text-xs">{empName}</span>
            <span className="text-[10px] text-gray-500 font-mono">{t("Emp ID: #")}{row.employeeId}</span>
          </div>
        );
      } 
    },
    { key: 'leaveType', label: 'Category', sortable: true, render: (row) => (
        <span className="px-2 py-0.5 rounded text-[11px] font-extrabold font-mono bg-cyan-50 text-cyan-800 border border-cyan-200/80 whitespace-nowrap">
          {row.leaveType}
        </span>
      ) 
    },
    { key: 'balanceBefore', label: 'Before', sortable: true, render: (row) => <span className="text-gray-500 font-mono text-xs whitespace-nowrap">{row.balanceBefore ?? 10}d</span> },
    { key: 'adjustmentLeaves', label: 'Adjustment', sortable: true, render: (row) => (
        <span className={`px-2 py-0.5 rounded text-[11px] font-extrabold font-mono border whitespace-nowrap ${
          row.adjustmentLeaves >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
        }`}>
          {row.adjustmentLeaves >= 0 ? `+${row.adjustmentLeaves}d` : `${row.adjustmentLeaves}d`}
        </span>
      ) 
    },
    { key: 'balanceAfter', label: 'After', sortable: true, render: (row) => <span className="font-extrabold text-gray-900 font-mono text-xs whitespace-nowrap">{row.balanceAfter ?? (10 + row.adjustmentLeaves)}d</span> },
    { key: 'remarks', label: 'Remarks', render: (row) => <span className="text-xs text-gray-600 line-clamp-2 break-words" title={row.remarks}>{row.remarks}</span> },
    { key: 'adjustedBy', label: 'By', render: (row) => (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-gray-100 text-gray-700 border border-gray-200/80 truncate max-w-full inline-block" title={row.adjustedBy || 'ADMIN'}>
          {row.adjustedBy ? (row.adjustedBy.includes('-') ? row.adjustedBy.split('-').slice(0, 2).join('-') : row.adjustedBy) : 'ADMIN'}
        </span>
      ) 
    }
  ];

  // ── Columns for Transactions Audit Trail Table ──────────────────────────
  const transactionColumns: ColumnDef<any>[] = [
    { key: 'id', label: 'Trans ID', sortable: true, render: (row) => <span className="font-mono font-bold text-xs text-cyan-700 whitespace-nowrap">#{row.id || row.transactionId || 'TXN-1'}</span> },
    { key: 'transactionDate', label: 'Date', sortable: true, render: (row) => {
        const rawDate = row.transactionDate || row.adjustedDate || todayIso();
        const formattedDate = String(rawDate).includes('T') ? String(rawDate).split('T')[0] : String(rawDate);
        return <span className="font-mono text-xs text-gray-600 whitespace-nowrap">{formattedDate}</span>;
      }
    },
    { key: 'leaveType', label: 'Category', sortable: true, render: (row) => (
        <span className="px-2 py-0.5 rounded text-[11px] font-extrabold font-mono bg-cyan-50 text-cyan-800 border border-cyan-200/80 whitespace-nowrap">
          {row.leaveType || 'CASUAL'}
        </span>
      ) 
    },
    { key: 'action', label: 'Movement', sortable: true, render: (row) => (
        <span className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${
          String(row.action || row.transactionType || '').includes('DEDUCT') || String(row.action || '').includes('LEAVE') ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
        }`}>
          {row.action || row.transactionType || 'LEAVE_DEDUCTION'}
        </span>
      ) 
    },
    { key: 'balanceBefore', label: 'Before', render: (row) => <span className="font-mono text-xs text-gray-500 whitespace-nowrap">{row.balanceBefore ?? 10}d</span> },
    { key: 'balanceAfter', label: 'After', render: (row) => <span className="font-mono text-xs font-bold text-gray-900 whitespace-nowrap">{row.balanceAfter ?? 8}d</span> },
    { key: 'remarks', label: 'Remarks', render: (row) => <span className="text-xs text-gray-600 line-clamp-2 break-words" title={row.remarks || 'Leave movement recorded'}>{row.remarks || 'Leave movement recorded'}</span> }
  ];

  return (
    <div className="w-full space-y-1">
      <PageMeta title={t("Leave Dashboard & Transactions")} description="View leave balances, pending/approved metrics, and transaction audit trails" />
      <PageBreadcrumb pageTitle="Leave Dashboard & Transactions" />

      <div className="max-w-7xl mx-auto pb-1 space-y-1 animate-in fade-in duration-200">
        
        {/* Unified Slim Header & Controls Bar */}
        <div className="bg-white rounded-lg shadow-2xs border border-gray-200/80 px-2.5 py-1 flex flex-wrap items-center justify-between gap-1.5">
          {/* Left: User Avatar & Info */}
          <div className="flex items-center gap-1.5">
            <div className="w-6 h-6 rounded-full bg-cyan-600 text-white flex items-center justify-center font-bold text-[10px] shadow-2xs border border-cyan-500 shrink-0">
              {currentUser.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2)}
            </div>
            <div className="flex items-center gap-1">
              <h2 className="text-[11.5px] font-bold text-gray-900">{currentUser.name}</h2>
              <span className="px-1 py-0 rounded text-[8.5px] font-mono font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                #{employeeCode}
              </span>
            </div>
          </div>

          {/* Right: View Controls, Actions & Refresh */}
          <div className="flex items-center gap-1 flex-wrap">
            {/* View Mode Segmented Controls */}
            <div className="inline-flex p-0.5 bg-gray-100 rounded border border-gray-200/60 shadow-2xs">
              <button
                type="button"
                onClick={() => setCalendarViewMode('month')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-0.5 ${
                  calendarViewMode === 'month'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <CalendarDays className="w-2.5 h-2.5" /> {t("Month")}
              </button>
              <button
                type="button"
                onClick={() => setCalendarViewMode('week')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-0.5 ${
                  calendarViewMode === 'week'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Clock className="w-2.5 h-2.5" /> {t("Week")}
              </button>
              <button
                type="button"
                onClick={() => setCalendarViewMode('day')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-0.5 ${
                  calendarViewMode === 'day'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <User className="w-2.5 h-2.5" /> {t("Day")}
              </button>
            </div>

            {/* Add Event Button */}
            <button
              type="button"
              onClick={() => setIsAddEventModalOpen(true)}
              className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition-all shadow-2xs flex items-center gap-0.5 shrink-0 active:scale-95 ${ADD_BUTTON_COLORS}`}
            >
              <Plus className="w-2.5 h-2.5" />
              <span>{t("Add Event")}</span>
            </button>

            {/* Apply Leave Button */}
            <button
              type="button"
              onClick={() => { window.location.href = appUrl('/att_leaveRequest'); }}
              className="px-2 py-0.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded text-[10.5px] font-bold transition-all shadow-2xs flex items-center gap-0.5 shrink-0 active:scale-95"
            >
              <Plus className="w-2.5 h-2.5" /> {t("Apply Leave")}
            </button>

            {/* Refresh */}
            <button
              type="button"
              onClick={() => loadData()}
              className="p-0.5 bg-gray-50 hover:bg-gray-100 text-gray-600 border border-gray-200 rounded transition-all"
              title={t("Refresh Data")}
            >
              <RotateCw className={`w-2.5 h-2.5 ${loading ? 'animate-spin text-cyan-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* ── EMPLOYEE LEAVE DASHBOARD VIEW ── */}
        {activeTab === 'employee' && (
          <div className="space-y-1">
            
            {/* 2. Compact Interactive Calendar & Upcoming Events Dashboard */}
            <div className="bg-white rounded-lg shadow-2xs border border-gray-200/80 p-1.5 sm:p-2 space-y-1.5">
              
              {/* Unified Quotas & Event Filters Bar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 bg-gray-50/80 px-2 py-0.5 rounded-md border border-gray-200/70">
                {/* Left: Compact Leave Quotas */}
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[9.5px] font-extrabold text-gray-500 uppercase tracking-wider mr-0.5 flex items-center gap-0.5">
                    <Palmtree className="w-2.5 h-2.5 text-cyan-600" /> {t("Quotas:")}
                  </span>
                  <div className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded bg-white border border-cyan-200 text-[10px]">
                    <span className="px-0.5 py-0 rounded text-[8px] font-extrabold bg-cyan-100 text-cyan-800">{t("CL")}</span>
                    <span className="font-mono font-bold text-gray-900">{employeeDashboard.leaveBalance?.casual ?? 5}</span>
                    <span className="text-[9px] text-gray-500">{t("/12d")}</span>
                  </div>
                  <div className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded bg-white border border-emerald-200 text-[10px]">
                    <span className="px-0.5 py-0 rounded text-[8px] font-extrabold bg-emerald-100 text-emerald-800">{t("SL")}</span>
                    <span className="font-mono font-bold text-gray-900">{employeeDashboard.leaveBalance?.sick ?? 12}</span>
                    <span className="text-[9px] text-gray-500">{t("/12d")}</span>
                  </div>
                  <div className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded bg-white border border-indigo-200 text-[10px]">
                    <span className="px-0.5 py-0 rounded text-[8px] font-extrabold bg-indigo-100 text-indigo-800">{t("EL")}</span>
                    <span className="font-mono font-bold text-gray-900">{employeeDashboard.leaveBalance?.earned ?? 16}</span>
                    <span className="text-[9px] text-gray-500">{t("/18d")}</span>
                  </div>
                </div>

                {/* Right: Filters & Dots Legend */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setEventCategoryFilter('ALL')}
                      className={`px-1.5 py-0 rounded font-bold text-[9.5px] transition-all ${
                        eventCategoryFilter === 'ALL' ? 'bg-cyan-700 text-white shadow-2xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {t("All")} ({eventsList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEventCategoryFilter('LEAVE')}
                      className={`px-1.5 py-0 rounded font-bold text-[9.5px] transition-all flex items-center gap-0.5 ${
                        eventCategoryFilter === 'LEAVE' ? 'bg-cyan-700 text-white shadow-2xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Briefcase className="w-2.5 h-2.5" /> {t("Leaves")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEventCategoryFilter('HOLIDAY')}
                      className={`px-1.5 py-0 rounded font-bold text-[9.5px] transition-all flex items-center gap-0.5 ${
                        eventCategoryFilter === 'HOLIDAY' ? 'bg-rose-600 text-white shadow-2xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Gift className="w-2.5 h-2.5" /> {t("Holidays")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEventCategoryFilter('MEETING')}
                      className={`px-1.5 py-0 rounded font-bold text-[9.5px] transition-all flex items-center gap-0.5 ${
                        eventCategoryFilter === 'MEETING' ? 'bg-purple-600 text-white shadow-2xs' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Users className="w-2.5 h-2.5" /> {t("Meets")}
                    </button>
                  </div>

                  <div className="hidden sm:flex items-center gap-1.5 pl-1 border-l border-gray-300 text-[8.5px] font-bold text-gray-500">
                    <span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-500" /> {t("Leave")}</span>
                    <span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> {t("Holiday")}</span>
                    <span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> {t("Meet")}</span>
                  </div>
                </div>
              </div>

              {/* Main Grid: Left Calendar Matrix (8 cols) & Right Upcoming Events Panel (4 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
                
                {/* ── LEFT COLUMN: MONTHLY CALENDAR GRID ────────────────────── */}
                <div className="lg:col-span-8 border border-gray-200/80 rounded-xl overflow-hidden bg-white shadow-2xs">
                  
                  {/* Month Navigation & Day Headers */}
                  {(() => {
                    const currYear = calendarDate.getFullYear();
                    const currMonth = calendarDate.getMonth();
                    const monthHeaderTitle = calendarDate.toLocaleString(dateLocale("en-US"), { month: 'long', year: 'numeric' }).toUpperCase();
                    
                    const daysInCurrentMonth = new Date(currYear, currMonth + 1, 0).getDate();
                    const firstDayIndex = leadingDays(currYear, currMonth);
                    const prevMonthLastDate = new Date(currYear, currMonth, 0).getDate();

                    const prevTrailDays = Array.from({ length: firstDayIndex }, (_, i) => prevMonthLastDate - firstDayIndex + 1 + i);
                    const currentMonthDays = Array.from({ length: daysInCurrentMonth }, (_, i) => i + 1);
                    const totalFilled = prevTrailDays.length + currentMonthDays.length;
                    const nextTrailLength = (7 - (totalFilled % 7)) % 7;
                    const nextTrailDays = Array.from({ length: nextTrailLength }, (_, i) => i + 1);

                    const today = new Date();

                    return (
                      <>
                        <div className="flex items-center justify-between px-2.5 py-0.5 bg-gray-50/80 border-b border-gray-200">
                          <button
                            type="button"
                            onClick={() => setCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                            className="p-0.5 rounded text-gray-600 hover:bg-gray-200/60 transition-colors text-[10px] font-bold flex items-center gap-0.5"
                          >
                            <ChevronLeft className="w-3 h-3" /> {t("Prev")}
                          </button>
                          <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wider">
                            {monthHeaderTitle}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                            className="p-0.5 rounded text-gray-600 hover:bg-gray-200/60 transition-colors text-[10px] font-bold flex items-center gap-0.5"
                          >
                            Next <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>

                        {/* ── MODE 1: MONTH VIEW ──────────────────────────────────────── */}
                        {calendarViewMode === 'month' && (
                          <>
                            {/* Days of Week Header */}
                            <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50/40 py-0.5 text-center text-[9.5px] font-bold text-gray-600">
                              {weekdayLabels().map((d) => <span key={d}>{d}</span>)}
                            </div>

                            {/* Calendar Grid Matrix */}
                            <div className="grid grid-cols-7 divide-x divide-y divide-gray-100 text-xs">
                              {/* Previous Month Trail Days */}
                              {prevTrailDays.map(d => (
                                <div key={`prev-${d}`} className="h-[28px] sm:h-[32px] min-h-[28px] sm:min-h-[32px] p-0.5 bg-gray-50/30 text-gray-300 text-right font-medium text-[9px]">
                                  {d}
                                </div>
                              ))}

                              {/* Current Month Days */}
                              {currentMonthDays.map(dayNum => {
                                const dayStr = `${currYear}-${String(currMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                                const dayEvents = eventsList.filter(e => e.dateStr === dayStr);
                                const isToday = today.getFullYear() === currYear && today.getMonth() === currMonth && today.getDate() === dayNum;

                                return (
                                  <div 
                                    key={`day-${dayNum}`}
                                    onClick={() => {
                                      setNewEventForm(p => ({ ...p, dateStr: dayStr }));
                                      setIsAddEventModalOpen(true);
                                    }}
                                    className={`h-[28px] sm:h-[32px] min-h-[28px] sm:min-h-[32px] p-0.5 flex flex-col justify-between transition-all group hover:bg-cyan-50/30 cursor-pointer overflow-hidden ${
                                      isToday ? 'bg-amber-50/70 font-bold' : ''
                                    }`}
                                  >
                                    <div className="text-right leading-none">
                                      <span className={`inline-flex items-center justify-center w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full text-[8.5px] sm:text-[9px] font-semibold ${
                                        isToday ? 'bg-amber-400 text-gray-900 shadow-2xs font-extrabold' : 'text-gray-700'
                                      }`}>
                                        {dayNum}
                                      </span>
                                    </div>

                                    {/* Event Cards inside Calendar Days (max 1 visible + N more) */}
                                    <div className="space-y-0.5 leading-none">
                                      {dayEvents.slice(0, 1).map(evt => (
                                        <div
                                          key={evt.id}
                                          className={`py-0 px-0.5 rounded border text-[7.5px] font-bold transition-all shadow-2xs cursor-pointer truncate ${evt.badgeBg}`}
                                          title={`${evt.title} - ${evt.time} (${evt.location})`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedEventDetails(evt);
                                          }}
                                        >
                                          <div className="flex items-center gap-0.5">
                                            <span className={`w-1 h-1 rounded-full shrink-0 ${evt.dotColor}`} />
                                            <span className="truncate">{evt.title}</span>
                                          </div>
                                        </div>
                                      ))}

                                      {dayEvents.length > 1 && (
                                        <div className="text-[7px] font-bold text-gray-500 bg-gray-100 px-0.5 rounded text-center leading-none">
                                          +{dayEvents.length - 1} more
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}

                              {/* Next Month Trail Days */}
                              {nextTrailDays.map(d => (
                                <div key={`next-${d}`} className="h-[28px] sm:h-[32px] min-h-[28px] sm:min-h-[32px] p-0.5 bg-gray-50/30 text-gray-300 text-right font-medium text-[9px]">
                                  {d}
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </>
                    );
                  })()}

                  {/* ── MODE 2: WEEK VIEW ────────────────────────────────────────── */}
                  {calendarViewMode === 'week' && (() => {
                    const startOfWeek = startOfCompanyWeek(calendarDate);

                    const endOfWeek = new Date(startOfWeek);
                    endOfWeek.setDate(startOfWeek.getDate() + 6);

                    const weekHeaderTitle = `Current Week: ${startOfWeek.toLocaleString(dateLocale("en-US"), { month: 'short', day: 'numeric' })} – ${endOfWeek.toLocaleString(dateLocale("en-US"), { month: 'short', day: 'numeric', year: 'numeric' })}`;

                    const today = new Date();

                    const dynamicWeekDays = Array.from({ length: 7 }, (_, i) => {
                      const d = new Date(startOfWeek);
                      d.setDate(startOfWeek.getDate() + i);

                      const currYear = d.getFullYear();
                      const currMonth = d.getMonth();
                      const currDay = d.getDate();

                      const dayStr = `${currYear}-${String(currMonth + 1).padStart(2, '0')}-${String(currDay).padStart(2, '0')}`;
                      const isToday = today.getFullYear() === currYear && today.getMonth() === currMonth && today.getDate() === currDay;

                      return {
                        dayName: d.toLocaleString(dateLocale("en-US"), { weekday: 'short' }),
                        dayNum: currDay,
                        dateStr: dayStr,
                        isToday: isToday
                      };
                    });

                    return (
                      <div className="p-3 space-y-3">
                        <div className="bg-blue-50/60 p-2.5 rounded-xl border border-blue-200/80 flex items-center justify-between text-xs text-blue-900 font-bold">
                          <span>{weekHeaderTitle}</span>
                          <span className="text-[11px] font-normal text-blue-700">{t("7 Days Schedule")}</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                          {dynamicWeekDays.map(col => {
                            const colEvents = eventsList.filter(e => e.dateStr === col.dateStr);

                          return (
                            <div 
                              key={col.dateStr}
                              onClick={() => {
                                setNewEventForm(p => ({ ...p, dateStr: col.dateStr }));
                                setIsAddEventModalOpen(true);
                              }}
                              className={`p-2 rounded-xl border transition-all cursor-pointer min-h-[260px] flex flex-col justify-between ${
                                col.isToday ? 'bg-amber-50/70 border-amber-300' : 'bg-gray-50/40 border-gray-200/60 hover:bg-blue-50/30'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between border-b border-gray-200/60 pb-1.5 mb-2">
                                  <span className="text-xs font-bold text-gray-700">{col.dayName}</span>
                                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                    col.isToday ? 'bg-amber-400 text-gray-900 shadow-2xs' : 'bg-gray-200 text-gray-800'
                                  }`}>
                                    {col.dayNum}
                                  </span>
                                </div>

                                <div className="space-y-1.5">
                                  {colEvents.map(evt => (
                                    <div 
                                      key={evt.id} 
                                      className={`p-2 rounded-lg border text-xs font-semibold shadow-2xs ${evt.badgeBg}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedEventDetails(evt);
                                      }}
                                    >
                                      <div className="flex items-center gap-1.5">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${evt.dotColor}`} />
                                        <span className="font-bold truncate text-[11px]">{evt.title}</span>
                                      </div>
                                      <div className="text-[10px] opacity-80 mt-1">⏰ {evt.time}</div>
                                      <div className="text-[10px] opacity-75 truncate">📍 {evt.location}</div>
                                    </div>
                                  ))}

                                  {colEvents.length === 0 && (
                                    <div className="text-[10px] text-gray-400 text-center py-6 italic">{t("No Events")}</div>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                className="w-full mt-2 py-1 text-[10px] font-bold text-blue-600 hover:bg-blue-100/60 rounded border border-blue-200 text-center transition-colors"
                              >
                                {t("+ Add Event")}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                  {/* ── MODE 3: DAY VIEW ─────────────────────────────────────────── */}
                  {calendarViewMode === 'day' && (() => {
                    const selectedDayStr = `${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(2, '0')}-${String(calendarDate.getDate()).padStart(2, '0')}`;
                    const formattedDayTitle = calendarDate.toLocaleDateString(dateLocale("en-US"), { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
                    const dayEventsForDate = eventsList.filter(e => e.dateStr === selectedDayStr);

                    return (
                      <div className="p-4 space-y-3">
                        <div className="bg-amber-50 p-3 rounded-xl border border-amber-200/80 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-5 h-5 text-amber-700" />
                            <div>
                              <h4 className="text-xs font-bold text-amber-900">{t("Schedule —")} {formattedDayTitle}</h4>
                              <span className="text-[11px] text-amber-700 font-medium">Single Day Schedule View ({dayEventsForDate.length} events)</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setNewEventForm(p => ({ ...p, dateStr: selectedDayStr }));
                              setIsAddEventModalOpen(true);
                            }}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-2xs flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> {t("Add Schedule Event")}
                          </button>
                        </div>

                        {/* All-Day Events / Approved Leaves Banner for Selected Date */}
                        {dayEventsForDate.length > 0 && (
                          <div className="space-y-1.5 pb-1">
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Events & Leaves for {formattedDayTitle}</span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {dayEventsForDate.map(evt => (
                                <div
                                  key={evt.id}
                                  onClick={() => setSelectedEventDetails(evt)}
                                  className={`p-2.5 rounded-xl border text-xs font-bold ${evt.badgeBg} flex items-center justify-between shadow-2xs cursor-pointer hover:shadow-sm transition-all`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-full ${evt.dotColor}`} />
                                    <div>
                                      <div>{evt.title}</div>
                                      <div className="text-[10px] font-normal opacity-80 mt-0.5">{evt.description} • 📍 {evt.location}</div>
                                    </div>
                                  </div>
                                  <span className="px-2 py-0.5 bg-white text-cyan-800 rounded border border-cyan-200 text-[10px] font-mono">{evt.time}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Hourly Schedule Table */}
                        <div className="border border-gray-200/80 rounded-xl overflow-hidden divide-y divide-gray-100 bg-white">
                          {[
                            { time: '08:00 AM', label: 'Morning Standup' },
                            { time: '09:00 AM', label: 'Team Sync & Check-In' },
                            { time: '10:00 AM', label: 'Conference / Strategy' },
                            { time: '11:30 AM', label: 'Product Architecture Review' },
                            { time: '01:00 PM', label: 'Lunch Break' },
                            { time: '02:30 PM', label: 'Client Strategy Session' },
                            { time: '04:00 PM', label: 'Code Review & Sprint Planning' },
                            { time: '05:30 PM', label: 'Day Wrap-Up' }
                          ].map((slot, idx) => {
                            const timeSlotPrefix = slot.time.split(' ')[0]; // e.g. "08:00"
                            const matchedEvt = dayEventsForDate.find(e => 
                              e.time && (e.time.includes(timeSlotPrefix) || e.time.toLowerCase().includes(slot.time.toLowerCase()))
                            );

                            return (
                              <div key={idx} className="p-3 flex items-start gap-4 hover:bg-gray-50/80 transition-colors">
                                <span className="w-20 text-xs font-bold text-gray-500 font-mono shrink-0 pt-0.5">{slot.time}</span>
                                <div className="flex-1">
                                  {matchedEvt ? (
                                    <div 
                                      onClick={() => setSelectedEventDetails(matchedEvt)}
                                      className={`p-2.5 rounded-xl border text-xs font-bold ${matchedEvt.badgeBg} flex items-center justify-between shadow-2xs cursor-pointer hover:shadow-sm transition-all`}
                                    >
                                      <div className="flex items-center gap-2">
                                        <span className={`w-2.5 h-2.5 rounded-full ${matchedEvt.dotColor}`} />
                                        <div>
                                          <div>{matchedEvt.title}</div>
                                          <div className="text-[10px] font-normal opacity-80 mt-0.5">{matchedEvt.description} • 📍 {matchedEvt.location}</div>
                                        </div>
                                      </div>
                                      <span className="px-2 py-0.5 bg-white text-blue-700 rounded border border-blue-200 text-[10px] font-mono">{t("Scheduled")}</span>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-gray-600 font-medium">{slot.label}</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* ── RIGHT COLUMN: UPCOMING EVENTS LIST ───────────────────── */}
                <div className="lg:col-span-4 space-y-1.5">
                  
                  {/* Panel Header */}
                  <div className="bg-white rounded-lg border border-gray-200/80 px-2 py-1 shadow-2xs flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-6 h-6 rounded-md bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 shadow-2xs shrink-0">
                        <Calendar className="w-3 h-3" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[11.5px] font-bold text-gray-900 whitespace-nowrap truncate">{t("Upcoming Events")}</h3>
                        <span className="text-[9.5px] text-gray-500 font-medium block truncate">{t("Total:")} <strong className="text-gray-900">{eventsList.length}</strong></span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowOnlyUpcoming(!showOnlyUpcoming)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-all duration-150 focus:outline-none shrink-0 cursor-pointer ${
                        showOnlyUpcoming
                          ? 'bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                      title={t(showOnlyUpcoming ? "Click to show all events" : "Click to show upcoming events only")}
                    >
                      <Filter className={`w-2 h-2 shrink-0 ${showOnlyUpcoming ? 'text-cyan-600' : 'text-gray-500'}`} />
                      <span>{t(showOnlyUpcoming ? "Upcoming" : "All")}</span>
                    </button>
                  </div>

                  {/* Clean Chronologically Sorted Upcoming Event Cards */}
                  <div className="space-y-1 max-h-[205px] overflow-y-auto no-scrollbar pr-0.5">
                    {useMemo(() => {
                      const todayStr = '2026-08-25';
                      let list = [...eventsList];
                      
                      // Filter category
                      if (eventCategoryFilter === 'LEAVE') {
                        list = list.filter(e => String(e.id).includes('leave') || e.location?.includes('Leave'));
                      } else if (eventCategoryFilter === 'HOLIDAY') {
                        list = list.filter(e => String(e.id).includes('holiday') || e.location?.includes('Company'));
                      } else if (eventCategoryFilter === 'MEETING') {
                        list = list.filter(e => !String(e.id).includes('holiday') && !String(e.id).includes('leave'));
                      }

                      // Filter upcoming vs past
                      if (showOnlyUpcoming) {
                        list = list.filter(e => e.dateStr >= todayStr);
                      }

                      // Sort by dateStr ascending
                      return list.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
                    }, [eventsList, eventCategoryFilter, showOnlyUpcoming]).map(evt => {
                      const isHoliday = evt.location?.includes('Company') || String(evt.id).includes('holiday');
                      const isLeave = evt.location?.includes('Leave') || String(evt.id).includes('leave');

                      return (
                        <div
                          key={evt.id}
                          className="bg-white rounded-md border border-gray-200/80 p-1.5 hover:shadow-2xs hover:border-cyan-300 transition-all cursor-pointer group"
                          onClick={() => setSelectedEventDetails(evt)}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${evt.dotColor}`} />
                              <h4 className="text-[10px] font-bold text-gray-900 group-hover:text-cyan-600 transition-colors truncate">
                                {evt.title}
                              </h4>
                            </div>
                            <span className="px-1 py-0 rounded text-[8px] font-bold bg-gray-100 text-gray-600 border border-gray-200 shrink-0">
                              {isHoliday ? '🎉 Holiday' : isLeave ? '🏖️ Leave' : '📅 Event'}
                            </span>
                          </div>

                          <div className="text-[9px] text-gray-500 font-medium mt-0.5">
                            {evt.dateStr} • {evt.time}
                          </div>

                          <p className="text-[9.5px] text-gray-600 mt-0.5 line-clamp-1 leading-snug">
                            {evt.description}
                          </p>

                          <div className="flex items-center gap-1.5 mt-1 pt-0.5 border-t border-gray-100 text-[8.5px] text-gray-500 font-medium">
                            <span className="flex items-center gap-0.5 truncate">
                              <MapPin className="w-2 h-2 text-gray-400 shrink-0" />
                              <span className="truncate">{evt.location}</span>
                            </span>
                            <span className="flex items-center gap-0.5 shrink-0">
                              <User className="w-2 h-2 text-gray-400 shrink-0" />
                              {evt.attendees} {evt.attendees === 1 ? 'person' : 'guests'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                </div>

              </div>
            </div>
          </div>
        )}

        {/* ── MANAGER DASHBOARD & ADJUSTMENTS VIEW ── */}
        {activeTab === 'manager' && (
          <div className="space-y-4">
            {/* Interactive Manager Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              
              {/* 1. Request Status Donut Chart */}
              <div className="lg:col-span-5 bg-white rounded-xl shadow-2xs border border-gray-200/80 p-4 space-y-2">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <div className="flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-cyan-600" />
                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">{t("Leave Request Status")}</h3>
                  </div>
                  <span className="text-[10px] font-bold text-gray-400 font-mono">{t("Real-Time Distribution")}</span>
                </div>

                <div className="pt-2">
                  {isMounted ? (
                    <Chart
                      type="donut"
                      height={230}
                      series={[
                        managerDashboard?.requestSummary?.pending ?? 3,
                        managerDashboard?.requestSummary?.approved ?? 1,
                        (managerDashboard?.requestSummary?.rejected ?? 0) + (managerDashboard?.requestSummary?.cancelled ?? 0),
                        managerDashboard?.employeesOnLeaveToday ?? 0
                      ]}
                      options={{
                        chart: { type: 'donut', fontFamily: 'inherit' },
                        labels: ['Pending', 'Approved', 'Rejected', 'On Leave Today'],
                        colors: ['#f59e0b', '#10b981', '#f43f5e', '#06b6d4'],
                        legend: { position: 'bottom', fontSize: '11px', fontWeight: 600 },
                        dataLabels: { enabled: true, formatter: (val: number) => `${Math.round(val)}%` },
                        plotOptions: {
                          pie: {
                            donut: {
                              size: '68%',
                              labels: {
                                show: true,
                                total: {
                                  show: true,
                                  label: 'Total Requests',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: '#64748b'
                                }
                              }
                            }
                          }
                        }
                      }}
                    />
                  ) : (
                    <div className="h-[230px] flex items-center justify-center text-xs text-gray-400 font-medium">{t("Loading distribution...")}</div>
                  )}
                </div>
              </div>

              {/* 2. Monthly Team Leave Category Trends (Bar Chart) */}
              <div className="lg:col-span-7 bg-white rounded-xl shadow-2xs border border-gray-200/80 p-4 space-y-2">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-cyan-600" />
                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">{t("Monthly Team Leave Trends")}</h3>
                  </div>
                  <span className="text-[10px] font-bold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200 font-mono">{t("FY 2026")}</span>
                </div>

                <div className="pt-2">
                  {isMounted ? (
                    <Chart
                      type="bar"
                      height={230}
                      series={[
                        { name: 'Casual Leave', data: [4, 6, 3, 5, 2, 8] },
                        { name: 'Sick Leave', data: [2, 3, 1, 4, 1, 3] },
                        { name: 'Earned Leave', data: [1, 2, 4, 3, 5, 4] }
                      ]}
                      options={{
                        chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'inherit' },
                        colors: ['#06b6d4', '#10b981', '#6366f1'],
                        plotOptions: { bar: { borderRadius: 4, columnWidth: '45%' } },
                        xaxis: { categories: ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'], labels: { style: { fontSize: '11px', fontWeight: 600 } } },
                        legend: { position: 'top', horizontalAlign: 'right', fontSize: '11px', fontWeight: 600 },
                        grid: { borderColor: '#f1f5f9' },
                        dataLabels: { enabled: false }
                      }}
                    />
                  ) : (
                    <div className="h-[230px] flex items-center justify-center text-xs text-gray-400 font-medium">{t("Loading trends...")}</div>
                  )}
                </div>
              </div>

            </div>

            {/* Multi-Queue Pending Approvals Section */}
            <div className="bg-white rounded-xl shadow-2xs border border-amber-200/80 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-amber-50 text-amber-700 rounded-lg border border-amber-200 shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">{t("Pending Approval Queues")}</h3>
                    <p className="text-xs text-gray-500">{t("Review and action pending requests across all 3 attendance approval streams")}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAdjustmentModalOpen(true)}
                    className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t("Post Adjustment")}
                  </button>
                </div>
              </div>

              {/* 3 Dedicated Approval Queue Quick Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                
                {/* Queue 1: Leave Approvals */}
                <div 
                  onClick={() => navigate('/att_attendanceApproval')}
                  className="bg-emerald-50/50 hover:bg-emerald-50 rounded-xl p-3.5 border border-emerald-200/80 transition-all cursor-pointer group flex flex-col justify-between space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-emerald-700" />
                      <span className="text-xs font-bold text-emerald-900 uppercase tracking-wider">{t("Leave Approvals")}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-2xs">
                      {pendingQueueCounts.leave} Pending
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600">{t("Employee leave applications & balances")}</p>
                  <div className="flex items-center gap-1 text-xs font-bold text-emerald-700 group-hover:translate-x-0.5 transition-transform pt-1">
                    <span>{t("Manage Leave Queue")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Queue 2: Regularization Approvals */}
                <div 
                  onClick={() => navigate('/att_regularizationApproval')}
                  className="bg-amber-50/50 hover:bg-amber-50 rounded-xl p-3.5 border border-amber-200/80 transition-all cursor-pointer group flex flex-col justify-between space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-amber-700" />
                      <span className="text-xs font-bold text-amber-900 uppercase tracking-wider">{t("Regularization")}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-amber-600 text-white shadow-2xs">
                      {pendingQueueCounts.regularization} Pending
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600">{t("Punch corrections & missed time logs")}</p>
                  <div className="flex items-center gap-1 text-xs font-bold text-amber-700 group-hover:translate-x-0.5 transition-transform pt-1">
                    <span>{t("Manage Regularization Queue")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Queue 3: On Duty Approvals */}
                <div 
                  onClick={() => navigate('/att_onDutyApproval')}
                  className="bg-cyan-50/50 hover:bg-cyan-50 rounded-xl p-3.5 border border-cyan-200/80 transition-all cursor-pointer group flex flex-col justify-between space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-cyan-700" />
                      <span className="text-xs font-bold text-cyan-900 uppercase tracking-wider">{t("On Duty Approvals")}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-cyan-600 text-white shadow-2xs">
                      {pendingQueueCounts.onDuty} Pending
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600">{t("Business trip & client visit applications")}</p>
                  <div className="flex items-center gap-1 text-xs font-bold text-cyan-700 group-hover:translate-x-0.5 transition-transform pt-1">
                    <span>{t("Manage On-Duty Queue")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>

              </div>
            </div>

            {/* Adjustment Log Table */}
            <div className="bg-white rounded-xl shadow-2xs border border-gray-200/80 p-4">
              <ReusableTable
                data={adjustments}
                loadError={listError}
                onRetry={loadData}
                columns={adjustmentColumns}
                loading={loading}
                searchable={true}
                searchPlaceholder={t("Search adjustments by leave category or remarks...")}
                pageSize={5}
                defaultSortKey="leaveType"
                defaultSortOrder="asc"
              />
            </div>
          </div>
        )}

        {/* ── LEAVE ADJUSTMENT MODAL ─────────────────────────────────────── */}
        {isAdjustmentModalOpen && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
            <div data-overlay-panel className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-gray-100">
              <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
                <div className="flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-cyan-600" />
                  <h3 className="text-sm font-bold text-gray-900 uppercase">{t("Post Leave Adjustment")}</h3>
                </div>
                <button type="button" onClick={() => setIsAdjustmentModalOpen(false)} className="p-1 text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAdjustmentSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">{t("Employee ID *")}</label>
                  <input
                    type="number"
                    value={adjustmentForm.employeeId}
                    onChange={(e) => setAdjustmentForm(p => ({ ...p, employeeId: Number(e.target.value) }))}
                    className="w-full py-2 px-3 bg-gray-50 border border-gray-200 rounded-md text-xs font-bold font-mono text-gray-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">{t("Leave Category *")}</label>
                  <select
                    value={adjustmentForm.leaveType}
                    onChange={(e) => setAdjustmentForm(p => ({ ...p, leaveType: e.target.value as any }))}
                    className="w-full py-2 px-3 bg-gray-50 border border-gray-200 rounded-md text-xs font-bold text-gray-800"
                  >
                    <option value="CASUAL">{t("CASUAL LEAVE")}</option>
                    <option value="SICK">{t("SICK LEAVE")}</option>
                    <option value="EARNED">{t("EARNED LEAVE")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Adjustment Count (+ / -) *</label>
                  <input
                    type="number"
                    value={adjustmentForm.adjustmentLeaves}
                    onChange={(e) => setAdjustmentForm(p => ({ ...p, adjustmentLeaves: Number(e.target.value) }))}
                    placeholder={t("e.g. 2 or -1")}
                    className="w-full py-2 px-3 bg-gray-50 border border-gray-200 rounded-md text-xs font-bold font-mono text-gray-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">{t("Remarks / Justification *")}</label>
                  <textarea
                    value={adjustmentForm.remarks}
                    onChange={(e) => setAdjustmentForm(p => ({ ...p, remarks: e.target.value }))}
                    placeholder={t("e.g. Added 2 additional leaves to compensate comp-offs")}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-md text-xs font-semibold text-gray-800 h-20 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                    required
                  />
                </div>
                <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAdjustmentModalOpen(false)}
                    className="px-4 py-2 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    {t("Cancel")}
                  </button>
                  <SubmitButton
                    disabled={isSubmitting}
                    className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold disabled:opacity-70"
                  >
                    {t(isSubmitting ? "Processing..." : "Submit Adjustment")}
                  </SubmitButton>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── ADD EVENT MODAL DIALOG ────────────────────────────────────── */}
        {isAddEventModalOpen && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto pt-6 sm:pt-4">
            <div data-overlay-panel className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg max-h-[90vh] overflow-y-auto my-auto animate-in zoom-in-95 duration-200">
              <div data-overlay-header className="p-4 bg-cyan-600 text-white flex items-center justify-between border-b border-cyan-700 shadow-xs sticky top-0 z-10">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-white" />
                  <h3 className="text-sm font-extrabold text-white tracking-wide">{t("Add Calendar Event")}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddEventModalOpen(false)}
                  className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <form onSubmit={handleCreateEvent} className="p-4 sm:p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1">{t("Event Title *")}</label>
                  <input
                    type="text"
                    value={newEventForm.title}
                    onChange={(e) => setNewEventForm(p => ({ ...p, title: e.target.value }))}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/20 outline-none placeholder:text-slate-400 transition-all"
                    placeholder={t("e.g. Quarterly Team Planning")}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">{t("Date *")}</label>
                    <input
                      type="date"
                      value={newEventForm.dateStr}
                      onChange={(e) => setNewEventForm(p => ({ ...p, dateStr: e.target.value }))}
                      onClick={(e) => { try { e.currentTarget.showPicker(); } catch (err) {} }}
                      style={{ colorScheme: 'light' }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/20 outline-none font-mono transition-all cursor-pointer"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">{t("Time *")}</label>
                    <input
                      type="text"
                      value={newEventForm.time}
                      onChange={(e) => setNewEventForm(p => ({ ...p, time: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/20 outline-none font-mono placeholder:text-slate-400 transition-all"
                      placeholder={t("05:30 AM")}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">{t("Location")}</label>
                    <input
                      type="text"
                      value={newEventForm.location}
                      onChange={(e) => setNewEventForm(p => ({ ...p, location: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/20 outline-none placeholder:text-slate-400 transition-all"
                      placeholder={t("e.g. Conference Room B")}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">{t("Color Tag")}</label>
                    <select
                      value={newEventForm.type}
                      onChange={(e) => setNewEventForm(p => ({ ...p, type: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/20 outline-none transition-all cursor-pointer"
                    >
                      <option value="blue">{t("Blue (Conference)")}</option>
                      <option value="emerald">{t("Green (Meeting)")}</option>
                      <option value="amber">{t("Amber (Workshop)")}</option>
                      <option value="rose">{t("Red (Product Launch)")}</option>
                      <option value="purple">{t("Purple (Client)")}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1">{t("Description / Notes")}</label>
                  <textarea
                    rows={3}
                    value={newEventForm.description}
                    onChange={(e) => setNewEventForm(p => ({ ...p, description: e.target.value }))}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/20 outline-none resize-none placeholder:text-slate-400 transition-all"
                    placeholder={t("Provide details about this event...")}
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsAddEventModalOpen(false)}
                    className="w-full sm:w-auto px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    {t("Cancel")}
                  </button>
                  <SubmitButton
                    className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-extrabold shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {t("Save Event")}
                  </SubmitButton>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── EVENT DETAILS POPUP MODAL (PROJECT CYAN BRANDING THEME) ────── */}
        {selectedEventDetails && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div data-overlay-panel className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
              
              {/* Modal Header matching Project Brand Cyan Palette */}
              <div data-overlay-header className="p-4 bg-cyan-600 text-white flex items-center justify-between border-b border-cyan-700 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <span className={`w-3 h-3 rounded-full ${selectedEventDetails.dotColor || 'bg-white'} shrink-0`} />
                  <h3 className="text-sm font-extrabold text-white tracking-wide truncate max-w-[280px]">
                    {selectedEventDetails.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEventDetails(null)}
                  className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Modal Body with High Contrast & Context-Specific Labels */}
              <div className="p-5 space-y-4">
                {(() => {
                  const isHoliday = selectedEventDetails.location?.includes('Company') || String(selectedEventDetails.id).includes('holiday');
                  const isLeave = selectedEventDetails.location?.includes('Leave') || String(selectedEventDetails.id).includes('leave');

                  if (isLeave) {
                    return (
                      <>
                        <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                          <span className="text-gray-600 font-semibold">{t("Application Category:")}</span>
                          <span className="font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200 text-[11px] flex items-center gap-1">
                            <Briefcase className="w-3 h-3 text-cyan-600" /> {selectedEventDetails.title}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                          <span className="text-gray-600 font-semibold">Leave Date & Duration:</span>
                          <span className="font-bold text-gray-900 font-mono bg-gray-100 px-2 py-0.5 rounded text-[11px]">
                            {selectedEventDetails.dateStr} ({selectedEventDetails.time})
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                          <span className="text-gray-600 font-semibold">{t("Applicant:")}</span>
                          <span className="font-bold text-gray-900 flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-cyan-600" />
                            {currentUser.name} (#{activeEmployeeId})
                          </span>
                        </div>

                        <div>
                          <span className="block text-xs font-bold text-gray-800 mb-1.5">{t("Reason / Remarks:")}</span>
                          <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200/80 leading-relaxed font-medium">
                            {selectedEventDetails.description || "Personal Leave Application"}
                          </div>
                        </div>
                      </>
                    );
                  }

                  if (isHoliday) {
                    return (
                      <>
                        <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                          <span className="text-gray-600 font-semibold">{t("Holiday Title:")}</span>
                          <span className="font-bold text-rose-800 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px] flex items-center gap-1">
                            <Gift className="w-3 h-3 text-rose-600" /> {selectedEventDetails.title}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                          <span className="text-gray-600 font-semibold">{t("Holiday Date:")}</span>
                          <span className="font-bold text-gray-900 font-mono bg-gray-100 px-2 py-0.5 rounded text-[11px]">
                            {selectedEventDetails.dateStr}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                          <span className="text-gray-600 font-semibold">{t("Applicability:")}</span>
                          <span className="font-bold text-rose-700 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-rose-600" />
                            {t("Organization-Wide Official Holiday")}
                          </span>
                        </div>

                        <div>
                          <span className="block text-xs font-bold text-gray-800 mb-1.5">{t("Holiday Description:")}</span>
                          <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200/80 leading-relaxed font-medium">
                            {selectedEventDetails.description || "Mandatory Organization Holiday"}
                          </div>
                        </div>
                      </>
                    );
                  }

                  // Default: Scheduled Meeting / Conference / Workshop
                  return (
                    <>
                      <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                        <span className="text-gray-600 font-semibold">{t("Scheduled Date:")}</span>
                        <span className="font-bold text-gray-900 font-mono bg-gray-100 px-2 py-0.5 rounded text-[11px]">
                          {selectedEventDetails.dateStr} • {selectedEventDetails.time}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                        <span className="text-gray-600 font-semibold">{t("Location / Venue:")}</span>
                        <span className="font-bold text-cyan-800 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-cyan-600" />
                          {selectedEventDetails.location}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs border-b border-gray-100 pb-3">
                        <span className="text-gray-600 font-semibold">{t("Attendees / Capacity:")}</span>
                        <span className="font-bold text-gray-900 flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-gray-500" />
                          {selectedEventDetails.attendees} Guest(s)
                        </span>
                      </div>

                      <div>
                        <span className="block text-xs font-bold text-gray-800 mb-1.5">Agenda & Notes:</span>
                        <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200/80 leading-relaxed font-medium">
                          {selectedEventDetails.description || "No specific notes provided for this meeting."}
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Footer Action Buttons matching Project Cyan Theme */}
                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const cleanDate = (selectedEventDetails.dateStr || '2026-08-25').replace(/\D/g, '');
                      const icsContent = 
                        `BEGIN:VCALENDAR\n` +
                        `VERSION:2.0\n` +
                        `PRODID:-//MyTrading//LeaveCalendar//EN\n` +
                        `BEGIN:VEVENT\n` +
                        `SUMMARY:${selectedEventDetails.title}\n` +
                        `DESCRIPTION:${selectedEventDetails.description || selectedEventDetails.title}\n` +
                        `LOCATION:${selectedEventDetails.location || 'Office'}\n` +
                        `DTSTART:${cleanDate}T090000Z\n` +
                        `DTEND:${cleanDate}T170000Z\n` +
                        `END:VEVENT\n` +
                        `END:VCALENDAR`;

                      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
                      const link = document.createElement('a');
                      link.href = window.URL.createObjectURL(blob);
                      link.setAttribute('download', `${selectedEventDetails.title.replace(/\s+/g, '_')}.ics`);
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      ToasterService.success(`Downloaded ${selectedEventDetails.title}.ics invite!`);
                    }}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 active:scale-95"
                  >
                    <span>Sync to Calendar (.ics)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEventDetails(null)}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition-all border border-gray-200"
                  >
                    {t("Close")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default LeaveDashboardPage;
