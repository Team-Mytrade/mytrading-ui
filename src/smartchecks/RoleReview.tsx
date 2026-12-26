import { ReactNode, useContext, useState } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { AppModule, MODULE_LABELS, hasPermission } from "../access/access";
import { formatNumber } from "../company/format";
import { t } from "../i18n/i18n";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/**
 * Roles & Permissions → logins and rights nobody uses, and people whose rights are safer apart: one line, and the lists on
 * Show. For administrators; shows nothing while the check is off. It takes no right away: people do that.
 */

interface Person {
  userId: string; name: string; username: string; asleep: boolean;
  unused: { module: string; roles: string[] }[];
  pairs: { code: string; roles: string[] }[];
}
interface View {
  on: boolean; days: number; staff: number; administrators: string[]; people: Person[];
  roles: { id: number; name: string; people: number; modules: string[] }[];
}

const FIRST = 5;
const LINK = "text-xs text-cyan-700 underline dark:text-cyan-400";
const NOTE = "text-xs text-slate-500 dark:text-gray-400";

const pairText = (code: string): string | null => {
  switch (code) {
    case "VENDOR_AND_PAYMENT": return st("Can change a vendor's bank account and approve payments to vendors");
    case "INVOICE_BOTH": return st("Can enter invoices, bills and payments and also approve them");
    case "HRM_BOTH": return st("Can enter employees' pay and also approve the payroll");
    case "PURCHASE_BOTH": return st("Can make purchase orders and also approve them");
    case "ORDER_AND_PAYMENT": return st("Can approve purchase orders and the payments for them");
    case "SALES_BOTH": return st("Can make quotations and sales orders and also approve them");
    case "INVENTORY_BOTH": return st("Can count stock and also approve the differences");
    default: return null;
  }
};
const moduleText = (code: string): string | null => (code in MODULE_LABELS ? t(MODULE_LABELS[code as AppModule]) : null);
const roleText = (roles: string[]) => (roles.length > 0 ? ` (${roles.join(", ")})` : "");

function Part({ title, rows }: { title: string; rows: ReactNode[] }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  return (
    <div className="mt-3">
      <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{title}: {formatNumber(rows.length, 0)}</h3>
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">{all ? rows : rows.slice(0, FIRST)}</ul>
      {rows.length > FIRST && <button type="button" className={`mt-1 ${LINK}`} onClick={() => setAll(!all)}>{all ? st("Show fewer") : st("Show {n}", { n: rows.length })}</button>}
    </div>
  );
}

export default function RoleReview({ onRole }: { onRole?: (id: number) => void }) {
  const { access } = useContext(AuthContext);
  const view = useCheck<View>(hasPermission(access, "USERS:ADMIN") ? "/v1/api/user/audit/role-review" : null);
  const [open, setOpen] = useState(false);
  if (!view?.on) return null;

  const row = (key: string, person: Person, lines: string[]) => (
    <li key={key} className="py-1.5 text-xs text-slate-600 dark:text-gray-300">
      <Link to={`/role_config?userId=${encodeURIComponent(person.userId)}`} className="text-sm text-cyan-700 hover:underline dark:text-cyan-400"><bdi>{person.name}</bdi></Link>
      {lines.map((l) => <p key={l}>{l}</p>)}
    </li>
  );
  const asleep = view.people.filter((p) => p.asleep);
  // A pair or module this version doesn't know yet is left out
  const pairs = view.people.map((p) => ({ p, lines: p.pairs.filter((x) => pairText(x.code)).map((x) => `${pairText(x.code)}${roleText(x.roles)}`) })).filter((x) => x.lines.length > 0);
  const unused = view.people.map((p) => ({ p, lines: p.unused.filter((x) => moduleText(x.module)).map((x) => `${moduleText(x.module)}${roleText(x.roles)}`) })).filter((x) => x.lines.length > 0);
  const roles = view.roles.map((r) => ({ r, modules: r.modules.map(moduleText).filter(Boolean).join(", ") })).filter((x) => x.modules);
  const found = asleep.length + pairs.length + unused.length + roles.length;

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="role-review" aria-label={st("Role review")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Role review")}</h2>
        <p className={NOTE}>
          {found === 0 ? st("Nothing to look at") : [
            asleep.length > 0 && st("Unused logins: {n}", { n: asleep.length }),
            pairs.length > 0 && st("Risky pairs: {n}", { n: pairs.length }),
            unused.length > 0 && st("People with unused rights: {n}", { n: unused.length }),
            roles.length > 0 && st("Roles wider than needed: {n}", { n: roles.length }),
          ].filter(Boolean).join(" · ")}
        </p>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? st("Hide") : st("Show")}
        </button>
      </div>
      {open && (
        <div className="mt-2">
          <p className={NOTE}>
            {view.days > 0
              ? st("From the audit log of the last {n} days. It keeps important changes, not drafts or what people only look at, so ask before you take a right away.", { n: view.days })
              : st("The audit log is younger than 30 days, so nothing is said yet about unused rights.")}
          </p>
          <Part title={st("Logins with no sign-in and no work")} rows={asleep.map((p) => row(p.userId, p, [st("Deactivate it if the person no longer needs it.")]))} />
          <Part title={st("Rights that are safer with two people")} rows={pairs.map(({ p, lines }) => row(p.userId, p, lines))} />
          <Part title={st("Rights to change things, with no work seen there")} rows={unused.map(({ p, lines }) => row(p.userId, p, [lines.join(" · ")]))} />
          <Part title={st("Roles with modules none of their people used")} rows={roles.map(({ r, modules }) => (
            <li key={r.id} className="py-1.5 text-xs text-slate-600 dark:text-gray-300">
              {onRole ? <button type="button" className="text-sm text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => onRole(r.id)}><bdi>{r.name}</bdi></button> : <bdi className="text-sm">{r.name}</bdi>}
              <p>{st("{n} people. Not used: {modules}", { n: r.people, modules })}</p>
            </li>
          ))} />
          {view.administrators.length > 0 && (
            <p className={`mt-3 ${NOTE}`}>{st("Administrators, who hold every right: {n} of {all} ({names}). Keep them few.", { n: view.administrators.length, all: view.staff, names: view.administrators.join(", ") })}</p>
          )}
        </div>
      )}
    </section>
  );
}
