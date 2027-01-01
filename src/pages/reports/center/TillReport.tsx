import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { CalculatorIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError, money } from "../../Invoice/invoiceShared";
import { BAND_USER, bandApproverLabel } from "../../Sales/pos/DiscountBand";
import { ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { useUserDirectory } from "../../../access/useUserDirectory";
import { language, t } from "../../../i18n/i18n";
import PosStaffing from "../../../smartchecks/PosStaffing";

interface TillRow {
  tillId: number;
  tillCode?: string | null;
  tillName?: string | null;
  currencyCode?: string | null;
  sales: number;
  grossSales: number;
  netSales: number;
  discounts: number;
  overrides: number;
  returns: number;
  refunds: number;
  shifts: number;
  cashDifference: number;
  cost?: number | null;
  margin?: number | null;
  marginPercent?: number | null;
}

interface CashierRow {
  cashier: string;
  sales: number;
  grossSales: number;
  discounts: number;
  discountedLines: number;
  overrides: number;
  returns: number;
  refunds: number;
  returnsAwaitingApproval: number;
  returnsRejected: number;
  shifts: number;
  cashDifference: number;
  shortages: number;
}

interface ShiftRow {
  shiftId: number;
  tillId: number;
  tillCode?: string | null;
  openedBy?: string | null;
  openedAt?: string | null;
  closedBy?: string | null;
  closedAt?: string | null;
  status: string;
  openingCash?: number | null;
  expectedCash?: number | null;
  countedCash?: number | null;
  cashDifference?: number | null;
  sales: number;
  grossSales: number;
}

interface OverrideRow {
  saleId: number;
  saleNumber: string;
  soldAt?: string | null;
  tillCode?: string | null;
  cashier?: string | null;
  approvedBy?: string | null;
  productCode?: string | null;
  productName?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  discount?: number | null;
  lineTotal?: number | null;
}

interface Report {
  companyCurrency?: string | null;
  tills: TillRow[];
  cashiers: CashierRow[];
  shifts: ShiftRow[];
  overrides: OverrideRow[];
  sales: number;
  grossSales: number;
  discounts: number;
  overrideCount: number;
  returns: number;
  refunds: number;
  cashDifference: number;
  margin?: number | null;
  marginPercent?: number | null;
  warnings: string[];
}

interface Till {
  id: number;
  code?: string;
  name?: string;
}

type Tab = "tills" | "cashiers" | "shifts" | "overrides";
const MODULES = ["SALES"];

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Till Report": "تقرير الصناديق",
  "What the goods cost could not be read from inventory, so the margin is not shown.": "تعذّرت قراءة تكلفة البضاعة من المخزون، لذا لا يظهر الهامش.",
  "Some goods left stock with no cost, so the margin leaves out the sales they were in.": "خرجت بعض البضائع من المخزون دون تكلفة، لذا لا يشمل الهامش المبيعات التي كانت فيها.",
  "Tills selling in another currency than the company's show no margin.": "الصناديق التي تبيع بعملة غير عملة الشركة لا يظهر لها هامش.",
  "These tills sell in different currencies and their totals are added as they are. Choose one till for exact totals.": "تبيع هذه الصناديق بعملات مختلفة وتُجمع إجمالياتها كما هي. اختر صندوقًا واحدًا لإجماليات دقيقة.",
  "All tills": "كل الصناديق",
  "Tills": "الصناديق",
  "Till": "الصندوق",
  "Cashiers": "أمناء الصندوق",
  "Cashier": "أمين الصندوق",
  "Shifts": "الورديات",
  "Price overrides": "تجاوزات السعر",
  "Sales": "المبيعات",
  "Net sales": "صافي المبيعات",
  "Discounts": "الخصومات",
  "Overrides": "التجاوزات",
  "Returns": "المرتجعات",
  "Refunds": "المبالغ المستردة",
  "Cash difference": "فرق النقد",
  "Shortages": "العجز",
  "Margin": "الهامش",
  "Cost": "التكلفة",
  "Opened": "فُتحت",
  "Closed": "أُغلقت",
  "Opening cash": "النقد الافتتاحي",
  "Expected": "المتوقع",
  "Counted": "المعدود",
  "Approved by": "وافق عليه",
  "Sale": "البيع",
  "Open": "مفتوحة",
  "awaiting approval": "بانتظار الموافقة",
  "rejected": "مرفوضة",
  "lines": "بنود",
  "Nothing was sold at the tills in this period": "لم يُبع شيء في الصناديق خلال هذه الفترة",
  "Sales at the tills in the period, by till and by cashier: discounts given, prices a supervisor lowered, counter returns (a till sale is never voided, it is returned), each shift's cash difference and the margin (sales net of tax less what the goods cost). Margin is shown only for tills selling in the company's currency; returns are not taken off it.":
    "مبيعات الصناديق في الفترة، حسب الصندوق وأمين الصندوق: الخصومات الممنوحة، والأسعار التي خفّضها مشرف، ومرتجعات الكاونتر (لا يُلغى بيع الصندوق بل يُرجع)، وفرق النقد في كل وردية، والهامش (المبيعات دون الضريبة ناقص تكلفة البضاعة). يظهر الهامش فقط للصناديق التي تبيع بعملة الشركة؛ ولا تُخصم المرتجعات منه.",
};
const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const pct = (v?: number | null) => (v == null ? "—" : `${num(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`);
const when = (v?: string | null) => (v ? new Date(v).toLocaleString(language() === "ar" ? "ar" : undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");
const diffClass = (v?: number | null) => (v == null || num(v) === 0 ? "text-slate-700" : num(v) < 0 ? "font-semibold text-red-600" : "font-semibold text-amber-600");

/** Till report (backlog 9.1.17, POS-5): sales, discounts, overrides, returns, cash differences and margin per till and cashier. */
const TillReport: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "this-month"));
  const [tillId, setTillId] = useState(params.get("tillId") ?? "");
  const [tab, setTab] = useState<Tab>("tills");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [tills, setTills] = useState<Till[]>([]);
  const { users } = useUserDirectory();

  useEffect(() => {
    axios.get("/v1/api/sales/pos/tills").then((r) => setTills(Array.isArray(r.data) ? r.data : [])).catch(() => setTills([]));
  }, []);

  const load = useCallback(async () => {
    setListError(null);
    if (!period.from || !period.to) return;
    try {
      setLoading(true);
      const res = await axios.get<Report>("/v1/api/sales/pos/report", {
        params: { from: period.from, to: period.to, tillId: tillId || undefined }, skipSessionExpiredHandling: true,
      } as object);
      setReport(res.data && Array.isArray(res.data.tills) ? res.data : null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the till report"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, tillId]);

  useEffect(() => {
    load();
  }, [load]);

  useSyncedParams(setParams, { from: period.from, to: period.to, tillId: tillId || undefined });

  const person = useCallback((name?: string | null) => {
    if (!name) return "—";
    if (name === BAND_USER) return bandApproverLabel();
    const u = users.find((x) => x.username === name || x.userId === name);
    return u?.fullName || name;
  }, [users]);

  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const cell = (v: React.ReactNode, cls = "text-slate-700") => <span className={`text-sm ${cls}`}>{v}</span>;

  const tillRows = useMemo(() => (report?.tills ?? []).map((r) => ({ ...r, id: String(r.tillId) })), [report]);
  const cashierRows = useMemo(() => (report?.cashiers ?? []).map((r) => ({ ...r, id: r.cashier || "—" })), [report]);
  const shiftRows = useMemo(() => (report?.shifts ?? []).map((r) => ({ ...r, id: String(r.shiftId) })), [report]);
  const overrideRows = useMemo(() => (report?.overrides ?? []).map((r, i) => ({ ...r, id: `${r.saleId}-${i}` })), [report]);

  const tillColumns: ColumnDef<TillRow & { id: string }>[] = [
    {
      key: "tillCode", label: tx("Till"), sortable: true,
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{r.tillName ?? r.tillCode}</span>
          <span className="block text-xs text-slate-500">{[r.tillCode, r.currencyCode].filter(Boolean).join(" · ")}</span>
        </span>
      ),
    },
    { key: "sales", label: tx("Sales"), ...right, render: (r) => cell(num(r.sales).toLocaleString()) },
    { key: "grossSales", label: "Total", ...right, sortValueGetter: (r) => num(r.grossSales), render: (r) => cell(money(r.grossSales), "font-semibold text-slate-900") },
    { key: "discounts", label: tx("Discounts"), ...right, sortValueGetter: (r) => num(r.discounts), render: (r) => cell(money(r.discounts)) },
    { key: "overrides", label: tx("Overrides"), ...right, render: (r) => cell(r.overrides, r.overrides > 0 ? "font-semibold text-amber-600" : "text-slate-700") },
    { key: "refunds", label: tx("Returns"), ...right, sortValueGetter: (r) => num(r.refunds), render: (r) => <span className="text-sm">{money(r.refunds)}<span className="block text-xs text-slate-500">{r.returns}</span></span> },
    { key: "cashDifference", label: tx("Cash difference"), ...right, sortValueGetter: (r) => num(r.cashDifference), render: (r) => cell(money(r.cashDifference), diffClass(r.cashDifference)) },
    {
      key: "margin", label: tx("Margin"), ...right, sortValueGetter: (r) => num(r.margin),
      render: (r) => (r.margin == null ? cell("—", "text-slate-400")
        : <span className="text-sm"><span className="font-semibold text-slate-900">{money(r.margin)}</span><span className="block text-xs text-slate-500">{pct(r.marginPercent)}</span></span>),
    },
  ];

  const cashierColumns: ColumnDef<CashierRow & { id: string }>[] = [
    { key: "cashier", label: tx("Cashier"), sortable: true, sortValueGetter: (r) => person(r.cashier), render: (r) => cell(person(r.cashier), "font-semibold text-slate-900") },
    { key: "sales", label: tx("Sales"), ...right, render: (r) => cell(num(r.sales).toLocaleString()) },
    { key: "grossSales", label: "Total", ...right, sortValueGetter: (r) => num(r.grossSales), render: (r) => cell(money(r.grossSales), "font-semibold text-slate-900") },
    { key: "discounts", label: tx("Discounts"), ...right, sortValueGetter: (r) => num(r.discounts), render: (r) => <span className="text-sm">{money(r.discounts)}<span className="block text-xs text-slate-500">{r.discountedLines} {tx("lines")}</span></span> },
    { key: "overrides", label: tx("Overrides"), ...right, render: (r) => cell(r.overrides, r.overrides > 0 ? "font-semibold text-amber-600" : "text-slate-700") },
    {
      key: "refunds", label: tx("Returns"), ...right, sortValueGetter: (r) => num(r.refunds),
      render: (r) => (
        <span className="text-sm">{money(r.refunds)}
          <span className="block text-xs text-slate-500">
            {r.returns}{r.returnsAwaitingApproval > 0 ? ` · ${r.returnsAwaitingApproval} ${tx("awaiting approval")}` : ""}{r.returnsRejected > 0 ? ` · ${r.returnsRejected} ${tx("rejected")}` : ""}
          </span>
        </span>
      ),
    },
    { key: "shifts", label: tx("Shifts"), ...right, render: (r) => cell(r.shifts) },
    { key: "cashDifference", label: tx("Cash difference"), ...right, sortValueGetter: (r) => num(r.cashDifference), render: (r) => cell(money(r.cashDifference), diffClass(r.cashDifference)) },
    { key: "shortages", label: tx("Shortages"), ...right, sortValueGetter: (r) => num(r.shortages), render: (r) => cell(money(r.shortages), num(r.shortages) < 0 ? "font-semibold text-red-600" : "text-slate-700") },
  ];

  const shiftColumns: ColumnDef<ShiftRow & { id: string }>[] = [
    { key: "openedAt", label: tx("Opened"), sortable: true, render: (r) => <span className="text-sm">{when(r.openedAt)}<span className="block text-xs text-slate-500">{person(r.openedBy)}</span></span> },
    { key: "tillCode", label: tx("Till"), sortable: true, render: (r) => cell(r.tillCode) },
    {
      key: "closedAt", label: tx("Closed"), sortable: true,
      render: (r) => (r.status === "OPEN" ? cell(tx("Open"), "font-medium text-cyan-700")
        : <span className="text-sm">{when(r.closedAt)}<span className="block text-xs text-slate-500">{person(r.closedBy)}</span></span>),
    },
    { key: "sales", label: tx("Sales"), ...right, sortValueGetter: (r) => num(r.grossSales), render: (r) => <span className="text-sm">{money(r.grossSales)}<span className="block text-xs text-slate-500">{r.sales}</span></span> },
    { key: "expectedCash", label: tx("Expected"), ...right, sortValueGetter: (r) => num(r.expectedCash), render: (r) => cell(r.expectedCash == null ? "—" : money(r.expectedCash)) },
    { key: "countedCash", label: tx("Counted"), ...right, sortValueGetter: (r) => num(r.countedCash), render: (r) => cell(r.countedCash == null ? "—" : money(r.countedCash)) },
    { key: "cashDifference", label: tx("Cash difference"), ...right, sortValueGetter: (r) => num(r.cashDifference), render: (r) => cell(r.cashDifference == null ? "—" : money(r.cashDifference), diffClass(r.cashDifference)) },
  ];

  const overrideColumns: ColumnDef<OverrideRow & { id: string }>[] = [
    { key: "soldAt", label: tx("Sale"), sortable: true, render: (r) => <span className="text-sm"><span className="font-mono" dir="ltr">{r.saleNumber}</span><span className="block text-xs text-slate-500">{when(r.soldAt)} · {r.tillCode}</span></span> },
    { key: "productName", label: "Product", sortable: true, render: (r) => <span className="text-sm"><span className="font-semibold text-slate-900">{r.productName ?? r.productCode}</span>{r.productName && r.productCode && <span className="block text-xs text-slate-500">{r.productCode}</span>}</span> },
    { key: "cashier", label: tx("Cashier"), sortable: true, render: (r) => cell(person(r.cashier)) },
    { key: "approvedBy", label: tx("Approved by"), sortable: true, render: (r) => cell(person(r.approvedBy), "font-medium text-amber-700") },
    { key: "quantity", label: "Quantity", ...right, render: (r) => cell(num(r.quantity).toLocaleString()) },
    { key: "unitPrice", label: "Unit price", ...right, sortValueGetter: (r) => num(r.unitPrice), render: (r) => cell(money(r.unitPrice)) },
    { key: "lineTotal", label: "Total", ...right, sortValueGetter: (r) => num(r.lineTotal), render: (r) => cell(money(r.lineTotal), "font-semibold text-slate-900") },
  ];

  const exportFor = (): { columns: ReportColumn<any>[]; rows: any[] } => {
    if (tab === "cashiers") return {
      rows: cashierRows,
      columns: [
        { label: tx("Cashier"), value: (r: CashierRow) => person(r.cashier) },
        { label: tx("Sales"), value: (r: CashierRow) => r.sales, format: "number" },
        { label: "Total", value: (r: CashierRow) => num(r.grossSales), format: "money" },
        { label: tx("Discounts"), value: (r: CashierRow) => num(r.discounts), format: "money" },
        { label: tx("Overrides"), value: (r: CashierRow) => r.overrides, format: "number" },
        { label: tx("Returns"), value: (r: CashierRow) => r.returns, format: "number" },
        { label: tx("Refunds"), value: (r: CashierRow) => num(r.refunds), format: "money" },
        { label: tx("Shifts"), value: (r: CashierRow) => r.shifts, format: "number" },
        { label: tx("Cash difference"), value: (r: CashierRow) => num(r.cashDifference), format: "money" },
        { label: tx("Shortages"), value: (r: CashierRow) => num(r.shortages), format: "money" },
      ],
    };
    if (tab === "shifts") return {
      rows: shiftRows,
      columns: [
        { label: tx("Opened"), value: (r: ShiftRow) => when(r.openedAt) },
        { label: tx("Cashier"), value: (r: ShiftRow) => person(r.openedBy) },
        { label: tx("Till"), value: (r: ShiftRow) => r.tillCode ?? "" },
        { label: tx("Closed"), value: (r: ShiftRow) => (r.status === "OPEN" ? tx("Open") : when(r.closedAt)) },
        { label: tx("Sales"), value: (r: ShiftRow) => num(r.grossSales), format: "money" },
        { label: tx("Expected"), value: (r: ShiftRow) => (r.expectedCash == null ? "" : num(r.expectedCash)), format: "money" },
        { label: tx("Counted"), value: (r: ShiftRow) => (r.countedCash == null ? "" : num(r.countedCash)), format: "money" },
        { label: tx("Cash difference"), value: (r: ShiftRow) => (r.cashDifference == null ? "" : num(r.cashDifference)), format: "money" },
      ],
    };
    if (tab === "overrides") return {
      rows: overrideRows,
      columns: [
        { label: tx("Sale"), value: (r: OverrideRow) => r.saleNumber },
        { label: "Date", value: (r: OverrideRow) => when(r.soldAt) },
        { label: tx("Till"), value: (r: OverrideRow) => r.tillCode ?? "" },
        { label: "Product", value: (r: OverrideRow) => r.productName ?? r.productCode ?? "" },
        { label: tx("Cashier"), value: (r: OverrideRow) => person(r.cashier) },
        { label: tx("Approved by"), value: (r: OverrideRow) => person(r.approvedBy) },
        { label: "Quantity", value: (r: OverrideRow) => num(r.quantity), format: "number" },
        { label: "Unit price", value: (r: OverrideRow) => num(r.unitPrice), format: "money" },
        { label: "Total", value: (r: OverrideRow) => num(r.lineTotal), format: "money" },
      ],
    };
    return {
      rows: tillRows,
      columns: [
        { label: tx("Till"), value: (r: TillRow) => r.tillName ?? r.tillCode ?? "" },
        { label: tx("Sales"), value: (r: TillRow) => r.sales, format: "number" },
        { label: "Total", value: (r: TillRow) => num(r.grossSales), format: "money" },
        { label: tx("Net sales"), value: (r: TillRow) => num(r.netSales), format: "money" },
        { label: tx("Discounts"), value: (r: TillRow) => num(r.discounts), format: "money" },
        { label: tx("Overrides"), value: (r: TillRow) => r.overrides, format: "number" },
        { label: tx("Refunds"), value: (r: TillRow) => num(r.refunds), format: "money" },
        { label: tx("Cash difference"), value: (r: TillRow) => num(r.cashDifference), format: "money" },
        { label: tx("Cost"), value: (r: TillRow) => (r.cost == null ? "" : num(r.cost)), format: "money" },
        { label: tx("Margin"), value: (r: TillRow) => (r.margin == null ? "" : num(r.margin)), format: "money" },
        { label: "%", value: (r: TillRow) => (r.marginPercent == null ? "" : num(r.marginPercent)), format: "percent" },
      ],
    };
  };
  const exported = exportFor();
  const tabs: [Tab, string, number][] = [
    ["tills", tx("Tills"), tillRows.length],
    ["cashiers", tx("Cashiers"), cashierRows.length],
    ["shifts", tx("Shifts"), shiftRows.length],
    ["overrides", tx("Price overrides"), overrideRows.length],
  ];
  const empty = (
    <div className="flex flex-col items-center justify-center py-8">
      <CalculatorIcon className="mb-3 h-12 w-12 text-gray-400" />
      <p className="text-sm text-gray-500">{tx("Nothing was sold at the tills in this period")}</p>
    </div>
  );

  return (
    <>
      <PageMeta title={tx("Till Report")} description="Sales, overrides, returns, cash differences and margin per till and cashier" />
      <PageBreadcrumb pageTitle={tx("Till Report")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar actions={<ExportButtons modules={MODULES} disabled={loading || exported.rows.length === 0}
          report={{ title: `${tx("Till Report")} — ${tabs.find((x) => x[0] === tab)?.[1] ?? ""}`, period, columns: exported.columns, rows: exported.rows }} />}>
          <PeriodPicker value={period} onChange={setPeriod} />
          <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={tillId} aria-label={tx("Till")}
            onChange={(e) => setTillId(e.target.value)}>
            <option value="">{tx("All tills")}</option>
            {tills.map((w) => <option key={w.id} value={String(w.id)}>{w.name ?? w.code}</option>)}
          </select>
        </FilterBar>

        <ReportWarnings warnings={report?.warnings?.map((w) => tx(w))} />

        <PosStaffing />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Sales")} tone="cyan" value={money(report?.grossSales)} hint={`${num(report?.sales).toLocaleString()} · ${tx("Discounts")} ${money(report?.discounts)}`} />
          <TotalCard label={tx("Margin")} tone="green" value={report?.margin == null ? "—" : money(report.margin)} hint={pct(report?.marginPercent)} />
          <TotalCard label={tx("Cash difference")} tone={num(report?.cashDifference) < 0 ? "red" : "slate"} value={money(report?.cashDifference)} />
          <TotalCard label={tx("Overrides")} tone={num(report?.overrideCount) > 0 ? "red" : "slate"} value={String(report?.overrideCount ?? 0)}
            hint={`${tx("Returns")} ${report?.returns ?? 0} · ${money(report?.refunds)}`} />
        </div>

        <p className="text-xs text-slate-500">
          {tx("Sales at the tills in the period, by till and by cashier: discounts given, prices a supervisor lowered, counter returns (a till sale is never voided, it is returned), each shift's cash difference and the margin (sales net of tax less what the goods cost). Margin is shown only for tills selling in the company's currency; returns are not taken off it.")}
        </p>

        <div className="flex flex-wrap gap-2">
          {tabs.map(([key, label, n]) => (
            <button key={key} type="button" onClick={() => setTab(key)}
              className={`filter-button rounded-full px-3 py-1 text-xs font-medium ${tab === key ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              {label} <span className="opacity-75">{n}</span>
            </button>
          ))}
        </div>

        {tab === "tills" && <ReusableTable data={tillRows} loadError={listError} onRetry={load} columns={tillColumns} pageSize={25} loading={loading} emptyState={empty} />}
        {tab === "cashiers" && <ReusableTable data={cashierRows} loadError={listError} onRetry={load} columns={cashierColumns} pageSize={25} loading={loading} emptyState={empty} />}
        {tab === "shifts" && <ReusableTable data={shiftRows} loadError={listError} onRetry={load} columns={shiftColumns} pageSize={25} loading={loading} emptyState={empty} />}
        {tab === "overrides" && (
          <ReusableTable data={overrideRows} loadError={listError} onRetry={load} columns={overrideColumns} pageSize={25} loading={loading} searchable
            searchFields={["saleNumber", "productName", "productCode"]} searchPlaceholder={t("Search")} emptyState={empty} />
        )}
      </div>
    </>
  );
};

export default TillReport;
