import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { TrophyIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../../utils/apiError";
import { formatDate, formatMoney, formatNumber } from "../../../company/format";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, count, initialPeriod, num, useSyncedParams } from "./reportKit";
import { t } from "../../../i18n/i18n";

// Reports → Sales → Tender Results (backlog 8.7.3 step 3): tenders decided in the period: won and lost, against whom and
// at what price difference, and why they were lost. Amounts in the company's currency; each tender's own in the list.

interface Totals { won: number; lost: number; noBid: number; cancelled: number; winRate: number | null; wonValue: number; lostValue: number; waiting: number; waitingValue: number }
interface Rival { name: string; met: number; weWon: number; theyWon: number; othersWon: number; differencePercent: number | null; pricesCompared: number; lastMet: string | null }
interface Reason { reason: string | null; count: number; share: number | null; value: number }
interface Row {
  id: number; tenderNumber: string; title: string; clientName: string; status: string; decidedOn: string; currency: string | null; ourBid: number | null; awardValue: number | null;
  winnerName: string | null; winnerAmount: number | null; differencePercent: number | null; reason: string | null; note: string | null; competitors: number;
}
interface Report { currency: string | null; totals: Totals; rivals: Rival[]; reasons: Reason[]; tenders: Row[]; missingRates: string[] }
type View = "RIVALS" | "REASONS" | "TENDERS";

const MODULES = ["CRM"];
const VIEWS: [View, string][] = [["RIVALS", "By competitor"], ["REASONS", "Why lost"], ["TENDERS", "Tenders"]];
const STATUS: Record<string, string> = { WON: "Won", LOST: "Lost", NO_BID: "No bid", CANCELLED: "Cancelled" };
const cell = "text-sm text-slate-700 dark:text-gray-200";
const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
const share = (v: number | null | undefined) => (v == null ? "—" : `${formatNumber(v, 1)}%`);
const signed = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${formatNumber(v, 1)}%`);
/** Their price against ours: cheaper than us in red. */
const Difference = ({ value }: { value: number | null }) =>
  <span dir="ltr" className={`text-sm font-medium ${value == null ? "text-slate-400" : value < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400"}`}>{signed(value)}</span>;
const winnerOf = (r: Row) => (r.status === "WON" ? t("Us") : r.winnerName ?? "—");
const whyOf = (r: Row) => [r.reason ? t(r.reason) : null, r.note].filter(Boolean).join(": ");

const TenderResults: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "this-year"));
  const [view, setView] = useState<View>(() => VIEWS.find(([v]) => v === params.get("view"))?.[0] ?? "RIVALS");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      setReport((await axios.get<Report>("/v1/api/crm/report-center/tender-results", { params: { from: period.from || undefined, to: period.to || undefined } })).data);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(t(apiError(err, "Failed to load the tender results")));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to]);
  useEffect(() => { load(); }, [load]);
  useSyncedParams(setParams, { from: period.from, to: period.to, view: view === "RIVALS" ? "" : view });

  const money = (v: unknown) => formatMoney(num(v), { currency: report?.currency ?? undefined, whole: true });
  const own = (v: number | null, r: Row) => (v == null ? "—" : formatMoney(num(v), { currency: r.currency ?? undefined, whole: true }));
  const rivals = useMemo(() => (report?.rivals ?? []).map((r) => ({ ...r, id: r.name })), [report]);
  const reasons = useMemo(() => (report?.reasons ?? []).map((r) => ({ ...r, id: r.reason ?? "none" })), [report]);
  const rows = report?.tenders ?? [];
  const totals = report?.totals;
  const chart = rivals.filter((r) => r.theyWon > 0).slice(0, 8).map((r) => ({ key: r.id, label: r.name, value: r.theyWon, display: count(r.theyWon, "tender", "tenders") }));

  const rivalColumns: ColumnDef<(typeof rivals)[number]>[] = [
    { key: "name", label: "Competitor", sortable: true, render: (r) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{r.name}</span> },
    { key: "met", label: "Times met", ...right, render: (r) => <span className={cell}>{r.met}</span> },
    { key: "weWon", label: "We won", ...right, render: (r) => <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{r.weWon}</span> },
    { key: "theyWon", label: "They won", ...right, render: (r) => <span className="text-sm font-medium text-rose-600">{r.theyWon}</span> },
    { key: "othersWon", label: "Someone else won", ...right, render: (r) => <span className={cell}>{r.othersWon}</span> },
    { key: "differencePercent", label: "Their price against ours", ...right, sortValueGetter: (r) => r.differencePercent ?? 0,
      render: (r) => <span className="inline-flex flex-col items-end"><Difference value={r.differencePercent} />{r.pricesCompared > 0 && <span className="text-xs text-slate-500">{count(r.pricesCompared, "price", "prices")}</span>}</span> },
    { key: "lastMet", label: "Last met", sortable: true, render: (r) => <span className={cell}>{formatDate(r.lastMet)}</span> },
  ];
  const reasonColumns: ColumnDef<(typeof reasons)[number]>[] = [
    { key: "reason", label: "Reason", sortable: true, render: (r) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{r.reason ? t(r.reason) : t("No reason given")}</span> },
    { key: "count", label: "Tenders", ...right, render: (r) => <span className={cell}>{r.count}</span> },
    { key: "share", label: "Share", ...right, sortValueGetter: (r) => num(r.share), render: (r) => <span className={cell}>{share(r.share)}</span> },
    { key: "value", label: "Our bids", ...right, sortValueGetter: (r) => num(r.value), render: (r) => <span className={cell}>{money(r.value)}</span> },
  ];
  const tenderColumns: ColumnDef<Row>[] = [
    { key: "tenderNumber", label: "Tender", sortable: true, render: (r) => (
      <span className="block min-w-40"><Link to={`/tenders?open=${r.id}`} className="text-sm font-semibold text-cyan-700 hover:underline">{r.tenderNumber}</Link>
        <span className="block text-sm text-slate-800 dark:text-gray-100">{r.title}</span><span className="block text-xs text-slate-500">{r.clientName}</span></span>
    ) },
    { key: "decidedOn", label: "Decided on", sortable: true, render: (r) => <span className={cell}>{formatDate(r.decidedOn)}</span> },
    { key: "status", label: "Result", sortable: true, render: (r) => <span className={cell}>{t(STATUS[r.status] ?? r.status)}{whyOf(r) && <span className="block text-xs text-slate-500">{whyOf(r)}</span>}</span> },
    { key: "ourBid", label: "Our bid", ...right, sortValueGetter: (r) => num(r.ourBid), render: (r) => <span className={cell}>{own(r.ourBid, r)}</span> },
    { key: "winnerName", label: "Winner", sortable: true, render: (r) => <span className={cell}>{winnerOf(r)}</span> },
    { key: "winnerAmount", label: "Winning price", ...right, sortValueGetter: (r) => num(r.status === "WON" ? r.awardValue : r.winnerAmount), render: (r) => <span className={cell}>{own(r.status === "WON" ? r.awardValue : r.winnerAmount, r)}</span> },
    { key: "differencePercent", label: "Against ours", ...right, sortValueGetter: (r) => r.differencePercent ?? 0, render: (r) => <Difference value={r.differencePercent} /> },
  ];
  const exported: { title: string; columns: ReportColumn<never>[]; rows: object[] } = view === "RIVALS" ? {
    title: "Tender Results by Competitor", rows: rivals, columns: [
      { label: "Competitor", value: (r: Rival) => r.name }, { label: "Times met", value: (r: Rival) => r.met, format: "number" }, { label: "We won", value: (r: Rival) => r.weWon, format: "number" },
      { label: "They won", value: (r: Rival) => r.theyWon, format: "number" }, { label: "Someone else won", value: (r: Rival) => r.othersWon, format: "number" },
      { label: "Their price against ours", value: (r: Rival) => r.differencePercent ?? "", format: "percent" }, { label: "Prices compared", value: (r: Rival) => r.pricesCompared, format: "number" },
      { label: "Last met", value: (r: Rival) => formatDate(r.lastMet, "") },
    ] as ReportColumn<never>[],
  } : view === "REASONS" ? {
    title: "Tenders Lost by Reason", rows: reasons, columns: [
      { label: "Reason", value: (r: Reason) => (r.reason ? t(r.reason) : t("No reason given")) }, { label: "Tenders", value: (r: Reason) => r.count, format: "number" },
      { label: "Share", value: (r: Reason) => r.share ?? "", format: "percent" }, { label: "Our bids", value: (r: Reason) => num(r.value), format: "money" },
    ] as ReportColumn<never>[],
  } : {
    title: "Tender Results", rows, columns: [
      { label: "Tender", value: (r: Row) => r.tenderNumber }, { label: "Title", value: (r: Row) => r.title }, { label: "Client", value: (r: Row) => r.clientName },
      { label: "Decided on", value: (r: Row) => formatDate(r.decidedOn) }, { label: "Result", value: (r: Row) => t(STATUS[r.status] ?? r.status) }, { label: "Reason", value: whyOf },
      { label: "Currency", value: (r: Row) => r.currency ?? "" }, { label: "Our bid", value: (r: Row) => r.ourBid ?? "", format: "money" }, { label: "Winner", value: winnerOf },
      { label: "Winning price", value: (r: Row) => (r.status === "WON" ? r.awardValue : r.winnerAmount) ?? "", format: "money" },
      { label: "Against ours", value: (r: Row) => r.differencePercent ?? "", format: "percent" },
    ] as ReportColumn<never>[],
  };
  const empty = (
    <div className="flex flex-col items-center justify-center py-8">
      <TrophyIcon className="mb-3 h-12 w-12 text-gray-400" />
      <p className="text-sm text-gray-500">{t(rows.length === 0 ? "No tenders were decided in this period" : view === "REASONS" ? "No tenders were lost in this period" : "No competitors were written down for these tenders")}</p>
    </div>
  );

  return (
    <>
      <PageMeta title={t("Tender Results")} description="Tenders won and lost, by competitor and by reason" />
      <PageBreadcrumb pageTitle="Tender Results" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || exported.rows.length === 0} report={{ title: exported.title, period, columns: exported.columns as unknown as ReportColumn<object>[], rows: exported.rows }} />}>
          <PeriodPicker value={period} onChange={setPeriod} allowAll />
        </FilterBar>
        <ReportWarnings missingRates={report?.missingRates} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Win rate" tone="cyan" value={share(totals?.winRate)} hint={t("Won out of won and lost")} />
          <TotalCard label="Won" tone="green" value={money(totals?.wonValue)} hint={count(totals?.won, "tender", "tenders")} />
          <TotalCard label="Lost" tone="red" value={money(totals?.lostValue)} hint={count(totals?.lost, "tender", "tenders")} />
          <TotalCard label="Waiting for a result now" value={money(totals?.waitingValue)} hint={count(totals?.waiting, "tender", "tenders")} />
        </div>
        <BarList title="Competitors who won tenders we bid for" rows={chart} empty={loading ? "Loading…" : "None in this period"} />
        <p className="text-xs text-slate-500">
          {t("Tenders whose result came in the period. Won: the awarded value; lost and waiting: our bid, or the client's estimate without one. A price below zero means the competitor was cheaper than us.")}{" "}
          {t("Not bid: {noBid}. Cancelled by the client: {cancelled}.", { noBid: String(totals?.noBid ?? 0), cancelled: String(totals?.cancelled ?? 0) })}
        </p>
        <div className="flex flex-wrap gap-2" role="tablist">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} data-view={v}
              className={`filter-button rounded-full px-3 py-1.5 text-sm font-medium ${view === v ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-gray-200"}`}>
              {t(label)}
            </button>
          ))}
        </div>
        {view === "RIVALS" && <ReusableTable data={rivals} loadError={listError} onRetry={load} columns={rivalColumns} pageSize={25} loading={loading} searchFields={["name"]} defaultSortKey="theyWon" defaultSortOrder="desc" emptyState={empty} />}
        {view === "REASONS" && <ReusableTable data={reasons} loadError={listError} onRetry={load} columns={reasonColumns} pageSize={25} loading={loading} defaultSortKey="count" defaultSortOrder="desc" emptyState={empty} />}
        {view === "TENDERS" && <ReusableTable data={rows} loadError={listError} onRetry={load} columns={tenderColumns} pageSize={25} loading={loading} searchFields={["tenderNumber", "title", "clientName", "winnerName"]} defaultSortKey="decidedOn" defaultSortOrder="desc" emptyState={empty} />}
      </div>
    </>
  );
};

export default TenderResults;
