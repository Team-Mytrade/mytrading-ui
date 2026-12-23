import { AccessInfo, hasPermission, pageDenied } from "../access/access";
import { t } from "../i18n/i18n";
import { formatMoney } from "../company/format";

// Message templates and messages to one person (backlog 8.5.3). The templates are kept by the notification service; a
// message is written through the CRM, which knows the record and logs what was sent as an interaction.

export const TEMPLATES_API = "/v1/api/eventnotify/message-templates";
export const MESSAGES_API = "/v1/api/crm/messages";

export type MessageKind = "EMAIL" | "WHATSAPP" | "WHATSAPP_OWN";
export type MessagePurpose = "BUSINESS" | "MARKETING";
export type MessageRecord = "LEAD" | "CONTACT" | "DEAL" | "CUSTOMER";

export interface TemplateText {
  subject?: string | null;
  body?: string | null;
  variables?: Record<string, string> | null;
}

export interface MessageTemplate {
  id: number;
  name: string;
  kind: MessageKind;
  purpose: MessagePurpose;
  usedFor: MessageRecord[];
  metaName: string | null;
  texts: Record<string, TemplateText>;
  // By language, why it can't be sent in it now
  problems: Record<string, string>;
  active: boolean;
  version: number;
  changedAt: string | null;
  changedBy: string | null;
}

export interface MergeField {
  key: string;
  label: string;
  records: MessageRecord[];
  example: string;
  exampleAr: string;
}

/** A template in the company's WhatsApp Manager, in one language. */
export interface MetaTemplate {
  name: string;
  language: string;
  category: string | null;
  status: string | null;
  header: string | null;
  body: string | null;
  footer: string | null;
  buttons: string[];
  variables: string[];
  problem: string | null;
  gone: boolean;
}

export interface MetaState {
  on: boolean;
  ready: boolean;
  syncedAt: string | null;
  problem: string | null;
  templates: MetaTemplate[];
}

export interface Composer {
  record: MessageRecord;
  id: number;
  label: string;
  addresses: { channel: "EMAIL" | "PHONE"; address: string; name: string | null }[];
  templates: { id: number; name: string; kind: MessageKind; purpose: MessagePurpose; languages: string[] }[];
  whatsApp: boolean;
  language: string | null;
  // Company mailboxes an email can go from (8.5.5)
  mailboxes?: { id: number; address: string }[] | null;
}

export interface Rendered {
  kind: MessageKind;
  purpose: MessagePurpose;
  language: string;
  subject: string | null;
  body: string | null;
  header: string | null;
  footer: string | null;
  buttons: string[];
  variables: { key: string; value: string }[];
  missing: string[];
}

export interface SentMessage {
  kind: MessageKind;
  to: string;
  url: string | null;
  interactionId: number | null;
  logged: boolean;
}

export const RECORDS: MessageRecord[] = ["LEAD", "CONTACT", "DEAL", "CUSTOMER"];
export const RECORD_LABELS: Record<MessageRecord, string> = { LEAD: "Leads", CONTACT: "Contacts", DEAL: "Deals", CUSTOMER: "Customers" };
export const KINDS: MessageKind[] = ["EMAIL", "WHATSAPP", "WHATSAPP_OWN"];
export const KIND_LABELS: Record<MessageKind, string> = { EMAIL: "Email", WHATSAPP: "WhatsApp, from your company's number", WHATSAPP_OWN: "WhatsApp, from your own phone" };
export const KIND_SHORT: Record<MessageKind, string> = { EMAIL: "Email", WHATSAPP: "WhatsApp", WHATSAPP_OWN: "Own WhatsApp" };
export const PURPOSE_LABELS: Record<MessagePurpose, string> = { BUSINESS: "About their business with us", MARKETING: "News and offers" };
export const PROBLEM_LABELS: Record<string, string> = {
  GONE: "Not in WhatsApp Manager any more",
  UNSUPPORTED: "Can't be used here",
  VARIABLES: "Its text changed: fill in the variables again",
  PENDING: "Waiting for Meta",
  IN_APPEAL: "Waiting for Meta",
  REJECTED: "Rejected by Meta",
  PAUSED: "Paused by Meta",
  DISABLED: "Switched off by Meta",
};
export const META_PROBLEMS: Record<string, string> = {
  HEADER: "It starts with a picture, a video or a document",
  BUTTON: "It has a button that needs a value of its own",
  AUTHENTICATION: "It is for one-time codes",
  OTHER: "It has a part that can't be sent from here",
};
export const META_STATUS: Record<string, string> = { APPROVED: "Approved", PENDING: "Waiting for Meta", IN_APPEAL: "Waiting for Meta", REJECTED: "Rejected by Meta", PAUSED: "Paused by Meta", DISABLED: "Switched off by Meta" };
export const META_CATEGORY: Record<string, string> = { MARKETING: "Marketing", UTILITY: "Utility", AUTHENTICATION: "One-time codes" };

export const problemText = (code: string) => t(PROBLEM_LABELS[code] ?? code);
/** Why one of Meta's can't be sent, or empty. */
export const metaProblem = (m: MetaTemplate): string =>
  m.gone ? "Not in WhatsApp Manager any more" : m.problem ? META_PROBLEMS[m.problem] ?? m.problem : m.status !== "APPROVED" ? META_STATUS[m.status ?? ""] ?? m.status ?? "Unknown" : "";

/** Not a word that is translated: each language by its own name, as people look for it. */
export const languageName = (code: string) => {
  const [base, country] = code.split(/[_-]/);
  const name = { en: "English", ar: "العربية", hi: "हिन्दी", ur: "اردو", fr: "Français" }[base.toLowerCase()] ?? base;
  return country ? `${name} (${country.toUpperCase()})` : name;
};
export const isArabic = (code: string | null | undefined) => /^(ar|ur|fa)([_-]|$)/i.test(code ?? "");

const TAG = /\$\{\s*([A-Za-z][A-Za-z0-9]*)\s*(?:\|([^{}$]*))?\}/g;

/** A template's text as someone could get it, for the preview while it is written: what isn't a field stays as it is. */
export const withExamples = (text: string, fields: MergeField[], language: string) =>
  text.replace(TAG, (whole, key: string) => {
    const field = fields.find((f) => f.key === key);
    return field ? (isArabic(language) ? field.exampleAr : field.example) : whole;
  });

/** Whether a field is still in it. */
export const hasField = (text: string | null | undefined) => (text ?? "").search(new RegExp(TAG.source)) >= 0;

/** The text with its variables ({{1}}) said; a variable without a value stays. */
export const said = (text: string | null, prefix: string, values: Record<string, string>) =>
  (text ?? "").replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (whole, key: string) => values[`${prefix}${key}`] || whole);

/** A variable's place, for its box: "{{1}}". */
export const variableName = (key: string) => `{{${key.split(":")[1]}}}`;

/** Where the text is typed is where the field goes. */
export const insertAt = (text: string, start: number, end: number, what: string) => ({ text: text.slice(0, start) + what + text.slice(end), caret: start + what.length });

/** Sending logs an interaction, so it needs that right, on that page too (Roles & Permissions → Page access). */
/** Order from a message (8.5.9 step 2): may make a sales order (the sales right, not denied on the Sales Orders page). */
export const canMakeOrder = (access: AccessInfo) =>
  (hasPermission(access, "SALES:CREATE") || hasPermission(access, "SALES:ADMIN")) && !pageDenied(access, "/sales-orders", "CREATE");
export const CHAT_ORDERS_API = "/v1/api/sales/sales-orders/from-request/conversation";
/** Step 3: told to sales after the confirmation went out in the conversation */
export const confirmationSentApi = (orderId: number) => `/v1/api/sales/sales-orders/from-request/${orderId}/confirmation-sent`;

/** An order made from a conversation (RequestOrderService.FromChat); key: the number or mail thread it was listed under */
export interface ChatOrder {
  id: number; orderNumber: string; status: string | null; creditHold: boolean; grandTotal: number | null; currencyCode: string | null;
  orderDate: string | null; messageId: number | null; confirmedAt: string | null; confirmedBy: string | null; key?: string;
}

/** What the confirmation needs of the sales order (GET /sales-orders/{id}) */
export interface OrderForConfirmation {
  orderNumber: string; status: string | null; currencyCode: string | null; grandTotal: number | null; customerReference?: string | null;
  items?: { productName: string | null; description?: string | null; quantity: number | null; unitCode: string | null; uom?: string | null; lineTotal: number | null }[];
}

const plainNumber = (n: number | null) => (n == null ? "" : String(Number(n)));
// PIECES → "Pieces" (translated where the word is known); unit codes such as CTN stay as they are
const unitWord = (unit: string | null | undefined) => (!unit ? "" : /^[A-Z_]{4,}$/.test(unit) ? t(unit.charAt(0) + unit.slice(1).toLowerCase().replace(/_/g, " ")) : unit);

/**
 * The confirmation to the customer, in the screen's language: the order, its lines and total, and what happens next. A
 * person reads and sends it; credit hold isn't mentioned to the customer.
 */
export const confirmationText = (o: OrderForConfirmation) => {
  const money = (n: number | null) => (n == null ? "" : formatMoney(n, { currency: o.currencyCode ?? undefined }));
  const lines = (o.items ?? []).map((i) => `• ${plainNumber(i.quantity)} ${unitWord(i.unitCode || i.uom)} ${i.productName || i.description || ""}`.replace(/\s+/g, " ").trim()
    + (i.lineTotal != null ? ` — ${money(i.lineTotal)}` : ""));
  const next = o.status === "PARTIALLY_DELIVERED" ? t("Part of it has been delivered; we'll let you know when the rest is on its way.")
    : o.status === "DELIVERED" || o.status === "INVOICED" ? t("It has been delivered.")
      : t("We'll let you know when it is on its way.");
  return [
    t("Thank you for your order."),
    t("Our order number: {number}", { number: o.orderNumber }) + (o.customerReference ? ` (${t("your reference {reference}", { reference: o.customerReference })})` : ""),
    ...lines,
    t("Total: {total}", { total: money(o.grandTotal) }),
    next,
  ].filter(Boolean).join("\n");
};
export const canSendMessages = (access: AccessInfo) => hasPermission(access, "CRM:VIEW") && hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/communication-history", "CREATE");
