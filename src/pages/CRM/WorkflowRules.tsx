import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import axios from "axios";
import { BoltIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import { useUserDirectory } from "../../access/useUserDirectory";
import { t } from "../../i18n/i18n";
import { CrmPicker } from "./crmPicker";
import { apiError, crmDateTime, fieldErrorOf } from "./crmShared";
import { DOCUMENT_TYPE_LABELS } from "./crmDocuments";
<<<<<<< Updated upstream
=======
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
>>>>>>> Stashed changes

// CRM → Workflow rules (backlog 8.6.1 / W1 + W2): when a lead, a deal or a document is added, changes, reaches a date or
// is left alone, and it meets the conditions, the rule does its actions. Every run is in the run log. CRM admins only.

const API = "/v1/api/crm/workflow";
const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";
const LINK = "text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400";

type Kind = "LEAD" | "DEAL" | "DOCUMENT";
type FieldType = "TEXT" | "NUMBER" | "DATE" | "CHOICE" | "PERSON";

interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  choices: string[];
  changes: boolean;
  settable: boolean;
  settableTo: string[];
}

interface Condition {
  field: string;
  op: string;
  value?: string | null;
}

interface Action {
  type: string;
  person?: string | null;
  personId?: string | null;
  personName?: string | null;
  byRules?: boolean | null;
  title?: string | null;
  text?: string | null;
  taskType?: string | null;
  priority?: string | null;
  dueIn?: number | null;
  dueUnit?: string | null;
  templateId?: number | null;
  templateName?: string | null;
  language?: string | null;
  field?: string | null;
  value?: string | null;
  to?: string[] | null;
  high?: boolean | null;
}

interface Rule {
  id: number;
  name: string;
  description: string | null;
  active: boolean;
  recordKind: Kind;
  triggerEvent: string;
  triggerField: string | null;
  triggerValue: string | null;
  triggerDays: number | null;
  oncePerRecord: boolean;
  conditions: Condition[];
  actions: Action[];
  runCount: number;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  changedByName: string | null;
}

interface Option {
  value: string;
  label: string;
}

interface Template {
  id: number;
  name: string;
  kind: string;
  languages: string[];
  records: string[];
}

interface Choices {
  fields: Record<Kind, FieldDef[]>;
  operators: Record<FieldType, string[]>;
  noValue: string[];
  leadSources: string[];
  territories: Option[];
  templates: Template[];
  templatesKnown: boolean;
  whatsApp: boolean;
  rights: Option[];
  taskTypes: string[];
  priorities: string[];
  maxRules: number;
}

interface Page {
  rules: Rule[];
  choices: Choices;
}

interface Outcome {
  action: string;
  result: "OK" | "SKIPPED" | "FAILED";
  detail?: string | null;
}

interface Run {
  id: number;
  ruleId: number;
  ruleName: string;
  recordKind: Kind;
  recordId: number;
  recordName: string | null;
  link: string | null;
  startedBy: string | null;
  status: "DONE" | "PARTLY" | "FAILED";
  outcomes: Outcome[];
  ranAt: string;
}

interface Runs {
  runs: Run[];
  total: number;
  page: number;
  size: number;
}

interface Tried {
  record: string;
  link: string | null;
  meets: boolean;
  conditions: { field: string; op: string; value: string | null; actual: string | null; holds: boolean }[];
  doneBefore: boolean;
  actions: string[];
  when: string | null;
}

interface Draft {
  id?: number;
  name: string;
  description: string;
  active: boolean;
  recordKind: Kind;
  triggerEvent: string;
  triggerField: string;
  triggerValue: string;
  // DATE: how many days, and whether before or after the date
  days: number;
  when: "BEFORE" | "ON" | "AFTER";
  oncePerRecord: boolean;
  conditions: Condition[];
  actions: Action[];
}

const KINDS: Kind[] = ["LEAD", "DEAL", "DOCUMENT"];
const KIND_LABEL: Record<Kind, string> = { LEAD: "Leads", DEAL: "Deals", DOCUMENT: "Documents" };
const KIND_ONE: Record<Kind, string> = { LEAD: "lead", DEAL: "deal", DOCUMENT: "document" };
const TRIGGERS: Record<string, string> = {
  CREATED: "It is added",
  CHANGED: "It changes",
  CREATED_OR_CHANGED: "It is added or changes",
  DATE: "A date comes",
  IDLE: "Nothing is done on it for some days",
};
const OPERATORS: Record<string, string> = {
  IS: "is",
  IS_NOT: "is not",
  IN: "is one of",
  NOT_IN: "is none of",
  CONTAINS: "contains",
  NOT_CONTAINS: "does not contain",
  EMPTY: "is empty",
  NOT_EMPTY: "is not empty",
  GT: "is more than",
  LT: "is less than",
  PAST: "is past",
  TODAY: "is today",
  FUTURE: "is ahead",
  WITHIN_DAYS: "is within the next days",
  OLDER_THAN_DAYS: "is more days ago than",
};
const ACTIONS: Record<string, string> = {
  ASSIGN: "Give it to someone",
  TASK: "Add a task",
  MESSAGE: "Send a message template",
  FIELD: "Set a field",
  ALERT: "Send a bell alert",
  WEBHOOK: "Tell the webhooks",
};
const STATUS_STYLE: Record<string, string> = {
  DONE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  PARTLY: "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200",
  FAILED: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  OK: "text-emerald-700 dark:text-emerald-300",
  SKIPPED: "text-gray-500",
};
const STATUS_LABEL: Record<string, string> = { DONE: "Done", PARTLY: "Partly done", FAILED: "Failed", OK: "Done", SKIPPED: "Skipped" };

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};
/** NEGOTIATION → "Negotiation". */
const nice = (value: string) => t(value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " "));
const valuesOf = (text?: string | null) => (text ?? "").split(/[\n,]/).map((v) => v.trim()).filter(Boolean);

const blankDraft = (): Draft => ({
  name: "", description: "", active: true, recordKind: "LEAD", triggerEvent: "CREATED", triggerField: "", triggerValue: "", days: 30, when: "BEFORE",
  oncePerRecord: false, conditions: [], actions: [{ type: "TASK", title: "", dueIn: 1, dueUnit: "DAYS" }],
});

const draftOf = (rule: Rule): Draft => {
  const days = rule.triggerDays ?? 0;
  return {
    id: rule.id, name: rule.name, description: rule.description ?? "", active: rule.active, recordKind: rule.recordKind, triggerEvent: rule.triggerEvent,
    triggerField: rule.triggerField ?? "", triggerValue: rule.triggerValue ?? "",
    days: rule.triggerEvent === "DATE" ? Math.abs(days) : days || 7, when: days < 0 ? "BEFORE" : days > 0 ? "AFTER" : "ON",
    oncePerRecord: rule.oncePerRecord, conditions: rule.conditions, actions: rule.actions,
  };
};

const bodyOf = (draft: Draft) => ({
  name: draft.name, description: draft.description, active: draft.active, recordKind: draft.recordKind, triggerEvent: draft.triggerEvent,
  triggerField: draft.triggerField || null, triggerValue: draft.triggerValue || null,
  triggerDays: draft.triggerEvent === "DATE" ? (draft.when === "ON" ? 0 : draft.when === "BEFORE" ? -draft.days : draft.days)
    : draft.triggerEvent === "IDLE" ? draft.days : null,
  oncePerRecord: draft.oncePerRecord, conditions: draft.conditions, actions: draft.actions,
});

/** The names and lists the rules use, from the page's choices and the company's users. */
function useLookups(choices: Choices) {
  const { users } = useUserDirectory();
  return useMemo(() => {
    const userName = (username?: string | null, fallback?: string | null) =>
      users.find((u) => u.username.toLowerCase() === (username ?? "").toLowerCase())?.fullName || fallback || username || "";
    const field = (kind: Kind, key?: string | null) => choices.fields[kind]?.find((f) => f.key === key);
    const fieldLabel = (kind: Kind, key?: string | null) => t(field(kind, key)?.label ?? key ?? "");
    /** The values a choice or person field can be, or none for one typed in. */
    const options = (f?: FieldDef): { id: string; name: string }[] | null => {
      if (!f) return null;
      if (f.type === "PERSON") return users.map((u) => ({ id: u.username, name: u.fullName || u.username }));
      if (f.type !== "CHOICE") return null;
      if (f.choices.length > 0) {
        return f.choices.map((c) => ({ id: c, name: f.key === "documentType" && DOCUMENT_TYPE_LABELS[c] ? t(DOCUMENT_TYPE_LABELS[c]) : nice(c) }));
      }
      if (f.key === "territory") return choices.territories.map((x) => ({ id: x.value, name: x.label }));
      return choices.leadSources.map((s) => ({ id: s, name: s }));
    };
    const shown = (f: FieldDef | undefined, value?: string | null) => {
      if (!value) return "";
      const list = options(f);
      return valuesOf(value).map((v) => list?.find((o) => o.id.toLowerCase() === v.toLowerCase())?.name ?? v).join(` ${t("or")} `);
    };
    const to = (entry: string) =>
      entry === "OWNER" ? t("the owner")
        : entry === "MANAGERS" ? t("the owner's team managers")
          : entry.startsWith("user:") ? userName(entry.slice(5))
            : entry.startsWith("right:") ? t(choices.rights.find((r) => r.value === entry.slice(6))?.label ?? entry.slice(6)) : entry;
    return { users, userName, field, fieldLabel, options, shown, to };
  }, [choices, users]);
}

type Lookups = ReturnType<typeof useLookups>;

/** "When a deal's Stage changes to Negotiation", "30 days before a document's Expiry date". */
const triggerText = (rule: { recordKind: Kind; triggerEvent: string; triggerField: string | null; triggerValue: string | null; triggerDays: number | null }, l: Lookups) => {
  const kind = t(KIND_ONE[rule.recordKind]);
  const f = l.field(rule.recordKind, rule.triggerField);
  const field = l.fieldLabel(rule.recordKind, rule.triggerField);
  const value = l.shown(f, rule.triggerValue);
  const days = rule.triggerDays ?? 0;
  switch (rule.triggerEvent) {
    case "CREATED":
      return t("When a {kind} is added", { kind });
    case "CHANGED":
    case "CREATED_OR_CHANGED": {
      const added = rule.triggerEvent === "CREATED_OR_CHANGED";
      if (!rule.triggerField) return t(added ? "When a {kind} is added or changed" : "When a {kind} is changed", { kind });
      if (!value) return t(added ? "When a {kind} is added, or its {field} changes" : "When a {kind}'s {field} changes", { kind, field });
      return t(added ? "When a {kind} is added, or its {field} changes to {value}" : "When a {kind}'s {field} changes to {value}", { kind, field, value });
    }
    case "DATE":
      return days === 0 ? t("On a {kind}'s {field}", { kind, field })
        : t(days < 0 ? "{days} days before a {kind}'s {field}" : "{days} days after a {kind}'s {field}", { days: Math.abs(days), kind, field });
    case "IDLE":
      return t("When nothing has been done on a {kind} for {days} days", { kind, days });
    default:
      return rule.triggerEvent;
  }
};

const conditionText = (kind: Kind, c: Condition, l: Lookups) => {
  const f = l.field(kind, c.field);
  const value = c.op === "WITHIN_DAYS" || c.op === "OLDER_THAN_DAYS" ? t("{days} days", { days: c.value ?? "" }) : l.shown(f, c.value);
  return `${l.fieldLabel(kind, c.field)} ${t(OPERATORS[c.op] ?? c.op)}${value ? ` ${value}` : ""}`;
};

const actionText = (kind: Kind, a: Action, l: Lookups) => {
  switch (a.type) {
    case "ASSIGN":
      return a.byRules ? t("Give it out by the lead assignment rules") : t("Give it to {name}", { name: l.userName(a.person, a.personName) });
    case "TASK":
      return t('Task "{title}" for {who}, due in {n} {unit}', {
        title: a.title ?? "", who: a.person ? l.userName(a.person, a.personName) : t("the owner"), n: a.dueIn ?? 0,
        unit: t(a.dueUnit === "HOURS" ? "hours" : "days"),
      });
    case "MESSAGE":
      return t('Send template "{name}"', { name: a.templateName ?? "?" });
    case "FIELD":
      return a.field === "expectedCloseDate"
        ? t("Set {field} to {n} days from the day it runs", { field: l.fieldLabel(kind, a.field), n: a.value ?? "" })
        : t("Set {field} to {value}", { field: l.fieldLabel(kind, a.field), value: l.shown(l.field(kind, a.field), a.value) || (a.value ?? "") });
    case "ALERT":
      return t('Bell alert "{title}" to {to}', { title: a.title || t("the rule's name"), to: (a.to ?? []).map(l.to).join(", ") });
    case "WEBHOOK":
      return t("Send it to the webhooks that listen to crm.workflow");
    default:
      return a.type;
  }
};

/** A value for a field: a list to choose from, several to tick, or one typed in. */
function ValueInput({ f, op, value, onChange, l }: { f?: FieldDef; op: string; value: string; onChange: (v: string) => void; l: Lookups }) {
  const options = l.options(f);
  if (op === "WITHIN_DAYS" || op === "OLDER_THAN_DAYS") {
    return <input type="number" min={0} max={3650} className={`${INPUT} w-28`} value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("Days")} />;
  }
  if (options && (op === "IN" || op === "NOT_IN")) {
    return (
      <div className="min-w-[14rem] flex-1">
        <CrmPicker label="Values" options={options} picked={valuesOf(value)} onChange={(next) => onChange(next.join("\n"))} />
      </div>
    );
  }
  if (options) {
    return (
      <select className={`${INPUT} min-w-[10rem]`} value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("Value")}>
        <option value="">{t("Choose…")}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    );
  }
  return (
    <input type={f?.type === "NUMBER" ? "number" : "text"} className={`${INPUT} min-w-[10rem] flex-1`} value={value} maxLength={200}
      onChange={(e) => onChange(e.target.value)} aria-label={t("Value")} />
  );
}

function ConditionRow({ kind, c, choices, l, onChange, onRemove }: {
  kind: Kind; c: Condition; choices: Choices; l: Lookups; onChange: (c: Condition) => void; onRemove: () => void;
}) {
  const f = l.field(kind, c.field);
  const ops = f ? choices.operators[f.type] ?? [] : [];
  return (
    <div className="flex flex-wrap items-start gap-2" data-condition>
      <select className={`${INPUT} min-w-[10rem]`} value={c.field} aria-label={t("Field")}
        onChange={(e) => {
          const next = l.field(kind, e.target.value);
          onChange({ field: e.target.value, op: next ? choices.operators[next.type][0] : "", value: "" });
        }}>
        {choices.fields[kind].map((x) => <option key={x.key} value={x.key}>{t(x.label)}</option>)}
      </select>
      <select className={`${INPUT} min-w-[9rem]`} value={c.op} aria-label={t("Comparison")} onChange={(e) => onChange({ ...c, op: e.target.value, value: "" })}>
        {ops.map((op) => <option key={op} value={op}>{t(OPERATORS[op] ?? op)}</option>)}
      </select>
      {!choices.noValue.includes(c.op) && <ValueInput f={f} op={c.op} value={c.value ?? ""} l={l} onChange={(value) => onChange({ ...c, value })} />}
      <button type="button" onClick={onRemove} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-rose-600 dark:hover:bg-white/10" aria-label={t("Remove")}>
        <XMarkIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

/** ${name} and the like: what a title or text can take from the record. */
function Placeholders({ kind, choices }: { kind: Kind; choices: Choices }) {
  const keys = ["record", "owner", "rule", ...choices.fields[kind].filter((f) => f.type !== "PERSON").map((f) => f.key)];
  return (
    <p className="mt-1 text-xs text-slate-500">
      {t("Put in the record's values with")}{" "}
      {keys.map((k) => <code key={k} className="me-1 rounded bg-slate-100 px-1 dark:bg-white/10" dir="ltr">{"${" + k + "}"}</code>)}
    </p>
  );
}

function PersonSelect({ value, onChange, l, blank }: { value?: string | null; onChange: (username: string) => void; l: Lookups; blank: string }) {
  return (
    <select className={`${INPUT} w-full`} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t(blank)}</option>
      {value && !l.users.some((u) => u.username === value) && <option value={value}>{l.userName(value)}</option>}
      {l.users.map((u) => <option key={u.username} value={u.username}>{u.fullName || u.username}</option>)}
    </select>
  );
}

function ActionEditor({ kind, a, choices, l, onChange, onRemove }: {
  kind: Kind; a: Action; choices: Choices; l: Lookups; onChange: (a: Action) => void; onRemove: () => void;
}) {
  const templates = choices.templates.filter((x) => kind === "DOCUMENT" || x.records.includes(kind));
  const template = choices.templates.find((x) => x.id === a.templateId);
  const settable = choices.fields[kind].filter((f) => f.settable);
  const setField = settable.find((f) => f.key === a.field);
  const to = a.to ?? [];
  const toggle = (entry: string, on: boolean) => onChange({ ...a, to: on ? [...to, entry] : to.filter((x) => x !== entry) });
  return (
    <div className="space-y-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700" data-action={a.type}>
      <div className="flex items-center justify-between gap-2">
        <select className={`${INPUT} min-w-[12rem]`} value={a.type} aria-label={t("Action")}
          onChange={(e) => onChange(e.target.value === "TASK" ? { type: "TASK", title: "", dueIn: 1, dueUnit: "DAYS" }
            : e.target.value === "ALERT" ? { type: "ALERT", title: "", to: ["OWNER"] } : { type: e.target.value })}>
          {Object.entries(ACTIONS).filter(([type]) => kind !== "DOCUMENT" || type !== "ASSIGN").map(([type, label]) => <option key={type} value={type}>{t(label)}</option>)}
        </select>
        <button type="button" onClick={onRemove} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-rose-600 dark:hover:bg-white/10" aria-label={t("Remove")}>
          <XMarkIcon className="h-4 w-4" />
        </button>
      </div>

      {a.type === "ASSIGN" && (
        <div className="space-y-2">
          {kind === "LEAD" && (
            <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={!!a.byRules}
                onChange={(e) => onChange({ ...a, byRules: e.target.checked || null, person: null })} />
              {t("By the lead assignment rules (only a lead without an owner)")}
            </label>
          )}
          {!a.byRules && <PersonSelect value={a.person} l={l} blank="Choose who gets it" onChange={(person) => onChange({ ...a, person, personId: null, personName: null })} />}
        </div>
      )}

      {a.type === "TASK" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className={LABEL}>{t("Task title")} *</span>
            <input className={`${INPUT} w-full`} maxLength={255} value={a.title ?? ""} onChange={(e) => onChange({ ...a, title: e.target.value })} placeholder={t("e.g. Call ${name}")} />
            <Placeholders kind={kind} choices={choices} />
          </label>
          <label className="block sm:col-span-2">
            <span className={LABEL}>{t("Notes")}</span>
            <textarea className={`${INPUT} h-16 w-full py-2`} maxLength={2000} value={a.text ?? ""} onChange={(e) => onChange({ ...a, text: e.target.value })} />
          </label>
          <label className="block">
            <span className={LABEL}>{t("Type")}</span>
            <select className={`${INPUT} w-full`} value={a.taskType ?? "TASK"} onChange={(e) => onChange({ ...a, taskType: e.target.value })}>
              {choices.taskTypes.map((x) => <option key={x} value={x}>{nice(x)}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>{t("Priority")}</span>
            <select className={`${INPUT} w-full`} value={a.priority ?? "MEDIUM"} onChange={(e) => onChange({ ...a, priority: e.target.value })}>
              {choices.priorities.map((x) => <option key={x} value={x}>{nice(x)}</option>)}
            </select>
          </label>
          <div>
            <span className={LABEL}>{t("Due in")}</span>
            <div className="flex gap-2">
              <input type="number" min={0} max={a.dueUnit === "HOURS" ? 720 : 365} className={`${INPUT} w-24`} value={a.dueIn ?? 0}
                onChange={(e) => onChange({ ...a, dueIn: Number(e.target.value) })} aria-label={t("Due in")} />
              <select className={`${INPUT} flex-1`} value={a.dueUnit ?? "DAYS"} onChange={(e) => onChange({ ...a, dueUnit: e.target.value })} aria-label={t("Unit")}>
                <option value="DAYS">{t("days (at 9:00)")}</option>
                <option value="HOURS">{t("hours")}</option>
              </select>
            </div>
          </div>
          <label className="block">
            <span className={LABEL}>{t("Task for")}</span>
            <PersonSelect value={a.person} l={l} blank="The owner" onChange={(person) => onChange({ ...a, person: person || null, personId: null, personName: null })} />
          </label>
        </div>
      )}

      {a.type === "MESSAGE" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={LABEL}>{t("Template")} *</span>
            <select className={`${INPUT} w-full`} value={a.templateId ?? ""}
              onChange={(e) => {
                const picked = choices.templates.find((x) => x.id === Number(e.target.value));
                onChange({ ...a, templateId: picked?.id ?? null, templateName: picked?.name ?? null, language: null });
              }}>
              <option value="">{t("Choose…")}</option>
              {a.templateId && !templates.some((x) => x.id === a.templateId) && <option value={a.templateId}>{a.templateName ?? a.templateId}</option>}
              {templates.map((x) => <option key={x.id} value={x.id}>{x.name} ({t(x.kind === "EMAIL" ? "Email" : "WhatsApp")})</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>{t("Language")}</span>
            <select className={`${INPUT} w-full`} value={a.language ?? ""} onChange={(e) => onChange({ ...a, language: e.target.value || null })}>
              <option value="">{t("Each customer's own, else the company's")}</option>
              {(template?.languages ?? []).map((x) => <option key={x} value={x}>{x.toUpperCase()}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500 sm:col-span-2">
            {!choices.templatesKnown ? t("The templates could not be read just now.")
              : templates.length === 0 ? t("No email or approved WhatsApp template is for this kind of record yet. Add one in Message templates.")
                : t("It goes to the first person on the record with an email address (or a mobile, for WhatsApp), only when every field it uses is known, and never to someone who said no.")}
            {template?.kind === "WHATSAPP" && !choices.whatsApp && <span className="block text-amber-700">{t("The company's WhatsApp number isn't connected: the message is skipped until it is.")}</span>}
          </p>
        </div>
      )}

      {a.type === "FIELD" && (
        <div className="flex flex-wrap gap-2">
          <select className={`${INPUT} min-w-[12rem]`} value={a.field ?? ""} aria-label={t("Field")} onChange={(e) => onChange({ ...a, field: e.target.value, value: "" })}>
            <option value="">{t("Choose…")}</option>
            {settable.map((f) => <option key={f.key} value={f.key}>{t(f.label)}</option>)}
          </select>
          {setField && (setField.settableTo.length > 0 ? (
            <select className={`${INPUT} min-w-[10rem]`} value={a.value ?? ""} aria-label={t("Value")} onChange={(e) => onChange({ ...a, value: e.target.value })}>
              <option value="">{t("Choose…")}</option>
              {setField.settableTo.map((x) => <option key={x} value={x}>{nice(x)}</option>)}
            </select>
          ) : (
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
              <input type="number" min={0} max={setField.type === "DATE" ? 365 : 100} className={`${INPUT} w-24`} value={a.value ?? ""}
                onChange={(e) => onChange({ ...a, value: e.target.value })} aria-label={t("Value")} />
              {setField.type === "DATE" ? t("days from the day it runs") : "%"}
            </label>
          ))}
        </div>
      )}

      {a.type === "ALERT" && (
        <div className="space-y-3">
          <label className="block">
            <span className={LABEL}>{t("Title")}</span>
            <input className={`${INPUT} w-full`} maxLength={200} value={a.title ?? ""} onChange={(e) => onChange({ ...a, title: e.target.value })} placeholder={t("e.g. ${name} is qualified")} />
          </label>
          <label className="block">
            <span className={LABEL}>{t("Message")}</span>
            <textarea className={`${INPUT} h-16 w-full py-2`} maxLength={1000} value={a.text ?? ""} onChange={(e) => onChange({ ...a, text: e.target.value })} />
            <Placeholders kind={kind} choices={choices} />
          </label>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {[["OWNER", "The owner"], ["MANAGERS", "The owner's team managers"]].map(([entry, label]) => (
              <label key={entry} className="inline-flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={to.includes(entry)} onChange={(e) => toggle(entry, e.target.checked)} />
                {t(label)}
              </label>
            ))}
            <label className="inline-flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={!!a.high} onChange={(e) => onChange({ ...a, high: e.target.checked || null })} />
              {t("High priority")}
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CrmPicker label="People" options={l.users.map((u) => ({ id: `user:${u.username}`, name: u.fullName || u.username }))}
              picked={to.filter((x) => x.startsWith("user:"))} onChange={(next) => onChange({ ...a, to: [...to.filter((x) => !x.startsWith("user:")), ...next] })} />
            <CrmPicker label="Everyone who is" options={choices.rights.map((r) => ({ id: `right:${r.value}`, name: t(r.label) }))}
              picked={to.filter((x) => x.startsWith("right:"))} onChange={(next) => onChange({ ...a, to: [...to.filter((x) => !x.startsWith("right:")), ...next] })} />
          </div>
        </div>
      )}

      {a.type === "WEBHOOK" && (
        <p className="text-xs text-slate-500">
          {t("The company's webhooks that listen to crm.workflow get the record and the rule's name, signed and retried like the others.")}{" "}
          <Link to="/webhooks" className={LINK}>{t("Webhooks")}</Link>
        </p>
      )}
    </div>
  );
}

/** Whether a record meets the rule as it is in the editor, and what the rule would do; nothing is done. */
function TryRule({ draft }: { draft: Draft }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ id: number; name: string }[]>([]);
  const [recordId, setRecordId] = useState<number | null>(null);
  const [tried, setTried] = useState<Tried | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setTried(null);
  }, [draft]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      axios.get<{ id: number; name: string }[]>(`${API}/records`, { params: { recordKind: draft.recordKind, q: text } })
        .then((res) => {
          setFound(res.data);
          setRecordId((id) => (res.data.some((r) => r.id === id) ? id : res.data[0]?.id ?? null));
        })
        .catch(() => setFound([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, draft.recordKind]);
  const run = async () => {
    if (!recordId) return;
    try {
      setBusy(true);
      const { data } = await axios.post<Tried>(`${API}/try`, { ruleId: draft.id ?? null, rule: bodyOf(draft), recordId });
      setTried(data);
    } catch (err) {
      ToasterService.error(t(messageOf(err, "The rule could not be tried")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-2 rounded-lg bg-slate-50 p-3 dark:bg-white/5" data-try>
      <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t("Try it on a record")}</h4>
      <p className="text-xs text-slate-500">{t("See whether a record meets the conditions now and what the rule would do. Nothing is done.")}</p>
      <div className="flex flex-wrap gap-2">
        <input className={`${INPUT} min-w-[10rem] flex-1`} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Search")} aria-label={t("Search")} />
        <select className={`${INPUT} min-w-[12rem] flex-1`} value={recordId ?? ""} onChange={(e) => setRecordId(e.target.value ? Number(e.target.value) : null)} aria-label={t("Record to try")}>
          {found.length === 0 && <option value="">{t("Nothing found")}</option>}
          {found.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <button type="button" onClick={run} disabled={busy || !recordId || draft.actions.length === 0} className={SECONDARY}>{t("Try")}</button>
      </div>
      {tried && (
        <div className="space-y-1 text-sm text-gray-800 dark:text-gray-200" role="status" data-tried>
          <p className={`font-semibold ${tried.meets && !tried.doneBefore ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
            {tried.doneBefore ? t("It meets the rule, but the rule did it on this record already (once only).")
              : tried.meets ? t("{record} meets the conditions.", { record: tried.record }) : t("{record} does not meet the conditions.", { record: tried.record })}
          </p>
          {tried.conditions.length > 0 && (
            <ul className="space-y-0.5 text-xs">
              {tried.conditions.map((c, i) => (
                <li key={i} className={c.holds ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}>
                  {c.holds ? "✓" : "✗"} {t(c.field)} {t(OPERATORS[c.op] ?? c.op)} {c.value ? valuesOf(c.value).join(` ${t("or")} `) : ""}
                  <span className="text-gray-500"> — {t("it has")}: {c.actual ?? t("nothing")}</span>
                </li>
              ))}
            </ul>
          )}
          {tried.when && <p className="text-xs text-gray-600 dark:text-gray-400">{t(tried.when)}</p>}
          {tried.meets && <p className="text-xs text-gray-600 dark:text-gray-400">{t("It would do")}: {tried.actions.join("; ")}</p>}
        </div>
      )}
    </section>
  );
}

function RuleEditor({ draft, choices, saving, onChange, onCancel, onSave }: {
  draft: Draft; choices: Choices; saving: boolean; onChange: (draft: Draft) => void; onCancel: () => void; onSave: () => void;
}) {
  const l = useLookups(choices);
  const kind = draft.recordKind;
  const fields = choices.fields[kind];
  const triggerFields = draft.triggerEvent === "DATE" ? fields.filter((f) => f.type === "DATE") : fields.filter((f) => f.changes);
  const triggerField = l.field(kind, draft.triggerField);
  const events = Object.keys(TRIGGERS).filter((e) => kind !== "DOCUMENT" || e === "DATE");
  const onSaveEvent = ["CHANGED", "CREATED_OR_CHANGED"].includes(draft.triggerEvent);
  const ready = draft.name.trim() && draft.actions.length > 0 && (draft.triggerEvent !== "DATE" || draft.triggerField)
    && (!["DATE", "IDLE"].includes(draft.triggerEvent) || (Number.isInteger(draft.days) && draft.days >= (draft.triggerEvent === "IDLE" ? 1 : 0) && draft.days <= 365));
  const setKind = (next: Kind) => onChange({
    ...draft, recordKind: next, triggerEvent: next === "DOCUMENT" ? "DATE" : draft.triggerEvent === "DATE" ? "CREATED" : draft.triggerEvent,
    triggerField: next === "DOCUMENT" ? "expiryDate" : "", triggerValue: "", conditions: [],
    actions: draft.actions.filter((a) => a.type !== "FIELD" && !(next === "DOCUMENT" && a.type === "ASSIGN") && !(next !== "LEAD" && a.byRules)),
  });
  const setEvent = (event: string) => onChange({
    ...draft, triggerEvent: event, triggerValue: "",
    triggerField: event === "DATE" ? fields.find((f) => f.type === "DATE" && f.key !== "createdDate")?.key ?? "" : "",
    days: event === "IDLE" ? 7 : draft.days,
  });

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="workflow-rule-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="workflow-rule-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{t(draft.id ? "Edit rule" : "New rule")}</h3>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={LABEL}>{t("Rule name")} *</span>
              <input className={`${INPUT} w-full`} maxLength={100} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder={t("e.g. Welcome call for new leads")} />
            </label>
            <label className="block">
              <span className={LABEL}>{t("Works on")}</span>
              <select className={`${INPUT} w-full`} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                {KINDS.map((k) => <option key={k} value={k}>{t(KIND_LABEL[k])}</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className={LABEL}>{t("Description")}</span>
              <input className={`${INPUT} w-full`} maxLength={500} value={draft.description} onChange={(e) => onChange({ ...draft, description: e.target.value })} />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-900 dark:text-white">{t("Starts when")}</legend>
            <div className="flex flex-wrap items-start gap-2">
              <select className={`${INPUT} min-w-[14rem]`} value={draft.triggerEvent} onChange={(e) => setEvent(e.target.value)} aria-label={t("Starts when")}>
                {events.map((e) => <option key={e} value={e}>{t(TRIGGERS[e])}</option>)}
              </select>
              {onSaveEvent && (
                <select className={`${INPUT} min-w-[12rem]`} value={draft.triggerField} onChange={(e) => onChange({ ...draft, triggerField: e.target.value, triggerValue: "" })} aria-label={t("Field")}>
                  <option value="">{t("Any field")}</option>
                  {triggerFields.map((f) => <option key={f.key} value={f.key}>{t(f.label)}</option>)}
                </select>
              )}
              {onSaveEvent && triggerField && triggerField.type !== "DATE" && (
                <>
                  <span className="self-center text-sm text-gray-600 dark:text-gray-300">{t("changes to")}</span>
                  <ValueInput f={triggerField} op="IS" value={draft.triggerValue} l={l} onChange={(triggerValue) => onChange({ ...draft, triggerValue })} />
                </>
              )}
              {draft.triggerEvent === "DATE" && (
                <>
                  {draft.when !== "ON" && (
                    <input type="number" min={1} max={365} className={`${INPUT} w-20`} value={draft.days} onChange={(e) => onChange({ ...draft, days: Number(e.target.value) })} aria-label={t("Days")} />
                  )}
                  <select className={`${INPUT} min-w-[9rem]`} value={draft.when} onChange={(e) => onChange({ ...draft, when: e.target.value as Draft["when"], days: e.target.value === "ON" ? 0 : draft.days || 30 })} aria-label={t("Before or after")}>
                    <option value="BEFORE">{t("days before")}</option>
                    <option value="ON">{t("on the day of")}</option>
                    <option value="AFTER">{t("days after")}</option>
                  </select>
                  <select className={`${INPUT} min-w-[12rem]`} value={draft.triggerField} onChange={(e) => onChange({ ...draft, triggerField: e.target.value })} aria-label={t("Date")}>
                    <option value="">{t("Choose…")}</option>
                    {triggerFields.map((f) => <option key={f.key} value={f.key}>{t(f.label)}</option>)}
                  </select>
                </>
              )}
              {draft.triggerEvent === "IDLE" && (
                <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                  <input type="number" min={1} max={365} className={`${INPUT} w-20`} value={draft.days} onChange={(e) => onChange({ ...draft, days: Number(e.target.value) })} aria-label={t("Days")} />
                  {t("days")}
                </label>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {draft.triggerEvent === "DATE" ? t("Checked every hour from 8 in the morning. Dates that passed before the rule was switched on are left alone.")
                : draft.triggerEvent === "IDLE" ? t("Open leads, or active deals, with no change, task, interaction or note for that long, and no task planned ahead. Once for each such stretch.")
                  : t("Changes made by workflow rules and records brought in by Data Import start no rule.")}
            </p>
            <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={draft.oncePerRecord} onChange={(e) => onChange({ ...draft, oncePerRecord: e.target.checked })} />
              {t("Only once for each record")}
            </label>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-900 dark:text-white">{t("Only if")}</legend>
            {draft.conditions.length === 0 && <p className="text-xs text-slate-500">{t("No conditions: every record it starts on.")}</p>}
            {draft.conditions.map((c, i) => (
              <ConditionRow key={i} kind={kind} c={c} choices={choices} l={l}
                onChange={(next) => onChange({ ...draft, conditions: draft.conditions.map((x, j) => (j === i ? next : x)) })}
                onRemove={() => onChange({ ...draft, conditions: draft.conditions.filter((_, j) => j !== i) })} />
            ))}
            {draft.conditions.length < 10 && (
              <button type="button" className={LINK}
                onClick={() => onChange({ ...draft, conditions: [...draft.conditions, { field: fields[0].key, op: choices.operators[fields[0].type][0], value: "" }] })}>
                + {t("Add condition")}
              </button>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-900 dark:text-white">{t("Then")}</legend>
            {draft.actions.map((a, i) => (
              <ActionEditor key={i} kind={kind} a={a} choices={choices} l={l}
                onChange={(next) => onChange({ ...draft, actions: draft.actions.map((x, j) => (j === i ? next : x)) })}
                onRemove={() => onChange({ ...draft, actions: draft.actions.filter((_, j) => j !== i) })} />
            ))}
            {draft.actions.length < 10 && (
              <button type="button" className={LINK} onClick={() => onChange({ ...draft, actions: [...draft.actions, { type: "ALERT", title: "", to: ["OWNER"] }] })}>
                + {t("Add action")}
              </button>
            )}
            <p className="text-xs text-slate-500">{t("The actions are done in turn. One that fails stops no other; the run log says what each did.")}</p>
          </fieldset>

          <TryRule draft={draft} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4 dark:border-gray-800">
          <label className="inline-flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
            <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={draft.active} onChange={(e) => onChange({ ...draft, active: e.target.checked })} />
            {t("In use")}
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} disabled={saving} className={SECONDARY}>{t("Cancel")}</button>
            <button type="button" onClick={onSave} disabled={saving || !ready} className={PRIMARY}>{saving ? t("Saving…") : t("Save")}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function RunLog({ rules, ruleId, onRule }: { rules: Rule[]; ruleId: number | null; onRule: (id: number | null) => void }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [runs, setRuns] = useState<Runs | null | "failed">(null);
  const [again, setAgain] = useState(0);
  useEffect(() => setPage(0), [ruleId, status]);
  useEffect(() => {
    setRuns(null);
    axios.get<Runs>(`${API}/runs`, { params: { ruleId: ruleId ?? undefined, status: status || undefined, page, size: 20 } })
      .then((res) => setRuns(res.data)).catch(() => setRuns("failed"));
  }, [ruleId, status, page, again]);
  const pages = runs && runs !== "failed" ? Math.max(1, Math.ceil(runs.total / runs.size)) : 1;
  return (
    <section className={CARD} data-run-log>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className={LABEL}>{t("Rule")}</span>
          <select className={`${INPUT} min-w-[14rem]`} value={ruleId ?? ""} onChange={(e) => onRule(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t("All rules")}</option>
            {rules.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{t("Result")}</span>
          <select className={`${INPUT} min-w-[10rem]`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t("All")}</option>
            {["DONE", "PARTLY", "FAILED"].map((s) => <option key={s} value={s}>{t(STATUS_LABEL[s])}</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500">{t("Runs are kept for 90 days. A record that didn't meet the conditions isn't listed.")}</p>
      </div>
      {runs === null ? (
        <p className="mt-4 text-sm text-gray-400">{t("Loading…")}</p>
      ) : runs === "failed" ? (
        <LoadProblem message="The run log could not be loaded." onRetry={() => setAgain((n) => n + 1)} />
      ) : runs.runs.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">{t("No runs yet.")}</p>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-start text-xs font-semibold text-gray-500 dark:border-gray-700">
                  <th className="px-2 py-2 text-start">{t("When")}</th>
                  <th className="px-2 py-2 text-start">{t("Rule")}</th>
                  <th className="px-2 py-2 text-start">{t("Ran on")}</th>
                  <th className="px-2 py-2 text-start">{t("Started by")}</th>
                  <th className="px-2 py-2 text-start">{t("Result")}</th>
                  <th className="px-2 py-2 text-start">{t("What it did")}</th>
                </tr>
              </thead>
              <tbody>
                {runs.runs.map((run) => (
                  <tr key={run.id} className="border-b border-gray-100 align-top dark:border-gray-800" data-run={run.id}>
                    <td className="whitespace-nowrap px-2 py-2 text-gray-600 dark:text-gray-300">{crmDateTime(run.ranAt)}</td>
                    <td className="px-2 py-2 text-gray-800 dark:text-gray-200"><bdi>{run.ruleName}</bdi></td>
                    <td className="px-2 py-2">
                      <span className="block text-xs text-gray-500">{t(KIND_ONE[run.recordKind])}</span>
                      {run.link ? <Link to={run.link} className="text-cyan-700 hover:underline dark:text-cyan-400"><bdi>{run.recordName}</bdi></Link> : <bdi>{run.recordName}</bdi>}
                    </td>
                    <td className="px-2 py-2 text-gray-600 dark:text-gray-300">{run.startedBy}</td>
                    <td className="px-2 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[run.status]}`}>{t(STATUS_LABEL[run.status])}</span></td>
                    <td className="px-2 py-2">
                      <ul className="space-y-0.5 text-xs">
                        {run.outcomes.map((o, i) => (
                          <li key={i}>
                            <span className={`font-semibold ${STATUS_STYLE[o.result] ?? ""}`}>{t(STATUS_LABEL[o.result] ?? o.result)}</span>{" "}
                            <span className="text-gray-700 dark:text-gray-300">{o.action}</span>
                            {o.detail && <span className="text-gray-500"> — {o.detail}</span>}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
            <span>{t("{n} runs", { n: runs.total })}</span>
            <div className="flex items-center gap-2">
              <button type="button" className={SECONDARY} disabled={page === 0} onClick={() => setPage(page - 1)}>{t("Previous")}</button>
              <span>{page + 1} / {pages}</span>
              <button type="button" className={SECONDARY} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>{t("Next")}</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function RuleCard({ rule, choices, saving, onSwitch, onEdit, onDelete, onLog }: {
  rule: Rule; choices: Choices; saving: boolean; onSwitch: (on: boolean) => void; onEdit: () => void; onDelete: () => void; onLog: () => void;
}) {
  const l = useLookups(choices);
  return (
    <li className={`${CARD} ${rule.active ? "" : "opacity-60"}`} data-rule={rule.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white"><bdi>{rule.name}</bdi></h2>
          {rule.description && <p className="text-sm text-gray-500 dark:text-gray-400">{rule.description}</p>}
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-200">
          <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={rule.active} disabled={saving} onChange={(e) => onSwitch(e.target.checked)} />
          {t("In use")}
        </label>
      </div>
      <dl className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
        <div className="flex gap-2">
          <dt className="w-24 shrink-0 text-xs font-semibold text-gray-500">{t("Starts when")}</dt>
          <dd className="min-w-0 break-words">{triggerText(rule, l)}{rule.oncePerRecord ? ` (${t("once for each record")})` : ""}</dd>
        </div>
        {rule.conditions.length > 0 && (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-xs font-semibold text-gray-500">{t("Only if")}</dt>
            <dd className="min-w-0 break-words">{rule.conditions.map((c) => conditionText(rule.recordKind, c, l)).join(` ${t("and")} `)}</dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="w-24 shrink-0 text-xs font-semibold text-gray-500">{t("Then")}</dt>
          <dd className="min-w-0 break-words">
            <ol className="list-decimal space-y-0.5 ps-4">{rule.actions.map((a, i) => <li key={i}>{actionText(rule.recordKind, a, l)}</li>)}</ol>
          </dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-500">
          {rule.runCount === 0 ? t("Not run yet")
            : t("Ran {n} times, last on {when}", { n: rule.runCount, when: crmDateTime(rule.lastRunAt) })}
          {rule.lastRunStatus && rule.lastRunStatus !== "DONE" && (
            <span className={`ms-2 rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLE[rule.lastRunStatus]}`}>{t(STATUS_LABEL[rule.lastRunStatus])}</span>
          )}
          {rule.changedByName && <span className="ms-2">· {t("Changed by {name}", { name: rule.changedByName })}</span>}
        </p>
        <div className="flex gap-3 text-xs font-semibold">
          <button type="button" className="text-cyan-700 hover:underline" onClick={onLog}>{t("Run log")}</button>
          <button type="button" className="text-cyan-700 hover:underline" onClick={onEdit}>{t("Edit")}</button>
          <button type="button" className="text-red-700 hover:underline" onClick={onDelete}>{t("Delete")}</button>
        </div>
      </div>
    </li>
  );
}

export default function WorkflowRules() {
  const [page, setPage] = useState<Page | null | "failed">(null);
  const [tab, setTab] = useState<"rules" | "log">("rules");
  const [logRule, setLogRule] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Rule | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    axios.get<Page>(API).then((res) => setPage(res.data)).catch(() => setPage("failed"));
  }, []);
  useEffect(load, [load]);

  const replace = (rule: Rule) => setPage((p) => (p && p !== "failed" ? { ...p, rules: p.rules.some((r) => r.id === rule.id) ? p.rules.map((r) => (r.id === rule.id ? rule : r)) : [...p.rules, rule] } : p));
  const save = async () => {
    if (!draft) return;
    try {
      setSaving(true);
      const body = bodyOf(draft);
      const { data } = draft.id ? await axios.put<Rule>(`${API}/rules/${draft.id}`, body) : await axios.post<Rule>(`${API}/rules`, body);
      replace(data);
      setDraft(null);
      ToasterService.success(t("Rule saved"));
    } catch (err) {
      ToasterService.error(t(messageOf(err, "The rule could not be saved")));
    } finally {
      setSaving(false);
    }
  };
  const switchRule = async (rule: Rule, active: boolean) => {
    try {
      setSaving(true);
      const { data } = await axios.put<Rule>(`${API}/rules/${rule.id}/active`, { active });
      replace(data);
    } catch (err) {
      ToasterService.error(t(messageOf(err, "The rule could not be saved")));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    const rule = deleting;
    setDeleting(null);
    if (!rule) return;
    try {
      await axios.delete(`${API}/rules/${rule.id}`);
      setPage((p) => (p && p !== "failed" ? { ...p, rules: p.rules.filter((r) => r.id !== rule.id) } : p));
      ToasterService.success(t("Rule deleted"));
    } catch (err) {
      ToasterService.error(t(messageOf(err, "The rule could not be deleted")));
    }
  };

  return (
    <>
      <PageMeta title={t("Workflow rules")} description="What the CRM does by itself" />
      <PageBreadcrumb pageTitle="Workflow rules" />
      <div className="w-full space-y-4 px-3 py-4">
        {page === null ? (
          <p className="text-sm text-gray-400">{t("Loading…")}</p>
        ) : page === "failed" ? (
          <LoadProblem message="The rules could not be loaded." onRetry={load} size="page" card />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/5" role="tablist">
                {([["rules", "Rules"], ["log", "Run log"]] as const).map(([key, label]) => (
                  <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === key ? "bg-white text-cyan-700 shadow-sm dark:bg-gray-900 dark:text-cyan-300" : "text-gray-600 dark:text-gray-300"}`}>
                    {t(label)}
                  </button>
                ))}
              </div>
              {tab === "rules" && (
                <button type="button" disabled={page.rules.length >= page.choices.maxRules} onClick={() => setDraft(blankDraft())}
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-50">
                  <PlusIcon className="h-4 w-4" /> {t("Add rule")}
                </button>
              )}
            </div>

            {tab === "rules" ? (
              <>
                <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
                  {t("A rule watches leads, deals or documents. When one is added, changes, reaches a date or is left alone, and meets the conditions, the rule gives it to someone, adds a task, sends a template, sets a field, sends a bell alert or tells your webhooks.")}
                </p>
                {page.rules.length === 0 && (
                  <div className={`${CARD} text-center`}>
                    <BoltIcon className="mx-auto mb-2 h-10 w-10 text-gray-300" />
                    <p className="text-sm text-gray-500">{t("No rules yet. Add one, such as a welcome call for every new lead, or an alert 30 days before a trade licence expires.")}</p>
                  </div>
                )}
                <ul className="space-y-3">
                  {page.rules.map((rule) => (
                    <RuleCard key={rule.id} rule={rule} choices={page.choices} saving={saving} onSwitch={(on) => switchRule(rule, on)}
                      onEdit={() => setDraft(draftOf(rule))} onDelete={() => setDeleting(rule)}
                      onLog={() => {
                        setLogRule(rule.id);
                        setTab("log");
                      }} />
                  ))}
                </ul>
              </>
            ) : (
              <RunLog rules={page.rules} ruleId={logRule} onRule={setLogRule} />
            )}
          </>
        )}
      </div>
      {draft && page && page !== "failed" && (
        <RuleEditor draft={draft} choices={page.choices} saving={saving} onChange={setDraft} onCancel={() => setDraft(null)} onSave={save} />
      )}
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={t("Delete the rule?")}
        subText={deleting ? t('"{name}" stops now. What it did stays done, and its runs stay in the run log.', { name: deleting.name }) : ""}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
}
