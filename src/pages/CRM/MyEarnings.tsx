import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AlertTriangle, BadgeCheck, CalendarClock, HandCoins, Wallet } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { KpiCard } from "../Dashboard/dashboardKit";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMoney } from "../../company/format";
import { t } from "../../i18n/i18n";
import CommissionChange from "../../smartchecks/CommissionChange";

// CRM → My earnings (backlog 8.6.7, gap V7): the signed-in sales person's own commission, as finance's sales
// commission statements (6.5) work it out: earned, approved, paid, and what customers' unpaid invoices still hold back.

export const MY_EARNINGS_API = "/v1/api/invoice/my-earnings";

export interface OpenInvoice {
  invoiceId: number;
  invoiceNumber: string;
  customerName?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;
  daysOverdue: number;
  paidPercent: number;
  commission: number;
  earned: number;
  toCome: number;
  balance?: number | null;
  invoiceCurrency?: string | null;
}

export interface EarningsStatement {
  id: number;
  month: string;
  amount: number;
  status: "APPROVED" | "PAID" | "PAYROLL" | string;
  paidOn?: string | null;
  payrollMonth?: string | null;
}

export interface Earnings {
  linked: boolean;
  salesPersonId?: number | null;
  salesPersonName?: string | null;
  basis: "COLLECTED" | "INVOICED" | string;
  currency: string;
  asOf?: string | null;
  earnedNotApproved: number;
  approvedNotPaid: number;
  paidThisYear: number;
  toCome: number;
  toComeNotDue: number;
  heldByOverdue: number;
  overdueInvoices: number;
  openInvoices: OpenInvoice[];
  moreInvoices: number;
  statements: EarningsStatement[];
  balancesShown: boolean;
}

type InvoiceRow = OpenInvoice & { id: number };
type StatementRow = EarningsStatement;

/** "2026-10" → "October 2026" in the screen's language. */
export const monthLabel = (month?: string | null): string => {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return month ?? "—";
  const [y, m] = month.split("-").map(Number);
  const lang = typeof document !== "undefined" && document.documentElement.lang ? document.documentElement.lang : "en";
  try {
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(lang, { month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return month;
  }
};

export function StatementStatus({ s }: { s: EarningsStatement }) {
  if (s.status === "PAID") {
    return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
      {s.paidOn ? t("Paid on {date}", { date: formatDate(s.paidOn) }) : t("Paid")}</span>;
  }
  if (s.status === "PAYROLL") {
    return <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
      {t("With salary for {month}", { month: monthLabel(s.payrollMonth) })}</span>;
  }
  return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
    {t("Approved, to be paid")}</span>;
}

export default function MyEarnings() {
  const [data, setData] = useState<Earnings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios.get<Earnings>(MY_EARNINGS_API, { quiet: true } as object).then((res) => setData(res.data))
      .catch((err) => setError(apiError(err, "Your earnings could not be loaded")))
      .finally(() => setLoading(false));
  }, []);

  const currency = data?.currency;
  const money = (v?: number | null) => formatMoney(v ?? 0, currency ?? undefined);
  const collected = data?.basis === "COLLECTED";
  const invoices = useMemo<InvoiceRow[]>(() => (data?.openInvoices ?? []).map((i) => ({ ...i, id: i.invoiceId })), [data]);

  const invoiceColumns: ColumnDef<InvoiceRow>[] = [
    { key: "invoiceNumber", label: t("Invoice"), sortable: true, render: (i) => <span className="font-medium">{i.invoiceNumber}</span> },
    { key: "customerName", label: t("Customer"), sortable: true, render: (i) => i.customerName || "—" },
    { key: "daysOverdue", label: t("Due"), sortable: true, sortValueGetter: (i) => (i.daysOverdue > 0 ? 100000 + i.daysOverdue : -Date.parse(i.dueDate ?? "") || 0),
      render: (i) => (i.daysOverdue > 0
        ? <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-rose-700 dark:text-rose-300" data-overdue>
            <AlertTriangle className="h-3.5 w-3.5" />{t("{days} days overdue", { days: String(i.daysOverdue) })}</span>
        : <span className="whitespace-nowrap text-slate-600 dark:text-gray-300">{i.dueDate ? t("Due {date}", { date: formatDate(i.dueDate) }) : "—"}</span>) },
    { key: "paidPercent", label: t("Paid so far"), sortable: true,
      render: (i) => (
        <div className="flex min-w-[90px] items-center gap-2">
          <div className="h-1.5 flex-1 rounded bg-gray-100 dark:bg-gray-800">
            <div className="h-1.5 rounded bg-emerald-500" style={{ width: `${Math.min(100, Math.max(0, i.paidPercent))}%` }} />
          </div>
          <span className="w-9 text-right text-xs text-slate-600 dark:text-gray-300">{i.paidPercent}%</span>
        </div>) },
    { key: "commission", label: t("Your commission"), sortable: true, render: (i) => money(i.commission) },
    { key: "earned", label: t("Earned"), sortable: true, render: (i) => money(i.earned) },
    { key: "toCome", label: t("Still to come"), sortable: true,
      render: (i) => <span className={i.daysOverdue > 0 ? "font-semibold text-rose-700 dark:text-rose-300" : "font-semibold"}>{money(i.toCome)}</span> },
    ...(data?.balancesShown ? [{ key: "balance", label: t("Unpaid on the invoice"), sortable: true,
      render: (i: InvoiceRow) => (i.balance == null ? "—" : formatMoney(i.balance, i.invoiceCurrency ?? undefined)) } as ColumnDef<InvoiceRow>] : []),
  ];

  const statementColumns: ColumnDef<StatementRow>[] = [
    { key: "month", label: t("Month"), sortable: true, render: (s) => monthLabel(s.month) },
    { key: "status", label: t("Status"), sortable: true, render: (s) => <StatementStatus s={s} /> },
    { key: "amount", label: t("Commission"), sortable: true, render: (s) => <span className={s.amount < 0 ? "text-rose-700" : ""}>{money(s.amount)}</span> },
  ];

  return (
    <>
      <PageMeta title={t("My earnings")} description={t("Your sales commission: earned, approved, paid and still to come")} />
      <PageBreadcrumb pageTitle="My earnings" />
      <div className="space-y-4" data-my-earnings-page>
        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-900/20 dark:text-rose-300" data-earnings-error>
            {t(error)}
          </p>
        )}
        {!error && !loading && data && !data.linked && (
          <div className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-slate-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200" data-earnings-not-linked>
            <p className="font-medium">{t("Your login isn't linked to a sales person, so there are no earnings to show.")}</p>
            <p className="mt-1 text-slate-600 dark:text-gray-400">
              {t("An administrator links it in Sales → Sales Persons: choose your login, or your employee record, on your sales person.")}
            </p>
          </div>
        )}
        {(loading || (data && data.linked)) && !error && (
          <>
            <p className="text-sm text-slate-600 dark:text-gray-300" data-earnings-basis={data?.basis}>
              {data?.salesPersonName ? <span className="font-medium text-slate-800 dark:text-white">{data.salesPersonName} · </span> : null}
              {collected
                ? t("Your company pays commission as customers pay their invoices, so unpaid invoices hold some of it back.")
                : data ? t("Your company pays commission on what you invoice; customers' payments don't hold any back.") : ""}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" data-earnings-kpis>
              <KpiCard label={t("Earned, not yet approved")} value={money(data?.earnedNotApproved)} icon={HandCoins} tone="cyan" loading={loading}
                hint={t("Goes on your next monthly statement")} />
              <KpiCard label={t("Approved, to be paid")} value={money(data?.approvedNotPaid)} icon={BadgeCheck} tone="amber" loading={loading}
                hint={t("Approved by finance, not paid yet")} />
              <KpiCard label={t("Paid this year")} value={money(data?.paidThisYear)} icon={Wallet} tone="emerald" loading={loading}
                hint={t("Paid to you, or sent with your salary")} />
              {(collected || loading) && (
                <KpiCard label={t("Still to come")} value={money(data?.toCome)} icon={CalendarClock} tone={data && data.heldByOverdue > 0 ? "red" : "indigo"} loading={loading}
                  hint={data && data.heldByOverdue > 0
                    ? t("{amount} held back, {count} overdue", { amount: money(data.heldByOverdue), count: String(data.overdueInvoices) })
                    : t("Nothing held back by overdue invoices")} />
              )}
            </div>

            {data?.linked && <CommissionChange />}

            {collected && (
              <section className="space-y-2" data-earnings-invoices>
                <div>
                  <h2 className="text-base font-semibold text-slate-800 dark:text-white">{t("Invoices still to be paid")}</h2>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {t("Your invoices whose customers haven't paid in full. Overdue ones come first: collecting them releases your commission.")}
                  </p>
                </div>
                <ReusableTable data={invoices} columns={invoiceColumns} pageSize={10} loading={loading} />
                {data && data.moreInvoices > 0 && (
                  <p className="text-xs text-slate-500">{t("…and {count} more", { count: String(data.moreInvoices) })}</p>
                )}
              </section>
            )}

            <section className="space-y-2" data-earnings-statements>
              <div>
                <h2 className="text-base font-semibold text-slate-800 dark:text-white">{t("Monthly statements")}</h2>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  {t("Finance approves each month's commission after the month ends, then pays it or adds it to your salary.")}
                </p>
              </div>
              <ReusableTable data={data?.statements ?? []} columns={statementColumns} pageSize={10} loading={loading} />
            </section>
          </>
        )}
      </div>
    </>
  );
}
