// Privacy requests (backlog 8.5.2): someone outside the company asks for their data, a correction, or to be forgotten.

export const PRIVACY_API = "/v1/api/user/company/privacy-requests";

export type PrivacyType = "ACCESS" | "CORRECTION" | "ERASURE";
export type PrivacyStatus = "OPEN" | "DONE" | "REFUSED";
/** By place (leads, contacts): the records meant. */
export type PrivacyRecords = Record<string, string[]>;

export interface PrivacyLine {
  id: number;
  reference: string;
  type: PrivacyType;
  status: PrivacyStatus;
  // Their name, or the masked one once they are erased
  person: string | null;
  receivedOn: string;
  dueOn: string;
  daysLeft: number;
  partly: boolean;
  erased: boolean;
  closedAt: string | null;
}

export interface PrivacyDone {
  service: string;
  ok: boolean;
  rows: Record<string, number>;
}

export interface PrivacyRequest extends Omit<PrivacyLine, "person"> {
  name: string | null;
  emails: string[];
  phones: string[];
  records: PrivacyRecords;
  masked: string | null;
  cameBy: string | null;
  note: string | null;
  identityCheck: string | null;
  result: PrivacyDone[];
  outcome: string | null;
  createdAt: string;
  createdBy: string | null;
  closedBy: string | null;
  log: { action: string; detail: string | null; at: string; by: string | null }[];
}

export interface PrivacyPlace {
  place: string;
  title: string;
  fate: "ERASED" | "BLANKED" | "KEPT";
  reason: string | null;
  // Its rows are picked one by one when erasing
  chosen: boolean;
  correctable: boolean;
  total: number;
  rows: { id: string; label: string; link: string | null; values: Record<string, string | null> }[];
}

export interface PrivacyFound {
  service: string;
  // false: it couldn't be asked
  ok: boolean;
  places: PrivacyPlace[];
  warnings: { code: string; count: number }[];
}

export interface PrivacyDraft {
  type: PrivacyType;
  name: string;
  emails: string[];
  phones: string[];
  records: PrivacyRecords;
}

export const TYPES: PrivacyType[] = ["ACCESS", "CORRECTION", "ERASURE"];
export const TYPE_LABELS: Record<PrivacyType, string> = { ACCESS: "A copy of their data", CORRECTION: "A correction", ERASURE: "To be erased" };
export const CAME_BY: [string, string][] = [
  ["IN_PERSON", "In person"], ["PHONE", "On the phone"], ["EMAIL", "By email"], ["MESSAGE", "By message"], ["LETTER", "By letter"], ["WEBSITE", "On our website"],
];
export const SERVICE_LABELS: Record<string, string> = {
  notifications: "Messages and consent", crm: "CRM", common: "Customers, vendors and employees", sales: "Sales", invoice: "Finance", purchase: "Purchase", delivery: "Delivery", users: "Logins",
};
export const REASON_LABELS: Record<string, string> = {
  TAX: "Tax law asks you to keep invoices",
  DOCUMENT: "Business documents stay as they were issued",
  PROOF: "Proof that goods were delivered",
  BY_HAND: "Give them another address on their own page first",
  HR: "HR looks after your own people",
  ACCOUNT: "End the account under Customer Portal",
};
export const WARNING_LABELS: Record<string, string> = {
  OPEN_DEALS: "{count} open deals come from these leads. They stay, without the name.",
  UNPAID_INVOICES: "{count} unpaid invoices go to this address. Reminders to it will stop: give the customer another address first.",
  RECURRING_INVOICES: "{count} recurring invoices go to this address. Change it on them first.",
  MAIN_ADDRESS: "{count} customers or vendors have this as their main address. It stays there until you give them another.",
};
export const LOG_LABELS: Record<string, string> = {
  CREATED: "Noted", CHANGED: "Changed", EXPORTED: "Data downloaded", CORRECTED: "Data corrected", ERASED: "Data erased", PARTLY_ERASED: "Partly erased", DONE: "Closed as answered", REFUSED: "Refused", REOPENED: "Opened again",
};

/** Addresses as typed: one a line, or separated by commas. */
export const linesOf = (text: string) => text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

/** How a request stands, in a word, and how it looks. */
export const standOf = (r: Pick<PrivacyLine, "status" | "partly" | "erased" | "daysLeft">): [string, "red" | "amber" | "green" | "grey"] => {
  if (r.erased) return ["Erased", "green"];
  if (r.status === "REFUSED") return ["Refused", "grey"];
  if (r.status === "DONE") return ["Answered", "green"];
  if (r.partly) return ["Partly erased", "red"];
  return r.daysLeft < 0 ? ["Overdue", "red"] : ["Open", r.daysLeft <= 7 ? "amber" : "grey"];
};

/** The rows that are picked to begin with: all of them. */
export const allChosen = (found: PrivacyFound[]): PrivacyRecords =>
  Object.fromEntries(found.flatMap((s) => s.places).filter((p) => p.chosen).map((p) => [p.place, p.rows.map((r) => r.id)]));
