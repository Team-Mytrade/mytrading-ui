import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router";
import { CalendarClock, EyeOff, RefreshCw, SlidersHorizontal, Tags } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { ExportButtons, ReportColumn, ReportWarnings, TotalCard } from "../reports/center/reportKit";
import { t, useLanguage } from "../../i18n/i18n";
import PriceSuggestionSettingsDialog, { PRICE_SUGGESTIONS_API, PriceSuggestionSettings } from "./PriceSuggestionSettingsDialog";
import PriceAcceptDialog, { ListMade } from "./PriceAcceptDialog";
import PriceDecisionLog from "./PriceDecisionLog";
import ExpiryMarkdown, { expiryRuleLabel } from "./ExpiryMarkdown";
import { KINDS, kindLabel as label, tx } from "./priceSuggestionText";

/**
 * Price Suggestions (LEAD-27 step 2, backlog 10.24): a higher price for what runs out before its next delivery, a
 * discount for what expires unsold, is slow or is too much, never below cost plus the company's lowest margin. Off until
 * the company turns it on. Accepted prices go into a draft price list in sales (step 3); nothing here changes a price, except
 * the company's own rule for near-expiry goods (ExpiryMarkdown, short path I2).
 */
type Kind = "RAISE" | "EXPIRING" | "SLOW" | "EXCESS";
interface Suggestion {
  productId: number; productCode: string | null; productName: string | null; kind: Kind; price: number; suggested: number; percent: number;
  lowest: number | null; limited: boolean; cost: number | null; marginNow: number | null; marginAfter: number | null; validUntil: string;
  units: number; stockValue: number | null; givenAway: number | null; extra: number | null; weeklyDemand: number; runOut: string | null;
  backOn: string | null; gapDays: number | null; lost: number | null; accuracy: number | null; expiry: string | null; ageBand: string | null;
}
interface Suggestions {
  enabled: boolean; asOf: string | null; incomingKnown: boolean; pricesKnown: boolean; atLowest: number; costUnknown: number; products: Suggestion[];
}
type Row = Suggestion & { id: string; name: string };

const MODULES = ["INVENTORY"];

const why = (r: Suggestion) => {
  const n = formatNumber(r.units, 0);
  if (r.kind === "RAISE") {
    return r.backOn
      ? tx("Runs out on {date}; the next delivery is on {back}.", { date: formatDate(r.runOut), back: formatDate(r.backOn) })
      : tx("Runs out on {date} with nothing on order in time.", { date: formatDate(r.runOut) });
  }
  if (r.kind === "EXPIRING") return tx("{n} units won't sell before they expire, the first on {date}.", { n, date: formatDate(r.expiry) });
  if (r.kind === "SLOW") return tx("{n} slow units won't sell in 13 weeks; most are {band} days old.", { n, band: r.ageBand ?? "" });
  return tx("{n} units more than needed, and they won't sell in 13 weeks.", { n });
};

const percent = (value: number) => `${value > 0 ? "+" : ""}${formatNumber(value, 1)}%`;

export default function PriceSuggestions() {
  useLanguage();
  const { access } = useContext(AuthContext);
  const canSet = hasPermission(access, "INVENTORY:ADMIN");
  const canAccept = hasPermission(access, "SALES:CREATE");
  const [tab, setTab] = useState<"suggestions" | "decisions">("suggestions");
  const [chosen, setChosen] = useState<Set<number | string>>(new Set());
  const [accepting, setAccepting] = useState<Row[]>([]);
  const [made, setMade] = useState<ListMade[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<Suggestions | null>(null);
  const [settings, setSettings] = useState<PriceSuggestionSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState<Kind | "">("");
  const [editing, setEditing] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);

  const load = useCallback(() => {
    setListError(null);
    setLoading(true);
    const suggestions = axios.get<Suggestions>(PRICE_SUGGESTIONS_API, { quiet: true } as object)
      .then((r) => setReport(r.data && Array.isArray(r.data.products) ? r.data : null))
      .catch((e) => { setListError(e); setReport(null); ToasterService.error(apiError(e, tx("Could not load the price suggestions"))); });
    const saved = axios.get<PriceSuggestionSettings>(`${PRICE_SUGGESTIONS_API}/settings`, { quiet: true } as object)
      .then((r) => setSettings(r.data)).catch(() => setSettings(null));
    Promise.all([suggestions, saved]).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const all: Row[] = useMemo(() => (report?.products ?? []).map((p) => ({
    ...p, id: String(p.productId), name: p.productName ?? p.productCode ?? t("Product #{id}", { id: p.productId }),
  })), [report]);
  const rows = useMemo(() => (kind ? all.filter((r) => r.kind === kind) : all), [all, kind]);

  const accepted = (lists: ListMade[]) => {
    setAccepting([]);
    setChosen(new Set());
    setMade(lists);
    load();
  };
  const dismiss = async (r: Row) => {
    try {
      await axios.post(`${PRICE_SUGGESTIONS_API}/dismiss`, { productId: r.productId, kind: r.kind }, { quiet: true } as object);
      ToasterService.success(tx("{name} won't be suggested for 30 days", { name: r.name }));
      load();
    } catch (e) {
      ToasterService.error(apiError(e, tx("The suggestion could not be dismissed")));
    }
  };

  const raises = rows.filter((r) => r.kind === "RAISE");
  const discounts = rows.filter((r) => r.kind !== "RAISE");
  const sum = (list: Row[], pick: (r: Row) => number | null) => list.reduce((total, r) => total + (pick(r) ?? 0), 0);
  const warnings = [
    ...(report && !report.incomingKnown ? [tx("Purchase orders could not be read, so no price rise is suggested.")] : []),
    ...(report && !report.pricesKnown ? [tx("Selling prices could not be read, so nothing can be suggested now.")] : []),
  ];
  const left = [
    ...(report?.atLowest ? [tx("Need a discount but already sell at the lowest price allowed: {n}.", { n: report.atLowest })] : []),
    ...(report?.costUnknown ? [tx("Need a discount but the cost isn't known: {n}.", { n: report.costUnknown })] : []),
  ];

  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const small = "block text-xs text-slate-500 dark:text-gray-400";
  const columns: ColumnDef<Row>[] = [
    {
      key: "name", label: t("Product"), sortable: true,
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900 dark:text-white">{r.name}</span>
          {r.productCode && r.productName && <span className={small}><bdi dir="ltr">{r.productCode}</bdi></span>}
        </span>
      ),
    },
    {
      key: "kind", label: tx("Why"), minWidth: 230, sortable: true, sortValueGetter: (r) => r.kind,
      render: (r) => (
        <span className="text-sm">
          <span className={`font-medium ${r.kind === "RAISE" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-500"}`}>{label(r.kind)}</span>
          <span className={small}>{why(r)}</span>
        </span>
      ),
    },
    { key: "price", label: tx("Price now"), ...right, minWidth: 100, sortValueGetter: (r) => r.price, render: (r) => <span className="text-sm">{formatMoney(r.price)}</span> },
    {
      key: "suggested", label: tx("Suggested price"), ...right, minWidth: 115, sortValueGetter: (r) => r.percent,
      render: (r) => (
        <span className="text-sm font-semibold">
          {formatMoney(r.suggested)}
          <span className={`${small} font-normal`}><bdi dir="ltr">{percent(r.percent)}</bdi></span>
          {r.limited && <span className="block text-xs font-normal text-amber-600">{tx("lowest price allowed")}</span>}
        </span>
      ),
    },
    { key: "validUntil", label: tx("Until"), sortable: true, minWidth: 95, sortValueGetter: (r) => r.validUntil, render: (r) => <span className="text-sm">{formatDate(r.validUntil)}</span> },
    {
      key: "marginAfter", label: tx("Margin"), ...right, minWidth: 90, sortValueGetter: (r) => r.marginAfter ?? -999,
      render: (r) => (
        <span className="text-sm">
          {r.marginAfter == null ? "—" : `${formatNumber(r.marginAfter, 1)}%`}
          {r.marginNow != null && <span className={small}>{tx("now {n}%", { n: formatNumber(r.marginNow, 1) })}</span>}
        </span>
      ),
    },
    {
      key: "stockValue", label: tx("What it is about"), ...right, minWidth: 130, sortValueGetter: (r) => r.extra ?? (r.stockValue ?? 0) - (r.givenAway ?? 0),
      render: (r) => (
        <span className="text-sm">
          {r.kind === "RAISE" ? tx("{amount} more", { amount: formatMoney(r.extra) }) : tx("{amount} of stock", { amount: formatMoney(r.stockValue) })}
          <span className={small}>
            {r.kind === "RAISE" ? tx("on the {n} units left", { n: formatNumber(r.units, 0) }) : tx("gives away {amount}", { amount: formatMoney(r.givenAway) })}
          </span>
        </span>
      ),
    },
    {
      key: "actions", label: t("Actions"), minWidth: 80,
      render: (r) => (
        <button type="button" className={ROW_ICON_BUTTON} title={tx("Dismiss for 30 days")} aria-label={tx("Dismiss for 30 days")} onClick={() => dismiss(r)}>
          <EyeOff size={16} />
        </button>
      ),
    },
  ];

  const exportColumns: ReportColumn<Row>[] = [
    { label: "Product", value: (r) => r.name },
    { label: "Code", value: (r) => r.productCode ?? "" },
    { label: tx("Suggestion"), value: (r) => label(r.kind) },
    { label: tx("Why"), value: why },
    { label: tx("Price now"), value: (r) => r.price, format: "money" },
    { label: tx("Suggested price"), value: (r) => r.suggested, format: "money" },
    { label: tx("Change %"), value: (r) => r.percent, format: "number" },
    { label: tx("Until"), value: (r) => formatDate(r.validUntil) },
    { label: tx("Cost"), value: (r) => r.cost, format: "money" },
    { label: tx("Lowest price"), value: (r) => r.lowest, format: "money" },
    { label: tx("Units"), value: (r) => r.units, format: "number" },
    { label: tx("Stock at cost"), value: (r) => r.stockValue, format: "money" },
    { label: tx("Given away"), value: (r) => r.givenAway, format: "money" },
    { label: tx("Extra from a rise"), value: (r) => r.extra, format: "money" },
  ];

  const off = report != null && !report.enabled;

  return (
    <div className={PAGE_BODY}>
      <PageMeta title={tx("Price Suggestions")} description="Suggested price rises for scarce stock and discounts for stock that won't sell" />
      <PageBreadcrumb pageTitle={tx("Price Suggestions")} />

      <div className="mb-4 flex gap-2" role="tablist">
        {(["suggestions", "decisions"] as const).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`filter-button rounded-lg px-4 py-2 text-sm font-medium ${tab === key ? "bg-cyan-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-white/5"}`}>
            {tx(key === "suggestions" ? "Suggestions" : "Decisions")}
          </button>
        ))}
      </div>

      {tab === "decisions" ? <PriceDecisionLog /> : off ? (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-[#272727]">
          <div className="flex flex-col items-center px-6 py-12 text-center">
          <Tags className="mb-3 h-12 w-12 text-gray-400" />
          <p className="text-base font-semibold text-slate-900 dark:text-white">{tx("Price suggestions are off")}</p>
          <p className="mt-1 max-w-xl text-sm text-slate-500 dark:text-gray-400">
            {tx("Turned on, this page suggests a higher price for products that run out before their next delivery, and a discount for stock that expires unsold, is slow or is too much. You set how far prices may go. No price changes by itself, unless you also switch on the rule for near-expiry goods.")}
          </p>
          {canSet ? (
            <button type="button" className={`${SECONDARY_BUTTON} mt-4`} onClick={() => setEditing(true)} disabled={!settings}>
              <SlidersHorizontal size={16} /> {tx("Set it up")}
            </button>
          ) : (
            <p className="mt-4 text-sm text-slate-500 dark:text-gray-400">{tx("Someone with the Inventory admin right can turn them on.")}</p>
          )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-64">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300" htmlFor="ps-kind">{tx("Suggestion")}</label>
              <select id="ps-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind | "")}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white">
                <option value="">{tx("All suggestions")}</option>
                {KINDS.map((k) => <option key={k.kind} value={k.kind}>{tx(k.label)}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canSet && (
                <button type="button" className={SECONDARY_BUTTON} onClick={() => setEditing(true)} disabled={!settings}>
                  <SlidersHorizontal size={16} /> {t("Settings")}
                </button>
              )}
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setRuleOpen(true)}>
                <CalendarClock size={16} /> {expiryRuleLabel()}
              </button>
              <button type="button" className={SECONDARY_BUTTON} onClick={load} disabled={loading}>
                <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> {t("Refresh")}
              </button>
              <ExportButtons modules={MODULES} disabled={loading || rows.length === 0}
                report={{ title: tx("Price Suggestions"), period: { preset: "custom", from: report?.asOf ?? "", to: report?.asOf ?? "" },
                  columns: exportColumns, rows, details: [{ label: tx("Suggestion"), value: kind ? label(kind) : tx("All suggestions") }], compact: true }} />
            </div>
          </div>

          <ReportWarnings warnings={warnings} />

          {made.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <span>{tx("Draft made: {names}", { names: made.map((l) => l.name).join(", ") })}</span>
              <Link to="/sales-price-lists" className={SECONDARY_BUTTON}>{tx("Switch it on in Price Lists")}</Link>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <TotalCard label={tx("Raise the price")} tone="green" value={formatNumber(raises.length, 0)} hint={tx("products")} />
            <TotalCard label={tx("More from the stock left")} tone="green" value={formatMoney(sum(raises, (r) => r.extra))} hint={tx("if it sells the same")} />
            <TotalCard label={tx("Give a discount")} tone="cyan" value={formatNumber(discounts.length, 0)} hint={tx("products")} />
            <TotalCard label={tx("Stock to clear")} tone="cyan" value={formatMoney(sum(discounts, (r) => r.stockValue))} hint={tx("at cost")} />
          </div>

          <p className="text-xs text-slate-500 dark:text-gray-400">
            {tx("Measured against each product's catalogue selling price; customer prices and price lists may differ. Prices change only when someone accepts them, or by the near-expiry rule when it is on. Given away: the discount on the units that would sell anyway.")}
            {left.length > 0 && ` ${left.join(" ")}`}
            {!canAccept && ` ${tx("Accepting makes a price list, which needs the Sales create right.")}`}
          </p>

          <ReusableTable
            data={rows}
            loadError={listError}
            onRetry={load}
            columns={columns}
            pageSize={25}
            loading={loading}
            searchable
            searchFields={["name", "productCode"]}
            searchPlaceholder={tx("Search products")}
            selection={canAccept ? {
              ids: chosen, onChange: setChosen, max: 200,
              bar: (
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                  <span>{tx("{n} chosen", { n: chosen.size })}</span>
                  <button type="button" className={PRIMARY_BUTTON} disabled={chosen.size === 0} onClick={() => setAccepting(all.filter((r) => chosen.has(r.id)))}>{tx("Accept")}</button>
                  <button type="button" className={SECONDARY_BUTTON} disabled={chosen.size === 0} onClick={() => setChosen(new Set())}>{tx("Clear")}</button>
                </div>
              ),
            } : undefined}
            emptyState={
              <div className="flex flex-col items-center justify-center py-8">
                <Tags className="mb-3 h-12 w-12 text-gray-400" />
                <p className="text-sm text-gray-500">{tx("No price change to suggest.")}</p>
              </div>
            }
          />
        </div>
      )}

      <PriceAcceptDialog rows={accepting} onClose={() => setAccepting([])} onAccepted={accepted} />
      <PriceSuggestionSettingsDialog isOpen={editing} settings={settings} onClose={() => setEditing(false)} onSaved={load} />
      <ExpiryMarkdown open={ruleOpen} canChange={canAccept && hasPermission(access, "INVENTORY:APPROVE")} onClose={() => setRuleOpen(false)} />
    </div>
  );
}