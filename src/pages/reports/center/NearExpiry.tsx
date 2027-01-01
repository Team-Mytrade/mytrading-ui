import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ClockIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, dateLabel, money } from "../../Invoice/invoiceShared";
import { BarList, ExportButtons, ReportColumn, ReportWarnings, TotalCard, num } from "./reportKit";
import { language, t } from "../../../i18n/i18n";
import ExpiryActions from "../../../smartchecks/ExpiryActions";

interface ExpiryRow {
  productId: number;
  productCode?: string | null;
  productName?: string | null;
  batchNumber: string;
  warehouseId: number;
  warehouseCode?: string | null;
  warehouseName?: string | null;
  expiryDate: string;
  daysLeft: number;
  band: string;
  quantity: number;
  reserved: number;
  value: number;
}

interface Band {
  band: string;
  batches: number;
  quantity: number;
  value: number;
}

interface NearExpiryReport {
  asOf: string;
  withinDays: number;
  rows: ExpiryRow[];
  bands: Band[];
  quantity: number;
  value: number;
  warnings: string[];
}

interface Warehouse {
  id: number;
  name?: string;
  code?: string;
  active?: boolean;
  vendorOwned?: boolean;
}

type Row = ExpiryRow & { id: string };
const MODULES = ["INVENTORY"];
const DAYS = [30, 60, 90, 180, 365];

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Near-Expiry Stock": "المخزون القريب من الانتهاء",
  "Expired": "منتهية",
  "0–30 days left": "متبقٍ 0–30 يومًا",
  "31–60 days left": "متبقٍ 31–60 يومًا",
  "61–90 days left": "متبقٍ 61–90 يومًا",
  "91–180 days left": "متبقٍ 91–180 يومًا",
  "181–365 days left": "متبقٍ 181–365 يومًا",
  "Expiring within": "تنتهي خلال",
  "{n} days": "{n} يومًا",
  "All warehouses": "كل المستودعات",
  "Batch": "الدفعة",
  "Expires": "تنتهي في",
  "Days left": "الأيام المتبقية",
  "expired {n} days ago": "انتهت قبل {n} يومًا",
  "Expired stock": "المخزون المنتهي",
  "Expiring in 30 days": "ينتهي خلال 30 يومًا",
  "Batch stock at risk": "مخزون الدفعات المعرّض",
  "Value by days left": "القيمة حسب الأيام المتبقية",
  "No batch stock expires in this window": "لا ينتهي أي مخزون دفعات في هذه الفترة",
  "Batch stock in your own warehouses that has expired or expires within the days chosen, first-expiring first, at the warehouse's average cost. Expired stock can't be dispatched: write it off with a stock adjustment or return it to the vendor. Dispatch takes the first-expiring batches, so stock here goes out first.":
    "مخزون الدفعات في مستودعاتك الذي انتهى أو ينتهي خلال الأيام المختارة، الأقرب انتهاءً أولًا، بمتوسط تكلفة المستودع. لا يمكن إرسال المخزون المنتهي: اشطبه بتسوية مخزون أو أرجعه إلى المورد. يأخذ الإرسال أقرب الدفعات انتهاءً، فيخرج هذا المخزون أولًا.",
  "Search products or batches": "ابحث في المنتجات أو الدفعات",
  "of which reserved": "منها محجوز",
};
const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const BAND_LABELS: Record<string, string> = {
  EXPIRED: "Expired",
  "0-30": "0–30 days left",
  "31-60": "31–60 days left",
  "61-90": "61–90 days left",
  "91-180": "91–180 days left",
  "181-365": "181–365 days left",
};
const bandLabel = (b: string) => tx(BAND_LABELS[b] ?? b);
const name = (r: ExpiryRow) => r.productName ?? r.productCode ?? `${t("Product")} #${r.productId}`;
const left = (r: ExpiryRow) => (r.daysLeft < 0 ? tx("expired {n} days ago", { n: -r.daysLeft }) : tx("{n} days", { n: r.daysLeft }));

/** Batch stock expired or expiring soon (backlog 9.1.4, INV-3), by warehouse, first-expiring first. */
const NearExpiry: React.FC = () => {
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<NearExpiryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [days, setDays] = useState(90);
  const [warehouseId, setWarehouseId] = useState("");
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  useEffect(() => {
    axios.get("/v1/api/inventory/warehouses").then((r) => {
      const list: Warehouse[] = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.content) ? r.data.content : [];
      setWarehouses(list.filter((w) => w.active !== false && !w.vendorOwned));
    }).catch(() => setWarehouses([]));
  }, []);

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<NearExpiryReport>("/v1/api/inventory/reports/near-expiry", {
        params: { days, warehouseId: warehouseId || undefined }, skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data && Array.isArray(res.data.rows) ? res.data : null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the near-expiry stock"));
    } finally {
      setLoading(false);
    }
  }, [days, warehouseId]);

  useEffect(() => {
    load();
  }, [load]);

  const rows: Row[] = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: `${r.batchNumber}|${r.warehouseId}` })), [report]);
  const bands = report?.bands ?? [];
  const byBand = (band: string) => (report?.bands ?? []).find((b) => b.band === band);
  const chart = bands.filter((b) => b.batches > 0 || b.band === "EXPIRED")
    .map((b) => ({ key: b.band, label: bandLabel(b.band), value: num(b.value), display: `${money(b.value)} · ${num(b.quantity).toLocaleString()}` }));
  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };

  const columns: ColumnDef<Row>[] = [
    {
      key: "productName",
      label: "Product",
      sortable: true,
      sortValueGetter: (r) => name(r),
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{name(r)}</span>
          {r.productCode && r.productName && <span className="block text-xs text-slate-500">{r.productCode}</span>}
        </span>
      ),
    },
    { key: "batchNumber", label: tx("Batch"), sortable: true, render: (r) => <span className="font-mono text-sm" dir="ltr">{r.batchNumber}</span> },
    { key: "warehouseName", label: "Warehouse", sortable: true, render: (r) => <span className="text-sm">{r.warehouseName ?? r.warehouseCode}</span> },
    {
      key: "daysLeft",
      label: tx("Expires"),
      ...right,
      sortValueGetter: (r) => r.daysLeft,
      render: (r) => (
        <span className="text-sm">
          <span className={r.daysLeft < 0 ? "font-semibold text-red-600" : r.daysLeft <= 30 ? "font-medium text-amber-600" : "text-slate-700"}>{dateLabel(r.expiryDate)}</span>
          <span className="block text-xs text-slate-500">{left(r)}</span>
        </span>
      ),
    },
    {
      key: "quantity",
      label: "Quantity",
      ...right,
      render: (r) => (
        <span className="text-sm">
          {num(r.quantity).toLocaleString()}
          {r.reserved > 0 && <span className="block text-xs text-slate-500">{tx("of which reserved")} {num(r.reserved).toLocaleString()}</span>}
        </span>
      ),
    },
    { key: "value", label: "Value", ...right, sortValueGetter: (r) => num(r.value), render: (r) => <span className="text-sm font-semibold">{money(r.value)}</span> },
  ];

  const exportColumns: ReportColumn<Row>[] = [
    { label: "Product", value: (r) => (r.id === "totals" ? t("Total") : name(r)) },
    { label: "Code", value: (r) => r.productCode ?? "" },
    { label: tx("Batch"), value: (r) => r.batchNumber ?? "" },
    { label: "Warehouse", value: (r) => r.warehouseName ?? r.warehouseCode ?? "" },
    { label: tx("Expires"), value: (r) => (r.expiryDate ? dateLabel(r.expiryDate) : "") },
    { label: tx("Days left"), value: (r) => (r.id === "totals" ? "" : r.daysLeft), format: "number" },
    { label: "Quantity", value: (r) => num(r.quantity), format: "number" },
    { label: "Value", value: (r) => num(r.value), format: "money" },
  ];
  const totalsRow: Row | undefined = report ? {
    id: "totals", productId: 0, batchNumber: "", warehouseId: 0, expiryDate: "", daysLeft: 0, band: "", quantity: report.quantity,
    reserved: 0, value: report.value,
  } : undefined;
  const asOf = report?.asOf ?? "";
  const soon = byBand("0-30");

  return (
    <>
      <PageMeta title={tx("Near-Expiry Stock")} description="Batch stock expired or expiring soon" />
      <PageBreadcrumb pageTitle={tx("Near-Expiry Stock")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <label className="flex items-center gap-2">
              {tx("Expiring within")}
              <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {DAYS.map((d) => <option key={d} value={d}>{tx("{n} days", { n: d })}</option>)}
              </select>
            </label>
            <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={warehouseId} aria-label={t("Warehouse")}
              onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">{tx("All warehouses")}</option>
              {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.name ?? w.code}</option>)}
            </select>
            <span>{`${t("as of")} ${dateLabel(asOf)}`}</span>
          </div>
          <ExportButtons modules={MODULES} disabled={loading || rows.length === 0}
            report={{ title: tx("Near-Expiry Stock"), period: { preset: "custom", from: asOf, to: asOf }, columns: exportColumns, rows, totals: totalsRow }} />
        </div>

        <ReportWarnings warnings={report?.warnings} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Batch stock at risk")} tone="cyan" value={money(report?.value)} hint={tx("{n} days", { n: days })} />
          <TotalCard label={tx("Expired stock")} tone="red" value={money(byBand("EXPIRED")?.value)} hint={`${num(byBand("EXPIRED")?.quantity).toLocaleString()}`} />
          <TotalCard label={tx("Expiring in 30 days")} tone="red" value={money(soon?.value)} hint={`${num(soon?.quantity).toLocaleString()}`} />
          <TotalCard label={tx("Batch")} value={String(rows.length)} />
        </div>

        <BarList title={tx("Value by days left")} rows={chart} empty={loading ? "Loading…" : tx("No batch stock expires in this window")} />

        <p className="text-xs text-slate-500">
          {tx("Batch stock in your own warehouses that has expired or expires within the days chosen, first-expiring first, at the warehouse's average cost. Expired stock can't be dispatched: write it off with a stock adjustment or return it to the vendor. Dispatch takes the first-expiring batches, so stock here goes out first.")}
        </p>

        <ExpiryActions days={days} warehouseId={warehouseId} />

        <ReusableTable
          data={rows}
          loadError={listError}
          onRetry={load}
          columns={columns}
          pageSize={25}
          loading={loading}
          searchable
          searchFields={["productName", "productCode", "batchNumber"]}
          searchPlaceholder={tx("Search products or batches")}
          defaultSortKey="daysLeft"
          defaultSortOrder="asc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <ClockIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{tx("No batch stock expires in this window")}</p>
            </div>
          }
        />
      </div>
    </>
  );
};

export default NearExpiry;
