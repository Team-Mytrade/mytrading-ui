import React, { useEffect, useState, FormEvent } from "react";
import axios from "axios";
import {
  PencilSquareIcon,
  TrashIcon,
  UsersIcon,
  LinkIcon,
  PlusIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  BuildingOfficeIcon,
  EnvelopeIcon,
  PhoneIcon,
  GlobeAltIcon,
  CheckIcon,
  FunnelIcon,
  MapPinIcon,
} from "@heroicons/react/24/outline";
import { useNavigate, Link, useSearchParams, useParams } from "react-router-dom";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import DynamicPopup from "../../components/common/Popup";
import { todayIso } from "../../utils/localDate";
import { COMMUNICATION_TYPE_OPTIONS, apiError, toDateTimeInput, toLocalDateTime, nowDateTimeInput, withZoneOffset } from "../CRM/crmShared";
import { usePermissions } from "../../access/usePermissions";
import DataQuality from "../../smartchecks/DataQuality";
import DuplicateMasters from "../../smartchecks/DuplicateMasters";
import AddressCheck from "../../smartchecks/AddressCheck";
import TaxNumbers from "../../smartchecks/TaxNumbers";
import MissingNames from "../../names/MissingNames";
import { BULK_MAX, SegmentBulkBar } from "../CRM/crmBulk";
import NoteNextSteps from "../CRM/NoteNextSteps";
import { NoteView, readNote } from "../CRM/noteText";

import { t } from "../../i18n/i18n";
import { PAYMENT_MODE_OPTIONS } from "./customerProfile";
import { useTextMatch } from "../../names/arabicNames";
// Enums
enum CustomerStatus {
  LEAD = "LEAD",
  ACTIVE = "ACTIVE",
  CREDIT_HOLD = "CREDIT_HOLD",
  BLOCKED = "BLOCKED",
  INACTIVE = "INACTIVE",
}

const STATUS_LABELS: Record<CustomerStatus, string> = {
  [CustomerStatus.LEAD]: "Lead",
  [CustomerStatus.ACTIVE]: "Active",
  [CustomerStatus.CREDIT_HOLD]: "Credit Hold",
  [CustomerStatus.BLOCKED]: "Blocked",
  [CustomerStatus.INACTIVE]: "Inactive",
};

interface Address {
  type: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  defaultAddress: boolean;
}

interface Customer {
  id: number;
  customerName: string;
  nameArabic?: string | null;
  tradeName?: string;
  taxNumber?: string;
  registrationNumber?: string;
  customerType: string;
  paymentMode?: "CASH" | "CREDIT";
  status: CustomerStatus;
  phone: string;
  email: string;
  emails?: { value: string }[];
  phones?: { value: string }[];
  website?: string;
  creditLimit?: number;
  currentCredit?: number;
  outstandingBalance?: number;
  paymentTerms?: string;
  currencyCode?: string;
  active: boolean;
  addresses: Address[];
  segments?: any[];
}

interface Segment {
  id: number;
  name: string;
}

const API_URL = "/v1/api/common/customers";
const PAGE_SIZE = 10;

const Customers: React.FC = () => {
  const navigate = useNavigate();
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const [searchParams] = useSearchParams();
  // /customer-management/:id shows that one customer
  const { id: routeCustomerId } = useParams<{ id: string }>();
  const segmentId = Number(searchParams.get("segmentId")) || null;
  const segmentName = searchParams.get("segmentName") || "Selected segment";
  const customerIdsParam = searchParams.get("customerIds") ?? routeCustomerId ?? null;
  const customerName = searchParams.get("customerName") || "Selected customer";
  const isCustomerScoped = customerIdsParam !== null;
  const assignedCustomerIds = new Set((customerIdsParam || "").split(",").map(Number).filter(Number.isFinite));
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [showFilters, setShowFilters] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showSegmentModal, setShowSegmentModal] = useState(false);
  const [showCommModal, setShowCommModal] = useState(false);
  // What the communication just saved says to do next (smart check crm.call-notes)
  const [noteSteps, setNoteSteps] = useState<{ view: NoteView; subject: string; id: number } | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);
  // Many at once (8.4.6): the rows ticked in the table
  const [picked, setPicked] = useState<Set<number | string>>(new Set());
  const { canCreate: canAddToSegment } = usePermissions("CRM");
  // "+2" after the primary email / phone when there are more
  const more = (list?: { value: string }[]) => (list && list.length > 1 ? ` +${list.length - 1}` : "");

  const [commForm, setCommForm] = useState({
    type: "EMAIL",
    subject: "",
    notes: "",
    communicationTime: toDateTimeInput(toLocalDateTime(new Date())),
  });

  // Fetch customers
  const fetchCustomers = async () => {
    setListError(null);
    setLoading(true);
    try {
      const res = await axios.get<Customer[]>(API_URL);
      const allCustomers = Array.isArray(res.data) ? res.data : [];
      const scopedCustomers = isCustomerScoped
        ? allCustomers.filter((customer) => assignedCustomerIds.has(customer.id))
        : allCustomers;
      setCustomers(scopedCustomers);
      setFilteredCustomers(scopedCustomers);
    } catch (err) {
      setListError(err);
      console.error("Error fetching customers", err);
      ToasterService.error("Failed to load customers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [segmentId, customerIdsParam]);

  // Search filter
  const matches = useTextMatch(search);
  useEffect(() => {
    const result = customers.filter((c) => {
      const matchesSearch = matches(c.customerName, c.nameArabic, c.tradeName, c.email, c.phone,
        ...(c.emails ?? []).map((e) => e.value), ...(c.phones ?? []).map((p) => p.value));

      let matchesFilter = true;
      if (activeFilter === "ACTIVE") {
        matchesFilter = c.status === CustomerStatus.ACTIVE;
      } else if (activeFilter === "INACTIVE") {
        matchesFilter = c.status === CustomerStatus.INACTIVE;
      } else if (activeFilter === "LEAD") {
        matchesFilter = c.status === CustomerStatus.LEAD;
      }

      return matchesSearch && matchesFilter;
    });

    setFilteredCustomers(result);
  }, [search, customers, activeFilter]);

  // Navigation to create new customer
  const handleAddCustomer = () => {
    navigate("/customers/new");
  };

  // Navigation to edit customer
  const handleEditCustomer = (customer: Customer) => {
    navigate(`/customers/edit/${customer.id}`);
  };

  // Navigation to view customer
  const handleViewCustomer = (customer: Customer) => {
    navigate(`/crm-view/customers/${customer.id}`, { state: { from: "customers" } });
  };

  const handleDeleteCustomer = async () => {
    if (!selectedCustomer?.id) return;
    try {
      await axios.delete(`${API_URL}/${selectedCustomer.id}`);
      ToasterService.success("Customer deleted successfully!");
      setShowDeleteModal(false);
      fetchCustomers();
    } catch (err: any) {
      console.error("Error deleting customer:", err);
      ToasterService.error(apiError(err, "Failed to delete customer!"));
      setShowDeleteModal(false);
    }
  };

  // Segment handlers
  const openSegmentModal = async (customer: Customer) => {
    setSelectedCustomer(customer);
    try {
      const res = await axios.get("/v1/api/crm/segments");
      setSegments(Array.isArray(res.data) ? res.data : []);
      setShowSegmentModal(true);
    } catch (err) {
      console.error("Error fetching segments:", err);
      ToasterService.error(apiError(err, "Failed to load segments"));
    }
  };

  const handleAssignSegment = async (segmentId: number) => {
    if (!selectedCustomer?.id) return;
    try {
      await axios.post(`/v1/api/crm/segments/${segmentId}/customers/${selectedCustomer.id}`);
      ToasterService.success("Customer assigned to segment successfully!");
      setShowSegmentModal(false);
      fetchCustomers();
    } catch (err) {
      console.error("Error assigning segment:", err);
      ToasterService.error(apiError(err, "Failed to assign segment"));
    }
  };

  // Communication handlers
  const openCommModal = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCommForm({
      type: "EMAIL",
      subject: "",
      notes: "",
      communicationTime: toDateTimeInput(toLocalDateTime(new Date())),
    });
    setShowCommModal(true);
  };

  const handleSubmitComm = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer?.id) return;
    // An interaction has already happened: a later time is a task to plan (the service refuses it too)
    if (commForm.communicationTime.slice(0, 16) > nowDateTimeInput()) {
      ToasterService.warning("The date and time can't be in the future. To plan a call or meeting, add a task instead.");
      return;
    }

    try {
      const payload = {
        ...commForm,
        // The picker shows the display zone's time: sent with that zone's offset (whatever the browser's zone is)
        communicationTime: withZoneOffset(`${commForm.communicationTime.slice(0, 16)}:00`),
        customer: { id: selectedCustomer.id },
      };
      const created = await axios.post<{ id?: number }>("/v1/api/crm/communications", payload);
      ToasterService.success("Communication recorded successfully!");
      setShowCommModal(false);
      const id = Number(created.data?.id) || null;
      const note = id ? await readNote("interactions", id) : null;
      if (note && id) setNoteSteps({ view: note, subject: commForm.subject, id });
    } catch (err) {
      console.error("Error saving communication:", err);
      ToasterService.error(apiError(err, "Failed to record communication"));
    }
  };

  // Get address count
  const getAddressCount = (customer: Customer) => {
    return customer.addresses?.length || 0;
  };

  const toNumberOrZero = (value: unknown) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : 0;
  };

  const buildCustomerPayload = (customer: Customer, status = customer.status) => ({
    customerName: customer.customerName,
    tradeName: customer.tradeName,
    taxNumber: customer.taxNumber,
    registrationNumber: customer.registrationNumber,
    customerType: customer.customerType,
    status,
    phone: customer.phone,
    email: customer.email,
    website: customer.website,
    // No credit limit (null) means Sales does not check credit; 0 would block every order
    creditLimit: customer.creditLimit ?? null,
    currentCredit: toNumberOrZero(customer.currentCredit),
    outstandingBalance: toNumberOrZero(customer.outstandingBalance),
    paymentTerms: customer.paymentTerms,
    currencyCode: customer.currencyCode,
    active: status === CustomerStatus.ACTIVE,
    addresses: customer.addresses || [],
  });

  const handleStatusChange = async (customer: Customer, status: CustomerStatus) => {
    if (customer.status === status) return;

    const previousCustomers = customers;
    const nextCustomers = customers.map((item) =>
      item.id === customer.id ? { ...item, status, active: status === CustomerStatus.ACTIVE } : item
    );
    setCustomers(nextCustomers);
    setFilteredCustomers((current) =>
      current.map((item) =>
        item.id === customer.id ? { ...item, status, active: status === CustomerStatus.ACTIVE } : item
      )
    );

    try {
      setStatusUpdatingId(customer.id);
      await axios.put(`${API_URL}/${customer.id}`, buildCustomerPayload(customer, status));
      ToasterService.success("Customer status updated successfully!");
    } catch (err: any) {
      console.error("Error updating customer status:", err);
      setCustomers(previousCustomers);
      ToasterService.error(apiError(err, "Failed to update customer status!"));
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const tableColumns: ColumnDef<Customer>[] = [
    {
      key: "customerName",
      minWidth: 190,
      label: "Company",
      sortable: true,
      headerClassName: "w-[20%] text-left",
      className: "w-[20%]",
      render: (customer) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-cyan-500/10 to-blue-500/10 border border-cyan-500/10 flex items-center justify-center flex-shrink-0 shadow-sm">
            <span className="text-sm font-semibold text-cyan-700">
              {customer.customerName?.charAt(0).toUpperCase() || "C"}
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-semibold text-slate-900 truncate leading-snug">
              {customer.customerName}
            </span>
            {customer.nameArabic && (
              <span dir="rtl" lang="ar" className="self-start max-w-full truncate text-xs text-slate-600 dark:text-gray-300">{customer.nameArabic}</span>
            )}
            {customer.tradeName && (
              <span className="text-xs text-slate-400 truncate">{t("Trade:")} {customer.tradeName}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "email",
      minWidth: 170,
      label: "Email",
      sortable: true,
      headerClassName: "w-[17%] text-left",
      className: "w-[17%]",
      render: (customer) => (
        <div className="flex items-center text-sm text-slate-600 gap-1.5 min-w-0">
          <EnvelopeIcon className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
          <span className="truncate max-w-[140px] font-medium text-slate-600" title={(customer.emails ?? []).map((e) => e.value).join(", ") || customer.email}>
            {customer.email || "—"}
          </span>
          {more(customer.emails) && <span className="shrink-0 text-xs text-slate-400">{more(customer.emails)}</span>}
        </div>
      ),
    },
    {
      key: "phone",
      minWidth: 140,
      label: "Phone",
      sortable: true,
      headerClassName: "w-[12%] text-left",
      className: "w-[12%]",
      render: (customer) => (
        <div className="flex items-center text-sm text-slate-600 gap-1.5 min-w-0">
          <PhoneIcon className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
          <span className="truncate font-medium text-slate-600" dir="ltr" title={(customer.phones ?? []).map((p) => p.value).join(", ") || customer.phone}>
            {customer.phone || "—"}
          </span>
          {more(customer.phones) && <span className="shrink-0 text-xs text-slate-400">{more(customer.phones)}</span>}
        </div>
      ),
    },
    {
      key: "paymentMode",
      minWidth: 150,
      label: "Classification",
      sortable: true,
      headerClassName: "w-[11%] text-left",
      className: "w-[11%]",
      filterOptions: PAYMENT_MODE_OPTIONS.map((o) => ({ label: t(o.name), value: o.id })),
      filterValueGetter: (customer) => customer.paymentMode ?? "CREDIT",
      exportValueGetter: (customer) => (customer.paymentMode === "CASH" ? "Cash" : "Credit"),
      detailFormatter: (customer) => t(customer.paymentMode === "CASH" ? "Cash" : "Credit"),
      render: (customer) => (
        <span
          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
            customer.paymentMode === "CASH" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"
          }`}
        >
          {t(customer.paymentMode === "CASH" ? "Cash" : "Credit")}
        </span>
      ),
    },
    {
      key: "status",
      minWidth: 138,
      label: "Status",
      sortable: true,
      headerClassName: "w-[13%] text-left",
      className: "w-[13%]",
      render: (customer) => {
        const statusColors = {
          [CustomerStatus.ACTIVE]: "border-green-200 bg-green-50 text-green-700",
          [CustomerStatus.LEAD]: "border-blue-200 bg-blue-50 text-blue-700",
          [CustomerStatus.CREDIT_HOLD]: "border-yellow-200 bg-yellow-50 text-yellow-700",
          [CustomerStatus.BLOCKED]: "border-red-200 bg-red-50 text-red-700",
          [CustomerStatus.INACTIVE]: "border-red-200 bg-red-50 text-red-700",
        };
        if (!canUpdate) {
          return (
            <span className={`inline-flex w-[116px] items-center rounded-lg border px-2 py-1.5 text-xs font-semibold ${statusColors[customer.status]}`}>
              {STATUS_LABELS[customer.status] ?? customer.status}
            </span>
          );
        }
        return (
          <div onClick={(event) => event.stopPropagation()}>
            <select
              value={customer.status}
              onClick={(e) => e.stopPropagation()}
              onChange={(event) => handleStatusChange(customer, event.target.value as CustomerStatus)}
              disabled={statusUpdatingId === customer.id}
              className={`w-[116px] rounded-lg border px-2 py-1.5 text-xs font-semibold outline-none transition ${
                statusColors[customer.status]
              } ${statusUpdatingId === customer.id ? "cursor-not-allowed opacity-70" : ""}`}
            >
              <option value={CustomerStatus.LEAD}>{t("Lead")}</option>
              <option value={CustomerStatus.ACTIVE}>{t("Active")}</option>
              <option value={CustomerStatus.CREDIT_HOLD}>{t("Credit Hold")}</option>
              <option value={CustomerStatus.BLOCKED}>{t("Blocked")}</option>
              <option value={CustomerStatus.INACTIVE}>{t("Inactive")}</option>
            </select>
          </div>
        );
      },
    },
    {
      key: "addresses",
      minWidth: 128,
      label: "Addresses",
      sortable: false,
      headerClassName: "w-[9%] text-left",
      className: "w-[9%]",
      render: (customer) => (
        <div className="flex items-center gap-1">
          <MapPinIcon className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-sm text-slate-600">
            {getAddressCount(customer) === 1 ? t("1 address") : t("{count} addresses", { count: getAddressCount(customer) })}
          </span>
        </div>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      headerClassName: "w-[10%] text-right pr-4",
      className: "w-[10%] text-right",
      render: (customer) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => handleViewCustomer(customer)}
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-blue-50 hover:text-blue-600"
            title={t("View Customer")}
          >
            <EyeIcon className="h-4 w-4" />
          </button>
          {canUpdate && (
            <button
              type="button"
              onClick={() => handleEditCustomer(customer)}
              className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-50 hover:text-cyan-600"
              title={t("Edit Customer")}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          )}

          {canCreate && (
            <>
              <button
                type="button"
                onClick={() => openCommModal(customer)}
                className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-indigo-50 hover:text-indigo-600"
                title={t("Add Communication")}
              >
                <LinkIcon className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => openSegmentModal(customer)}
                className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-emerald-50 hover:text-emerald-600"
                title={t("Add to Segment")}
              >
                <UsersIcon className="h-4 w-4" />
              </button>
            </>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setSelectedCustomer(customer);
                setShowDeleteModal(true);
              }}
              className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-50 hover:text-red-600"
              title={t("Delete Customer")}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={t("Customers")} description="Manage your Customers" />
      <PageBreadcrumb pageTitle="Customers" showAddButton addButtonLabel="Add Customer" onAddClick={handleAddCustomer} />

      <div className="min-w-0 w-full max-w-full px-3 py-8 ">
        {isCustomerScoped && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900"><span>{segmentId ? <>Showing customers in segment: <strong>{segmentName}</strong></> : <>Showing customer: <strong>{customers.length === 1 ? customers[0].customerName : customerName}</strong></>}</span><button type="button" onClick={() => navigate("/customer-management")} className="font-semibold text-cyan-700 hover:text-cyan-900 hover:underline">{t("View all customers")}</button></div>}
        <DataQuality kind="customers" />
        <DuplicateMasters kind="customers" />
        <TaxNumbers kind="customers" />
        <AddressCheck kind="customers" onSaved={() => void fetchCustomers()} />
        <MissingNames kind="customers" onSaved={() => void fetchCustomers()} />
        <div className="my-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatsCard
            label={t("Total Customers")}
            value={customers.length}
            gradient="from-cyan-50 to-blue-50"
            borderColor="border-cyan-100"
            labelColor="text-cyan-600"
          />
          <StatsCard
            label={t("Active")}
            value={customers.filter((c) => c.status === CustomerStatus.ACTIVE).length}
            gradient="from-green-50 to-emerald-50"
            borderColor="border-green-100"
            labelColor="text-green-600"
          />
          <StatsCard
            label={t("Leads")}
            value={customers.filter((c) => c.status === CustomerStatus.LEAD).length}
            gradient="from-blue-50 to-indigo-50"
            borderColor="border-blue-100"
            labelColor="text-blue-600"
          />
          <StatsCard
            label={t("Credit Hold")}
            value={customers.filter((c) => c.status === CustomerStatus.CREDIT_HOLD).length}
            gradient="from-yellow-50 to-orange-50"
            borderColor="border-yellow-100"
            labelColor="text-yellow-600"
          />
        </div>

        {/* Toolbar */}
       
        {/* Table */}
        <ReusableTable
          data={filteredCustomers}
          loadError={listError}
          onRetry={fetchCustomers}
          columns={tableColumns}
          pageSize={PAGE_SIZE}
          defaultSortKey="customerName"
          defaultSortOrder="asc"
          onRowClick={handleViewCustomer}
          selection={canAddToSegment ? {
            ids: picked,
            onChange: setPicked,
            max: BULK_MAX,
            bar: (
              <SegmentBulkBar
                rows={filteredCustomers.filter((c) => picked.has(c.id)).map((c) => ({ id: c.id, name: c.customerName }))}
                onClear={() => setPicked(new Set())}
                onDone={(keep) => {
                  setPicked(new Set(keep));
                  fetchCustomers();
                }}
              />
            ),
          } : undefined}
          loading={loading}
          className="max-w-full"
          emptyState={
            <div className="flex flex-col items-center">
              <BuildingOfficeIcon className="h-12 w-12 text-gray-400 mb-3" />
              <p className="text-gray-500 text-sm mb-2">{t("No customers found")}</p>
              {search || activeFilter !== "ALL" ? (
                <p className="text-gray-400 text-xs">{t("Try adjusting your search or filters")}</p>
              ) : canCreate && (
                <button
                  type="button"
                  onClick={handleAddCustomer}
                  className="mt-1 text-cyan-600 hover:text-cyan-700 text-xs font-medium"
                >
                  {t("Add your first customer")}
                </button>
              )}
            </div>
          }
        />

        {/* Segment Modal */}
        {showSegmentModal && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-50 backdrop-blur-sm p-4 sm:items-center">
            <div data-overlay-panel className="bg-white rounded-xl shadow-xl w-full max-w-md mx-auto max-h-[calc(100vh-2rem)] overflow-y-auto animate-slide-up">
              <div data-overlay-header className="flex items-center justify-between p-5 border-b border-gray-100">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{t("Add to Segment")}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{t("Select a segment for")} {selectedCustomer?.customerName}</p>
                </div>
                <button onClick={() => setShowSegmentModal(false)} className="text-gray-400 hover:text-gray-600">
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
              <div className="p-5">
                <div className="space-y-2 max-h-60 overflow-y-auto mb-4">
                  {segments.length > 0 ? (
                    segments.map((segment) => (
                      <button
                        key={segment.id}
                        onClick={() => handleAssignSegment(segment.id)}
                        className="w-full text-left px-4 py-3 rounded-lg border border-gray-100 hover:border-cyan-500 hover:bg-cyan-50 transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-700 group-hover:text-cyan-700">{segment.name}</span>
                          <PlusIcon className="h-4 w-4 text-gray-300 group-hover:text-cyan-500" />
                        </div>
                      </button>
                    ))
                  ) : (
                    <p className="text-sm text-gray-500 text-center py-4">{t("No segments available")}</p>
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => setShowSegmentModal(false)}
                    className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
                  >
                    {t("Cancel")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Communication Modal */}
        {showCommModal && (
          <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-50 backdrop-blur-sm p-4 sm:items-center">
            <div data-overlay-panel className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-auto max-h-[calc(100vh-2rem)] overflow-y-auto animate-slide-up">
              <div data-overlay-header className="flex items-center justify-between p-5 border-b border-gray-100">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{t("Record Communication")}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{t("Add communication history for")} {selectedCustomer?.customerName}</p>
                </div>
                <button onClick={() => setShowCommModal(false)} className="text-gray-400 hover:text-gray-600">
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSubmitComm} className="p-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <select
                    value={commForm.type}
                    onChange={(e) => setCommForm({ ...commForm, type: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500"
                  >
                    {COMMUNICATION_TYPE_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>{option.name}</option>
                    ))}
                  </select>
                  <input
                    type="datetime-local"
                    value={commForm.communicationTime}
                    max={nowDateTimeInput()}
                    onChange={(e) => setCommForm({ ...commForm, communicationTime: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500"
                    required
                  />
                </div>
                <input
                  type="text"
                  placeholder={t("Subject")}
                  value={commForm.subject}
                  onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500"
                  required
                />
                <textarea
                  placeholder={t("Notes")}
                  value={commForm.notes}
                  onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500"
                />
                <div className="flex flex-col justify-end gap-2 pt-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setShowCommModal(false)}
                    className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-lg text-sm font-medium hover:from-cyan-700 hover:to-blue-700 shadow-sm flex items-center gap-2"
                  >
                    <CheckIcon className="h-4 w-4" />
                    {t("Save Communication")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {noteSteps && (
          <NoteNextSteps view={noteSteps.view} subject={noteSteps.subject} communicationId={noteSteps.id} onClose={() => setNoteSteps(null)} />
        )}

        {/* Delete Modal */}
        <DynamicPopup
          isPopupOpen={showDeleteModal}
          setIsPopupOpen={setShowDeleteModal}
          icon={<TrashIcon className="h-6 w-6 text-red-600" />}
          iconBg="bg-red-100"
          innerText={t("Delete Customer?")}
          subText={
            selectedCustomer
              ? `Are you sure you want to delete ${selectedCustomer.customerName}? This action cannot be undone and will remove all associated data.`
              : "Are you sure you want to delete this customer?"
          }
          confirmLabel={t("Delete Customer")}
          cancelLabel={t("Cancel")}
          onConfirm={handleDeleteCustomer}
          confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
        />
      </div>

      <style>{`
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(15px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-up { animation: slide-up 0.25s ease-out; }
        tr { animation: fade-in 0.25s ease-out; cursor: pointer; }
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
    </>
  );
};

// Eye Icon component (if not already imported)
const EyeIcon: React.FC<{ className?: string }> = ({ className = "h-5 w-5" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
);

export default Customers;
