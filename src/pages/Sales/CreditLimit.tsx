import React, { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  BanknotesIcon,
  CheckBadgeIcon,
  ArrowUturnLeftIcon,
  CreditCardIcon,
  EyeIcon,
  ChevronDownIcon,
  TrashIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import StatsCard from "../../components/common/Statscard";
import { exportListingPdf } from "../../components/common/export";
import PaginatedPopup from "../../components/common/unpopup";
import {
  FloatingDateRangePicker,
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
} from "../../components/inputfeild/FloatingInput";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatMoney, formatDate, formatDateTime, dateLocale } from "../../company/format";

import { t } from "../../i18n/i18n";
import { useTextMatch } from "../../names/arabicNames";
type CreditCheckResponse = {
  sufficient: boolean;
  availableCredit: number;
  creditLimit?: number;
};

type CreditLog = {
  id: number;
  action: string;
  customerId: number;
  amount?: number;
  sufficient?: boolean;
  availableCredit?: number;
  outstandingBalance?: number;
  creditLimit?: number;
  createdAt: string;
};

type CreditForm = {
  customerId: string;
  orderAmount: string;
  outstandingAmount: string;
  clearingBalance: string; // NEW — required by backend on clear-outstanding
};

type CreditMethod = "check" | "available" | "addOutstanding" | "clearOutstanding";

type CustomerOption = {
  id: number;
  customerName?: string;
  tradeName?: string;
  /** The limit, the balance and every amount here are in it */
  currencyCode?: string | null;
};

type RawCreditTransaction = Record<string, unknown>;
type ExportFormat = "EXCEL" | "PDF";

const API_URL = "/v1/api/sales/credit";
const PAGE_SIZE = 10;

function getStoredTenantId() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    return user?.tenantId || "TENANT_1";
  } catch {
    return "TENANT_1";
  }
}

const emptyForm: CreditForm = {
  customerId: "",
  orderAmount: "",
  outstandingAmount: "",
  clearingBalance: "",
};

const methodOptions: { id: CreditMethod; name: string }[] = [
  { id: "check", name: "Check Credit" },
  { id: "available", name: "Get Available" },
  { id: "addOutstanding", name: "Add Outstanding" },
  { id: "clearOutstanding", name: "Clear Outstanding" },
];

const methodConfig: Record<
  CreditMethod,
  {
    title: string;
    buttonLabel: string;
    buttonClassName: string;
    icon: typeof CheckBadgeIcon;
    toneClassName: string;
  }
> = {
  check: {
    title: "Credit check",
    buttonLabel: "Run Credit Check",
    buttonClassName: "bg-cyan-600 hover:bg-cyan-700 focus:ring-cyan-200 dark:focus:ring-cyan-900",
    icon: CheckBadgeIcon,
    toneClassName:
      "border-cyan-100 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300",
  },
  available: {
    title: "Available credit",
    buttonLabel: "Load Available Credit",
    buttonClassName: "bg-teal-600 hover:bg-teal-700 focus:ring-teal-200 dark:focus:ring-teal-900",
    icon: EyeIcon,
    toneClassName:
      "border-teal-100 bg-teal-50 text-teal-700 dark:border-teal-800 dark:bg-teal-900/30 dark:text-teal-300",
  },
  addOutstanding: {
    title: "Add outstanding",
    buttonLabel: "Add Outstanding",
    buttonClassName: "bg-blue-600 hover:bg-blue-700 focus:ring-blue-200 dark:focus:ring-blue-900",
    icon: BanknotesIcon,
    toneClassName:
      "border-blue-100 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  },
  clearOutstanding: {
    title: "Clear outstanding",
    buttonLabel: "Clear Outstanding",
    buttonClassName: "bg-rose-600 hover:bg-rose-700 focus:ring-rose-200 dark:focus:ring-rose-900",
    icon: TrashIcon,
    toneClassName:
      "border-rose-100 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
  },
};

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    if (String(data?.error || data?.message || "").includes("feign.Response$Body.asInputStream")) {
      return "Backend updated the request but returned an empty downstream response. Please use Get Available to verify the credit balance.";
    }
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function money(value: number | string | undefined, currency?: string | null) {
  return value == null ? "—" : formatMoney(value, { currency: currency || undefined });
}

function isPositiveNumber(value: string) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function customerOptionLabel(customer: CustomerOption) {
  return customer.customerName || customer.tradeName || "Unknown customer";
}

function customerDisplayName(customer?: CustomerOption) {
  return customer?.customerName || customer?.tradeName || "--";
}

function authHeaders(token: string | null) {
  if (!token) return undefined;
  const value = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  return { Authorization: value };
}

function toNumberValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return undefined;
}

function toBooleanValue(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value.toLowerCase() === "true") return true;
    if (value.toLowerCase() === "false") return false;
  }
  return undefined;
}

function toStringValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function normalizeDateValue(value: Date, endOfDay = false) {
  const next = new Date(value);
  if (endOfDay) {
    next.setHours(23, 59, 59, 0);
  } else {
    next.setHours(0, 0, 0, 0);
  }
  const year = next.getFullYear();
  const month = String(next.getMonth() + 1).padStart(2, "0");
  const day = String(next.getDate()).padStart(2, "0");
  const hours = String(next.getHours()).padStart(2, "0");
  const minutes = String(next.getMinutes()).padStart(2, "0");
  const seconds = String(next.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

function getDefaultDateRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { from, to };
}

function extractFileName(contentDisposition?: string) {
  if (!contentDisposition) return null;
  const match = contentDisposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
  return match?.[1]?.replace(/"/g, "").trim() || null;
}

function mapTransaction(raw: RawCreditTransaction, fallbackCustomerId: number, index: number): CreditLog {
  const nestedCustomer = raw.customer as Record<string, unknown> | undefined;
  const customerId =
    toNumberValue(raw.customerId) ??
    toNumberValue(raw.customerID) ??
    toNumberValue(raw.customer_id) ??
    toNumberValue(nestedCustomer?.id) ??
    fallbackCustomerId;

  const action =
    toStringValue(raw.action) ??
    toStringValue(raw.type) ??
    toStringValue(raw.transactionType) ??
    toStringValue(raw.creditAction) ??
    "TRANSACTION";

  const amount =
    toNumberValue(raw.amount) ??
    toNumberValue(raw.orderAmount) ??
    toNumberValue(raw.outstandingAmount) ??
    toNumberValue(raw.creditAmount) ??
    toNumberValue(raw.value);

  const availableCredit =
    toNumberValue(raw.avialbleCredit) ??
    toNumberValue(raw.availableCredit) ??
    toNumberValue(raw.currentCredit) ??
    toNumberValue(raw.remainingCredit) ??
    toNumberValue(raw.creditBalance) ??
    toNumberValue(raw.balance);

  const outstandingBalance =
    toNumberValue(raw.outstandingBalance) ??
    toNumberValue(raw.outstanding) ??
    toNumberValue(raw.pendingBalance);

  const creditLimit =
    toNumberValue(raw.creditLimit) ??
    toNumberValue(raw.limit) ??
    toNumberValue(raw.customerCreditLimit);

  const sufficient =
    toBooleanValue(raw.sufficient) ??
    toBooleanValue(raw.hasSufficientCredit) ??
    toBooleanValue(raw.isSufficient) ??
    toBooleanValue(raw.creditAvailable);

  const rawDate =
    toStringValue(raw.createdAt) ??
    toStringValue(raw.createdDate) ??
    toStringValue(raw.transactionDateTime) ??
    toStringValue(raw.transactionDate) ??
    toStringValue(raw.timestamp) ??
    toStringValue(raw.date);

  const createdAt = rawDate ? formatDateTime(rawDate) : formatDateTime(new Date());

  return {
    id: toNumberValue(raw.id) ?? toNumberValue(raw.transactionId) ?? Date.now() + index,
    action,
    customerId,
    amount,
    sufficient,
    availableCredit,
    outstandingBalance,
    creditLimit,
    createdAt,
  };
}

const CreditLimit: React.FC = () => {
  const { canCreate, canDelete, canExport, canUpdate } = usePermissions();
  // Credit check is a POST (SALES:CREATE), outstanding changes are updates, available credit is a read
  const allowedMethods = methodOptions.filter(
    (option) => option.id === "available" || (option.id === "check" ? canCreate : canUpdate)
  );
  const token = localStorage.getItem("accessToken");
  const headers = useMemo(() => authHeaders(token), [token]);
  const initialRange = getDefaultDateRange();

  const [form, setForm] = useState<CreditForm>(emptyForm);
  const [localLogs, setLocalLogs] = useState<CreditLog[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<CreditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [search, setSearch] = useState("");
  const [lastAvailableCredit, setLastAvailableCredit] = useState<number | null>(null);
  const [lastCreditLimit, setLastCreditLimit] = useState<number | null>(null);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<CreditMethod>(() => (canCreate ? "check" : "available"));
  const [historyFrom, setHistoryFrom] = useState<Date | null>(initialRange.from);
  const [historyTo, setHistoryTo] = useState<Date | null>(initialRange.to);
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);
  const [showExportPopup, setShowExportPopup] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("EXCEL");
  const [exportFrom, setExportFrom] = useState<Date | null>(null);
  const [exportTo, setExportTo] = useState<Date | null>(null);
  const [showCreditActions, setShowCreditActions] = useState(true);

  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        const res = await axios.get<CustomerOption[]>("/v1/api/common/customers", { headers });
        setCustomers(Array.isArray(res.data) ? res.data : []);
      } catch (error) {
        ToasterService.error("Failed to load customers", getErrorMessage(error, "Please try again."));
      }
    };

    fetchCustomers();
  }, [headers]);

  const AMOUNT_FIELD: Partial<Record<CreditMethod, string>> = {
    check: "orderAmount",
    addOutstanding: "outstandingAmount",
    clearOutstanding: "clearingBalance",
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;

    if (name === "customerId" && value !== form.customerId) {
      setLastAvailableCredit(null);
      setLastCreditLimit(null);
    }
    if (name === "customerId" && value) {
      const field = AMOUNT_FIELD[selectedMethod];
      if (field) window.setTimeout(() => (document.getElementById(field) as HTMLInputElement | null)?.focus(), 0);
    }

    // Amounts are plain positive numbers with up to 2 decimals: digits and one point only, so a typed or
    // pasted "784-4464-464664" can't end up in the field (number fields showed it while their value was empty)
    if (name === "orderAmount" || name === "outstandingAmount" || name === "clearingBalance") {
      const [whole, ...rest] = value.replace(/[^\d.]/g, "").split(".");
      const amount = rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
      setForm((current) => ({ ...current, [name]: amount }));
      return;
    }

    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleMethodSubmit = (e: FormEvent) => {
    e.preventDefault();

    if (selectedMethod === "check") {
      void checkCredit();
      return;
    }

    if (selectedMethod === "available") {
      void getAvailableCredit();
      return;
    }

    if (selectedMethod === "addOutstanding") {
      void addOutstanding();
      return;
    }

    void clearOutstanding();
  };

  const pushLocalLog = (log: Omit<CreditLog, "id" | "createdAt">) => {
    setLocalLogs((current) => [
      {
        ...log,
        id: Date.now(),
        createdAt: formatDateTime(new Date()),
      },
      ...current,
    ]);
  };

  const validateBase = () => {
    if (!isPositiveNumber(form.customerId)) {
      ToasterService.error("Customer ID is required", "Enter a valid customer ID greater than zero.");
      return false;
    }
    return true;
  };

  const validateHistoryRange = () => {
    if (!historyFrom || !historyTo) {
      ToasterService.error("Date range is required", "Select both from and to dates for history actions.");
      return false;
    }

    if (historyFrom > historyTo) {
      ToasterService.error("Invalid date range", "The from date cannot be later than the to date.");
      return false;
    }

    return true;
  };

  const validateExportRange = () => {
    if ((exportFrom && !exportTo) || (!exportFrom && exportTo)) {
      ToasterService.error("Complete date range", "Select both from and to dates, or leave both empty.");
      return false;
    }

    if (exportFrom && exportTo && exportFrom > exportTo) {
      ToasterService.error("Invalid date range", "The from date cannot be later than the to date.");
      return false;
    }

    return true;
  };

  const fetchRecentTransactions = useCallback(
    async (silent = false) => {
      if (!isPositiveNumber(form.customerId)) return;

      try {
        setHistoryLoading(true);
        const customerId = Number(form.customerId);
        const res = await axios.get<RawCreditTransaction[] | { data?: RawCreditTransaction[] }>(
          `${API_URL}/getRecenTransactions/${customerId}`,
          { headers }
        );

        const payload = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.data) ? res.data.data : [];
        const mapped = payload.map((item, index) => mapTransaction(item, customerId, index));
        setRecentTransactions(mapped);

        if (!mapped.length && !silent) {
          ToasterService.noData("No recent transactions", "The selected customer has no recent credit transactions.");
        }
      } catch (error) {
        if (!silent) {
          ToasterService.error("Failed to load recent transactions", getErrorMessage(error, "Please try again."));
        }
      } finally {
        setHistoryLoading(false);
      }
    },
    [form.customerId, headers]
  );

  useEffect(() => {
    if (!isPositiveNumber(form.customerId)) {
      setRecentTransactions([]);
      return;
    }
    void fetchRecentTransactions(true);
  }, [form.customerId, fetchRecentTransactions]);

  const currencyOf = (id: number | string) => customers.find((customer) => String(customer.id) === String(id))?.currencyCode;
  const inCurrency = (label: string) => (currencyOf(form.customerId) ? `${t(label)} (${currencyOf(form.customerId)})` : t(label));

  const checkCredit = async () => {
    if (!validateBase()) return;
    if (!isPositiveNumber(form.orderAmount)) {
      ToasterService.error("Order amount is required", "Enter a valid order amount greater than zero.");
      return;
    }

    try {
      setLoading(true);
      const payload = {
        tenantId: getStoredTenantId(),
        customerId: Number(form.customerId),
        orderAmount: Number(form.orderAmount),
      };
      const res = await axios.post<CreditCheckResponse>(`${API_URL}/check`, payload, { headers });
      const availableCredit = Number(res.data.availableCredit || 0);
      setLastAvailableCredit(availableCredit);
      setLastCreditLimit(toNumberValue(res.data.creditLimit) ?? null);
      pushLocalLog({
        action: "CHECK",
        customerId: payload.customerId,
        amount: payload.orderAmount,
        sufficient: res.data.sufficient,
        availableCredit,
        creditLimit: toNumberValue(res.data.creditLimit),
      });
      if (res.data.sufficient) {
        ToasterService.success("Credit is sufficient");
      } else {
        ToasterService.warning("Credit is not sufficient", `Available credit is ${money(availableCredit, currencyOf(payload.customerId))}.`);
      }
      void fetchRecentTransactions(true);
    } catch (error) {
      ToasterService.error("Failed to check credit", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const getAvailableCredit = async (silent = false) => {
    if (!validateBase()) return;

    try {
      setLoading(true);
      const customerId = Number(form.customerId);
      const tenantId = getStoredTenantId();
      const res = await axios.get<number>(`${API_URL}/${customerId}/available`, {
        headers,
        params: { tenantId },
      });
      const availableCredit = Number(res.data || 0);
      setLastAvailableCredit(availableCredit);
      if (!silent) {
        pushLocalLog({
          action: "AVAILABLE",
          customerId,
          availableCredit,
        });
        ToasterService.success("Available credit loaded");
      }
    } catch (error) {
      if (!silent) {
        ToasterService.error("Failed to load available credit", getErrorMessage(error, "Please try again."));
      }
    } finally {
      setLoading(false);
    }
  };

  const addOutstanding = async () => {
    if (!validateBase()) return;
    if (!isPositiveNumber(form.outstandingAmount)) {
      ToasterService.error("Outstanding amount is required", "Enter a valid amount greater than zero.");
      return;
    }

    try {
      setLoading(true);
      const customerId = Number(form.customerId);
      const amount = Number(form.outstandingAmount);
      const tenantId = getStoredTenantId();
      await axios.put(`${API_URL}/${customerId}/add-outstanding`, null, {
        headers,
        params: { amount, tenantId },
        responseType: "text",
        transformResponse: [(data: unknown) => data],
        validateStatus: (status: number) => status >= 200 && status < 300,
      });
      pushLocalLog({
        action: "ADD_OUTSTANDING",
        customerId,
        amount,
      });
      ToasterService.success("Outstanding amount added");
      void getAvailableCredit(true);
      void fetchRecentTransactions(true);
      setForm((current) => ({ ...current, outstandingAmount: "" }));
    } catch (error) {
      ToasterService.error("Failed to add outstanding", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  // Backend confirmed via runtime error (not Swagger): `clearingBalance` is a
  // required query param on this endpoint alongside `tenantId`.
  const clearOutstanding = async () => {
    if (!validateBase()) return;
    if (!isPositiveNumber(form.clearingBalance)) {
      ToasterService.error(
        "Clearing balance is required",
        "Enter a valid clearing balance greater than zero."
      );
      return;
    }

    try {
      setLoading(true);
      const customerId = Number(form.customerId);
      const tenantId = getStoredTenantId();
      const clearingBalance = Number(form.clearingBalance);
      await axios.put(`${API_URL}/${customerId}/clear-outstanding`, null, {
        headers,
        params: { tenantId, clearingBalance },
        responseType: "text",
        transformResponse: [(data: unknown) => data],
        validateStatus: (status: number) => status >= 200 && status < 300,
      });
      pushLocalLog({
        action: "CLEAR_OUTSTANDING",
        customerId,
        amount: clearingBalance,
      });
      ToasterService.success("Outstanding balance cleared");
      void getAvailableCredit(true);
      void fetchRecentTransactions(true);
      setForm((current) => ({ ...current, clearingBalance: "" }));
    } catch (error) {
      ToasterService.error("Failed to clear outstanding", getErrorMessage(error, "Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const exportHistory = async (fromDate?: Date | null, toDate?: Date | null) => {
    if (!validateBase()) return;

    try {
      setExportLoading(true);
      const customerId = Number(form.customerId);
      const from = fromDate ? normalizeDateValue(fromDate) : undefined;
      const to = toDate ? normalizeDateValue(toDate, true) : undefined;
      const response = await axios.get(`${API_URL}/export/${customerId}`, {
        headers,
        params: {
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
        },
        responseType: "blob",
      });

      const fileName =
        extractFileName(response.headers["content-disposition"]) ||
        (from && to
          ? `credit-history-${customerId}-${from.slice(0, 10)}-to-${to.slice(0, 10)}.xlsx`
          : `credit-history-${customerId}.xlsx`);

      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      ToasterService.success("Credit history export started");
    } catch (error) {
      ToasterService.error("Failed to export credit history", getErrorMessage(error, "Please try again."));
    } finally {
      setExportLoading(false);
    }
  };

  const exportHistoryPdf = async (fromDate?: Date | null, toDate?: Date | null) => {
    if (!validateBase()) return;

    try {
      setExportLoading(true);
      const hasDateFilter = Boolean(fromDate && toDate);

      const exportRows = hasDateFilter
        ? filteredLogs.filter((log) => {
            const parsed = new Date(log.createdAt);
            if (Number.isNaN(parsed.getTime())) return true;

            const rangeStart = new Date(fromDate as Date);
            rangeStart.setHours(0, 0, 0, 0);
            const rangeEnd = new Date(toDate as Date);
            rangeEnd.setHours(23, 59, 59, 999);

            return parsed >= rangeStart && parsed <= rangeEnd;
          })
        : filteredLogs;

      if (!exportRows.length) {
        ToasterService.noData("No records to export", "No credit history found for the selected date range.");
        return;
      }

      await exportListingPdf<CreditLog>({
        title: "Credit History",
        subtitle: "Credit history export",
        reportLabel: "Sales Report",
        data: exportRows,
        fileName: "Credit_History",
        metadata: [
          { label: "Customer", value: selectedCustomer ? customerOptionLabel(selectedCustomer) : form.customerId || "Unknown" },
          {
            label: "Range",
            value:
              fromDate && toDate
                ? `${formatDate(fromDate)} to ${formatDate(toDate)}`
                : "All records",
          },
          { label: "Currency", value: selectedCustomer?.currencyCode || companyCurrency() },
          { label: "Format", value: "PDF" },
          { label: "Total", value: exportRows.length },
        ],
        columns: [
          { header: "Action", key: "action" },
          { header: "Customer ID", key: "customerId" },
          { header: "Amount", key: "amount" },
          { header: "Available Credit", key: "availableCredit" },
          { header: "Outstanding", key: "outstandingBalance" },
          { header: "Credit Limit", key: "creditLimit" },
          {
            header: "Sufficient",
            accessor: (row) => (row.sufficient === undefined ? "--" : t(row.sufficient ? "Sufficient" : "Insufficient")),
          },
          { header: "Created At", key: "createdAt" },
        ],
      });

      ToasterService.success("Credit history PDF export started");
    } catch (error) {
      ToasterService.error("Failed to export PDF", getErrorMessage(error, "Please try again."));
    } finally {
      setExportLoading(false);
    }
  };

  const openExportPopup = () => {
    setExportFrom(null);
    setExportTo(null);
    setExportFormat("EXCEL");
    setShowExportPopup(true);
  };

  const closeExportPopup = () => {
    if (exportLoading) return;
    setShowExportPopup(false);
  };

  const handleExportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validateBase() || !validateExportRange()) return;

    if (exportFrom && exportTo) {
      setHistoryFrom(exportFrom);
      setHistoryTo(exportTo);
    }

    if (exportFormat === "PDF") {
      await exportHistoryPdf(exportFrom, exportTo);
    } else {
      await exportHistory(exportFrom, exportTo);
    }

    setShowExportPopup(false);
  };

  const purgeHistory = async () => {
    if (!validateBase() || !validateHistoryRange()) return;

    try {
      setPurging(true);
      const customerId = Number(form.customerId);
      await axios.delete(`${API_URL}/purgeHistory/${customerId}`, {
        headers,
        params: {
          from: normalizeDateValue(historyFrom as Date),
          to: normalizeDateValue(historyTo as Date, true),
        },
      });
      setShowPurgeConfirm(false);
      setRecentTransactions([]);
      setLocalLogs([]);
      ToasterService.success("Credit history purged");
      void fetchRecentTransactions(true);
    } catch (error) {
      ToasterService.error("Failed to purge credit history", getErrorMessage(error, "Please try again."));
    } finally {
      setPurging(false);
    }
  };

  const baseLogs = recentTransactions.length ? recentTransactions : localLogs;

  const matches = useTextMatch(search);
  const filteredLogs = useMemo(() => {
    if (!search.trim()) return baseLogs;
    return baseLogs.filter((log) => {
      const customer = customers.find((item) => Number(item.id) === Number(log.customerId));
      return matches(log.action, log.customerId, customerDisplayName(customer), log.amount, log.availableCredit, log.sufficient);
    });
  }, [baseLogs, customers, search, matches]);

  const customerLog = baseLogs.find((log) => log.customerId === Number(form.customerId));
  const stats = useMemo(
    () => ({
      actions: baseLogs.length,
      sufficient: filteredLogs.filter((log) => log.sufficient === true).length,
      insufficient: filteredLogs.filter((log) => log.sufficient === false).length,
    }),
    [baseLogs, filteredLogs]
  );

  const selectedCustomer = useMemo(
    () => customers.find((customer) => String(customer.id) === form.customerId),
    [customers, form.customerId]
  );

  const trendChartData = useMemo(
    () =>
      baseLogs
        .slice(0, 6)
        .reverse()
        .map((log, index) => ({
          name: (() => {
            const parsed = new Date(log.createdAt);
            return Number.isNaN(parsed.getTime()) ? `Txn ${index + 1}` : parsed.toLocaleDateString(dateLocale(), { month: "short", day: "numeric" });
          })(),
          available: Number(log.availableCredit || 0),
          outstanding: Number(log.outstandingBalance || 0),
          amount: Number(log.amount || 0),
        })),
    [baseLogs]
  );

  const canPurgeDialogDescribeTarget = isPositiveNumber(form.customerId) && Boolean(historyFrom && historyTo);
  const activeMethod = methodConfig[selectedMethod];
  const ActiveMethodIcon = activeMethod.icon;
  const isClearAction = selectedMethod === "clearOutstanding";

  return (
    <>
      <PageMeta title={t("Credit Limit")} description="Manage sales credit limit checks" />
      <PageBreadcrumb pageTitle="Credit Limit" />

      <div className="max-h-[calc(100cqh-48px)] overflow-y-auto">
        <div className="w-full max-w-none space-y-2.5 px-0 py-3 sm:py-4">
          <section className="rounded-xl border border-slate-200 bg-gradient-to-br from-cyan-50 via-white to-slate-50 p-2.5 shadow-sm sm:p-3 dark:border-gray-700 dark:from-gray-900 dark:via-gray-900 dark:to-gray-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-100 bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:border-cyan-800 dark:bg-gray-800/80 dark:text-cyan-300">
                  <CreditCardIcon className="h-3 w-3" />
                  {t("Sales Credit Control")}
                </div>
                <h2 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                  {t("Customer credit")}
                </h2>
              </div>
            </div>

            <div className="sales-credit-summary mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
              <div className="rounded-lg border border-white/70 bg-white/90 p-1.5 shadow-sm dark:border-gray-700 dark:bg-gray-800/90">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("Customer")}</div>
                <div className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white">
                  <UserCircleIcon className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span className="truncate">{selectedCustomer ? customerOptionLabel(selectedCustomer) : "None"}</span>
                </div>
              </div>
              <div className="rounded-lg border border-white/70 bg-white/90 p-1.5 shadow-sm dark:border-gray-700 dark:bg-gray-800/90">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("Action")}</div>
                <div className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-white">{activeMethod.title}</div>
              </div>
              <div className="rounded-lg border border-white/70 bg-white/90 p-1.5 shadow-sm dark:border-gray-700 dark:bg-gray-800/90">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("History")}</div>
                <div className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {historyFrom && historyTo
                    ? `${formatDate(historyFrom)} - ${formatDate(historyTo)}`
                    : "None"}
                </div>
              </div>
              <div className="rounded-lg border border-cyan-100 bg-white p-1.5 shadow-sm dark:border-cyan-800 dark:bg-gray-800">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("Credit Limit")}</div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {selectedCustomer ? money(lastCreditLimit ?? customerLog?.creditLimit, selectedCustomer.currencyCode) : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-100 bg-white p-1.5 shadow-sm dark:border-emerald-800 dark:bg-gray-800">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("Available")}</div>
                <div className="mt-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400">{selectedCustomer ? money(lastAvailableCredit ?? customerLog?.availableCredit, selectedCustomer.currencyCode) : "—"}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("Actions")}</div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{stats.actions}</div>
              </div>
              <div className="rounded-lg border border-amber-100 bg-white p-1.5 shadow-sm dark:border-amber-800 dark:bg-gray-800">
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{t("Outstanding")}</div>
                <div className="mt-1 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  {selectedCustomer ? money(customerLog?.outstandingBalance, selectedCustomer.currencyCode) : "—"}
                </div>
              </div>
            </div>
          </section>

          <form onSubmit={handleMethodSubmit} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div className="flex flex-col gap-2.5 border-b border-slate-100 px-3 py-2.5 sm:px-4 dark:border-gray-800">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t("Credit actions")}</h3>
                <div className="flex items-center gap-1.5">
                  <div className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-400">
                    {activeMethod.title}
                  </div>
                  <button title={t("Show or hide credit actions")} aria-label={t("Show or hide credit actions")}
                    type="button"
                    onClick={() => setShowCreditActions((current) => !current)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 transition hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-gray-700"
                  >
                    <ChevronDownIcon className={`h-3.5 w-3.5 transition ${showCreditActions ? "rotate-180" : ""}`} />
                  </button>
                </div>
              </div>
            </div>

            <div className={`${showCreditActions ? "block" : "hidden"} p-3 sm:p-4`}>
              <div className="grid gap-2.5 xl:grid-cols-[260px_1fr]">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 shadow-sm dark:border-gray-700 dark:bg-gray-800/80">
                  <FloatingSelect
                    label={t("Customer")}
                    name="customerId"
                    value={form.customerId}
                    onChange={handleChange}
                    options={customers.map((customer) => ({
                      id: String(customer.id),
                      name: customerOptionLabel(customer),
                    }))}
                    required
                  />

                  {/* The amount sits right under the customer; picking a customer moves the cursor here */}
                  <div className="mt-2">
                  {selectedMethod === "check" && (
                    <FloatingInput
                      label={inCurrency("Order Amount")}
                      name="orderAmount"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={form.orderAmount}
                      onChange={handleChange}
                    />
                  )}
                  {selectedMethod === "addOutstanding" && (
                    <FloatingInput
                      label={inCurrency("Outstanding Amount")}
                      name="outstandingAmount"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={form.outstandingAmount}
                      onChange={handleChange}
                    />
                  )}
                  {selectedMethod === "available" && (
                    <div className="rounded-lg border border-teal-100 bg-teal-50/40 px-3 py-3 text-sm leading-6 text-slate-600 dark:border-teal-800 dark:bg-teal-900/20 dark:text-slate-300">
                      {t("No input required — just confirm the customer and submit.")}
                    </div>
                  )}
                  {isClearAction && (
                    <div className="space-y-2">
                      <FloatingInput
                        label={inCurrency("Clearing Balance")}
                        name="clearingBalance"
                        type="text"
                      inputMode="decimal"
                      autoComplete="off"
                        value={form.clearingBalance}
                        onChange={handleChange}
                      />
                      <div className="rounded-lg border border-rose-100 bg-rose-50/40 px-3 py-2 text-xs leading-5 text-slate-600 dark:border-rose-800 dark:bg-rose-900/20 dark:text-slate-300">
                        {t("Enter the amount you want to clear.")}
                      </div>
                    </div>
                  )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className={`inline-flex min-w-[160px] items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-white shadow-sm transition focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:opacity-70 ${activeMethod.buttonClassName}`}
                    >
                      <ActiveMethodIcon className="h-4 w-4" />
                      {activeMethod.buttonLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm(emptyForm)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-gray-600 dark:bg-gray-800 dark:text-slate-200 dark:hover:bg-gray-700"
                    >
                      <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                      {t("Reset")}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{t("Choose action")}</div>
                    <div className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-gray-800 dark:text-slate-400">
                      {allowedMethods.length} actions
                    </div>
                  </div>

                  <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                    {allowedMethods.map((option) => {
                      const optionConfig = methodConfig[option.id];
                      const OptionIcon = optionConfig.icon;
                      const isActive = selectedMethod === option.id;

                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setSelectedMethod(option.id)}
                          className={`group rounded-lg border p-2 text-left transition ${
                            isActive
                              ? "border-cyan-300 bg-cyan-50/70 shadow-sm ring-2 ring-cyan-100 dark:border-cyan-700 dark:bg-cyan-900/20 dark:ring-cyan-900"
                              : "border-slate-200 bg-white hover:border-cyan-200 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-cyan-700 dark:hover:bg-gray-700"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                                isActive
                                  ? optionConfig.toneClassName
                                  : "border-slate-200 bg-slate-50 text-slate-500 dark:border-gray-600 dark:bg-gray-700 dark:text-slate-400"
                              }`}
                            >
                              <OptionIcon className="h-3.5 w-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h4 className="text-[11px] font-semibold leading-tight text-slate-900 dark:text-white">{option.name}</h4>
                                {isActive && (
                                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] font-semibold text-cyan-700 shadow-sm dark:bg-gray-800 dark:text-cyan-300">
                                    {t("Active")}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{t("Credit trend")}</h4>
                    <div className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-gray-800 dark:text-slate-400">
                      {t("Last")} {trendChartData.length || 0} records
                    </div>
                  </div>

                  <div className="h-32">
                    {trendChartData.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={trendChartData} barGap={6}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                          <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                          <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "rgba(15, 23, 42, 0.95)",
                              border: "1px solid #334155",
                              borderRadius: 8,
                              color: "#e2e8f0",
                            }}
                            labelStyle={{ color: "#e2e8f0" }}
                            itemStyle={{ color: "#e2e8f0" }}
                          />
                          <Bar dataKey="available" fill="#0f766e" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="outstanding" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-500 dark:bg-gray-800 dark:text-slate-400">
                        {t("No chart data yet")}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {!showCreditActions && (
              <div className="px-3 py-3 sm:px-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
                    <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                      {t("Selected Customer")}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedCustomer ? customerOptionLabel(selectedCustomer) : "Choose customer"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
                    <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                      {t("Selected Action")}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">{activeMethod.buttonLabel}</div>
                  </div>
                </div>
              </div>
            )}
          </form>

          <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4 dark:border-gray-700 dark:bg-gray-900">
            <div className="mb-2.5 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t("Recent credit actions")}</h3>
                <div className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-gray-800 dark:text-slate-300">
                  {filteredLogs.length} items
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button title={t("Refresh history")} aria-label={t("Refresh history")}
                  type="button"
                  onClick={() => void fetchRecentTransactions()}
                  disabled={historyLoading || !isPositiveNumber(form.customerId)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:text-slate-200 dark:hover:bg-gray-800"
                >
                  <ArrowPathIcon className="h-4 w-4" />
                </button>
                {canExport && (<button title={t("Export history")} aria-label={t("Export history")}
                  type="button"
                  onClick={openExportPopup}
                  disabled={exportLoading || !isPositiveNumber(form.customerId)}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ArrowDownTrayIcon className="h-4 w-4" />
                </button>)}
                {canDelete && (
                  <button title={t("Delete history")} aria-label={t("Delete history")}
                    type="button"
                    onClick={() => setShowPurgeConfirm(true)}
                    disabled={purging || !isPositiveNumber(form.customerId)}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-2.5 py-1.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {historyLoading ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t("Loading recent credit activity...")}</div>
            ) : filteredLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10">
                <CreditCardIcon className="mb-2 h-10 w-10 text-gray-400 dark:text-gray-500" />
                <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">{t("No credit actions yet")}</p>
              </div>
            ) : (
              <div className="space-y-2 pr-1">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 transition hover:border-cyan-200 hover:bg-cyan-50/40 sm:flex-row sm:items-center sm:justify-between dark:border-gray-700 dark:bg-gray-800 dark:hover:border-cyan-700 dark:hover:bg-cyan-900/20"
                  >
                    {(() => {
                      const customer = customers.find((item) => Number(item.id) === Number(log.customerId));
                      return (
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300">
                              {log.action}
                            </span>
                            <span className="text-sm font-medium text-slate-900 dark:text-white">{customerDisplayName(customer)}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{log.createdAt}</div>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t("Amount")}</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                          {log.amount === undefined ? "--" : money(log.amount, currencyOf(log.customerId))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t("Available")}</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                          {log.availableCredit === undefined ? "--" : money(log.availableCredit, currencyOf(log.customerId))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t("Outstanding")}</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                          {log.outstandingBalance === undefined ? "--" : money(log.outstandingBalance, currencyOf(log.customerId))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t("Credit Limit")}</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                          {log.creditLimit === undefined ? "--" : money(log.creditLimit, currencyOf(log.customerId))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t("Result")}</div>
                        <div className="mt-0.5">
                          {log.sufficient === undefined ? (
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">--</span>
                          ) : (
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                log.sufficient
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                  : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                              }`}
                            >
                              {t(log.sufficient ? "Sufficient" : "Insufficient")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showPurgeConfirm}
        title={t("Purge Credit History")}
        message={
          canPurgeDialogDescribeTarget
            ? `Delete credit history for ${customerDisplayName(selectedCustomer)} from ${formatDate(historyFrom)} to ${formatDate(historyTo)}?`
            : "Select a customer and valid date range before purging credit history."
        }
        confirmLabel={t(purging ? "Purging..." : "Purge")}
        cancelLabel={t("Cancel")}
        variant="danger"
        onConfirm={() => void purgeHistory()}
        onCancel={() => setShowPurgeConfirm(false)}
      />

      <PaginatedPopup
        isOpen={showExportPopup}
        title={t("Export Credit History")}
        subtitle={t("Select the date range and export format before downloading.")}
        onClose={closeExportPopup}
        onSubmit={handleExportSubmit}
        submitting={exportLoading}
        submitLabel={t(exportLoading ? "Exporting..." : "Submit Export")}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Export Options",
            fields: [
              <FloatingDateRangePicker
                label={t("Export Date Range")}
                startDate={exportFrom}
                endDate={exportTo}
                onChange={([start, end]) => {
                  setExportFrom(start);
                  setExportTo(end || start);
                }}
                placeholder=""
              />,
              <FloatingSelect
                label={t("Export Format")}
                value={exportFormat}
                onChange={(event) => setExportFormat(event.target.value as ExportFormat)}
                includeEmptyOption={false}
                options={[
                  { id: "EXCEL", name: "Excel Export" },
                  { id: "PDF", name: "PDF Export" },
                ]}
              />,
              <div className="md:col-span-2 rounded-2xl border border-cyan-100 bg-cyan-50 px-4 py-4 text-sm leading-6 text-cyan-900 dark:border-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-200">
                {exportFrom && exportTo
                  ? `Exporting ${exportFormat === "PDF" ? "PDF" : "Excel"} for ${formatDate(exportFrom)} to ${formatDate(exportTo)}.`
                  : `Exporting ${exportFormat === "PDF" ? "PDF" : "Excel"} for all available records.`}
              </div>,
            ],
          },
        ]}
      />
    </>
  );
};

export default CreditLimit;
