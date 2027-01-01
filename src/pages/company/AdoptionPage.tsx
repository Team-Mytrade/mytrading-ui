import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDate, formatDateTime } from "../../company/format";
import { periodOf } from "../../company/periods";
import { ExportButtons, FilterBar, ReportColumn, TotalCard } from "../reports/center/reportKit";
import { PeriodSelect, ScorePill, levelOf, moduleName, toneOf, tx } from "./adoptionShared";
import { t } from "../../i18n/i18n";
import NextFeature from "../../smartchecks/NextFeature";

interface ModuleRow {
  module: string;
  measured: boolean;
  score: number | null;
  weeksUsed: number;
  actions: number;
  users: number;
  people: number;
  lastAt: string | null;
}

interface PersonRow {
  userId: string;
  name: string;
  username: string;
  designation: string | null;
  invitePending: boolean;
  score: number;
  weeksActive: number;
  weeks: number;
  actions: number;
  signIns: number;
  lastAt: string | null;
  modules: string[];
  unused: string[];
}

interface WeekRow {
  from: string;
  to: string;
  people: number;
  actions: number;
}

interface Report {
  from: string;
  to: string;
  weeks: number;
  score: number | null;
  peopleScore: number | null;
  moduleScore: number | null;
  previousScore: number | null;
  people: number;
  activePeople: number;
  actions: number;
  modules: ModuleRow[];
  staff: PersonRow[];
  byWeek: WeekRow[];
}

type Tab = "people" | "modules" | "weeks";
const MODULES = ["USERS"];

// The log keeps UTC; shown in the company's time zone
const when = (utc: string | null) => (utc ? formatDateTime(`${utc}Z`) : null);

/** Settings → Adoption (backlog 9.1.23, ADO-1): how much the company uses MyTrade, per person and module. USERS:ADMIN. */
const AdoptionPage: React.FC = () => {
  const [weeks, setWeeks] = useState(4);
  const [tab, setTab] = useState<Tab>("people");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setListError(null);
    let current = true;
    setLoading(true);
    axios.get<Report>("/v1/api/user/adoption", { params: { weeks } })
      .then((r) => current && setReport(r.data && Array.isArray(r.data.staff) ? r.data : null))
      .catch((err) => {
        if (!current) return;
        setListError(err);
        setReport(null);
        ToasterService.error(tx("The adoption score could not be loaded"), errorText(err, "Please try again."));
      })
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [weeks]);

  useEffect(load, [load]);

  const people = useMemo(() => (report?.staff ?? []).map((r) => ({ ...r, id: r.userId })), [report]);
  const modules = useMemo(() => (report?.modules ?? []).map((r) => ({ ...r, id: r.module })), [report]);
  const byWeek = useMemo(() => (report?.byWeek ?? []).map((r) => ({ ...r, id: r.from })), [report]);

  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const cell = (v: React.ReactNode) => <span className="text-sm text-slate-700 dark:text-gray-200">{v}</span>;
  const muted = (v: React.ReactNode) => <span className="block text-xs text-slate-500 dark:text-gray-400">{v}</span>;
  const names = (codes: string[]) => codes.map(moduleName).join(", ");

  const personColumns: ColumnDef<PersonRow & { id: string }>[] = [
    {
      key: "name", label: tx("Person"), sortable: true,
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900 dark:text-white">{r.name}</span>
          {muted(r.invitePending ? tx("Invite not accepted") : r.designation || r.username)}
        </span>
      ),
    },
    { key: "score", label: tx("Score"), sortable: true, render: (r) => <ScorePill score={r.score} /> },
    { key: "weeksActive", label: tx("Active weeks"), ...right, render: (r) => cell(`${r.weeksActive} / ${r.weeks}`) },
    { key: "actions", label: tx("Actions"), ...right, render: (r) => cell(r.actions.toLocaleString()) },
    { key: "signIns", label: tx("Sign-ins"), ...right, render: (r) => cell(r.signIns.toLocaleString()) },
    { key: "lastAt", label: tx("Last active"), sortable: true, sortValueGetter: (r) => r.lastAt ?? "", render: (r) => cell(when(r.lastAt) ?? tx("Never in this period")) },
    { key: "modules", label: tx("Works in"), render: (r) => <span className="text-sm">{names(r.modules) || "—"}{r.unused.length > 0 && muted(`${tx("Not used")}: ${names(r.unused)}`)}</span> },
  ];

  const moduleColumns: ColumnDef<ModuleRow & { id: string }>[] = [
    { key: "module", label: tx("Module"), sortable: true, sortValueGetter: (r) => moduleName(r.module), render: (r) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{moduleName(r.module)}</span> },
    { key: "score", label: tx("Score"), sortable: true, sortValueGetter: (r) => r.score ?? -1, render: (r) => (r.measured ? <ScorePill score={r.score} /> : <span className="text-xs text-slate-500">{tx("Not measured")}</span>) },
    { key: "users", label: tx("Used by"), ...right, render: (r) => cell(`${r.users} / ${r.people}`) },
    { key: "weeksUsed", label: tx("Weeks used"), ...right, render: (r) => cell(`${r.weeksUsed} / ${report?.weeks ?? weeks}`) },
    { key: "actions", label: tx("Actions"), ...right, render: (r) => cell(r.actions.toLocaleString()) },
    { key: "lastAt", label: tx("Last used"), sortable: true, sortValueGetter: (r) => r.lastAt ?? "", render: (r) => cell(when(r.lastAt) ?? tx("Never in this period")) },
  ];

  const weekColumns: ColumnDef<WeekRow & { id: string }>[] = [
    { key: "from", label: tx("Week"), sortable: true, render: (r) => cell(`${formatDate(r.from)} – ${formatDate(r.to)}`) },
    { key: "people", label: tx("People active"), ...right, render: (r) => cell(`${r.people} / ${report?.people ?? 0}`) },
    { key: "actions", label: tx("Actions"), ...right, render: (r) => cell(r.actions.toLocaleString()) },
  ];

  const exportFor = (): { columns: ReportColumn<any>[]; rows: any[] } => {
    if (tab === "modules") return {
      rows: modules,
      columns: [
        { label: tx("Module"), value: (r: ModuleRow) => moduleName(r.module) },
        { label: tx("Score"), value: (r: ModuleRow) => r.score ?? "", format: "number" },
        { label: tx("Used by"), value: (r: ModuleRow) => r.users, format: "number" },
        { label: tx("People"), value: (r: ModuleRow) => r.people, format: "number" },
        { label: tx("Weeks used"), value: (r: ModuleRow) => r.weeksUsed, format: "number" },
        { label: tx("Actions"), value: (r: ModuleRow) => r.actions, format: "number" },
        { label: tx("Last used"), value: (r: ModuleRow) => when(r.lastAt) ?? "" },
      ],
    };
    if (tab === "weeks") return {
      rows: byWeek,
      columns: [
        { label: t("From"), value: (r: WeekRow) => r.from },
        { label: t("To"), value: (r: WeekRow) => r.to },
        { label: tx("People active"), value: (r: WeekRow) => r.people, format: "number" },
        { label: tx("Actions"), value: (r: WeekRow) => r.actions, format: "number" },
      ],
    };
    return {
      rows: people,
      columns: [
        { label: tx("Person"), value: (r: PersonRow) => r.name },
        { label: tx("Score"), value: (r: PersonRow) => r.score, format: "number" },
        { label: tx("Active weeks"), value: (r: PersonRow) => r.weeksActive, format: "number" },
        { label: tx("Weeks"), value: (r: PersonRow) => r.weeks, format: "number" },
        { label: tx("Actions"), value: (r: PersonRow) => r.actions, format: "number" },
        { label: tx("Sign-ins"), value: (r: PersonRow) => r.signIns, format: "number" },
        { label: tx("Last active"), value: (r: PersonRow) => when(r.lastAt) ?? "" },
        { label: tx("Works in"), value: (r: PersonRow) => names(r.modules) },
        { label: tx("Not used"), value: (r: PersonRow) => names(r.unused) },
      ],
    };
  };
  const exported = exportFor();
  const tabs: [Tab, string, number][] = [
    ["people", tx("People"), people.length],
    ["modules", tx("Modules"), modules.length],
    ["weeks", tx("Weeks"), byWeek.length],
  ];
  const empty = <p className="py-8 text-center text-sm text-slate-500">{tx("Nothing to show")}</p>;
  const before = report?.previousScore == null ? "" : ` · ${tx("before")} ${report.previousScore}`;

  return (
    <>
      <PageMeta title={tx("Adoption")} description="How much the company uses MyTrade, per person and module" />
      <PageBreadcrumb pageTitle={tx("Adoption")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || exported.rows.length === 0}
          report={{ title: `${tx("Adoption")} — ${tabs.find((x) => x[0] === tab)?.[1] ?? ""}`,
            period: periodOf(report?.from ?? "", report?.to ?? "", "this-month"), columns: exported.columns, rows: exported.rows }} />}>
          <PeriodSelect weeks={weeks} onChange={setWeeks} />
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Adoption score")} tone={toneOf(report?.score)} value={report?.score == null ? "—" : `${report.score} / 100`}
            hint={report?.score == null ? "" : `${tx(levelOf(report.score))}${before}`} />
          <TotalCard label={tx("People score")} tone={toneOf(report?.peopleScore)} value={report?.peopleScore == null ? "—" : String(report.peopleScore)}
            hint={`${report?.activePeople ?? 0} ${tx("of")} ${report?.people ?? 0} ${tx("active")}`} />
          <TotalCard label={tx("Module score")} tone={toneOf(report?.moduleScore)} value={report?.moduleScore == null ? "—" : String(report.moduleScore)}
            hint={`${modules.filter((m) => m.measured && m.users > 0).length} ${tx("of")} ${modules.filter((m) => m.measured).length}`} />
          <TotalCard label={tx("Actions recorded")} tone="cyan" value={(report?.actions ?? 0).toLocaleString()}
            hint={report ? `${formatDate(report.from)} – ${formatDate(report.to)}` : ""} />
        </div>

        <p className="text-xs text-slate-500 dark:text-gray-400">
          {tx("How much your company uses MyTrade, from the audit log. A person's score is the share of weeks in which they signed in or did something that is recorded; a module's, the share of 4-week periods in which somebody worked in it. The company's score is half the average of its people and half the average of its modules. Looking at pages is not recorded, so a person who stays signed in and only reads can look inactive; attendance punches are not recorded either, so Attendance has no score.")}
        </p>

        <NextFeature />

        <div className="flex flex-wrap gap-2">
          {tabs.map(([key, label, n]) => (
            <button key={key} type="button" onClick={() => setTab(key)}
              className={`filter-button rounded-full px-3 py-1 text-xs font-medium ${tab === key ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#272727] dark:text-gray-200"}`}>
              {label} <span className="opacity-75">{n}</span>
            </button>
          ))}
        </div>

        {tab === "people" && (
          <ReusableTable data={people} loadError={listError} onRetry={load} columns={personColumns} pageSize={25} loading={loading} searchable
            searchFields={["name", "username"]} searchPlaceholder={t("Search")} emptyState={empty} />
        )}
        {tab === "modules" && <ReusableTable data={modules} loadError={listError} onRetry={load} columns={moduleColumns} pageSize={25} loading={loading} emptyState={empty} />}
        {tab === "weeks" && <ReusableTable data={byWeek} loadError={listError} onRetry={load} columns={weekColumns} pageSize={25} loading={loading} emptyState={empty} />}
      </div>
    </>
  );
};

export default AdoptionPage;
