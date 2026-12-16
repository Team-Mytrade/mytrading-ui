// Shared by the CRM pages. Values follow the CRM service enums; labels are what users see.

import { companyCurrency, displayTimeZone } from "../../company/format";

export const CRM_API = "/v1/api/crm";

/* ================= Form checks (the same rules the CRM service applies) ================= */

const EMAIL_FORMAT = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** What is wrong with an email, or null. */
export const emailProblem = (value: string) =>
  value.trim() && !EMAIL_FORMAT.test(value.trim()) ? "Enter a valid email, like name@company.com" : null;

/** What is wrong with a phone number, or null: UAE numbers by their real lengths, others 7–15 digits. */
export { phoneProblem } from "../../utils/phone";

// A phone number in the company's country, as an example in empty phone boxes
const PHONE_EXAMPLES: Record<string, string> = {
  INR: "+91 98450 20001",
  AED: "+971 50 123 4567",
  SAR: "+966 50 123 4567",
  QAR: "+974 3312 3456",
  KWD: "+965 5012 3456",
  BHD: "+973 3612 3456",
  OMR: "+968 9123 4567",
};
export const phoneExample = () => PHONE_EXAMPLES[(companyCurrency() || "").toUpperCase()] ?? "+971 50 123 4567";

/* ================= Dates (unambiguous, in the zone the app shows times in) ================= */

// Times are shown, picked and sent in one zone: the person's own (if they chose one), else the company's — the same
// zone as every other screen (details panels, reports). The service sends times with their offset and accepts any.

const pad2 = (n: number) => String(n).padStart(2, "0");

// "…T10:00:00+03:00" or "…Z": an instant. Without it the text is a wall time already in the display zone.
const ZONED = /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;
const hasZone = (text: string) => ZONED.test(text.trim());

type Wall = { y: number; mo: number; d: number; h: number; mi: number; s: number };

// The wall-clock time of an instant in a zone (the display zone by default; the browser's if the zone is unknown)
const wallOf = (date: Date, zone: string | undefined = displayTimeZone()): Wall => {
  try {
    const parts: Record<string, string> = {};
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(date).forEach((part) => (parts[part.type] = part.value));
    return { y: +parts.year, mo: +parts.month, d: +parts.day, h: +parts.hour % 24, mi: +parts.minute, s: +parts.second };
  } catch {
    return { y: date.getFullYear(), mo: date.getMonth() + 1, d: date.getDate(), h: date.getHours(), mi: date.getMinutes(), s: date.getSeconds() };
  }
};
const wallText = (w: Wall) => `${w.y}-${pad2(w.mo)}-${pad2(w.d)}T${pad2(w.h)}:${pad2(w.mi)}:${pad2(w.s)}`;

// Minutes the zone is ahead of UTC at an instant
const offsetAt = (date: Date, zone: string | undefined): number => {
  const w = wallOf(date, zone);
  return Math.round((Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - Math.floor(date.getTime() / 1000) * 1000) / 60000);
};

/**
 * A wall time picked on screen ("2026-12-10T10:41" or with seconds), read in the display zone and sent with that
 * zone's offset ("2026-12-10T10:41:00+03:00"), so the service files it at the right moment whatever the browser's
 * own zone is. Text that already has an offset (a time read from the service) is sent back unchanged.
 */
export const withZoneOffset = (value?: string | null): string | undefined => {
  if (!value) return undefined;
  const text = value.trim();
  if (hasZone(text)) return text;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(text);
  if (!m) return text;
  const zone = displayTimeZone();
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  // Twice, so a time next to a daylight-saving change takes the offset in force at that time
  let offset = offsetAt(new Date(asUtc), zone);
  offset = offsetAt(new Date(asUtc - offset * 60000), zone);
  const abs = Math.abs(offset);
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}${offset < 0 ? "-" : "+"}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
};

// "2026-11-03" (a date only) is read as that calendar day, not midnight UTC
const parseWhen = (text: string) => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(text);
};

// An instant is shown in the display zone; a wall time (no offset) as it is
const zoneOption = (text: string): { timeZone?: string } => (hasZone(text) ? { timeZone: displayTimeZone() } : {});

const localeText = (when: Date, text: string, options: Intl.DateTimeFormatOptions, dateOnly: boolean) => {
  try {
    const all = { ...options, ...zoneOption(text) };
    return dateOnly ? when.toLocaleDateString(undefined, all) : when.toLocaleString(undefined, all);
  } catch {
    return dateOnly ? when.toLocaleDateString(undefined, options) : when.toLocaleString(undefined, options);
  }
};

/** "03 Nov 2026": a month name, so 03/11 can't be read as 11 March. */
export const crmDate = (text?: string | null) => {
  if (!text) return "";
  const when = parseWhen(text);
  return Number.isNaN(when.getTime()) ? text : localeText(when, text, { day: "2-digit", month: "short", year: "numeric" }, true);
};

/** "03 Nov 2026, 10:30": the service sends the time with its offset; shown in the display zone (as every other screen). */
export const crmDateTime = (text?: string | null) => {
  if (!text) return "";
  const when = parseWhen(text);
  return Number.isNaN(when.getTime())
    ? text
    : localeText(when, text, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }, false);
};

/** A pending task whose time has passed. */
export const isOverdue = (scheduled?: string | null, status?: string) =>
  !!scheduled && (status ?? "PENDING") === "PENDING" && parseWhen(scheduled).getTime() < Date.now();

/** A service error like "phone: Phone must be…" as { phone: "Phone must be…" }, for showing under the field. */
export const fieldErrorOf = (message: string): Record<string, string> => {
  const match = /^([a-zA-Z.]+):\s*(.+)$/.exec(message || "");
  return match ? { [match[1].split(".").pop() as string]: match[2] } : {};
};

export type Option = { id: string; name: string };

const optionsOf = (labels: Record<string, string>): Option[] =>
  Object.entries(labels).map(([id, name]) => ({ id, name }));

/* ================= Leads ================= */

// DISQUALIFIED is shown as "Lost"; CONVERTED is set by Convert / Link to customer only
export const LEAD_STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  DISQUALIFIED: "Lost",
  CONVERTED: "Converted",
};
export const LEAD_STATUS_OPTIONS = optionsOf(LEAD_STATUS_LABELS).filter((o) => o.id !== "CONVERTED");

/* ================= Deals ================= */

export const DEAL_STAGE_LABELS: Record<string, string> = {
  PROSPECTING: "Prospecting",
  QUALIFIED: "Qualified",
  NEGOTIATION: "Negotiation",
  WON: "Won",
  LOST: "Lost",
};
export const DEAL_STAGE_OPTIONS = optionsOf(DEAL_STAGE_LABELS);

// Won / Lost follow the stage; while a deal is open it is either active or cancelled
export const DEAL_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  CANCELLED: "Cancelled",
  WON: "Won",
  LOST: "Lost",
};
export const OPEN_DEAL_STATUS_OPTIONS: Option[] = [
  { id: "ACTIVE", name: "Active" },
  { id: "CANCELLED", name: "Cancelled" },
];
export const isClosedStage = (stage?: string) => stage === "WON" || stage === "LOST";

/* ================= Activities & communications ================= */

export const ACTIVITY_TYPE_OPTIONS = optionsOf({ CALL: "Call", MEETING: "Meeting", EMAIL: "Email", TASK: "Task" });
export const ACTIVITY_STATUS_OPTIONS = optionsOf({ PENDING: "Pending", COMPLETED: "Completed", CANCELLED: "Cancelled" });
export const PRIORITY_OPTIONS = optionsOf({ LOW: "Low", MEDIUM: "Medium", HIGH: "High" });
export const COMMUNICATION_TYPE_OPTIONS = optionsOf({
  EMAIL: "Email",
  CALL: "Call",
  MEETING: "Meeting",
  VIDEO_CALL: "Video call",
  WHATSAPP: "WhatsApp",
  CHAT: "Chat",
  SMS: "SMS",
  OTHER: "Other",
});

/* ================= Contacts & customers ================= */

export const CONTACT_ROLE_OPTIONS = optionsOf({
  DECISION_MAKER: "Decision maker",
  INFLUENCER: "Influencer",
  BUYER: "Buyer",
  USER: "User",
});

export const CUSTOMER_TYPE_OPTIONS = optionsOf({
  WHOLESALE: "Wholesale",
  RETAIL: "Retail",
  DISTRIBUTOR: "Distributor",
  CORPORATE: "Corporate",
  GOVERNMENT: "Government",
  NON_PROFIT: "Non-profit",
  OTHER: "Other",
});

export interface ContactSummary {
  id: number;
  fullName: string;
  customerId?: number | null;
  customerName?: string;
}

// The contacts nested in /customers carry no customer id, so take it from the parent
export const contactsOfCustomers = (
  customers: { id: number; customerName?: string; contacts?: { id: number; fullName: string }[] }[]
): ContactSummary[] =>
  customers.flatMap((customer) =>
    (customer.contacts ?? []).map((contact) => ({
      ...contact,
      customerId: customer.id,
      customerName: customer.customerName,
    }))
  );

/* ================= Dates (inputs) ================= */

// A moment as the display zone's wall time, without an offset ("2026-12-10T10:41:00"): for date-time inputs
export const toLocalDateTime = (date: Date): string => wallText(wallOf(date));

// Value for <input type="datetime-local"> from a service date-time: an instant is shown in the display zone
export const toDateTimeInput = (value?: string | null): string => {
  if (!value) return "";
  if (hasZone(value)) {
    const when = new Date(value.trim());
    if (!Number.isNaN(when.getTime())) return wallText(wallOf(when)).slice(0, 16);
  }
  return value.slice(0, 16);
};

/** Now, as a datetime-local value in the display zone (the latest time a "has happened" picker allows). */
export const nowDateTimeInput = (): string => toLocalDateTime(new Date()).slice(0, 16);

/** A day `days` from today (in the display zone) at a wall time, as a datetime-local value. */
export const dayAtInput = (days: number, time = "10:00"): string => {
  const today = wallOf(new Date());
  const day = new Date(Date.UTC(today.y, today.mo - 1, today.d + days));
  return `${day.getUTCFullYear()}-${pad2(day.getUTCMonth() + 1)}-${pad2(day.getUTCDate())}T${time}`;
};

// Value for <input type="date"> from a service date-time
export const toDateInput = (value?: string | null): string => (value ? value.slice(0, 10) : "");

/* ================= Errors ================= */

export { apiError } from "../../utils/apiError";
