import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useContext } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Activity,
  ArrowLeftRight,
  BadgeCheck,
  Gift,
  BadgePercent,
  Banknote,
  BarChart3,
  BellRing,
  History,
  FileUp,
  Rocket,
  KeyRound,
  Webhook,
  Tags,
  Ship,
  Container,
  Stamp,
  PackageSearch,
  TrendingUp,
  ScanText,
  BookMarked,
  BookOpen,
  BookmarkCheck,
  FileSpreadsheet,
  PiggyBank,
  Boxes,
  Briefcase,
  Building,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CalendarX,
  Car,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  ClipboardList,
  ClipboardPen,
  Clock,
  Coins,
  Contact,
  Copy,
  CreditCard,
  Database,
  FileCheck,
  FileText,
  Fingerprint,
  FolderOpen,
  FolderTree,
  Fuel,
  Gauge,
  HandCoins,
  Hand,
  Handshake,
  Landmark,
  Layers,
  LayoutDashboard,
  ListTodo,
  LifeBuoy,
  LogOut,
  MapPin,
  MessagesSquare,
  MailPlus,
  Network,
  NotebookText,
  Package,
  PackageCheck,
  PackageMinus,
  Percent,
  PieChart,
  Receipt,
  ReceiptText,
  Repeat,
  Route,
  Scale,
  ScanBarcode,
  ScrollText,
  Grid3x3,
  PackageOpen,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Target,
  Truck,
  Undo2,
  UserCheck,
  Blocks,
  Workflow,
  UserX,
  Settings,
  UserPlus,
  UserRound,
  Users,
  Radar,
  Smartphone,
  RefreshCw,
  Wallet,
  Warehouse,
  type LucideIcon,
  Sparkles,
  Calculator,
  CircleHelp,
  HeartPulse,
  Megaphone,
  GitBranch,
  PencilRuler,
  LayoutGrid,
  ListPlus,
  LayoutTemplate,
} from "lucide-react";
import { PayrollRegion, usePayrollRegion } from "../company/payrollRegion";
import { useStaffPayrolls } from "../company/staffPayrolls";
import { useIsPartner } from "../platform/partnersApi";
import { useSidebar } from "../context/SidebarContext";
import { AuthContext } from "../context/AuthContext";
import { AccessInfo, canAccessPath, hasPermission } from "../access/access";
import { isComingSoon } from "../access/comingSoon";
import { REPORTS, reportModuleFor } from "../pages/reports/center/reportCatalogue";
import "../styles/AppSidebar.css";
import { publicAsset } from "../utils/assets";
import { isRightToLeft, t, useLanguage } from "../i18n/i18n";

// Items are shown only when the user can reach their module (see access.ts) and,
// if set, holds `permission`. The backend enforces the same rules.
type SubItem = {
  name: string;
  path?: string;
  subItems?: { name: string; path: string; icon?: LucideIcon }[];
  permission?: string;
  // Only for companies on these payroll rules (company country); none = everyone
  regions?: PayrollRegion[];
  // ... and in any other company for people on this payroll, and HR when some of the staff are
  staffPayroll?: PayrollRegion;
  // Only for companies that are MyTrade partners (7.3.1)
  partnerOnly?: boolean;
  // The item's name for Gulf companies, when it differs
  gulfName?: string;
  // Shown before the item; consecutive items with the same section are grouped under one heading
  icon?: LucideIcon;
  section?: string;
};

type NavItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  subItems?: SubItem[];
  superAdminOnly?: boolean;
  // "A|B": any one of the permissions
  permission?: string;
};

/** The menu a user may see; the header search uses the same filter so it never offers a hidden page. */
export const filterNavItems = (items: NavItem[], access: AccessInfo, region: PayrollRegion = "IN", partner = false, staffPayrolls: PayrollRegion[] = []): NavItem[] => {
  // "A|B": any one of the permissions; demo-only pages (access/comingSoon.ts) never show
  const visible = (path?: string, permission?: string) =>
    !isComingSoon(path) &&
    (!path || canAccessPath(access, path)) && (!permission || permission.split("|").some((p) => hasPermission(access, p)));

  return items.flatMap((nav) => {
    if (nav.superAdminOnly && !access.superAdmin) return [];
    if (!nav.subItems) return visible(nav.path, nav.permission) ? [nav] : [];

    const subItems = nav.subItems.flatMap((sub) => {
      if (sub.regions && !sub.regions.includes(region) && !(sub.staffPayroll && staffPayrolls.includes(sub.staffPayroll))) return [];
      if (sub.partnerOnly && !partner) return [];
      if (region === "GCC" && sub.gulfName) sub = { ...sub, name: sub.gulfName };
      if (!sub.subItems) return visible(sub.path, sub.permission) ? [sub] : [];
      const nested = sub.subItems.filter((ss) => visible(ss.path, sub.permission));
      return nested.length ? [{ ...sub, subItems: nested }] : [];
    });
    return subItems.length ? [{ ...nav, subItems }] : [];
  });
};


/*
 * Menu order follows how the business works:
 *   master data → win customers (CRM) → sell → buy → hold stock → deliver → bill & collect / pay → people → reports → settings.
 * Inside each group, everyday work comes first in the order it happens; set-up pages come last.
 * Paths and permissions are unchanged; only the order, section headings and a few labels differ.
 */
export const navItems: NavItem[] = [
  {
    icon: <LayoutDashboard className="w-5 h-5" />,
    name: "Dashboard",
    subItems: [
      { name: "Command Center", path: "/", icon: LayoutDashboard },
      // Everything waiting for this person's decision (9.1.3 step 3)
      { name: "Approvals", path: "/approvals", permission: "SALES:APPROVE|PURCHASE:APPROVE|INVOICE:APPROVE|INVENTORY:APPROVE|ATTENDANCE:APPROVE", icon: ClipboardCheck },
      // Questions answered from the reports (7.2.3); each report checks the asker's own rights
      { name: "Ask MyTrade", path: "/ask", icon: Sparkles },
    ],
  },

  {
    icon: <Database className="w-5 h-5" />,
    name: "Common",
    subItems: [
      { name: "Common Dashboard", path: "/common_dashboard", icon: LayoutDashboard, section: "Overview" },
      // Master data every module uses (mytrade-common-service)
      { name: "Customers", path: "/customer-management", icon: Users, section: "Master data" },
      { name: "Vendors", path: "/common/vendors", icon: Store, section: "Master data" },
      { name: "Product Categories", path: "/common/categories", icon: FolderTree, section: "Master data" },
      { name: "Products", path: "/common/products", icon: Package, section: "Master data" },
      // Employees and departments are kept by the common service too (HRM permissions as before)
      { name: "Employees", path: "/employeeRecords", icon: Users, section: "People" },
      { name: "Departments", path: "/employeeDepartments", icon: Building2, section: "People" },
      { name: "Payment Terms", path: "/paymentTerms", icon: CalendarClock, section: "Terms & tax" },
      { name: "Tax Types", path: "/taxTypes", icon: Percent, section: "Terms & tax" },
      { name: "Tax Details", path: "/taxDetails", icon: FileText, section: "Terms & tax" },
    ],
  },

  {
    icon: <Users className="w-5 h-5" />,
    name: "CRM",
    subItems: [
      { name: "CRM Dashboard", path: "/crm_dashboard", icon: LayoutDashboard, section: "Overview" },
      { name: "My day", path: "/crm-phone", icon: Smartphone, section: "Pipeline" },
      { name: "Leads", path: "/leads", icon: Target, section: "Pipeline" },
      { name: "Deals", path: "/opportunities", icon: Handshake, section: "Pipeline" },
      { name: "Tenders", path: "/tenders", icon: FileSpreadsheet, section: "Pipeline" },
      { name: "Opportunities from operations", path: "/operations-opportunities", icon: Radar, section: "Pipeline" },
      { name: "Tasks", path: "/activities", icon: ListTodo, section: "Follow-up" },
      { name: "Interactions", path: "/communication-history", icon: MessagesSquare, section: "Follow-up" },
      { name: "Service tickets", path: "/tickets", icon: LifeBuoy, section: "Follow-up" },
      { name: "Knowledge base", path: "/knowledgeBase", icon: BookOpen, section: "Follow-up" },
      { name: "Maintenance contracts", path: "/amc-contracts", icon: LifeBuoy, section: "Follow-up" },
      { name: "Visits", path: "/crm-visits", icon: MapPin, section: "Follow-up" },
      { name: "Visit map", path: "/crm-visit-map", icon: Route, section: "Follow-up" },
      { name: "Key Contacts", path: "/contactPerson", icon: Contact, section: "Customers" },
      { name: "Segments", path: "/customer-segment", icon: PieChart, section: "Customers" },
      { name: "Campaigns", path: "/campaigns", icon: Megaphone, section: "Customers" },
      { name: "Duplicates", path: "/crm-duplicates", icon: Copy, section: "Customers" },
      { name: "Customer health", path: "/crm-customer-health", icon: HeartPulse, section: "Customers" },
      { name: "Consent & Opt-outs", path: "/consents", permission: "CRM:ADMIN|USERS:ADMIN", icon: Hand, section: "Customers" },
      { name: "CRM Reports", path: "/crm-reports", icon: BarChart3, section: "Insights" },
      { name: "My earnings", path: "/my-earnings", permission: "CRM:VIEW|SALES:VIEW|INVOICE:VIEW", icon: Wallet, section: "Insights" },
      { name: "Teams", path: "/crm-teams", icon: Network, section: "Set-up" },
      { name: "Territories", path: "/crm-territories", icon: MapPin, section: "Set-up" },
      { name: "Lead Assignment", path: "/crm-assignment", icon: UserCheck, section: "Set-up" },
      { name: "Workflow rules", path: "/workflowRules", icon: Workflow, section: "Set-up" },
      { name: "Message templates", path: "/templates", permission: "CRM:ADMIN|USERS:ADMIN", icon: MailPlus, section: "Set-up" },
      { name: "CRM Settings", path: "/crm-settings", icon: SlidersHorizontal, section: "Set-up" },
    ],
  },

  {
    icon: <ShoppingCart className="w-5 h-5" />,
    name: "Sales",
    subItems: [
      { name: "Sales Dashboard", path: "/sales-dashboard", icon: LayoutDashboard, section: "Overview" },
      { name: "Quotations", path: "/quotations", icon: FileText, section: "Selling" },
      { name: "Quote from a request", path: "/quote-from-request", permission: "SALES:CREATE", icon: Sparkles, section: "Selling" },
      { name: "Sales Orders", path: "/sales-orders", icon: ShoppingCart, section: "Selling" },
      { name: "Point of Sale", path: "/sales-pos", icon: Store, section: "Selling" },
      { name: "Van Sales", path: "/van-sales", icon: Truck, section: "Selling" },
      { name: "Van Collect", path: "/van-collect", permission: "SALES:CREATE", icon: Smartphone, section: "Selling" },
      { name: "Rep Mode", path: "/sales-rep", permission: "SALES:CREATE|INVOICE:CREATE", icon: Smartphone, section: "Selling" },
      { name: "Online Stores", path: "/sales-online-stores", icon: ShoppingBag, section: "Selling" },
      { name: "Price Lists", path: "/sales-price-lists", icon: Tags, section: "Selling" },
      { name: "Credit Limit", path: "/credit-limit", icon: Wallet, section: "Selling" },
      { name: "Return Requests", path: "/return-requests", icon: Undo2, section: "Returns" },
      { name: "Refunds", path: "/refunds", icon: HandCoins, section: "Returns" },
      { name: "Service Schedules", path: "/service-schedules", icon: CalendarClock, section: "After-sales service" },
      { name: "Service Reminders", path: "/service-schedule-notify", icon: BellRing, section: "After-sales service" },
      { name: "Sales Persons", path: "/sales-persons", icon: UserRound, section: "Team set-up" },
      { name: "Sales Channels", path: "/sales-channels", icon: Network, section: "Team set-up" },
      { name: "Sales Targets", path: "/sales-targets", icon: Target, section: "Team set-up" },
    ],
  },

  {
    icon: <ShoppingBag className="w-5 h-5" />,
    // Same name as the Purchase dashboard, so its page snapshot finds these pages
    name: "Purchase",
    subItems: [
      { name: "Purchase Dashboard", path: "/purchase_dashboard", icon: LayoutDashboard, section: "Overview" },
      { name: "Purchase Requisitions", path: "/purchase-service/requisitions", icon: ClipboardList, section: "Buying" },
      { name: "Requests for Quotation", path: "/purchase-service/rfqs", icon: Scale, section: "Buying" },
      { name: "Rate Contracts", path: "/purchase-service/rate-contracts", icon: ScrollText, section: "Buying" },
      { name: "Purchase Orders", path: "/purchase-service/orders", icon: ShoppingBag, section: "Buying" },
      { name: "Reorder Suggestions", path: "/purchase-service/reorder", icon: PackageSearch, section: "Buying" },
      { name: "Inbound Shipments", path: "/purchase-service/shipments", icon: Container, section: "Receiving" },
      { name: "Customs", path: "/purchase-service/customs", icon: Stamp, section: "Receiving" },
      { name: "Cargo Insurance", path: "/purchase-service/cargo-insurance", icon: ShieldCheck, section: "Receiving" },
      { name: "Goods Receipts (GRN)", path: "/purchase-service/goods-receipt-notes", icon: PackageCheck, section: "Receiving" },
      { name: "Receive Goods", path: "/purchase-service/receive", permission: "PURCHASE:CREATE", icon: Smartphone, section: "Receiving" },
      { name: "Purchase Returns", path: "/purchase-service/returns", icon: Undo2, section: "Receiving" },
      { name: "Landed Costs", path: "/purchase-service/landed-costs", icon: Ship, section: "Receiving" },
      { name: "Approval Limits", path: "/purchase-service/approval-limits", icon: ShieldCheck, section: "Set-up" },
      // PUR-1: who at each vendor may sign in to the vendor portal
      { name: "Vendor portal accounts", path: "/vendor-portal-accounts", icon: Store, section: "Set-up" },
    ],
  },

  {
    icon: <Boxes className="w-5 h-5" />,
    name: "Inventory",
    subItems: [
      { name: "Inventory Dashboard", path: "/inventory_dashboard", icon: LayoutDashboard, section: "Overview" },
      { name: "Stock on Hand", path: "/inventory", icon: Boxes, section: "Stock" },
      { name: "Stock Levels & Reorder", path: "/stock-level", icon: Gauge, section: "Stock" },
      { name: "Reservations", path: "/inventory-reservation", icon: BookmarkCheck, section: "Stock" },
      { name: "Demand Forecast", path: "/demand-forecast", icon: TrendingUp, section: "Stock" },
      { name: "Stock-out Forecast", path: "/stock-out-forecast", icon: CalendarX, section: "Stock" },
      { name: "Price Suggestions", path: "/price-suggestions", permission: "INVENTORY:APPROVE", icon: Tags, section: "Stock" },
      { name: "Stock Movements", path: "/stock-movement", icon: ArrowLeftRight, section: "Movements" },
      { name: "Stock Adjustments", path: "/stock-adjustment", icon: SlidersHorizontal, section: "Movements" },
      { name: "Stock Count", path: "/stock-count", icon: ClipboardCheck, section: "Movements" },
      { name: "Cycle Counts", path: "/cycle-counts", icon: ClipboardList, section: "Movements" },
      { name: "Site Store", path: "/site-moves", permission: "INVENTORY:CREATE", icon: Smartphone, section: "Movements" },
      { name: "Bins & Putaway", path: "/bins", icon: Grid3x3, section: "Movements" },
      { name: "Pick & Pack", path: "/pick-pack", icon: PackageOpen, section: "Movements" },
      { name: "Kits & Assembly", path: "/assembly", icon: PackageOpen, section: "Movements" },
      { name: "Consignment", path: "/consignment", icon: Handshake, section: "Movements" },
      { name: "Quality Inspection", path: "/quality-inspection", icon: ShieldCheck, section: "Quality & tracking" },
      { name: "Batches", path: "/batch", icon: Layers, section: "Quality & tracking" },
      { name: "Serial Numbers", path: "/serial-number", icon: ScanBarcode, section: "Quality & tracking" },
      { name: "Warehouses", path: "/warehouse", icon: Warehouse, section: "Set-up" },
    ],
  },

  {
    icon: <Truck className="w-5 h-5" />,
    name: "Delivery",
    subItems: [
      { name: "Delivery Dashboard", path: "/delivery_dashboard", icon: LayoutDashboard, section: "Overview" },
      // Order → pick (goods issue) → paperwork → ship → track
      { name: "Delivery Orders", path: "/deliveryOrder", icon: Truck, section: "Deliveries" },
      { name: "Goods Issue", path: "/goodsIssue", icon: PackageMinus, section: "Deliveries" },
      { name: "Delivery Notes", path: "/delivery-note", icon: NotebookText, section: "Deliveries" },
      { name: "Shipments", path: "/shipment", icon: PackageCheck, section: "Deliveries" },
      { name: "Delivery Status", path: "/deliveryStatus", icon: Activity, section: "Deliveries" },
      { name: "Live Tracking", path: "/vehicle-tracking", icon: Radar, section: "On the road" },
      { name: "Driver Mode", path: "/driver", permission: "DELIVERY:UPDATE", icon: Smartphone, section: "On the road" },
      { name: "Delivery Runs", path: "/delivery-runs", icon: Route, section: "Planning" },
      { name: "Schedule", path: "/schedule", icon: CalendarRange, section: "Planning" },
      { name: "Routes", path: "/route", icon: Route, section: "Planning" },
      { name: "Customer Addresses", path: "/customerAddress", icon: MapPin, section: "Planning" },
      { name: "Vehicles", path: "/vehicle", icon: Car, section: "Fleet set-up" },
      { name: "Fuel", path: "/fuel", icon: Fuel, section: "Fleet set-up" },
      { name: "Transporters", path: "/transporter", icon: Building2, section: "Fleet set-up" },
    ],
  },

  {
    icon: <CreditCard className="w-5 h-5" />,
    name: "Invoice",
    subItems: [
      { name: "Invoice Dashboard", path: "/invoice_dashboard", icon: LayoutDashboard, section: "Overview" },
      { name: "Invoices", path: "/invoices", icon: Receipt, section: "Receivables" },
      { name: "Recurring Invoices", path: "/recurringInvoices", icon: Repeat, section: "Receivables" },
      { name: "Payment Receipts", path: "/paymentReceipts", icon: ReceiptText, section: "Receivables" },
      { name: "Accounts Receivable", path: "/accountsReceivable", icon: HandCoins, section: "Receivables" },
      { name: "Collections", path: "/collections", icon: HandCoins, section: "Receivables" },
      { name: "Customer Credit", path: "/creditScore", permission: "INVOICE:APPROVE", icon: Gauge, section: "Receivables" },
      { name: "Export Evidence", path: "/exportEvidence", icon: FileCheck, section: "Receivables" },
      { name: "Sales Commission", path: "/salesCommission", icon: BadgePercent, section: "Receivables" },
      { name: "Marketplace Payouts", path: "/marketplacePayouts", icon: Wallet, section: "Receivables" },
      { name: "Purchase Invoices", path: "/purchaseInvoices", icon: FileText, section: "Payables" },
      { name: "Read a Vendor Bill", path: "/billReader", icon: ScanText, section: "Payables" },
      { name: "Bills from group companies", path: "/group-bills", icon: Network, section: "Payables" },
      { name: "Vendor Payments", path: "/vendorPayments", icon: Banknote, section: "Payables" },
      { name: "Accounts Payable", path: "/accountsPayable", icon: Wallet, section: "Payables" },
      { name: "Bank & Cash", path: "/bankAccounts", icon: PiggyBank, section: "Banking" },
      { name: "Cash Position", path: "/cashPosition", icon: Wallet, section: "Banking" },
      { name: "Cheques", path: "/cheques", icon: Coins, section: "Banking" },
      { name: "Online Payments", path: "/onlinePayments", icon: CreditCard, section: "Banking" },
      { name: "Cash Flow Forecast", path: "/cashFlowForecast", icon: TrendingUp, section: "Banking" },
      { name: "Bank Applications", path: "/bankApplications", icon: Landmark, section: "Banking" },
      { name: "Letters of Credit", path: "/lettersOfCredit", icon: ScrollText, section: "Banking" },
        { name: "Bank Guarantees", path: "/bank-guarantees", icon: ScrollText, section: "Banking" },
      { name: "Invoice Finance", path: "/invoiceFinance", icon: HandCoins, section: "Banking" },
      { name: "Journal Entries", path: "/journalEntries", icon: BookOpen, section: "Accounting" },
      { name: "General Ledger", path: "/generalLedger", icon: BookMarked, section: "Accounting" },
      { name: "Financial Statements", path: "/financialStatements", icon: FileSpreadsheet, section: "Accounting" },
      { name: "Month Close", path: "/monthClose", permission: "INVOICE:APPROVE", icon: CalendarCheck, section: "Accounting" },
      { name: "Government filings", path: "/government-filings", permission: "INVOICE:VIEW|HRM:APPROVE", icon: Landmark, section: "Accounting" },
      { name: "Management Pack", path: "/managementPack", permission: "INVOICE:APPROVE", icon: PieChart, section: "Accounting" },
      { name: "Audit Pack", path: "/auditPack", permission: "INVOICE:APPROVE", icon: FileSpreadsheet, section: "Accounting" },
      { name: "Consolidation", path: "/consolidation", permission: "INVOICE:APPROVE", icon: Network, section: "Accounting" },
      { name: "Fixed Assets", path: "/fixedAssets", icon: Building2, section: "Accounting" },
      { name: "Projects", path: "/projects", icon: FolderTree, section: "Accounting" },
      { name: "Budgets", path: "/budgets", icon: Target, section: "Accounting" },
      { name: "Expense / Revenue", path: "/expenseRevenue", icon: Scale, section: "Accounting" },
      { name: "Expense Claims", path: "/expenseClaims", icon: Receipt, section: "Accounting" },
      { name: "Tax Records", path: "/taxRecords", icon: Percent, section: "Accounting" },
      { name: "TDS on payments", path: "/tds", icon: Percent, section: "Accounting", regions: ["IN"] },
      { name: "TCS on sales", path: "/tcs", icon: Percent, section: "Accounting", regions: ["IN"] },
      { name: "Corporate Tax (UAE)", path: "/corporateTax", icon: Landmark, section: "Accounting" },
      { name: "Chart of Accounts", path: "/generalAccounts", icon: Landmark, section: "Set-up" },
      { name: "Posting Accounts", path: "/postingAccounts", icon: BookmarkCheck, section: "Set-up" },
      { name: "Exchange Rates", path: "/exchangeRates", icon: Coins, section: "Set-up" },
      { name: "Cost Centres", path: "/costCentres", icon: Network, section: "Set-up" },
          { name: "ZATCA e-invoicing", path: "/zatca", icon: ShieldCheck, section: "Set-up" },
      { name: "UAE e-invoicing", path: "/uae-einvoicing", icon: ShieldCheck, section: "Set-up" },
      { name: "E-way bills", path: "/eway-bills", icon: Truck, section: "Set-up", regions: ["IN"] },
      { name: "India e-invoicing", path: "/india-einvoicing", icon: ShieldCheck, section: "Set-up", regions: ["IN"] },
    ],
  },

  {
    icon: <Briefcase className="w-5 h-5" />,
    name: "HRMS",
    subItems: [
      { name: "HRMS Dashboard", path: "/payroll_dashboard", permission: "HRM:APPROVE", icon: LayoutDashboard, section: "Overview" },
      // Everyone's pay and HR records need HRM:APPROVE (HR, managers): the payroll service refuses them to plain
      // HRM:VIEW. Payslips, IT Declaration and Exit Management stay: they show the user's own records.
      { name: "Documents", path: "/employeeDocuments", permission: "HRM:APPROVE", icon: FolderOpen, section: "People" },
      { name: "Expiring Documents", path: "/expiring-documents", permission: "HRM:APPROVE", icon: CalendarClock, section: "People" },
      { name: "Company Policies", path: "/company-policies", icon: BookOpen, section: "People" },
      // Pay components → structures → salaries → declarations → run → payslips
      { name: "Compensation", path: "/employeeCompensation", permission: "HRM:APPROVE", icon: Coins, section: "Payroll" },
      { name: "Salary Structure", path: "/salaryStructure", permission: "HRM:APPROVE", icon: Layers, section: "Payroll" },
      { name: "Salary", path: "/employeeSalary", permission: "HRM:APPROVE", icon: Banknote, section: "Payroll" },
      { name: "IT Declaration", path: "/it-declaration", icon: FileCheck, section: "Payroll", regions: ["IN"], staffPayroll: "IN" },
      { name: "Payroll Engine", path: "/payrollEngine", permission: "HRM:APPROVE", icon: Settings2, section: "Payroll" },
      { name: "Loans & Advances", path: "/employeeLoans", permission: "HRM:APPROVE", icon: HandCoins, section: "Payroll" },
      { name: "Payslips", path: "/employeePayslips", icon: Receipt, section: "Payroll" },
      { name: "My Salary", path: "/mySalary", icon: Wallet, section: "Payroll" },
      { name: "My Expenses", path: "/myExpenses", icon: Receipt, section: "Payroll" },
      { name: "Tax Tracker", gulfName: "Pay Tracker", path: "/taxTracker", permission: "HRM:APPROVE", icon: Calculator, section: "Payroll" },
      { name: "Statements", path: "/payrollStatements", permission: "HRM:APPROVE", icon: FileSpreadsheet, section: "Payroll" },
      { name: "Statutory Compliances", path: "/statutoryCompliances", permission: "HRM:APPROVE", icon: ShieldCheck, section: "Payroll", regions: ["IN"], staffPayroll: "IN" },
      { name: "Gulf Pay Files", path: "/gulfPayFiles", permission: "HRM:APPROVE", icon: FileSpreadsheet, section: "Payroll", regions: ["GCC"] },
      {
        name: "Payroll Reports",
        icon: BarChart3,
        section: "Payroll",
        permission: "HRM:APPROVE",
        subItems: [
          { name: "Payroll Summary", path: "/payrollSummary", icon: PieChart },
          { name: "Department Summary", path: "/departmentSummary", icon: Building },
          { name: "Department Salary", path: "/departmentSalary", icon: Building2 },
          { name: "Gratuity Provision", path: "/gratuityProvision", icon: PiggyBank },
        ],
      },
      { name: "Exit Management", path: "/exit-management", icon: LogOut, section: "Exits" },
      { name: "Exit Approvals", path: "/exitApprovals", permission: "HRM:APPROVE", icon: UserCheck, section: "Exits" },
      { name: "Full & Final", path: "/fullAndFinal", permission: "HRM:APPROVE", icon: Banknote, section: "Exits" },
    ],
  },

  {
    icon: <Calendar className="w-5 h-5" />,
    name: "Attendance",
    subItems: [
      { name: "Attendance Dashboard", path: "/attendance_dashboard", permission: "ATTENDANCE:APPROVE", icon: LayoutDashboard, section: "Overview" },
      // What every employee uses, then managers, then HR set-up
      { name: "My Attendance", path: "/att_selfService", icon: UserRound, section: "My attendance" },
      { name: "Attendance Punch", path: "/att_punch", icon: Fingerprint, section: "My attendance" },
      { name: "Leave Requests", path: "/att_leaveRequest", icon: CalendarX, section: "My attendance" },
      { name: "Attendance Regularization", path: "/att_timesheetManagement", icon: ClipboardPen, section: "My attendance" },
      { name: "On-Duty Requests", path: "/att_requests", icon: Briefcase, section: "My attendance" },
      { name: "Holiday Calendar", path: "/att_holidayCalendar", icon: CalendarDays, section: "My attendance" },

      { name: "Manager Leave Dashboard", path: "/att_leaveManagerDashboard", permission: "ATTENDANCE:APPROVE", icon: LayoutDashboard, section: "Approvals" },
      { name: "Leave Approvals", path: "/att_attendanceApproval", permission: "ATTENDANCE:APPROVE", icon: CalendarCheck, section: "Approvals" },
      { name: "Regularization Approvals", path: "/att_regularizationApproval", permission: "ATTENDANCE:APPROVE", icon: ClipboardCheck, section: "Approvals" },
      { name: "On-Duty Approvals", path: "/att_onDutyApproval", permission: "ATTENDANCE:APPROVE", icon: BadgeCheck, section: "Approvals" },
      { name: "Comp-Off Approvals", path: "/att_compOffApproval", permission: "ATTENDANCE:APPROVE", icon: Gift, section: "Approvals" },
      { name: "Offline Punches", path: "/att_offlinePunches", permission: "ATTENDANCE:APPROVE", icon: Fingerprint, section: "Approvals" },

      { name: "Attendance Tracking", path: "/att_attendanceTracking", permission: "ATTENDANCE:APPROVE", icon: Activity, section: "Team" },
      { name: "Shift Roster & Schedule", path: "/att_shiftSchedule", permission: "ATTENDANCE:ADMIN", icon: CalendarClock, section: "Team" },
      { name: "Attendance Reports", path: "/att_reports", permission: "ATTENDANCE:APPROVE", icon: BarChart3, section: "Team" },

      { name: "Shift Master", path: "/att_shift", permission: "ATTENDANCE:ADMIN", icon: Clock, section: "Set-up" },
      { name: "Attendance Policy", path: "/att_attendancePolicy", permission: "ATTENDANCE:ADMIN", icon: ScrollText, section: "Set-up" },
      { name: "Leave Policy Master", path: "/att_leavePolicy", permission: "ATTENDANCE:ADMIN", icon: BookOpen, section: "Set-up" },
      { name: "Leave Types", path: "/att_leaveType", permission: "ATTENDANCE:ADMIN", icon: BookOpen, section: "Set-up" },
      { name: "Leave Year & Comp Off", path: "/att_leaveYear", permission: "ATTENDANCE:APPROVE", icon: CalendarCheck, section: "Set-up" },
      { name: "Month Close", path: "/att_monthLock", permission: "ATTENDANCE:APPROVE", icon: CalendarCheck, section: "Set-up" },
    ],
  },

  {
    icon: <BarChart3 className="w-5 h-5" />,
    name: "Reports",
    subItems: [
      { name: "Reports Dashboard", path: "/reports_dashboard", icon: LayoutDashboard },
      // All reports (with search), then one page per module in flow order; each module page lists that module's
      // reports, the older module report pages included (CRM, payroll and attendance reports are also in their menus).
      // A module shows only when the user can open one of its reports (canAccessPath, access.ts).
      { name: "All reports", path: "/reports", icon: LayoutDashboard },
      { name: "Sales", path: "/reports/sales", icon: ShoppingCart },
      { name: "Purchase", path: "/reports/purchase", icon: ClipboardList },
      { name: "Inventory", path: "/reports/inventory", icon: Boxes },
      { name: "Delivery", path: "/reports/delivery", icon: Truck },
      { name: "Finance", path: "/reports/finance", icon: Landmark },
      { name: "HR & Payroll", path: "/reports/hr", icon: Users },
      // COM-5 (7.1.8): own reports and dashboards on what the person can open
      { name: "Report builder", path: "/report-builder", icon: PencilRuler },
      { name: "My dashboards", path: "/custom-dashboards", icon: LayoutGrid },
    ],
  },

  {
    icon: <Settings className="w-5 h-5" />,
    name: "Settings",
    subItems: [
      { name: "Settings Dashboard", path: "/settings_dashboard", permission: "USERS:ADMIN", icon: LayoutDashboard, section: "Overview" },
      { name: "My Profile", path: "/profile", icon: UserRound, section: "Account" },
      { name: "MyTrade support", path: "/support-requests", icon: LifeBuoy, section: "Account" },
      { name: "Users", path: "/role_config", icon: UserPlus, section: "Users & roles" },
      { name: "Roles & Permissions", path: "/rolesPermissions", icon: ShieldCheck, section: "Users & roles" },
      { name: "Getting started", path: "/getting-started", permission: "USERS:ADMIN", icon: Rocket, section: "Company" },
      { name: "Go-live check", path: "/go-live-check", permission: "USERS:ADMIN", icon: ClipboardCheck, section: "Company" },
      { name: "Sync", path: "/sync", permission: "USERS:ADMIN|INVENTORY:CREATE|PURCHASE:CREATE|SALES:CREATE", icon: RefreshCw, section: "Company" },
      { name: "Company Settings", path: "/company-settings", permission: "USERS:ADMIN", icon: Building, section: "Company" },
  { name: "Document Templates", path: "/document-templates", permission: "USERS:ADMIN", icon: LayoutTemplate, section: "Company" },
      { name: "Branches", path: "/branches", permission: "USERS:ADMIN", icon: GitBranch, section: "Company" },
      { name: "Notification Settings", path: "/notification-settings", permission: "USERS:ADMIN", icon: BellRing, section: "Company" },
      { name: "Audit Log", path: "/audit-log", permission: "USERS:ADMIN", icon: History, section: "Company" },
      { name: "Data location", path: "/data-location", permission: "USERS:ADMIN", icon: MapPin, section: "Company" },
      { name: "Adoption", path: "/adoption", permission: "USERS:ADMIN", icon: Gauge, section: "Company" },
      { name: "My customers", path: "/my-customers", permission: "USERS:ADMIN", icon: Network, section: "Company", partnerOnly: true },
      { name: "Support access", path: "/support-access", icon: UserCheck, section: "Company", partnerOnly: true },
      { name: "My add-ons", path: "/my-add-ons", permission: "USERS:ADMIN", icon: Blocks, section: "Company", partnerOnly: true },
  { name: "Risk & fraud", path: "/risk-findings", permission: "USERS:ADMIN", icon: History, section: "Company" },
      { name: "Smart checks", path: "/smart-checks", permission: "USERS:ADMIN", icon: UserCheck, section: "Company" },
      { name: "Rules that shorten steps", path: "/short-paths", permission: "USERS:ADMIN", icon: UserCheck, section: "Company" },
      { name: "Privacy requests", path: "/privacy-requests", permission: "USERS:ADMIN", icon: UserX, section: "Company" },
      { name: "Compliance updates", path: "/compliance-updates", permission: "USERS:ADMIN|INVOICE:APPROVE|HRM:APPROVE", icon: ScrollText, section: "Company" },
      { name: "System health", path: "/system-health", permission: "USERS:ADMIN", icon: HeartPulse, section: "Company" },
      { name: "API keys", path: "/api-keys", permission: "USERS:ADMIN", icon: KeyRound, section: "Company" },
      { name: "Webhooks", path: "/webhooks", permission: "USERS:ADMIN", icon: Webhook, section: "Company" },
      { name: "Add-ons", path: "/add-ons", permission: "USERS:ADMIN", icon: Blocks, section: "Company" },
      { name: "Custom fields", path: "/customFields", permission: "USERS:ADMIN", icon: ListPlus, section: "Company" },
      { name: "Customer Portal", path: "/portal-accounts", permission: "USERS:VIEW", icon: Store, section: "Company" },
      // Moving a company's HR, payroll and leave data in (tenant data migration): HR admins only
      { name: "Data Import", path: "/data-import", permission: "PRODUCT_CATALOGUE:CREATE|CRM:CREATE|INVENTORY:CREATE|INVOICE:CREATE|INVOICE:ADMIN|INVOICE:EXPORT|HRM:ADMIN", icon: FileUp, section: "Company" },
      // Super Admins only: /platform pages are PLATFORM routes in access.ts, so nobody else sees this
      { name: "Tenants & Modules", path: "/platform/tenants", icon: Building2, section: "Platform" },
      { name: "Plans", path: "/platform/plans", icon: CreditCard, section: "Platform" },
      { name: "Monitoring", path: "/platform/monitoring", icon: Activity, section: "Platform" },
      { name: "Adoption", path: "/platform/adoption", icon: Gauge, section: "Platform" },
      { name: "Company Groups", path: "/platform/groups", icon: Network, section: "Platform" },
      { name: "Partners", path: "/platform/partners", icon: Network, section: "Platform" },
      { name: "Support requests", path: "/platform/support-requests", icon: LifeBuoy, section: "Platform" },
    ],
  },

  {
    // User manual, business flows and help for every page (8.1); last in the menu. F1 opens the current page's help
    icon: <CircleHelp className="w-5 h-5" />,
    name: "Help",
    path: "/help",
  },
];

// CRM detail pages and briefs use a shared route (`/crm-view/:requestFrom/:id`). Keep the
// corresponding CRM module selected and expanded while viewing one of them.
const crmDetailNavPaths: Record<string, string> = {
  segments: "/customer-segment",
  contacts: "/contactPerson",
  leads: "/leads",
  tasks: "/activities",
  customers: "/customer-management",
  opportunities: "/opportunities",
  deals: "/opportunities",
};

const getInitials = (fullName: string): string => {
  if (!fullName) return "U";
  const names = fullName.trim().split(" ");
  if (names.length === 1) return names[0].charAt(0).toUpperCase();
  return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
};

const generateInitialsImage = (fullName: string, size: number = 40): string => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#06b6d4";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `bold ${size * 0.4}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const initials = getInitials(fullName);
  ctx.fillText(initials, size / 2, size / 2);

  return canvas.toDataURL("image/png");
};

const AppSidebar: React.FC = () => {
  const {
    isExpanded,
    isMobileOpen,
    sidebarWidth,
    setSidebarWidth,
    isResizing,
    setIsResizing,
    toggleSidebar,
    expandSidebar,
    toggleMobileSidebar,
  } = useSidebar();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, access, loading: authLoading, profileImage: sharedProfileImage, hasProfileImage } = useContext(AuthContext);
  const payrollRegion = usePayrollRegion();
  const partner = useIsPartner();
  const staffPayrolls = useStaffPayrolls();
  const visibleNavItems = useMemo(() => filterNavItems(navItems, access, payrollRegion, partner, staffPayrolls), [access, payrollRegion, partner, staffPayrolls]);
  // Names are translated as they are drawn; Arabic also puts the sidebar on the right
  useLanguage();
  const rightToLeft = isRightToLeft();
  const isSidebarManuallyToggledRef = useRef(false);

  const [openSubSubmenu, setOpenSubSubmenu] = useState<string | null>(null);
  const [selectedModuleIndex, setSelectedModuleIndex] = useState(0);
  const [railTooltip, setRailTooltip] = useState<{ name: string; top: number; left: number } | null>(null);

  // FIX (#3): default role must carry no special privileges. "Admin" previously
  // meant every user was briefly treated as an admin while the real role loaded,
  // which could flash role-gated nav items (Exit Approvals, Configurations,
  // Attendance policy screens, etc.) before permissions were actually known.
  // Name, role and photo come from the session (AuthContext fetches the photo once for every screen)
  const userName = user?.fullName || "User";
  const userRole = user?.role || "";
  const loadingProfile = authLoading;
  const profileImage = useMemo(
    () => (hasProfileImage ? sharedProfileImage : generateInitialsImage(userName)),
    [hasProfileImage, sharedProfileImage, userName]
  );

  const isActive = useCallback(
    (path: string) => {
      // Reports: All reports only on its own page; a module (Reports → Sales, …) on its page and its Report Center reports
      if (path === "/reports") return location.pathname === path;
      const reportModule = reportModuleFor(path);
      if (reportModule) {
        return location.pathname === path || REPORTS.some((r) => r.module === reportModule.module && r.path.startsWith("/reports/")
          && (location.pathname === r.path || location.pathname.startsWith(`${r.path}/`)));
      }
      if (location.pathname === path || location.pathname.startsWith(`${path}/`)) {
        return true;
      }

      // The customer create / edit pages belong to the Customers list
      if (path === "/customer-management" && location.pathname.startsWith("/customers/")) {
        return true;
      }

      const detailMatch = location.pathname.match(/^\/crm-(?:view|brief)\/([^/]+)\/[^/]+$/);
      return detailMatch ? crmDetailNavPaths[detailMatch[1]] === path : false;
    },
    [location.pathname]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsResizing(true);
    },
    [setIsResizing]
  );

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      // Measured from the sidebar's edge of the window (the right one in Arabic)
      const fromEdge = isRightToLeft() ? window.innerWidth - e.clientX : e.clientX;
      const newWidth = Math.max(220, Math.min(300, fromEdge));
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing, setSidebarWidth, setIsResizing]);

  useEffect(() => {
    let submenuMatched = false;
    visibleNavItems.forEach((nav, index) => {
      if (nav.subItems) {
        nav.subItems.forEach((subItem, subIndex) => {
          // Check level 2 items
          if (subItem.path && isActive(subItem.path)) {
            setSelectedModuleIndex(index);
            // Close sub-submenus if we match a level 2 item
            setOpenSubSubmenu(null);
            submenuMatched = true;
          }
          // Check level 3 items (nested sub-menus)
          if (subItem.subItems) {
            subItem.subItems.forEach((ssItem) => {
              if (ssItem.path && isActive(ssItem.path)) {
                setSelectedModuleIndex(index);
                setOpenSubSubmenu(`${index}-${subIndex}`);
                submenuMatched = true;
              }
            });
          }
        });
      }
    });
    if (!submenuMatched) {
      setOpenSubSubmenu(null);
      const directRouteIndex = visibleNavItems.findIndex((nav) => nav.path && isActive(nav.path));
      if (directRouteIndex >= 0) setSelectedModuleIndex(directRouteIndex);
    }
  }, [location.pathname, isActive, visibleNavItems]);

  // Items are already filtered by access
  const getFirstVisibleSubmenuPath = (nav: NavItem): string | undefined => {
    const firstVisibleItem = nav.subItems?.[0];
    return firstVisibleItem?.path || firstVisibleItem?.subItems?.[0]?.path;
  };

  const selectFirstSubmenu = (nav: NavItem) => {
    const firstPath = getFirstVisibleSubmenuPath(nav);
    if (firstPath && !isActive(firstPath)) {
      navigate(firstPath);
    }
  };

  const handleSubSubmenuToggle = (key: string, e: React.MouseEvent) => {
    e.preventDefault();
    setOpenSubSubmenu(prev => prev === key ? null : key);
  };

  const handleRailNavigation = (nav: NavItem, index: number) => {
    setSelectedModuleIndex(index);
    setRailTooltip(null);
    if (nav.path) {
      navigate(nav.path);
      return;
    }
    if (window.innerWidth < 1024 && !isMobileOpen) {
      toggleMobileSidebar();
    } else if (!isExpanded) {
      expandSidebar();
    }
    setOpenSubSubmenu(null);
    selectFirstSubmenu(nav);
  };

  const handlePanelToggle = () => {
    isSidebarManuallyToggledRef.current = true;
    // On small screens `isExpanded` is deliberately forced off by the sidebar
    // context, so the trigger must control the drawer state instead.
    if (window.innerWidth < 1024) {
      toggleMobileSidebar();
      return;
    }
    toggleSidebar();
  };

  // The group holding the page on screen ("Payroll Reports" while on Department Summary), or null
  const activeGroupKey = (): string | null => {
    for (const [index, nav] of visibleNavItems.entries()) {
      for (const [subIndex, sub] of (nav.subItems ?? []).entries()) {
        if (sub.subItems?.some((ss) => ss.path && isActive(ss.path))) return `${index}-${subIndex}`;
      }
    }
    return null;
  };

  const handleSidebarMouseLeave = () => {
    if (window.innerWidth >= 1024 && isExpanded && !isResizing && !isSidebarManuallyToggledRef.current) {
      // Close the groups opened while browsing, but keep the current page's group open for when the sidebar
      // opens again (clearing it left "Payroll Reports" highlighted but closed)
      setOpenSubSubmenu(activeGroupKey());
      setRailTooltip(null);
      toggleSidebar();
    }
  };

  const handleSidebarMouseEnter = () => {
    if (window.innerWidth >= 1024 && !isExpanded && !isMobileOpen && !isResizing && !isSidebarManuallyToggledRef.current) {
      expandSidebar();
    }
  };

  const handleRailTooltip = (nav: NavItem, event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    // Beside the rail, towards the page (rtl.css shifts it by its own width in Arabic)
    setRailTooltip({ name: t(nav.name), top: rect.top + rect.height / 2, left: isRightToLeft() ? rect.left - 12 : rect.right + 12 });
  };

  const closeMobileDrawer = () => {
    if (isMobileOpen) toggleMobileSidebar();
  };

  const renderLink = (name: string, path: string | undefined, icon: React.ReactNode, nested = false) => {
    const active = !!path && isActive(path);
    return (
      <Link
        key={name}
        to={path || "#"}
        onClick={closeMobileDrawer}
        aria-current={active ? "page" : undefined}
        className={`app-nav__link${nested ? " app-nav__link--nested" : ""}${active ? " is-active" : ""}`}
      >
        {icon && <span className="app-nav__icon" aria-hidden="true">{icon}</span>}
        <span className="app-nav__label">{t(name)}</span>
      </Link>
    );
  };

  // The panel shows the module picked in the rail: a header, then its pages grouped by section
  const renderModulePanel = (nav: NavItem, index: number) => {
    const subItems = nav.subItems ?? [];
    const pageCount = subItems.length
      ? subItems.reduce((count, sub) => count + (sub.subItems?.length ?? 1), 0)
      : 1;

    return (
      <div key={nav.name} className="app-nav">
        <div className="app-nav__header">
          <span className="app-nav__header-icon" aria-hidden="true">{nav.icon}</span>
          <div className="app-nav__header-text">
            <span className="app-nav__title">{t(nav.name)}</span>
            <span className="app-nav__meta">{pageCount === 1 ? t("1 page") : t("{count} pages", { count: pageCount })}</span>
          </div>
        </div>

        <div className="app-nav__list">
          {!nav.subItems && renderLink(nav.name, nav.path, nav.icon)}

          {subItems.map((sub, subIndex) => {
            const SubIcon = sub.icon;
            const heading = sub.section && sub.section !== subItems[subIndex - 1]?.section ? sub.section : null;

            let entry: React.ReactNode;
            if (sub.subItems?.length) {
              const groupKey = `${index}-${subIndex}`;
              const open = openSubSubmenu === groupKey;
              const childActive = sub.subItems.some((ss) => isActive(ss.path));
              entry = (
                <div className="app-nav__group">
                  <button
                    type="button"
                    onClick={(e) => handleSubSubmenuToggle(groupKey, e)}
                    aria-expanded={open}
                    className={`app-nav__link app-nav__toggle${childActive ? " has-active" : ""}`}
                  >
                    {SubIcon && <span className="app-nav__icon" aria-hidden="true"><SubIcon /></span>}
                    <span className="app-nav__label">{t(sub.name)}</span>
                    <ChevronDown className={`app-nav__chevron${open ? " is-open" : ""}`} aria-hidden="true" />
                  </button>
                  <div className={`app-nav__children${open ? " is-open" : ""}`}>
                    <div className="app-nav__children-inner">
                      {sub.subItems.map((ss) => {
                        const ChildIcon = ss.icon;
                        return renderLink(ss.name, ss.path, ChildIcon ? <ChildIcon /> : null, true);
                      })}
                    </div>
                  </div>
                </div>
              );
            } else {
              entry = renderLink(sub.name, sub.path, SubIcon ? <SubIcon /> : null);
            }

            return (
              <Fragment key={sub.name}>
                {heading && <p className="app-nav__section">{t(heading)}</p>}
                {entry}
              </Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile Overlay Handled by Backdrop.tsx */}

      <aside
        style={{
          width: isExpanded || isMobileOpen ? `${sidebarWidth}px` : "60px",
        }}
        className={`
          app-sidebar ${isExpanded || isMobileOpen ? "app-sidebar--expanded" : "app-sidebar--collapsed"} fixed top-0 left-0 h-screen bg-white border-r border-gray-200
          shadow-lg z-[50] flex flex-col
          ${isResizing ? "transition-none select-none" : "transition-all duration-300 ease-in-out"}
          ${isMobileOpen ? "translate-x-0" : rightToLeft ? "translate-x-full" : "-translate-x-full"}
          lg:translate-x-0
        `}
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
      >
        <button
          type="button"
          className="app-sidebar__collapse"
          onClick={handlePanelToggle}
          aria-label={t(isExpanded || isMobileOpen ? "Collapse sidebar" : "Expand sidebar")}
          title={t(isExpanded || isMobileOpen ? "Collapse sidebar" : "Expand sidebar")}
        >
          {/* Points the way the panel moves: towards the sidebar's edge to collapse */}
          {(isExpanded || isMobileOpen) !== rightToLeft ? <ChevronsLeft size={17} /> : <ChevronsRight size={17} />}
        </button>
        <nav className="app-sidebar__rail" aria-label={t("Primary modules")}>
          <Link to="/" className="app-sidebar__rail-brand" aria-label="Go to dashboard">
            <img src={publicAsset("images/logo/logo-icon.png")} alt="" width={30} height={30} />
          </Link>
          <div className="app-sidebar__rail-items">
            {visibleNavItems.map((nav, index) => {
              const active = selectedModuleIndex === index;
              return (
                <button
                  key={nav.name}
                  type="button"
                  className={`app-sidebar__rail-button${active ? " is-active" : ""}`}
                  onClick={() => handleRailNavigation(nav, index)}
                  onMouseEnter={(event) => handleRailTooltip(nav, event)}
                  onMouseLeave={() => setRailTooltip(null)}
                  aria-label={t(nav.name)}
                >
                  {nav.icon}
                </button>
              );
            })}
          </div>
        </nav>
        {/* Logo */}
        <div className="app-sidebar__brand flex items-center h-16 px-4 border-b border-gray-200">
          <Link to="/" className="app-sidebar__brand-link flex items-center" aria-label="Go to dashboard">
            {isExpanded || isMobileOpen ? (
              <>
                <img src={publicAsset("images/logo/logo.png")} alt="Logo" width={120} height={32} />
              </>
            ) : (
              <img
                src={publicAsset("images/logo/logo-icon.png")}
                alt="Logo"
                width={32}
                height={32}
                className="mx-auto"
              />
            )}
          </Link>
        </div>

        {/* Navigation */}
        <nav className="app-sidebar__navigation flex-1 overflow-y-auto" aria-label={t("Module pages")}>
          {visibleNavItems[selectedModuleIndex] && renderModulePanel(visibleNavItems[selectedModuleIndex], selectedModuleIndex)}
        </nav>

        {/* User Profile */}
        <div className="app-sidebar__profile p-3 mt-auto border-t border-gray-200">
          <Link
            to="/profile"
            className={`
              flex items-center rounded-lg transition-all duration-200
              ${isExpanded || isMobileOpen ? "gap-3 px-3 py-2 hover:bg-gray-50" : "justify-center"}
            `}
          >
            {loadingProfile ? (
              <div className="w-8 h-8 rounded-full bg-gray-200 animate-pulse" />
            ) : profileImage ? (
              <img src={profileImage} alt={userName} className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-cyan-100 flex items-center justify-center">
                <span className="text-sm font-medium text-cyan-600">
                  {getInitials(userName)}
                </span>
              </div>
            )}

            {(isExpanded || isMobileOpen) && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {loadingProfile ? t("Loading...") : userName}
                </p>
                <p className="text-xs text-gray-500 truncate">{userRole || "—"}</p>
              </div>
            )}
          </Link>
        </div>
        {/* Resizer Handle */}
        {(isExpanded || isMobileOpen) && (
          <div
            onMouseDown={handleMouseDown}
            className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-cyan-500/30 active:bg-cyan-500 transition-colors z-30 group flex items-center justify-center"
          >
            <div className="w-0.5 h-8 bg-gray-200 group-hover:bg-cyan-500 rounded transition-colors" />
          </div>
        )}
      </aside>

      {railTooltip && (
        <div className="app-sidebar__rail-tooltip" style={{ top: railTooltip.top, left: railTooltip.left }} role="tooltip">
          {railTooltip.name}
        </div>
      )}
    </>
  );
};

export default AppSidebar;
