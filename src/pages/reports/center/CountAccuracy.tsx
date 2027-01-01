import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, dateLabel, money } from "../../Invoice/invoiceShared";
import { ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { formatNumber } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";

interface Accuracy {
  key: string | null;
  label: string | null;
  counted: number;
  right: number;
  percent: number | null;
  skipped: number;
  shortValue: number;
  overValue: number;
  net: number;
}
interface Row {
  itemId: number;
  date: string;
  warehouseId: number;
  warehouseName?: string | null;
  productId: number;
  productCode?: string | null;
  productName?: string | null;
  batchNumber?: string | null;
  abcClass?: string | null;
  expected: number;
  counted: number;
  difference: number;
  missingSerials: number;
  extraSerials: number;
  value: number | null;
  booking?: string | null;
  countedByName?: string | null;
  decidedByName?: string | null;
}
interface Report {
  total: Accuracy;
  waiting: number;
  withoutCost: number;
  byWarehouse: Accuracy[];
  byClass: Accuracy[];
  byMonth: Accuracy[];
  rows: Row[];
}
type TableRow = Row & { id: string };
type GroupBy = "warehouse" | "class" | "month";
const MODULES = ["INVENTORY"];

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Count Accuracy": "دقة الجرد",
  "All warehouses": "كل المستودعات",
  "Counted right": "مطابق للدفاتر",
  "{right} of {counted} counts": "{right} من {counted}",
  "Stock short": "نقص المخزون",
  "Stock over": "زيادة المخزون",
  "Net": "الصافي",
  "Not counted in time": "لم يُجرد في وقته",
  "{n} waiting for approval": "{n} بانتظار الاعتماد",
  "Class": "الفئة",
  "Class {letter}": "الفئة {letter}",
  "Month": "الشهر",
  "By": "حسب",
  "Counted": "المعدود",
  "Right": "مطابق",
  "Accuracy": "الدقة",
  "Books": "الدفاتر",
  "Difference": "الفرق",
  "Counted by": "جرده",
  "Outcome": "النتيجة",
  "Booked": "سُجّل",
  "Waiting for approval": "بانتظار الاعتماد",
  "Booked, approved by {name}": "سُجّل، اعتمده {name}",
  "{missing} missing, {extra} extra": "{missing} مفقود، {extra} زائد",
  "Batch": "الدفعة",
  "Nothing was counted in this period": "لم يُجرد شيء في هذه الفترة",
  "Every count matched the books in this period": "طابقت كل عمليات الجرد الدفاتر في هذه الفترة",
  "Search products or batches": "ابحث في المنتجات أو الدفعات",
  "The count accuracy report could not be loaded": "تعذّر تحميل تقرير دقة الجرد",
  "{n} difference(s) have no cost, so they count with no value.": "{n} فرق بلا تكلفة، فتُحتسب بلا قيمة.",
  "From the cycle count lists of these days. Right: the count matched the books, or the difference was rejected because the count was wrong. Values are at the average cost when it was counted. Counts entered on Stock Count are not in it.":
    "من قوائم الجرد الدوري لهذه الأيام. «مطابق»: طابق الجرد الدفاتر، أو رُفض الفرق لأن الجرد كان خاطئًا. القيم بمتوسط التكلفة وقت الجرد. لا يشمل الجرد المُدخل في «جرد المخزون».",
};
const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const productName = (r: Row) => r.productName ?? r.productCode ?? `${t("Product")} #${r.productId}`;
const percent = (a: Accuracy) => (a.percent == null ? "—" : `${formatNumber(a.percent, 1)}%`);
const difference = (r: Row) => (r.missingSerials || r.extraSerials ? tx("{missing} missing, {extra} extra", { missing: r.missingSerials, extra: r.extraSerials })
  : `\u2066${r.difference > 0 ? "+" : ""}${formatNumber(r.difference, 0)}\u2069`);
const outcome = (r: Row) => (r.booking === "WAITING" ? tx("Waiting for approval") : r.decidedByName ? tx("Booked, approved by {name}", { name: r.decidedByName }) : tx("Booked"));

/** How often the books were right on the cycle count lists, and what the differences were worth (INV-2, backlog 9.3.13). */
const CountAccuracy: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "this-month"));
  const [warehouseId, setWarehouseId] = useState(params.get("warehouseId") ?? "");
  const [groupBy, setGroupBy] = useState<GroupBy>("warehouse");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<{ id: number; name?: string; code?: string; vendorOwned?: boolean }[]>([]);

  useEffect(() => {
    axios.get("/v1/api/inventory/warehouses").then((r) => {
      const list = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.content) ? r.data.content : [];
      setWarehouses(list.filter((w: { vendorOwned?: boolean }) => !w.vendorOwned));
    }).catch(() => setWarehouses([]));
  }, []);

  const load = useCallback(async () => {
    setListError(null);
    if (!period.from || !period.to) return;
    try {
      setLoading(true);
      const res = await axios.get<Report>("/v1/api/inventory/cycle-counts/accuracy", {
        params: { from: period.from, to: period.to, warehouseId: warehouseId || undefined }, skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data && Array.isArray(res.data.rows) ? res.data : null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, tx("The count accuracy report could not be loaded")));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, warehouseId]);
  useEffect(() => {
    void load();
  }, [load]);
  useSyncedParams(setParams, { from: period.from, to: period.to, warehouseId: warehouseId || undefined });

  const rows: TableRow[] = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: String(r.itemId) })), [report]);
  const total = report?.total;
  const groups = report ? { warehouse: report.byWarehouse, class: report.byClass, month: report.byMonth }[groupBy] : [];
  const groupName = { warehouse: t("Warehouse"), class: tx("Class"), month: tx("Month") }[groupBy];
  const groupLabel = (g: Accuracy) => (groupBy === "class" ? tx("Class {letter}", { letter: g.label ?? "" }) : g.label ?? "");
  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };

  const columns: ColumnDef<TableRow>[] = [
    { key: "date", label: "Date", sortable: true, render: (r) => <span className="text-sm">{dateLabel(r.date)}</span> },
    {
      key: "productName", label: "Product", sortable: true, sortValueGetter: productName,
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{productName(r)}</span>
          {r.batchNumber && <span className="block font-mono text-xs text-slate-500" dir="ltr">{r.batchNumber}</span>}
        </span>
      ),
    },
    { key: "warehouseName", label: "Warehouse", sortable: true, render: (r) => <span className="text-sm">{r.warehouseName}</span> },
    { key: "abcClass", label: tx("Class"), sortable: true, render: (r) => <span className="text-sm">{r.abcClass}</span> },
    { key: "expected", label: tx("Books"), ...right, render: (r) => <span className="text-sm">{formatNumber(r.expected, 0)}</span> },
    { key: "counted", label: tx("Counted"), ...right, render: (r) => <span className="text-sm">{formatNumber(r.counted, 0)}</span> },
    { key: "difference", label: tx("Difference"), ...right, render: (r) => <span className={`text-sm ${r.difference < 0 || r.missingSerials ? "text-red-600" : "text-green-700"}`}>{difference(r)}</span> },
    {
      key: "value", label: "Value", ...right, sortValueGetter: (r) => num(r.value),
      render: (r) => <span className={`text-sm font-semibold ${num(r.value) < 0 ? "text-red-600" : "text-slate-800"}`}>{r.value == null ? "—" : money(r.value)}</span>,
    },
    { key: "countedByName", label: tx("Counted by"), sortable: true, render: (r) => <span className="text-sm">{r.countedByName ?? "—"}</span> },
    { key: "booking", label: tx("Outcome"), sortable: true, sortValueGetter: outcome, render: (r) => <span className="text-sm">{outcome(r)}</span> },
  ];
  const exportColumns: ReportColumn<TableRow>[] = [
    { label: "Date", value: (r) => (r.id === "totals" ? t("Total") : dateLabel(r.date)) },
    { label: "Product", value: (r) => (r.id === "totals" ? "" : productName(r)) },
    { label: "Code", value: (r) => r.productCode ?? "" },
    { label: tx("Batch"), value: (r) => r.batchNumber ?? "" },
    { label: "Warehouse", value: (r) => r.warehouseName ?? "" },
    { label: tx("Class"), value: (r) => r.abcClass ?? "" },
    { label: tx("Books"), value: (r) => (r.id === "totals" ? "" : r.expected), format: "number" },
    { label: tx("Counted"), value: (r) => (r.id === "totals" ? "" : r.counted), format: "number" },
    { label: tx("Difference"), value: (r) => (r.id === "totals" ? "" : r.difference), format: "number" },
    { label: "Value", value: (r) => (r.value == null ? "" : num(r.value)), format: "money" },
    { label: tx("Counted by"), value: (r) => r.countedByName ?? "" },
    { label: tx("Outcome"), value: (r) => (r.id === "totals" ? "" : outcome(r)) },
  ];
  const totalsRow: TableRow | undefined = total ? {
    id: "totals", itemId: 0, date: "", warehouseId: 0, productId: 0, expected: 0, counted: 0, difference: 0, missingSerials: 0, extraSerials: 0, value: num(total.net),
  } : undefined;
  const TH = "px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500";
  const empty = tx(total && total.counted > 0 ? "Every count matched the books in this period" : "Nothing was counted in this period");

  return (
    <>
      <PageMeta title={tx("Count Accuracy")} description="How often the books were right on the cycle count lists" />
      <PageBreadcrumb pageTitle={tx("Count Accuracy")} />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: tx("Count Accuracy"), period, columns: exportColumns, rows, totals: totalsRow }} />}>
          <PeriodPicker value={period} onChange={setPeriod} />
          <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={warehouseId} aria-label={t("Warehouse")} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">{tx("All warehouses")}</option>
            {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.name ?? w.code}</option>)}
          </select>
        </FilterBar>

        <ReportWarnings warnings={report?.withoutCost ? [tx("{n} difference(s) have no cost, so they count with no value.", { n: report.withoutCost })] : []} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <TotalCard label={tx("Counted right")} tone="cyan" value={total ? percent(total) : "—"} hint={tx("{right} of {counted} counts", { right: total?.right ?? 0, counted: total?.counted ?? 0 })} />
          <TotalCard label={tx("Stock short")} tone="red" value={money(total?.shortValue)} />
          <TotalCard label={tx("Stock over")} tone="green" value={money(total?.overValue)} />
          <TotalCard label={tx("Net")} tone={num(total?.net) < 0 ? "red" : "slate"} value={money(total?.net)} hint={report?.waiting ? tx("{n} waiting for approval", { n: report.waiting }) : undefined} />
          <TotalCard label={tx("Not counted in time")} tone="slate" value={formatNumber(total?.skipped ?? 0, 0)} />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {tx("By")}
          {(["warehouse", "class", "month"] as GroupBy[]).map((g) => (
            <button key={g} type="button" aria-pressed={groupBy === g} onClick={() => setGroupBy(g)}
              className={`filter-button rounded-full px-3 py-1 text-xs font-medium ${groupBy === g ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              {g === "warehouse" ? t("Warehouse") : tx(g === "class" ? "Class" : "Month")}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className={`${TH} text-start`}>{groupName}</th>
                {["Counted", "Right", "Accuracy", "Stock short", "Stock over", "Net", "Not counted in time"].map((h) => <th key={h} className={`${TH} text-end`}>{tx(h)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groups.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-400">{loading ? t("Loading…") : tx("Nothing was counted in this period")}</td></tr>}
              {groups.map((g) => (
                <tr key={g.key}>
                  <td className="px-3 py-2 font-medium text-slate-800">{groupLabel(g)}</td>
                  <td className="px-3 py-2 text-end">{formatNumber(g.counted, 0)}</td>
                  <td className="px-3 py-2 text-end">{formatNumber(g.right, 0)}</td>
                  <td className="px-3 py-2 text-end font-semibold text-slate-900">{percent(g)}</td>
                  <td className="px-3 py-2 text-end text-red-600">{money(g.shortValue)}</td>
                  <td className="px-3 py-2 text-end text-green-700">{money(g.overValue)}</td>
                  <td className="px-3 py-2 text-end">{money(g.net)}</td>
                  <td className="px-3 py-2 text-end">{formatNumber(g.skipped, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500">
          {tx("From the cycle count lists of these days. Right: the count matched the books, or the difference was rejected because the count was wrong. Values are at the average cost when it was counted. Counts entered on Stock Count are not in it.")}
        </p>

        <ReusableTable data={rows} loadError={listError} onRetry={load} columns={columns} pageSize={25} loading={loading} searchable searchFields={["productName", "productCode", "batchNumber"]}
          searchPlaceholder={tx("Search products or batches")}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <CheckCircleIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{empty}</p>
            </div>
          } />
      </div>
    </>
  );
};

export default CountAccuracy;
