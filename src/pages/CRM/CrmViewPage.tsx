import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import axios from "axios";
import {
  ArrowLeftIcon,
  BuildingOfficeIcon,
  UserIcon,
  EnvelopeIcon,
  PhoneIcon,
  CalendarIcon,
  TagIcon,
  DocumentTextIcon,
  MapPinIcon,
  GlobeAltIcon,
  BriefcaseIcon,
  IdentificationIcon,
  ChevronRightIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatDateTime, dateLocale } from "../../company/format";
import { t } from "../../i18n/i18n";
import ContactConsent from "../../consent/ContactConsent";
import SendMessage from "../../messages/SendMessage";
import ToneStrip from "./ToneStrip";
import { NextActionBar } from "./nextAction";
import { AiSummaryButton } from "./AiSummary";
import { BriefButton } from "./BriefButton";
import EmailChat from "../../messages/EmailChat";
import WhatsAppChat from "../../messages/WhatsAppChat";
const BASE_URL = "/v1/api/crm";

// System fields to hide from display
const HIDDEN_KEYS = [
  "id",
  "tenantId",
  "createdBy",
  "updatedBy",
  "deletedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "createdDate",
  "updatedDate",
  "deletedDate",
  "createdOn",
  "updatedOn",
  "deletedOn",
  "isDeleted",
  "isActive",
  "version",
  "revision",
];

// Field type mappings for better icon selection
const FIELD_ICONS: Record<string, any> = {
  name: UserIcon,
  fullName: UserIcon,
  companyName: BuildingOfficeIcon,
  email: EnvelopeIcon,
  phone: PhoneIcon,
  address: MapPinIcon,
  website: GlobeAltIcon,
  industry: BriefcaseIcon,
  status: TagIcon,
  registrationDate: CalendarIcon,
  description: DocumentTextIcon,
  notes: DocumentTextIcon,
  code: IdentificationIcon,
  type: TagIcon,
  category: TagIcon,
};

const STATUS_COLORS: Record<string, string> = {
  ACTIVE:
    "bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-800/60",
  INACTIVE:
    "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60",
  PENDING:
    "bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-800/60",
  NEW: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60",
  CONTACTED:
    "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60",
  QUALIFIED:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
  LOST: "bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
  DISQUALIFIED: "bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
  CONVERTED:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
  WON: "bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-800/60",
};

export default function CrmViewPage() {
  const { id, requestFrom: paramRequestFrom } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { canUpdate } = usePermissions();

  const token = localStorage.getItem("accessToken");
  const requestFrom = paramRequestFrom || location.state?.from;

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"details" | "related">("details");

  useEffect(() => {
    if (!token) {
      ToasterService.error("Token Expired. Please login to view this page");
      navigate("/auth/login");
      return;
    }
    fetchData();
  }, [id, requestFrom]);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return new Intl.DateTimeFormat(dateLocale("en-US"), {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const url = `${BASE_URL}/${requestFrom}/${id}`;
      const res = await axios.get(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setData(res.data);
      setLoading(false);
    } catch (err: any) {
      console.error(err);
      const status = err?.response?.status;
      setError(
        status === 404
          ? "This record doesn't exist or was deleted."
          : status === 403
          ? "You don't have access to this record."
          : err?.response?.data?.message || "Failed to fetch data. Please try again."
      );
      setLoading(false);
    }
  };

  // Filter out hidden keys and system fields
  const filterDisplayData = (obj: any): any => {
    if (!obj || typeof obj !== "object") return obj;

    if (Array.isArray(obj)) {
      return obj.map((item) => filterDisplayData(item));
    }

    return Object.fromEntries(
      Object.entries(obj)
        .filter(([key]) => !HIDDEN_KEYS.includes(key) && !key.startsWith("_"))
        .map(([key, value]) => [key, filterDisplayData(value)])
    );
  };

  const getFieldIcon = (key: string) => {
    const IconComponent = FIELD_ICONS[key.toLowerCase()] || DocumentTextIcon;
    return IconComponent;
  };

  const renderStatusBadge = (status: string) => {
    const colorClass =
      STATUS_COLORS[status.toUpperCase()] ||
      "bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700";
    return (
      <span
        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${colorClass}`}
      >
        {status}
      </span>
    );
  };

  const renderValue = (key: string, value: any) => {
    if (value === null || value === "")
      return (
        <span className="text-gray-400 dark:text-gray-500 italic">
          {t("Not provided")}
        </span>
      );

    // Timestamps such as assignedAt / communicationTime
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      return (
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-gray-400 dark:text-gray-500" />
          <span>{formatDateTime(value)}</span>
        </div>
      );
    }

    if (typeof value === "string" && key.toLowerCase().includes("date")) {
      return (
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-gray-400 dark:text-gray-500" />
          <span>{formatDate(value)}</span>
        </div>
      );
    }

    if (key.toLowerCase().includes("status")) {
      return renderStatusBadge(value);
    }

    if (key.toLowerCase().includes("email") && typeof value === "string") {
      return (
        <a
          href={`mailto:${value}`}
          className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:underline flex items-center gap-1"
        >
          <EnvelopeIcon className="h-4 w-4" />
          {value}
        </a>
      );
    }

    if (key.toLowerCase().includes("phone") && typeof value === "string") {
      return (
        <a
          href={`tel:${value}`}
          className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:underline flex items-center gap-1"
        >
          <PhoneIcon className="h-4 w-4" />
          {value}
        </a>
      );
    }

    if (key.toLowerCase().includes("website") && typeof value === "string") {
      return (
        <a
          href={value.startsWith("http") ? value : `https://${value}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:underline flex items-center gap-1"
        >
          <GlobeAltIcon className="h-4 w-4" />
          {value.replace(/^https?:\/\//, "")}
        </a>
      );
    }

    if (Array.isArray(value)) {
      if (value.length === 0)
        return (
          <span className="text-gray-400 dark:text-gray-500 italic">
            {t("No items")}
          </span>
        );

      if (typeof value[0] === "object") {
        const filteredArray = filterDisplayData(value);
        return (
          <div className="space-y-3 mt-2">
            {filteredArray.map((item: any, i: number) => (
              <div
                key={i}
                className="border border-gray-200 dark:border-gray-700 rounded-xl p-4 bg-white dark:bg-gray-900 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Rows in a list skip empty fields (a contact listed under its customer has no customer of its own) */}
                  {Object.entries(item)
                    .filter(([, subValue]) => subValue !== null && subValue !== undefined && subValue !== "")
                    .map(([subKey, subValue]) => (
                    <div key={subKey} className="flex flex-col">
                      <span className="text-xs text-gray-500 dark:text-gray-400 capitalize mb-1">
                        {subKey}
                      </span>
                      <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {renderValue(subKey, subValue)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      }
      return (
        <div className="flex flex-wrap gap-2">
          {value.map((item, i) => (
            <span
              key={i}
              className="px-2 py-1 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-lg text-xs"
            >
              {item}
            </span>
          ))}
        </div>
      );
    }

    if (typeof value === "object" && value !== null) {
      // A linked record (a lead's customer) shows only the fields it has
      const filteredObject = Object.fromEntries(
        Object.entries(filterDisplayData(value)).filter(
          ([, subValue]) => subValue !== null && subValue !== undefined && subValue !== ""
        )
      );
      if (Object.keys(filteredObject).length === 0) return null;

      return (
        <div className="bg-gray-50 dark:bg-gray-800/50 rounded-lg p-3 space-y-2">
          {Object.entries(filteredObject).map(([subKey, subValue]) => (
            <div key={subKey} className="flex flex-col">
              <span className="text-xs text-gray-500 dark:text-gray-400 capitalize">
                {subKey}
              </span>
              <div className="text-sm font-medium text-gray-900 dark:text-gray-100 ml-2">
                {renderValue(subKey, subValue)}
              </div>
            </div>
          ))}
        </div>
      );
    }

    return String(value);
  };

  const getEntityIcon = () => {
    switch (requestFrom?.toLowerCase()) {
      case "customers":
        return BuildingOfficeIcon;
      case "contacts":
        return UserIcon;
      case "leads":
        return BriefcaseIcon;
      default:
        return DocumentTextIcon;
    }
  };

  const EntityIcon = getEntityIcon();

  // Get display data without hidden fields
  const displayData = filterDisplayData(data);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <PageMeta
          title={`${requestFrom} View`}
          description={`${requestFrom} View`}
        />
        <PageBreadcrumb pageTitle={requestFrom ?? "CRM"} />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-8">
            <div className="animate-pulse">
              <div className="flex items-center gap-4 mb-8">
                <div className="h-10 w-24 bg-gray-200 dark:bg-gray-800 rounded-lg"></div>
                <div className="h-8 w-48 bg-gray-200 dark:bg-gray-800 rounded-lg"></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <div
                    key={i}
                    className="h-32 bg-gray-200 dark:bg-gray-800 rounded-xl"
                  ></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <PageMeta
          title={`${requestFrom} View`}
          description={`${requestFrom} View`}
        />
        <PageBreadcrumb pageTitle={requestFrom ?? "CRM"} />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-12 text-center">
            <div className="text-red-500 text-6xl mb-4">⚠️</div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
              {t("Error Loading Data")}
            </h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6">{error}</p>
            <button
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition-colors"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              {t("Go Back")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!data || Object.keys(displayData).length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <PageMeta
          title={`${requestFrom} View`}
          description={`${requestFrom} View`}
        />
        <PageBreadcrumb pageTitle={requestFrom ?? "CRM"} />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-12 text-center">
            <DocumentTextIcon className="h-16 w-16 text-gray-400 dark:text-gray-600 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
              {t("No Data Available")}
            </h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6">
              {t("The requested information could not be found.")}
            </p>
            <button
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition-colors"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              {t("Go Back")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Extract key fields for header
  const nameField =
    displayData.name ||
    displayData.fullName ||
    displayData.customerName ||
    displayData.dealName ||
    displayData.companyName ||
    displayData.title ||
    `${requestFrom} Details`;

  // Lists and linked records (a customer's addresses, contacts and segments; a lead's customer)
  const relatedSections = Object.entries(displayData).filter(
    ([key, value]) =>
      key !== "address" &&
      value !== null &&
      typeof value === "object" &&
      (!Array.isArray(value) || value.length > 0)
  );
  const sectionTitle = (key: string) =>
    key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
  const statusField = displayData.status || displayData.state;

  // Separate address and notes from other fields
  const addressField = displayData.address;
  const notesField = displayData.notes || displayData.description;

  // Get all other fields (excluding address, notes, and any object types for main grid)
  const mainFields = Object.entries(displayData).filter(
    ([key, value]) =>
      key !== "address" &&
      key !== "notes" &&
      key !== "description" &&
      !key.toLowerCase().includes("address") &&
      !key.toLowerCase().includes("note") &&
      !key.toLowerCase().includes("description") &&
      typeof value !== "object"
  );

  return (
    <>
      <PageMeta
        title={`${requestFrom} View`}
        description={`${requestFrom} View`}
      />
      <PageBreadcrumb pageTitle={requestFrom ?? "CRM"} />

      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          {/* Header with Gradient */}
          <div className="mb-6 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 p-4 text-white shadow-lg sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <button
                  onClick={() => navigate(-1)}
                  className="p-2 bg-white/20 rounded-lg hover:bg-white/30 transition-colors backdrop-blur-sm"
                >
                  <ArrowLeftIcon className="h-5 w-5" />
                </button>
                <div className="flex min-w-0 items-center gap-3">
                  <div className="p-3 bg-white/20 rounded-xl backdrop-blur-sm">
                    <EntityIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold !text-white sm:text-2xl">
                      {typeof nameField === "string" ? nameField : requestFrom}
                      {statusField && (
                        <span
                          className={`ml-2 px-2 py-1 text-xs font-medium rounded-full border border-white/30 ${
                            STATUS_COLORS[statusField.toUpperCase()]
                              ?.replace("text-", "text-")
                              .replace("bg-", "bg-") ||
                            "bg-white/20 text-white"
                          }`}
                        >
                          {statusField}
                        </span>
                      )}
                    </h1>
                    <p className="text-cyan-100 text-sm mt-1">
                      {requestFrom} • ID: {id}
                    </p>
                  </div>
                </div>
              </div>

              {canUpdate && <div className="flex w-full items-center gap-3 sm:w-auto">
                <button
                  onClick={() => {
                    // Customers have their own edit page; the other lists open their edit form from ?editId=
                    if (requestFrom === "customers") {
                      navigate(`/customers/edit/${id}`);
                      return;
                    }
                    const sourcePath =
                      requestFrom === "leads"
                        ? "/leads"
                        : requestFrom === "contacts"
                        ? "/contactPerson"
                        : requestFrom === "opportunities" || requestFrom === "deals"
                        ? "/opportunities"
                        : requestFrom === "segments"
                        ? "/customer-segment"
                        : "/";
                    navigate(`${sourcePath}?editId=${id}`);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 font-semibold text-cyan-700 shadow-md transition-all hover:bg-cyan-50 active:scale-95 sm:w-auto dark:text-white/80"
                >
                  <PencilSquareIcon className="h-4 w-4" />
                  {t("Edit")} {requestFrom?.replace(/s$/, "")}
                </button>
              </div>}
            </div>
          </div>

          {/* Tabs */}
          <div className="bg-white dark:bg-gray-900 rounded-t-xl border-b border-gray-200 dark:border-gray-800 px-4">
            <div className="flex gap-4 overflow-x-auto">
              <button
                onClick={() => setActiveTab("details")}
                className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === "details"
                    ? "border-cyan-600 text-cyan-600 dark:text-cyan-400"
                    : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                }`}
              >
                {t("Details")}
              </button>
              <button
                onClick={() => setActiveTab("related")}
                className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === "related"
                    ? "border-cyan-600 text-cyan-600 dark:text-cyan-400"
                    : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                }`}
              >
                {t("Related Items")}
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="rounded-b-xl border border-t-0 border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm sm:p-6">
            {activeTab === "details" ? (
              <div className="space-y-6">
                {/* Key Metrics Cards - Show important fields first */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {mainFields.slice(0, 4).map(([key, value]) => {
                    const Icon = getFieldIcon(key);
                    return (
                      <div
                        key={key}
                        className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 mb-2">
                          <Icon className="h-4 w-4" />
                          <span className="text-xs uppercase tracking-wider">
                            {key}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          {renderValue(key, value)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Main Details Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left Column - Main Info */}
                  {mainFields.length > 4 && (
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <DocumentTextIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                        {t("General Information")}
                      </h3>

                      <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 space-y-3">
                        {mainFields.slice(4).map(([key, value]) => {
                          const Icon = getFieldIcon(key);
                          return (
                            <div
                              key={key}
                              className="flex min-w-0 items-start gap-3 rounded-lg p-2 transition-colors hover:bg-white dark:hover:bg-gray-800"
                            >
                              <div className="p-1.5 bg-white dark:bg-gray-900 rounded-lg shadow-sm">
                                <Icon className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs text-gray-500 dark:text-gray-400 capitalize mb-0.5">
                                  {key}
                                </p>
                                <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                  {renderValue(key, value)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Additional fields if any */}
                </div>

                {(requestFrom === "contacts" || requestFrom === "leads") && <ToneStrip kind={requestFrom} id={data.id} />}
                {/* 8.6.5: the next best action on the lead */}
                {requestFrom === "leads" && (
                  <>
                    <div className="flex justify-end gap-2"><BriefButton kind="leads" id={data.id} /><AiSummaryButton kind="lead" id={data.id} name={data.name} /></div>
                    <NextActionBar kind="leads" id={data.id} leadId={data.id} customerId={data.customer?.id ?? null} name={data.name} />
                  </>
                )}

                {/* What the person agreed to (8.5.1) */}
                {(requestFrom === "contacts" || requestFrom === "leads") && (
                  <SendMessage variant="button" record={requestFrom === "leads" ? "LEAD" : "CONTACT"} id={data.id} />
                )}
                {(requestFrom === "contacts" || requestFrom === "leads") && (
                  <WhatsAppChat record={requestFrom === "leads" ? "LEAD" : "CONTACT"} id={data.id} />
                )}
                {(requestFrom === "contacts" || requestFrom === "leads") && (
                  <EmailChat record={requestFrom === "leads" ? "LEAD" : "CONTACT"} id={data.id} />
                )}
                {(requestFrom === "contacts" || requestFrom === "leads") && (
                  <ContactConsent variant="card" name={typeof nameField === "string" ? nameField : undefined} emails={[data.email]} phones={[data.phone]} record={{ place: requestFrom, id: data.id }} />
                )}

                {/* Address Section */}
                {addressField && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <MapPinIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                      {t("Address Information")}
                    </h3>

                    <div className="rounded-xl border border-blue-100 dark:border-blue-900/50 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 p-4 sm:p-6">
                      {typeof addressField === "string" ? (
                        <p className="text-gray-900 dark:text-gray-100">
                          {addressField}
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {Object.entries(addressField)
                            .filter(([key]) => !HIDDEN_KEYS.includes(key))
                            .map(([key, value]) => (
                              <div key={key}>
                                <p className="text-xs text-gray-500 dark:text-gray-400 capitalize mb-1">
                                  {key}
                                </p>
                                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                  {renderValue(key, value)}
                                </p>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Lists and linked records */}
                {relatedSections.map(([key, value]) => (
                  <div key={key} className="space-y-3">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <DocumentTextIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                      {sectionTitle(key)}
                    </h3>
                    {renderValue(key, value)}
                  </div>
                ))}

                {/* Notes Section */}
                {notesField && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <DocumentTextIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                      {t("Notes")}
                    </h3>

                    <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-6">
                      <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {notesField}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : ( // Related Items Tab
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
                  {t("Related Items")}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Communications (customers, leads and contacts have a history) */}
                  {(requestFrom === "customers" || requestFrom === "leads" || requestFrom === "contacts") && (
                  <div
                    className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-6 hover:shadow-md transition-shadow cursor-pointer"
                    onClick={() => {
                      const params = new URLSearchParams();
                      const scopeKey =
                        requestFrom === "customers" ? "customerId" : requestFrom === "leads" ? "leadId" : "contactId";
                      params.set(scopeKey, String(id));
                      params.set("name", typeof nameField === "string" ? nameField : `#${id}`);
                      navigate(`/communication-history?${params.toString()}`);
                    }}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-cyan-100 dark:bg-cyan-950/50 rounded-lg">
                          <EnvelopeIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                        </div>
                        <h4 className="font-medium text-gray-900 dark:text-gray-100">
                          {t("Communications")}
                        </h4>
                      </div>
                      <ChevronRightIcon className="h-5 w-5 text-gray-400 dark:text-gray-500" />
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {t("View all communications related to this")} {requestFrom}
                    </p>
                  </div>
                  )}

                  {/* Contacts (a customer's people) */}
                  {requestFrom === "customers" && (
                    <div
                      className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-6 hover:shadow-md transition-shadow cursor-pointer"
                      onClick={() => navigate(`/contactPerson?customerId=${id}`)}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-purple-100 dark:bg-purple-950/50 rounded-lg">
                            <UserIcon className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                          </div>
                          <h4 className="font-medium text-gray-900 dark:text-gray-100">
                            {t("Contacts")}
                          </h4>
                        </div>
                        <ChevronRightIcon className="h-5 w-5 text-gray-400 dark:text-gray-500" />
                      </div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {t("View all contacts associated with this")} {requestFrom}
                      </p>
                    </div>
                  )}

                  {/* Customers (for Segments) */}
                  {requestFrom === "segments" && (
                    <div
                      className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-6 hover:shadow-md transition-shadow cursor-pointer"
                      onClick={() => {
                        const ids = [...new Set((data?.segmentCustomers ?? []).map((c: any) => c.customerId))];
                        const params = new URLSearchParams({
                          segmentId: String(id),
                          segmentName: typeof nameField === "string" ? nameField : `Segment #${id}`,
                          customerIds: ids.join(","),
                        });
                        navigate(`/customer-management?${params.toString()}`);
                      }}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-purple-100 dark:bg-purple-950/50 rounded-lg">
                            <BuildingOfficeIcon className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                          </div>
                          <h4 className="font-medium text-gray-900 dark:text-gray-100">
                            {t("Customers")}
                          </h4>
                        </div>
                        <ChevronRightIcon className="h-5 w-5 text-gray-400 dark:text-gray-500" />
                      </div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {t("View the customers in this segment")}
                      </p>
                    </div>
                  )}

                  {/* Segments (for Customers) */}
                  {requestFrom === "customers" && (
                    <div
                      className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-6 hover:shadow-md transition-shadow cursor-pointer"
                      onClick={() =>
                        navigate(`/customer-segment?customerId=${id}`)
                      }
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-green-100 dark:bg-green-950/50 rounded-lg">
                            <TagIcon className="h-5 w-5 text-green-600 dark:text-green-400" />
                          </div>
                          <h4 className="font-medium text-gray-900 dark:text-gray-100">
                            {t("Segments")}
                          </h4>
                        </div>
                        <ChevronRightIcon className="h-5 w-5 text-gray-400 dark:text-gray-500" />
                      </div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {t("View customer segments and groupings")}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}