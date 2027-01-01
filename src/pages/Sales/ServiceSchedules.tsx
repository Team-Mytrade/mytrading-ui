import React, { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  ArrowPathIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ClockIcon,
  PencilSquareIcon,
  TrashIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import { AddButton } from "../../components/common/AddButton";
import DynamicPopup from "../../components/common/Popup";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import PaginatedPopup from "../../components/common/unpopup";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import {
  FloatingDatePicker,
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
  FloatingTextarea,
} from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { todayIso } from "../../utils/localDate";
import { usePermissions } from "../../access/usePermissions";

import { t } from "../../i18n/i18n";
type LocalTime = {
  hour: number;
  minute: number;
  second: number;
  nano: number;
};

type ServiceSchedule = {
  id: number;
  scheduleNo: string;
  serviceOrderId: number;
  customerId: number;
  assignedEmployeeId: number;
  scheduledDate: string;
  startTime: LocalTime | string;
  endTime: LocalTime | string;
  status: string;
  remarks: string;
};

type SalesPersonOption = {
  id: number;
  name?: string;
  code?: string;
  employeeId?: number | null;
};

type SalesOrderOption = {
  id: number;
  orderNo?: string;
  soNumber?: string;
  orderNumber?: string;
  customerId?: number;
  quotationType?: "PRODUCT" | "SERVICE" | string;
};

type CustomerOption = {
  id: number;
  name?: string;
  customerName?: string;
  companyName?: string;
  tradeName?: string;
};

type ScheduleForm = {
  serviceOrderId: string;
  customerId: string;
  assignedEmployeeId: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  remarks: string;
};

const API_URL = "/v1/api/sales/service-schedules";
const SALES_ORDERS_URL = "/v1/api/sales/sales-orders/schedule/orders";
const CUSTOMERS_URL = "/v1/api/sales/quotations/getCustomers";
const PAGE_SIZE = 10;
const statusOptions = [
  "PENDING",
  "ASSIGNED",
  "ACCEPTED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];

// 🔧 Route paths — matches your app's actual routes.
const USERS_PAGE_PATH = "/role_config";
const CUSTOMERS_PAGE_PATH = "/customer-management";

const emptyForm: ScheduleForm = {
  serviceOrderId: "",
  customerId: "",
  assignedEmployeeId: "",
  scheduledDate: todayIso(),
  startTime: "",
  endTime: "",
  remarks: "",
};

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    return data?.message || data?.detail || data?.error || data?.title || fallback;
  }
  return fallback;
}

function formatTime(value: LocalTime | string | undefined) {
  if (!value) return "--";
  if (typeof value === "string") return value;
  return `${String(value.hour).padStart(2, "0")}:${String(value.minute).padStart(2, "0")}:${String(
    value.second || 0
  ).padStart(2, "0")}`;
}

function requestTime(value: string) {
  return value ? `${value}:00` : "00:00:00";
}

function htmlTime(value: LocalTime | string | undefined) {
  const formatted = formatTime(value);
  return formatted === "--" ? "" : formatted.slice(0, 5);
}

function isPositiveNumber(value: string) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

// Resolves a customer ID to a friendly display name using the loaded list.
function getCustomerDisplayName(customerId: number, customers: CustomerOption[]): string {
  const customer = customers.find((item) => Number(item.id) === Number(customerId));
  if (!customer) return `Customer #${customerId}`;
  return (
    customer.customerName ||
    customer.name ||
    customer.tradeName ||
    customer.companyName ||
    `Customer #${customer.id}`
  );
}

// Friendly fallback when we can't find the sales person for an assigned id.
function getEmployeeDisplayNameFallback(assignedEmployeeId: number) {
  if (!assignedEmployeeId || Number(assignedEmployeeId) <= 0) return "--";
  return "Unassigned";
}

// Resolve the sales order label for the schedule sub-line.
function resolveScheduleOrderLabel(
  serviceOrderId: number | string | undefined | null,
  orders: SalesOrderOption[]
): string {
  if (serviceOrderId === null || serviceOrderId === undefined) return "--";
  const numeric = Number(serviceOrderId);
  if (!Number.isFinite(numeric) || numeric <= 0) return "--";
  const match = orders.find((o) => Number(o.id) === numeric);
  if (!match) return "--";
  return match.orderNo || match.soNumber || match.orderNumber || `Order #${match.id}`;
}

const ServiceSchedules: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const navigate = useNavigate();
  const token = localStorage.getItem("accessToken");
  const headers = token
    ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
    : undefined;

  const [listError, setListError] = useState<unknown>(null);
  const [schedules, setSchedules] = useState<ServiceSchedule[]>([]);
  const [salesPersons, setSalesPersons] = useState<SalesPersonOption[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrderOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [form, setForm] = useState<ScheduleForm>(emptyForm);
  const [showFormModal, setShowFormModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteSchedule, setDeleteSchedule] = useState<ServiceSchedule | null>(null);
  const [statusTarget, setStatusTarget] = useState<ServiceSchedule | null>(null);
  const [statusValue, setStatusValue] = useState("PENDING");
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);

  useEffect(() => {
    fetchSchedules();
    fetchSalesPersons();
    fetchSalesOrders();
    fetchCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upsertSchedule = (schedule: ServiceSchedule) => {
    setSchedules((current) => {
      const exists = current.some((item) => item.id === schedule.id);
      if (exists) return current.map((item) => (item.id === schedule.id ? schedule : item));
      return [schedule, ...current];
    });
  };

  const fetchSchedules = async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<ServiceSchedule[]>(API_URL, { headers });
      const data = Array.isArray(res.data) ? res.data : [];
      setSchedules(data);
      if (data.length === 0) ToasterService.noData("No service schedules found");
    } catch (error) {
      setListError(error);
      ToasterService.error(
        "Failed to load service schedules",
        getErrorMessage(error, "Please try again.")
      );
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchSalesPersons = async () => {
    try {
      const res = await axios.get<SalesPersonOption[]>("/v1/api/sales/sales-persons", { headers });
      setSalesPersons(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      ToasterService.error("Failed to load employees", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchSalesOrders = async () => {
    try {
      const res = await axios.get<SalesOrderOption[]>(SALES_ORDERS_URL, { headers });
      setSalesOrders(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      ToasterService.error("Failed to load sales orders", getErrorMessage(error, "Please try again."));
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await axios.get<CustomerOption[]>(CUSTOMERS_URL, { headers });
      setCustomers(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      ToasterService.error("Failed to load customers", getErrorMessage(error, "Please try again."));
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((current) => {
      const next = { ...current, [name]: value };

      // Auto-fill customer when a service order is picked — but the user can
      // still change it afterwards if the order's customer is wrong.
      if (name === "serviceOrderId") {
        const order = salesOrders.find((item) => String(item.id) === value);
        if (order?.customerId) {
          next.customerId = String(order.customerId);
        }
      }

      return next;
    });
  };

  const buildPayload = () => ({
    serviceOrderId: Number(form.serviceOrderId),
    customerId: Number(form.customerId),
    assignedEmployeeId: Number(form.assignedEmployeeId) || 0,
    scheduledDate: form.scheduledDate,
    startTime: requestTime(form.startTime),
    endTime: requestTime(form.endTime),
    remarks: form.remarks,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!isPositiveNumber(form.serviceOrderId)) {
      ToasterService.error(
        "Service order required",
        "Select the service order this schedule belongs to."
      );
      return;
    }
    if (!isPositiveNumber(form.customerId)) {
      ToasterService.error("Customer required", "Select the customer for this schedule.");
      return;
    }
    if (!form.scheduledDate || !form.startTime || !form.endTime) {
      ToasterService.error(
        "Schedule time required",
        "Scheduled date, start time, and end time are required."
      );
      return;
    }

    try {
      setSubmitting(true);
      const res = await axios.post<ServiceSchedule>(API_URL, buildPayload(), { headers });
      upsertSchedule(res.data);
      ToasterService.success("Service schedule created");
      closeForm();
    } catch (error) {
      ToasterService.error(
        "Failed to save service schedule",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCreate = () => {
    setForm(emptyForm);
    setShowFormModal(true);
  };

  const closeForm = () => {
    setForm(emptyForm);
    setShowFormModal(false);
  };

  const openFromSchedule = (schedule: ServiceSchedule) => {
    setForm({
      serviceOrderId: String(schedule.serviceOrderId || ""),
      customerId: String(schedule.customerId || ""),
      assignedEmployeeId: String(schedule.assignedEmployeeId || ""),
      scheduledDate: schedule.scheduledDate || todayIso(),
      startTime: htmlTime(schedule.startTime),
      endTime: htmlTime(schedule.endTime),
      remarks: schedule.remarks || "",
    });
    setShowFormModal(true);
  };

  const openStatusModal = (schedule: ServiceSchedule) => {
    setStatusTarget(schedule);
    setStatusValue(schedule.status || "PENDING");
  };

  const closeStatusModal = () => {
    setStatusTarget(null);
    setStatusValue("PENDING");
  };

  const confirmStatusUpdate = async () => {
    if (!statusTarget || !statusValue) {
      ToasterService.error("Status is required");
      return;
    }
    try {
      setStatusUpdatingId(statusTarget.id);
      const res = await axios.patch<ServiceSchedule>(
        `${API_URL}/${statusTarget.id}/status`,
        null,
        { headers, params: { status: statusValue } }
      );
      upsertSchedule(res.data);
      ToasterService.success("Schedule status updated");
      closeStatusModal();
    } catch (error) {
      ToasterService.error("Failed to update status", getErrorMessage(error, "Please try again."));
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteSchedule) return;

    try {
      await axios.delete(`${API_URL}/${deleteSchedule.id}`, {
        headers,
        skipSessionExpiredHandling: true,
      } as any);
      setSchedules((current) => current.filter((item) => item.id !== deleteSchedule.id));
      ToasterService.success("Service schedule deleted");
    } catch (error) {
      ToasterService.error(
        "Failed to delete schedule",
        getErrorMessage(error, "Please try again.")
      );
    } finally {
      setDeleteSchedule(null);
    }
  };

  const stats = useMemo(
    () => ({
      total: schedules.length,
      pending: schedules.filter((item) => item.status === "PENDING").length,
      inProgress: schedules.filter((item) => item.status === "IN_PROGRESS").length,
      completed: schedules.filter((item) => item.status === "COMPLETED").length,
    }),
    [schedules]
  );

  const employeeOptions = useMemo(
    () =>
      salesPersons
        .map((person) => ({
          id: String(person.employeeId || person.id),
          name: person.name || `Person #${person.id}`,
        }))
        .filter((item) => Number(item.id) > 0),
    [salesPersons]
  );

  // ✅ Customer dropdown shows names, not IDs.
  const customerOptions = useMemo(
    () =>
      customers
        .map((customer) => ({
          id: String(customer.id),
          name:
            customer.customerName ||
            customer.name ||
            customer.tradeName ||
            customer.companyName ||
            `Customer #${customer.id}`,
        }))
        .filter((item) => Number(item.id) > 0),
    [customers]
  );

  const hasOrderTypeInfo = salesOrders.some((order) => Boolean(order.quotationType));
  const salesOrderOptions = useMemo(
    () =>
      salesOrders
        // Orders with services to schedule: services only, or products and services together
        .filter((order) => !hasOrderTypeInfo || order.quotationType === "SERVICE" || order.quotationType === "MIXED")
        .map((order) => ({
          id: String(order.id),
          name:
            order.orderNo || order.soNumber || order.orderNumber || `Order #${order.id}`,
        }))
        .filter((item) => Number(item.id) > 0),
    [salesOrders, hasOrderTypeInfo]
  );

  const getEmployeeDisplayName = (employeeId: number) => {
    const person = salesPersons.find(
      (item) => Number(item.employeeId || item.id) === Number(employeeId)
    );
    if (!person) return getEmployeeDisplayNameFallback(employeeId);
    return person.name || getEmployeeDisplayNameFallback(employeeId);
  };

  // Find the sales person record for an assigned employee id so we can build
  // a proper redirect URL.
  const findSalesPersonByAssignedId = (assignedEmployeeId: number) => {
    return salesPersons.find(
      (item) => Number(item.employeeId || item.id) === Number(assignedEmployeeId)
    );
  };

  // ── Click-to-redirect helpers ─────────────────────────────────────
  const goToEmployee = (assignedEmployeeId: number | string | undefined | null) => {
    if (!USERS_PAGE_PATH) return;
    if (assignedEmployeeId === null || assignedEmployeeId === undefined) return;
    const numeric = Number(assignedEmployeeId);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    const person = findSalesPersonByAssignedId(numeric);
    const name = person?.name || `Employee #${numeric}`;
    const targetId = person?.employeeId ?? person?.id ?? numeric;

    // Pass both userId and employeeId params so whichever the target page
    // reads, the filter will apply.
    navigate(
      `${USERS_PAGE_PATH}?tab=users&userId=${encodeURIComponent(
        String(targetId)
      )}&employeeId=${encodeURIComponent(String(targetId))}&userName=${encodeURIComponent(name)}`
    );
  };

  const goToCustomer = (customerId: number | string | undefined | null) => {
    if (!CUSTOMERS_PAGE_PATH) return;
    if (customerId === null || customerId === undefined) return;
    const numeric = Number(customerId);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    const customer = customers.find((c) => Number(c.id) === numeric);
    const name = customer ? getCustomerDisplayName(numeric, customers) : `Customer #${numeric}`;
    navigate(
      `${CUSTOMERS_PAGE_PATH}?customerIds=${numeric}&customerName=${encodeURIComponent(name)}`
    );
  };

  const columns: ColumnDef<ServiceSchedule>[] = [
    {
      key: "scheduleNo",
      label: "Schedule",
      sortable: true,
      render: (schedule) => (
        <div>
          <div className="font-medium text-cyan-700 dark:text-cyan-400">
            {schedule.scheduleNo || `Schedule #${schedule.id}`}
          </div>
          {/* CHANGED: show the order number, not "Service Order: 42". */}
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {resolveScheduleOrderLabel(schedule.serviceOrderId, salesOrders)}
          </div>
        </div>
      ),
    },
    {
      // ✅ Customer column shows a clickable name → customer-management filter.
      key: "customerId",
      label: "Customer",
      sortable: true,
      sortValueGetter: (schedule) => getCustomerDisplayName(schedule.customerId, customers),
      render: (schedule) => {
        const name = getCustomerDisplayName(schedule.customerId, customers);
        return (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              goToCustomer(schedule.customerId);
            }}
            className="max-w-[220px] truncate text-left text-sm text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={`${t("View")} ${name}`}
          >
            {name}
          </button>
        );
      },
    },
    {
      // ✅ Employee column shows a clickable name → role_config/users filter.
      key: "assignedEmployeeId",
      label: "Employee",
      sortable: true,
      sortValueGetter: (schedule) => getEmployeeDisplayName(schedule.assignedEmployeeId),
      render: (schedule) => {
        const name = getEmployeeDisplayName(schedule.assignedEmployeeId);
        const hasAssignee =
          schedule.assignedEmployeeId !== null &&
          schedule.assignedEmployeeId !== undefined &&
          Number(schedule.assignedEmployeeId) > 0;

        if (!hasAssignee || name === "--" || name === "Unassigned") {
          return <span className="text-sm text-slate-500 dark:text-slate-400">{name}</span>;
        }

        return (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              goToEmployee(schedule.assignedEmployeeId);
            }}
            className="max-w-[180px] truncate text-left text-sm text-cyan-700 hover:text-cyan-800 hover:underline dark:text-cyan-400 dark:hover:text-cyan-300"
            title={`${t("View")} ${name}`}
          >
            {name}
          </button>
        );
      },
    },
    {
      key: "scheduledDate",
      label: "Date",
      sortable: true,
      render: (schedule) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">
          {schedule.scheduledDate || "--"}
        </span>
      ),
    },
    {
      key: "startTime",
      label: "Time",
      sortable: false,
      render: (schedule) => (
        <span className="text-sm text-slate-700 dark:text-slate-300">
          {formatTime(schedule.startTime)} - {formatTime(schedule.endTime)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (schedule) => (
        <span data-sales-status={schedule.status} className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">
          {schedule.status || "N/A"}
        </span>
      ),
    },
    {
      key: "actions",
      compactActions: true,
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (schedule) => (
        <>
          {canCreate && (
            <button
              type="button"
              onClick={() => openFromSchedule(schedule)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cyan-50 hover:text-cyan-600 dark:text-slate-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
              title={t("Copy to create")}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          )}
          {canUpdate && (
            <button
              type="button"
              onClick={() => openStatusModal(schedule)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-green-50 hover:text-green-600 dark:text-slate-500 dark:hover:bg-green-950/40 dark:hover:text-green-400"
              title={t("Set status")}
            >
              <CheckCircleIcon className="h-4 w-4" />
            </button>
          )}
          {canDelete && (<button
            type="button"
            onClick={() => setDeleteSchedule(schedule)}
            className="sales-delete-action rounded-lg p-1.5 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title={t("Delete")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>)}
        </>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Service Schedules")} description="Manage service schedules" />
      <PageBreadcrumb
        pageTitle="Service Schedules"
        actions={<AddButton short onClick={openCreate} label={t("Add schedule")} />}
      />

      <div className="w-full max-w-none space-y-6 px-0 py-6 sm:py-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard label={t("Schedules")} value={stats.total} icon={<CalendarDaysIcon />} />
          <StatsCard
            label={t("Pending")}
            value={stats.pending}
            icon={<ClockIcon />}
            gradient="from-orange-50 to-yellow-50"
            borderColor="border-orange-100"
            labelColor="text-orange-600"
          />
          <StatsCard
            label={t("In Progress")}
            value={stats.inProgress}
            icon={<UserIcon />}
            gradient="from-blue-50 to-cyan-50"
            borderColor="border-blue-100"
            labelColor="text-blue-600"
          />
          <StatsCard
            label={t("Completed")}
            value={stats.completed}
            icon={<CheckCircleIcon />}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
          />
        </div>

        <ReusableTable
          data={schedules}
          loadError={listError}
          onRetry={fetchSchedules}
          columns={columns}
          loading={loading}
          pageSize={PAGE_SIZE}
          defaultSortKey="scheduledDate"
          defaultSortOrder="desc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-12">
              <CalendarDaysIcon className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
              <p className="mb-2 text-sm text-gray-500 dark:text-slate-400">
                {t("No service schedules found")}
              </p>
              {canCreate && (<button
                type="button"
                onClick={openCreate}
                className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                {t("Create your first service schedule")}
              </button>)}
            </div>
          }
        />
      </div>

      {/* Create modal — Customer field is back, showing names */}
      <PaginatedPopup
        isOpen={showFormModal}
        title={t("Create Service Schedule")}
        subtitle={t("Select a sales order and customer, then set the schedule")}
        onClose={closeForm}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel={t("Create Service Schedule")}
        maxWidthClassName="max-w-2xl"
        tabs={[
          {
            label: "Schedule Info",
            fields: [
              <FloatingSelect
                key="serviceOrderId"
                label={t("Service Order")}
                name="serviceOrderId"
                value={form.serviceOrderId}
                onChange={handleChange}
                emptyOptionLabel={t("Select service order")}
                options={salesOrderOptions}
                required
              />,
              <FloatingSelect
                key="customerId"
                label={t("Customer")}
                name="customerId"
                value={form.customerId}
                onChange={handleChange}
                emptyOptionLabel={t("Select customer")}
                options={customerOptions}
                required
              />,
              <FloatingSelect
                key="assignedEmployeeId"
                label={t("Assigned Employee")}
                name="assignedEmployeeId"
                value={form.assignedEmployeeId}
                onChange={handleChange}
                emptyOptionLabel=""
                options={employeeOptions}
              />,
              <div key="scheduledDate" className="md:col-span-2">
                <FloatingDatePicker
                  label={t("Scheduled Date")}
                  name="scheduledDate"
                  value={form.scheduledDate}
                  onChange={handleChange}
                  required
                />
              </div>,
            ],
          },
          {
            label: "Timing & Notes",
            fields: [
              <FloatingInput
                key="startTime"
                label={t("Start Time")}
                name="startTime"
                type="time"
                value={form.startTime}
                onChange={handleChange}
                required
              />,
              <FloatingInput
                key="endTime"
                label={t("End Time")}
                name="endTime"
                type="time"
                value={form.endTime}
                onChange={handleChange}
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

      {/* Status Update Modal */}
      <PaginatedPopup
        isOpen={!!statusTarget}
        title={t("Update Schedule Status")}
        subtitle={
          statusTarget ? `Schedule ${statusTarget.scheduleNo || `#${statusTarget.id}`}` : ""
        }
        onClose={closeStatusModal}
        onSubmit={(e) => {
          e.preventDefault();
          void confirmStatusUpdate();
        }}
        submitting={statusUpdatingId === statusTarget?.id}
        submitLabel={t("Update Status")}
        maxWidthClassName="max-w-lg"
        tabs={[
          {
            label: "Status",
            fields: [
              <FloatingSelect
                key="statusValue"
                label={t("Status")}
                name="statusValue"
                value={statusValue}
                onChange={(e) => setStatusValue(e.target.value)}
                includeEmptyOption={false}
                options={statusOptions.map((status) => ({ id: status, name: status }))}
                required
              />,
            ],
          },
        ]}
      />

      <DynamicPopup
        isPopupOpen={!!deleteSchedule}
        setIsPopupOpen={(open) => {
          if (!open) setDeleteSchedule(null);
        }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete Service Schedule")}
        subText={
          deleteSchedule
            ? `Are you sure you want to delete schedule #${deleteSchedule.id}?`
            : "Are you sure?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteSchedule(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default ServiceSchedules;
