import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  ChangeEvent,
} from "react";
import axios from "axios";
import {
  PencilSquareIcon,
  TrashIcon,
  XMarkIcon,
  CalendarIcon,
  ClockIcon,
  FlagIcon,
  UserIcon,
  BuildingOfficeIcon,
  UsersIcon,
  EnvelopeIcon,
  PhoneIcon,
  ChatBubbleLeftIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";
import "react-datepicker/dist/react-datepicker.css";
import {
  FloatingInput,
  FloatingSelect1 as FloatingSelect,
  FloatingTextarea,
} from "../../components/inputfeild/FloatingInput";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { usePermissions } from "../../access/usePermissions";
import { MineAllToggle, useMyUsername, useOwnerView } from "./crmOwnership";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import StatsCard from "../../components/common/Statscard";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import {
  ACTIVITY_STATUS_OPTIONS,
  ACTIVITY_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  apiError,
  contactsOfCustomers,
  toDateTimeInput,
  withZoneOffset,
  crmDateTime,
  isOverdue,
} from "./crmShared";
import { formatDate as companyFormatDate } from "../../company/format";
import TasksCalendar from "./TasksCalendar";
import LoadProblem from "../../components/common/LoadProblem";

import { t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import BestTimes from "../../smartchecks/BestTimes";
import { useLocation, useNavigate } from "react-router";
import type { ActivityStart } from "../../voice/commandDraft";
const API_BASE = "/v1/api/crm/activities";
const LEADS_API = "/v1/api/crm/leads";
const CUSTOMERS_API = "/v1/api/common/customers";
const CONTACTS_API = "/v1/api/crm/contacts";
const PAGE_SIZE = 10;

interface Lead {
  id: number;
  name: string;
  // Converted: the lead became a customer, so tasks go to the customer instead
  converted?: boolean;
  status?: string;
}

interface Customer {
  id: number;
  name?: string;
  customerName?: string;
  contacts?: Contact[];
}

interface Contact {
  id: number;
  fullName: string;
  customerId?: number | null;
}

interface Activity {
  id: number;
  title: string;
  description?: string;
  activityType?: string;
  priority?: string;
  status?: string;
  scheduledTime?: string;
  completedTime?: string;
  assignedTo?: string;
  lead?: Lead | null;
  customer?: Customer | null;
  contact?: Contact | null;
}

const getCustomerLabel = (c?: Customer | null) =>
  c?.customerName || c?.name || "";

const Tasks: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const [listError, setListError] = useState<unknown>(null);
  const [loaded, setLoaded] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [form, setForm] = useState<Partial<Activity>>({});
  const [showFormModal, setShowFormModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(
    null
  );
  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedType] = useState<string>("");
  const [selectedStatus] = useState<string>("");
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const { users: directoryUsers } = useUserDirectory();
  const me = useMyUsername();
  const owners = useOwnerView("tasks");
  const showsPerson = owners.shows;
  // List or calendar (8.4.4), remembered on this browser
  const [view, setViewState] = useState<"list" | "calendar">(() => {
    try {
      return localStorage.getItem("crm.tasksView") === "calendar" ? "calendar" : "list";
    } catch {
      return "list";
    }
  });
  // The switch stands in another row in each view: whoever pressed it stays on it
  const viewSwitchRef = useRef<HTMLDivElement>(null);
  const switched = useRef(false);
  useEffect(() => {
    if (switched.current) viewSwitchRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    switched.current = false;
  }, [view]);
  const setView = (next: "list" | "calendar") => {
    switched.current = next !== view;
    setViewState(next);
    try {
      localStorage.setItem("crm.tasksView", next);
    } catch {
      // storage unavailable: the choice lasts for this page only
    }
  };
  // Mine: the tasks assigned to the signed-in person
  const shownActivities = useMemo(() => activities.filter((a) => showsPerson(a.assignedTo)), [activities, showsPerson]);

  useEffect(() => {
    if (showFormModal || showViewModal || showDeleteConfirm) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [showFormModal, showViewModal, showDeleteConfirm]);

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredActivities = useMemo(() => {
    const term = search.toLowerCase();
    return shownActivities.filter((a) => {
      const matchesSearch = [
        a.title,
        a.description,
        a.activityType,
        a.priority,
        a.status,
        a.assignedTo,
        a.lead?.name,
        getCustomerLabel(a.customer),
        a.contact?.fullName,
      ]
        .filter(Boolean)
        .some((t) => String(t).toLowerCase().includes(term));
      const matchesType = selectedType
        ? a.activityType === selectedType
        : true;
      const matchesStatus = selectedStatus ? a.status === selectedStatus : true;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [search, shownActivities, selectedType, selectedStatus]);

  const fetchAll = async () => {
    setListError(null);
    try {
      const [actRes, leadRes, custRes] = await Promise.all([
        axios.get(API_BASE),
        axios.get(LEADS_API),
        axios.get(CUSTOMERS_API),
      ]);
      const contactRes = await axios
        .get(CONTACTS_API)
        .catch(() => ({ data: [] as Contact[] }));
      const customersList = custRes.data || [];
      const customerContacts = contactsOfCustomers(customersList);
      setActivities(actRes.data || []);
      setLoaded(true);
      setLeads(leadRes.data || []);
      setCustomers(customersList);
      setContacts(
        customerContacts.length ? customerContacts : contactRes.data || []
      );
    } catch (err) {
      setListError(err);
      console.error("Fetch error:", err);
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  // Kept as the service's local date-time text ("2026-10-15T10:30:00"), never converted to UTC
  const setDateField = (
    field: "scheduledTime" | "completedTime",
    value: string
  ) =>
    setForm((f) => ({
      ...f,
      [field]: value ? `${value}:00` : undefined,
    }));

  const getActivityPayload = (a: Partial<Activity>) => ({
    title: a.title,
    description: a.description,
    activityType: a.activityType?.toUpperCase(),
    priority: a.priority?.toUpperCase(),
    status: a.status?.toUpperCase(),
    // A picked time is the display zone's wall time: sent with that zone's offset (a time read from the service
    // already has one and goes back unchanged)
    scheduledTime: withZoneOffset(a.scheduledTime),
    completedTime: withZoneOffset(a.completedTime),
    assignedTo: a.assignedTo,
  });

  const getLinkQuery = (a: Partial<Activity>) => {
    const leadId = a.lead?.id;
    const customerId = a.customer?.id;
    const contactId = a.contact?.id;
    const params = new URLSearchParams();
    if (leadId) params.set("leadId", String(leadId));
    if (customerId) params.set("customerId", String(customerId));
    if (contactId) params.set("contactId", String(contactId));
    return params.toString() ? `?${params.toString()}` : "";
  };

  const handleSave = async () => {
    if (!form.title?.trim()) {
      ToasterService.error("Title is required");
      return;
    }
    if (!form.activityType) {
      ToasterService.error("Choose the activity type");
      return;
    }
    if (form.scheduledTime && form.completedTime
        && new Date(withZoneOffset(form.completedTime) as string).getTime() < new Date(withZoneOffset(form.scheduledTime) as string).getTime()) {
      ToasterService.error("Completed time can't be before the scheduled time");
      return;
    }
    try {
      setIsSaving(true);
      const payload = getActivityPayload(form);
      const query = getLinkQuery(form);
      if (form.id) {
        await axios.put(`${API_BASE}/${form.id}${query}`, payload);
      } else {
        await axios.post(`${API_BASE}${query}`, payload);
      }
      await fetchAll();
      ToasterService.success(
        form.id ? "Task updated" : "Task added"
      );
      resetForm();
    } catch (err) {
      console.error("Error saving activity:", err);
      ToasterService.error(apiError(err, "Failed to save activity"));
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    setForm({});
     setShowFormModal(false);
  };

  const handleEdit = (activity: Activity) => {
    setForm({
      ...activity,
      lead: activity.lead ?? null,
      customer: activity.customer ?? null,
      contact: activity.contact ?? null,
    });
      setShowFormModal(true);
  };

  // From the next best action (8.6.5): ?openId= opens that task once the list is in
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = Number(params.get("openId"));
    if (!id || activities.length === 0) return;
    const found = activities.find((a) => a.id === id);
    if (found) {
      handleEdit(found);
      params.delete("openId");
      window.history.replaceState(window.history.state, "", window.location.pathname + (params.toString() ? `?${params}` : ""));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities]);

  // From a spoken command (LEAD-28): the new task opens filled in, to be checked and saved here. Taken once; a form that
  // is already open is finished first.
  const location = useLocation();
  const navigate = useNavigate();
  const handedOver = (location.state as { activityStart?: ActivityStart } | null)?.activityStart;
  useEffect(() => {
    if (!handedOver || showFormModal) return;
    navigate(location.pathname + location.search, { replace: true, state: null });
    if (!canCreate) return;
    setForm({ ...handedOver });
    setShowFormModal(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handedOver, showFormModal]);

  const confirmDelete = (id?: number) => {
    if (!id) return;
    setDeleteConfirmId(id);
    setShowDeleteConfirm(true);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    try {
      await axios.delete(`${API_BASE}/${id}`);
      await fetchAll();
      ToasterService.success("Task deleted");
    } catch (err) {
      console.error("Delete error:", err);
      ToasterService.error(apiError(err, "Failed to delete activity"));
    } finally {
      setShowDeleteConfirm(false);
      setDeleteConfirmId(null);
    }
  };

  const handleInlineStatusChange = async (activity: Activity, status: string) => {
    if (activity.status === status) return;
    const previous = activities;
    const next = { ...activity, status };
    setActivities((cur) =>
      cur.map((item) => (item.id === activity.id ? next : item))
    );
    try {
      setStatusUpdatingId(activity.id);
      await axios.put(
        `${API_BASE}/${activity.id}${getLinkQuery(next)}`,
        getActivityPayload(next)
      );
      ToasterService.success("Task status updated");
      // Completing records the completed time on the server
      await fetchAll();
    } catch (err) {
      console.error("Error updating activity status:", err);
      setActivities(previous);
      ToasterService.error(apiError(err, "Failed to update activity status"));
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // Calendar: a task dragged to another day keeps its time of day (none: 10:00)
  const handleReschedule = async (activity: Activity, day: string) => {
    const time = toDateTimeInput(activity.scheduledTime).slice(11, 16) || "10:00";
    const next = { ...activity, scheduledTime: `${day}T${time}:00` };
    const previous = activities;
    setActivities((cur) => cur.map((item) => (item.id === activity.id ? next : item)));
    try {
      setStatusUpdatingId(activity.id);
      await axios.put(`${API_BASE}/${activity.id}${getLinkQuery(next)}`, getActivityPayload(next));
      ToasterService.success(t("Task moved to {date}", { date: companyFormatDate(day) }));
      await fetchAll();
    } catch (err) {
      setActivities(previous);
      ToasterService.error(apiError(err, "Failed to move the task"));
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const getPriorityIcon = (priority?: string) => {
    switch (priority) {
      case "HIGH":
        return <ExclamationCircleIcon className="h-4 w-4 text-red-500" />;
      case "MEDIUM":
        return <FlagIcon className="h-4 w-4 text-yellow-500" />;
      case "LOW":
        return <FlagIcon className="h-4 w-4 text-green-500" />;
      default:
        return <FlagIcon className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusBadgeColor = (status?: string) =>
    status === "COMPLETED"
      ? "bg-green-100 text-green-800 border-green-200"
      : status === "PENDING"
      ? "bg-yellow-100 text-yellow-800 border-yellow-200"
      : status === "CANCELLED"
      ? "bg-red-50 text-red-700 border-red-200"
      : "bg-gray-100 text-gray-800 border-gray-200";

  const getTypeIcon = (type?: string) => {
    switch (type) {
      case "CALL":
        return <PhoneIcon className="h-4 w-4 text-blue-500" />;
      case "MEETING":
        return <UsersIcon className="h-4 w-4 text-purple-500" />;
      case "EMAIL":
        return <EnvelopeIcon className="h-4 w-4 text-green-500" />;
      default:
        return <ChatBubbleLeftIcon className="h-4 w-4 text-gray-500" />;
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "Not set";
    return crmDateTime(dateString);
  };

  const filteredContacts = useMemo(() => {
    if (!form.customer) return contacts;
    return contacts.filter((ct) => ct.customerId === form.customer!.id);
  }, [contacts, form.customer]);

  const tableColumns: ColumnDef<Activity>[] = [
    {
      key: "title",
      label: "Task",
      sortable: true,
      render: (activity) => (
        <div className="flex items-start">
          <div className="flex-shrink-0 mt-0.5">
            {getPriorityIcon(activity.priority)}
          </div>
          <div className="ml-2 overflow-hidden">
            <div className="text-sm font-medium text-gray-900 truncate max-w-[200px]">
              {activity.title}
            </div>
            {activity.description && (
              <div className="text-xs text-gray-500 truncate max-w-[200px] mt-0.5">
                {activity.description}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "priority",
      label: "Priority",
      sortable: true,
      sortValueGetter: (a) => ({ HIGH: 3, MEDIUM: 2, LOW: 1 } as Record<string, number>)[a.priority ?? ""] ?? 0,
      render: (a) => (
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${a.priority === "HIGH" ? "bg-red-50 text-red-700" : a.priority === "LOW" ? "bg-green-50 text-green-700" : "bg-yellow-50 text-yellow-700"}`}>
          {getPriorityIcon(a.priority)}
          {t(String(PRIORITY_OPTIONS.find((o) => o.id === a.priority)?.name ?? a.priority ?? "—"))}
        </span>
      ),
    },
    {
      key: "activityType",
      label: "Type",
      sortable: true,
      render: (a) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-600">
          {getTypeIcon(a.activityType)}
          <span>{a.activityType || "N/A"}</span>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (a) => !canUpdate ? (
        <span className={`inline-flex w-[112px] items-center rounded-lg border px-2 py-1.5 text-xs font-semibold ${getStatusBadgeColor(a.status)}`}>
          {t(String(ACTIVITY_STATUS_OPTIONS.find((option) => option.id === (a.status || "PENDING"))?.name ?? a.status ?? ""))}
        </span>
      ) : (
        <div onClick={(e) => e.stopPropagation()}>
          <select
            value={a.status || "PENDING"}
            onChange={(e) => handleInlineStatusChange(a, e.target.value)}
            disabled={statusUpdatingId === a.id}
            className={`w-[112px] rounded-lg border px-2 py-1.5 text-xs font-semibold outline-none transition ${getStatusBadgeColor(
              a.status
            )} ${
              statusUpdatingId === a.id
                ? "cursor-not-allowed opacity-70"
                : "cursor-pointer"
            }`}
          >
            {ACTIVITY_STATUS_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>{t(option.name)}</option>
            ))}
          </select>
        </div>
      ),
    },
    {
      key: "scheduledTime",
      label: "Scheduled",
      sortable: true,
      render: (a) => (
        <div className={`flex items-center text-xs ${isOverdue(a.scheduledTime, a.status) ? "font-semibold text-red-600" : "text-gray-600"}`}
          title={isOverdue(a.scheduledTime, a.status) ? t("Overdue: the time has passed and the task is still pending") : undefined}>
          <CalendarIcon className={`h-3 w-3 mr-1 flex-shrink-0 ${isOverdue(a.scheduledTime, a.status) ? "text-red-500" : "text-gray-400"}`} />
          {a.scheduledTime ? crmDateTime(a.scheduledTime) : "-"}
          {isOverdue(a.scheduledTime, a.status) && <span className="ml-1.5 rounded bg-red-50 px-1 text-[10px] font-semibold text-red-600">{t("Overdue")}</span>}
        </div>
      ),
    },
    {
      key: "assignedTo",
      label: "Assigned To",
      sortable: true,
      render: (a) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-600">
          <UserIcon className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
          <span className="truncate">{a.assignedTo || "Unassigned"}</span>
        </div>
      ),
    },
    {
      key: "linkedTo",
      label: "Linked To",
      sortable: false,
      render: (a) => (
        <div className="space-y-1">
          {a.lead && (
            <div className="flex items-center gap-1 text-xs text-gray-600">
              <UsersIcon className="h-3 w-3 text-gray-400" />
              <span className="truncate">{t("Lead:")} {a.lead.name}</span>
            </div>
          )}
          {a.customer && (
            <div className="flex items-center gap-1 text-xs text-gray-600">
              <BuildingOfficeIcon className="h-3 w-3 text-gray-400" />
              <span className="truncate">
                {t("Customer:")} {getCustomerLabel(a.customer)}
              </span>
            </div>
          )}
          {a.contact && (
            <div className="flex items-center gap-1 text-xs text-gray-600">
              <UserIcon className="h-3 w-3 text-gray-400" />
              <span className="truncate">{t("Contact:")} {a.contact.fullName}</span>
            </div>
          )}
          {!a.lead && !a.customer && !a.contact && (
            <span className="text-xs text-gray-400">{t("Not linked")}</span>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "text-right",
      className: "text-right",
      render: (a) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {canUpdate && (
            <button
              type="button"
              onClick={() => handleEdit(a)}
              className="rounded-lg p-2 text-gray-400 hover:bg-indigo-50 hover:text-indigo-600"
              title={t("Edit")}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => confirmDelete(a.id)}
              className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
              title={t("Delete")}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  // List or calendar (8.4.4): above the list, and in the calendar's own row of controls
  const viewSwitch = (
    <div ref={viewSwitchRef} className="inline-flex overflow-hidden rounded-lg border border-slate-200 dark:border-gray-700" role="group" aria-label={t("Tasks view")}>
      {(["list", "calendar"] as const).map((v) => (
        <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
          className={`inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold ${view === v ? "bg-cyan-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50 dark:bg-transparent dark:text-gray-300"}`}>
          {v === "calendar" && <CalendarIcon className="h-3.5 w-3.5" />}
          {t(v === "list" ? "List" : "Calendar")}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageMeta title={t("Tasks")} description="Calls, meetings and follow-ups" />
      <PageBreadcrumb
        pageTitle="Tasks"
        actions={
          <AddButton
            onClick={() => {
              setForm({ activityType: "TASK", priority: "MEDIUM", status: "PENDING" });
              setShowFormModal(true);
            }}
            label={t("New Task")}
          />
        }
      />

      {/* tasks-fit: the calendar takes the height that is left in the window (TasksCalendar.css) */}
      <div className={`w-full max-w-none px-0 sm:px-0 lg:px-0 py-4 ${view === "calendar" ? "tasks-fit" : ""}`}>
        <div className="py-4 px-3">
          <BestTimes onMoved={() => fetchAll()} />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-[17px]">
            <StatsCard
              label={t("Total Tasks")}
              value={shownActivities.length}
              gradient="from-cyan-50 to-blue-50"
              borderColor="border-cyan-100"
              labelColor="text-cyan-600"
            />
            <StatsCard
              label={t("Pending")}
              value={shownActivities.filter((a) => a.status === "PENDING").length}
              gradient="from-green-50 to-emerald-50"
              borderColor="border-green-100"
              labelColor="text-green-600"
            />
            <StatsCard
              label={t("Completed")}
              value={
                shownActivities.filter((a) => a.status === "COMPLETED").length
              }
              gradient="from-purple-50 to-pink-50"
              borderColor="border-purple-100"
              labelColor="text-purple-600"
            />
            <StatsCard
              label={t("High Priority")}
              value={
                shownActivities.filter((a) => a.priority === "HIGH").length
              }
              gradient="from-orange-50 to-yellow-50"
              borderColor="border-orange-100"
              labelColor="text-orange-600"
            />
            <StatsCard
              label={t("Overdue")}
              value={shownActivities.filter((a) => isOverdue(a.scheduledTime, a.status)).length}
              gradient="from-rose-50 to-red-50"
              borderColor="border-rose-100"
              labelColor="text-rose-600"
            />
          </div>

          {view === "list" && <div className="mb-3 flex flex-wrap items-center gap-2">{viewSwitch}</div>}

          {view === "calendar" ? (
            <TasksCalendar
              switches={<>{viewSwitch}<MineAllToggle owners={owners} mineLabel="My tasks" /></>}
              loaded={loaded}
              problem={listError && activities.length === 0 ? <LoadProblem message={apiError(listError, "This list couldn't be loaded")} onRetry={fetchAll} /> : undefined}
              tasks={filteredActivities}
              people={userOptions(directoryUsers, "").filter((o) => o.id !== "").map((o) => ({ id: String(o.id), name: o.name }))}
              canUpdate={canUpdate}
              canCreate={canCreate}
              onMove={(task, day) => {
                const full = activities.find((a) => a.id === task.id);
                if (full) handleReschedule(full, day);
              }}
              onOpen={(task) => {
                const full = activities.find((a) => a.id === task.id);
                if (!full) return;
                if (canUpdate) {
                  handleEdit(full);
                } else {
                  setSelectedActivity(full);
                  setShowViewModal(true);
                }
              }}
              onNew={(day) => {
                setForm({ activityType: "TASK", priority: "MEDIUM", status: "PENDING", scheduledTime: `${day}T10:00:00`, assignedTo: me || undefined });
                setShowFormModal(true);
              }}
            />
          ) : (
          <ReusableTable
            data={filteredActivities}
            loadError={listError}
            onRetry={fetchAll}
            columns={tableColumns}
            pageSize={PAGE_SIZE}
            defaultSortKey="title"
            defaultSortOrder="asc"
            toolbar={<MineAllToggle owners={owners} mineLabel="My tasks" />}
           loading={false}
           enableRowDetails={true}
           rowDetailsTitle={(row) => row.title || `Task #${row.id}`}
             rowDetailsSubtitle={t("Task details")}
              hiddenDetailKeys={[
    "id",
    "tenantId",
    // "createdBy",
    // "updatedBy",
    // "deletedBy",
    // "createdAt",
    // "updatedAt",
    // "deletedAt",
  ]}


            emptyState={
              <div className="flex flex-col items-center justify-center py-12">
                <CalendarIcon className="h-12 w-12 text-gray-400 mb-3" />
                <p className="text-gray-500 text-sm mb-2">
                  {t("No activities found")}
                </p>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm({ activityType: "TASK", priority: "MEDIUM", status: "PENDING" });
                      setShowFormModal(true);
                    }}
                    className="mt-1 text-cyan-600 hover:text-cyan-700 text-xs font-medium"
                  >
                    {t("Add your first activity")}
                  </button>
                )}
              </div>
            }
          />
          )}
        </div>
        

        {/* View Activity Modal */}
        {showViewModal && selectedActivity && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
            <div data-overlay-panel className="bg-white rounded-xl shadow-xl w-full max-w-2xl mx-auto max-h-[90vh] overflow-y-auto">
              <div data-overlay-header className="sticky top-0 bg-white z-10 flex items-center justify-between p-5 border-b border-gray-100">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    {t("Task Details")}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {t("View complete information about this activity")}
                  </p>
                </div>
                <button
                  onClick={() => setShowViewModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    {getPriorityIcon(selectedActivity.priority)}
                    <span className="text-sm font-medium text-gray-700">
                      {selectedActivity.priority || "No Priority"}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${getStatusBadgeColor(
                      selectedActivity.status
                    )}`}
                  >
                    {selectedActivity.status === "COMPLETED" ? (
                      <CheckCircleIcon className="h-3.5 w-3.5 mr-1" />
                    ) : (
                      <ClockIcon className="h-3.5 w-3.5 mr-1" />
                    )}
                    {selectedActivity.status || "PENDING"}
                  </span>
                </div>

                <div className="mb-4">
                  <h2 className="text-xl font-semibold text-gray-900">
                    {selectedActivity.title}
                  </h2>
                </div>

                {selectedActivity.description && (
                  <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-700 whitespace-pre-wrap">
                      {selectedActivity.description}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">
                        {t("Task Type")}
                      </p>
                      <div className="flex items-center gap-2">
                        {getTypeIcon(selectedActivity.activityType)}
                        <span className="text-sm text-gray-900">
                          {selectedActivity.activityType || "Not specified"}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">
                        {t("Assigned To")}
                      </p>
                      <div className="flex items-center gap-2">
                        <UserIcon className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-900">
                          {selectedActivity.assignedTo || "Unassigned"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">
                        {t("Scheduled Time")}
                      </p>
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-900">
                          {formatDate(selectedActivity.scheduledTime)}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">
                        {t("Completed Time")}
                      </p>
                      <div className="flex items-center gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-900">
                          {formatDate(selectedActivity.completedTime)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {(selectedActivity.lead ||
                  selectedActivity.customer ||
                  selectedActivity.contact) && (
                  <div className="border-t border-gray-100 pt-4">
                    <p className="text-xs font-medium text-gray-500 mb-3">
                      {t("Linked Records")}
                    </p>
                    <div className="space-y-2">
                      {selectedActivity.lead && (
                        <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg">
                          <UsersIcon className="h-4 w-4 text-blue-600" />
                          <div>
                            <p className="text-xs font-medium text-blue-900">
                              {t("Lead")}
                            </p>
                            <p className="text-sm text-blue-800">
                              {selectedActivity.lead.name}
                            </p>
                          </div>
                        </div>
                      )}
                      {selectedActivity.customer && (
                        <div className="flex items-center gap-2 p-2 bg-purple-50 rounded-lg">
                          <BuildingOfficeIcon className="h-4 w-4 text-purple-600" />
                          <div>
                            <p className="text-xs font-medium text-purple-900">
                              {t("Customer")}
                            </p>
                            <p className="text-sm text-purple-800">
                              {getCustomerLabel(selectedActivity.customer)}
                            </p>
                          </div>
                        </div>
                      )}
                      {selectedActivity.contact && (
                        <div className="flex items-center gap-2 p-2 bg-green-50 rounded-lg">
                          <UserIcon className="h-4 w-4 text-green-600" />
                          <div>
                            <p className="text-xs font-medium text-green-900">
                              {t("Contact")}
                            </p>
                            <p className="text-sm text-green-800">
                              {selectedActivity.contact.fullName}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="sticky bottom-0 bg-white flex justify-end p-5 border-t border-gray-100">
                <button
                  onClick={() => setShowViewModal(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
                >
                  {t("Close")}
                </button>
              </div>
            </div>
          </div>
        )}
<PaginatedPopup
  isOpen={showFormModal}
  title={t(form.id ? "Edit Task" : "Add New Task")}
  subtitle={t(
    form.id
      ? "Update activity details"
      : "Create a new task or activity"
  )}
  onClose={resetForm}
  onSubmit={(e) => {
    e.preventDefault();
    handleSave();
  }}
  submitLabel={t(form.id ? "Update Activity" : "Add Activity")}
  submitting={isSaving}
  maxWidthClassName="max-w-3xl"
  tabs={[
    {
      label: "Basic Info",
      fields: [
        <div key="title" className="md:col-span-2">
          <FloatingInput
            label={t("Title")}
            name="title"
            value={form.title || ""}
            onChange={handleChange}
            required
          />
        </div>,
        <div key="description" className="md:col-span-2">
          <FloatingTextarea
            label={t("Description")}
            name="description"
            value={form.description || ""}
            onChange={handleChange}
            rows={4}
          />
          <DictateButton className="mt-2" value={form.description || ""} onChange={(text) => setForm((f) => ({ ...f, description: text }))} />
        </div>,
        <div key="assignedTo" className="md:col-span-2">
          <FloatingSelect
            label={t("Assigned To")}
            name="assignedTo"
            value={form.assignedTo || ""}
            onChange={handleChange}
            options={userOptions(directoryUsers, form.assignedTo)}
          />
        </div>,
      ],
    },
    {
      label: "Details",
      fields: [
        <FloatingSelect
          key="activityType"
          label={t("Task Type")}
          name="activityType"
          value={form.activityType || ""}
          onChange={handleChange}
          options={ACTIVITY_TYPE_OPTIONS}
          required
        />,
        <FloatingSelect
          key="priority"
          label={t("Priority")}
          name="priority"
          value={form.priority || ""}
          onChange={handleChange}
          options={PRIORITY_OPTIONS}
        />,
        <FloatingSelect
          key="status"
          label={t("Status")}
          name="status"
          value={form.status || ""}
          onChange={handleChange}
          options={ACTIVITY_STATUS_OPTIONS}
        />,
        <div className="hidden md:block" key="spacer" />,
        <FloatingInput
          key="scheduledTime"
          type="datetime-local"
          label={t("Scheduled Time")}
          name="scheduledTime"
          value={toDateTimeInput(form.scheduledTime)}
          onChange={(e) => setDateField("scheduledTime", e.target.value)}
        />,
        <FloatingInput
          key="completedTime"
          type="datetime-local"
          label={t("Completed Time")}
          name="completedTime"
          value={toDateTimeInput(form.completedTime)}
          onChange={(e) => setDateField("completedTime", e.target.value)}
        />,
      ],
    },
    {
      label: "Link Records",
      fields: [
        <FloatingSelect
          key="lead"
          label={t("Lead")}
          name="lead"
          value={form.lead?.id ?? ""}
          onChange={(e) =>
            setForm((f) => {
              const lead = e.target.value ? leads.find((l) => l.id === Number(e.target.value)) || null : null;
              // A lead is not a customer yet: picking one clears the customer and contact
              return lead ? { ...f, lead, customer: null, contact: null } : { ...f, lead: null };
            })
          }
          options={leads
            .filter((l) => !(l.converted || l.status === "CONVERTED") || l.id === form.lead?.id)
            .map((l) => ({ id: l.id, name: l.name }))}
        />,
        <FloatingSelect
          key="customer"
          label={t("Customer")}
          name="customer"
          value={form.customer?.id ?? ""}
          onChange={(e) => {
            const cust = e.target.value
              ? customers.find((c) => c.id === Number(e.target.value)) || null
              : null;
            setForm((f) => ({
              ...f,
              // A customer replaces the lead (a task is for one or the other)
              lead: cust ? null : f.lead,
              customer: cust,
              contact:
                f.contact && (!cust || f.contact.customerId !== cust.id)
                  ? null
                  : f.contact,
            }));
          }}
          options={customers.map((c) => ({
            id: c.id,
            name: getCustomerLabel(c),
          }))}
        />,
        <FloatingSelect
          key="contact"
          label={t("Contact")}
          name="contact"
          value={form.contact?.id ?? ""}
          onChange={(e) =>
            setForm((f) => {
              const contact = e.target.value ? contacts.find((ct) => ct.id === Number(e.target.value)) || null : null;
              if (!contact) return { ...f, contact: null };
              // A contact belongs to a customer: that customer is filled in, and a lead is cleared
              const owner = customers.find((c) => c.id === contact.customerId) || f.customer || null;
              return { ...f, contact, customer: owner, lead: owner ? null : f.lead };
            })
          }
          options={filteredContacts.map((ct) => ({
            id: ct.id,
            name: ct.fullName,
          }))}
        />,
        <div
          key="note"
          className="md:col-span-2 rounded-lg bg-blue-50 p-3 dark:bg-blue-950/30"
        >
          <p className="text-xs text-blue-700 dark:text-blue-300">
            <span className="font-medium">{t("Note:")}</span> {t("Link this task to a lead or to a customer (and, for a customer, one of its contacts). Picking a lead clears the customer, and the other way round; picking a contact fills in its customer. Clearing a field removes that link when you save. Leads already converted to customers are not listed: choose their customer.")}
          </p>
        </div>,
      ],
    },
  ]}
/>

      </div>
      

      <DynamicPopup
        isPopupOpen={showDeleteConfirm}
        setIsPopupOpen={setShowDeleteConfirm}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete Task")}
        subText={
          deleteConfirmId
            ? t('Are you sure you want to delete "{name}"? This action cannot be undone.', { name: String((
                activities.find((a) => a.id === deleteConfirmId)?.title ||
                "this task"
              ) ?? "") })
            : "Are you sure you want to delete this task?"
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={() => handleDelete(deleteConfirmId ?? undefined)}
        onCancel={() => setDeleteConfirmId(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
};

export default Tasks;