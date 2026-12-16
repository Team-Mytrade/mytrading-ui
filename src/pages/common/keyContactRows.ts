import axios from "axios";
import { apiError, emailProblem, fieldErrorOf, phoneProblem } from "../CRM/crmShared";
import { t } from "../../i18n/i18n";

// Key contacts (the people at the customer) entered on the customer form. Customers live in the common service and
// contacts in the CRM, so the contacts are saved after the customer, one by one (CRM bug report, Qatar 2026-12-16).

const CONTACTS_API = "/v1/api/crm/contacts";

export interface KeyContactRow {
  // Local key for React and for errors (a saved contact keeps it after it gets its id)
  key: string;
  id?: number;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  role: string;
  primaryContact: boolean;
}

/** Another contact of the company (any customer's): used to refuse an email someone else already has. */
export interface KnownContact {
  id: number;
  fullName: string;
  email?: string | null;
}

export type KeyContactErrors = Record<string, Record<string, string>>;

let nextKey = 0;
export const newKeyContact = (primaryContact = false): KeyContactRow => ({
  key: `new-${++nextKey}`,
  fullName: "",
  email: "",
  phone: "",
  designation: "",
  role: "",
  primaryContact,
});

const str = (v: unknown) => (v == null ? "" : String(v));

/** The customer's saved contacts as form rows. */
export const keyContactRowsOf = (data: unknown): KeyContactRow[] =>
  (Array.isArray(data) ? data : []).map((c: Record<string, unknown>) => ({
    key: `id-${c.id}`,
    id: Number(c.id),
    fullName: str(c.fullName),
    email: str(c.email),
    phone: str(c.phone),
    designation: str(c.designation),
    role: str(c.role),
    primaryContact: Boolean(c.primaryContact),
  }));

// "Priya    Menon" is saved (and found by search) as "Priya Menon"
const cleanName = (name: string) => name.replace(/\s+/g, " ").trim();

const sameRow = (a: KeyContactRow, b: KeyContactRow) =>
  cleanName(a.fullName) === cleanName(b.fullName) && a.email.trim() === b.email.trim() && a.phone.trim() === b.phone.trim()
  && a.designation.trim() === b.designation.trim() && a.role === b.role && a.primaryContact === b.primaryContact;

/** The rows to save: new ones, and saved ones that were changed. */
export const changedKeyContacts = (rows: KeyContactRow[], initial: KeyContactRow[]): KeyContactRow[] =>
  rows.filter((row) => {
    if (row.id == null) return true;
    const before = initial.find((i) => i.id === row.id);
    return !before || !sameRow(before, row);
  });

/** Same rules as CRM → Key Contacts: name, a valid email and phone, designation and role; no email used twice. */
export const keyContactProblems = (rows: KeyContactRow[], initial: KeyContactRow[], known: KnownContact[]): KeyContactErrors => {
  const result: KeyContactErrors = {};
  const ownIds = new Set(rows.map((r) => r.id).filter((id) => id != null));
  rows.forEach((row, index) => {
    const problems: Record<string, string> = {};
    if (!row.fullName.trim()) problems.fullName = "Enter the full name";
    const email = row.email.trim().toLowerCase();
    if (!email) problems.email = "Enter the email";
    else if (emailProblem(row.email)) problems.email = emailProblem(row.email) as string;
    else {
      // An edit that keeps the contact's own email isn't checked (contacts saved before this rule keep working)
      const before = row.id != null ? initial.find((i) => i.id === row.id) : undefined;
      const unchanged = before && before.email.trim().toLowerCase() === email;
      const onForm = rows.find((other, i) => i < index && other.email.trim().toLowerCase() === email);
      const elsewhere = known.find((k) => !ownIds.has(k.id) && (k.email || "").trim().toLowerCase() === email);
      if (!unchanged && onForm) problems.email = t("This email is already used by {name}", { name: cleanName(onForm.fullName) || t("another contact") });
      else if (!unchanged && elsewhere) problems.email = t("This email is already used by {name}", { name: elsewhere.fullName });
    }
    if (!row.phone.trim()) problems.phone = "Enter the phone number";
    else if (phoneProblem(row.phone)) problems.phone = phoneProblem(row.phone) as string;
    if (!row.designation.trim()) problems.designation = "Enter the designation (job title)";
    if (!row.role) problems.role = "Choose the role";
    if (Object.keys(problems).length) result[row.key] = problems;
  });
  return result;
};

/**
 * Saves the new and changed contacts of a customer (the primary one last, so it ends up primary). Returns the rows
 * with the ids of those now saved, and the problems of those that weren't (shown under their fields).
 */
export const saveKeyContacts = async (
  customerId: number | string,
  rows: KeyContactRow[],
  initial: KeyContactRow[],
): Promise<{ rows: KeyContactRow[]; errors: KeyContactErrors; failed: number }> => {
  const toSave = changedKeyContacts(rows, initial).sort((a, b) => Number(a.primaryContact) - Number(b.primaryContact));
  const saved = new Map<string, number>();
  const errors: KeyContactErrors = {};
  for (const row of toSave) {
    const payload = {
      fullName: cleanName(row.fullName),
      email: row.email.trim(),
      phone: row.phone.trim(),
      designation: row.designation.trim() || null,
      role: row.role || null,
      primaryContact: row.primaryContact,
    };
    try {
      if (row.id != null) {
        await axios.put(`${CONTACTS_API}/${row.id}`, payload, { quiet: true } as object);
      } else {
        const res = await axios.post(`${CONTACTS_API}/customer/${customerId}`, payload, { quiet: true } as object);
        if (res.data?.id != null) saved.set(row.key, Number(res.data.id));
      }
    } catch (err) {
      const message = apiError(err, "Failed to save contact");
      const onField = fieldErrorOf(message);
      errors[row.key] = Object.keys(onField).length ? onField : { fullName: message };
    }
  }
  return {
    rows: rows.map((row) => (saved.has(row.key) ? { ...row, id: saved.get(row.key) } : row)),
    errors,
    failed: Object.keys(errors).length,
  };
};

