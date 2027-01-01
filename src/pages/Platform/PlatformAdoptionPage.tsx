import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDateTime } from "../../company/format";
import { FilterBar, TotalCard } from "../reports/center/reportKit";
import { PeriodSelect, ScorePill, moduleName, toneOf, tx } from "../company/adoptionShared";
import { t } from "../../i18n/i18n";

interface CompanyRow {
  tenantId: string;
  tenantName: string | null;
  score: number | null;
  peopleScore: number | null;
  moduleScore: number | null;
  previousScore: number | null;
  people: number;
  activePeople: number;
  modulesUsed: number;
  modulesMeasured: number;
  unusedModules: string[];
  actions: number;
  lastAt: string | null;
}

/** Platform → Adoption (Super Admin; backlog 9.1.23, ADO-1): every active company's score, least used first. */
const PlatformAdoptionPage: React.FC = () => {
  const [weeks, setWeeks] = useState(4);
  const [listError, setListError] = useState<unknown>(null);
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setListError(null);
    let current = true;
    setLoading(true);
    axios.get<{ companies: CompanyRow[] }>("/v1/api/user/platform/adoption", { params: { weeks } })
      .then((r) => current && setCompanies(Array.isArray(r.data?.companies) ? r.data.companies : []))
      .catch((err) => {
        if (!current) return;
        setListError(err);
        setCompanies([]);
        ToasterService.error(tx("The adoption score could not be loaded"), errorText(err, "Please try again."));
      })
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [weeks]);

  useEffect(load, [load]);

  const rows = useMemo(() => companies.map((r) => ({ ...r, id: r.tenantId })), [companies]);
  const scored = companies.filter((c) => c.score != null);
  const average = scored.length === 0 ? null : Math.round(scored.reduce((sum, c) => sum + (c.score ?? 0), 0) / scored.length);
  const low = scored.filter((c) => (c.score ?? 0) < 40).length;

  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const cell = (v: React.ReactNode) => <span className="text-sm text-slate-700 dark:text-gray-200">{v}</span>;
  const muted = (v: React.ReactNode) => <span className="block text-xs text-slate-500 dark:text-gray-400">{v}</span>;

  const columns: ColumnDef<CompanyRow & { id: string }>[] = [
    {
      key: "tenantName", label: tx("Company"), sortable: true,
      render: (r) => <span className="text-sm"><span className="font-semibold text-slate-900 dark:text-white">{r.tenantName ?? r.tenantId}</span>{muted(r.tenantId)}</span>,
    },
    {
      key: "score", label: tx("Score"), sortable: true, sortValueGetter: (r) => r.score ?? -1,
      render: (r) => (r.score == null ? cell(tx("No staff")) : <span><ScorePill score={r.score} />{r.previousScore != null && muted(`${tx("before")} ${r.previousScore}`)}</span>),
    },
    { key: "peopleScore", label: tx("People"), ...right, sortValueGetter: (r) => r.peopleScore ?? -1, render: (r) => <span className="text-sm">{r.peopleScore ?? "—"}{muted(`${r.activePeople} / ${r.people}`)}</span> },
    { key: "moduleScore", label: tx("Modules"), ...right, sortValueGetter: (r) => r.moduleScore ?? -1, render: (r) => <span className="text-sm">{r.moduleScore ?? "—"}{muted(`${r.modulesUsed} / ${r.modulesMeasured}`)}</span> },
    { key: "unusedModules", label: tx("Not used"), render: (r) => cell(r.unusedModules.map(moduleName).join(", ") || "—") },
    { key: "actions", label: tx("Actions"), ...right, render: (r) => cell(r.actions.toLocaleString()) },
    { key: "lastAt", label: tx("Last active"), sortable: true, sortValueGetter: (r) => r.lastAt ?? "", render: (r) => cell(r.lastAt ? formatDateTime(`${r.lastAt}Z`) : tx("Never in this period")) },
  ];

  return (
    <>
      <PageMeta title={tx("Adoption")} description="How much each company uses MyTrade" />
      <PageBreadcrumb pageTitle={tx("Adoption")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar>
          <PeriodSelect weeks={weeks} onChange={setWeeks} />
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Companies")} tone="cyan" value={String(companies.length)} />
          <TotalCard label={tx("Average score")} tone={toneOf(average)} value={average == null ? "—" : `${average} / 100`} />
          <TotalCard label={tx("Low use")} tone={low > 0 ? "red" : "slate"} value={String(low)} />
          <TotalCard label={tx("People active")} tone="slate"
            value={`${companies.reduce((n, c) => n + c.activePeople, 0)} / ${companies.reduce((n, c) => n + c.people, 0)}`} />
        </div>

        <p className="text-xs text-slate-500 dark:text-gray-400">
          {tx("Every active company's adoption score, least used first. Figures come from each company's audit log and count its staff only.")}
        </p>

        <ReusableTable data={rows} loadError={listError} onRetry={load} columns={columns} pageSize={25} loading={loading} searchable
          searchFields={["tenantName", "tenantId"]} searchPlaceholder={t("Search")}
          emptyState={<p className="py-8 text-center text-sm text-slate-500">{tx("Nothing to show")}</p>} />
      </div>
    </>
  );
};

export default PlatformAdoptionPage;
