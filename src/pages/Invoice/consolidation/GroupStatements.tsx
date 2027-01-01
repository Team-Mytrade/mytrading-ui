import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { formatDate } from "../../../company/format";
import { ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, TotalCard, initialPeriod, num, useSyncedParams } from "../../reports/center/reportKit";
import { CARD, CARD_TITLE } from "../../Payroll/hrmsUi";
import { money } from "../invoiceShared";
import { MATCH_LABEL, Match, tb } from "./between";
import { GROUP_API, Printed, Statements, TD, TH, groupError, hasMinority, profitLines, sheetLines, tx, warningText } from "./consolidation";
import LoadProblem from "../../../components/common/LoadProblem";

const MANY = 8;

export const Amount: React.FC<{ value: number | null | undefined; currency: string | null; dash?: boolean }> = ({ value, currency, dash }) =>
  value == null ? null : dash && num(value) === 0 ? <span className="text-slate-400">—</span> : (
    <bdi dir="ltr" className={num(value) < 0 ? "text-rose-600 dark:text-rose-400" : undefined}>{money(value, currency)}</bdi>
  );

/** The consolidated profit and loss or balance sheet: a column per company, the eliminations and the group. */
const GroupStatements: React.FC<{ view: "profit" | "sheet"; tab: string }> = ({ view, tab }) => {
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [data, setData] = useState<Statements | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [again, setAgain] = useState(0);
  useSyncedParams(setParams, { tab: tab === "profit" ? undefined : tab, from: period.from, to: period.to });

  useEffect(() => {
    let current = true;
    setData(null);
    setError(null);
    axios.get<Statements>(`${GROUP_API}/statements`, { params: { from: period.from, to: period.to } })
      .then((r) => current && setData(r.data))
      .catch((err) => current && setError(groupError(err, tx("The consolidated statements could not be loaded"))));
    return () => {
      current = false;
    };
  }, [period.from, period.to, again]);

  const lines = useMemo(() => (data ? (view === "profit" ? profitLines(data) : sheetLines(data)) : []), [data, view]);
  const companies = data?.companies.filter((c) => c.included) ?? [];
  const warnings = data?.warnings ?? [];
  const title = view === "profit" ? "Consolidated profit & loss" : "Consolidated balance sheet";

  const columns: ReportColumn<Printed>[] = [
    { label: tx("Account"), value: (r) => (r.code ? `${r.code} ${r.label}` : r.label) },
    ...companies.map((c): ReportColumn<Printed> => ({ label: c.name, value: (r) => (r.amounts ? num(r.amounts[c.tenantId]) : null), format: "money" })),
    { label: tx("Eliminations"), value: (r) => (r.eliminations == null ? null : num(r.eliminations)), format: "money" },
    { label: tx("Group"), value: (r) => (r.total == null ? null : num(r.total)), format: "money" },
  ];

  const rowClass: Record<Printed["kind"], string> = {
    head: "bg-slate-50 font-semibold text-slate-600 dark:bg-[#222222] dark:text-gray-300",
    row: "text-slate-700 dark:text-gray-200",
    sum: "font-semibold text-slate-900 dark:text-white",
    grand: "border-y border-slate-200 bg-cyan-50/60 font-semibold text-slate-900 dark:border-gray-700 dark:bg-cyan-500/10 dark:text-white",
    note: "italic text-slate-500 dark:text-gray-400",
  };

  return (
    <div className="space-y-4">
      <FilterBar actions={data && (
        <ExportButtons modules={["INVOICE"]} report={{
          title, period, columns, rows: lines, compact: companies.length > 4,
          details: [{ label: "Group", value: data.groupName }, { label: "Currency", value: data.currency }],
        }} />
      )}>
        <PeriodPicker value={period} onChange={setPeriod} />
      </FilterBar>

      {error && (
        <LoadProblem message={error} onRetry={() => setAgain((n) => n + 1)} size="page" card>
          {/ rate/.test(error) && <Link to="/exchangeRates" className="text-sm font-semibold text-cyan-700 underline dark:text-cyan-400">{tx("Exchange Rates")}</Link>}
        </LoadProblem>
      )}
      {!data && !error && <p className="py-10 text-center text-sm text-slate-400">{tx("Loading...")}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {view === "profit" ? (
              <>
                <TotalCard label={tx("Revenue")} tone="cyan" value={money(data.revenue.total, data.currency)} />
                <TotalCard label={tx("Net profit")} tone={num(data.netProfit.total) < 0 ? "red" : "green"} value={money(data.netProfit.total, data.currency)} />
                <TotalCard label={tx("Other shareholders")} value={money(data.minorityProfit, data.currency)} />
                <TotalCard label={tx("Owners' profit")} value={money(data.ownersProfit, data.currency)} />
              </>
            ) : (
              <>
                <TotalCard label={tx("Total assets")} tone="cyan" value={money(data.assets.total, data.currency)} />
                <TotalCard label={tx("Total liabilities")} value={money(data.liabilities.total, data.currency)} />
                <TotalCard label={tx("Other shareholders")} value={money(data.minorityEquity, data.currency)} />
                <TotalCard label={tx("Owners' equity")} tone={num(data.ownersEquity) < 0 ? "red" : "green"} value={money(data.ownersEquity, data.currency)} />
              </>
            )}
          </div>

          {warnings.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              {(all ? warnings : warnings.slice(0, MANY)).map((w, i) => (
                <li key={i} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{w.kind === "BETWEEN" ? tb("{company}: {what} don't agree. See Between companies.", { company: w.company ?? "", what: tb(MATCH_LABEL[w.detail as Match["kind"]]) }) : warningText(w)}</span></li>
              ))}
              {!all && warnings.length > MANY && (
                <li><button type="button" className="font-semibold underline" onClick={() => setAll(true)}>{tx("and {n} more", { n: warnings.length - MANY })}</button></li>
              )}
            </ul>
          )}

          <div className={`${CARD} overflow-x-auto`}>
            <table className="min-w-full">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{tx("Account")}</th>
                  {companies.map((c) => <th key={c.tenantId} className={`${TH} text-end`}>{c.name}</th>)}
                  <th className={`${TH} text-end`}>{tx("Eliminations")}</th>
                  <th className={`${TH} text-end`}>{tx("Group")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {lines.map((l) => (
                  <tr key={l.id} className={rowClass[l.kind]}>
                    <td className={`${TD} ${l.kind === "row" ? "ps-6" : "!text-inherit"}`}>
                      {l.code ? <bdi><span className="text-slate-400">{l.code}</span>{" "}{l.label}</bdi> : l.label}
                    </td>
                    {companies.map((c) => (
                      <td key={c.tenantId} className={`${TD} whitespace-nowrap text-end !text-inherit`}>
                        {l.amounts && <Amount value={l.amounts[c.tenantId] ?? 0} currency={data.currency} dash />}
                      </td>
                    ))}
                    <td className={`${TD} whitespace-nowrap text-end !text-inherit`}><Amount value={l.eliminations} currency={data.currency} dash /></td>
                    <td className={`${TD} whitespace-nowrap text-end font-semibold !text-inherit`}><Amount value={l.total} currency={data.currency} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`${CARD} overflow-x-auto`}>
            <h2 className={`${CARD_TITLE} px-4 py-3`}>{tx("Companies")}</h2>
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{tx("Company")}</th>
                  <th className={TH}>{tx("Share")}</th>
                  <th className={TH}>{tx("In the group since")}</th>
                  <th className={TH}>{tx("Currency")}</th>
                  <th className={`${TH} text-end`}>{tx("Closing rate")}</th>
                  {hasMinority(data) && <th className={`${TH} text-end`}>{tx("Other shareholders")}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {data.companies.map((c) => (
                  <tr key={c.tenantId} className={c.included ? "" : "opacity-60"}>
                    <td className={TD}>{c.name}</td>
                    <td className={TD}>{c.parent ? tx("Parent") : <bdi dir="ltr">{num(c.ownershipPercent)}%</bdi>}</td>
                    <td className={TD}>{c.joinedOn ? formatDate(c.joinedOn) : tx("Always")}</td>
                    <td className={TD}>{c.currency}</td>
                    <td className={`${TD} text-end`}>{c.closingRate == null || c.currency === data.currency ? "—" : <bdi dir="ltr">{num(c.closingRate)}</bdi>}</td>
                    {hasMinority(data) && (
                      <td className={`${TD} text-end`}><Amount value={view === "profit" ? c.minorityProfit : c.minorityEquity} currency={data.currency} dash /></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-500 dark:text-gray-400">
            {tx("Every company counts in full, in {currency}. Balances are translated at the rate of the last day; income, expenses and equity at the rate of each entry's day. What the companies owe and sold each other is taken out as far as their books agree (Between companies).", { currency: data.currency })}
          </p>
        </>
      )}
    </div>
  );
};

export default GroupStatements;
