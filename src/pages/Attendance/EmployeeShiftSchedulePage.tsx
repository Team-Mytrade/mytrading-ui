import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { 
  UserCheck, Calendar, Users, Edit2, Clock, 
  RotateCw, X, Search, CheckCircle2 
} from 'lucide-react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import { AddButton } from '../../components/common/AddButton';
import { TOOL_BUTTON } from '../Payroll/hrmsUi';
import PageMeta from '../../components/common/PageMeta';
import ReusableTable, { ColumnDef } from '../../components/common/Table';
import TableToolbar from '../../components/common/TableToolbar';
import { ToasterService } from '../../Services/ToasterService';
import { todayIso } from "../../utils/localDate";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";

import { t } from "../../i18n/i18n";
import SubmitButton from "../../components/common/SubmitButton";
import RosterSuggestion from "../../smartchecks/RosterSuggestion";
// Relative API Base URL (routing via Vite dev proxy)
const BASE_SCHEDULE_URL = '/v1/api/attendance/shiftShedules';

export interface EmployeeOption {
  id: number;
  name: string;
  code: string;
}

export interface ShiftOption {
  id: number;
  code: string;
  name: string;
  timings: string;
}

export interface AssignmentModel {
  id?: number;
  employeeId: number;
  employeeName?: string;
  shiftId: number;
  shiftName?: string;
  shiftCode?: string;
  timings?: string;
  effectiveFrom: string;
  effectiveTo: string;
}

export interface CurrentShiftModel {
  employeeId: number;
  employeeName?: string;
  shiftId: number;
  shiftName?: string;
  shiftCode?: string;
  startTime?: string;
  endTime?: string;
  workingHours?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
}

const EmployeeShiftSchedulePage: React.FC = () => {
  // Assigning and editing shifts is attendance administration: Attendance Users (create/edit for their own
  // requests) see the schedule but can't change it
  const { access } = useContext(AuthContext);
  const canCreate = hasPermission(access, "ATTENDANCE:ADMIN");
  const canUpdate = canCreate;
  // ── States ─────────────────────────────────────────────────────────────
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [shifts, setShifts] = useState<ShiftOption[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [assignments, setAssignments] = useState<AssignmentModel[]>([]);
  const [currentShiftInfo, setCurrentShiftInfo] = useState<CurrentShiftModel | null>(null);

  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal & Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<AssignmentModel | null>(null);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number>(() => {
    const saved = localStorage.getItem('last_selected_shift_emp_id');
    return saved ? Number(saved) : 0;
  });

  const handleSelectEmployee = (empId: number) => {
    setSelectedEmployeeId(empId);
    if (empId > 0) {
      localStorage.setItem('last_selected_shift_emp_id', String(empId));
    }
  };

  const [form, setForm] = useState<{
    employeeId: number;
    shiftId: number;
    effectiveFrom: string;
    effectiveTo: string;
  }>({
    employeeId: 0,
    shiftId: 0,
    effectiveFrom: todayIso(),
    effectiveTo: ''
  });

  // ── Error Helper ───────────────────────────────────────────────────────
  const handleApiError = (err: any, defaultMsg: string) => {
    const backendMsg = err.response?.data?.message || err.response?.data?.error || err.response?.data?.detail;
    ToasterService.error(backendMsg ? String(backendMsg) : defaultMsg);
  };

  // ── Initial Load: Employees & Shifts Dropdowns ─────────────────────────
  const fetchDropdowns = async () => {
    setListError(null);
    // 1. Employees Dropdown
    try {
      // Active employees through the attendance service (ATTENDANCE:VIEW is enough)
      const empRes = await axios.get('/v1/api/attendance/employees');
      if (Array.isArray(empRes.data) && empRes.data.length > 0) {
        const mappedEmps: EmployeeOption[] = empRes.data.map((e: any) => ({
          id: Number(e.id),
          name: e.name || `Employee #${e.id}`,
          code: e.employeeCode || ''
        }));
        setEmployees(mappedEmps);
        
        // Use saved selected ID or default to first employee
        const savedId = localStorage.getItem('last_selected_shift_emp_id');
        if (savedId && mappedEmps.some(e => e.id === Number(savedId))) {
          setSelectedEmployeeId(Number(savedId));
        } else if (mappedEmps.length > 0) {
          setSelectedEmployeeId(mappedEmps[0].id);
          localStorage.setItem('last_selected_shift_emp_id', String(mappedEmps[0].id));
        }
      }
    } catch (err) {
      setEmployees([]);
      // No employee can be chosen then, so no roster is listed either
      setListError(err);
      handleApiError(err, "Could not load the employee list.");
    }

    // 2. Active Shifts Dropdown
    try {
      const shiftRes = await axios.get('/v1/api/attendance/shifts/active');
      if (Array.isArray(shiftRes.data) && shiftRes.data.length > 0) {
        const mappedShifts = shiftRes.data.map((s: any) => ({
          id: Number(s.id),
          code: s.shiftCode || 'GEN',
          name: s.shiftName || 'General Shift',
          timings: `${s.startTime?.substring(0, 5) || '09:00'} - ${s.endTime?.substring(0, 5) || '18:00'}`
        }));
        setShifts(mappedShifts);
      }
    } catch (err) {
      setShifts([]);
      handleApiError(err, "Could not load the shifts.");
    }
  };

  // ── API 1 & 2: GET ALL SCHEDULES & GET CURRENT SHIFT FOR EMPLOYEE ──────
  // Endpoints: GET /v1/api/attendance/shiftShedules/employee/{empId}
  //            GET /v1/api/attendance/shiftShedules/employee/{empId}/current
  const loadEmployeeSchedules = async (empId: number) => {
    setListError(null);
    if (!empId) return;
    setLoading(true);

    // GET All Employee Assignments
    try {
      const res = await axios.get(`${BASE_SCHEDULE_URL}/employee/${empId}`);
      if (Array.isArray(res.data)) {
        setAssignments(res.data);
      } else {
        setAssignments([]);
      }
    } catch (err: any) {
      setListError(err);
      console.warn("Failed to load employee shift schedules:", err);
      setAssignments([]);
    }

    // GET Current Shift for Employee
    try {
      const curRes = await axios.get(`${BASE_SCHEDULE_URL}/employee/${empId}/current`);
      if (curRes.data && typeof curRes.data === 'object') {
        setCurrentShiftInfo(curRes.data);
      } else {
        setCurrentShiftInfo(null);
      }
    } catch {
      setCurrentShiftInfo(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDropdowns();
  }, []);

  useEffect(() => {
    if (selectedEmployeeId > 0) {
      loadEmployeeSchedules(selectedEmployeeId);
    }
  }, [selectedEmployeeId]);

  // ── API 3 & 4: CREATE / UPDATE SHIFT ASSIGNMENT ─────────────────────────
  // Create Endpoint: POST /v1/api/attendance/shiftShedules
  // Update Endpoint: PUT /v1/api/attendance/shiftShedules/{id}
  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.employeeId || !form.shiftId || !form.effectiveFrom) {
      ToasterService.error("Please choose the employee, the shift and the start date.");
      return;
    }
    if (form.effectiveTo && form.effectiveTo < form.effectiveFrom) {
      ToasterService.error("The end date can't be before the start date.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingAssignment?.id) {
        // PUT Update Assignment
        const updatePayload = {
          employeeId: Number(form.employeeId),
          shiftId: Number(form.shiftId),
          effectiveFrom: form.effectiveFrom,
          effectiveTo: form.effectiveTo || null
        };

        await axios.put(`${BASE_SCHEDULE_URL}/${editingAssignment.id}`, updatePayload);
        ToasterService.success("Employee shift assignment updated successfully!");
      } else {
        // POST Create Assignment
        const createPayload = {
          employeeId: Number(form.employeeId),
          shiftId: Number(form.shiftId),
          effectiveFrom: form.effectiveFrom,
          effectiveTo: form.effectiveTo || null
        };

        await axios.post(BASE_SCHEDULE_URL, createPayload);
        ToasterService.success("Shift assigned to employee successfully!");
      }

      setIsModalOpen(false);
      resetForm();
      loadEmployeeSchedules(form.employeeId);
    } catch (err: any) {
      handleApiError(err, "Failed to save employee shift schedule.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCreateModal = () => {
    setEditingAssignment(null);
    setForm({
      employeeId: selectedEmployeeId,
      shiftId: shifts[0]?.id || 0,
      effectiveFrom: todayIso(),
      effectiveTo: ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (a: AssignmentModel) => {
    setEditingAssignment(a);
    setForm({
      employeeId: a.employeeId,
      shiftId: a.shiftId,
      effectiveFrom: a.effectiveFrom,
      effectiveTo: a.effectiveTo || ''
    });
    setIsModalOpen(true);
  };

  const resetForm = () => {
    setEditingAssignment(null);
    setForm({
      employeeId: selectedEmployeeId,
      shiftId: shifts[0]?.id || 0,
      effectiveFrom: todayIso(),
      effectiveTo: ''
    });
  };

  // ── Table Column Definitions ───────────────────────────────────────────
  const columns: ColumnDef<AssignmentModel>[] = [
    {
      key: 'employeeId',
      label: 'Employee',
      sortable: true,
      render: (row) => {
        const emp = employees.find(e => e.id === row.employeeId);
        const name = row.employeeName || emp?.name || 'Employee';
        return (
          <div>
            <span className="font-bold text-xs text-gray-900 dark:text-white block">
              {name}
            </span>
          </div>
        );
      }
    },
    {
      key: 'shiftId',
      label: 'Shift',
      sortable: true,
      render: (row) => (
        <div>
          <span className="font-bold text-xs text-slate-800 dark:text-gray-100 block">
            {row.shiftName || `Shift #${row.shiftId}`}
          </span>
          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono">
            {row.shiftCode ? `Code: ${row.shiftCode}` : ''} {row.timings ? `(${row.timings})` : ''}
          </span>
        </div>
      )
    },
    {
      key: 'effectiveFrom',
      label: 'Effective Range',
      sortable: true,
      render: (row) => (
        <span className="text-xs font-mono font-semibold text-slate-700 dark:text-gray-300">
          {row.effectiveFrom} <span className="text-gray-400 dark:text-gray-500">{t("to")}</span> {row.effectiveTo || 'ongoing'}
        </span>
      )
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {canUpdate && (<button
            type="button"
            onClick={() => openEditModal(row)}
            className="p-1.5 bg-cyan-50 hover:bg-cyan-100 dark:bg-transparent dark:hover:bg-[#222222] border border-cyan-200 dark:border-transparent rounded-lg text-cyan-700 dark:text-gray-400 dark:hover:text-cyan-400 transition-colors cursor-pointer"
            title={t("Edit Assignment")}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>)}
        </div>
      )
    }
  ];

  return (
    <>
      <PageMeta title={t("Employee Shift Schedule")} description="Assign and manage work shifts for employees" />
      <PageBreadcrumb
        pageTitle="Employee Shift Schedule"
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => loadEmployeeSchedules(selectedEmployeeId)} className={TOOL_BUTTON} title={t("Refresh Roster")}>
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-600 dark:text-cyan-400' : ''}`} />
              {t("Refresh")}
            </button>
            {canCreate && <AddButton onClick={openCreateModal} label={t("Assign Shift")} />}
          </div>
        }
      />

      <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200 space-y-4">

        {/* Employee Selector Bar & Active Shift Status Card */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="bg-white dark:bg-[#191919] p-4 rounded-xl shadow-2xs border border-gray-200/80 dark:border-transparent space-y-2">
            <label className="block text-xs font-bold text-slate-800 dark:text-gray-300 uppercase tracking-wider">{t("Select Employee")}</label>
            <select
              value={selectedEmployeeId}
              onChange={(e) => handleSelectEmployee(Number(e.target.value))}
              className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-transparent rounded-xl text-xs font-bold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
            >
              {employees.map(e => (
                <option key={e.id} value={e.id} className="dark:bg-[#222222]">
                  {e.name} {e.code ? `(${e.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Active Current Shift Card */}
          <div className="md:col-span-2 bg-white dark:bg-[#191919] p-4 rounded-xl shadow-2xs border border-gray-200/80 dark:border-transparent flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${currentShiftInfo ? 'bg-emerald-50 dark:bg-[#222222] text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-transparent' : 'bg-amber-50 dark:bg-[#222222] text-amber-700 dark:text-gray-400 border-amber-200 dark:border-transparent'}`}>
                {currentShiftInfo ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider block">{t("Active Current Shift")}</span>
                  {currentShiftInfo ? (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-transparent dark:text-gray-300 dark:border-transparent text-[10px] font-bold uppercase">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {t("Active")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 dark:bg-transparent dark:text-gray-400 dark:border-transparent text-[10px] font-bold uppercase">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      {t("Unassigned / Out of Shift")}
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {currentShiftInfo ? (currentShiftInfo.shiftName || `Shift #${currentShiftInfo.shiftId}`) : 'No active shift assigned'}
                </h3>
                {currentShiftInfo && (
                  <div className="flex items-center gap-3 mt-1 text-[11px] font-mono flex-wrap">
                    {currentShiftInfo.shiftCode && (
                      <span className="px-1.5 py-0.5 bg-cyan-50 dark:bg-transparent text-cyan-800 dark:text-gray-300 border border-cyan-200 dark:border-transparent rounded-md text-[10px] font-bold">
                        {t("Code:")} {currentShiftInfo.shiftCode}
                      </span>
                    )}
                    {currentShiftInfo.startTime && (
                      <span className="text-cyan-700 dark:text-gray-300 font-semibold">
                        {t("Timings:")} {currentShiftInfo.startTime} - {currentShiftInfo.endTime}
                      </span>
                    )}
                    {currentShiftInfo.effectiveTo && (
                      <span className="text-slate-500 dark:text-gray-400">
                        {t("Effective till:")} <span className="font-bold text-slate-700 dark:text-gray-200">{currentShiftInfo.effectiveTo}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Week roster of a shift (smart check attendance.roster; shows nothing while it is off) */}
        <RosterSuggestion />

        {/* Assignments Master Table */}
        <div className="bg-white dark:bg-[#191919] rounded-xl shadow-2xs border border-gray-200/80 dark:border-transparent p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{t("Shift Roster")}</h3>
            <TableToolbar onRefresh={() => loadEmployeeSchedules(selectedEmployeeId)} />
          </div>
          <ReusableTable
            data={assignments}
            loadError={listError} onRetry={() => (selectedEmployeeId > 0 ? loadEmployeeSchedules(selectedEmployeeId) : fetchDropdowns())}
            columns={columns}
            loading={loading}
            pageSize={10}
            defaultSortKey="effectiveFrom"
            defaultSortOrder="desc"
          />
        </div>

      </div>

      {/* ── MODAL: ASSIGN / EDIT EMPLOYEE SHIFT ──────────────────────────── */}
      {isModalOpen && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-2xl max-w-md w-full p-5 shadow-2xl border border-gray-100 dark:border-transparent space-y-4 text-slate-900 dark:text-white">
            <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#2a2a2a]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">
                  {t(editingAssignment ? 'Edit Shift Schedule' : 'Assign Shift to Employee')}
                </h3>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAssignment} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">{t("Employee *")}</label>
                <select
                  value={form.employeeId}
                  onChange={(e) => setForm(p => ({ ...p, employeeId: Number(e.target.value) }))}
                  className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-xl text-xs font-semibold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
                  required
                >
                  {employees.map(e => (
                    <option key={e.id} value={e.id} className="dark:bg-[#222222]">
                      {e.name} {e.code ? `(${e.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">{t("Select Shift *")}</label>
                <select
                  value={form.shiftId}
                  onChange={(e) => setForm(p => ({ ...p, shiftId: Number(e.target.value) }))}
                  className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-xl text-xs font-semibold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
                  required
                >
                  {shifts.map(s => (
                    <option key={s.id} value={s.id} className="dark:bg-[#222222]">
                      {s.name} ({s.code}) - [{s.timings}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">{t("Effective From *")}</label>
                  <input
                    type="date"
                    value={form.effectiveFrom}
                    onChange={(e) => setForm(p => ({ ...p, effectiveFrom: e.target.value }))}
                    onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* not allowed */ } }}
                    className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-xl text-xs font-mono font-semibold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">Effective To (blank = ongoing)</label>
                  <input
                    type="date"
                    value={form.effectiveTo}
                    min={form.effectiveFrom}
                    onChange={(e) => setForm(p => ({ ...p, effectiveTo: e.target.value }))}
                    onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* not allowed */ } }}
                    className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-xl text-xs font-mono font-semibold text-gray-800 dark:text-white focus:bg-white dark:focus:bg-[#191919] focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-[#303030] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-200 dark:border-[#303030] rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  {t("Cancel")}
                </button>
                <SubmitButton
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 active:scale-95 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-70 transition-all cursor-pointer"
                >
                  {isSubmitting ? "Saving..." : (editingAssignment ? "Update Schedule" : "Assign Shift")}
                </SubmitButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default EmployeeShiftSchedulePage;
