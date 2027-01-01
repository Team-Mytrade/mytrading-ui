import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArchiveBoxXMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, dateLabel, money } from "../../Invoice/invoiceShared";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { useUserDirectory } from "../../../access/useUserDirectory";
import { language, t } from "../../../i18n/i18n";

interface LossRow {
  movementId: number;
  date: string;
  reference?: string | null;
  reason: string;
  countReference?: string | null;
  productId: number;
  productCode?: string | null;
  productName?: string | null;
  warehouseId: number;
  warehouseCode?: string | null;
  warehouseName?: string | null;
  batchNumber?: string | null;
  serial?: string | null;
  userId?: string | null;
  loss: boolean;
  quantity: number;
  value: number;
}

interface Group {
  key: string;
  label: string;
  entries: number;
  lostQuantity: number;
  lostValue: number;
  foundQuantity: number;
  foundValue: number;
  net: number;
}

interface StockLossReport {
  rows: LossRow[];
  byReason: Group[];
  byProduct: Group[];
  byWarehouse: Group[];
  byPerson: Group[];
  lostQuantity: number;
  lostValue: number;
  foundQuantity: number;
  foundValue: number;
  net: number;
  warnings: string[];
}

interface Warehouse {
  id: number;
  name?: string;
  code?: string;
  active?: boolean;
  vendorOwned?: boolean;
}

type Row = LossRow & { id: string };
type GroupBy = "reason" | "product" | "warehouse" | "person";
const MODULES = ["INVENTORY"];

const REASONS: Record<string, string> = {
  DAMAGED_PRODUCTS: "Damaged",
  LOST_PRODUCTS: "Lost",
  EXPIRED_PRODUCTS: "Expired",
  PHYSICAL_STOCK_COUNT: "Count difference",
  INVENTORY_AUDIT: "Inventory audit",
  MANUAL_CORRECTION: "Manual correction",
  STOCK_LEVEL_SCREEN: "Stock Level screen",
};

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Stock Loss": "خسائر المخزون",
  "Damaged": "تالف",
  "Lost": "مفقود",
  "Expired": "منتهي الصلاحية",
  "Count difference": "فرق الجرد",
  "Inventory audit": "تدقيق المخزون",
  "Manual correction": "تصحيح يدوي",
  "Stock Level screen": "شاشة مستوى المخزون",
  "All reasons": "كل الأسباب",
  "All warehouses": "كل المستودعات",
  "Stock lost": "المخزون المفقود",
  "Stock found": "المخزون الموجود",
  "Net": "الصافي",
  "Write-offs": "الشطب",
  "Lost by": "المفقود حسب",
  "Reason": "السبب",
  "Person": "الشخص",
  "Batch / serial": "الدفعة / الرقم التسلسلي",
  "Entered by": "أدخلها",
  "No stock was written off or found in this period": "لم يُشطب أو يُعثر على أي مخزون في هذه الفترة",
  "Search products, references or batches": "ابحث في المنتجات أو المراجع أو الدفعات",
  "{n} entries": "{n} قيود",
  "Stock written off or found in the period, from stock adjustments, stock counts, damage issues and corrections on the Stock Level screen, at the average cost it left or came in at. Opening stock is not counted. Net is what was found less what was lost.":
    "المخزون المشطوب أو الموجود في الفترة، من تسويات المخزون والجرد وصرف التالف والتصحيحات على شاشة مستوى المخزون، بمتوسط التكلفة الذي خرج أو دخل به. لا يُحتسب المخزون الافتتاحي. الصافي هو الموجود ناقص المفقود.",
};
const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const reasonLabel = (r: string) => tx(REASONS[r] ?? r);
const productName = (r: LossRow) => r.productName ?? r.productCode ?? `${t("Product")} #${r.productId}`;

/** Stock written off or found in a period, by reason, product, warehouse and person (backlog 9.1.15, INV-7). */
const StockLoss: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "this-month"));
  const [warehouseId, setWarehouseId] = useState(params.get("warehouseId") ?? "");
  const [reason, setReason] = useState(params.get("reason") ?? "");
  const [groupBy, setGroupBy] = useState<GroupBy>("reason");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<StockLossReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const { users } = useUserDirectory();

  useEffect(() => {
    axios.get("/v1/api/inventory/warehouses").then((r) => {
      const list: Warehouse[] = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.content) ? r.data.content : [];
      setWarehouses(list.filter((w) => !w.vendorOwned));
    }).catch(() => setWarehouses([]));
  }, []);

  const load = useCallback(async () => {
    setListError(null);
    if (!period.from || !period.to) return;
    try {
      setLoading(true);
      const res = await axios.get<StockLossReport>("/v1/api/inventory/reports/stock-loss", {
        params: { from: period.from, to: period.to, warehouseId: warehouseId || undefined, reason: reason || undefined },
        skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data && Array.isArray(res.data.rows) ? res.data : null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the stock loss report"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, warehouseId, reason]);

  useEffect(() => {
    load();
  }, [load]);

  useSyncedParams(setParams, { from: period.from, to: period.to, warehouseId: warehouseId || undefined, reason: reason || undefined });

  const person = useCallback((userId?: string | null) => {
    if (!userId) return "—";
    const u = users.find((x) => x.userId === userId || x.username === userId);
    return u ? u.fullName || u.username : userId;
  }, [users]);

  const rows: Row[] = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: String(r.movementId) })), [report]);
  const groups = report ? { reason: report.byReason, product: report.byProduct, warehouse: report.byWarehouse, person: report.byPerson }[groupBy] : [];
  const groupLabel = (g: Group) => (groupBy === "reason" ? reasonLabel(g.key) : groupBy === "person" ? person(g.key) : g.label);
  const chart = (groups ?? []).filter((g) => num(g.lostValue) > 0).slice(0, 12)
    .map((g) => ({ key: g.key, label: groupLabel(g), value: num(g.lostValue), display: `${money(g.lostValue)} · ${num(g.lostQuantity).toLocaleString()}` }));
  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };

  const columns: ColumnDef<Row>[] = [
    { key: "date", label: "Date", sortable: true, render: (r) => <span className="text-sm">{dateLabel(r.date)}</span> },
    {
      key: "reason",
      label: tx("Reason"),
      sortable: true,
      sortValueGetter: (r) => reasonLabel(r.reason),
      render: (r) => (
        <span className="text-sm">
          <span className={r.loss ? "font-medium text-red-600" : "font-medium text-green-700"}>{reasonLabel(r.reason)}</span>
          <span className="block font-mono text-xs text-slate-500" dir="ltr">{r.countReference ?? r.reference ?? ""}</span>
        </span>
      ),
    },
    {
      key: "productName",
      label: "Product",
      sortable: true,
      sortValueGetter: (r) => productName(r),
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{productName(r)}</span>
          {(r.batchNumber || r.serial) && <span className="block font-mono text-xs text-slate-500" dir="ltr">{[r.batchNumber, r.serial].filter(Boolean).join(" · ")}</span>}
        </span>
      ),
    },
    { key: "warehouseName", label: "Warehouse", sortable: true, render: (r) => <span className="text-sm">{r.warehouseName ?? r.warehouseCode}</span> },
    { key: "userId", label: tx("Entered by"), sortable: true, sortValueGetter: (r) => person(r.userId), render: (r) => <span className="text-sm">{person(r.userId)}</span> },
    {
      key: "quantity",
      label: "Quantity",
      ...right,
      sortValueGetter: (r) => (r.loss ? -r.quantity : r.quantity),
      render: (r) => <span className={`text-sm ${r.loss ? "text-red-600" : "text-green-700"}`}>{r.loss ? "−" : "+"}{num(r.quantity).toLocaleString()}</span>,
    },
    {
      key: "value",
      label: "Value",
      ...right,
      sortValueGetter: (r) => (r.loss ? -num(r.value) : num(r.value)),
      render: (r) => <span className={`text-sm font-semibold ${r.loss ? "text-red-600" : "text-green-700"}`}>{r.loss ? "−" : "+"}{money(r.value)}</span>,
    },
  ];

  const signed = (r: Row, v: number) => (r.id === "totals" ? v : r.loss ? -v : v);
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Date", value: (r) => (r.id === "totals" ? t("Total") : dateLabel(r.date)) },
    { label: tx("Reason"), value: (r) => (r.id === "totals" ? "" : reasonLabel(r.reason)) },
    { label: "Reference", value: (r) => r.countReference ?? r.reference ?? "" },
    { label: "Product", value: (r) => (r.id === "totals" ? "" : productName(r)) },
    { label: "Code", value: (r) => r.productCode ?? "" },
    { label: tx("Batch / serial"), value: (r) => [r.batchNumber, r.serial].filter(Boolean).join(" · ") },
    { label: "Warehouse", value: (r) => r.warehouseName ?? r.warehouseCode ?? "" },
    { label: tx("Entered by"), value: (r) => (r.id === "totals" ? "" : person(r.userId)) },
    { label: "Quantity", value: (r) => signed(r, num(r.quantity)), format: "number" },
    { label: "Value", value: (r) => signed(r, num(r.value)), format: "money" },
  ];
  const totalsRow: Row | undefined = report ? {
    id: "totals", movementId: 0, date: "", reason: "", productId: 0, warehouseId: 0, loss: false,
    quantity: num(report.foundQuantity) - num(report.lostQuantity), value: num(report.net),
  } : undefined;

  return (
    <>
      <PageMeta title={tx("Stock Loss")} description="Stock written off or found, by reason, product, warehouse and person" />
      <PageBreadcrumb pageTitle={tx("Stock Loss")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: tx("Stock Loss"), period, columns: exportColumns, rows, totals: totalsRow }} />}>
          <PeriodPicker value={period} onChange={setPeriod} />
          <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={warehouseId} aria-label={t("Warehouse")}
            onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">{tx("All warehouses")}</option>
            {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.name ?? w.code}</option>)}
          </select>
          <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={reason} aria-label={tx("Reason")}
            onChange={(e) => setReason(e.target.value)}>
            <option value="">{tx("All reasons")}</option>
            {Object.keys(REASONS).map((r) => <option key={r} value={r}>{reasonLabel(r)}</option>)}
          </select>
        </FilterBar>

        <ReportWarnings warnings={report?.warnings} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Stock lost")} tone="red" value={money(report?.lostValue)} hint={num(report?.lostQuantity).toLocaleString()} />
          <TotalCard label={tx("Stock found")} tone="green" value={money(report?.foundValue)} hint={num(report?.foundQuantity).toLocaleString()} />
          <TotalCard label={tx("Net")} tone={num(report?.net) < 0 ? "red" : "slate"} value={money(report?.net)} />
          <TotalCard label={tx("Write-offs")} tone="cyan" value={String(rows.filter((r) => r.loss).length)} hint={tx("{n} entries", { n: rows.length })} />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {tx("Lost by")}
          {(["reason", "product", "warehouse", "person"] as GroupBy[]).map((g) => (
            <button key={g} type="button" onClick={() => setGroupBy(g)}
              className={`filter-button rounded-full px-3 py-1 text-xs font-medium ${groupBy === g ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              {g === "reason" ? tx("Reason") : g === "product" ? t("Product") : g === "warehouse" ? t("Warehouse") : tx("Person")}
            </button>
          ))}
        </div>
        <BarList title={`${tx("Stock lost")} · ${groupBy === "reason" ? tx("Reason") : groupBy === "product" ? t("Product") : groupBy === "warehouse" ? t("Warehouse") : tx("Person")}`}
          rows={chart} empty={loading ? "Loading…" : tx("No stock was written off or found in this period")} />

        <p className="text-xs text-slate-500">
          {tx("Stock written off or found in the period, from stock adjustments, stock counts, damage issues and corrections on the Stock Level screen, at the average cost it left or came in at. Opening stock is not counted. Net is what was found less what was lost.")}
        </p>

        <ReusableTable
          data={rows}
          loadError={listError}
          onRetry={load}
          columns={columns}
          pageSize={25}
          loading={loading}
          searchable
          searchFields={["productName", "productCode", "reference", "countReference", "batchNumber"]}
          searchPlaceholder={tx("Search products, references or batches")}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <ArchiveBoxXMarkIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{tx("No stock was written off or found in this period")}</p>
            </div>
          }
        />
      </div>
    </>
  );
};

export default StockLoss;
