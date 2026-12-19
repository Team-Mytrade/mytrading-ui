import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { TrophyIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, dateLabel } from "../../Invoice/invoiceShared";
import { formatMoney, formatNumber } from "../../../company/format";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, TotalCard, count, initialPeriod, num, useSyncedParams } from "./reportKit";
import { t } from "../../../i18n/i18n";

// Reports → Sales → Tender win-loss (backlog 8.7.3 step 1): tenders whose deadline falls in the period: how many were
// won and lost, against whom and at what price difference, and why tenders were lost or not bid for.

interface Totals {
  tenders: number; submitted: number; awarded: number; lost: number; noBid: number; cancelled: number; open: number; winRate: number | null;
  valueAwarded: number; valueLost: number; valueOpen: number;
}
interface RivalRow { name: string; met: number; weWon: number; theyWon: number; othersWon: number; pending: number; averageDifferencePercent: number | null; pricesCompared: number; lastMet: string | null }
interface ReasonRow { reason: string; lost: number; noBid: number; cancelled: number }
interface TenderRow {
  id: number; tenderNumber: string; title: string; client: string | null; submissionDue: string; status: string; bidAmount: number | null; currencyCode: string | null;
  winnerName: string | null; winnerAmount: number | null; differencePercent: number | null; reason: string | null; competitors: number;
}
interface Report { from: string; to: string; currency: string; totals: Totals; competitors: RivalRow[]; reasons: ReasonRow[]; tenders: TenderRow[] }

type View = "COMPETITORS" | "REASONS" | "TENDERS";
type Rival = RivalRow & { id: string };
type Reason = ReasonRow & { id: string; total: number };
type Row = TenderRow & { key: string };

const MODULES = ["CRM"];
const API = "/v1/api/crm/report-center/tender-win-loss";
const VIEWS: [View, string][] = [["COMPETITORS", "By competitor"], ["REASONS", "Why lost"], ["TENDERS", "Tenders"]];
const STATUS: Record<string, string> = { IDENTIFIED: "Found", PREPARING: "Preparing", SUBMITTED: "Submitted", AWARDED: "Won", LOST: "Lost", NO_BID: "No bid", CANCELLED: "Cancelled" };
const cell = "text-sm text-slate-700 dark:text-gray-200";
const percent = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${formatNumber(v, 1)} %`);
const Difference = ({ value }: { value: number | null }) =>
  value == null ? <span className="text-xs text-slate-400">—</span>
    : <span className={`text-sm font-medium ${value < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400"}`}>{percent(value)}</span>;

/** Tenders won and lost, by competitor and by reason. */
const TenderWinLoss: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "this-year"));
  const [view, setView] = useState<View>(() => (VIEWS.some(([v]) => v === params.get("view")) ? (params.get("view") as View) : "COMPETITORS"));
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axios.get<Report>(API, { params: { from: period.from, to: period.to }, skipSessionExpiredHandling: true } as object);
      setReport(res.data && res.data.totals ? res.data : null);
    } catch (err) {
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the tender win-loss"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to]);
  useEffect(() => {
    load();
  }, [load]);
  useSyncedParams(setParams, { from: period.from, to: period.to, view: view === "COMPETITORS" ? "" : view });

  const currency = report?.currency;
  const money = (v: unknown) => formatMoney(num(v), { currency, whole: true });
  const rivals: Rival[] = useMemo(() => (report?.competitors ?? []).map((c) => ({ ...c, id: `c${c.name}` })), [report]);
  const reasons: Reason[] = useMemo(() => (report?.reasons ?? []).map((r) => ({ ...r, id: `r${r.reason}`, total: r.lost + r.noBid + r.cancelled })), [report]);
  const rows: Row[] = useMemo(() => (report?.tenders ?? []).map((r) => ({ ...r, key: `t${r.id}` })), [report]);
  const totals = report?.totals;
  const chart = useMemo(() => rivals.filter((c) => c.theyWon > 0).slice(0, 10)
    .map((c) => ({ key: c.id, label: c.name, value: c.theyWon, display: count(c.theyWon, "tender won from us", "tenders won from us") })), [rivals]);

  const rivalColumns: ColumnDef<Rival>[] = [
    { key: "name", label: "Competitor", sortable: true, render: (c) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</span> },
    { key: "met", label: "Met", sortable: true, headerClassName: "text-right", className: "text-right", render: (c) => <span className={cell}>{c.met}</span> },
    { key: "weWon", label: "We won", sortable: true, headerClassName: "text-right", className: "text-right", render: (c) => <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{c.weWon}</span> },
    { key: "theyWon", label: "They won", sortable: true, headerClassName: "text-right", className: "text-right", render: (c) => <span className="text-sm font-medium text-rose-600">{c.theyWon}</span> },
    { key: "othersWon", label: "Someone else won", sortable: true, headerClassName: "text-right", className: "text-right", render: (c) => <span className={cell}>{c.othersWon}</span> },
    { key: "pending", label: "Not decided", sortable: true, headerClassName: "text-right", className: "text-right", render: (c) => <span className={cell}>{c.pending}</span> },
    { key: "averageDifferencePercent", label: "Their price against ours", sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (c) => c.averageDifferencePercent ?? 0,
      render: (c) => <span className="inline-flex flex-col items-end"><Difference value={c.averageDifferencePercent} />{c.pricesCompared > 0 && <span className="text-xs text-slate-500">{count(c.pricesCompared, "price", "prices")}</span>}</span> },
    { key: "lastMet", label: "Last met", sortable: true, render: (c) => <span className={cell}>{c.lastMet ? dateLabel(c.lastMet) : "—"}</span> },
  ];
  const reasonColumns: ColumnDef<Reason>[] = [
    { key: "reason", label: "Why", sortable: true, render: (r) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{t(r.reason)}</span> },
    { key: "lost", label: "Lost", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.lost}</span> },
    { key: "noBid", label: "No bid", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.noBid}</span> },
    { key: "cancelled", label: "Cancelled", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.cancelled}</span> },
    { key: "total", label: "Total", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{r.total}</span> },
  ];
  const tenderColumns: ColumnDef<Row>[] = [
    { key: "tenderNumber", label: "Tender", sortable: true, render: (r) => <Link to={`/tenders/${r.id}`} className="text-sm font-semibold text-cyan-700 hover:underline">{r.tenderNumber}</Link> },
    { key: "title", label: "Title", sortable: true, render: (r) => <span className="text-sm"><span className="text-slate-800 dark:text-gray-100">{r.title}</span><span className="block text-xs text-slate-500">{r.client ?? ""}</span></span> },
    { key: "submissionDue", label: "Deadline", sortable: true, render: (r) => <span className={cell}>{dateLabel(r.submissionDue)}</span> },
    { key: "status", label: "Result", sortable: true, render: (r) => <span className={cell}>{t(STATUS[r.status] ?? r.status)}{r.reason && <span className="block text-xs text-slate-500">{t(r.reason)}</span>}</span> },
    { key: "bidAmount", label: "Our price", sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (r) => num(r.bidAmount),
      render: (r) => <span className={cell}>{r.bidAmount == null ? "—" : formatMoney(num(r.bidAmount), { currency: r.currencyCode ?? currency, whole: true })}</span> },
    { key: "winnerName", label: "Who won it", sortable: true, render: (r) => <span className={cell}>{r.status === "AWARDED" ? t("Us") : r.winnerName ?? "—"}</span> },
    { key: "differencePercent", label: "Winner's price against ours", sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (r) => r.differencePercent ?? 0, render: (r) => <Difference value={r.differencePercent} /> },
    { key: "competitors", label: "Bidders", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.competitors}</span> },
  ];

  const empty = (
    <div className="flex flex-col items-center justify-center py-8">
      <TrophyIcon className="mb-3 h-12 w-12 text-gray-400" />
      <p className="text-sm text-gray-500">{t("No tenders with a deadline in this period")}</p>
    </div>
  );
  const exported = (() => {
    switch (view) {
      case "REASONS":
        return { title: "Tenders lost by reason", rows: reasons, columns: [
          { label: "Why", value: (r: Reason) => t(r.reason) }, { label: "Lost", value: (r: Reason) => r.lost, format: "number" }, { label: "No bid", value: (r: Reason) => r.noBid, format: "number" },
          { label: "Cancelled", value: (r: Reason) => r.cancelled, format: "number" }, { label: "Total", value: (r: Reason) => r.total, format: "number" },
        ] as ReportColumn<Reason>[] };
      case "TENDERS":
        return { title: "Tender results", rows, columns: [
          { label: "Tender", value: (r: Row) => r.tenderNumber }, { label: "Title", value: (r: Row) => r.title }, { label: "Client", value: (r: Row) => r.client ?? "" },
          { label: "Deadline", value: (r: Row) => dateLabel(r.submissionDue) }, { label: "Result", value: (r: Row) => t(STATUS[r.status] ?? r.status) }, { label: "Why", value: (r: Row) => (r.reason ? t(r.reason) : "") },
          { label: "Currency", value: (r: Row) => r.currencyCode ?? "" }, { label: "Our price", value: (r: Row) => (r.bidAmount == null ? "" : num(r.bidAmount)), format: "number" },
          { label: "Who won it", value: (r: Row) => (r.status === "AWARDED" ? t("Us") : r.winnerName ?? "") },
          { label: "Winner's price against ours (%)", value: (r: Row) => (r.differencePercent == null ? "" : num(r.differencePercent)), format: "number" },
          { label: "Bidders", value: (r: Row) => r.competitors, format: "number" },
        ] as ReportColumn<Row>[] };
      default:
        return { title: "Tender win-loss by competitor", rows: rivals, columns: [
          { label: "Competitor", value: (c: Rival) => c.name }, { label: "Met", value: (c: Rival) => c.met, format: "number" }, { label: "We won", value: (c: Rival) => c.weWon, format: "number" },
          { label: "They won", value: (c: Rival) => c.theyWon, format: "number" }, { label: "Someone else won", value: (c: Rival) => c.othersWon, format: "number" },
          { label: "Not decided", value: (c: Rival) => c.pending, format: "number" },
          { label: "Their price against ours (%)", value: (c: Rival) => (c.averageDifferencePercent == null ? "" : num(c.averageDifferencePercent)), format: "number" },
          { label: "Prices compared", value: (c: Rival) => c.pricesCompared, format: "number" }, { label: "Last met", value: (c: Rival) => (c.lastMet ? dateLabel(c.lastMet) : "") },
        ] as ReportColumn<Rival>[] };
    }
  })();

  return (
    <>
      <PageMeta title={t("Tender win-loss")} description="Tenders won and lost, by competitor and by reason" />
      <PageBreadcrumb pageTitle="Tender win-loss" />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={<ExportButtons modules={MODULES} disabled={loading || exported.rows.length === 0}
            report={{ title: exported.title, period, columns: exported.columns as ReportColumn<object>[], rows: exported.rows as object[] }} />}
        >
          <PeriodPicker value={period} onChange={setPeriod} />
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Win rate" tone="cyan" value={totals?.winRate == null ? "—" : `${formatNumber(totals.winRate, 1)} %`}
            hint={t("{won} won, {lost} lost", { won: totals?.awarded ?? 0, lost: totals?.lost ?? 0 })} />
          <TotalCard label="Won" tone="green" value={money(totals?.valueAwarded)} hint={count(totals?.awarded, "tender", "tenders")} />
          <TotalCard label="Lost" tone="red" value={money(totals?.valueLost)} hint={count(totals?.lost, "tender", "tenders")} />
          <TotalCard label="Still open" value={money(totals?.valueOpen)}
            hint={t("{open} open · {noBid} no bid · {cancelled} cancelled", { open: totals?.open ?? 0, noBid: totals?.noBid ?? 0, cancelled: totals?.cancelled ?? 0 })} />
        </div>

        <BarList title="Competitors who won tenders from us" rows={chart} empty={loading ? "Loading…" : "None in this period"} />

        <p className="text-xs text-slate-500">
          {t("Tenders whose submission deadline falls in the period, that you can see. The win rate counts won and lost tenders only. Values are our price (or the client's estimate before we priced), in the company's currency. A competitor's price against ours: below zero, they were cheaper.")}{" "}
          <Link to="/tenders" className="font-medium text-cyan-700 hover:underline">{t("Tenders")}</Link>
        </p>

        <div className="flex flex-wrap gap-2" role="tablist">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} data-view={v}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${view === v ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-gray-200"}`}>
              {t(label)}
            </button>
          ))}
        </div>

        {view === "COMPETITORS" && <ReusableTable data={rivals} columns={rivalColumns} pageSize={25} loading={loading} searchable searchFields={["name"]} searchPlaceholder={t("Search competitors")} defaultSortKey="met" defaultSortOrder="desc" emptyState={empty} />}
        {view === "REASONS" && <ReusableTable data={reasons} columns={reasonColumns} pageSize={25} loading={loading} defaultSortKey="total" defaultSortOrder="desc" emptyState={empty} />}
        {view === "TENDERS" && <ReusableTable data={rows.map((r) => ({ ...r, id: r.key })) as unknown as Row[]} columns={tenderColumns} pageSize={25} loading={loading} searchable searchFields={["tenderNumber", "title", "client", "winnerName"]} searchPlaceholder={t("Search tenders")} defaultSortKey="submissionDue" defaultSortOrder="desc" emptyState={empty} />}
      </div>
    </>
  );
};

export default TenderWinLoss;
