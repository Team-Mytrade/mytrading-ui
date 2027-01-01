import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  FileText, Edit2, Trash2, CheckCircle2, 
  X, Users, Layers, AlertCircle, Eye, Calendar
} from 'lucide-react';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import { AddButton } from '../../components/common/AddButton';
import PageMeta from '../../components/common/PageMeta';
import ReusableTable, { ColumnDef } from '../../components/common/Table';
import TableToolbar from '../../components/common/TableToolbar';
import { ToasterService } from '../../Services/ToasterService';
import { useAttendanceSetupRights } from "../../access/useAttendanceSetupRights";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import { apiError, LEAVE_TYPE_LABELS, leaveTypeLabel } from "./attendanceApi";
import { LEAVE_POLICY_TEMPLATES, LeavePolicyTemplate, policyFromTemplate } from "./leavePolicyTemplates";

import { t } from "../../i18n/i18n";
import SubmitButton from "../../components/common/SubmitButton";
const LEAVE_POLICY_ENDPOINT = '/v1/api/attendance/leave-policies';
const ASSIGN_POLICY_ENDPOINT = '/v1/api/attendance/employee-leave-balances/assign-policy';

export interface PolicyDetailItem {
  id?: number;
  leaveType: string;
  allocatedLeaves: number;
  carryForwardAllowed: boolean;
  maxCarryForward: number;
  allowNegativeBalance?: boolean;
  encashmentAllowed?: boolean;
  negativeBalanceAllowed?: boolean;
  documentRequired?: boolean;
  minimumServiceMonths?: number | null;
  // From this many years of service the days per year are longServiceLeaves instead (both empty: the same for everyone)
  longServiceYears?: number | null;
  longServiceLeaves?: number | null;
  // UPFRONT (all at the year start), MONTHLY or QUARTERLY
  accrualFrequency?: 'UPFRONT' | 'MONTHLY' | 'QUARTERLY';
  // An up-front allocation is reduced for someone joining during the year
  proRataOnJoining?: boolean;
  // Weekly offs / holidays between leave days count as leave
  sandwichRule?: boolean;
  // Compensatory off lapses this many days after the day worked (0 = never)
  compOffValidityDays?: number | null;
  // Compensatory off can be requested up to this many days after the day worked (0 = no limit)
  compOffRequestWindowDays?: number | null;
  active?: boolean;
}

/** A company leave type (Attendance → Leave Types). */
interface CompanyLeaveType {
  code: string;
  name: string;
  paid?: boolean;
  active?: boolean;
}

// Everything the server keeps for a leave type in a policy
const detailPayload = (d: PolicyDetailItem) => ({
  id: d.id,
  leaveType: d.leaveType,
  allocatedLeaves: Number(d.allocatedLeaves),
  carryForwardAllowed: Boolean(d.carryForwardAllowed),
  maxCarryForward: Number(d.maxCarryForward),
  encashmentAllowed: Boolean(d.encashmentAllowed),
  negativeBalanceAllowed: Boolean(d.negativeBalanceAllowed ?? d.allowNegativeBalance),
  documentRequired: Boolean(d.documentRequired),
  minimumServiceMonths: d.minimumServiceMonths ?? null,
  longServiceYears: d.longServiceYears ?? null,
  longServiceLeaves: d.longServiceLeaves ?? null,
  accrualFrequency: d.accrualFrequency || 'UPFRONT',
  proRataOnJoining: Boolean(d.proRataOnJoining),
  sandwichRule: Boolean(d.sandwichRule),
  compOffValidityDays: d.compOffValidityDays ?? null,
  compOffRequestWindowDays: d.compOffRequestWindowDays ?? null,
  active: d.active !== false,
});

/** The days a year, with the days after long service where the policy gives more then. */
const yearlyDays = (d: PolicyDetailItem): string =>
  d.longServiceYears && d.longServiceLeaves
    ? t("{days} ({more} from {years} years of service)", { days: d.allocatedLeaves, more: d.longServiceLeaves, years: d.longServiceYears })
    : String(d.allocatedLeaves);

/** What is wrong with a leave type's days after long service, as the server checks it. */
const longServiceProblem = (d: PolicyDetailItem): string => {
  const years = d.longServiceYears ?? null;
  const days = d.longServiceLeaves ?? null;
  if (years === null && days === null) return "";
  if (years === null || days === null) return "For more days after long service, enter both the years and the days.";
  if (years < 1 || years > 40) return "Long service must be 1 to 40 years.";
  return days <= Number(d.allocatedLeaves) || days > 366 ? "The days after long service must be more than the days per year, up to 366." : "";
};

export interface LeavePolicyModel {
  id?: number;
  policyCode: string;
  policyName: string;
  financialYear: number | string;
  effectiveFrom: string;
  effectiveTo: string;
  description: string;
  active: boolean;
  /** Cancelling an approved leave waits for the approver (off: the employee cancels it directly). */
  cancellationNeedsApproval?: boolean;
  /** Employees may ask to cancel an approved comp-off while unused; their approver decides (off by default). */
  allowCompOffCancellation?: boolean;
  policyDetails: PolicyDetailItem[];
  [key: string]: any;
}

export interface EmployeeOption {
  id: number;
  name: string;
  code: string;
}

const LeavePolicyPage: React.FC = () => {
  // Changing the attendance set-up is for Attendance administrators; everyone else reads it
  const { canCreate, canDelete, canUpdate } = useAttendanceSetupRights();
  const { confirmState, confirm, handleConfirm, handleCancel } = useConfirmDialog();
  const [listError, setListError] = useState<unknown>(null);
  const [policies, setPolicies] = useState<LeavePolicyModel[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(false);

  // Modals & Drawers
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<LeavePolicyModel | null>(null);
  const [viewingPolicy, setViewingPolicy] = useState<LeavePolicyModel | null>(null);
  
  // Assign Policy Drawer
  const [assigningPolicy, setAssigningPolicy] = useState<LeavePolicyModel | null>(null);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<number[]>([]);
  const [isAssignSubmitting, setIsAssignSubmitting] = useState(false);

  // Form State
  const [form, setForm] = useState<LeavePolicyModel>({
    policyCode: "FY2026_STD",
    policyName: "FY 2026 Standard Policy",
    financialYear: 2026,
    effectiveFrom: "2026-04-01",
    effectiveTo: "2027-03-31",
    description: "Standard leave policy for all employees",
    active: true,
    policyDetails: [
      { leaveType: "CASUAL", allocatedLeaves: 12, carryForwardAllowed: false, maxCarryForward: 0, allowNegativeBalance: false },
      { leaveType: "SICK", allocatedLeaves: 12, carryForwardAllowed: false, maxCarryForward: 0, allowNegativeBalance: false },
      { leaveType: "EARNED", allocatedLeaves: 18, carryForwardAllowed: true, maxCarryForward: 30, allowNegativeBalance: false }
    ]
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ── Helper Requests ───────────────────────────────────────────────────
  const getApi = async (urlSuffix: string = '') => {
    return await axios.get(`${LEAVE_POLICY_ENDPOINT}${urlSuffix}`);
  };

  const postApi = async (payload: any) => {
    return await axios.post(LEAVE_POLICY_ENDPOINT, payload);
  };

  const putApi = async (id: number, payload: any) => {
    return await axios.put(`${LEAVE_POLICY_ENDPOINT}/${id}`, payload);
  };

  const deleteApi = async (id: number) => {
    return await axios.delete(`${LEAVE_POLICY_ENDPOINT}/${id}`);
  };

  // ── Load Policies & Employees ─────────────────────────────────────────
  const fetchPolicies = async () => {
    setListError(null);
    setLoading(true);
    try {
      const res = await getApi();
      if (Array.isArray(res.data)) {
        const cleaned = res.data.map((p: any) => {
          const fromD = p.effectiveFrom || '';
          const toD = p.effectiveTo || '';
          const effectiveStr = fromD ? `${fromD}${toD && toD !== fromD ? ` to ${toD}` : ''}` : 'N/A';

          const statusStr = p.active !== false ? 'Active' : 'Inactive';
          const fyStr = p.financialYear ? `FY ${p.financialYear}` : undefined;

          // Format policyDetails (leave types & quotas) into clean, concise string badges
          const detailsList = Array.isArray(p.policyDetails) ? p.policyDetails : [];
          const leaveAllocations = detailsList.length > 0 ? detailsList.map((d: any) => {
            const type = String(d.leaveType || 'LEAVE').toUpperCase();
            const leaves = d.allocatedLeaves ?? 0;
            const cf = d.carryForwardAllowed ? ` (Max CF: ${d.maxCarryForward ?? 0})` : '';
            return `${type}: ${leaves} days${cf}`;
          }) : undefined;

          // The first 4 scalar properties will become the top 4 highlight summary metrics in Table drawer:
          // 1. policyCode -> POLICY CODE
          // 2. policyName -> POLICY NAME
          // 3. effectivePeriod -> EFFECTIVE PERIOD
          // 4. status -> STATUS
          const rowItem: Record<string, any> = {
            id: p.id,
            policyCode: p.policyCode,
            policyName: p.policyName,
            effectivePeriod: effectiveStr,
            status: statusStr,
          };

          if (fyStr) rowItem.financialYear = fyStr;
          if (p.description) rowItem.description = p.description;
          if (leaveAllocations && leaveAllocations.length > 0) {
            rowItem.leaveAllocations = leaveAllocations;
          }

          // Attach raw reference non-enumerably so Table.tsx's Object.keys() does NOT inspect it
          Object.defineProperty(rowItem, '_raw', {
            value: p,
            enumerable: false,
            writable: true,
          });

          return rowItem;
        });

        setPolicies(cleaned as LeavePolicyModel[]);
      } else {
        setPolicies([]);
      }
    } catch (err) {
      setListError(err);
      setPolicies([]);
      ToasterService.error(apiError(err, "Could not load leave policies."));
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      // Active employees through the attendance service (ATTENDANCE:VIEW is enough)
      const res = await axios.get('/v1/api/attendance/employees');
      if (Array.isArray(res.data)) {
        setEmployees(res.data.map((e: any) => ({
          id: Number(e.id),
          name: e.name || `Employee #${e.id}`,
          code: e.employeeCode || ''
        })));
      }
    } catch (err) {
      ToasterService.error(apiError(err, "Could not load the employee list."));
    }
  };

  // The company's own leave types (falls back to the built-in list if they can't be loaded)
  const [companyTypes, setCompanyTypes] = useState<CompanyLeaveType[]>([]);
  const typeName = (code: string) => companyTypes.find((c) => c.code === code)?.name || `${leaveTypeLabel(code)} leave`;

  useEffect(() => {
    fetchPolicies();
    fetchEmployees();
    axios.get<CompanyLeaveType[]>('/v1/api/attendance/leave-types')
      .then((res) => setCompanyTypes(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCompanyTypes([]));
  }, []);

  // ── Validation ────────────────────────────────────────────────────────
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!form.policyCode.trim()) errors.policyCode = "Policy Code is required.";
    if (!form.policyName.trim()) errors.policyName = "Policy Name is required.";
    if (!form.effectiveFrom) errors.effectiveFrom = "Effective From date is required.";
    if (!form.effectiveTo) errors.effectiveTo = "Effective To date is required.";
    if (form.effectiveFrom && form.effectiveTo && form.effectiveTo < form.effectiveFrom) errors.effectiveTo = "Effective To must be after Effective From.";
    if (!form.policyDetails.length) errors.policyDetails = "Add at least one leave type.";
    if (new Set(form.policyDetails.map((d) => d.leaveType)).size !== form.policyDetails.length) errors.policyDetails = "Each leave type can appear only once.";
    if (form.policyDetails.some((d) => d.allocatedLeaves === null || d.allocatedLeaves === undefined || Number(d.allocatedLeaves) < 0)) errors.policyDetails = "Days per year can't be negative.";
    const longService = form.policyDetails.map(longServiceProblem).find(Boolean);
    if (longService) errors.policyDetails = longService;

    setFormErrors(errors);
    // The form has no inline error slots; show the first problem
    const first = Object.values(errors)[0];
    if (first) ToasterService.error(first);
    return Object.keys(errors).length === 0;
  };

  // ── Submit Policy ─────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setIsSubmitting(true);

      if (editingPolicy?.id) {
        // PUT /v1/api/attendance/leave-policies/{id}
        const putPayload = {
          id: editingPolicy.id,
          policyCode: form.policyCode.trim().toUpperCase(),
          policyName: form.policyName.trim(),
          financialYear: Number(form.financialYear),
          effectiveFrom: form.effectiveFrom,
          effectiveTo: form.effectiveTo,
          description: form.description,
          active: Boolean(form.active),
          cancellationNeedsApproval: Boolean(form.cancellationNeedsApproval),
          allowCompOffCancellation: Boolean(form.allowCompOffCancellation),
          policyDetails: form.policyDetails.map(detailPayload)
        };

        await putApi(editingPolicy.id, putPayload);
        ToasterService.success("Leave policy updated. Balances already given to employees keep their days; adjust them if needed.");
        setEditingPolicy(null);
        setIsModalOpen(false);
        fetchPolicies();
      } else {
        // POST /v1/api/attendance/leave-policies
        const postPayload = {
          policyCode: form.policyCode.trim().toUpperCase(),
          policyName: form.policyName.trim(),
          financialYear: Number(form.financialYear),
          effectiveFrom: form.effectiveFrom,
          effectiveTo: form.effectiveTo,
          description: form.description,
          active: Boolean(form.active),
          cancellationNeedsApproval: Boolean(form.cancellationNeedsApproval),
          allowCompOffCancellation: Boolean(form.allowCompOffCancellation),
          policyDetails: form.policyDetails.map((d) => ({ ...detailPayload(d), id: undefined, active: true }))
        };

        await postApi(postPayload);
        ToasterService.success("Leave policy created. Assign it to employees to give them balances.");
        setIsModalOpen(false);
        fetchPolicies();
      }

      resetForm();
    } catch (err: any) {
      ToasterService.error(apiError(err, "Failed to save leave policy."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setForm({
      policyCode: "FY2026_STD",
      policyName: "FY 2026 Standard Policy",
      financialYear: 2026,
      effectiveFrom: "2026-04-01",
      effectiveTo: "2027-03-31",
      description: "Standard leave policy for all employees",
      active: true,
      policyDetails: [
        { leaveType: "CASUAL", allocatedLeaves: 12, carryForwardAllowed: false, maxCarryForward: 0, allowNegativeBalance: false },
        { leaveType: "SICK", allocatedLeaves: 12, carryForwardAllowed: false, maxCarryForward: 0, allowNegativeBalance: false },
        { leaveType: "EARNED", allocatedLeaves: 18, carryForwardAllowed: true, maxCarryForward: 30, allowNegativeBalance: false }
      ]
    });
    setFormErrors({});
  };

  const availableLeaveTypes = (companyTypes.length ? companyTypes.filter((c) => c.active !== false).map((c) => c.code) : Object.keys(LEAVE_TYPE_LABELS))
    .filter((t) => !form.policyDetails.some((d) => d.leaveType === t));
  const addLeaveType = (leaveType: string) =>
    setForm((p) => ({ ...p, policyDetails: [...p.policyDetails, { leaveType, allocatedLeaves: 0, carryForwardAllowed: false, maxCarryForward: 0, allowNegativeBalance: false }] }));
  const removeLeaveType = (leaveType: string) =>
    setForm((p) => ({ ...p, policyDetails: p.policyDetails.filter((d) => d.leaveType !== leaveType) }));

  const openCreateModal = () => {
    resetForm();
    setTemplate("STANDARD");
    setEditingPolicy(null);
    setIsModalOpen(true);
  };

  // A new policy can start from the statutory leave of the UAE or Saudi Arabia
  const [template, setTemplate] = useState<LeavePolicyTemplate>("STANDARD");
  const applyTemplate = (value: LeavePolicyTemplate) => {
    setTemplate(value);
    setForm(policyFromTemplate(value));
    setFormErrors({});
  };

  const openEditModal = (p: LeavePolicyModel) => {
    const raw = (p as any)._raw || p;
    setEditingPolicy(raw);
    const rawFy = raw.financialYear;
    const fyNum = typeof rawFy === 'number' ? rawFy : Number(String(rawFy || '').replace(/\D/g, '')) || new Date().getFullYear();
    setForm({
      policyCode: raw.policyCode,
      policyName: raw.policyName,
      financialYear: fyNum,
      effectiveFrom: raw.effectiveFrom,
      effectiveTo: raw.effectiveTo,
      description: raw.description || "",
      active: raw.active !== false,
      cancellationNeedsApproval: raw.cancellationNeedsApproval === true,
      allowCompOffCancellation: raw.allowCompOffCancellation === true,
      policyDetails: raw.policyDetails || []
    });
    setFormErrors({});
  };

  const handleDeletePolicy = async (id: number) => {
    const policy = policies.find((p) => p.id === id);
    const ok = await confirm({
      title: t("Delete leave policy"),
      message: `Delete ${policy?.policyName ?? "this leave policy"}? A policy already given to employees is switched off instead, and their balances stay.`,
      confirmLabel: t("Delete"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      await deleteApi(id);
      // Given to employees: kept (inactive) for their balances; otherwise gone
      const after = await getApi().catch(() => null);
      const kept = Array.isArray(after?.data) && after!.data.some((p: any) => p.id === id);
      ToasterService.success(kept
        ? "Leave policy switched off: it is given to employees, so it stays (inactive) for their balances."
        : "Leave policy deleted.");
      fetchPolicies();
    } catch (err: any) {
      ToasterService.error(apiError(err, "Could not delete the leave policy."));
    }
  };

  // ── Assign Policy Submission ──────────────────────────────────────────
  const handleAssignPolicySubmit = async () => {
    if (!assigningPolicy?.id || selectedEmployeeIds.length === 0) {
      return ToasterService.error("Please select at least one employee.");
    }

    try {
      setIsAssignSubmitting(true);
      const payload = {
        employeeIds: selectedEmployeeIds,
        leavePolicyId: assigningPolicy.id
      };

      const res = await axios.post(ASSIGN_POLICY_ENDPOINT, payload);
      const assigned = Number(res.data?.assignedEmployees ?? 0);
      const failed: any[] = Array.isArray(res.data?.failedEmployees) ? res.data.failedEmployees : [];

      if (assigned) ToasterService.success(`Leave balances created for ${assigned} employee(s).`);
      failed.forEach((f) => {
        const name = employees.find((e) => e.id === f.employeeId)?.name || f.employeeName || `Employee #${f.employeeId}`;
        ToasterService.error(`${name}: ${f.reason}`);
      });
      if (!failed.length) {
        setAssigningPolicy(null);
        setSelectedEmployeeIds([]);
      } else {
        setSelectedEmployeeIds(failed.map((f) => Number(f.employeeId)));
      }
    } catch (err: any) {
      ToasterService.error(apiError(err, "Failed to assign policy."));
    } finally {
      setIsAssignSubmitting(false);
    }
  };

  // ── Table Column Definitions ──────────────────────────────────────────
  const columns: ColumnDef<LeavePolicyModel>[] = [
    {
      key: 'policyCode',
      label: 'Policy Code',
      sortable: true,
      render: (row) => (
        <span className="font-mono font-bold text-xs text-cyan-700 dark:text-gray-300 bg-cyan-50/80 dark:bg-transparent px-2 py-1 rounded border border-cyan-200/70 dark:border-transparent whitespace-nowrap">
          {row.policyCode}
        </span>
      )
    },
    {
      key: 'policyName',
      label: 'Policy Name',
      sortable: true,
      render: (row) => (
        <div>
          <span className="font-bold text-xs text-gray-900 dark:text-white block">{row.policyName}</span>
          <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono">
            {row.financialYear ? (String(row.financialYear).startsWith('FY') ? String(row.financialYear) : `FY ${row.financialYear}`) : 'FY 2026'}
          </span>
        </div>
      )
    },
    {
      key: 'effectivePeriod',
      label: 'Effective Period',
      sortable: true,
      sortValueGetter: (row) => row.effectivePeriod || row.effectiveFrom || '',
      render: (row) => (
        <span className="font-mono text-xs font-medium text-gray-600 dark:text-gray-300 bg-slate-50 dark:bg-transparent border border-slate-200/80 dark:border-transparent px-2.5 py-1 rounded-md whitespace-nowrap inline-flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500 shrink-0" />
          {row.effectivePeriod || (row.effectiveFrom ? `${row.effectiveFrom} → ${row.effectiveTo || ''}` : 'N/A')}
        </span>
      )
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => {
        // The row's status comes from the policy's active flag (fetchPolicies); rows carry no "active" of their own,
        // so reading one made every policy look active, even one switched off by Delete
        const isActive = row.status ? row.status === 'Active' : row.active !== false;
        return (
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border ${
            isActive
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-transparent dark:text-gray-300 dark:border-transparent'
              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-transparent dark:text-gray-400 dark:border-transparent'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            {t(isActive ? 'Active' : 'Inactive')}
          </span>
        );
      }
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setViewingPolicy((row as LeavePolicyModel)._raw || row)}
            className="p-1.5 bg-gray-50 hover:bg-gray-100 dark:bg-transparent dark:hover:bg-[#222222] border border-gray-200/80 dark:border-transparent rounded-lg text-gray-600 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
            title={t("View Policy Details")}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canUpdate && (<button
            type="button"
            onClick={() => openEditModal(row)}
            className="p-1.5 bg-cyan-50 hover:bg-cyan-100 dark:bg-transparent dark:hover:bg-[#222222] border border-cyan-200 dark:border-transparent text-cyan-700 dark:text-gray-400 dark:hover:text-cyan-400 rounded-lg transition-colors"
            title={t("Edit Policy")}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>)}
          <button
            type="button"
            onClick={() => {
              const raw = (row as any)._raw || row;
              setAssigningPolicy(raw);
              // Nobody is picked in advance (an employee id used to be hard-coded here)
              setSelectedEmployeeIds([]);
            }}
            className="p-1.5 bg-purple-50 hover:bg-purple-100 dark:bg-transparent dark:hover:bg-[#222222] border border-purple-200 dark:border-transparent text-purple-700 dark:text-gray-400 dark:hover:text-white rounded-lg transition-colors"
            title={t("Assign Policy to Employees")}
            aria-label={t("Assign Policy to Employees")}
          >
            <Users className="w-3.5 h-3.5" />
          </button>
          {row.id && (
            canDelete && <button
              type="button"
              onClick={() => handleDeletePolicy(row.id!)}
              className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-transparent dark:hover:bg-[#222222] border border-rose-200 dark:border-transparent text-rose-700 dark:text-gray-400 dark:hover:text-rose-400 rounded-lg transition-colors"
              title={t("Delete Policy")}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )
    }
  ];

  return (
    <>
      <PageMeta title={t("Leave Policy Management")} description="Create, edit, and assign leave policies to employees" />
      <PageBreadcrumb
        pageTitle="Leave Policy Management"
        actions={canCreate ? <AddButton onClick={openCreateModal} label={t("Create Leave Policy")} /> : undefined}
      />

      <div className="max-w-6xl mx-auto pb-6 animate-in fade-in duration-200 space-y-4">

        {/* Policy List Table */}
        <div className="bg-white dark:bg-[#191919] rounded-xl shadow-2xs border border-gray-200/80 dark:border-transparent p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{t("All Leave Policies")}</h3>
            <TableToolbar onRefresh={fetchPolicies} />
          </div>
          <ReusableTable
            data={policies}
            loadError={listError}
            onRetry={fetchPolicies}
            columns={columns}
            loading={loading}
            pageSize={10}
            defaultSortKey="policyCode"
            defaultSortOrder="asc"
            rowDetailsTitle={(row) => `${row.policyName} (${row.policyCode})`}
            rowDetailsSubtitle={t("Leave allocations, quotas, and validity period")}
          />
        </div>

        {/* ── CREATE / EDIT POLICY MODAL ───────────────────────────────────── */}
        {(isModalOpen || editingPolicy) && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-xl max-w-3xl w-full p-5 shadow-2xl border border-gray-100 dark:border-[#303030] text-gray-900 dark:text-white">
              
              <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#303030] mb-4">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">
                    {editingPolicy ? `Edit Leave Policy #${editingPolicy.id}` : t("Create Leave Policy")}
                  </h3>
                </div>
                <button type="button" onClick={() => { setIsModalOpen(false); setEditingPolicy(null); }} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {!editingPolicy && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-100 bg-cyan-50/60 px-3 py-2 dark:border-[#303030] dark:bg-[#222222]">
                    <label htmlFor="leave-policy-template" className="text-xs font-semibold text-gray-700 dark:text-gray-300">{t("Start from")}</label>
                    <select id="leave-policy-template" value={template} onChange={(e) => applyTemplate(e.target.value as LeavePolicyTemplate)}
                      className="h-8 rounded-lg border border-slate-300 bg-white py-0 pl-2 pr-8 text-xs leading-[30px] dark:border-gray-700 dark:bg-[#191919] dark:text-white">
                      {LEAVE_POLICY_TEMPLATES.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
                    </select>
                    {template !== "STANDARD" && (
                      <span className="text-[11px] text-gray-600 dark:text-gray-400">
                        {t("Statutory minimums; payroll pays sick leave in the law's tiers and unused annual leave at the exit.")}
                      </span>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Policy Code *")}</label>
                    <input
                      type="text"
                      value={form.policyCode}
                      onChange={(e) => setForm(p => ({ ...p, policyCode: e.target.value }))}
                      placeholder={t("e.g. FY2026_STD")}
                      className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs font-semibold uppercase text-gray-800 dark:text-white outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Policy Name *")}</label>
                    <input
                      type="text"
                      value={form.policyName}
                      onChange={(e) => setForm(p => ({ ...p, policyName: e.target.value }))}
                      placeholder={t("e.g. FY 2026 Standard Policy")}
                      className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs font-semibold text-gray-800 dark:text-white outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Financial Year")}</label>
                    <input
                      type="number"
                      value={form.financialYear}
                      onChange={(e) => setForm(p => ({ ...p, financialYear: Number(e.target.value) }))}
                      className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs font-semibold text-gray-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Effective From *")}</label>
                    <input
                      type="date"
                      value={form.effectiveFrom}
                      onChange={(e) => setForm(p => ({ ...p, effectiveFrom: e.target.value }))}
                      className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs font-semibold text-gray-800 dark:text-white outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">{t("Effective To *")}</label>
                    <input
                      type="date"
                      value={form.effectiveTo}
                      onChange={(e) => setForm(p => ({ ...p, effectiveTo: e.target.value }))}
                      className="w-full py-2 px-3 bg-gray-50 dark:bg-[#222222] border border-gray-200 dark:border-[#303030] rounded-md text-xs font-semibold text-gray-800 dark:text-white outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                </div>

                {/* Leave types in the policy: one row each, removable; other types can be added */}
                <div className="rounded-xl border border-slate-200 dark:border-[#303030]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-[#303030]">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--brand-700,0_111_122))] dark:text-cyan-300">{t("Leave types in this policy")}</h4>
                    {availableLeaveTypes.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => e.target.value && addLeaveType(e.target.value)}
                        className="h-8 rounded-lg border border-slate-300 bg-white py-0 pl-2 pr-8 text-xs leading-[30px] dark:border-gray-700 dark:bg-[#222222] dark:text-white"
                        aria-label={t("Add a leave type")}
                      >
                        <option value="">{t("+ Add leave type")}</option>
                        {availableLeaveTypes.map((code) => <option key={code} value={code}>{typeName(code)}</option>)}
                      </select>
                    )}
                  </div>
                  {form.policyDetails.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-400">{t("No leave types yet. Add at least one.")}</p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="bg-[var(--page-wash)] text-left text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-gray-800/70 dark:text-gray-200">
                        <tr>
                          <th className="px-3 py-2">{t("Leave type")}</th>
                          <th className="px-3 py-2">{t("Days per year")}</th>
                          <th className="px-3 py-2">{t("Carry forward")}</th>
                          <th className="px-3 py-2">{t("Max carry forward")}</th>
                          <th className="w-12 px-3 py-2 text-center">{t("Remove")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#2a2a2a]">
                        {form.policyDetails.map((detail, idx) => {
                          const update = (patch: Partial<typeof detail>) =>
                            setForm(p => ({ ...p, policyDetails: p.policyDetails.map((d, i) => (i === idx ? { ...d, ...patch } : d)) }));
                          const small = "h-7 rounded-md border border-slate-300 bg-white px-1.5 text-[11px] dark:border-gray-700 dark:bg-[#191919] dark:text-white";
                          const check = "inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300";
                          return (
                            <React.Fragment key={detail.leaveType}>
                            <tr>
                              <td className="px-3 py-2 font-semibold text-slate-800 dark:text-gray-100">{typeName(detail.leaveType)}</td>
                              <td className="px-3 py-2">
                                <input type="number" min={0} step={0.5} value={detail.allocatedLeaves}
                                  onChange={(e) => update({ allocatedLeaves: Number(e.target.value) })}
                                  className="h-8 w-24 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-[#191919] dark:text-white" />
                              </td>
                              <td className="px-3 py-2">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-gray-300">
                                  <input type="checkbox" checked={detail.carryForwardAllowed}
                                    onChange={(e) => update({ carryForwardAllowed: e.target.checked, maxCarryForward: e.target.checked ? detail.maxCarryForward : 0 })}
                                    className="h-4 w-4 accent-[rgb(var(--brand-600,0_151_167))]" />
                                  {t("Allowed")}
                                </label>
                              </td>
                              <td className="px-3 py-2">
                                <input type="number" min={0} value={detail.maxCarryForward} disabled={!detail.carryForwardAllowed}
                                  onChange={(e) => update({ maxCarryForward: Number(e.target.value) })}
                                  className="h-8 w-24 rounded-lg border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-50 disabled:text-slate-400 dark:border-gray-700 dark:bg-[#191919] dark:text-white" />
                              </td>
                              <td className="px-3 py-2 text-center">
                                <button type="button" onClick={() => removeLeaveType(detail.leaveType)} title={`${t("Remove")} ${typeName(detail.leaveType)}`}
                                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                            <tr className="bg-slate-50/60 dark:bg-[#1c1c1c]">
                              <td colSpan={5} className="px-3 pb-2 pt-1">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300">
                                    {t("Credit timing")}
                                    <select value={detail.accrualFrequency || 'UPFRONT'} className="h-7 min-w-[9.5rem] rounded-md border border-slate-300 bg-white py-0 pl-2 pr-7 text-[11px] leading-[26px] dark:border-gray-700 dark:bg-[#191919] dark:text-white"
                                      onChange={(e) => update({ accrualFrequency: e.target.value as PolicyDetailItem['accrualFrequency'] })}>
                                      <option value="UPFRONT">{t("At the year start")}</option>
                                      <option value="MONTHLY">{t("Monthly")}</option>
                                      <option value="QUARTERLY">{t("Quarterly")}</option>
                                    </select>
                                  </label>
                                  {(detail.accrualFrequency || 'UPFRONT') === 'UPFRONT' && (
                                    <label className={check}>
                                      <input type="checkbox" checked={Boolean(detail.proRataOnJoining)} onChange={(e) => update({ proRataOnJoining: e.target.checked })} />
                                      {t("Pro-rata for joiners")}
                                    </label>
                                  )}
                                  <label className={check}>
                                    <input type="checkbox" checked={Boolean(detail.encashmentAllowed)} onChange={(e) => update({ encashmentAllowed: e.target.checked })} />
                                    {t("Encashable")}
                                  </label>
                                  <label className={check}>
                                    <input type="checkbox" checked={Boolean(detail.negativeBalanceAllowed ?? detail.allowNegativeBalance)}
                                      onChange={(e) => update({ negativeBalanceAllowed: e.target.checked, allowNegativeBalance: e.target.checked })} />
                                    {t("Negative balance")}
                                  </label>
                                  <label className={check}>
                                    <input type="checkbox" checked={Boolean(detail.sandwichRule)} onChange={(e) => update({ sandwichRule: e.target.checked })} />
                                    {t("Sandwich rule")}
                                  </label>
                                  <label className={check}>
                                    <input type="checkbox" checked={Boolean(detail.documentRequired)} onChange={(e) => update({ documentRequired: e.target.checked })} />
                                    {t("Document required")}
                                  </label>
                                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300">
                                    {t("After")}
                                    <input type="number" min={0} max={120} value={detail.minimumServiceMonths ?? ''} placeholder="0" className={`${small} w-14`}
                                      onChange={(e) => update({ minimumServiceMonths: e.target.value === '' ? null : Number(e.target.value) })} />
                                    {t("months of service")}
                                  </label>
                                  {detail.leaveType !== 'COMPENSATORY_OFF' && (
                                    <span className="inline-flex flex-wrap items-center gap-1">
                                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300">
                                        {t("From")}
                                        <input type="number" min={1} max={40} value={detail.longServiceYears ?? ''} placeholder="–" className={`${small} w-14`}
                                          aria-label={t("Years of service for more days")}
                                          onChange={(e) => update({ longServiceYears: e.target.value === '' ? null : Number(e.target.value) })} />
                                        {t("years of service:")}
                                      </label>
                                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300">
                                        <input type="number" min={1} max={366} value={detail.longServiceLeaves ?? ''} placeholder="–" className={`${small} w-14`}
                                          aria-label={t("Days per year after long service")}
                                          onChange={(e) => update({ longServiceLeaves: e.target.value === '' ? null : Number(e.target.value) })} />
                                        {t("days per year")}
                                      </label>
                                    </span>
                                  )}
                                  {detail.leaveType === 'COMPENSATORY_OFF' && (
                                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300">
                                      {t("Lapses after")}
                                      <input type="number" min={0} max={730} value={detail.compOffValidityDays ?? ''} placeholder="90" className={`${small} w-16`}
                                        onChange={(e) => update({ compOffValidityDays: e.target.value === '' ? null : Number(e.target.value) })} />
                                      {t("days (0 = never)")}
                                    </label>
                                  )}
                                  {detail.leaveType === 'COMPENSATORY_OFF' && (
                                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-gray-300">
                                      {t("Request within")}
                                      <input type="number" min={0} max={365} value={detail.compOffRequestWindowDays ?? ''} placeholder="30" className={`${small} w-16`}
                                        onChange={(e) => update({ compOffRequestWindowDays: e.target.value === '' ? null : Number(e.target.value) })} />
                                      {t("days of working (0 = any time)")}
                                    </label>
                                  )}
                                </div>
                              </td>
                            </tr>
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.cancellationNeedsApproval)}
                    onChange={(e) => setForm(p => ({ ...p, cancellationNeedsApproval: e.target.checked }))}
                    className="rounded text-cyan-600 mt-0.5"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-gray-700 dark:text-gray-300">{t("Cancelling an approved leave needs approval")}</span>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400">{t("Employees ask with a reason; the leave stays approved until their approver agrees. Off: they cancel it themselves before it starts. HR can always cancel.")}</span>
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.allowCompOffCancellation)}
                    onChange={(e) => setForm(p => ({ ...p, allowCompOffCancellation: e.target.checked }))}
                    className="rounded text-cyan-600 mt-0.5"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-gray-700 dark:text-gray-300">{t("Allow cancelling an approved comp off")}</span>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400">{t("While none of it is used, employees ask with a reason; their approver decides and the days leave the balance.")}</span>
                  </span>
                </label>

                <div className="pt-3 border-t border-gray-100 dark:border-[#303030] flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm(p => ({ ...p, active: e.target.checked }))}
                      className="rounded text-cyan-600"
                    />
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{t("Active Policy Status")}</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setIsModalOpen(false); setEditingPolicy(null); }}
                      className="px-4 py-2 border border-gray-200 dark:border-[#303030] bg-white dark:bg-[#222222] text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#2a2a2a] rounded-lg text-xs font-semibold transition-colors"
                    >
                      {t("Cancel")}
                    </button>
                    <SubmitButton
                      disabled={isSubmitting}
                      className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-70"
                    >
                      {isSubmitting ? "Saving..." : editingPolicy ? "Update Policy" : "Save Leave Policy"}
                    </SubmitButton>
                  </div>
                </div>
              </form>

            </div>
          </div>
        )}

        {/* ── ASSIGN POLICY DRAWER MODAL ───────────────────────────────────── */}
        {assigningPolicy && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-xl max-w-md w-full p-5 shadow-2xl border border-gray-100 dark:border-[#303030] text-gray-900 dark:text-white">
              
              <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#303030] mb-4">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">
                    {t("Assign Policy")} ({assigningPolicy.policyCode})
                  </h3>
                </div>
                <button type="button" onClick={() => setAssigningPolicy(null)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-[rgb(var(--brand-50,224_247_250))] dark:bg-cyan-950/30 p-3 rounded-lg border border-[rgb(var(--brand-100,178_235_242))] dark:border-cyan-800/60 text-xs">
                  <span className="font-bold text-slate-900 dark:text-cyan-200 block">{assigningPolicy.policyName}</span>
                  <span className="text-slate-600 dark:text-cyan-300/80">
                    {t("The chosen employees get this policy's leave balances")}
                    {assigningPolicy.policyDetails?.length ? `: ${assigningPolicy.policyDetails.map((d) => `${yearlyDays(d)} ${leaveTypeLabel(d.leaveType)}`).join(', ')}` : ''}.
                  </span>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{t("Select Employees")}</span>
                    {employees.length > 0 && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
                        <input
                          type="checkbox"
                          aria-label={t("Select all employees")}
                          checked={employees.every(emp => selectedEmployeeIds.includes(emp.id))}
                          ref={(el) => {
                            if (el) {
                              const chosen = employees.filter(emp => selectedEmployeeIds.includes(emp.id)).length;
                              el.indeterminate = chosen > 0 && chosen < employees.length;
                            }
                          }}
                          onChange={(e) => setSelectedEmployeeIds(e.target.checked ? employees.map(emp => emp.id) : [])}
                          className="rounded text-purple-600"
                        />
                        {t("Select all")} <span className="font-normal text-gray-400 dark:text-gray-500">({employees.length})</span>
                      </label>
                    )}
                  </div>
                  <div className="max-h-48 overflow-y-auto border border-gray-200 dark:border-[#303030] rounded-lg p-2 space-y-1 bg-gray-50 dark:bg-[#222222]">
                    {employees.length === 0 ? (
                      <p className="text-xs text-gray-400 dark:text-gray-500 italic p-2">{t("Loading employee list...")}</p>
                    ) : (
                      employees.map(emp => (
                        <label key={emp.id} className="flex items-center justify-between p-1.5 hover:bg-white dark:hover:bg-[#191919] rounded cursor-pointer text-xs">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedEmployeeIds.includes(emp.id)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setSelectedEmployeeIds(prev => checked ? [...prev, emp.id] : prev.filter(id => id !== emp.id));
                              }}
                              className="rounded text-purple-600"
                            />
                            <span className="font-semibold text-gray-800 dark:text-gray-200">{emp.name}</span>
                          </div>
                          <span className="font-mono text-gray-400 dark:text-gray-500">#{emp.id}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isAssignSubmitting || selectedEmployeeIds.length === 0}
                  onClick={handleAssignPolicySubmit}
                  className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-60"
                >
                  {isAssignSubmitting ? t("Assigning...") : `Assign Policy to (${selectedEmployeeIds.length}) Employee(s)`}
                </button>
              </div>

            </div>
          </div>
        )}

        {/* ── VIEW POLICY (read-only) ──────────────────────────────────────── */}
        {viewingPolicy && (
          <div data-overlay-dim data-overlay
            className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={(e) => { if (e.target === e.currentTarget) setViewingPolicy(null); }}
          >
            <div data-overlay-panel className="bg-white dark:bg-[#191919] rounded-xl max-w-lg w-full p-5 shadow-2xl border border-gray-100 dark:border-[#303030] text-gray-900 dark:text-white">
              <div data-overlay-header className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#303030] mb-4">
                <div className="flex items-center gap-2">
                  <Eye className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase">
                    {viewingPolicy.policyName} ({viewingPolicy.policyCode})
                  </h3>
                </div>
                <button type="button" onClick={() => setViewingPolicy(null)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" aria-label={t("Close")}>
                  <X className="w-5 h-5" />
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs mb-4">
                <div>
                  <dt className="text-gray-500 dark:text-gray-400">{t("Financial year")}</dt>
                  <dd className="font-semibold">{viewingPolicy.financialYear || '-'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500 dark:text-gray-400">{t("Status")}</dt>
                  <dd className="font-semibold">{t(viewingPolicy.active !== false ? 'Active' : 'Inactive')}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-gray-500 dark:text-gray-400">{t("Effective period")}</dt>
                  <dd className="font-semibold">{viewingPolicy.effectiveFrom || '-'} to {viewingPolicy.effectiveTo || '-'}</dd>
                </div>
                {viewingPolicy.description && (
                  <div className="col-span-2">
                    <dt className="text-gray-500 dark:text-gray-400">{t("Description")}</dt>
                    <dd>{viewingPolicy.description}</dd>
                  </div>
                )}
              </dl>

              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-[#303030]">
                    <th className="py-1.5 font-semibold">{t("Leave type")}</th>
                    <th className="py-1.5 font-semibold text-right">{t("Days / year")}</th>
                    <th className="py-1.5 font-semibold text-right">{t("Carry forward")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewingPolicy.policyDetails ?? []).map((d, i) => (
                    <tr key={d.id ?? i} className="border-b border-gray-50 dark:border-[#2a2a2a]">
                      <td className="py-1.5 font-semibold">{leaveTypeLabel(d.leaveType)}</td>
                      <td className="py-1.5 text-right font-mono">{yearlyDays(d)}</td>
                      <td className="py-1.5 text-right">{d.carryForwardAllowed ? `Up to ${d.maxCarryForward ?? 0}` : t('No')}</td>
                    </tr>
                  ))}
                  {!(viewingPolicy.policyDetails ?? []).length && (
                    <tr><td colSpan={3} className="py-3 text-center text-gray-400">{t("No leave types in this policy.")}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        cancelLabel={confirmState.cancelLabel}
        variant={confirmState.variant}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  );
};

export default LeavePolicyPage;
