import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ReceiptPercentIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { INVOICE_API, apiError, money, monthLabel } from "../../Invoice/invoiceShared";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, SelectField, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { BOOKS_API } from "./booksShared";
import { Change, Compared, ComparePicker, compareColumns, compareExport, rangeText, useCompare, useCompared, withCompared } from "./compareKit";
import { categoryName } from "../../Invoice/oneOff";
import { t } from "../../../i18n/i18n";

type GroupBy = "ACCOUNT" | "CATEGORY" | "COST_CENTRE" | "MONTH";

const GROUPS: { value: GroupBy; label: string; column: string; parts: string }[] = [
  { value: "ACCOUNT", label: "By account", column: "Account", parts: "By cost centre" },
  { value: "CATEGORY", label: "By category", column: "Category", parts: "By account" },
  { value: "COST_CENTRE", label: "By cost centre", column: "Cost centre", parts: "By account" },
  { value: "MONTH", label: "By month", column: "Month", parts: "By account" },
];

interface Part {
  key: string;
  label: string;
  amount: number;
}

interface ExpenseRow {
  key: string;
  code?: string | null;
  label: string;
  amount: number;
  share: number;
  lines: number;
  parts: Part[];
  // FIN-8: what of the amount is marked one-off
  oneOff?: number;
}

interface Expenses {
  rows: ExpenseRow[];
  total: number;
  withoutCostCentre: number;
  oneOff?: number;
}

type Plain = ExpenseRow & { id: string };
type Row = Compared<Plain>;
const plain = (r: ExpenseRow): Plain => ({ ...r, id: r.key });
// A row of only one of two compared periods has nothing in the other
const none = (r: Plain): Plain => ({ ...r, amount: 0, share: 0, lines: 0, parts: [], oneOff: 0 });

const MODULES = ["INVOICE"];
// The service's own labels (keys ending "-"), never an account's or cost centre's name, are translated
const own = (key: string, label: string) => (key.endsWith("-") ? t(label) : label);
const partsText = (parts: Part[]) => parts.map((p) => `${own(p.key, p.label)} ${money(p.amount)}`).join(" · ");

/** What the expense accounts took in a period (backlog 8.2.1.5), by account, cost centre or month. */
const ExpenseAnalysis: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [groupBy, setGroupBy] = useState<GroupBy>(() => GROUPS.find((g) => g.value === params.get("groupBy"))?.value ?? "ACCOUNT");
  const [costCentreId, setCostCentreId] = useState(params.get("costCentreId") ?? "");
  const [account, setAccount] = useState<{ id: string; label: string } | null>(() =>
    params.get("accountId") ? { id: params.get("accountId") as string, label: params.get("accountName") ?? `#${params.get("accountId")}` } : null
  );
  const [centres, setCentres] = useState<{ value: string; label: string }[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Expenses | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    axios
      .get<{ id: number; code?: string; name: string }[]>(`${INVOICE_API}/cost-centres`, { skipSessionExpiredHandling: true } as object)
      .then((r) => setCentres([{ value: "0", label: t("No cost centre") }, ...(Array.isArray(r.data) ? r.data : []).map((c) => ({ value: String(c.id), label: c.code ? `${c.code} · ${c.name}` : c.name }))]))
      .catch(() => setCentres([]));
  }, []);

  const fetchReport = useCallback(
    (from: string, to: string) =>
      axios
        .get<Expenses>(`${BOOKS_API}/expenses`, {
          params: { from, to, groupBy, costCentreId: costCentreId || undefined, accountId: account?.id },
          skipSessionExpiredHandling: true,
        } as object)
        .then((res) => (res.data && Array.isArray(res.data.rows) ? res.data : null)),
    [groupBy, costCentreId, account?.id]
  );

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      setReport(await fetchReport(period.from, period.to));
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, "Failed to load the expenses"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, fetchReport]);

  useEffect(() => {
    load();
  }, [load]);

  const { compare, setCompare, dates, values: compareValues } = useCompare(params, period);
  const before = useCompared(dates, fetchReport);

  useSyncedParams(setParams, { from: period.from, to: period.to, groupBy, costCentreId, accountId: account?.id, accountName: account?.label, ...compareValues });

  const group = GROUPS.find((g) => g.value === groupBy) ?? GROUPS[0];
  const label = (r: ExpenseRow) => (groupBy === "MONTH" ? monthLabel(r.label) : groupBy === "CATEGORY" ? categoryName(r.key) : own(r.key, r.label));
  const someOneOff = (report?.rows ?? []).some((r) => Math.abs(num(r.oneOff)) > 0.0005);
  const rows: Row[] = useMemo(
    () =>
      withCompared((report?.rows ?? []).map(plain), before?.rows.map(plain), none, groupBy === "MONTH" && dates ? { from: period.from, comparedFrom: dates.from } : undefined)
        .map((r) => ({ ...r, id: r.key })),
    [report, before, groupBy, dates, period.from]
  );

  // An account shows its months; a cost centre its accounts; a month its accounts
  const open = (row: ExpenseRow) => {
    if (groupBy === "ACCOUNT" && /^A\d+$/.test(row.key)) {
      setAccount({ id: row.key.slice(1), label: row.label });
      setGroupBy("MONTH");
    } else if (groupBy === "COST_CENTRE") {
      setCostCentreId(row.key === "C-" ? "0" : row.key.slice(1));
      setGroupBy("ACCOUNT");
    }
  };

  const columns: ColumnDef<Row>[] = [
    {
      key: "label",
      label: group.column,
      sortable: true,
      sortValueGetter: (r) => (groupBy === "MONTH" ? r.key : label(r)),
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{label(r)}</span>
          {r.code && <span className="block text-xs text-slate-500">{r.code}</span>}
        </span>
      ),
    },
    {
      key: "parts",
      label: group.parts,
      render: (r) => (
        <span className="block max-w-md truncate text-xs text-slate-600" title={partsText(r.parts)}>
          {partsText(r.parts)}
        </span>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      sortValueGetter: (r) => num(r.amount),
      render: (r) => <span className={`text-sm font-semibold ${num(r.amount) < 0 ? "text-red-600" : "text-slate-900"}`}>{money(r.amount)}</span>,
    },
    ...(before ? compareColumns<Plain>((r) => num(r.amount), "down") : []),
    ...(someOneOff ? [{
      key: "oneOff",
      label: "One-off",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      sortValueGetter: (r: Row) => num(r.oneOff),
      render: (r: Row) => <span className="text-sm text-violet-700">{num(r.oneOff) ? money(r.oneOff) : ""}</span>,
    } as ColumnDef<Row>] : []),
    {
      key: "share",
      label: "Share",
      sortable: true,
      headerClassName: "text-right",
      className: "text-right",
      sortValueGetter: (r) => num(r.share),
      render: (r) => <span className="text-sm text-slate-600">{num(r.share).toLocaleString(undefined, { maximumFractionDigits: 2 })}%</span>,
    },
  ];

  const exportColumns: ReportColumn<Row>[] = [
    { label: group.column, value: (r) => (r.key === "totals" ? r.label : label(r)) },
    { label: "Code", value: (r) => r.code ?? "" },
    { label: group.parts, value: (r) => partsText(r.parts) },
    { label: "Amount", value: (r) => num(r.amount), format: "money" },
    ...(before ? compareExport<Plain>((r) => num(r.amount)) : []),
    ...(someOneOff ? [{ label: "One-off", value: (r: Row) => num(r.oneOff), format: "money" } as ReportColumn<Row>] : []),
    { label: "Share", value: (r) => num(r.share), format: "percent" },
  ];
  const totalsRow: Row | undefined = report
    ? {
        id: "totals", key: "totals", label: t("Total"), amount: report.total, share: num(report.total) === 0 ? 0 : 100, lines: 0, parts: [], oneOff: report.oneOff,
        ...(before ? { then: { id: "totals", key: "totals", label: t("Total"), amount: before.total, share: 100, lines: 0, parts: [] } } : {}),
      }
    : undefined;
  const details = [
    { label: "Grouped", value: t(group.label) },
    ...(before && dates ? [{ label: "Compared with", value: rangeText(dates) }] : []),
    ...(costCentreId ? [{ label: "Cost centre", value: centres.find((c) => c.value === costCentreId)?.label ?? `#${costCentreId}` }] : []),
    ...(account ? [{ label: "Account", value: account.label }] : []),
  ];
  const chart = useMemo(() => {
    const source = groupBy === "MONTH" ? rows : rows.slice(0, 10);
    return source.map((r) => ({ key: r.key, label: label(r), value: num(r.amount), display: money(r.amount) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, groupBy]);
  const top = rows[0];

  return (
    <>
      <PageMeta title={t("Expenses by Account")} description="Expenses by account, category, cost centre or month" />
      <PageBreadcrumb pageTitle="Expenses by Account" />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0} report={{ title: "Expenses by Account", period, columns: exportColumns, rows, totals: totalsRow, details, compact: !!before }} />}
        >
          <PeriodPicker value={period} onChange={setPeriod} />
          <ComparePicker value={compare} onChange={setCompare} period={period} dates={dates} />
          {centres.length > 1 && <SelectField label="Cost centre" value={costCentreId} options={centres} allLabel="All cost centres" onChange={setCostCentreId} />}
          {account && (
            <span className="inline-flex h-10 items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-3 text-sm text-cyan-800">
              {`${t("Account")}: ${account.label}`}
              <button type="button" aria-label={t("Remove filter")} className="rounded p-0.5 hover:bg-cyan-100" onClick={() => setAccount(null)}>
                <XMarkIcon className="h-4 w-4" />
              </button>
            </span>
          )}
        </FilterBar>

        <div className="flex flex-wrap gap-2" role="tablist">
          {GROUPS.map((g) => (
            <button
              key={g.value}
              type="button"
              role="tab"
              aria-selected={g.value === groupBy}
              onClick={() => setGroupBy(g.value)}
              className={`filter-button rounded-full px-4 py-1.5 text-sm font-medium ${g.value === groupBy ? "bg-cyan-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
            >
              {t(g.label)}
            </button>
          ))}
        </div>

        <div className={`grid grid-cols-2 gap-3 ${someOneOff ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          <TotalCard label="Expenses" tone="red" value={money(report?.total)} hint={t("Debits less credits on expense accounts")}>
            <Change now={report?.total} then={before?.total} better="down" />
          </TotalCard>
          {someOneOff && <TotalCard label="One-off items" value={money(report?.oneOff)} hint={t("Marked one-off, in the expenses above")} />}
          <TotalCard label="Largest" tone="cyan" value={top ? money(top.amount) : "—"} hint={top ? label(top) : undefined} />
          <TotalCard label="Without a cost centre" value={money(report?.withoutCostCentre)} hint={t("Lines not charged to one")} />
        </div>

        <BarList title={groupBy === "MONTH" ? "Expenses by month" : "Top 10 expenses"} rows={chart} empty={loading ? "Loading…" : "Nothing in this period"} />

        <p className="text-xs text-slate-500">
          {t("Every posting to an expense account in the period (year-end closing left out), in the company currency; refunds and corrections lower it. Click a row: an account shows its months, a cost centre its accounts.")}
        </p>

        <ReusableTable
          data={rows}
          loadError={listError}
          onRetry={load}
          columns={columns}
          pageSize={25}
          loading={loading}
          onRowClick={open}
          defaultSortKey={groupBy === "MONTH" ? "label" : "amount"}
          defaultSortOrder={groupBy === "MONTH" ? "asc" : "desc"}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <ReceiptPercentIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{t("Nothing in this period")}</p>
            </div>
          }
        />
      </div>
    </>
  );
};

export default ExpenseAnalysis;
