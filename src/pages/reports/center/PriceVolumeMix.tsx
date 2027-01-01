import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ChartBarIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { viewedBranch } from "../../../company/branchView";
import { branchLabel, useMyBranches } from "../../../company/branchesApi";
import { INVOICE_API, apiError, money } from "../../Invoice/invoiceShared";
import { ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { Change, ComparePicker, datesOf, rangeText, signed, useCompare } from "./compareKit";
import { COST_PARTS, EFFECTS, Effects, MixRow, costIsSplit, shownEffects, tx } from "./profitChange";
import { t } from "../../../i18n/i18n";

type GroupBy = "PRODUCT" | "CUSTOMER" | "SALES_PERSON" | "BRANCH";

const GROUPS: { value: GroupBy; label: string; column: string; prefix: string }[] = [
  { value: "PRODUCT", label: "By product", column: "Product", prefix: "P" },
  { value: "CUSTOMER", label: "By customer", column: "Customer", prefix: "C" },
  { value: "SALES_PERSON", label: "By sales person", column: "Sales person", prefix: "S" },
  { value: "BRANCH", label: "By branch", column: "Branch", prefix: "B" },
];

interface Report {
  rows: MixRow[];
  totals: Effects;
  costsKnown: boolean;
  warnings: string[];
}

type Row = MixRow & { id: string };
// Shows what goods cost: a finance report
const MODULES = ["INVOICE"];

/**
 * REP-11 (backlog 9.1.20): why the gross margin of sales changed between two periods: volume, product mix, price,
 * discount, cost, new and stopped products, returns and credit notes; the parts add up to the change.
 */
const PriceVolumeMix: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "last-month"));
  const [groupBy, setGroupBy] = useState<GroupBy>(() => GROUPS.find((g) => g.value === params.get("groupBy"))?.value ?? "PRODUCT");
  const { compare, setCompare, values: compareValues } = useCompare(params, period);
  // It always compares: with the previous period unless another is chosen
  const chosen = useMemo(() => (compare.kind ? compare : { ...compare, kind: "previous" as const }), [compare]);
  const dates = useMemo(() => datesOf(chosen, period), [chosen, period]);
  const [listError, setListError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const { branches } = useMyBranches();
  const manyBranches = branches.length > 1 && !viewedBranch();
  const comparedFrom = dates?.from;
  const comparedTo = dates?.to;

  useEffect(() => {
    setListError(null);
    setReport(null);
    if (!period.from || !period.to || !comparedFrom || !comparedTo) return;
    let alive = true;
    setLoading(true);
    axios
      .get<Report>(`${INVOICE_API}/reports/price-volume-mix`, {
        params: { from: period.from, to: period.to, comparedFrom, comparedTo, groupBy },
        skipSessionExpiredHandling: true,
      } as object)
      .then((r) => alive && setReport(r.data && Array.isArray(r.data.rows) ? r.data : null))
      .catch((err) => { if (alive) { setListError(err); ToasterService.error(apiError(err, tx("Failed to load price, volume and mix"))); } })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [period.from, period.to, comparedFrom, comparedTo, groupBy, retry]);

  useSyncedParams(setParams, { from: period.from, to: period.to, groupBy, ...compareValues });

  const group = GROUPS.find((g) => g.value === groupBy) ?? GROUPS[0];
  // Only the service's own names (keys ending in "-") are translated, never a customer's or product's
  const label = (r: MixRow) =>
    r.key.endsWith("-") ? t(r.label ?? "") : groupBy === "BRANCH" ? branchLabel(branches, Number(r.key.slice(1))) : r.label ?? r.key;
  const rows: Row[] = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: r.key })), [report]);
  const totals = report?.totals;
  // Parts nothing has are left out; the cost of goods shows as its parts where it is split (9.1.20)
  const parts = shownEffects(rows.map((r) => r.effects), ["volume", "mix", "price", "discount", "cost"]);
  const split = totals ? costIsSplit([totals, ...rows.map((r) => r.effects)]) : false;

  const openRow = (r: Row) => {
    const id = /^[A-Z]\d+$/.test(r.key) ? r.key.slice(1) : null;
    if (!id) return;
    const extra: Record<string, string> =
      groupBy === "PRODUCT"
        ? { groupBy: "CUSTOMER", productId: id, productName: label(r) }
        : groupBy === "CUSTOMER"
          ? { groupBy: "PRODUCT", customerId: id }
          : groupBy === "SALES_PERSON"
            ? { groupBy: "CUSTOMER", salesPersonId: id }
            : { groupBy: "PRODUCT", branch: id };
    const compared: Record<string, string> = dates ? { compare: "custom", compareFrom: dates.from, compareTo: dates.to } : {};
    navigate(`/reports/gross-margin?${new URLSearchParams({ from: period.from, to: period.to, ...compared, ...extra })}`);
  };

  const figure = (key: keyof Effects, text: string, isChange: boolean, strong = false): ColumnDef<Row> => ({
    key,
    label: text,
    sortable: true,
    headerClassName: "text-right",
    className: "text-right",
    sortValueGetter: (r) => num(r.effects[key]),
    render: (r) => {
      const value = num(r.effects[key]);
      return (
        <span dir="ltr" className={`text-sm ${strong ? "font-semibold" : ""} ${!isChange || value === 0 ? "text-slate-600" : value > 0 ? "text-green-700" : "text-red-600"}`}>
          {isChange ? (value === 0 ? "—" : signed(value, money)) : money(value)}
        </span>
      );
    },
  });

  const columns: ColumnDef<Row>[] = [
    {
      key: "label",
      label: group.column,
      sortable: true,
      sortValueGetter: label,
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900">{label(r)}</span>
          {r.code && <span className="block text-xs text-slate-500">{r.code}</span>}
        </span>
      ),
    },
    figure("before", tx("Before"), false),
    ...parts.map((e) => figure(e.key, tx(e.label), true)),
    figure("now", tx("Now"), false),
    figure("total", "Difference", true, true),
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: group.column, value: (r) => (r.key === "totals" ? r.label : label(r)) },
    ...(groupBy === "BRANCH" || groupBy === "SALES_PERSON" ? [] : [{ label: "Code", value: (r: Row) => r.code ?? "" } as ReportColumn<Row>]),
    { label: tx("Before"), value: (r) => num(r.effects.before), format: "money" },
    ...parts.map((e): ReportColumn<Row> => ({ label: tx(e.label), value: (r) => num(r.effects[e.key]), format: "money" })),
    { label: tx("Now"), value: (r) => num(r.effects.now), format: "money" },
    { label: "Difference", value: (r) => num(r.effects.total), format: "money" },
  ];
  const sum = (...values: unknown[]) => `⁦${signed(values.reduce<number>((s, v) => s + num(v), 0), money)}⁩`;

  return (
    <>
      <PageMeta title={tx("Price, Volume and Mix")} description="Why the gross margin of sales changed" />
      <PageBreadcrumb pageTitle={tx("Price, Volume and Mix")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={
            <ExportButtons
              modules={MODULES}
              disabled={loading || rows.length === 0}
              report={{
                title: tx("Price, Volume and Mix"),
                period,
                columns: exportColumns,
                rows,
                totals: totals ? { id: "totals", key: "totals", label: t("Total"), effects: totals } : undefined,
                details: [{ label: "Grouped", value: t(group.label) }, ...(dates ? [{ label: "Compared with", value: rangeText(dates) }] : [])],
                compact: true,
              }}
            />
          }
        >
          <PeriodPicker value={period} onChange={setPeriod} />
          <ComparePicker value={chosen} onChange={setCompare} period={period} dates={dates} />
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

        <ReportWarnings warnings={report?.warnings?.map((w) => tx(w))} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Change in gross margin")} tone="cyan" value={totals ? sum(totals.total) : "—"}>
            {totals && <Change now={totals.now} then={totals.before} better="up" />}
          </TotalCard>
          <TotalCard label={tx("Volume and mix")} value={totals ? sum(totals.volume, totals.mix) : "—"} hint={totals ? `${tx("Product mix")} ${sum(totals.mix)}` : undefined} />
          <TotalCard label={tx("Price and discounts")} value={totals ? sum(totals.price, totals.discount) : "—"} hint={totals ? `${tx("Discounts")} ${sum(totals.discount)}` : undefined} />
          <TotalCard
            label={tx("Cost of goods a unit")}
            value={totals ? sum(totals.cost) : "—"}
            hint={totals && split ? undefined : tx("Dearer or cheaper goods: purchase prices, exchange rates and landed costs")}
          >
            {totals && split && (
              <ul className="mt-0.5 space-y-0.5 text-xs text-slate-500">
                {COST_PARTS.filter((c) => num(totals[c.key]) !== 0).map((c) => (
                  <li key={c.key} className="flex justify-between gap-2">
                    <span>{tx(c.label)}</span>
                    <bdi dir="ltr" className="whitespace-nowrap">{sum(totals[c.key])}</bdi>
                  </li>
                ))}
              </ul>
            )}
          </TotalCard>
        </div>

        <details className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">{tx("Parts that add up to the change")}</summary>
          <ul className="mt-2 space-y-1">
            {EFFECTS.map((e) => (
              <li key={e.key}>
                <span className="font-medium text-slate-700">{tx(e.label)}:</span> {tx(e.hint)}
                {e.key === "cost" && (
                  <ul className="mt-1 space-y-1 ps-4">
                    {COST_PARTS.map((c) => (
                      <li key={c.key}>
                        <span className="font-medium text-slate-700">{tx(c.label)}:</span> {tx(c.hint)}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </details>

        <p className="text-xs text-slate-500">
          {tx("Click a row to see its sales in Gross Margin.")} {tx("By customer, a price is what each customer paid; by product, what all of them paid together.")}
        </p>

        <ReusableTable
          key={groupBy}
          data={rows}
          loadError={listError}
          onRetry={() => setRetry((n) => n + 1)}
          columns={columns}
          pageSize={25}
          loading={loading}
          onRowClick={openRow}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <ChartBarIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{tx("Nothing was sold in either period")}</p>
            </div>
          }
        />
      </div>
    </>
  );
};

export default PriceVolumeMix;
