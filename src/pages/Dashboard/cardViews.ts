// What a dashboard card counts, and the page that lists the same records. The dashboard counts with the rules below and
// the page a card opens (/purchase-service/orders?card=orders-open) narrows its list with the same ones, so the figure
// and the list always agree. CardNotice, above the list, says what is listed and takes the filter off again.
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import axios from "axios";
import { AuthContext } from "../../context/AuthContext";
import { type AccessInfo, hasModule } from "../../access/access";
import { BRANCH_PARAM, CARD_PARAM, viewedBranch } from "../../company/branchView";
import { companyCurrency, formatMoney, todayIso } from "../../company/format";
import { addDays } from "../../company/periods";
import { type OrderRates, loadOrderRates, orderAmount } from "./orderRates";

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const list = async <T,>(url: string): Promise<T[]> => {
  const { data } = await axios.get(url);
  return Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : [];
};

/* ================= rules, shared by the dashboards and the lists ================= */

interface WithStatus { status?: string | null }
interface WithActive { active?: boolean | null }

/** Drafts and cancelled orders are not sales (SalesDashboardService counts the same way). */
export const isSale = (o: WithStatus) => !["DRAFT", "CANCELLED"].includes(o.status ?? "");

export const isPurchase = (o: WithStatus) => o.status !== "CANCELLED";
export const isOpenPurchase = (o: WithStatus) => !["RECEIVED", "CANCELLED"].includes(o.status ?? "");
export const isPurchaseWaiting = (o: WithStatus & { approvalStatus?: string | null }) =>
  isPurchase(o) && ["PENDING", "IN_REVIEW"].includes(o.approvalStatus ?? "");
export const isOpenRequisition = (r: WithStatus) => ["DRAFT", "SUBMITTED", "IN_REVIEW"].includes(r.status ?? "");
export const isRequisitionWaiting = (r: WithStatus) => ["SUBMITTED", "IN_REVIEW"].includes(r.status ?? "");
export const isDraft = (r: WithStatus) => r.status === "DRAFT";
export const isActiveRecord = (r: WithActive) => r.active !== false;

interface Stock { productId?: number; quantity?: number; reserved?: number; available?: number | null; reorderLevel?: number | null }
export const availableOf = (s: Stock) => num(s.available ?? num(s.quantity) - num(s.reserved));
export const isOutOfStock = (s: Stock) => availableOf(s) <= 0;
/** At or below its reorder level, with something left. */
export const isLowStock = (s: Stock) => s.reorderLevel != null && !isOutOfStock(s) && availableOf(s) <= num(s.reorderLevel);

/** An invoice the customer got: FinanceReportService leaves out the same ones. */
export const isBilled = (i: WithStatus) => !!i.status && !["DRAFT", "CANCELLED", "VOID"].includes(i.status);

/** A vehicle in use: one in maintenance or taken out of use is not. */
export const isVehicleInUse = (v: WithActive & WithStatus) => isActiveRecord(v) && (v.status ?? "Active") === "Active";

export const isOpenDeal = (d: WithStatus & { stage?: string | null }) => d.stage !== "WON" && d.stage !== "LOST" && d.status !== "CANCELLED";

export interface CardCustomer extends WithStatus, WithActive {
  id: number;
  email?: string | null;
  phone?: string | null;
  taxNumber?: string | null;
  creditLimit?: number | null;
  outstandingBalance?: number | null;
  currencyCode?: string | null;
  addresses?: unknown[] | null;
}
export const isActiveCustomer = (c: CardCustomer) => isActiveRecord(c) && (c.status ?? "ACTIVE") === "ACTIVE";
export const isCustomerOnHold = (c: CardCustomer) => c.status === "CREDIT_HOLD" || c.status === "BLOCKED";

/** What a customer record is missing for invoicing and dispatch. */
export const customerGaps = (c: CardCustomer) => [
  !c.taxNumber && "GSTIN",
  !c.email && "email",
  !c.phone && "phone",
  !c.addresses?.length && "address",
].filter(Boolean) as string[];

export interface CardReceivable { customerId?: number; currency?: string | null; balanceAmount?: number; companyBalance?: number | null }
export type OwedByCustomer = Map<number, { total: number; company: number; currencies: Set<string> }>;
/** Open invoice balances per customer. */
export const owedByCustomer = (rows: CardReceivable[]): OwedByCustomer => {
  const map: OwedByCustomer = new Map();
  rows.forEach((r) => {
    if (r.customerId == null || !num(r.balanceAmount)) return;
    const own = map.get(r.customerId) ?? { total: 0, company: 0, currencies: new Set<string>() };
    own.total += num(r.balanceAmount);
    own.company += num(r.companyBalance ?? r.balanceAmount);
    own.currencies.add(r.currency || companyCurrency());
    map.set(r.customerId, own);
  });
  return map;
};
/**
 * In the customer's own currency, as their limit is; with invoices in another one, the figure invoicing keeps on the
 * customer. Without Invoice access (null), CRM's own figure.
 */
export const customerOwes = (c: CardCustomer, owed: OwedByCustomer | null) => {
  if (!owed) return num(c.outstandingBalance);
  const own = owed.get(c.id);
  if (!own) return 0;
  return [...own.currencies].every((code) => code === (c.currencyCode || companyCurrency())) ? own.total : num(c.outstandingBalance);
};
/** No credit limit means no limit. */
export const isOverLimit = (c: CardCustomer, owed: OwedByCustomer | null) => c.creditLimit != null && customerOwes(c, owed) > num(c.creditLimit);

/* ================= the views ================= */

/** What a list adds up to: money as text, or units. */
export type CardAmount = string | { units: number };

interface Extra<X> { extra: X; me: string }
interface CardView<T = Record<string, unknown>, X = unknown> {
  /** The page that lists the records. */
  path: string;
  /** What the list says it shows; often the card's own name. */
  label: string;
  /** Which of the page's rows the card counts. Without it the page already opens with the same ones. */
  match?: (row: T, context: Extra<X>) => boolean;
  /** The card's amount, from those rows. */
  amount?: (rows: T[], extra: X) => CardAmount;
  /** What match or amount needs besides the rows. */
  load?: (access: AccessInfo) => Promise<X>;
  /** match needs it too: no rows until it is here. */
  rowsWait?: boolean;
}

// The rows are the page's own, of any type: each view names only the fields it reads
const view = <T, X = undefined>(v: CardView<T, X>) => v as unknown as CardView;

const inCompanyMoney = (amount: number) => formatMoney(amount);
/** One amount per currency: orders in two currencies don't add up to one. */
const perCurrency = (rows: { currencyCode?: string | null; grandTotal?: number }[]) => {
  const totals = new Map<string, number>();
  rows.forEach((r) => {
    const code = r.currencyCode || companyCurrency();
    totals.set(code, (totals.get(code) ?? 0) + num(r.grandTotal));
  });
  return totals.size ? [...totals].map(([currency, amount]) => formatMoney(amount, { currency })).join(" · ") : inCompanyMoney(0);
};

interface Billed extends WithStatus { grandTotal?: number; amountPaid?: number; balanceAmount?: number; exchangeRate?: number | null }
const atOwnRate = (i: Billed, amount: unknown) => num(amount) * num(i.exchangeRate ?? 1);
type Order = WithStatus & { id: number; currency?: string | null; totalAmount?: number };
type Deal = WithStatus & { stage?: string; owner?: string | null; expectedCloseDate?: string | null; companyAmount?: number | null };
const dealsWorth = (rows: Deal[]) => inCompanyMoney(rows.reduce((t, d) => t + num(d.companyAmount), 0));
const isMine = (person: string | null | undefined, me: string) => !!person && !!me && person.toLowerCase() === me.toLowerCase();
/** My day's "Closing soon": closing within a week, or late. */
const CLOSING_DAYS = 7;

const VIEWS = {
  // Sales
  "orders-sold": view<WithStatus & { currencyCode?: string; grandTotal?: number }>({ path: "/sales-orders", label: "Orders that count as sales", match: isSale, amount: perCurrency }),
  "customers-with-orders": view<CardCustomer, Set<number>>({
    path: "/customer-management", label: "Customers with sales orders", rowsWait: true,
    load: async () => new Set((await list<WithStatus & { customerId: number }>("/v1/api/sales/sales-orders")).filter(isSale).map((o) => o.customerId)),
    match: (c, { extra }) => extra.has(c.id),
  }),
  // Customers
  "customers-active": view<CardCustomer>({ path: "/customer-management", label: "Active Customers", match: isActiveCustomer }),
  "customers-on-hold": view<CardCustomer>({ path: "/customer-management", label: "On Hold or Blocked", match: isCustomerOnHold }),
  "customers-over-limit": view<CardCustomer, OwedByCustomer | null>({
    path: "/customer-management", label: "Over Credit Limit", rowsWait: true,
    load: async (access) => (hasModule(access, "INVOICE") ? owedByCustomer(await list<CardReceivable>("/v1/api/invoice/accounts-receivable")) : null),
    match: (c, { extra }) => isOverLimit(c, extra),
  }),
  "customers-incomplete": view<CardCustomer>({ path: "/customer-management", label: "Incomplete Records", match: (c) => customerGaps(c).length > 0 }),
  // Purchase
  purchases: view<Order, OrderRates>({
    path: "/purchase-service/orders", label: "Purchase orders that are not cancelled", match: isPurchase, load: loadOrderRates,
    amount: (rows, rates) => inCompanyMoney(rows.reduce((t, o) => t + orderAmount(o, o.totalAmount, rates), 0)),
  }),
  "orders-open": view<Order>({ path: "/purchase-service/orders", label: "Open Purchase Orders", match: isOpenPurchase }),
  "orders-waiting": view<Order>({ path: "/purchase-service/orders", label: "Awaiting approval", match: isPurchaseWaiting }),
  "requisitions-open": view<WithStatus>({ path: "/purchase-service/requisitions", label: "Open Requisitions", match: isOpenRequisition }),
  "requisitions-waiting": view<WithStatus>({ path: "/purchase-service/requisitions", label: "Awaiting approval", match: isRequisitionWaiting }),
  "receipts-draft": view<WithStatus>({ path: "/purchase-service/goods-receipt-notes", label: "Receipts in Draft", match: isDraft }),
  "vendors-active": view<WithActive>({ path: "/common/vendors", label: "Active Suppliers", match: isActiveRecord }),
  // Inventory
  "stock-value": view<Stock, Map<number, number>>({
    path: "/inventory", label: "Stock Value",
    load: async () => new Map((await list<{ id: number; standardCost?: number | null }>("/v1/api/common/products")).map((p) => [p.id, num(p.standardCost)])),
    amount: (rows, cost) => inCompanyMoney(rows.reduce((t, s) => t + num(s.quantity) * num(cost.get(Number(s.productId))), 0)),
  }),
  "stock-units": view<Stock>({ path: "/inventory", label: "Units on Hand", amount: (rows) => ({ units: rows.reduce((t, s) => t + num(s.quantity), 0) }) }),
  "stock-low": view<Stock>({ path: "/inventory", label: "Low Stock", match: isLowStock }),
  "stock-out": view<Stock>({ path: "/inventory", label: "Out of Stock", match: isOutOfStock }),
  // Finance
  "invoices-billed": view<Billed>({
    path: "/invoices", label: "Total Billed", match: isBilled, amount: (rows) => inCompanyMoney(rows.reduce((t, i) => t + atOwnRate(i, i.grandTotal), 0)),
  }),
  "invoices-collected": view<Billed>({
    path: "/invoices", label: "Invoices with money collected", match: (i) => isBilled(i) && num(i.amountPaid) !== 0,
    amount: (rows) => inCompanyMoney(rows.reduce((t, i) => t + atOwnRate(i, i.amountPaid), 0)),
  }),
  "invoices-owed": view<Billed>({
    path: "/invoices", label: "Receivable Outstanding", match: (i) => isBilled(i) && num(i.balanceAmount) !== 0,
    amount: (rows) => inCompanyMoney(rows.reduce((t, i) => t + atOwnRate(i, i.balanceAmount), 0)),
  }),
  // Delivery
  "vehicles-active": view<WithActive & WithStatus>({ path: "/vehicle", label: "Vehicles Active", match: isVehicleInUse }),
  "routes-active": view<WithActive>({ path: "/route", label: "Active Routes", match: isActiveRecord }),
  // People
  "employees-active": view<WithActive>({ path: "/employeeRecords", label: "Active Employees", match: isActiveRecord }),
  "users-active": view<WithActive>({ path: "/role_config", label: "Active users", match: (u) => !!u.active }),
  // CRM
  "deals-open": view<Deal>({ path: "/opportunities", label: "Open deals", match: isOpenDeal, amount: dealsWorth }),
  "deals-won": view<Deal>({ path: "/opportunities", label: "Deals won", match: (d) => d.stage === "WON", amount: dealsWorth }),
  "my-deals-closing": view<Deal>({
    path: "/opportunities", label: "Your deals closing within 7 days",
    match: (d, { me }) => isMine(d.owner, me) && d.status === "ACTIVE" && !!d.expectedCloseDate && d.expectedCloseDate.slice(0, 10) <= addDays(todayIso(), CLOSING_DAYS),
  }),
  "my-leads-new": view<WithStatus & { owner?: string | null }>({ path: "/leads", label: "Your new leads", match: (l, { me }) => isMine(l.owner, me) && l.status === "NEW" }),
};

export type CardKey = keyof typeof VIEWS;

/** The address a card opens. */
export const cardPath = (key: CardKey) => `${VIEWS[key].path}?${CARD_PARAM}=${key}`;
/** A page's records in one status, for a box that counts them (Invoices by Status). */
export const statusPath = (path: string, status: string) => `${path}?${CARD_PARAM}=${STATUS}${status}`;
const STATUS = "status-";

/**
 * What customers owe: Accounts Receivable, which opens with the open ones. It holds no branch, so for one branch (looked
 * at, or the only ones the person works in) the branch's own invoices instead.
 */
export const receivablesPath = (access: AccessInfo) =>
  viewedBranch() || (!access.superAdmin && access.branches?.length) ? cardPath("invoices-owed") : "/accountsReceivable";

/** A dashboard looked at for one branch opens that branch's records. */
export const withBranch = (to: string) => {
  const branch = viewedBranch();
  return branch && to.includes(`${CARD_PARAM}=`) ? `${to}&${BRANCH_PARAM}=${branch}` : to;
};

const viewOf = (key: string | null, pathname: string): CardView | null => {
  if (!key) return null;
  if (key.startsWith(STATUS)) {
    const status = key.slice(STATUS.length);
    return view<WithStatus>({ path: pathname, label: status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " "), match: (r) => r.status === status });
  }
  const found = Object.prototype.hasOwnProperty.call(VIEWS, key) ? VIEWS[key as CardKey] : null;
  return found?.path === pathname ? found : null;
};

/**
 * The card a list page was opened from. Its list keeps only the rows keep() says yes to, waits while `waiting`, and shows
 * <CardNotice card={card} rows={…} /> above it.
 */
export function useCardView() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const { access, user } = useContext(AuthContext);
  const me = user?.username ?? "";
  const key = params.get(CARD_PARAM);
  const shown = useMemo(() => viewOf(key, pathname), [key, pathname]);
  const [got, setGot] = useState<{ view: CardView; extra?: unknown; failed?: boolean } | null>(null);

  useEffect(() => {
    if (!shown?.load) return;
    let gone = false;
    shown.load(access)
      .then((extra) => { if (!gone) setGot({ view: shown, extra }); })
      .catch(() => { if (!gone) setGot({ view: shown, failed: true }); });
    return () => { gone = true; };
  }, [shown, access]);

  const mine = got?.view === shown ? got : null;
  const extra = mine?.extra;
  const ready = !shown?.load || (!!mine && !mine.failed);
  const waiting = !!shown?.rowsWait && !mine;
  const failed = !!shown?.rowsWait && !!mine?.failed;

  const keep = useCallback((row: object): boolean => {
    if (!shown?.match || failed) return true;
    return !waiting && shown.match(row as Record<string, unknown>, { extra, me });
  }, [shown, failed, waiting, extra, me]);

  const amountOf = (rows: object[]): CardAmount | null =>
    shown?.amount && ready ? shown.amount(rows as Record<string, unknown>[], extra) : null;

  const clear = () => setParams((current) => {
    const next = new URLSearchParams(current);
    next.delete(CARD_PARAM);
    next.delete(BRANCH_PARAM);
    return next;
  }, { replace: true });

  return {
    /** The list is a card's: its own ways of leaving people's records out (Mine, one pipeline) don't apply. */
    on: !!shown?.match,
    label: shown?.label ?? "",
    branch: shown ? viewedBranch() : null,
    narrows: !!shown?.match, adds: !!shown?.amount,
    waiting, failed, keep, amountOf, clear,
  };
}
export type CardList = ReturnType<typeof useCardView>;
