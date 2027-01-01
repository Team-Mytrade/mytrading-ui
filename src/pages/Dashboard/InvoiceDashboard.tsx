import { useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  AlertTriangle, Banknote, BarChart3, FileText, HandCoins, Percent, Receipt, ReceiptText, TrendingUp, Wallet,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  CHART_GRID, CHART_AXIS, CHART_HOVER, CHART_COLORS, ChartBox, DashboardLayout, EmptyState, KpiCard, ModuleTiles, Panel, TABLE_CELL, TABLE_CELL_BOX, TABLE_CELL_PLAIN, TABLE_HEAD,
  countOf, formatDate, formatMoney, formatNumber, getList, monthsBack, parseDate, sum, titleCase,
  useDashboardSources,
} from "./dashboardKit";
import { companyCurrency } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import { cardPath, receivablesPath, statusPath, withBranch } from "./cardViews";

import { t } from "../../i18n/i18n";
import { tc } from "../Invoice/collectionsShared";
// Live billing, collections and payables from the invoice service.

interface FinanceReport {
  totalInvoiced?: number;
  totalPaid?: number;
  outstandingAmount?: number;
  invoiceStatusSummary?: Record<string, number>;
  monthlyTotals?: Record<string, number>;
  overdueInvoices?: { invoiceNumber?: string; customerName?: string; dueDate?: string; totalAmount?: number; balanceAmount?: number }[];
}
interface Invoice { id: number; status?: string; currencyCode?: string; invoiceDate?: string }
interface Aging { totalOutstanding?: number; buckets?: { bucket: string; invoiceCount: number; outstandingAmount: number }[] }
interface Payable {
  id: number;
  purchaseInvoice?: { invoiceNumber?: string } | null;
  vendor?: { name?: string } | null;
  balance?: number;
  // The balance in the company's currency
  companyBalance?: number | null;
  dueDate?: string;
  accountsPayableStatus?: string;
}
interface Receipt { id: number; paymentDate?: string; totalAmountReceived?: number; exchangeRate?: number | null; status?: string }
// LEAD-2 step 3: Receivables → Collections in short (amounts in the company's currency)
interface Collections {
  overdue: number; customersLate: number; promisedThisWeek: number; promisedThisWeekAmount: number;
  kept: number; broken: number; plansRunning: number; dso: number | null;
}

const INVOICE = "/v1/api/invoice";
const SOURCES = {
  finance: () => axios.get<FinanceReport>(`${INVOICE}/reports/finance`).then((r) => r.data ?? {}),
  invoices: () => getList<Invoice>(`${INVOICE}/invoices`),
  aging: () => axios.get<Aging>(`${INVOICE}/accounts-receivable/aging`).then((r) => r.data ?? {}),
  payables: () => getList<Payable>(`${INVOICE}/accounts-payable`),
  receipts: () => getList<Receipt>(`${INVOICE}/receipts`),
  purchaseInvoices: () => countOf(`${INVOICE}/purchase-invoices`),
  vendorPayments: () => countOf(`${INVOICE}/vendor-payments`),
  // Quiet when the role has no Collections page
  collections: () => axios.get<Collections>(`${INVOICE}/collections/summary`).then((r) => r.data ?? null).catch(() => null),
};
const LABELS: Record<keyof typeof SOURCES, string> = {
  finance: "finance report", invoices: "invoices", aging: "receivables aging", payables: "accounts payable",
  receipts: "payment receipts", purchaseInvoices: "purchase invoices", vendorPayments: "vendor payments", collections: "collections",
};

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const STATUS_COLORS: Record<string, string> = {
  DRAFT: "#94a3b8", ISSUED: "#06b6d4", PARTIALLY_PAID: "#f59e0b", PAID: "#10b981", OVERDUE: "#ef4444", CANCELLED: "#cbd5e1", VOID: "#cbd5e1",
};

export default function InvoiceDashboard() {
  const { access } = useContext(AuthContext);
  const navigate = useNavigate();
  const { loading, data, failed } = useDashboardSources(SOURCES, LABELS);

  const finance = data.finance as FinanceReport | undefined;
  const invoices = (data.invoices as Invoice[] | undefined) ?? [];
  const aging = data.aging as Aging | undefined;
  const payables = (data.payables as Payable[] | undefined) ?? [];
  const receipts = (data.receipts as Receipt[] | undefined) ?? [];
  const collections = (data.collections as Collections | null | undefined) ?? null;
  const home = companyCurrency();
  // Every total here is in the company's currency, each document at its own rate
  const currency = home;
  const owed = (p: Payable) => num(p.companyBalance ?? p.balance);

  const openPayables = payables.filter((p) => num(p.balance) > 0);
  const payableTotal = sum(openPayables, owed);
  const today = new Date();
  const overduePayables = openPayables.filter((p) => { const d = parseDate(p.dueDate); return d && d < today; });

  const billing = useMemo(() => monthsBack(6).map(({ key, label }) => ({
    month: label,
    billed: num(finance?.monthlyTotals?.[key]),
    collected: sum(receipts.filter((r) => r.status !== "REVERSED" && (r.paymentDate ?? "").startsWith(key)), (r) => num(r.totalAmountReceived) * (Number(r.exchangeRate) || 1)),
  })), [finance, receipts]);

  const statusMix = useMemo(() => Object.entries(finance?.invoiceStatusSummary ?? {})
    .filter(([, count]) => num(count) > 0)
    .map(([status, count]) => ({ status: titleCase(status), code: status, count: num(count) })), [finance]);

  // Buckets come as CURRENT, 1-30, 31-60, 61-90, 90+
  const agingRows = (aging?.buckets ?? []).map((b) => ({ ...b, label: b.bucket === "CURRENT" ? "Not due" : `${b.bucket} days` }));

  const overdue = [...(finance?.overdueInvoices ?? [])]
    .sort((a, b) => num(b.balanceAmount) - num(a.balanceAmount)).slice(0, 6);
  const payablesDue = [...openPayables]
    .sort((a, b) => String(a.dueDate ?? "9999").localeCompare(String(b.dueDate ?? "9999"))).slice(0, 6);

  const countOrNull = (key: "purchaseInvoices" | "vendorPayments") => (typeof data[key] === "number" ? (data[key] as number) : null);
  const tiles = [
    { name: "Invoices", count: data.invoices ? invoices.length : null, icon: Receipt, route: "/invoices", tone: "cyan" as const },
    { name: "Payment Receipts", count: data.receipts ? receipts.length : null, icon: ReceiptText, route: "/paymentReceipts", tone: "emerald" as const },
    { name: "Accounts Receivable", count: finance ? (finance.overdueInvoices?.length ?? 0) : null, icon: HandCoins, route: "/accountsReceivable", tone: "red" as const },
    { name: "Purchase Invoices", count: countOrNull("purchaseInvoices"), icon: FileText, route: "/purchaseInvoices", tone: "blue" as const },
    { name: "Vendor Payments", count: countOrNull("vendorPayments"), icon: Banknote, route: "/vendorPayments", tone: "orange" as const },
    { name: "Accounts Payable", count: data.payables ? openPayables.length : null, icon: Wallet, route: "/accountsPayable", tone: "purple" as const },
    { name: "Finance Reports", icon: BarChart3, route: "/reports/finance", tone: "indigo" as const },
    { name: "VAT Return", icon: Percent, route: "/vatReturn", tone: "teal" as const },
  ];

  return (
    <DashboardLayout branchView
      failed={failed}
      links={<ModuleTiles tiles={tiles} loading={loading} />}
      panelClass="lg:grid-cols-3"
      kpis={
        <>
        <KpiCard label={t("Total Billed")} value={finance ? formatMoney(num(finance.totalInvoiced), currency, true) : "—"}
          hint={data.invoices ? `${formatNumber(invoices.length)} invoices` : undefined} icon={Receipt} tone="cyan" loading={loading} to={cardPath("invoices-billed")} />
        <KpiCard label={t("Collected")} value={finance ? formatMoney(num(finance.totalPaid), currency, true) : "—"}
          hint={finance && num(finance.totalInvoiced) > 0 ? `${Math.round((num(finance.totalPaid) / num(finance.totalInvoiced)) * 100)}% of billing` : undefined}
          icon={HandCoins} tone="emerald" loading={loading} to={cardPath("invoices-collected")} />
          <KpiCard label={t("Receivable Outstanding")} value={finance ? formatMoney(num(finance.outstandingAmount), currency, true) : "—"}
          hint={finance ? `${formatNumber(finance.overdueInvoices?.length ?? 0)} invoice(s) overdue` : undefined} icon={AlertTriangle} tone="red" loading={loading} to={receivablesPath(access)} />
        <KpiCard label={t("Payable Outstanding")} value={data.payables ? formatMoney(payableTotal, currency, true) : "—"}
          hint={data.payables ? `${formatNumber(overduePayables.length)} past due date` : undefined} icon={Wallet} tone="purple" loading={loading} to="/accountsPayable" />
        </>
      }
    >
        <Panel title={t("Billed vs Collected")} subtitle={t("Per month (last 6 months)")} icon={TrendingUp} iconClass="text-cyan-500">
          {!finance && !data.receipts ? (
            <EmptyState loading={loading}>{t("Billing figures are not available.")}</EmptyState>
          ) : (
            <ChartBox><ResponsiveContainer width="100%" height="100%">
              <BarChart data={billing}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="month" {...CHART_AXIS} />
                <YAxis {...CHART_AXIS} tickFormatter={(v) => formatMoney(Number(v), currency, true)} width={70} />
                <Tooltip {...CHART_HOVER} formatter={(value, name) => [formatMoney(Number(value), currency), name === "billed" ? "Billed" : "Collected"]} />
                <Bar dataKey="billed" fill="#06b6d4" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="collected" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer></ChartBox>
          )}
        </Panel>

        <Panel title={t("Receivables Aging")} subtitle={t("Outstanding by days past due")} icon={HandCoins} iconClass="text-red-500">
          {agingRows.every((b) => !b.outstandingAmount) ? (
            <EmptyState loading={loading}>{t(statusMix.length ? "Nothing is outstanding." : "No invoices yet.")}</EmptyState>
          ) : (
            <ChartBox><ResponsiveContainer width="100%" height="100%">
              <BarChart data={agingRows}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="label" stroke="#9ca3af" fontSize={10} interval={0} />
                <YAxis {...CHART_AXIS} tickFormatter={(v) => formatMoney(Number(v), currency, true)} width={70} />
                <Tooltip {...CHART_HOVER} formatter={(value, _n, item) => [`${formatMoney(Number(value), currency)} (${item?.payload?.invoiceCount ?? 0} invoices)`, "Outstanding"]} />
                <Bar dataKey="outstandingAmount" radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {agingRows.map((b, i) => <Cell key={b.bucket} fill={i === 0 ? "#10b981" : CHART_COLORS[(i + 1) % CHART_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer></ChartBox>
          )}
        </Panel>

        <Panel title={t("Invoices by Status")} subtitle={t("Count of sales invoices in each state")}>
          {statusMix.length === 0 ? (
            <EmptyState loading={loading}>{t("No invoices yet.")}</EmptyState>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {statusMix.map((s) => (
                <button key={s.code} type="button" onClick={() => navigate(withBranch(statusPath("/invoices", s.code)))}
                  className="flex items-center gap-3 rounded-lg bg-gray-50 p-2.5 text-left transition hover:bg-gray-100 dark:bg-gray-800/60 dark:hover:bg-gray-800">
                  <span className="h-8 w-1.5 flex-none rounded-full" style={{ backgroundColor: STATUS_COLORS[s.code] ?? "#94a3b8" }} />
                  <span className="min-w-0">
                    <span className="block text-lg font-bold text-gray-900 dark:text-white">{formatNumber(s.count)}</span>
                    <span className="block truncate text-xs text-gray-500">{s.status}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <Panel title={t("Overdue Invoices")} subtitle={t("Largest balances first")} bodyClass="p-0">
          <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-800">
            <thead className="bg-gray-50 dark:bg-gray-800/60">
              <tr>
                <th className={TABLE_HEAD}>{t("Invoice")}</th>
                <th className={TABLE_HEAD}>{t("Customer")}</th>
                <th className={TABLE_HEAD}>{t("Due")}</th>
                <th className={TABLE_HEAD}>{t("Balance")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {overdue.length === 0 && (
                <tr><td colSpan={4} className={`${TABLE_CELL} text-center`}>{t(loading ? "Loading…" : "No overdue invoices.")}</td></tr>
              )}
              {overdue.map((o, i) => (
                <tr key={`${o.invoiceNumber}-${i}`} onClick={() => navigate("/accountsReceivable")} className="cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40">
                  <td className={`${TABLE_CELL} font-mono font-medium text-gray-900 dark:text-white`}>{o.invoiceNumber || "—"}</td>
                  <td className={TABLE_CELL}>{o.customerName || "—"}</td>
                  <td className={`${TABLE_CELL_BOX} text-red-600`}>{formatDate(o.dueDate)}</td>
                  <td className={`${TABLE_CELL} font-medium text-gray-900 dark:text-white`}>{formatMoney(num(o.balanceAmount), currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title={tc("Collections")} subtitle={tc("Late money, promises and payment plans")} icon={HandCoins} iconClass="text-amber-500">
          {!collections ? (
            <EmptyState loading={loading}>{tc("Collections figures are not available.")}</EmptyState>
          ) : (
            <button type="button" onClick={() => navigate("/collections")} className="grid w-full grid-cols-2 gap-3 text-start">
              {[
                { label: tc("Overdue"), value: formatMoney(collections.overdue, home, true), hint: `${formatNumber(collections.customersLate)} ${tc("customers")}` },
                { label: tc("Promised this week"), value: formatMoney(collections.promisedThisWeekAmount, home, true), hint: `${formatNumber(collections.promisedThisWeek)} ${tc("promises")}` },
                { label: tc("Promises kept / broken"), value: `${formatNumber(collections.kept)} / ${formatNumber(collections.broken)}`, hint: tc("Last 90 days") },
                { label: tc("DSO"), value: collections.dso == null ? "—" : `${formatNumber(collections.dso)} ${tc("days")}`, hint: `${formatNumber(collections.plansRunning)} ${tc("payment plans running")}` },
              ].map((s) => (
                <div key={s.label} className="rounded-lg border border-gray-100 p-3 dark:border-gray-800">
                  <p className="text-xs text-gray-500 dark:text-gray-400">{s.label}</p>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white">{s.value}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{s.hint}</p>
                </div>
              ))}
            </button>
          )}
        </Panel>

        <Panel title={t("Payables Due")} subtitle={t("Unpaid vendor bills, earliest due first")} bodyClass="p-0">
          <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-800">
            <thead className="bg-gray-50 dark:bg-gray-800/60">
              <tr>
                <th className={TABLE_HEAD}>{t("Bill")}</th>
                <th className={TABLE_HEAD}>{t("Vendor")}</th>
                <th className={TABLE_HEAD}>{t("Due")}</th>
                <th className={TABLE_HEAD}>{t("Balance")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {payablesDue.length === 0 && (
                <tr><td colSpan={4} className={`${TABLE_CELL} text-center`}>{t(loading ? "Loading…" : "No unpaid vendor bills.")}</td></tr>
              )}
              {payablesDue.map((p) => {
                const late = (parseDate(p.dueDate) ?? today) < today;
                return (
                  <tr key={p.id} onClick={() => navigate("/accountsPayable")} className="cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40">
                    <td className={`${TABLE_CELL} font-mono font-medium text-gray-900 dark:text-white`}>{p.purchaseInvoice?.invoiceNumber || `AP #${p.id}`}</td>
                    <td className={TABLE_CELL}>{p.vendor?.name || "—"}</td>
                    <td className={`${TABLE_CELL_BOX} ${late ? "text-red-600" : TABLE_CELL_PLAIN}`}>{formatDate(p.dueDate)}</td>
                    <td className={`${TABLE_CELL} font-medium text-gray-900 dark:text-white`}>{formatMoney(owed(p), currency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
    </DashboardLayout>
  );
}
