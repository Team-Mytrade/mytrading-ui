import React, { useState } from "react";
import { MODULE_LABELS } from "../../access/access";
import { formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { ACCESS_STATUS, ACCESS_MODULES, BADGE, SupportAccess, px } from "../../platform/partnersApi";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, TD, TH } from "../Invoice/consolidation/consolidation";

const EMPTY_ROW = "px-3 py-8 text-center text-sm text-slate-400";
export const HOURS = [1, 4, 8, 24, 72, 168];

export const hoursLabel = (hours: number): string =>
  hours >= 24 && hours % 24 === 0 ? px(hours === 24 ? "1 day" : "{days} days", { days: hours / 24 }) : px(hours === 1 ? "1 hour" : "{hours} hours", { hours });
export const rightsLabel = (a: { modules: string[]; mayChange: boolean }): string =>
  `${px(a.mayChange ? "See and change" : "Only see")}: ${a.modules.map((m) => t(MODULE_LABELS[m as keyof typeof MODULE_LABELS] ?? m)).join(", ")}`;

export interface Rights {
  modules: string[];
  mayChange: boolean;
  hours: number;
}

/** What is asked for, or allowed: the modules, whether anything may be changed, and for how long. */
export function RightsFields({ id, value, onChange, modules = ACCESS_MODULES }: { id: string; value: Rights; onChange: (value: Rights) => void; modules?: string[] }) {
  const flip = (m: string) => onChange({ ...value, modules: value.modules.includes(m) ? value.modules.filter((x) => x !== m) : [...value.modules, m] });
  return (
    <>
      <fieldset>
        <legend className={LABEL}>{px("Modules")}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {modules.map((m) => (
            <label key={m} className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={value.modules.includes(m)} onChange={() => flip(m)} /> {t(MODULE_LABELS[m as keyof typeof MODULE_LABELS] ?? m)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor={`${id}-may`}>{px("What they may do")}</label>
          <select id={`${id}-may`} className={INPUT} value={value.mayChange ? "1" : ""} onChange={(e) => onChange({ ...value, mayChange: !!e.target.value })}>
            <option value="">{px("Only see")}</option>
            <option value="1">{px("See, add and edit")}</option>
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor={`${id}-hours`}>{px("For how long")}</label>
          <select id={`${id}-hours`} className={INPUT} value={value.hours} onChange={(e) => onChange({ ...value, hours: Number(e.target.value) })}>
            {[...new Set([...HOURS, value.hours])].sort((a, b) => a - b).map((h) => <option key={h} value={h}>{hoursLabel(h)}</option>)}
          </select>
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">{px("Never: users and rights, company settings, approving, deleting or exporting.")}</p>
    </>
  );
}

/** Support accesses, newest first; the older ones behind a button. company: also say whose. */
export function AccessTable({ rows, company, empty, actions }: {
  rows: SupportAccess[]; company?: boolean; empty: string; actions: (row: SupportAccess) => React.ReactNode;
}) {
  const [all, setAll] = useState(false);
  const live = rows.filter((r) => r.status === "PENDING" || r.status === "ACTIVE");
  const shown = all ? rows : [...live, ...rows.filter((r) => !live.includes(r)).slice(0, 3)];
  return (
    <>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]">
          <tr>{[...(company ? ["Company"] : []), "Person", "What for", "Rights", "Time", "Status"].map((h) => <th key={h} className={TH}>{px(h)}</th>)}<th className={TH} aria-label={px("Actions")} /></tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {shown.length === 0 ? <tr><td colSpan={company ? 7 : 6} className={EMPTY_ROW}>{px(empty)}</td></tr> : shown.map((r) => (
            <tr key={r.id}>
              {company && <td className={`${TD} font-semibold`}>{r.customerName}</td>}
              <td className={TD}>{r.personName}<span className="block text-xs text-slate-500">{formatDateTime(`${r.askedAt}Z`)}</span></td>
              <td className={TD}>{r.reason}{r.answer && <span className="block text-xs text-slate-500">{px("Answer")}: {r.answer}</span>}</td>
              <td className={TD}>{rightsLabel(r)}</td>
              <td className={TD}>
                {r.status === "ACTIVE" && r.endsAt ? px("until {date}", { date: formatDateTime(`${r.endsAt}Z`) }) : hoursLabel(r.hours)}
                {r.lastSeenAt && <span className="block text-xs text-slate-500">{px("Last there {date}", { date: formatDateTime(`${r.lastSeenAt}Z`) })}</span>}
              </td>
              <td className={TD}><span className={`${BADGE} ${ACCESS_STATUS[r.status].tone}`}>{px(ACCESS_STATUS[r.status].label)}</span></td>
              <td className={`${TD} text-end`}><span className="inline-flex gap-2">{actions(r)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!all && shown.length < rows.length && (
        <div className="p-3 text-center"><button type="button" className={SECONDARY_BUTTON} onClick={() => setAll(true)}>{px("Show all")}</button></div>
      )}
    </>
  );
}