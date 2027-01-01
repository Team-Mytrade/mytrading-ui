import { useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { canSeeCustomerFigures, hasModule } from "../../access/access";
import {
  AlertTriangle, ClipboardX, CreditCard, FileText, FolderTree, Package, Percent, Store, UserCheck, Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import {
  CHART_GRID, CHART_AXIS, CHART_LEGEND, CHART_HOVER, CHART_COLORS, ChartBox, DashboardLayout, EmptyState, KpiCard, ModuleTiles, Panel, TABLE_CELL, TABLE_CELL_BOX, TABLE_CELL_PLAIN,
  countOf, formatMoney, formatNumber, getList, mostCommon, sourcesForModules, titleCase, useDashboardSources,
} from "./dashboardKit";
import { companyCurrency } from "../../company/format";
import { ListPanel } from "./ListPanel";
import { type CardReceivable, cardPath, customerGaps, customerOwes, isActiveCustomer, isCustomerOnHold, isOverLimit, owedByCustomer } from "./cardViews";

import { t } from "../../i18n/i18n";
// Master data shared by the modules (the common service): customers, vendors, product categories and products, plus tax set-up.

interface Customer {
  id: number;
  customerName?: string;
  customerType?: string;
  status?: string;
  active?: boolean;
  email?: string;
  phone?: string;
  taxNumber?: string;
  creditLimit?: number | null;
  outstandingBalance?: number | null;
  currencyCode?: string;
  addresses?: unknown[];
}

const SOURCES = {
  customers: () => getList<Customer>("/v1/api/common/customers"),
  // Customer balances: the open receivables themselves; invoicing also keeps the customer's outstandingBalance in step
  receivables: () => getList<CardReceivable>("/v1/api/invoice/accounts-receivable"),
  taxTypes: () => countOf("/v1/api/invoice/tax-types"),
  taxDetails: () => countOf("/v1/api/invoice/tax-details"),
  products: () => countOf("/v1/api/common/products"),
  productVendors: () => countOf("/v1/api/common/vendors"),
  categories: () => countOf("/v1/api/common/product-categories"),
  segments: () => countOf("/v1/api/crm/segments"),
};
const LABELS: Record<keyof typeof SOURCES, string> = {
  customers: "customers", receivables: "receivables", taxTypes: "tax types", taxDetails: "tax details",
  products: "products", productVendors: "vendors", categories: "categories", segments: "segments",
};

const SOURCE_MODULES: Record<keyof typeof SOURCES, string> = {
  customers: "CRM", receivables: "INVOICE", taxTypes: "INVOICE", taxDetails: "INVOICE",
  products: "PRODUCT_CATALOGUE", productVendors: "PRODUCT_CATALOGUE", categories: "PRODUCT_CATALOGUE", segments: "CRM",
};

const NO_CUSTOMER_ACCESS = "Customer figures need access to CRM.";

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export default function CommonDashboard() {
  const navigate = useNavigate();
  const { access } = useContext(AuthContext);
  const sources = useMemo(() => sourcesForModules(SOURCES, SOURCE_MODULES, (m) => hasModule(access, m)), [access]);
  const { loading, data, failed } = useDashboardSources(sources, LABELS);

  // What customers owe and their limits are for finance and sales approvers
  const figures = canSeeCustomerFigures(access);

  const customers = (data.customers as Customer[] | undefined) ?? [];
  const noCustomers = data.customers === undefined && !loading ? NO_CUSTOMER_ACCESS : "No customers yet.";
  const currency = mostCommon(customers.map((c) => c.currencyCode), companyCurrency());

  // Open invoice balances per customer; without Invoice access, CRM's own figure
  const receivableByCustomer = useMemo(() => (data.receivables ? owedByCustomer(data.receivables as CardReceivable[]) : null), [data.receivables]);
  // In the customer's own currency, as their limit is; with invoices in another one, the figure invoicing keeps on the customer
  const balanceOf = (c: Customer) => customerOwes(c, receivableByCustomer);
  // In the company's currency, to add up and compare customers
  const companyBalanceOf = (c: Customer) => (receivableByCustomer ? receivableByCustomer.get(c.id)?.company ?? 0 : num(c.outstandingBalance));

  const active = customers.filter(isActiveCustomer);
  const onHold = customers.filter(isCustomerOnHold);
  const overLimit = customers.filter((c) => isOverLimit(c, receivableByCustomer));
  const incomplete = customers.map((c) => ({ ...c, gaps: customerGaps(c) })).filter((c) => c.gaps.length > 0);

  const byStatus = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach((c) => map.set(c.status || "ACTIVE", (map.get(c.status || "ACTIVE") ?? 0) + 1));
    return [...map.entries()].map(([status, count]) => ({ name: titleCase(status), value: count }));
  }, [customers]);

  const byType = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach((c) => map.set(c.customerType || "Unspecified", (map.get(c.customerType || "Unspecified") ?? 0) + 1));
    return [...map.entries()].map(([type, count]) => ({ type: titleCase(type), count })).sort((a, b) => b.count - a.count).slice(0, 6);
  }, [customers]);

  const usedOf = (c: Customer) => (num(c.creditLimit) ? Math.round((balanceOf(c) / num(c.creditLimit)) * 100) : null);
  const topBalances = [...customers].filter((c) => balanceOf(c) > 0)
    .sort((a, b) => companyBalanceOf(b) - companyBalanceOf(a));

  const countOrNull = (key: "taxTypes" | "taxDetails" | "products" | "productVendors" | "categories" | "segments") =>
    (typeof data[key] === "number" ? (data[key] as number) : null);
  const tiles = [
    { name: "Customers", count: data.customers ? customers.length : null, icon: Users, route: "/customer-management", tone: "blue" as const, module: "CRM" },
    { name: "Vendors", count: countOrNull("productVendors"), icon: Store, route: "/common/vendors", tone: "amber" as const, module: "PRODUCT_CATALOGUE" },
    { name: "Product Categories", count: countOrNull("categories"), icon: FolderTree, route: "/common/categories", tone: "pink" as const, module: "PRODUCT_CATALOGUE" },
    { name: "Products", count: countOrNull("products"), icon: Package, route: "/common/products", tone: "purple" as const, module: "PRODUCT_CATALOGUE" },
    { name: "Tax Types", count: countOrNull("taxTypes"), icon: Percent, route: "/taxTypes", tone: "teal" as const, module: "INVOICE" },
    { name: "Tax Details", count: countOrNull("taxDetails"), icon: FileText, route: "/taxDetails", tone: "indigo" as const, module: "INVOICE" },
    { name: "Segments", count: countOrNull("segments"), icon: UserCheck, route: "/customer-segment", tone: "emerald" as const, module: "CRM" },
  ].filter((tile) => hasModule(access, tile.module));

  return (
    <DashboardLayout
      failed={failed}
      links={<ModuleTiles tiles={tiles} loading={loading} />}
      kpis={
        <>
        <KpiCard label={t("Active Customers")} value={data.customers ? formatNumber(active.length) : "—"}
          hint={data.customers ? `${formatNumber(customers.length)} in total` : undefined} icon={UserCheck} tone="blue" loading={loading} to={cardPath("customers-active")} />
        <KpiCard label={t("On Hold or Blocked")} value={data.customers ? formatNumber(onHold.length) : "—"} hint={t("Can't take new orders")} icon={AlertTriangle} tone="red" loading={loading} to={cardPath("customers-on-hold")} />
        {figures && <KpiCard label={t("Over Credit Limit")} value={data.customers ? formatNumber(overLimit.length) : "—"}
          hint={data.customers ? `${formatMoney(customers.reduce((t, c) => t + companyBalanceOf(c), 0), receivableByCustomer ? companyCurrency() : currency, true)} outstanding` : undefined}
          icon={CreditCard} tone="amber" loading={loading} to={cardPath("customers-over-limit")} />}
        <KpiCard label={t("Incomplete Records")} value={data.customers ? formatNumber(incomplete.length) : "—"} hint={t("Missing GSTIN, email, phone or address")}
          icon={ClipboardX} tone="purple" loading={loading} to={cardPath("customers-incomplete")} />
        </>
      }
    >
        <Panel title={t("Customers by Status")} subtitle={t("Where each customer stands")} icon={Users} iconClass="text-blue-500">
          {byStatus.length === 0 ? (
            <EmptyState loading={loading}>{noCustomers}</EmptyState>
          ) : (
            <ChartBox><ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="80%" paddingAngle={2}>
                  {byStatus.map((s, i) => <Cell key={s.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip {...CHART_HOVER} />
                <Legend {...CHART_LEGEND} />
              </PieChart>
            </ResponsiveContainer></ChartBox>
          )}
        </Panel>

        <Panel title={t("Customers by Type")} subtitle={t("Top 6 customer types")} icon={UserCheck} iconClass="text-emerald-500">
          {byType.length === 0 ? (
            <EmptyState loading={loading}>{noCustomers}</EmptyState>
          ) : (
            <ChartBox><ResponsiveContainer width="100%" height="100%">
              <BarChart data={byType}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="type" {...CHART_AXIS} />
                <YAxis {...CHART_AXIS} allowDecimals={false} />
                <Tooltip {...CHART_HOVER} formatter={(value) => [value, "Customers"]} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {byType.map((t, i) => <Cell key={t.type} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer></ChartBox>
          )}
        </Panel>


        {figures && <ListPanel title={t("Highest Balances")} subtitle={t("Customers with the most outstanding")}
          rows={topBalances} rowKey={(c) => c.id} onOpen={() => navigate("/customer-management")}
          empty={loading ? t("Loading…") : noCustomers === NO_CUSTOMER_ACCESS ? noCustomers : t("No outstanding balances.")}
          columns={[
            { label: "Customer", cell: (c) => c.customerName || `Customer #${c.id}`, className: `${TABLE_CELL} font-medium text-gray-900 dark:text-white` },
            { label: "Outstanding", cell: (c) => formatMoney(balanceOf(c), c.currencyCode || currency) },
            { label: "Credit limit", cell: (c) => (c.creditLimit == null ? t("No limit") : formatMoney(num(c.creditLimit), c.currencyCode || currency)) },
            { label: "Used", cell: (c) => (usedOf(c) == null ? "—" : `${usedOf(c)}%`),
              className: (c) => `${TABLE_CELL_BOX} font-semibold ${(usedOf(c) ?? 0) > 100 ? "text-red-600" : (usedOf(c) ?? 0) >= 80 ? "text-amber-600" : TABLE_CELL_PLAIN}` },
          ]} />}

        <ListPanel title={t("Records to Complete")} subtitle={t("Customers missing details needed on invoices")}
          rows={incomplete} rowKey={(c) => c.id} onOpen={() => navigate("/customer-management")}
          empty={loading ? t("Loading…") : noCustomers === NO_CUSTOMER_ACCESS ? noCustomers : t("Every customer record is complete.")}
          columns={[
            { label: "Customer", cell: (c) => c.customerName || `Customer #${c.id}`, className: `${TABLE_CELL} font-medium text-gray-900 dark:text-white` },
            { label: "Status", cell: (c) => titleCase(c.status || "ACTIVE") },
            { label: "Missing", cell: (c) => c.gaps.join(", "), className: `${TABLE_CELL_BOX} text-amber-700` },
          ]} />
    </DashboardLayout>
  );
}
