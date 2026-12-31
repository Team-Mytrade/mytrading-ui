import { t } from "../../../i18n/i18n";

/** Status names shown to users (SUBMITTED reads better as "Pending Approval"). */
const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Pending Approval",
  PENDING: "Pending",
  APPROVED: "Approved",
  SENT: "Sent to Vendor",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  CLOSED: "Closed",
  RECEIVED: "Received",
  PARTIALLY_RECEIVED: "Partly Received",
  PARTLY_ACCEPTED: "Partly Accepted",
  ISSUED: "Issued",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export const statusLabel = (value: unknown) => {
  const status = String(value || "").toUpperCase();
  if (!status) return "--";
  return t(STATUS_LABELS[status] || status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " "));
};

export const statusBadge = (value: string) => {
  const status = String(value || "").toUpperCase();
  if (!status) return <span className="text-gray-400">--</span>;
  const tone =
    ["APPROVED", "RECEIVED", "ACTIVE", "ISSUED", "ACCEPTED"].includes(status)
      ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"
      : ["REJECTED", "INACTIVE"].includes(status)
        ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
        : ["SUBMITTED", "PENDING", "PARTIALLY_RECEIVED", "PARTLY_ACCEPTED", "SENT"].includes(status)
          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
          : status === "DRAFT"
            ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            : ["CANCELLED", "CLOSED"].includes(status)
              ? "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
              : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";

  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>
      {statusLabel(status)}
    </span>
  );
};
