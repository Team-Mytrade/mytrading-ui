// REP-9 (backlog 9.1.10): what was earned today, this week and this month, beside the same point of the one before, and
// the month's net profit so far. For people who may read the Gross Margin report; the net profit for those who may also
// open the financial statements (the dashboard asks for it only then).
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, PiggyBank } from "lucide-react";
import { EmptyState, Panel, formatDate, formatMoney } from "./dashboardKit";
import { formatMoney as exactMoney, weekdayName } from "../../company/format";
import { t } from "../../i18n/i18n";
import { type ProfitOverview, changeText, marginLink, percentText, spanNames, uncostedOf } from "./profitFigures";

/** Amounts and percentages keep their order in Arabic (a minus stays in front). */
const Ltr = ({ children, title }: { children: ReactNode; title?: string }) => <bdi dir="ltr" title={title}>{children}</bdi>;

/** Up or down on the same point before: an arrow and a sign, not the colour alone. */
const Change = ({ change }: { change: number }) => {
  const Icon = change < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={`inline-flex items-center gap-0.5 font-semibold ${change < 0 ? "text-rose-700 dark:text-rose-300" : change > 0 ? "text-emerald-700 dark:text-emerald-300" : ""}`}>
      {change !== 0 && <Icon className="h-3 w-3 flex-none" aria-hidden />}
      <Ltr>{changeText(change)}</Ltr>
    </span>
  );
};

/** One figure: its name, the amount and its share of the sales; under it what it compares with. */
function Row({ to, name, dates, value, share, shareBefore = null, sales, change, before }: {
  to: string;
  name: string;
  dates: string;
  value: ReactNode;
  share: number | null;
  shareBefore?: number | null;
  sales?: ReactNode;
  change: number | null;
  before: ReactNode;
}) {
  return (
    <li className="px-4 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Link to={to} title={dates} className="text-sm font-semibold text-slate-800 hover:underline dark:text-gray-100">{name}</Link>
        <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
          {value} <span className="text-xs font-medium text-slate-600 dark:text-[#d4d4d4]">{share !== null && <Ltr>{percentText(share)}</Ltr>}</span>
          {share !== null && shareBefore !== null && <span className="text-[11px] font-normal text-slate-500 dark:text-[#a3a3a3]"> · {t("was {percent}", { percent: percentText(shareBefore) })}</span>}
        </span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[11px] text-slate-500 dark:text-[#a3a3a3]">
        <span>{sales}</span>
        <span className="inline-flex flex-wrap items-center justify-end gap-x-1">{change !== null && <Change change={change} />}{before}</span>
      </div>
    </li>
  );
}

export default function ProfitPanel({ overview, loading }: { overview?: ProfitOverview; loading: boolean }) {
  const currency = overview?.currency;
  const money = (v: number, compact: boolean) => <Ltr title={exactMoney(v, { currency })}>{formatMoney(v, currency, compact)}</Ltr>;
  const dates = (from: string, to: string) => (from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`);
  const uncosted = uncostedOf(overview);
  const net = overview?.net;
  return (
    <Panel title={t("Profit")} subtitle={t("Gross profit: sales before tax less what the goods cost")} icon={PiggyBank} bodyClass="p-0">
      {!overview ? (
        <EmptyState loading={loading}>{t("Profit figures are not available.")}</EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-gray-200 dark:divide-gray-800">
            {overview.periods.map((p) => {
              const names = spanNames(p, (date) => weekdayName(new Date(`${date}T00:00:00`), "long"));
              return (
                <Row key={p.span} to={marginLink(p)} name={t(names.now)} dates={dates(p.now.from, p.now.to)}
                  value={overview.costsKnown ? money(p.now.grossProfit, false) : "—"}
                  share={overview.costsKnown ? p.now.marginPercent : null} shareBefore={p.before.marginPercent}
                  sales={<>{t("Sales")} {money(p.now.netSales, true)}</>}
                  // Today is still running, so it isn't measured against a whole day
                  change={overview.costsKnown && p.span !== "DAY" ? p.change : null}
                  before={
                    <span title={dates(p.before.from, p.before.to)}>
                      {t(names.before, names.vars)}: {money(overview.costsKnown ? p.before.grossProfit : p.before.netSales, true)}
                    </span>
                  } />
              );
            })}
            {net && (
              <Row to="/financialStatements" name={t("Net profit this month")} dates={dates(net.from, net.to)} value={money(net.netProfit, false)}
                share={net.revenue ? (net.netProfit / net.revenue) * 100 : null} change={net.change} sales={t("Estimate")}
                before={<span title={dates(net.comparedFrom, net.comparedTo)}>{t("same days last month")}: {money(net.comparedNetProfit, true)}</span>} />
            )}
          </ul>
          <div className="space-y-1 px-4 pb-2 text-[11px] leading-snug text-slate-500 dark:text-[#a3a3a3]">
            {!overview.costsKnown && <p className="text-amber-800 dark:text-amber-300">{t("What the goods cost could not be read, so gross profit isn't shown. Try again in a moment.")}</p>}
            {overview.costsKnown && uncosted > 0 && (
              <p>{t("{amount} of this month's sales have no known cost and are left out of the gross profit.", { amount: exactMoney(uncosted, { currency, whole: true }) })}</p>
            )}
            {net && (
              <p>
                {t("Net profit is an estimate from the books: rent, salaries and other monthly costs are spread by day.")}
                {!!net.oneOff && ` ${t("One-off items in it: {amount}.", { amount: exactMoney(net.oneOff, { currency, whole: true }) })}`}
                {net.estimatedAccounts.length > 0 && ` ${t("Not posted yet, counted as last month: {accounts}.", { accounts: net.estimatedAccounts.join(", ") })}`}
                {net.missingAccounts.length > 0 && ` ${t("Not posted and not in it: {accounts}.", { accounts: net.missingAccounts.join(", ") })}`}
              </p>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}
