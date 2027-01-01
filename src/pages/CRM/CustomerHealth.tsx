import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMoney } from "../../company/format";
import { t } from "../../i18n/i18n";
import { NextStepCell, NextStepFilter, useNextActions, useNextStepFilter } from "./nextAction";
import { ToneLabel, useToneMarks } from "./ToneStrip";
import { toneT } from "./toneText";
import { Health, HEALTH_API, HEALTH_STATUSES, HealthBoard, healthReason, HealthPill, nextOrderText, ScoreBar } from "./healthShared";

// CRM → Customer health (backlog 8.6.5 step 1): every customer's buying health, worst first, to know whom to call.

type Row = Health & { id: number };

const FILTERS = ["ALL", "AT_RISK", "DUE", "LAPSED", "NEW", "HEALTHY", "NO_SALES"];

export default function CustomerHealth() {
  const navigate = useNavigate();
  const [listError, setListError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [board, setBoard] = useState<HealthBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const nextSteps = useNextActions("customers");
  const stepFilter = useNextStepFilter(nextSteps);
  const showsStep = stepFilter.shows;
  // Beside the health, which stays about buying; null while Tone alerts is off
  const [tones] = useToneMarks("customers");
  const [unhappy, setUnhappy] = useState(false);
  const onlyUnhappy = unhappy && tones != null;

  useEffect(() => {
    setListError(null);
    axios.get<HealthBoard>(HEALTH_API).then((res) => setBoard(res.data))
      .catch((err) => { setListError(err); ToasterService.error(t(apiError(err, "Customer health could not be loaded"))); })
      .finally(() => setLoading(false));
  }, [retry]);

  const rows = useMemo(() => (board?.customers ?? []).filter((h) => (filter === "ALL" ? onlyUnhappy || h.status !== "NO_SALES" : h.status === filter))
    .filter((h) => showsStep(h.customerId)).filter((h) => !onlyUnhappy || tones?.[h.customerId])
    .map((h) => ({ ...h, id: h.customerId })), [board, filter, showsStep, onlyUnhappy, tones]);
  const money = board?.amountsShown;

  const columns: ColumnDef<Row>[] = [
    { key: "customerName", label: t("Customer"), sortable: true, render: (h) => <span className="font-medium text-cyan-700">{h.customerName}</span> },
    { key: "status", label: t("Health"), sortable: true, render: (h) => <HealthPill status={h.status} /> },
    ...(tones ? [{ key: "tone", label: toneT("What they say"), render: (h: Row) => {
      const mark = tones[h.customerId];
      return mark ? <span title={mark.words.join("\n")}><ToneLabel level={mark.level} /></span> : "—";
    } } as ColumnDef<Row>] : []),
    { key: "score", label: t("Score"), sortable: true, render: (h) => <ScoreBar score={h.score} /> },
    { key: "lastPurchase", label: t("Last bought"), sortable: true,
      render: (h) => (h.lastPurchase ? <span title={formatDate(h.lastPurchase)}>{t("{days} days ago", { days: String(h.daysSince ?? 0) })}</span> : "—") },
    { key: "usualGapDays", label: t("Usually every"), sortable: true, render: (h) => (h.usualGapDays ? t("{days} days", { days: String(h.usualGapDays) }) : "—") },
    { key: "daysLate", label: t("Next order"), sortable: true, sortValueGetter: (h) => h.daysLate ?? -9999,
      render: (h) => { const x = nextOrderText(h); return x ? <span className={h.daysLate != null && h.daysLate > 0 ? "font-medium text-rose-700" : ""}>{x}</span> : "—"; } },
    { key: "changePct", label: t("Last 90 days"), sortable: true, sortValueGetter: (h) => h.changePct ?? 0,
      render: (h) => (h.changePct == null ? "—" : <span className={h.buyingLess ? "font-medium text-rose-700" : h.changePct > 0 ? "text-emerald-700" : ""}>{`${h.changePct > 0 ? "+" : ""}${h.changePct}%`}</span>) },
    ...(money ? [{ key: "revenue12m", label: t("Bought, 12 months"), sortable: true, render: (h: Row) => (h.revenue12m ? formatMoney(h.revenue12m) : "—") } as ColumnDef<Row>] : []),
    { key: "next", label: t("Next step"), render: (h) => <NextStepCell s={nextSteps[h.customerId]} /> },
    { key: "why", label: t("Why"), render: (h) => <span className="text-xs text-slate-600 dark:text-gray-300">{healthReason(h) || "—"}</span> },
  ];

  return (
    <>
      <PageMeta title={t("Customer health")} description={t("Which customers are buying less, due to reorder or lapsed")} />
      <PageBreadcrumb pageTitle="Customer health" />
      <div className="space-y-4" data-customer-health-page>
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {t("From each customer's invoices of the last two years. The score (0–100) ranks how recently, how often and how much they buy against your other customers.")}
        </p>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => {
            const count = f === "ALL" ? (board?.customers ?? []).filter((h) => h.status !== "NO_SALES").length : board?.counts[f] ?? 0;
            return (
              <button key={f} type="button" onClick={() => setFilter(f)} data-health-filter={f}
                className={`filter-button h-8 rounded-lg px-3 text-xs font-medium ${filter === f ? "bg-cyan-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"}`}>
                {f === "ALL" ? t("All buying") : t(HEALTH_STATUSES[f].label)} <span className="opacity-70">{count}</span>
              </button>
            );
          })}
          <NextStepFilter filter={stepFilter} kind="customers" />
          {tones && (
            <label className="flex h-8 items-center gap-2 px-1 text-xs text-gray-700 dark:text-gray-200" title={toneT("From the customer's own words, by fixed rules. It can be wrong.")} data-tone-filter>
              <input type="checkbox" checked={unhappy} onChange={(e) => setUnhappy(e.target.checked)} className="h-4 w-4 accent-cyan-600" />
              {toneT("Unhappy customers")}
            </label>
          )}
        </div>
        <ReusableTable
          data={rows}
          loadError={listError}
          onRetry={() => setRetry((n) => n + 1)}
          columns={columns}
          pageSize={10}
          loading={loading}
          searchFields={["customerName"]}
          onRowClick={(h) => navigate(`/crm-view/customers/${h.customerId}`)}
          emptyState={<div className="py-12 text-center text-sm text-slate-500">{onlyUnhappy ? toneT("No unhappy customers here.") : t("No customers here.")}</div>}
        />
      </div>
    </>
  );
}
