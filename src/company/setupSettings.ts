import { canAccessPath, type AccessInfo } from "../access/access";

/**
 * The settings the setup assistant may suggest (platform.setup-assistant): real pages only. title is the menu's name (shown
 * translated); what goes to the AI and is never shown, so it is in English only. The five steps of Getting started aren't
 * here: every company does those.
 */
export interface SetupSetting { route: string; title: string; what: string }

const SETTINGS: SetupSetting[] = [
  // Company
  { route: "/branches", title: "Branches", what: "The company's branches, each with its own address, contact and commercial registration; warehouses and users are given their branch. For companies working from more than one place." },
  { route: "/rolesPermissions", title: "Roles & Permissions", what: "What each role may do in each module: view, create, update, delete, approve, export. For companies where people do separate jobs." },
  { route: "/document-templates", title: "Document Templates", what: "The company's letterhead for quotations, invoices, purchase orders and delivery notes: background, header, footer, watermark." },
  { route: "/notification-settings", title: "Notification Settings", what: "Which channels carry alerts (bell, email, SMS, WhatsApp, Slack, Teams), and automatic payment reminders to customers." },
  { route: "/customFields", title: "Custom fields", what: "The company's own fields on customers, products, quotations, orders, invoices and projects, for facts there is no field for yet." },
  { route: "/api-keys", title: "API keys", what: "Keys that let a web shop, Shopify or Power BI read and write the company's data." },
  { route: "/smart-checks", title: "Smart checks", what: "Checks that point at what is worth a second look before confirming, closing or approving; all off until switched on." },
  { route: "/short-paths", title: "Rules that shorten steps", what: "Every rule that takes a step off a flow, whether it is on, on trial or off, what it did and what waits to be looked at." },
  // Money
  { route: "/paymentTerms", title: "Payment Terms", what: "How long customers have to pay and the company has to pay vendors, such as NET 30; sets the due dates." },
  { route: "/customer-management", title: "Customers", what: "Each customer's credit limit, payment terms and price list. A credit limit holds orders of a customer who owes too much." },
  { route: "/onlinePayments", title: "Online Payments", what: "Customers pay invoices by card through the company's own payment gateway account." },
  { route: "/recurringInvoices", title: "Recurring Invoices", what: "Invoices that repeat on a schedule, such as rent, maintenance contracts or subscriptions; services only." },
  { route: "/cheques", title: "Cheques", what: "Post-dated cheques from customers and to vendors, followed until the bank pays them." },
  { route: "/costCentres", title: "Cost Centres", what: "Parts of the business that get their own profit and loss, such as a branch or department." },
  { route: "/budgets", title: "Budgets", what: "Yearly budgets per account or cost centre, compared with what happened." },
  { route: "/fixedAssets", title: "Fixed Assets", what: "Register of owned vehicles, machines and equipment with monthly depreciation." },
  { route: "/salesCommission", title: "Sales Commission", what: "Monthly commission of sales people by their rate on invoices." },
  // Sell
  { route: "/sales-price-lists", title: "Price Lists", what: "Special prices: lists with quantity breaks, and a customer's own price, such as for contractors, wholesale or retail." },
  { route: "/sales-pos", title: "Point of Sale", what: "Counter sales: tills, shifts, cash and card, counting the cash at the end of a shift." },
  { route: "/van-sales", title: "Van Sales", what: "Selling from vans on a route, each van with its own stock and load sheet." },
  { route: "/sales-channels", title: "Sales Channels", what: "The ways the company sells (direct, online), chosen on each order to compare them." },
  { route: "/portal-accounts", title: "Customer Portal", what: "Customers sign in to see their own invoices and statement and, when switched on, to order." },
  // Buy and stock
  { route: "/purchase-service/approval-limits", title: "Approval Limits", what: "Who may approve purchase orders by amount, and when two people must." },
  { route: "/purchase-service/shipments", title: "Inbound Shipments", what: "Imported goods on their way: containers, purchase order lines and dates." },
  { route: "/purchase-service/landed-costs", title: "Landed Costs", what: "Freight, duty and insurance put onto goods received, so the stock carries its true cost; for importers." },
  { route: "/purchase-service/rate-contracts", title: "Rate Contracts", what: "Prices agreed with a vendor for a period and quantity." },
  { route: "/vendor-portal-accounts", title: "Vendor portal accounts", what: "Vendors sign in to accept purchase orders with dates and follow their bills." },
  { route: "/warehouse", title: "Warehouses", what: "The places stock is kept: stores, yards and showrooms." },
  { route: "/bins", title: "Bins & Putaway", what: "Shelves and bins inside a warehouse, for larger warehouses with many items." },
  { route: "/assembly", title: "Kits & Assembly", what: "Products made or packed from components by a recipe." },
  { route: "/common/products", title: "Products", what: "On each product: units it is bought and sold in (carton, ton, drum), batch and expiry tracking, serial numbers." },
  // Deliver and serve
  { route: "/vehicle", title: "Vehicles", what: "The company's own delivery vehicles, put on delivery orders and chosen by drivers in Driver Mode." },
  { route: "/amc-contracts", title: "Maintenance contracts", what: "Yearly maintenance contracts on customers' products, with preventive visits." },
  { route: "/tickets", title: "Service tickets", what: "Complaints, repairs and questions after the sale, each with an owner and history." },
  { route: "/projects", title: "Projects", what: "Jobs with their own budget, site stock, progress claims, retention and variation orders." },
  // Customers to be
  { route: "/crm-assignment", title: "Lead Assignment", what: "Rules that give each new enquiry to a sales person by turn, source, territory or product." },
  { route: "/templates", title: "Message templates", what: "Emails and WhatsApp messages written often, in English and Arabic." },
  // People
  { route: "/att_attendancePolicy", title: "Attendance Policy", what: "Rules a working day is judged by: hours, grace, breaks, overtime." },
  { route: "/att_shift", title: "Shift Master", what: "The shifts people work: start, end, break and weekly offs." },
  { route: "/att_leavePolicy", title: "Leave Policy Master", what: "Leave types, days a year and carry forward." },
  { route: "/att_holidayCalendar", title: "Holiday Calendar", what: "The company's holidays of each year." },
  { route: "/salaryStructure", title: "Salary Structure", what: "Each employee's yearly pay: basic and allowances; payroll pays from it each month." },
  { route: "/company-policies", title: "Company Policies", what: "The company's HR policies in one place, for employees to read and ask about." },
];

/** Those this person's company and rights open. */
export const settingsFor = (access: AccessInfo) => SETTINGS.filter((s) => canAccessPath(access, s.route));
export const settingAt = (route: string) => SETTINGS.find((s) => s.route === route);

/** What can be ticked instead of written. */
export const FACTS = [
  "Sells on credit", "Has a shop counter", "Imports goods", "Delivers with own vehicles", "Sells from vans", "Has several branches or warehouses",
  "Goods have expiry dates or batches", "Works on projects", "Installs or repairs after the sale", "Sells online", "Pays sales commission", "People work in shifts",
];
