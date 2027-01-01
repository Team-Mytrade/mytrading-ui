import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { BuildingStorefrontIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import ConfirmDialog from "../../../components/common/ConfirmDialog";
import { ToasterService } from "../../../Services/ToasterService";
import { AuthContext } from "../../../context/AuthContext";
import { hasPermission } from "../../../access/access";
import { apiError, dateLabel } from "../../Invoice/invoiceShared";
import { formatMonth, formatNumber } from "../../../company/format";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, SelectField, TotalCard, count, initialPeriod, num, useSalesFilterOptions, useSyncedParams } from "./reportKit";
import { t } from "../../../i18n/i18n";

// Reports → Sales → Secondary sales (backlog 8.7.1 step 3): what dealers say they sold on to shops each month, from
// their customer portal, next to what they bought from the company, with the shops they sell to and the months not reported.

interface ReportRef { id: number; period: string; status: string; submittedAt: string | null; lines: number }
interface DealerRow { customerId: number; customerName: string | null; sent: number; expected: number; drafts: number; retailers: number; products: number; lastSentAt: string | null; reports: ReportRef[] }
interface ProductRow { productId: number; code: string | null; name: string | null; unit: string | null; boughtIn: number; soldOn: number; dealers: number; retailers: number }
interface RetailerRow { retailer: string; town: string | null; customerId: number; customerName: string | null; products: number; months: number; lines: number }
interface Missing { customerId: number; customerName: string | null; period: string }
interface Report {
  from: string; to: string; dealers: DealerRow[]; products: ProductRow[]; retailers: RetailerRow[]; missing: Missing[];
  // The company's reminder day (null: none) and the last month reminded, when and how many dealers got an email
  reminders?: { day: number | null; lastPeriod: string | null; lastAt: string | null; dealers: number | null };
  totals: { dealers: number; dealersReported: number; reportsSent: number; reportsMissing: number; retailers: number; products: number };
}
interface Detail {
  id: number; customerId: number; customerName: string | null; period: string; status: string; submittedAt: string | null; submittedBy: string | null;
  notes: string | null; reopenedBy: string | null; reopenedAt: string | null;
  lines: { retailer: string; town: string | null; productCode: string | null; productName: string | null; unit: string | null; quantity: number }[];
}

type View = "DEALERS" | "PRODUCTS" | "RETAILERS" | "MISSING";
type Dealer = DealerRow & { id: string };
type Product = ProductRow & { id: string; left: number };
type Shop = RetailerRow & { id: string };
type Gap = Missing & { id: string };

const MODULES = ["SALES", "INVOICE"];
const API = "/v1/api/sales/report-center/secondary-sales";
const VIEWS: [View, string][] = [["DEALERS", "Dealers"], ["PRODUCTS", "Products"], ["RETAILERS", "Shops"], ["MISSING", "Not reported"]];
const qty = (value: unknown) => formatNumber(num(value), 3);
const cell = "text-sm text-slate-700 dark:text-gray-200";

/** Dealers' sales on to shops, as they reported them in the customer portal. */
const SecondarySales: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { access } = useContext(AuthContext);
  const canReopen = access.superAdmin || hasPermission(access, "SALES:UPDATE");
  const canSetUp = access.superAdmin || hasPermission(access, "USERS:VIEW");
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "last-month"));
  const [customerId, setCustomerId] = useState(params.get("customerId") ?? "");
  const [view, setView] = useState<View>(() => (VIEWS.some(([v]) => v === params.get("view")) ? (params.get("view") as View) : "DEALERS"));
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reopening, setReopening] = useState(false);
  const { customers } = useSalesFilterOptions();

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<Report>(API, { params: { from: period.from, to: period.to, customerId: customerId || undefined }, skipSessionExpiredHandling: true } as object);
      setReport(res.data && Array.isArray(res.data.dealers) ? res.data : null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the secondary sales"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, customerId]);

  useEffect(() => {
    load();
  }, [load]);

  useSyncedParams(setParams, { from: period.from, to: period.to, customerId, view: view === "DEALERS" ? "" : view });

  const openReport = async (id: number) => {
    try {
      const res = await axios.get<Detail>(`${API}/reports/${id}`);
      setDetail(res.data);
    } catch (err) {
      ToasterService.error(apiError(err, "The report could not be opened"));
    }
  };
  const reopen = async () => {
    if (!detail) return;
    try {
      const res = await axios.post<Detail>(`/v1/api/sales/secondary-sales/${detail.id}/reopen`);
      setDetail(res.data);
      ToasterService.success(t("Reopened. The dealer can change it and send it again."));
      load();
    } catch (err) {
      ToasterService.error(apiError(err, "The report could not be reopened"));
    } finally {
      setReopening(false);
    }
  };

  const dealers: Dealer[] = useMemo(() => (report?.dealers ?? []).map((d) => ({ ...d, id: `d${d.customerId}` })), [report]);
  const products: Product[] = useMemo(() => (report?.products ?? []).map((p) => ({ ...p, id: `p${p.productId}`, left: num(p.boughtIn) - num(p.soldOn) })), [report]);
  const shops: Shop[] = useMemo(() => (report?.retailers ?? []).map((r, i) => ({ ...r, id: `r${i}` })), [report]);
  const gaps: Gap[] = useMemo(() => (report?.missing ?? []).map((m) => ({ ...m, id: `m${m.customerId}-${m.period}` })), [report]);
  const totals = report?.totals;
  const chart = useMemo(() => products.slice(0, 10).map((p) => ({ key: p.id, label: `${p.name ?? p.code ?? ""}${p.unit ? ` (${p.unit})` : ""}`, value: num(p.soldOn), display: qty(p.soldOn) })), [products]);

  const reportLinks = (d: Dealer) => (
    <span className="flex flex-wrap gap-1">
      {d.reports.length === 0 && <span className="text-xs text-slate-400">—</span>}
      {d.reports.map((r) => (
        <button key={r.id} type="button" onClick={(e) => { e.stopPropagation(); void openReport(r.id); }}
          className={`rounded-full px-2 py-0.5 text-xs font-medium hover:underline ${r.status === "SUBMITTED" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"}`}
          title={t(r.status === "SUBMITTED" ? "Sent" : "Draft, not sent")}>
          {formatMonth(r.period)}
        </button>
      ))}
    </span>
  );

  const dealerColumns: ColumnDef<Dealer>[] = [
    { key: "customerName", label: "Dealer", sortable: true, render: (d) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{d.customerName ?? `#${d.customerId}`}</span> },
    { key: "sent", label: "Months sent", sortable: true, render: (d) => <span className={cell}>{t("{sent} of {expected}", { sent: d.sent, expected: d.expected })}{d.drafts > 0 && <span className="block text-xs text-amber-700">{count(d.drafts, "draft", "drafts")}</span>}</span> },
    { key: "retailers", label: "Shops", sortable: true, headerClassName: "text-right", className: "text-right", render: (d) => <span className={cell}>{d.retailers}</span> },
    { key: "products", label: "Products", sortable: true, headerClassName: "text-right", className: "text-right", render: (d) => <span className={cell}>{d.products}</span> },
    { key: "lastSentAt", label: "Last sent", sortable: true, render: (d) => <span className={cell}>{d.lastSentAt ? dateLabel(d.lastSentAt) : "—"}</span> },
    { key: "reports", label: "Reports", render: reportLinks },
  ];
  const productColumns: ColumnDef<Product>[] = [
    { key: "name", label: "Product", sortable: true, render: (p) => <span className="text-sm"><span className="font-semibold text-slate-900 dark:text-white">{p.name ?? "—"}</span><span className="block text-xs text-slate-500">{p.code ?? ""}</span></span> },
    { key: "boughtIn", label: "Bought from us", sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (p) => num(p.boughtIn), render: (p) => <span className={cell}>{qty(p.boughtIn)} <span className="text-xs text-slate-500">{p.unit ?? ""}</span></span> },
    { key: "soldOn", label: "Sold on to shops", sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (p) => num(p.soldOn), render: (p) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{qty(p.soldOn)} <span className="text-xs font-normal text-slate-500">{p.unit ?? ""}</span></span> },
    { key: "left", label: "Difference", sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (p) => p.left, render: (p) => <span className={`text-sm ${p.left < 0 ? "text-rose-600" : "text-slate-600 dark:text-gray-300"}`}>{qty(p.left)}</span> },
    { key: "dealers", label: "Dealers", sortable: true, headerClassName: "text-right", className: "text-right", render: (p) => <span className={cell}>{p.dealers}</span> },
    { key: "retailers", label: "Shops", sortable: true, headerClassName: "text-right", className: "text-right", render: (p) => <span className={cell}>{p.retailers}</span> },
  ];
  const shopColumns: ColumnDef<Shop>[] = [
    { key: "retailer", label: "Shop", sortable: true, render: (r) => <span className="text-sm"><span className="font-semibold text-slate-900 dark:text-white">{r.retailer}</span><span className="block text-xs text-slate-500">{r.town ?? ""}</span></span> },
    { key: "customerName", label: "Dealer", sortable: true, render: (r) => <span className={cell}>{r.customerName ?? `#${r.customerId}`}</span> },
    { key: "products", label: "Products", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.products}</span> },
    { key: "months", label: "Months", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.months}</span> },
    { key: "lines", label: "Lines", sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className={cell}>{r.lines}</span> },
  ];
  const gapColumns: ColumnDef<Gap>[] = [
    { key: "customerName", label: "Dealer", sortable: true, render: (m) => <span className="text-sm font-semibold text-slate-900 dark:text-white">{m.customerName ?? `#${m.customerId}`}</span> },
    { key: "period", label: "Month", sortable: true, render: (m) => <span className={cell}>{formatMonth(m.period)}</span> },
  ];

  const empty = (
    <div className="flex flex-col items-center justify-center py-8">
      <BuildingStorefrontIcon className="mb-3 h-12 w-12 text-gray-400" />
      <p className="text-sm text-gray-500">{t("Nothing in this period")}</p>
    </div>
  );
  const details = customerId ? [{ label: "Dealer", value: customers.find((c) => c.value === customerId)?.label ?? `#${customerId}` }] : [];
  const exported = (() => {
    switch (view) {
      case "PRODUCTS":
        return { title: "Secondary sales by product", rows: products, columns: [
          { label: "Code", value: (p: Product) => p.code ?? "" }, { label: "Product", value: (p: Product) => p.name ?? "" }, { label: "Unit", value: (p: Product) => p.unit ?? "" },
          { label: "Bought from us", value: (p: Product) => num(p.boughtIn), format: "number" }, { label: "Sold on to shops", value: (p: Product) => num(p.soldOn), format: "number" },
          { label: "Difference", value: (p: Product) => p.left, format: "number" }, { label: "Dealers", value: (p: Product) => p.dealers, format: "number" }, { label: "Shops", value: (p: Product) => p.retailers, format: "number" },
        ] as ReportColumn<Product>[] };
      case "RETAILERS":
        return { title: "Secondary sales by shop", rows: shops, columns: [
          { label: "Shop", value: (r: Shop) => r.retailer }, { label: "Town", value: (r: Shop) => r.town ?? "" }, { label: "Dealer", value: (r: Shop) => r.customerName ?? "" },
          { label: "Products", value: (r: Shop) => r.products, format: "number" }, { label: "Months", value: (r: Shop) => r.months, format: "number" }, { label: "Lines", value: (r: Shop) => r.lines, format: "number" },
        ] as ReportColumn<Shop>[] };
      case "MISSING":
        return { title: "Secondary sales not reported", rows: gaps, columns: [
          { label: "Dealer", value: (m: Gap) => m.customerName ?? "" }, { label: "Month", value: (m: Gap) => formatMonth(m.period) },
        ] as ReportColumn<Gap>[] };
      default:
        return { title: "Secondary sales by dealer", rows: dealers, columns: [
          { label: "Dealer", value: (d: Dealer) => d.customerName ?? "" }, { label: "Months sent", value: (d: Dealer) => d.sent, format: "number" },
          { label: "Months expected", value: (d: Dealer) => d.expected, format: "number" }, { label: "Drafts", value: (d: Dealer) => d.drafts, format: "number" },
          { label: "Shops", value: (d: Dealer) => d.retailers, format: "number" }, { label: "Products", value: (d: Dealer) => d.products, format: "number" },
          { label: "Last sent", value: (d: Dealer) => (d.lastSentAt ? dateLabel(d.lastSentAt) : "") },
        ] as ReportColumn<Dealer>[] };
    }
  })();

  return (
    <>
      <PageMeta title={t("Secondary sales")} description="What dealers sold on to shops, as they reported it in the customer portal" />
      <PageBreadcrumb pageTitle="Secondary sales" />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={
            <ExportButtons modules={MODULES} disabled={loading || exported.rows.length === 0}
              report={{ title: exported.title, period, columns: exported.columns as ReportColumn<object>[], rows: exported.rows as object[], details }} />
          }
        >
          <PeriodPicker value={period} onChange={setPeriod} />
          {customers.length > 0 && <SelectField label="Dealer" value={customerId} options={customers} allLabel="All dealers" onChange={setCustomerId} />}
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Dealers reporting" tone="cyan" value={t("{done} of {all}", { done: totals?.dealersReported ?? 0, all: totals?.dealers ?? 0 })} hint={t("Dealers who report or order in the portal")} />
          <TotalCard label="Reports sent" tone="green" value={String(totals?.reportsSent ?? 0)} hint={t("Whole months only")} />
          <TotalCard label="Months not reported" tone="red" value={String(totals?.reportsMissing ?? 0)} hint={t("Past months without a sent report")} />
          <TotalCard label="Shops reached" value={String(totals?.retailers ?? 0)} hint={count(totals?.products, "product", "products")} />
        </div>

        <BarList title="Sold on to shops, top products" rows={chart} empty={loading ? "Loading…" : "Nothing in this period"} />

        <p className="text-xs text-slate-500">
          {t("Dealers report whole months in the customer portal, in the unit they last bought. Bought from us is what was dispatched to them in those months, in the base unit. Only sent reports are counted.")}{" "}
          {report?.reminders && (
            <span data-reminders>
              {report.reminders.day == null ? t("No reminders are sent.")
                : t("Dealers who haven't sent last month get an email reminder on day {day}.", { day: report.reminders.day })}{" "}
              {report.reminders.lastPeriod && t(report.reminders.dealers === 1 ? "Reminders for {month}: 1 dealer emailed on {date}." : "Reminders for {month}: {count} dealers emailed on {date}.", {
                month: formatMonth(report.reminders.lastPeriod), count: report.reminders.dealers ?? 0, date: dateLabel(report.reminders.lastAt ?? ""),
              })}{" "}
            </span>
          )}
          {canSetUp && <Link to="/portal-accounts" className="font-medium text-cyan-700 hover:underline">{t("Customer portal settings")}</Link>}
        </p>

        <div className="flex flex-wrap gap-2" role="tablist">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={`filter-button rounded-full px-3 py-1.5 text-sm font-medium ${view === v ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-gray-200"}`}>
              {t(label)}{v === "MISSING" && gaps.length > 0 ? ` (${gaps.length})` : ""}
            </button>
          ))}
        </div>

        {view === "DEALERS" && <ReusableTable data={dealers} loadError={listError} onRetry={load} columns={dealerColumns} pageSize={25} loading={loading} searchable searchFields={["customerName"]} searchPlaceholder={t("Search dealers")} defaultSortKey="customerName" defaultSortOrder="asc" emptyState={empty} />}
        {view === "PRODUCTS" && <ReusableTable data={products} loadError={listError} onRetry={load} columns={productColumns} pageSize={25} loading={loading} searchable searchFields={["name", "code"]} searchPlaceholder={t("Search products")} defaultSortKey="soldOn" defaultSortOrder="desc" emptyState={empty} />}
        {view === "RETAILERS" && <ReusableTable data={shops} loadError={listError} onRetry={load} columns={shopColumns} pageSize={25} loading={loading} searchable searchFields={["retailer", "town", "customerName"]} searchPlaceholder={t("Search shops, towns or dealers")} defaultSortKey="lines" defaultSortOrder="desc" emptyState={empty} />}
        {view === "MISSING" && <ReusableTable data={gaps} loadError={listError} onRetry={load} columns={gapColumns} pageSize={25} loading={loading} searchable searchFields={["customerName"]} searchPlaceholder={t("Search dealers")} defaultSortKey="period" defaultSortOrder="desc" emptyState={empty} />}
      </div>

      {detail && (
        <div data-overlay className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => setDetail(null)}>
          <div role="dialog" aria-modal="true" aria-label={t("Secondary sales report")} onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-t-2xl bg-white dark:bg-[#181818] sm:rounded-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5 dark:border-gray-800">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{detail.customerName ?? `#${detail.customerId}`} · {formatMonth(detail.period)}</h2>
                <p className="text-sm text-slate-600 dark:text-gray-300">
                  {detail.status === "SUBMITTED"
                    ? t("Sent on {date} by {who}", { date: dateLabel(detail.submittedAt), who: detail.submittedBy ?? "—" })
                    : t("Draft, not sent")}
                  {detail.reopenedAt && <span className="block text-xs text-slate-500">{t("Reopened on {date} by {who}", { date: dateLabel(detail.reopenedAt), who: detail.reopenedBy ?? "—" })}</span>}
                </p>
              </div>
              <button type="button" className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-800" onClick={() => setDetail(null)}>{t("Close")}</button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-5">
              {detail.notes && <p className="mb-3 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-gray-800 dark:text-gray-200">{detail.notes}</p>}
              <table className="min-w-full text-sm">
                <thead><tr className="text-start text-xs uppercase text-slate-500">
                  <th className="py-2 text-start">{t("Shop")}</th><th className="py-2 text-start">{t("Town")}</th><th className="py-2 text-start">{t("Product")}</th><th className="py-2 text-end">{t("Quantity")}</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {detail.lines.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">{t("No lines")}</td></tr>}
                  {detail.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="py-2 text-slate-800 dark:text-gray-100">{l.retailer}</td>
                      <td className="py-2 text-slate-600 dark:text-gray-300">{l.town ?? "—"}</td>
                      <td className="py-2 text-slate-700 dark:text-gray-200">{l.productName ?? "—"}<span className="block text-xs text-slate-500">{l.productCode ?? ""}</span></td>
                      <td className="whitespace-nowrap py-2 text-end text-slate-800 dark:text-gray-100">{qty(l.quantity)} <span className="text-xs text-slate-500">{l.unit ?? ""}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canReopen && detail.status === "SUBMITTED" && (
              <div className="flex justify-end border-t border-slate-100 p-4 dark:border-gray-800">
                <button type="button" onClick={() => setReopening(true)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">{t("Reopen for the dealer")}</button>
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog isOpen={reopening} title={t("Reopen this report?")} confirmLabel={t("Reopen")} cancelLabel={t("Cancel")}
        message={t("The dealer can change it in the portal and send it again. Until then it isn't counted.")} onConfirm={() => void reopen()} onCancel={() => setReopening(false)} />
    </>
  );
};

export default SecondarySales;
