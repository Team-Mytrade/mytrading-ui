import React, { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ChevronDownIcon, ChevronRightIcon, SparklesIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import { ToasterService } from "../../../Services/ToasterService";
import { AuthContext } from "../../../context/AuthContext";
import { canAccessPath } from "../../../access/access";
import { useTheme } from "../../../context/ThemeContext";
import { viewedBranch } from "../../../company/branchView";
import { useMyBranches } from "../../../company/branchesApi";
import { CompareKind } from "../../../company/periods";
import { INVOICE_API, apiError, money } from "../../Invoice/invoiceShared";
import { categoryName } from "../../Invoice/oneOff";
import { ExportButtons, Field, FilterBar, Period, PeriodPicker, ReportColumn, ReportWarnings, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { Change, Compare, CompareOptions, chooseKind, datesOf, percentText, rangeText, signed } from "./compareKit";
import { CAUSES, COST_PARTS, EFFECTS, MixRow, effectOn, tx, waterfall } from "./profitChange";
import { t } from "../../../i18n/i18n";

interface AccountRow {
  accountId: number;
  accountCode: string;
  accountName: string;
  before: number;
  now: number;
  amount: number;
}

interface Line {
  cause: string;
  category?: string | null;
  before?: number | null;
  now?: number | null;
  amount: number;
  share?: number | null;
  accounts: AccountRow[];
}

interface Bridge {
  from: string;
  to: string;
  comparedFrom?: string | null;
  comparedTo?: string | null;
  budget: boolean;
  before: number;
  now: number;
  change: number;
  revenueBefore: number;
  revenueNow: number;
  lines: Line[];
  products: MixRow[];
  budgets: string[];
  monthsWithoutBudget: string[];
  warnings: string[];
}

const MODULES = ["INVOICE"];
const INPUT = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20";
// Helped and hurt, with a neutral for the totals (the two hues checked for colour-blind readers on both surfaces); the
// sign beside every bar says it too
const COLORS = {
  light: { up: "#2a78d6", down: "#e34948", total: "#64748b" },
  dark: { up: "#3987e5", down: "#e66767", total: "#9ca3af" },
};
const lineKey = (l: Line) => `${l.cause}:${l.category ?? ""}`;
// 9.1.20: beside purchase prices, exchange rates and landed costs, the cost of goods is what of it couldn't be split
const NOT_SPLIT = COST_PARTS.find((c) => c.cause === "GOODS_COST");
const splitIn = (lines: Line[]) => lines.some((l) => l.cause !== "GOODS_COST" && COST_PARTS.some((c) => c.cause === l.cause));
const causeOf = (l: Line, split: boolean) => (split && l.cause === "GOODS_COST" && NOT_SPLIT ? NOT_SPLIT : CAUSES[l.cause]);
const salesCause = (cause: string) => EFFECTS.some((e) => e.cause === cause) || COST_PARTS.some((c) => c.cause === cause);
const lineName = (l: Line, split = false) => (l.cause === "EXPENSE" ? categoryName(l.category) : tx(causeOf(l, split)?.label ?? l.cause));
const monthLabel = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" });

/**
 * REP-10 (backlog 9.1.20): why the net profit changed between two periods or differs from the budget, as a waterfall of
 * causes that add up to the change. A cause opens to its accounts (and their ledger) or its products.
 */
const ProfitBridge: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { access } = useContext(AuthContext);
  const { theme } = useTheme();
  const colors = theme === "dark" ? COLORS.dark : COLORS.light;
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "last-month"));
  const [compare, setCompare] = useState<Compare>(() => {
    const kind = params.get("compare");
    return {
      kind: kind && ["last-year", "hijri-year", "budget", "custom"].includes(kind) ? (kind as CompareKind) : "previous",
      from: params.get("compareFrom") ?? "",
      to: params.get("compareTo") ?? "",
    };
  });
  const [spread, setSpread] = useState(params.get("spread") === "true");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [bridge, setBridge] = useState<Bridge | null>(null);
  const [loading, setLoading] = useState(false);

  const budget = compare.kind === "budget";
  // Budgets are for the whole company
  const budgetAllowed = !viewedBranch();
  const dates = useMemo(() => (budget ? null : datesOf(compare, period)), [budget, compare, period]);
  const comparedFrom = dates?.from;
  const comparedTo = dates?.to;

  useEffect(() => {
    setBridge(null);
    if (!period.from || !period.to || (!budget && !comparedFrom)) return;
    let alive = true;
    setLoading(true);
    axios
      .get<Bridge>(`${INVOICE_API}/reports/profit-bridge`, {
        params: { from: period.from, to: period.to, ...(budget ? {} : { comparedFrom, comparedTo, spreadByDay: spread || undefined }) },
        skipSessionExpiredHandling: true,
      } as object)
      .then((r) => alive && setBridge(r.data && Array.isArray(r.data.lines) ? r.data : null))
      .catch((err) => alive && ToasterService.error(apiError(err, tx("Failed to load the profit bridge"))))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [period.from, period.to, budget, comparedFrom, comparedTo, spread]);

  const custom = compare.kind === "custom";
  useSyncedParams(setParams, {
    from: period.from,
    to: period.to,
    compare: compare.kind || undefined,
    compareFrom: custom ? compare.from : undefined,
    compareTo: custom ? compare.to : undefined,
    spread: spread && !budget ? "true" : undefined,
  });

  // Causes that changed nothing are left out of the chart; the order is the service's: sales, costs, income, one-off
  const lines = useMemo(() => (bridge?.lines ?? []).filter((l) => num(l.amount) !== 0), [bridge]);
  const split = splitIn(lines);
  const name = (l: Line) => lineName(l, split);
  const chart = useMemo(() => waterfall(num(bridge?.before), lines.map((l) => num(l.amount))), [bridge, lines]);
  const helped = lines.filter((l) => num(l.amount) > 0).reduce((s, l) => s + num(l.amount), 0);
  const hurt = lines.filter((l) => num(l.amount) < 0).reduce((s, l) => s + num(l.amount), 0);
  const beforeLabel = tx(budget ? "Budgeted net profit" : "Net profit before");

  const toggle = (key: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const to = (path: string, extra: Record<string, string> = {}) => `${path}?${new URLSearchParams({ from: period.from, to: period.to, ...extra })}`;
  const compared: Record<string, string> = dates ? { compare: "custom", compareFrom: dates.from, compareTo: dates.to } : {};
  const links = (l: Line): { label: string; path: string; href: string }[] =>
    [
      ...(salesCause(l.cause)
        ? [
            { label: "All products and customers", path: "/reports/price-volume-mix", href: to("/reports/price-volume-mix", compared) },
            { label: "Open Gross Margin", path: "/reports/gross-margin", href: to("/reports/gross-margin", compared) },
          ]
        : []),
      ...(l.cause === "RETURNS" ? [{ label: "Open Returns & Refunds", path: "/reports/returns-refunds", href: to("/reports/returns-refunds") }] : []),
      ...(l.cause === "STOCK_LOSS" ? [{ label: "Open Stock Losses", path: "/reports/stock-loss", href: to("/reports/stock-loss") }] : []),
      ...(l.cause === "TILL" ? [{ label: "Open Till Report", path: "/reports/till-report", href: to("/reports/till-report") }] : []),
      ...(l.cause === "EXPENSE" && l.category === "PEOPLE" ? [{ label: "Open Overtime & Absence", path: "/reports/overtime-absence", href: to("/reports/overtime-absence") }] : []),
      ...(l.cause === "BOOKS" || l.cause === "SALES" || l.cause === "COST_OF_SALES" ? [{ label: "Open Financial Statements", path: "/financialStatements", href: "/financialStatements" }] : []),
    ].filter((x) => canAccessPath(access, x.path));

  // REP-12: Ask MyTrade explains it; the question is only filled in, sending it is up to the person
  const { branches } = useMyBranches();
  const branchCode = branches.find((x) => String(x.id) === viewedBranch())?.code;
  const askWhy = () => {
    const vars = { from: period.from, to: period.to, comparedFrom: comparedFrom ?? "", comparedTo: comparedTo ?? "", branch: branchCode ?? "" };
    const question = budget
      ? tx("Why was our net profit from {from} to {to} not what the budget planned?", vars)
      : tx("Why did our net profit change from {from} to {to}, compared with {comparedFrom} to {comparedTo}?", vars);
    navigate("/ask", { state: { question: branchCode ? `${question} ${tx("(branch {branch})", vars)}` : question } });
  };

  const ledger = canAccessPath(access, "/generalLedger");
  const amountText = (value: number) => (
    <bdi dir="ltr" className={`font-semibold ${value > 0 ? "text-blue-700 dark:text-blue-300" : value < 0 ? "text-red-600 dark:text-red-400" : "text-slate-600 dark:text-gray-300"}`}>
      {signed(value, money)}
    </bdi>
  );

  const detail = (l: Line) => {
    const sales = salesCause(l.cause);
    const moved = (p: MixRow) => num(effectOn(l.cause, p.effects));
    const products = sales
      ? (bridge?.products ?? [])
          .filter((p) => moved(p) !== 0)
          .sort((a, b) => Math.abs(moved(b)) - Math.abs(moved(a)))
          .slice(0, 5)
      : [];
    const hint = causeOf(l, split)?.hint;
    return (
      <div className="space-y-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-[#222222] dark:text-gray-300">
        {hint && <p>{tx(hint)}</p>}
        {sales && products.length > 0 && (
          <div>
            <p className="font-medium text-slate-700 dark:text-gray-200">{tx("Products that moved it most")}</p>
            {products.map((p) => (
              <p key={p.key} className="flex items-center justify-between gap-4 py-0.5">
                {/* Only the service's own names (keys ending in "-") are translated, never a product's */}
                <span className="truncate">{p.key.endsWith("-") ? t(p.label ?? "") : p.label ?? p.key}</span>
                {amountText(moved(p))}
              </p>
            ))}
          </div>
        )}
        {l.accounts.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-slate-500 dark:text-gray-400">
                  <th className="py-1 text-start font-medium">{t("Account")}</th>
                  <th className="py-1 text-end font-medium">{budget ? t("Budget") : tx("Before")}</th>
                  <th className="py-1 text-end font-medium">{tx("Now")}</th>
                  <th className="py-1 text-end font-medium">{tx("Effect on profit")}</th>
                </tr>
              </thead>
              <tbody>
                {l.accounts.map((a) => (
                  <tr key={a.accountId}>
                    <td className="py-1">
                      {ledger ? (
                        <button type="button" title={tx("Open the ledger")} className="text-start text-cyan-700 hover:underline dark:text-cyan-400"
                          onClick={() => navigate("/generalLedger", { state: { accountId: a.accountId } })}>
                          {a.accountCode} {a.accountName}
                        </button>
                      ) : (
                        `${a.accountCode} ${a.accountName}`
                      )}
                    </td>
                    <td className="py-1 text-end"><bdi dir="ltr">{money(a.before)}</bdi></td>
                    <td className="py-1 text-end"><bdi dir="ltr">{money(a.now)}</bdi></td>
                    <td className="py-1 text-end">{amountText(num(a.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {links(l).length > 0 && (
          <p className="flex flex-wrap gap-4">
            {links(l).map((x) => (
              <button key={x.href} type="button" className="text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => navigate(x.href)}>
                {tx(x.label)}
              </button>
            ))}
          </p>
        )}
      </div>
    );
  };

  const track = (index: number, color: string, title: string) => {
    const bar = chart.bars[index];
    return (
      <span className="relative block h-5" title={title}>
        <span className="absolute inset-y-0 w-px bg-slate-300 dark:bg-gray-600" style={{ insetInlineStart: `${chart.zero}%` }} />
        <span className="absolute inset-y-0.5 rounded" style={{ insetInlineStart: `${bar.start}%`, width: `max(${bar.width}%, 2px)`, backgroundColor: color }} />
      </span>
    );
  };
  const GRID = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-2 py-1 sm:grid-cols-[minmax(10rem,16rem)_minmax(0,1fr)_8rem_4.5rem]";
  const totalRow = (index: number, label: string, value: number) => (
    <div className={GRID}>
      <span className="text-sm font-semibold text-slate-900 dark:text-white">{label}</span>
      <span className="order-last col-span-2 sm:order-none sm:col-span-1">{track(index, colors.total, `${label}: ${money(value)}`)}</span>
      <bdi dir="ltr" className="text-end text-sm font-semibold text-slate-900 dark:text-white">{money(value)}</bdi>
      <span className="hidden sm:block" />
    </div>
  );

  const exportColumns: ReportColumn<Line>[] = [
    { label: tx("Cause"), value: name },
    { label: budget ? "Budget" : tx("Before"), value: (l) => (l.before === null || l.before === undefined ? "" : num(l.before)), format: "money" },
    { label: tx("Now"), value: (l) => (l.now === null || l.now === undefined ? "" : num(l.now)), format: "money" },
    { label: tx("Effect on profit"), value: (l) => num(l.amount), format: "money" },
    { label: tx("Share of the change"), value: (l) => (l.share === null || l.share === undefined ? "" : num(l.share)), format: "percent" },
  ];
  const against = budget ? t("Budget") : dates ? rangeText(dates) : "";

  return (
    <>
      <PageMeta title={tx("Profit Bridge")} description="Why the net profit changed, cause by cause" />
      <PageBreadcrumb pageTitle={tx("Profit Bridge")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={
            <ExportButtons
              modules={MODULES}
              disabled={loading || !bridge}
              report={{
                title: tx("Profit Bridge"),
                period,
                columns: exportColumns,
                rows: bridge ? [{ cause: beforeLabel, amount: num(bridge.before), accounts: [] }, ...lines] : [],
                totals: bridge ? { cause: tx("Net profit now"), amount: num(bridge.now), accounts: [] } : undefined,
                details: [{ label: "Compared with", value: against }],
              }}
            />
          }
        >
          <PeriodPicker value={period} onChange={setPeriod} />
          <Field label="Compare with">
            {/* A bridge always compares: the "Nothing" choice goes back to the previous period */}
            <select className={INPUT} value={compare.kind} onChange={(e) => setCompare(chooseKind((e.target.value || "previous") as CompareKind, compare, period))}>
              <CompareOptions budget={budgetAllowed || budget} selected={compare.kind} />
            </select>
          </Field>
          {custom && (
            <>
              <Field label="Compared from">
                <input type="date" className={INPUT} value={compare.from} onChange={(e) => setCompare({ ...compare, from: e.target.value })} />
              </Field>
              <Field label="Compared to">
                <input type="date" className={INPUT} value={compare.to} onChange={(e) => setCompare({ ...compare, to: e.target.value })} />
              </Field>
            </>
          )}
          {!custom && dates && <span className="pb-2.5 text-xs text-slate-500">{rangeText(dates)}</span>}
          {!budget && !dates && <span className="pb-2.5 text-xs text-red-600">{tx("The compared dates could not be worked out: choose others.")}</span>}
          {!budget && (
            <label
              className="flex h-10 items-center gap-2 text-sm text-slate-700"
              title={t("Rent, salaries, depreciation and other accounts set to spread count each month's amount by the days of this period")}
            >
              <input type="checkbox" checked={spread} onChange={(e) => setSpread(e.target.checked)} />
              {t("Spread monthly costs by day")}
            </label>
          )}
        </FilterBar>

        <ReportWarnings warnings={bridge?.warnings?.map((w) => tx(w))} />
        {bridge?.budget && bridge.budgets.length === 0 && <ReportWarnings warnings={[t("There is no budget for these months. Set one on the Budgets page.")]} />}
        {bridge?.budget && bridge.budgets.length > 0 && bridge.monthsWithoutBudget.length > 0 && (
          <ReportWarnings warnings={[tx("No budget covers {months}; nothing is planned for them.", { months: bridge.monthsWithoutBudget.map(monthLabel).join(", ") })]} />
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Net profit now")} tone="cyan" value={bridge ? money(bridge.now) : "—"}>
            {bridge && <Change now={bridge.now} then={bridge.before} better="up" />}
          </TotalCard>
          <TotalCard label={tx("Net sales and income")} value={bridge ? money(bridge.revenueNow) : "—"}>
            {bridge && <Change now={bridge.revenueNow} then={bridge.revenueBefore} better="up" />}
          </TotalCard>
          <TotalCard label={tx("What helped")} tone="green" value={bridge ? `⁦${signed(helped, money)}⁩` : "—"} />
          <TotalCard label={tx("What hurt")} tone="red" value={bridge ? `⁦${signed(hurt, money)}⁩` : "—"} />
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-[#191919]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{tx("Why the profit changed")}</h2>
              {bridge && canAccessPath(access, "/ask") && (
                <button type="button" onClick={askWhy} className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400">
                  <SparklesIcon className="h-3.5 w-3.5" /> {t("Ask MyTrade")}
                </button>
              )}
            </div>
            <p className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-gray-300">
              {([["Net profit", colors.total], ["Helped", colors.up], ["Hurt", colors.down]] as const).map(([label, color]) => (
                <span key={label} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                  {tx(label)}
                </span>
              ))}
            </p>
          </div>
          {!bridge ? (
            <p className="py-8 text-center text-sm text-slate-500">{loading ? t("Loading…") : "—"}</p>
          ) : (
            <div className="mt-3">
              {totalRow(0, beforeLabel, num(bridge.before))}
              {lines.length === 0 && <p className="px-2 py-3 text-sm text-slate-500">{tx("Nothing changed the profit in these dates")}</p>}
              {lines.map((l, i) => {
                const key = lineKey(l);
                const shown = open.has(key);
                const amount = num(l.amount);
                return (
                  <div key={key}>
                    <button type="button" aria-expanded={shown} onClick={() => toggle(key)} className={`${GRID} rounded-lg text-start hover:bg-slate-50 dark:hover:bg-[#222222]`}>
                      <span className="flex min-w-0 items-center gap-1 text-sm text-slate-700 dark:text-gray-200">
                        {shown ? <ChevronDownIcon className="h-3.5 w-3.5 shrink-0" /> : <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />}
                        <span className="truncate">{name(l)}</span>
                      </span>
                      <span className="order-last col-span-2 sm:order-none sm:col-span-1">
                        {track(i + 1, amount > 0 ? colors.up : colors.down, `${name(l)}: ⁦${signed(amount, money)}⁩`)}
                      </span>
                      <span className="text-end text-sm">{amountText(amount)}</span>
                      <bdi dir="ltr" title={tx("Share of the change")} className="hidden text-end text-xs text-slate-500 sm:block dark:text-gray-400">
                        {l.share === null || l.share === undefined ? "" : percentText(num(l.share))}
                      </bdi>
                    </button>
                    {shown && <div className="px-2 pb-2 pt-1">{detail(l)}</div>}
                  </div>
                );
              })}
              {totalRow(lines.length + 1, tx("Net profit now"), num(bridge.now))}
            </div>
          )}
        </section>
        <p className="text-xs text-slate-500">{tx("Click a cause to see what is behind it.")}</p>
      </div>
    </>
  );
};

export default ProfitBridge;
