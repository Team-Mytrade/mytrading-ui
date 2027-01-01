import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ChartBarIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { BRANCH_PARAM, viewedBranch } from "../../../company/branchView";
import { branchLabel, useMyBranches } from "../../../company/branchesApi";
import { weekDays } from "../../../company/format";
import { MOST_COLUMNS } from "../../../company/periods";
import { INVOICE_API, apiError, money } from "../../Invoice/invoiceShared";
import { TrendChart } from "../../Invoice/ProfitTrend";
import {
  BarList,
  ExportButtons,
  Field,
  FilterBar,
  Period,
  PeriodPicker,
  ReportColumn,
  ReportWarnings,
  SelectField,
  TotalCard,
  initialPeriod,
  count,
  num,
  useSalesFilterOptions,
  useSyncedParams,
} from "./reportKit";
import { Change, Compared, ComparePicker, compareColumns, compareExport, rangeText, signed, useCompare, useCompared, withCompared } from "./compareKit";
import MarginBars from "./MarginBars";
import { FIGURES, Figure, MarginCell, MarginPart, TimeGroup, filled, isTime, marginPoints, partColumns, partFigure, rowDates, timeKeys, timeLabel } from "./marginTime";
import { t } from "../../../i18n/i18n";

type GroupBy = "PRODUCT" | "CUSTOMER" | "CATEGORY" | "SALES_PERSON" | "BRANCH" | TimeGroup;
type SplitBy = "" | "BRANCH" | "SALES_PERSON";

const GROUPS: { value: GroupBy; label: string; column: string }[] = [
  { value: "PRODUCT", label: "By product", column: "Product" },
  { value: "CUSTOMER", label: "By customer", column: "Customer" },
  { value: "CATEGORY", label: "By category", column: "Category" },
  { value: "SALES_PERSON", label: "By sales person", column: "Sales person" },
  { value: "BRANCH", label: "By branch", column: "Branch" },
  { value: "DAY", label: "By day", column: "Day" },
  { value: "WEEK", label: "By week", column: "Week" },
  { value: "MONTH", label: "By month", column: "Month" },
];
const CHART_TITLES: Record<TimeGroup, string> = { DAY: "Gross margin by day", WEEK: "Gross margin by week", MONTH: "Gross margin by month" };

interface MarginRow {
  key: string;
  code?: string | null;
  label: string;
  quantity?: number | null;
  netSales: number;
  costedSales: number;
  cost: number;
  margin: number;
  marginPercent?: number | null;
  uncostedSales: number;
  share: number;
  split?: Record<string, MarginCell> | null;
}

interface MarginTotals {
  netSales: number;
  costedSales: number;
  cost: number;
  margin: number;
  marginPercent?: number | null;
  uncostedSales: number;
  serviceSales: number;
  quantity: number;
  invoices: number;
  creditNotes: number;
}

interface GrossMarginReport {
  rows: MarginRow[];
  totals: MarginTotals;
  warnings?: string[];
  splitBy?: SplitBy | null;
  parts?: MarginPart[];
}

type Plain = MarginRow & { id: string };
type Row = Compared<Plain>;
const plain = (r: MarginRow): Plain => ({ ...r, id: r.key });
// A row of only one of two compared periods has nothing in the other
const none = (r: Plain): Plain => ({ ...r, quantity: 0, netSales: 0, costedSales: 0, cost: 0, margin: 0, marginPercent: null, uncostedSales: 0, share: 0, split: null });
const nothing = (key: string): Plain => none({ id: key, key, label: key } as Plain);

// Shows what goods cost: a finance report (INVOICE), unlike the other sales reports
const MODULES = ["INVOICE"];
const SELECT = "h-10 min-w-[9rem] rounded-lg border border-slate-300 bg-white px-3 pe-8 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20";
const idOf = (key: string, prefix: string) => (key.startsWith(prefix) && /^\d+$/.test(key.slice(1)) ? key.slice(1) : null);
const percent = (value?: number | null) =>
  value === null || value === undefined ? "—" : `${num(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
// How many percentage points the margin moved (25% from 28% is −3); none when either period has no margin %
const points = (r: Row): number | null =>
  typeof r.marginPercent === "number" && typeof r.then?.marginPercent === "number" ? Math.round((r.marginPercent - r.then.marginPercent) * 100) / 100 : null;

/**
 * Gross margin (backlog 8.2.1.3): net sales less what the goods cost when their dispatch took them out of stock, by
 * product, customer, category, sales person, branch, day, week or month, and with a column per branch or sales person
 * (REP-8). Sales without a known cost are kept out of the margin and shown.
 */
const GrossMargin: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [groupBy, setGroupBy] = useState<GroupBy>(() => GROUPS.find((g) => g.value === params.get("groupBy"))?.value ?? "PRODUCT");
  const [customerId, setCustomerId] = useState(params.get("customerId") ?? "");
  const [salesPersonId, setSalesPersonId] = useState(params.get("salesPersonId") ?? "");
  const [product, setProduct] = useState<{ id: string; label: string } | null>(() =>
    params.get("productId") ? { id: params.get("productId") as string, label: params.get("productName") ?? `#${params.get("productId")}` } : null
  );
  const [category, setCategory] = useState<{ id: string; label: string } | null>(() =>
    params.get("categoryId") ? { id: params.get("categoryId") as string, label: params.get("categoryName") ?? `#${params.get("categoryId")}` } : null
  );
  const [splitBy, setSplitBy] = useState<SplitBy>(() => (params.get("splitBy") === "BRANCH" || params.get("splitBy") === "SALES_PERSON" ? (params.get("splitBy") as SplitBy) : ""));
  const [figure, setFigure] = useState<Figure>(() => FIGURES.find((f) => f.value === params.get("figure"))?.value ?? "margin");
  const { branches } = useMyBranches();
  // Viewed for one branch there is nothing to split over branches
  const manyBranches = branches.length > 1 && !viewedBranch();
  const splitWanted: SplitBy = splitBy === groupBy || (splitBy === "BRANCH" && viewedBranch()) ? "" : splitBy;
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<GrossMarginReport | null>(null);
  const [loading, setLoading] = useState(false);
  const { customers, salesPersons } = useSalesFilterOptions();

  const fetchReport = useCallback(
    (from: string, to: string) =>
      axios
        .get<GrossMarginReport>(`${INVOICE_API}/reports/margin`, {
          params: {
            from,
            to,
            groupBy,
            customerId: customerId || undefined,
            salesPersonId: salesPersonId || undefined,
            productId: product?.id,
            categoryId: category?.id,
            weekStart: weekDays()[0],
            splitBy: splitWanted || undefined,
          },
          skipSessionExpiredHandling: true,
        } as object)
        .then((res) => (res.data && Array.isArray(res.data.rows) ? res.data : null)),
    [groupBy, customerId, salesPersonId, product?.id, category?.id, splitWanted]
  );

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      setReport(await fetchReport(period.from, period.to));
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the gross margin"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, fetchReport]);

  useEffect(() => {
    load();
  }, [load]);

  const { compare, setCompare, dates, values: compareValues } = useCompare(params, period);
  const before = useCompared(dates, fetchReport);

  useSyncedParams(setParams, {
    from: period.from,
    to: period.to,
    groupBy,
    customerId,
    salesPersonId,
    productId: product?.id,
    productName: product?.label,
    categoryId: category?.id,
    categoryName: category?.label,
    splitBy: splitBy || undefined,
    figure: splitBy && figure !== "margin" ? figure : undefined,
    ...compareValues,
  });

  const group = GROUPS.find((g) => g.value === groupBy) ?? GROUPS[0];
  const time = isTime(groupBy);
  // Only the service's own labels (keys ending in "-") are translated, never a customer's or product's name
  const named = (r: { key: string; label?: string | null }, branch: boolean) =>
    r.key.endsWith("-") ? t(r.label ?? "") : branch ? branchLabel(branches, Number(r.key.slice(1))) : r.label ?? r.key;
  const label = (r: MarginRow) => (time ? timeLabel(r.key, groupBy as TimeGroup, period.from, period.to) : named(r, groupBy === "BRANCH"));
  // What is on show was split the way the report says: a new choice must not relabel the old columns while it loads
  const split = report?.splitBy ?? "";
  const partsShown = useMemo(
    () => (split ? partColumns(report?.parts ?? [], (p) => named(p, split === "BRANCH"), t("Others")) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [report, split, branches]
  );
  const rows: Row[] = useMemo(() => {
    const keys = isTime(groupBy) ? timeKeys(groupBy, period.from, period.to) : [];
    const now = filled((report?.rows ?? []).map(plain), keys, nothing);
    const kind = groupBy === "DAY" ? ("day" as const) : groupBy === "WEEK" ? ("week" as const) : ("month" as const);
    return withCompared(now, before?.rows.map(plain), none, isTime(groupBy) && dates ? { from: period.from, comparedFrom: dates.from, kind } : undefined).map((r) => ({ ...r, id: r.key }));
  }, [report, before, groupBy, dates, period.from, period.to]);
  const totals = report?.totals;
  const hasUncosted = rows.some((r) => num(r.uncostedSales) !== 0);

  // Clicking a row looks closer on this page: a product shows who bought it, a category its products, a customer what they
  // bought, a sales person their customers
  const open = (row: MarginRow) => {
    if (isTime(groupBy)) {
      setPeriod({ preset: "custom", ...rowDates(row.key, groupBy, period.from, period.to) });
      setGroupBy("PRODUCT");
      return;
    }
    const branch = idOf(row.key, "B");
    if (groupBy === "BRANCH") {
      // The branch is kept in the address, which draws the page again for it
      if (branch) setParams({ ...Object.fromEntries(new URLSearchParams(window.location.search)), [BRANCH_PARAM]: branch, groupBy: "PRODUCT" });
      return;
    }
    const productId = idOf(row.key, "P");
    const categoryId = idOf(row.key, "G");
    const customer = idOf(row.key, "C");
    const person = idOf(row.key, "S");
    if (groupBy === "PRODUCT" && productId) {
      setProduct({ id: productId, label: row.label });
      setGroupBy("CUSTOMER");
    } else if (groupBy === "CATEGORY" && categoryId) {
      setCategory({ id: categoryId, label: row.label });
      setGroupBy("PRODUCT");
    } else if (groupBy === "CUSTOMER" && customer) {
      setCustomerId(customer);
      setGroupBy("PRODUCT");
    } else if (groupBy === "SALES_PERSON" && person) {
      setSalesPersonId(person);
      setGroupBy("CUSTOMER");
    }
  };

  const moneyColumn = (key: "netSales" | "cost" | "margin" | "uncostedSales", text: string): ColumnDef<Row> => ({
    key,
    label: text,
    sortable: true,
    headerClassName: "text-right",
    className: "text-right",
    sortValueGetter: (r) => num(r[key]),
    render: (r) => (
      <span
        className={`text-sm ${
          key === "margin" ? (num(r.margin) < 0 ? "font-semibold text-red-600" : "font-semibold text-slate-900") : key === "uncostedSales" && num(r[key]) !== 0 ? "text-amber-700" : "text-slate-700"
        }`}
      >
        {money(r[key])}
      </span>
    ),
  });

  const shown = (value: number | null) => (value === null ? "—" : figure === "marginPercent" ? percent(value) : money(value));
  // Compared figures and a column per branch or sales person would be too wide together; the totals still compare
  const comparing = before && !split ? before : null;

  const columns: ColumnDef<Row>[] = [
    {
      key: "label",
      label: group.column,
      sortable: true,
      sortValueGetter: (r) => (time ? r.key : label(r)),
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{label(r)}</span>
          {r.code && <span className="block text-xs text-slate-500">{r.code}</span>}
        </span>
      ),
    },
    ...(groupBy === "PRODUCT"
      ? [
          {
            key: "quantity",
            label: "Quantity",
            sortable: true,
            headerClassName: "text-right",
            className: "text-right",
            sortValueGetter: (r: Row) => num(r.quantity),
            render: (r: Row) => <span className="text-sm text-slate-700">{num(r.quantity).toLocaleString()}</span>,
          } as ColumnDef<Row>,
        ]
      : []),
    moneyColumn("netSales", "Net sales"),
    moneyColumn("cost", "Cost of goods"),
    moneyColumn("margin", "Gross margin"),
    {
      key: "marginPercent",
      label: "Gross margin %",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      sortValueGetter: (r) => (r.marginPercent === null || r.marginPercent === undefined ? -Infinity : num(r.marginPercent)),
      render: (r) => <span className={`text-sm ${num(r.marginPercent) < 0 ? "text-red-600" : "text-slate-700"}`}>{percent(r.marginPercent)}</span>,
    },
    ...partsShown.map(
      (part): ColumnDef<Row> => ({
        key: `part-${part.key}`,
        label: part.label,
        sortable: true,
        headerClassName: "text-right",
        className: "text-right",
        sortValueGetter: (r) => partFigure(r.split, part.keys, figure) ?? -Infinity,
        render: (r) => {
          const value = partFigure(r.split, part.keys, figure);
          return <span dir="ltr" className={`text-sm ${value === null ? "text-slate-400" : value < 0 ? "text-red-600" : "text-slate-700"}`}>{shown(value)}</span>;
        },
      })
    ),
    ...(comparing ? compareColumns<Plain>((r) => num(r.margin), "up") : []),
    ...(comparing
      ? [
          {
            key: "points",
            label: "Margin % points",
            sortable: true,
            headerClassName: "text-right",
            className: "text-right",
            sortValueGetter: (r: Row) => points(r) ?? -Infinity,
            render: (r: Row) => {
              const p = points(r);
              return <span dir="ltr" className={`text-sm ${p === null ? "text-slate-400" : p < 0 ? "text-red-600" : "text-green-700"}`}>{p === null ? "—" : signed(p, (n) => n.toLocaleString(undefined, { maximumFractionDigits: 1 }))}</span>;
            },
          } as ColumnDef<Row>,
        ]
      : []),
    ...(hasUncosted ? [moneyColumn("uncostedSales", "Without a cost")] : []),
    {
      key: "share",
      label: "Share of margin",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      sortValueGetter: (r) => num(r.share),
      render: (r) => <span className="text-sm text-slate-600">{percent(r.share)}</span>,
    },
  ];

  const exportColumns: ReportColumn<Row>[] = [
    { label: group.column, value: (r) => (r.key === "totals" ? r.label : label(r)) },
    // Days, branches and sales people have no code
    ...(time || groupBy === "BRANCH" || groupBy === "SALES_PERSON" ? [] : [{ label: "Code", value: (r: Row) => r.code ?? "" } as ReportColumn<Row>]),
    ...(groupBy === "PRODUCT" ? [{ label: "Quantity", value: (r: Row) => num(r.quantity), format: "number" } as ReportColumn<Row>] : []),
    { label: "Net sales", value: (r) => num(r.netSales), format: "money" },
    { label: "Cost of goods", value: (r) => num(r.cost), format: "money" },
    { label: "Gross margin", value: (r) => num(r.margin), format: "money" },
    { label: "Gross margin %", value: (r) => (r.marginPercent === null || r.marginPercent === undefined ? "" : num(r.marginPercent)), format: "percent" },
    ...partsShown.map(
      (part): ReportColumn<Row> => ({ label: part.label, value: (r) => partFigure(r.split, part.keys, figure) ?? "", format: figure === "marginPercent" ? "percent" : "money" })
    ),
    ...(comparing ? [...compareExport<Plain>((r) => num(r.margin)), { label: "Margin % points", value: (r: Row) => points(r) ?? "", format: "number" } as ReportColumn<Row>] : []),
    { label: "Without a cost", value: (r) => num(r.uncostedSales), format: "money" },
    { label: "Share of margin", value: (r) => num(r.share), format: "percent" },
  ];
  const totalsOf = (x: MarginTotals): Plain => ({ ...none({ id: "totals", key: "totals", label: t("Total") } as Plain), margin: x.margin, marginPercent: x.marginPercent });
  const totalsRow: Row | undefined = totals
    ? {
        id: "totals",
        key: "totals",
        label: t("Total"),
        quantity: groupBy === "PRODUCT" ? totals.quantity : null,
        netSales: totals.netSales,
        costedSales: totals.costedSales,
        cost: totals.cost,
        margin: totals.margin,
        marginPercent: totals.marginPercent,
        uncostedSales: totals.uncostedSales,
        share: num(totals.margin) === 0 ? 0 : 100,
        split: Object.fromEntries((report?.parts ?? []).map((p) => [p.key, p.total])),
        ...(before ? { then: totalsOf(before.totals) } : {}),
      }
    : undefined;
  const details = [
    { label: "Grouped", value: t(group.label) },
    ...(split ? [{ label: "Split by", value: `${t(split === "BRANCH" ? "Branch" : "Sales person")} (${t(FIGURES.find((f) => f.value === figure)?.label ?? "")})` }] : []),
    ...(comparing && dates ? [{ label: "Compared with", value: rangeText(dates) }] : []),
    ...(customerId ? [{ label: "Customer", value: customers.find((c) => c.value === customerId)?.label ?? `#${customerId}` }] : []),
    ...(salesPersonId ? [{ label: "Sales person", value: salesPersons.find((p) => p.value === salesPersonId)?.label ?? `#${salesPersonId}` }] : []),
    ...(product ? [{ label: "Product", value: product.label }] : []),
    ...(category ? [{ label: "Category", value: category.label }] : []),
  ];

  const chart = useMemo(() => {
    return rows.slice(0, 10).map((r) => ({ key: r.key, label: label(r), value: num(r.margin), display: `${money(r.margin)} · ${percent(r.marginPercent)}` }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, groupBy, branches]);
  const chartPoints = useMemo(() => (isTime(groupBy) ? marginPoints(rows, groupBy, period.from, period.to) : []), [rows, groupBy, period.from, period.to]);

  const chip = (text: string, clear: () => void) => (
    <span className="inline-flex h-10 items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-3 text-sm text-cyan-800">
      {text}
      <button type="button" aria-label={t("Remove filter")} className="rounded p-0.5 hover:bg-cyan-100" onClick={clear}>
        <XMarkIcon className="h-4 w-4" />
      </button>
    </span>
  );

  return (
    <>
      <PageMeta title={t("Gross Margin")} description="Net sales less the cost of the goods sold" />
      <PageBreadcrumb pageTitle="Gross Margin" />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={
            <ExportButtons
              modules={MODULES}
              disabled={loading || rows.length === 0}
              report={{ title: "Gross Margin", period, columns: exportColumns, rows, totals: totalsRow, details, compact: !!comparing || partsShown.length > 0 }}
            />
          }
        >
          <PeriodPicker value={period} onChange={setPeriod} />
          <ComparePicker value={compare} onChange={setCompare} period={period} dates={dates} />
          {customers.length > 0 && <SelectField label="Customer" value={customerId} options={customers} allLabel="All customers" onChange={setCustomerId} />}
          {salesPersons.length > 0 && (
            <SelectField label="Sales person" value={salesPersonId} options={salesPersons} allLabel="All sales persons" onChange={setSalesPersonId} />
          )}
          {(manyBranches || salesPersons.length > 0) && (
            <Field label="Split by">
              <select className={SELECT} value={splitWanted} onChange={(e) => setSplitBy(e.target.value as SplitBy)}>
                <option value="">{t("Nothing")}</option>
                {manyBranches && groupBy !== "BRANCH" && <option value="BRANCH">{t("Branch")}</option>}
                {salesPersons.length > 0 && groupBy !== "SALES_PERSON" && <option value="SALES_PERSON">{t("Sales person")}</option>}
              </select>
            </Field>
          )}
          {partsShown.length > 0 && (
            <Field label="Figure in the columns">
              <select className={SELECT} value={figure} onChange={(e) => setFigure(e.target.value as Figure)}>
                {FIGURES.map((f) => <option key={f.value} value={f.value}>{t(f.label)}</option>)}
              </select>
            </Field>
          )}
          {product && chip(`${t("Product")}: ${product.label}`, () => setProduct(null))}
          {category && chip(`${t("Category")}: ${category.label}`, () => setCategory(null))}
        </FilterBar>

        <div className="flex flex-wrap gap-2" role="tablist">
          {GROUPS.filter((g) => g.value !== "BRANCH" || manyBranches || groupBy === "BRANCH").map((g) => (
            <button
              key={g.value}
              type="button"
              role="tab"
              aria-selected={g.value === groupBy}
              onClick={() => setGroupBy(g.value)}
              className={`filter-button rounded-full px-4 py-1.5 text-sm font-medium ${
                g.value === groupBy ? "bg-cyan-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t(g.label)}
            </button>
          ))}
        </div>

        <ReportWarnings warnings={report?.warnings} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label="Net sales" tone="cyan" value={money(totals?.netSales)} hint={count(totals?.invoices, "invoice", "invoices")}>
            <Change now={totals?.netSales} then={before?.totals.netSales} better="up" />
          </TotalCard>
          <TotalCard label="Cost of goods" tone="red" value={money(totals?.cost)} hint={t("At cost when dispatched, less returns")}>
            <Change now={totals?.cost} then={before?.totals.cost} better={null} />
          </TotalCard>
          <TotalCard label="Gross margin" tone="green" value={money(totals?.margin)}
            hint={`${t("Gross margin %")} ${percent(totals?.marginPercent)}${before ? ` (${t("was {percent}", { percent: percent(before.totals.marginPercent) })})` : ""}`}>
            <Change now={totals?.margin} then={before?.totals.margin} better="up" />
          </TotalCard>
          <TotalCard
            label="Without a cost"
            value={money(totals?.uncostedSales)}
            hint={num(totals?.serviceSales) !== 0 ? `${t("Services")} ${money(totals?.serviceSales)}` : t("Left out of the margin")}
          />
        </div>

        {!time ? (
          <BarList title="Top 10 by gross margin" rows={chart} empty={loading ? "Loading…" : "Nothing in this period"} />
        ) : chartPoints.length > MOST_COLUMNS ? (
          <p className="text-xs text-slate-500">{t("Choose a shorter period to see the chart: it shows at most {n} days or weeks.", { n: MOST_COLUMNS })}</p>
        ) : rows.some((r) => num(r.netSales) !== 0 || num(r.margin) !== 0) ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
            <MarginBars title={CHART_TITLES[groupBy as TimeGroup]} points={chartPoints} />
            <TrendChart title="Gross margin %" points={chartPoints} connect series={["grossPercent"]} names={{ grossPercent: "Gross margin %" }} value={(v) => percent(v)} tick={(v) => `${v}%`} percent />
          </div>
        ) : null}

        <p className="text-xs text-slate-500">
          {time
            ? t("Click a row to see what was sold in it. Goods count on the day they were invoiced, credit notes on their own day.")
            : groupBy === "BRANCH"
              ? t("Click a branch to see the report for it alone.")
              : t("Click a row to look closer: a product shows who bought it, a category its products, a customer what they bought, a sales person their customers.")}
        </p>

        <ReusableTable
          // Periods come in their order, everything else by its margin: the table starts its sorting again between them
          key={time ? "periods" : "rows"}
          data={rows}
          loadError={listError}
          onRetry={load}
          columns={columns}
          pageSize={time ? 31 : 25}
          loading={loading}
          onRowClick={open}
          defaultSortKey={time ? "label" : "margin"}
          defaultSortOrder={time ? "asc" : "desc"}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <ChartBarIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{t("Nothing in this period")}</p>
            </div>
          }
        />
      </div>
    </>
  );
};

export default GrossMargin;
