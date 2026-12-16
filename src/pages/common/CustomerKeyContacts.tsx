import React from "react";
import { PlusIcon, StarIcon, TrashIcon } from "@heroicons/react/24/outline";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { CONTACT_ROLE_OPTIONS, phoneExample } from "../CRM/crmShared";
import { t } from "../../i18n/i18n";
import { KeyContactErrors, KeyContactRow, newKeyContact } from "./keyContactRows";

// Key contacts entered on the customer form (the rules and saving are in keyContactRows.ts)

/** The contact rows on the customer form. */
export const KeyContactsEditor: React.FC<{
  rows: KeyContactRow[];
  errors: KeyContactErrors;
  canAdd: boolean;
  canEdit: boolean;
  onChange: (rows: KeyContactRow[]) => void;
}> = ({ rows, errors, canAdd, canEdit, onChange }) => {
  const setRow = (key: string, patch: Partial<KeyContactRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  // One primary contact per customer: ticking one unticks the others
  const makePrimary = (key: string) => onChange(rows.map((r) => ({ ...r, primaryContact: r.key === key ? !r.primaryContact : false })));
  const remove = (key: string) => onChange(rows.filter((r) => r.key !== key));

  return (
    <div data-key-contacts>
      {rows.length === 0 && (
        <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
          {t("No key contacts yet. Add the people you deal with at this customer, or leave it for later.")}
        </p>
      )}
      {rows.map((row, index) => {
        const editable = row.id == null ? canAdd : canEdit;
        const err = errors[row.key] ?? {};
        return (
          <div key={row.key} className="mb-4 rounded-lg border border-gray-200 px-4 pt-3 dark:border-gray-800" data-key-contact-row>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                {t("Contact {n}", { n: String(index + 1) })}
                {row.id == null && <span className="ml-2 rounded bg-cyan-50 px-1.5 py-px text-[10px] font-semibold text-cyan-700">{t("New")}</span>}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => makePrimary(row.key)}
                  title={t(row.primaryContact ? "Primary contact" : "Make primary contact")}
                  aria-pressed={row.primaryContact}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${row.primaryContact ? "text-amber-600" : "text-gray-500 hover:bg-cyan-50 hover:text-cyan-700"} disabled:opacity-50`}
                >
                  <StarIcon className={`h-4 w-4 ${row.primaryContact ? "fill-current" : ""}`} />
                  {t(row.primaryContact ? "Primary" : "Make primary")}
                </button>
                {/* Only a contact not saved yet is removed here; a saved one is deleted under CRM → Key Contacts */}
                {row.id == null && (
                  <button
                    type="button"
                    onClick={() => remove(row.key)}
                    title={t("Remove contact")}
                    aria-label={t("Remove contact")}
                    className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <fieldset disabled={!editable} className="grid gap-x-4 md:grid-cols-2">
              <FloatingInput label={t("Full Name")} name={`kc-${row.key}-fullName`} required value={row.fullName} error={err.fullName}
                example={t("e.g. Priya Menon")} maxLength={150} onChange={(e) => setRow(row.key, { fullName: e.target.value })} />
              <FloatingInput label={t("Designation")} name={`kc-${row.key}-designation`} required value={row.designation} error={err.designation}
                example={t("e.g. Purchase Manager")} maxLength={100} onChange={(e) => setRow(row.key, { designation: e.target.value })} />
              <FloatingInput label={t("Email")} name={`kc-${row.key}-email`} type="email" required value={row.email} error={err.email}
                example="name@company.com" maxLength={120} onChange={(e) => setRow(row.key, { email: e.target.value })} />
              <FloatingInput label={t("Phone")} name={`kc-${row.key}-phone`} type="tel" required value={row.phone} error={err.phone}
                example={phoneExample()} maxLength={25} onChange={(e) => setRow(row.key, { phone: e.target.value })} />
              <FloatingSelect label={t("Role")} name={`kc-${row.key}-role`} required value={row.role} error={err.role}
                options={CONTACT_ROLE_OPTIONS} onChange={(e) => setRow(row.key, { role: e.target.value })} />
            </fieldset>
          </div>
        );
      })}
      {canAdd && (
        <button
          type="button"
          onClick={() => onChange([...rows, newKeyContact(!rows.some((r) => r.primaryContact))])}
          className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-cyan-300 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-700 dark:text-cyan-300"
          data-add-key-contact
        >
          <PlusIcon className="h-4 w-4" /> {t("Add key contact")}
        </button>
      )}
      <p className="mb-4 text-[11px] text-gray-500 dark:text-gray-400">
        {t("Quotations and invoices go to the customer's primary email above, not to the primary contact. Saved contacts are deleted under CRM → Key Contacts.")}
      </p>
    </div>
  );
};
