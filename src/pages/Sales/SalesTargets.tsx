import { liveMonthNames } from "../../company/format";
import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  ArrowPathIcon,
  BanknotesIcon,
  CheckCircleIcon,
  PencilSquareIcon,
  PresentationChartLineIcon,
  TrashIcon,
  TrophyIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import DynamicPopup from "../../components/common/Popup";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import TargetForecast from "../../smartchecks/TargetForecast";
import TargetSuggestions from "../../smartchecks/TargetSuggestions";
import PaginatedPopup from "../../components/common/unpopup";
import {
  FloatingDateRangePicker,
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
  FloatingTextarea,
} from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { toLocalIsoDate } from "../../utils/localDate";
import { usePermissions } from "../../access/usePermissions";

import { t } from "../../i18n/i18n";
type TargetStatus =
  | "NOT_STARTED"
  | "ON_TRACK"
  | "MISSED"
  | "EXCEEDED"
  | "ONGOING"
  | "COMPLETED";

type TargetType = "REVENUE" | "QUANTITY" | "ORDERS" | "CUSTOMERS" | "PROFIT";

type Period = {
  year: number;
  month: string;
  monthValue: number;
  leapYear: boolean;
};

type SalesTarget = {
  id: number;
  salesPersonId: number;
  salesPersonName?: string;
  salesPersonCode: string;
  targetType: TargetType | string;
  targetAmount: number;
  period?: Period | string;
  achievedAmount: number;
  targetYear: number;
  targetMonth: number;
  startDate: string;
  endDate: string;
  remarks: string;
  status: TargetStatus | string;
};

type SalesPersonOption = {
  id: number;
  name?: string;
  code?: string;
  active?: boolean;
};

type TargetForm = {
  salesPersonId: string;
  salesPersonName: string;
  salesPersonCode: string;
  targetType: TargetType;
  targetAmount: string;
  achievedAmount: string;
  targetYear: string;
  targetMonth: string;
  startDate: string;
  endDate: string;
  remarks: string;
  status: TargetStatus;
};

const API_URL = "/v1/api/sales/sales-targets";
const SALES_PERSONS_API_URL = "/v1/api/sales/sales-persons";
const PAGE_SIZE = 10;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

const statusOptions: TargetStatus[] = [
  "NOT_STARTED",
  "ON_TRACK",
  "MISSED",
  "EXCEEDED",
  "ONGOING",
  "COMPLETED",
];

const targetTypeOptions: TargetType[] = ["REVENUE", "QUANTITY", "ORDERS", "CUSTOMERS", "PROFIT"];

const monthNames = liveMonthNames("long");

const emptyForm: TargetForm = {
  salesPersonId: "",
  salesPersonName: "",
  salesPersonCode: "",
  targetType: "REVENUE",
  targetAmount: "",
  achievedAmount: "0",
  targetYear: String(new Date().getFullYear()),
  targetMonth: String(new Date().getMonth() + 1),
  startDate: toLocalIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  // Local dates: toISOString() is UTC and would land on the previous day east of UTC (e.g. India)
  endDate: toLocalIsoDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)),
  remarks: "",
  status: "NOT_STARTED",
};

function formatPeriod(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function getPeriodYear(period?: Period | string) {
  if (!period) return undefined;
  if (typeof period === "string") return Number(period.split("-")[0]);
  return period.year;
}

function getPeriodMonth(period?: Period | string) {
  if (!period) return undefined;
  if (typeof period === "string") return Number(period.split("-")[1]);
  return period.monthValue;
}

function normalizeTarget(target: SalesTarget): SalesTarget {
  const targetYear = target.targetYear || getPeriodYear(target.period) || 0;
  const targetMonth = target.targetMonth || getPeriodMonth(target.period) || 0;
  // FIXED: Removed destructuring that stripped 'period' from the state object.
  return { ...target, targetYear, targetMonth };
}

function normalizeTargets(list: SalesTarget[]): SalesTarget[] {
  return list.map(normalizeTarget);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function toCurrency(value: number | string | undefined) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
}

function toFriendlyStatus(status: string) {
  return String(status || "")
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function toDateValue(value?: string) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function toInputDateValue(date: Date | null) {
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function deriveStatusFromAmounts(
  targetAmount: number,
  achievedAmount: number,
  currentStatus: TargetStatus
): TargetStatus {
  if (currentStatus === "COMPLETED" || currentStatus === "MISSED") return currentStatus;
  if (targetAmount <= 0) return "NOT_STARTED";
  if (achievedAmount <= 0) return "NOT_STARTED";
  if (achievedAmount > targetAmount) return "EXCEEDED";
  if (achievedAmount === targetAmount) return "COMPLETED";
  return "ON_TRACK";
}

const SalesTargets: React.FC = () => {
  const { canUpdate, canDelete } = usePermissions();
  const navigate = useNavigate();
  const token = localStorage.getItem("accessToken");
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  const [listError, setListError] = useState<unknown>(null);
  const [targets, setTargets] = useState<SalesTarget[]>([]);
  const [form, setForm] = useState<TargetForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  // The sales person the edited target already had: still listed when they have since been made inactive
  const [editingSalesPersonId, setEditingSalesPersonId] = useState("");
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);
  const [achievedUpdatingId, setAchievedUpdatingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SalesTarget | null>(null);
  const [salesPersons, setSalesPersons] = useState<SalesPersonOption[]>([]);
  const [salesPersonsError, setSalesPersonsError] = useState(false);

  useEffect(() => {
    fetchAllTargets(true);
    fetchSalesPersons();
  }, []);

  const upsertTarget = (target: SalesTarget) => {
    const normalized = normalizeTarget(target);
    setTargets((current) => {
      const exists = current.some((item) => item.id === normalized.id);
      if (exists) return current.map((item) => (item.id === normalized.id ? normalized : item));
      return [normalized, ...current];
    });
  };

  const fetchAllTargets = async (silent = false) => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<SalesTarget[]>(`${API_URL}/getAll`, { headers });
      const data = normalizeTargets(Array.isArray(res.data) ? res.data : []);
      setTargets(data);
      if (!silent) {
        data.length
          ? ToasterService.success("Sales targets loaded")
          : ToasterService.noData("No sales targets found");
      }
    } catch (error) {
      setListError(error);
      ToasterService.error("Failed to load sales targets", getErrorMessage(error, "Please try again."));
      setTargets([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchSalesPersons = async () => {
    try {
      setSalesPersonsError(false);
      const res = await axios.get<SalesPersonOption[]>(SALES_PERSONS_API_URL, { headers });
      setSalesPersons(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      setSalesPersonsError(true);
      ToasterService.error("Failed to load sales persons", getErrorMessage(error, "Please try again."));
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    if ((name === "targetAmount" || name === "achievedAmount") && Number(value) < 0) {
      return;
    }
    // A year is four digits
    if (name === "targetYear" && !/^\d{0,4}$/.test(value)) {
      return;
    }

    setForm((current) => {
      const next = { ...current, [name]: value };

      if (name === "salesPersonId") {
        const person = salesPersons.find((item) => String(item.id) === value);
        next.salesPersonName = person?.name || "";
        next.salesPersonCode = person?.code || "";
      }

      if (name === "targetYear" || name === "targetMonth") {
        const year = Number(name === "targetYear" ? value : next.targetYear);
        const month = Number(name === "targetMonth" ? value : next.targetMonth);
        if (year >= MIN_YEAR && year <= MAX_YEAR && month >= 1 && month <= 12) {
          next.startDate = toLocalIsoDate(new Date(year, month - 1, 1));
          next.endDate = toLocalIsoDate(new Date(year, month, 0));
        }
      }

      if (name === "targetAmount" || name === "achievedAmount") {
        const targetAmount = Number(name === "targetAmount" ? value : next.targetAmount);
        const achievedAmount = Number(name === "achievedAmount" ? value : next.achievedAmount);
        next.status = deriveStatusFromAmounts(
          Number.isFinite(targetAmount) ? targetAmount : 0,
          Number.isFinite(achievedAmount) ? achievedAmount : 0,
          next.status
        );
      }

      return next;
    });
  };

  const buildPayload = () => {
    const year = Number(form.targetYear);
    const month = Number(form.targetMonth);

    return {
      id: editingId || 0,
      salesPersonId: Number(form.salesPersonId),
      salesPersonName: form.salesPersonName,
      salesPersonCode: form.salesPersonCode,
      targetType: form.targetType,
      targetAmount: Number(form.targetAmount || 0),
      period: formatPeriod(year, month),
      achievedAmount: Number(form.achievedAmount || 0),
      targetYear: year,
      targetMonth: month,
      startDate: form.startDate,
      endDate: form.endDate,
      remarks: form.remarks,
      status: form.status,
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!form.salesPersonId || !form.targetAmount || !form.targetYear || !form.targetMonth) {
      ToasterService.error(
        "Required fields missing",
        "Sales person, target amount, year, and month are required."
      );
      return;
    }

    const yearNum = Number(form.targetYear);
    const monthNum = Number(form.targetMonth);
    if (!Number.isInteger(yearNum) || yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
      ToasterService.error("Invalid target year", `Enter a year between ${MIN_YEAR} and ${MAX_YEAR}.`);
      return;
    }
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
      ToasterService.error("Invalid target month", "Choose a month from January to December.");
      return;
    }

    const selectedPerson = salesPersons.find((item) => String(item.id) === form.salesPersonId);
    const unchangedPerson = editingId !== null && editingSalesPersonId === form.salesPersonId;
    if (selectedPerson && selectedPerson.active === false && !unchangedPerson) {
      ToasterService.error("Inactive sales person", "Targets can only be set for active sales persons.");
      return;
    }

    const targetAmountNum = Number(form.targetAmount);
    const achievedAmountNum = Number(form.achievedAmount || 0);

    if (!Number.isFinite(targetAmountNum) || targetAmountNum <= 0) {
      ToasterService.error("Invalid target amount", "Target amount must be greater than zero.");
      return;
    }
    if (targetAmountNum < 0) {
      ToasterService.error("Invalid target amount", "Target amount cannot be negative.");
      return;
    }
    if (!Number.isFinite(achievedAmountNum) || achievedAmountNum < 0) {
      ToasterService.error("Invalid achieved amount", "Achieved amount cannot be negative.");
      return;
    }

    if (form.startDate && form.endDate && form.startDate > form.endDate) {
      ToasterService.error("Invalid date range", "Start date cannot be after end date.");
      return;
    }

    const year = Number(form.targetYear);
    const month = Number(form.targetMonth);
    if (year && month >= 1 && month <= 12) {
      const monthStart = toLocalIsoDate(new Date(year, month - 1, 1));
      const monthEnd = toLocalIsoDate(new Date(year, month, 0));
      if (form.startDate && (form.startDate < monthStart || form.startDate > monthEnd)) {
        ToasterService.error(
          "Invalid date range",
          "Start date must fall within the selected target month."
        );
        return;
      }
      if (form.endDate && (form.endDate < monthStart || form.endDate > monthEnd)) {
        ToasterService.error(
          "Invalid date range",
          "End date must fall within the selected target month."
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      const payload = buildPayload();
      const res = editingId
        ? await axios.put<SalesTarget>(`${API_URL}/${editingId}`, payload, { headers })
        : await axios.post<SalesTarget>(API_URL, payload, { headers });

      upsertTarget(res.data);
      ToasterService.success(editingId ? "Sales target updated" : "Sales target created");
      closeForm();
    } catch (error) {
      ToasterService.error("Failed to save sales target", getErrorMessage(error, "Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const buildPayloadFromTarget = (
    target: SalesTarget,
    status: TargetStatus | string = target.status
  ) => {
    const targetYear = Number(target.targetYear || getPeriodYear(target.period) || new Date().getFullYear());
    const targetMonth = Number(target.targetMonth || getPeriodMonth(target.period) || new Date().getMonth() + 1);
    const person = salesPersons.find((item) => Number(item.id) === Number(target.salesPersonId));

    return {
      id: target.id,
      salesPersonId: Number(target.salesPersonId),
      salesPersonName: target.salesPersonName || person?.name || "",
      salesPersonCode: target.salesPersonCode || person?.code || "",
      targetType: targetTypeOptions.includes(target.targetType as TargetType)
        ? (target.targetType as TargetType)
        : "REVENUE",
      targetAmount: Number(target.targetAmount || 0),
      period: formatPeriod(targetYear, targetMonth),
      achievedAmount: Number(target.achievedAmount || 0),
      targetYear,
      targetMonth,
      startDate: target.startDate || "",
      endDate: target.endDate || "",
      remarks: target.remarks || "",
      status,
    };
  };

  const handleInlineStatusChange = async (target: SalesTarget, nextStatus: string) => {
    if (String(target.status) === nextStatus) return;

    try {
      setStatusUpdatingId(target.id);
      const payload = buildPayloadFromTarget(target, nextStatus);
      const res = await axios.put<SalesTarget>(`${API_URL}/${target.id}`, payload, { headers });
      upsertTarget(res.data);
      ToasterService.success("Sales target status updated");
    } catch (error) {
      ToasterService.error("Failed to update target status", getErrorMessage(error, "Please try again."));
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setEditingSalesPersonId("");
    setForm(emptyForm);
    setShowFormModal(true);
  };

  const openEdit = (target: SalesTarget) => {
    setEditingId(target.id);
    setEditingSalesPersonId(String(target.salesPersonId || ""));
    setForm({
      salesPersonId: String(target.salesPersonId || ""),
      salesPersonName:
        target.salesPersonName ||
        salesPersons.find((item) => Number(item.id) === Number(target.salesPersonId))?.name ||
        "",
      salesPersonCode: target.salesPersonCode || "",
      targetType: targetTypeOptions.includes(target.targetType as TargetType)
        ? (target.targetType as TargetType)
        : "REVENUE",
      targetAmount: String(target.targetAmount ?? ""),
      achievedAmount: String(target.achievedAmount ?? 0),
      targetYear: String(target.targetYear || getPeriodYear(target.period) || new Date().getFullYear()),
      targetMonth: String(target.targetMonth || getPeriodMonth(target.period) || new Date().getMonth() + 1),
      startDate: target.startDate || "",
      endDate: target.endDate || "",
      remarks: target.remarks || "",
      status: (target.status as TargetStatus) || "NOT_STARTED",
    });
    setShowFormModal(true);
  };

  const closeForm = () => {
    setEditingId(null);
    setEditingSalesPersonId("");
    setForm(emptyForm);
    setShowFormModal(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = Number(deleteTarget.id);

    if (!Number.isFinite(targetId) || targetId <= 0) {
      ToasterService.error("Invalid target ID", "Only saved sales targets can be deleted.");
      setDeleteTarget(null);
      return;
    }

    try {
      await axios.delete(`${API_URL}/${targetId}`, {
        headers,
        skipSessionExpiredHandling: true,
      } as any);
      setTargets((current) => current.filter((target) => Number(target.id) !== targetId));
      ToasterService.success("Sales target deleted");
    } catch (error) {
      ToasterService.error("Failed to delete sales target", getErrorMessage(error, "Please try again."));
    } finally {
      setDeleteTarget(null);
    }
  };

  const markTargetAsAchieved = async (target: SalesTarget) => {
    try {
      setAchievedUpdatingId(target.id);

      const patchResponse = await axios.patch<SalesTarget>(`${API_URL}/${target.id}/achieved`, null, {
        headers,
        params: { amount: Number(target.targetAmount || 0) },
        skipSessionExpiredHandling: true,
      } as any);

      const achievedTarget: SalesTarget = {
        ...normalizeTarget(patchResponse.data),
        achievedAmount: Number(patchResponse.data.achievedAmount || target.targetAmount || 0),
        status: "COMPLETED",
      };

      // NOTE: If your backend's PATCH endpoint already sets the status to COMPLETED,
      // this PUT request might be redundant and cause a double network call. 
      // Verify with your backend team if this PUT is strictly necessary.
      const payload = buildPayloadFromTarget(achievedTarget, "COMPLETED");
      const updateResponse = await axios.put<SalesTarget>(`${API_URL}/${target.id}`, payload, { headers });

      upsertTarget({
        ...updateResponse.data,
        achievedAmount: Number(updateResponse.data.achievedAmount || achievedTarget.achievedAmount),
        status: "COMPLETED",
      });
      ToasterService.success("Target marked as achieved");
    } catch (error) {
      ToasterService.error("Failed to mark target as achieved", getErrorMessage(error, "Please try again."));
    } finally {
      setAchievedUpdatingId(null);
    }
  };

  // Added dark: classes to the status select
  const getStatusSelectClasses = (status: string) => {
    if (status === "COMPLETED" || status === "EXCEEDED") {
      return "border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-900/40 dark:text-green-300";
    }
    if (status === "MISSED") {
      return "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/40 dark:text-red-300";
    }
    if (status === "ON_TRACK" || status === "ONGOING") {
      return "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300";
    }
    return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-900/40 dark:text-blue-300";
  };

  const stats = useMemo(() => {
    const targetAmount = targets.reduce((sum, target) => sum + Number(target.targetAmount || 0), 0);
    const achievedAmount = targets.reduce((sum, target) => sum + Number(target.achievedAmount || 0), 0);
    return {
      targetAmount,
      achievedAmount,
      achievementPct: targetAmount > 0 ? Math.round((achievedAmount / targetAmount) * 100) : 0,
    };
  }, [targets]);

  const columns: ColumnDef<SalesTarget>[] = [
    {
      key: "salesPersonName",
      label: "Sales Person",
      sortable: true,
      render: (target) => {
        const person = salesPersons.find((item) => Number(item.id) === Number(target.salesPersonId));
        const name = target.salesPersonName || person?.name || `Person #${target.salesPersonId}`;
        const code = target.salesPersonCode || person?.code || "";

        return (
          <div className="flex items-center gap-3">
            {/* Added dark: classes */}
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-500/10 bg-cyan-50 dark:border-cyan-800 dark:bg-cyan-950/40">
              <UserIcon className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
            </div>
            <div>
              <button type="button" onClick={(event) => { event.stopPropagation(); navigate(`/sales-persons?salesPersonId=${target.salesPersonId}&salesPersonName=${encodeURIComponent(name)}`); }} className="max-w-[190px] truncate text-left text-sm font-semibold text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300" title={`${t("View")} ${name}`}>{name}</button>
              <div className="text-xs text-slate-500 dark:text-slate-400">{code || `ID: ${target.salesPersonId}`}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: "targetType",
      label: "Type",
      sortable: true,
      render: (target) => (
        // Added dark: classes
        <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
          {target.targetType}
        </span>
      ),
    },
    {
      key: "targetAmount",
      label: "Target",
      sortable: true,
      // Added dark: classes
      render: (target) => <span className="font-semibold text-slate-900 dark:text-white">{toCurrency(target.targetAmount)}</span>,
    },
    {
      key: "achievedAmount",
      label: "Achieved",
      sortable: true,
      render: (target) => (
        <span className="inline-grid max-w-full gap-1 font-semibold text-green-700 dark:text-green-400">
          {toCurrency(target.achievedAmount)}
          {target.targetAmount > 0 && (
            <progress aria-hidden="true" className="h-1.5 w-24 max-w-full overflow-hidden rounded-full accent-emerald-600" value={target.achievedAmount} max={target.targetAmount} />
          )}
        </span>
      ),
    },
    {
      key: "targetMonth",
      label: "Period",
      sortable: true,
      // Added dark: classes
      render: (target) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">
          {monthNames[(target.targetMonth || getPeriodMonth(target.period) || 1) - 1]}{" "}
          {target.targetYear || getPeriodYear(target.period)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (target) => !canUpdate ? (
        <span className={`inline-flex w-[96px] rounded-lg border px-2 py-1.5 text-xs font-semibold ${getStatusSelectClasses(String(target.status))}`}>
          {toFriendlyStatus(String(target.status))}
        </span>
      ) : (
        <div onClick={(e) => e.stopPropagation()}>
          <select
            value={String(target.status)}
            onChange={(e) => handleInlineStatusChange(target, e.target.value)}
            disabled={statusUpdatingId === target.id}
            className={`w-[96px] rounded-lg border px-2 py-1.5 text-xs font-semibold outline-none transition ${getStatusSelectClasses(
              String(target.status)
            )} ${statusUpdatingId === target.id ? "cursor-not-allowed opacity-70" : ""}`}
          >
            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {toFriendlyStatus(status)}
              </option>
            ))}
          </select>
        </div>
      ),
    },
    {
      key: "actions",
      compactActions: true,
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (target) => (
        <>
          {/* Added dark: classes to all action buttons */}
          {canUpdate && (<button
            type="button"
            onClick={() => openEdit(target)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
            title={t("Edit")}
          >
            <PencilSquareIcon className="h-4 w-4" />
          </button>)}
          {canUpdate && (
            <button
              type="button"
              onClick={() => void markTargetAsAchieved(target)}
              disabled={achievedUpdatingId === target.id}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-green-50 hover:text-green-600 disabled:cursor-not-allowed disabled:opacity-70 dark:text-slate-500 dark:hover:bg-green-950/40 dark:hover:text-green-400"
              title={t("Mark achieved")}
            >
              <TrophyIcon className="h-4 w-4" />
            </button>
          )}
          {canDelete && (<button
            type="button"
            onClick={() => setDeleteTarget(target)}
            className="sales-delete-action rounded-lg p-1.5 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title={t("Delete")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </>
      ),
    },
  ];

  const selectedYear = Number(form.targetYear);
  const selectedMonth = Number(form.targetMonth);
  const rangeMinDate =
    selectedYear >= MIN_YEAR && selectedYear <= MAX_YEAR && selectedMonth >= 1 && selectedMonth <= 12
      ? new Date(selectedYear, selectedMonth - 1, 1)
      : undefined;
  const rangeMaxDate =
    selectedYear >= MIN_YEAR && selectedYear <= MAX_YEAR && selectedMonth >= 1 && selectedMonth <= 12
      ? new Date(selectedYear, selectedMonth, 0)
      : undefined;
  // Only active sales persons can be given a target (an edited target keeps the one it has)
  const salesPersonOptions = salesPersons
    .filter((person) => person.active !== false || String(person.id) === editingSalesPersonId)
    .map((person) => ({
      id: String(person.id),
      name: person.active === false ? `${person.name || `Person #${person.id}`} (${t("Inactive")})` : person.name || `Person #${person.id}`,
    }));
  const selectedStartDate = toDateValue(form.startDate);
  const selectedEndDate = toDateValue(form.endDate);

  return (
    <>
      <PageMeta title={t("Sales Targets")} description="Manage sales targets" />
      <PageBreadcrumb
        pageTitle="Sales Targets"
        actions={<AddButton short onClick={openCreate} label={t("Add Target")} />}
      />

      {/* Added 'sales-module' class to activate legacy CSS dark mode fallback */}
      <div className="sales-module w-full max-w-none px-0 py-8">
        <TargetForecast />
        <TargetSuggestions onUsed={() => fetchAllTargets(true)} />
        <div className="mb-[17px] grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatsCard
            label={t("Total Target")}
            value={toCurrency(stats.targetAmount)}
            icon={<BanknotesIcon />}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
          />
          <StatsCard
            label={t("Achieved")}
            value={toCurrency(stats.achievedAmount)}
            icon={<CheckCircleIcon />}
            gradient="from-purple-50 to-pink-50"
            borderColor="border-purple-100"
            labelColor="text-purple-600"
          />
          <StatsCard
            label={t("Achievement %")}
            value={`${stats.achievementPct}%`}
            icon={<PresentationChartLineIcon />}
          />
        </div>

        <ReusableTable
          data={targets}
          loadError={listError}
          onRetry={fetchAllTargets}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="targetMonth"
          defaultSortOrder="desc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              {/* Added dark: classes */}
              <PresentationChartLineIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">{t("No sales targets found")}</p>
              <button
                type="button"
                onClick={() => fetchAllTargets()}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                {t("Reload all targets")}
              </button>
            </div>
          }
        />
      </div>

      <PaginatedPopup
        isOpen={showFormModal}
        title={t(editingId ? "Edit Sales Target" : "Create Sales Target")}
        subtitle={t("Enter the sales target details")}
        onClose={closeForm}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={t(editingId ? "Update Target" : "Create Target")}
        maxWidthClassName="max-w-3xl"
        tabs={[
          {
            label: "Target Info",
            fields: [
              <div key="salesPerson" className="md:col-span-2">
                <FloatingSelect
                  label={t("Sales Person")}
                  name="salesPersonId"
                  value={form.salesPersonId}
                  onChange={handleChange}
                  options={salesPersonOptions}
                  required
                />
                {salesPersonsError && (
                  <button
                    type="button"
                    onClick={fetchSalesPersons}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
                  >
                    <ArrowPathIcon className="h-3 w-3" />
                    {t("Retry loading sales persons")}
                  </button>
                )}
              </div>,
              <FloatingSelect
                key="targetType"
                label={t("Target Type")}
                name="targetType"
                value={form.targetType}
                onChange={handleChange}
                options={targetTypeOptions.map((type) => ({ id: type, name: type }))}
                includeEmptyOption={false}
                required
              />,
              <FloatingInput
                key="targetAmount"
                label={t("Target Amount")}
                name="targetAmount"
                type="number"
                min={0}
                value={form.targetAmount}
                onChange={handleChange}
                required
              />,
              <FloatingInput
                key="achievedAmount"
                label={t("Achieved Amount")}
                name="achievedAmount"
                type="number"
                min={0}
                value={form.achievedAmount}
                onChange={handleChange}
              />,
              <FloatingInput
                key="targetYear"
                label={t("Target Year")}
                name="targetYear"
                type="text"
                inputMode="numeric"
                maxLength={4}
                example={String(new Date().getFullYear())}
                value={form.targetYear}
                onChange={handleChange}
                required
              />,
              <FloatingSelect
                key="targetMonth"
                label={t("Target Month")}
                name="targetMonth"
                value={form.targetMonth}
                onChange={handleChange}
                options={monthNames.map((monthName, index) => ({ id: String(index + 1), name: monthName }))}
                includeEmptyOption={false}
                required
              />,
              <FloatingDateRangePicker
                key="targetDateRange"
                label={t("Target Date Range")}
                startDate={selectedStartDate}
                endDate={selectedEndDate}
                onChange={([start, end]) => {
                  setForm((current) => ({
                    ...current,
                    startDate: toInputDateValue(start),
                    endDate: toInputDateValue(end),
                  }));
                }}
                minDate={rangeMinDate}
                maxDate={rangeMaxDate}
              />,
            ],
          },
          {
            label: "Status & Remarks",
            fields: [
              <FloatingSelect
                key="status"
                label={t("Status")}
                name="status"
                value={form.status}
                onChange={handleChange}
                options={statusOptions.map((status) => ({ id: status, name: toFriendlyStatus(status) }))}
                includeEmptyOption={false}
                required
              />,
              <div key="remarks" className="md:col-span-2">
                <FloatingTextarea
                  label={t("Remarks")}
                  name="remarks"
                  value={form.remarks}
                  onChange={handleChange}
                  rows={3}
                />
              </div>,
            ],
          },
        ]}
      />

      <DynamicPopup
        isPopupOpen={!!deleteTarget}
        setIsPopupOpen={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        // Added dark: classes
        icon={<TrashIcon className="h-6 w-6 text-red-600 dark:text-red-400" />}
        iconBg="bg-red-100 dark:bg-red-950/40"
        innerText={t("Delete Sales Target")}
        subText={
          deleteTarget
            ? `Are you sure you want to delete target #${deleteTarget.id}?`
            : "Are you sure you want to delete this target?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default SalesTargets;