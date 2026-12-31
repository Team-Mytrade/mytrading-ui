// Client-side view of the RBAC model enforced by the backend (see my-trading/docs/RBAC.md).
// The server is the authority; this only decides what to show.
import { reportModuleFor, reportsOfModule } from "../pages/reports/center/reportCatalogue";

export const APP_MODULES = [
  "CRM",
  "PURCHASE",
  "SALES",
  "INVOICE",
  "INVENTORY",
  "HRM",
  "ATTENDANCE",
  "DELIVERY",
  "PRODUCT_CATALOGUE",
  "USERS",
] as const;

export type AppModule = (typeof APP_MODULES)[number];

export const MODULE_LABELS: Record<AppModule, string> = {
  CRM: "CRM",
  PURCHASE: "Purchase",
  SALES: "Sales",
  INVOICE: "Invoice",
  INVENTORY: "Inventory",
  HRM: "HRM",
  ATTENDANCE: "Attendance",
  DELIVERY: "Delivery",
  // Products, categories, vendors and customers (mytrade-common-service); the code stays for stored rights
  PRODUCT_CATALOGUE: "Common Service",
  USERS: "Users",
};

export const PERMISSION_ACTIONS = ["VIEW", "CREATE", "UPDATE", "DELETE", "APPROVE", "EXPORT", "ADMIN"] as const;

export interface AccessInfo {
  superAdmin: boolean;
  tenantId: string | null;
  modules: string[];
  permissions: string[];
  // Modules enabled for the tenant (self-service availability)
  tenantModules: string[];
  // The user's own employee record; null when none is linked (no self-service)
  employeeId: number | null;
  // A customer's portal account: only the portal is shown (the gateway refuses everything else anyway)
  portalCustomerId: number | null;
  // A vendor's portal account (PUR-1): only the vendor portal is shown
  portalVendorId?: number | null;
  // Page actions the user's roles switch off, as "page|ACTION" (e.g. "/quotations|CREATE"); see pageDenied
  pageDenies: string[];
  // BR-1: the branches the user works in (Settings → Users); empty = every branch. The services show and change
  // only those branches' documents (and those without a branch)
  branches?: number[];
  // Where the user's new documents go
  defaultBranch?: number | null;
}

export const NO_ACCESS: AccessInfo = {
  portalCustomerId: null,
  portalVendorId: null,
  superAdmin: false,
  tenantId: null,
  modules: [],
  permissions: [],
  tenantModules: [],
  employeeId: null,
  pageDenies: [],
  branches: [],
  defaultBranch: null,
};

/** Reads the access claims from the JWT issued by auth-service. */
export const decodeAccess = (token: string | null | undefined): AccessInfo => {
  if (!token) return NO_ACCESS;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
    const claims = JSON.parse(atob(padded));
    return {
      superAdmin: claims.superAdmin === true,
      tenantId: claims.tenantId ?? null,
      modules: Array.isArray(claims.modules) ? claims.modules : [],
      permissions: Array.isArray(claims.permissions) ? claims.permissions : [],
      tenantModules: Array.isArray(claims.tenantModules) ? claims.tenantModules : [],
      employeeId: typeof claims.employeeId === "number" ? claims.employeeId : null,
      portalCustomerId: typeof claims.portalCustomerId === "number" ? claims.portalCustomerId : null,
      portalVendorId: typeof claims.portalVendorId === "number" ? claims.portalVendorId : null,
      pageDenies: Array.isArray(claims.pageDenies) ? claims.pageDenies : [],
      branches: Array.isArray(claims.branches) ? claims.branches.filter((b: unknown) => typeof b === "number") : [],
      defaultBranch: typeof claims.branch === "number" ? claims.branch : null,
    };
  } catch {
    return NO_ACCESS;
  }
};

export const hasModule = (access: AccessInfo, module: AppModule | string): boolean =>
  access.superAdmin || module === "USERS" || access.modules.includes(module);

export const hasPermission = (access: AccessInfo, permission: string): boolean =>
  access.superAdmin || access.permissions.includes(permission);

/**
 * Whether the user's roles switch this action off on the page at this path (Roles & Permissions → Page access).
 * A page is its menu route; pages under it (detail, edit, create) count as the same page, the longest match wins.
 * Nothing is denied to a Super Admin. The services refuse the same actions.
 */
export const pageDenied = (access: AccessInfo, pathname: string, action: string): boolean => {
  if (access.superAdmin || !access.pageDenies?.length) return false;
  let page = "";
  for (const entry of access.pageDenies) {
    const key = entry.slice(0, entry.lastIndexOf("|"));
    if ((pathname === key || pathname.startsWith(`${key}/`)) && key.length > page.length) page = key;
  }
  // "page|*": a page the company doesn't have (Tenants & Modules), every action off
  return page !== "" && (access.pageDenies.includes(`${page}|${action}`) || access.pageDenies.includes(`${page}|*`));
};

/* ================= Super Admin tenant selection ================= */

const SELECTED_TENANT_KEY = "selectedTenantId";
export const TENANT_HEADER = "X-Tenant-Id";

/** Tenant a Super Admin chose to work in; null means platform-wide (all tenants). */
export const getSelectedTenant = (): string | null => {
  try {
    return localStorage.getItem(SELECTED_TENANT_KEY);
  } catch {
    return null;
  }
};

export const setSelectedTenant = (tenantId: string | null) => {
  try {
    if (tenantId) localStorage.setItem(SELECTED_TENANT_KEY, tenantId);
    else localStorage.removeItem(SELECTED_TENANT_KEY);
  } catch {
    // storage unavailable: selection lasts for this page only
  }
  window.dispatchEvent(new Event("app-tenant-changed"));
};

/* ================= Routes → modules ================= */

// "x*" matches any path starting with x; otherwise the path or its sub-paths.
// More specific entries must come first.
const ROUTE_MODULES: [string, AppModule | "PLATFORM"][] = [
  ["/platform", "PLATFORM"],
  ["/role_config", "USERS"],
  ["/rolesPermissions", "USERS"],

  ["/customerAddress", "DELIVERY"],
  ["/customer-management", "CRM"],
  ["/customers", "CRM"],
  ["/customer", "CRM"],
  ["/customer-segment", "CRM"],
  // Bulk campaigns (8.6.8)
  ["/campaigns", "CRM"],
  ["/contactPerson", "CRM"],
  ["/leads", "CRM"],
  ["/opportunities", "CRM"],
  ["/opportunities-deal", "CRM"],
  ["/communication-history", "CRM"],
  ["/activities", "CRM"],
  ["/tickets", "CRM"],
  ["/knowledgeBase", "CRM"],
  // Maintenance contracts (8.6.4 step 3)
  ["/amc-contracts", "CRM"],
  // Opportunities from operations (8.7.4)
  ["/operations-opportunities", "CRM"],
  ["/tenders", "CRM"],
  ["/task", "CRM"],
  ["/taskPage", "CRM"],
  ["/crm*", "CRM"],
  ["/contacts", "CRM"],
  ["/accounts", "CRM"],
  ["/salesPipeline", "CRM"],
  ["/stagesManagement", "CRM"],
  ["/forecastPage", "CRM"],
  ["/wonLostAnalysis", "CRM"],
  ["/meetingsPage", "CRM"],
  ["/callsPage", "CRM"],
  ["/remindersPage", "CRM"],
  ["/activityCalendar", "CRM"],
  ["/leadReports", "CRM"],
  ["/activityReports", "CRM"],
  ["/customerRetention", "CRM"],

  ["/product-catalogue", "PRODUCT_CATALOGUE"],
  ["/common/vendors", "PRODUCT_CATALOGUE"],
  ["/common/categories", "PRODUCT_CATALOGUE"],
  ["/common/products", "PRODUCT_CATALOGUE"],

  ["/sales-*", "SALES"],
  // Van sales (8.7.2)
  ["/van-sales", "SALES"],
  ["/van-collect", "SALES"],
  ["/quotations", "SALES"],
  ["/quote-from-request", "SALES"],
  ["/quote-view", "SALES"],
  ["/credit-limit", "SALES"],
  ["/return-requests", "SALES"],
  ["/refunds", "SALES"],
  ["/service-schedule*", "SALES"],
  ["/salesReports", "SALES"],

  ["/warehouse", "INVENTORY"],
  ["/bins", "INVENTORY"],
  // INV-2: the count plan and its daily lists
  ["/cycle-counts", "INVENTORY"],
  ["/pick-pack", "INVENTORY"],
  ["/assembly", "INVENTORY"],
  ["/consignment", "INVENTORY"],
  ["/quality-inspection", "INVENTORY"],
  ["/batch", "INVENTORY"],
  ["/serial-number", "INVENTORY"],
  // LEAD-10: seasonal demand forecast
  ["/demand-forecast", "INVENTORY"],
  // LEAD-27: when products run out
  ["/stock-out-forecast", "INVENTORY"],
  ["/price-suggestions", "INVENTORY"],
  ["/inventory*", "INVENTORY"],
  ["/stock-*", "INVENTORY"],

  ["/purchase-service", "PURCHASE"],
  ["/requisition-line-items", "PURCHASE"],
  ["/purchase-reports", "PURCHASE"],
  ["/purchase_dashboard", "PURCHASE"],
  ["/inventory_dashboard", "INVENTORY"],
  ["/invoice_dashboard", "INVOICE"],
  ["/settings_dashboard", "USERS"],
  ["/purchase-inventory", "PURCHASE"],
  ["/terms-and-conditions", "PURCHASE"],
  ["/term-condition", "PURCHASE"],
  ["/deliveries", "PURCHASE"],
  ["/deliveryDate", "PURCHASE"],

  ["/taxTypes", "INVOICE"],
  ["/taxDetails", "INVOICE"],
  ["/purchaseInvoices", "INVOICE"],
  ["/paymentTerms", "INVOICE"],
  ["/journalEntries", "INVOICE"],
  ["/invoices", "INVOICE"],
  ["/generalAccounts", "INVOICE"],
  ["/accountsPayable", "INVOICE"],
  ["/vendorPayments", "INVOICE"],
  ["/taxRecords", "INVOICE"],
  ["/paymentReceipts", "INVOICE"],
  ["/generalLedger", "INVOICE"],
  ["/postingAccounts", "INVOICE"],
  ["/financialStatements", "INVOICE"],
  ["/consolidation", "INVOICE"],
  ["/group-bills", "INVOICE"],
  ["/bankAccounts", "INVOICE"],
  ["/onlinePayments", "INVOICE"],
  ["/cheques", "INVOICE"],
  ["/lettersOfCredit", "INVOICE"],
  ["/bankApplications", "INVOICE"],
  ["/bank-guarantees", "INVOICE"],
  ["/invoiceFinance", "INVOICE"],
  ["/exportEvidence", "INVOICE"],
  ["/recurringInvoices", "INVOICE"],
  ["/salesCommission", "INVOICE"],
  ["/marketplacePayouts", "INVOICE"],
  ["/cashPosition", "INVOICE"],
  ["/cashFlowForecast", "INVOICE"],
  ["/billReader", "INVOICE"],
  ["/exchangeRates", "INVOICE"],
  ["/costCentres", "INVOICE"],
  ["/projects", "INVOICE"],
  ["/budgets", "INVOICE"],
  ["/fixedAssets", "INVOICE"],
  ["/monthClose", "INVOICE"],
  ["/auditPack", "INVOICE"],
  ["/managementPack", "INVOICE"],
  ["/creditScore", "INVOICE"],
  ["/zatca", "INVOICE"],
  ["/uae-einvoicing", "INVOICE"],
  ["/tcs", "INVOICE"],
  ["/tds", "INVOICE"],
  ["/eway-bills", "INVOICE"],
  ["/india-einvoicing", "INVOICE"],
  ["/expenseRevenue", "INVOICE"],
  ["/expenseClaims", "INVOICE"],
  ["/myExpenses", "INVOICE"],
  ["/accountsReceivable", "INVOICE"],
  ["/collections", "INVOICE"],
  ["/taxReport", "INVOICE"],
  ["/vatReturn", "INVOICE"],
  ["/corporateTax", "INVOICE"],
  ["/financeReport", "INVOICE"],

  ["/deliveryOrder", "DELIVERY"],
  ["/transporter", "DELIVERY"],
  ["/vechile", "DELIVERY"],
  ["/vehicle", "DELIVERY"],
  ["/shipment", "DELIVERY"],
  ["/delivery-note", "DELIVERY"],
  ["/route", "DELIVERY"],
  ["/delivery-runs", "DELIVERY"],
  ["/fuel", "DELIVERY"],
  ["/productDelivery", "DELIVERY"],
  ["/deliveryAddress", "DELIVERY"],
  ["/deliveryStatus", "DELIVERY"],
  ["/delivery_dashboard", "DELIVERY"],
  ["/schedule", "DELIVERY"],
  ["/goodsIssue", "DELIVERY"],
  ["/vehicle-tracking", "DELIVERY"],
  ["/driver", "DELIVERY"],

  ["/att_*", "ATTENDANCE"],
  ["/attendance_dashboard", "ATTENDANCE"],

  ["/employee*", "HRM"],
  ["/go-live", "HRM"],
  ["/employees", "HRM"],
  ["/addEmployee", "HRM"],
  ["/salaryStructure", "HRM"],
  ["/it-declaration", "HRM"],
  ["/taxDeductions", "HRM"],
  ["/payroll*", "HRM"],
  ["/departmentSummary", "HRM"],
  ["/gratuityProvision", "HRM"],
  ["/gulfPayFiles", "HRM"],
  ["/employeeLoans", "HRM"],
  ["/company-policies", "HRM"],
  ["/taxTracker", "HRM"],
  ["/mySalary", "HRM"],
  ["/departmentSalary", "HRM"],
  ["/benefits", "HRM"],
  ["/document-management", "HRM"],
  ["/performance-management", "HRM"],
  ["/exit-management", "HRM"],
  ["/exitApprovals", "HRM"],
  ["/fullAndFinal", "HRM"],
  ["/statutoryCompliances", "HRM"],
  ["/attendance-management", "HRM"],
  ["/attendanceLogs", "HRM"],
  ["/leave-management", "HRM"],
  ["/leaveRequests", "HRM"],
];

/** Module a route belongs to, "PLATFORM" for Super Admin pages, or null when open to everyone. */
export const moduleForPath = (pathname: string): AppModule | "PLATFORM" | null => {
  for (const [pattern, module] of ROUTE_MODULES) {
    if (pattern.endsWith("*")) {
      if (pathname.startsWith(pattern.slice(0, -1))) return module;
    } else if (pathname === pattern || pathname.startsWith(`${pattern}/`)) {
      return module;
    }
  }
  return null;
};

// Pages that act on the signed-in user's own employee record (punch, own leave, own requests).
// They need a linked employee and the module enabled for the tenant, not module permissions.
const SELF_SERVICE_ROUTES: [string, AppModule][] = [
  ["/att_selfService", "ATTENDANCE"],
  ["/att_punch", "ATTENDANCE"],
  ["/att_leaveRequest", "ATTENDANCE"],
  ["/att_leaveDashboard", "ATTENDANCE"],
  ["/att_timesheetManagement", "ATTENDANCE"],
  ["/att_requests", "ATTENDANCE"],
  ["/att_holidayCalendar", "ATTENDANCE"],
  ["/employee-self-dashboard", "HRM"],
  // My Salary: the employee's own CTC, pay, payslips and tax
  ["/mySalary", "HRM"],
  // My Expenses (FIN-6): the employee's own expense claims, kept by invoicing
  ["/myExpenses", "INVOICE"],
];

export const isSelfServicePath = (pathname: string): AppModule | null =>
  SELF_SERVICE_ROUTES.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1] ?? null;

// Pages where employees keep their own records and HR (module permissions) handles everyone's:
// open to the module's users as usual, and to any linked employee of a tenant with the module
const SHARED_ROUTES: [string, AppModule][] = [
  ["/it-declaration", "HRM"],
  ["/document-management", "HRM"],
  ["/exit-management", "HRM"],
  // Company Policies: everyone reads the published ones, HR writes them
  ["/company-policies", "HRM"],
];

// Request pages where admins (MODULE:ADMIN) raise requests on behalf of an employee (useActingEmployee),
// so they open for admins without an employee record of their own
const ON_BEHALF_ROUTES = ["/att_leaveRequest", "/att_timesheetManagement", "/att_requests"];

// Pages that show everyone's records (pay, team attendance, approval queues) or company set-up. Module access
// alone (e.g. Staff with HRM:VIEW / ATTENDANCE:VIEW) isn't enough: the services refuse their data the same way.
// "A|B" means either permission.
const ROUTE_PERMISSIONS: [string, string][] = [
  // Go-live (tenant data migration): HR admins only, as the API requires
  ["/go-live", "HRM:ADMIN"],
  // Report Center (8.2): the sales reports are read by sales and finance alike; /reports itself is open to everyone
  ["/reports/sales-register", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/sales-analysis", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/open-orders", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/dispatched-not-invoiced", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/quotation-conversion", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/returns-refunds", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/secondary-sales", "SALES:VIEW|INVOICE:VIEW"],
  ["/reports/till-report", "SALES:APPROVE"],
  // What customers owe and their credit limits: finance and the sales approvers who release credit
  ["/credit-limit", "INVOICE:VIEW|SALES:APPROVE"],
  // Price suggestions (LEAD-27) show costs and margins
  ["/price-suggestions", "INVENTORY:APPROVE"],
  // Site Store (LEAD-13): moving stock from the phone
  ["/site-moves", "INVENTORY:CREATE"],
  // My earnings (8.6.7): a sales person's own commission; for sales and CRM people as well as finance (invoice checks it is theirs)
  ["/my-earnings", "CRM:VIEW|SALES:VIEW|INVOICE:VIEW"],
  // Government filings (LEAD-20): tax filings for finance, payroll filings for HR approvers (invoice shows each its own)
  ["/government-filings", "INVOICE:VIEW|HRM:APPROVE"],
  // Shows what goods cost: finance only
  ["/reports/gross-margin", "INVOICE:VIEW"],
  // Why the profit changed (9.1.20)
  ["/reports/profit-bridge", "INVOICE:VIEW"],
  ["/reports/gst-returns", "INVOICE:VIEW"],
  ["/reports/gst-summary", "INVOICE:VIEW"],
  ["/reports/price-volume-mix", "INVOICE:VIEW"],
  // Purchase reports (8.2.1.4): purchasing and finance
  ["/reports/purchase-register", "PURCHASE:VIEW|INVOICE:VIEW"],
  ["/reports/purchase-analysis", "PURCHASE:VIEW|INVOICE:VIEW"],
  ["/reports/open-purchase-orders", "PURCHASE:VIEW|INVOICE:VIEW"],
  ["/reports/received-not-billed", "PURCHASE:VIEW|INVOICE:VIEW"],
  ["/reports/vendor-performance", "PURCHASE:VIEW|INVOICE:VIEW"],
  // CRM team reports (8.3.7): anyone in the CRM (the service counts only what each person may see)
  ["/reports/sales-forecast", "CRM:VIEW"],
  ["/reports/sales-team", "CRM:VIEW"],
  ["/reports/lead-sources", "CRM:VIEW"],
  ["/reports/win-loss", "CRM:VIEW"],
  ["/reports/tender-results", "CRM:VIEW"],
  ["/reports/crm-activity", "CRM:VIEW"],
  ["/reports/crm-documents", "CRM:VIEW"],
  ["/reports/tickets", "CRM:VIEW"],
  ["/reports/visits", "CRM:VIEW"],
  ["/reports/crm-teams", "CRM:VIEW"],
  ["/reports/crm-territories", "CRM:VIEW"],
  // Who new leads go to (8.4.9): CRM admins, reading too
  ["/crm-assignment", "CRM:ADMIN"],
  // Workflow rules and their run log (8.6.1): CRM admins, reading too
  ["/workflowRules", "CRM:ADMIN"],
  // Everyone's consents and opt-outs (8.5.1): CRM admins, and company administrators also without the CRM
  ["/consents", "CRM:ADMIN|USERS:ADMIN"],
  // Message templates (8.5.3): the same people
  ["/templates", "CRM:ADMIN|USERS:ADMIN"],
  // Privacy requests (8.5.2): company administrators
  ["/privacy-requests", "USERS:ADMIN"],
  // Where the company's data is kept (data residency step 4)
  ["/data-location", "USERS:ADMIN"],
  // Compliance updates (LEAD-19): company administrators and the tax / payroll approvers
  ["/compliance-updates", "USERS:ADMIN|INVOICE:APPROVE|HRM:APPROVE"],
  // Adoption score (9.1.23): company administrators
  ["/adoption", "USERS:ADMIN"],
  // A MyTrade partner's customers (7.3.1): company administrators
  ["/my-customers", "USERS:ADMIN"],
  ["/my-add-ons", "USERS:ADMIN"],
  ["/add-ons", "USERS:ADMIN"],
  // Risk & fraud (LEAD-7): as the audit log
  ["/risk-findings", "USERS:ADMIN"],
  // Smart checks: each company switches its own on
  ["/smart-checks", "USERS:ADMIN"],
  // Short paths: every rule on one page, read only (each is switched on its own page)
  ["/short-paths", "USERS:ADMIN"],
  // Custom fields (7.1.8): company administrators design them
  ["/customFields", "USERS:ADMIN"],
  // Vendor portal accounts (PUR-1): purchasing, or user administrators
  ["/vendor-portal-accounts", "PURCHASE:VIEW|USERS:VIEW"],
  // Finance books (8.2.1.5): finance only
  ["/reports/day-book", "INVOICE:VIEW"],
  ["/reports/cash-bank-book", "INVOICE:VIEW"],
  ["/reports/receipts-payments", "INVOICE:VIEW"],
  ["/reports/expenses", "INVOICE:VIEW"],
  // Delivery cost and failed deliveries (DEL-4); vehicle costs show only with INVOICE:VIEW
  ["/reports/delivery-cost", "DELIVERY:VIEW"],
  ["/reports/failed-deliveries", "DELIVERY:VIEW"],
  // Fuel and CO2 (LEAD-17 step 2) and the yearly statement (step 3)
  ["/reports/fuel-co2", "DELIVERY:VIEW"],
  ["/reports/co2-statement", "DELIVERY:VIEW"],
  ["/reports/customer-ledger", "INVOICE:VIEW"],
  ["/reports/vendor-ledger", "INVOICE:VIEW"],
  // HR & stock (8.2.1.6): everyone's HR and pay records are for HR / approvers; stock for inventory
  ["/reports/headcount", "HRM:APPROVE"],
  ["/reports/payroll-register", "HRM:APPROVE"],
  ["/reports/overtime-absence", "HRM:APPROVE"],
  // Tax deducted from salaries with PAN: HR approvers and finance, who pay it to the income-tax department
  ["/reports/tds-register", "HRM:APPROVE|INVOICE:APPROVE"],
  ["/reports/leave-balances", "ATTENDANCE:APPROVE"],
  ["/reports/stock-aging", "INVENTORY:VIEW"],
  ["/reports/near-expiry", "INVENTORY:VIEW"],
  ["/reports/stock-loss", "INVENTORY:VIEW"],
  // Shows what the books say, which whoever counts must not see
  ["/reports/count-accuracy", "INVENTORY:APPROVE"],
  ["/reports/abc-analysis", "INVENTORY:VIEW"],
  // Everyone's employee records and the department list: HR and approvers (common-service shows Staff only their own)
  ["/employeeRecords", "HRM:APPROVE|HRM:ADMIN|ATTENDANCE:APPROVE"],
  ["/employeeDepartments", "HRM:APPROVE|HRM:ADMIN|ATTENDANCE:APPROVE"],
  ["/addEmployee", "HRM:CREATE|HRM:ADMIN"],
  ["/employeeCompensation", "HRM:APPROVE"],
  ["/salaryStructure", "HRM:APPROVE"],
  ["/employeeSalary", "HRM:APPROVE"],
  ["/employeeDocuments", "HRM:APPROVE"],
  ["/expiring-documents", "HRM:APPROVE"],
  ["/payrollEngine", "HRM:APPROVE"],
  // Everyone's pay lines by month (company YTD statement)
  ["/payrollStatements", "HRM:APPROVE"],
  ["/payroll_dashboard", "HRM:APPROVE"],
  // As in the Command Center (dashboardRegistry): any one of these modules
  ["/common_dashboard", "CRM:VIEW|INVOICE:VIEW"],
  ["/reports_dashboard", "SALES:VIEW|INVENTORY:VIEW|PURCHASE:VIEW|INVOICE:VIEW|CRM:VIEW"],
  ["/settings_dashboard", "USERS:ADMIN"],
  ["/payrollSummary", "HRM:APPROVE"],
  ["/departmentSummary", "HRM:APPROVE"],
  ["/gratuityProvision", "HRM:APPROVE"],
  // Everyone's PF, ESI and professional tax
  ["/statutoryCompliances", "HRM:APPROVE"],
  ["/gulfPayFiles", "HRM:APPROVE"],
  ["/employeeLoans", "HRM:APPROVE"],
  // Finance: everyone's tax, and salary cost by department (not attendance / leave approvers)
  ["/taxTracker", "HRM:APPROVE"],
  ["/departmentSalary", "HRM:APPROVE"],
  ["/exitApprovals", "HRM:APPROVE"],
  ["/fullAndFinal", "HRM:APPROVE"],
  ["/attendance_dashboard", "ATTENDANCE:APPROVE"],
  ["/att_leaveManagerDashboard", "ATTENDANCE:APPROVE"],
  ["/att_attendanceApproval", "ATTENDANCE:APPROVE"],
  ["/att_regularizationApproval", "ATTENDANCE:APPROVE"],
  ["/att_onDutyApproval", "ATTENDANCE:APPROVE"],
  ["/att_compOffApproval", "ATTENDANCE:APPROVE"],
  ["/att_attendanceTracking", "ATTENDANCE:APPROVE"],
  ["/att_attendanceRecord", "ATTENDANCE:APPROVE"],
  ["/att_reports", "ATTENDANCE:APPROVE"],
  ["/att_leaveYear", "ATTENDANCE:APPROVE"],
  ["/att_monthLock", "ATTENDANCE:APPROVE"],
  ["/att_shiftSchedule", "ATTENDANCE:ADMIN"],
  ["/att_shift", "ATTENDANCE:ADMIN"],
  ["/att_attendancePolicy", "ATTENDANCE:ADMIN"],
  ["/att_leavePolicy", "ATTENDANCE:ADMIN"],
  ["/att_leaveType", "ATTENDANCE:ADMIN"],
];

/** Who may see what customers owe and their credit limits (the services leave them out for everyone else). */
export const canSeeCustomerFigures = (access: AccessInfo): boolean =>
  access.superAdmin || hasPermission(access, "INVOICE:VIEW") || hasPermission(access, "SALES:APPROVE");

const routePermissionOk = (access: AccessInfo, pathname: string): boolean => {
  const rule = ROUTE_PERMISSIONS.find(([p]) => pathname === p || pathname.startsWith(`${p}/`));
  return !rule || rule[1].split("|").some((p) => hasPermission(access, p));
};

export const canAccessPath = (access: AccessInfo, pathname: string): boolean => {
  // A module's report page (Reports → Sales, …): open when the user may open one of its reports
  const reportModule = reportModuleFor(pathname);
  if (reportModule) return reportsOfModule(reportModule.module).some((r) => canAccessPath(access, r.path));
  if (!access.superAdmin && !routePermissionOk(access, pathname)) return false;
  // A page the user's roles hide (View switched off)
  if (pageDenied(access, pathname, "VIEW")) return false;
  const selfService = isSelfServicePath(pathname);
  if (selfService) {
    if (ON_BEHALF_ROUTES.includes(pathname) && hasModule(access, selfService)
        && hasPermission(access, `${selfService}:ADMIN`)) {
      return true;
    }
    return (
      access.employeeId != null &&
      (hasModule(access, selfService) || access.tenantModules.includes(selfService))
    );
  }
  const shared = SHARED_ROUTES.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1];
  if (shared && access.employeeId != null && access.tenantModules.includes(shared)) return true;
  const module = moduleForPath(pathname);
  if (module === null) return true;
  if (module === "PLATFORM") return access.superAdmin;
  if (module === "USERS") return hasPermission(access, "USERS:VIEW");
  return hasModule(access, module);
};
