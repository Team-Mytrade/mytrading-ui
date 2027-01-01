import type { HelpExample } from "../types";

// Examples for Home and Settings (topics/general.ts). Sample data: Gulf Electronics Trading LLC (tools/demo-data).
export const GENERAL_EXAMPLES: Record<string, HelpExample> = {
  "command-center": {
    story: "Monday 9 am: Ahmed Al Mansoori, the sales manager, signs in and opens the Command Center.",
    data: [
      { label: "Needs your attention", value: "3 quotations to approve · 2 orders on credit hold" },
      { label: "Sales this month", value: "AED 412,580" },
      { label: "Overdue receivables", value: "AED 38,839.50 (Emirates IT Mart)" },
      { label: "Low stock", value: "Anker 65W USB-C Charger: 12 left, reorder at 40" },
    ],
    result: "He clicks the credit-hold line and lands on the two sales orders waiting for him.",
  },
  approvals: {
    story: "Ahmed Al Mansoori, the sales manager, is between two customer visits and looks at his phone.",
    data: [
      { label: "Sales orders on credit hold", value: "SO-2026-0124 · Emirates IT Mart · AED 25,000 (3,839.50 over)" },
      { label: "Quotation prices", value: "Q-2026-0088 · Al Noor Electronics · below the margin floor" },
      { label: "Reason given", value: "Cheque for the old invoice received today" },
    ],
    result: "He releases the hold from the phone; the office can confirm the order at once, with his reason on it.",
  },
  "ask-mytrade": {
    story: "Fatima Khan from finance types a question instead of building a report.",
    data: [
      { label: "Question", value: "Who owes us the most this month?" },
      { label: "Answer", value: "Emirates IT Mart: AED 38,839.50, 12 days overdue" },
      { label: "Link", value: "Accounts Receivable → Emirates IT Mart" },
      { label: "Then said", value: "Remind me to call Emirates IT Mart tomorrow at 10" },
    ],
    result: "She opens the link to send a statement, and the task she said opens filled in for her to save; nothing in the books was changed by asking.",
  },
  "my-profile": {
    story: "Priya Menon, a finance executive, sets up her profile on her first day.",
    data: [
      { label: "Photo", value: "priya.jpg" },
      { label: "Language", value: "English" },
      { label: "Time zone", value: "Asia/Dubai" },
      { label: "Date format", value: "13 Nov 2026" },
    ],
    result: "Dates and times across the app now show in Dubai time and her chosen format.",
  },
  users: {
    story: "The admin invites a new sales executive, Omar Haddad.",
    data: [
      { label: "Email", value: "sales.user6@gulf-electronics.test" },
      { label: "Name", value: "Omar Haddad" },
      { label: "Role", value: "Sales Executive" },
      { label: "Employee", value: "EMP-0058 · Omar Haddad" },
    ],
    result: "Omar gets an invitation email, sets his password and sees only the Sales pages his role allows.",
  },
  "roles-permissions": {
    story: "The admin makes a role for warehouse supervisors who may adjust stock but not delete anything.",
    data: [
      { label: "Role name", value: "Warehouse Supervisor" },
      { label: "Inventory", value: "View, Create, Update, Approve" },
      { label: "Purchase", value: "View" },
      { label: "Product Catalogue", value: "View" },
    ],
    result: "Everyone given this role can approve stock adjustments; the Delete buttons are hidden for them.",
  },
  "getting-started": {
    story: "A new company works through the setup checklist on its first day.",
    data: [
      { label: "Company details", value: "Gulf Electronics Trading L.L.C. · TRN 100458712300003 ✔" },
      { label: "Chart of accounts", value: "Started from the standard chart ✔" },
      { label: "Bank account", value: "Emirates NBD current account ✔" },
      { label: "Opening data", value: "8 products, 5 customers, 5 vendors imported" },
      { label: "Users", value: "2 of 3 invited" },
    ],
    result: "Each step ticks itself when it's done; the banner disappears once all are complete.",
  },
  "industry-edition": {
    story: "Al Bina Building Materials in Riyadh chooses Building materials and applies the edition before importing its products.",
    data: [
      { label: "Product categories", value: "9 new (Steel and rebar, Cement and blocks, … Charges and services)" },
      { label: "Product attributes", value: "Grade, Size / diameter, Length, Thickness" },
      { label: "Price lists", value: "Contractor, Retail (SAR, empty)" },
      { label: "Charge items", value: "Delivery charge, Cutting and bending" },
      { label: "Dashboard", value: "Building materials: 5 reports, shared" },
    ],
    result: "Rebar 12 mm B500B is then added in KILOGRAM with + TON = 1000 KILOGRAM; running the edition again shows Nothing new to add.",
  },
  "go-live-check": {
    story: "After importing the opening data, the admin runs the go-live check before the first sale.",
    data: [
      { label: "Stock on hand without a cost", value: "Must fix · Anker 65W USB-C Charger (ANK-65W) · Jebel Ali Main Warehouse: 40 on hand" },
      { label: "Stock below zero", value: "Must fix · HDMI cable 2 m (HDM-2M) · Deira Showroom Store: −4" },
      { label: "Credit customers without a credit limit", value: "Look at · 1 of 5 (Smart Office Solutions FZE)" },
      { label: "Receivables account differs from the unpaid invoices", value: "Passed · AED 184,250.00 both" },
    ],
    result: "The storekeeper adjusts the two stock lines, finance sets the limit, Check again shows Ready to go live.",
  },
  branches: {
    story: "Gulf Electronics Trading opens a second branch in Abu Dhabi next to its Dubai head office.",
    data: [
      { label: "Head office", value: "DXB · Dubai head office · Al Fahidi Tower, Dubai" },
      { label: "New branch", value: "AUH · Abu Dhabi branch · Mussafah M-12, Abu Dhabi · CR CN-4512870" },
      { label: "Warehouse", value: "Mussafah Store → AUH" },
      { label: "User", value: "Omar Haddad: branches AUH, default AUH" },
    ],
    result: "The Abu Dhabi store and Omar now belong to the AUH branch; Dubai staff keep every branch.",
  },
  "company-settings": {
    story: "The admin fills in the company profile that prints on every invoice.",
    data: [
      { label: "Legal name", value: "Gulf Electronics Trading L.L.C." },
      { label: "Address", value: "Office 1204, Al Fahidi Tower, Khalid Bin Al Waleed Road, Dubai" },
      { label: "Currency", value: "AED" },
      { label: "Tax number (TRN)", value: "100458712300003" },
      { label: "Trade licence", value: "DED-845123" },
    ],
    result: "New invoices, quotations and payslips carry this name, address, TRN and logo.",
  },
  "document-templates": {
    story: "The admin uploads the company's printed letterhead artwork and finalizes it for every document.",
    data: [
      { label: "Background picture", value: "GET-letterhead-A4.png" },
      { label: "Header height", value: "38 mm" },
      { label: "Footer height", value: "22 mm" },
      { label: "Left margin", value: "18 mm" },
      { label: "Use for", value: "Default" },
    ],
    result: "Quotation QT-2026-00412 for Emirates IT Mart prints, downloads and goes by email on the letterhead, its lines inside the content area.",
  },
  "notification-settings": {
    story: "Finance turns on payment reminders so customers hear before and after a due date.",
    data: [
      { label: "Invoice issued email", value: "On" },
      { label: "Reminder before due", value: "3 days" },
      { label: "Overdue reminders", value: "7, 14 and 30 days after due" },
    ],
    result: "Emirates IT Mart gets an email 3 days before invoice INV-2026-00318 falls due.",
  },
  "adoption": {
    story: "Two months after going live, the owner wants to know who still works on paper.",
    data: [
      { label: "Adoption score", value: "58 · Partly used (before 41)" },
      { label: "People", value: "14 of 22 active" },
      { label: "Not used", value: "Delivery, CRM" },
    ],
    result: "Eight people get a short training and the delivery team starts using delivery notes.",
  },
  "smart-checks": {
    story: "A clerk types 100 pumps instead of 10 for a customer who always orders about 10.",
    data: [
      { label: "Check", value: "Unusual order check · on" },
      { label: "On confirming", value: "Pump: 100 ordered, usually 10 (base units)" },
      { label: "Margin guard", value: "Every line keeps the margin floor of 15%" },
    ],
    result: "The clerk sees the warning in the confirm window, goes back and corrects the quantity before any stock is reserved.",
  },
  "short-paths": {
    story: "After a month on trial, the finance manager wants to know which rules can be switched on and whether anything waits for a second look.",
    data: [
      { label: "Small requisitions approved", value: "Try · would have done 42 · left to a person 6" },
      { label: "Invoice on dispatch", value: "On · done 118 · to look at 3" },
      { label: "Leave approved", value: "Can't be read (the attendance service is down)" },
    ],
    result: "She opens Invoice on dispatch to look at the three picked invoices, and switches small requisitions on from their own page.",
  },
  "risk-findings": {
    story: "On Saturday night someone changes Gulf Steel's bank account; on Tuesday a vendor payment of AED 48,000 goes to it.",
    data: [
      { label: "Finding", value: "High · Gulf Steel LLC was paid 3 days after its bank details changed" },
      { label: "Also", value: "Medium · bank details changed out of working hours" },
      { label: "Note", value: "Called Gulf Steel on the old number: they never changed banks" },
    ],
    result: "The finance manager stops the next payment, the bank recalls the transfer and the vendor record is put right.",
  },
  sync: {
    story: "A storekeeper at the Marina Tower site worked two days in a basement with no signal.",
    data: [
      { label: "On the phone", value: "3 site moves waiting · 1 goods receipt refused: PO-2026-00412 is already fully received" },
      { label: "Devices", value: "Ravi · Chrome on Android (installed app) · last in reach 2 days ago · 3 waiting" },
      { label: "Alert", value: "Device not synced for a day, to the administrators and Ravi" },
    ],
    result: "Back in reach, the three moves are sent by themselves and the alert goes; the refused receipt is opened from Sync and discarded.",
  },
  "audit-log": {
    story: "A customer's credit limit changed and the finance manager wants to know who did it.",
    data: [
      { label: "Search", value: "Smart Office Solutions" },
      { label: "When", value: "12 Nov 2026, 16:42" },
      { label: "Who", value: "rahul.menon (Sales Manager)" },
      { label: "Change", value: "Credit limit 50,000 → 80,000" },
    ],
    result: "The record shows exactly who changed what and when.",
  },
  "data-location": {
    story: "A customer in Riyadh asks where their orders and invoices are kept.",
    data: [
      { label: "Business records", value: "Saudi Arabia" },
      { label: "Stored files", value: "Saudi Arabia" },
      { label: "Audit log", value: "India (main server)" },
      { label: "Old copy", value: "Deleted after 24 Jan 2027" },
    ],
    result: "The administrator can say what is in Saudi Arabia, what isn't, and when the old copy goes.",
  },
  "api-keys": {
    story: "IT connects the company website to MyTrading to read stock levels.",
    data: [
      { label: "Key name", value: "Website stock feed" },
      { label: "Access", value: "Inventory: read" },
      { label: "Key", value: "mt_live_7Hq…  (shown once)" },
    ],
    result: "The website reads live stock; stopping the key cuts it off at once.",
  },
  webhooks: {
    story: "The accounting firm wants to hear about every new invoice.",
    data: [
      { label: "URL", value: "https://hooks.example-accountants.ae/mytrading" },
      { label: "Events", value: "invoice.issued, payment.received" },
      { label: "Last delivery", value: "200 OK · 13 Nov 2026 10:05" },
    ],
    result: "Each time an invoice is issued, their system receives it within seconds.",
  },
  "custom-fields": {
    story: "The company wants to know each customer's region and how they heard about it.",
    data: [
      { label: "Records", value: "Customers" },
      { label: "Region", value: "A choice: Dubai, Abu Dhabi, Sharjah · Must be filled in" },
      { label: "Heard about us", value: "Text" },
    ],
    result: "Sales fill both in on each customer's details; the report builder groups sales by Region.",
  },
  "customer-portal": {
    story: "Al Noor Electronics Retail wants to see its own invoices without calling.",
    data: [
      { label: "Customer", value: "Al Noor Electronics Retail" },
      { label: "Contact", value: "accounts@alnoor-retail.test" },
      { label: "Can see", value: "Invoices, statements, payments" },
    ],
    result: "Their accountant signs in to the portal and downloads INV-2026-00305 as a PDF.",
  },
  "vendor-portal-accounts": {
    story: "Gulf Components Trading should confirm orders without phone calls.",
    data: [
      { label: "Vendor", value: "Gulf Components Trading" },
      { label: "Person", value: "sales@gulfcomponents.test" },
      { label: "Answer on PO-2026-0088", value: "Accepted · cables by 12 Dec, adapters by 15 Dec" },
    ],
    result: "The buyer gets a bell alert and the order shows the promised dates.",
  },
  "data-import": {
    story: "On go-live, the admin brings in the products from the old system's spreadsheet.",
    data: [
      { label: "What", value: "Products" },
      { label: "File", value: "products-gulf-electronics.xlsx (8 rows)" },
      { label: "Check", value: "8 ready · 0 errors" },
    ],
    result: "All 8 products are added together; if one row had an error, nothing would be imported.",
  },
  "platform-tenants": {
    story: "The platform admin creates the company for a new subscriber.",
    data: [
      { label: "Company", value: "Gulf Electronics Trading LLC" },
      { label: "Admin email", value: "admin@gulf-electronics.test" },
      { label: "Modules", value: "Sales, Purchase, Inventory, Finance, CRM, Delivery, HR, Attendance" },
      { label: "Plan", value: "Business" },
    ],
    result: "The company admin gets an invitation and starts the Getting started checklist.",
  },
  "platform-monitoring": {
    story: "The platform admin checks MyTrade first thing in the morning.",
    data: [
      { label: "Services up", value: "12 / 13 (eventnotify down)" },
      { label: "Alerts firing", value: "2 · ServiceDown, PosInvoicesPending" },
      { label: "Companies with something stuck", value: "Gulf Electronics Trading LLC · 3 waiting · oldest 25 min" },
    ],
    result: "They open the ServiceDown runbook, restart eventnotify, then open Company health for Gulf Electronics.",
  },
  "platform-partners": {
    story: "Falcon Business Solutions sells MyTrade in Sharjah and asks for a new customer.",
    data: [
      { label: "Partner", value: "Falcon Business Solutions" },
      { label: "New company", value: "Al Noor Building Materials" },
      { label: "Trial days", value: "14" },
    ],
    result: "On approval Al Noor is created on a 14-day trial, its administrator is invited, and it is on Falcon's My customers.",
  },
  "my-add-ons": {
    story: "Falcon Business Solutions offers its shelf screen, which shows prices and stock in a shop.",
    data: [
      { label: "Name", value: "Shelf Screen" },
      { label: "Rights", value: "Products, customers and vendors: see · Inventory: see" },
      { label: "Events", value: "A product is changed, Stock is adjusted" },
    ],
    result: "MyTrade reviews version 1; once approved, every company sees it under Add-ons.",
  },
  "add-ons": {
    story: "Al Noor Building Materials puts Falcon's Shelf Screen in its showroom.",
    data: [
      { label: "Add-on", value: "Shelf Screen by Falcon Business Solutions" },
      { label: "May do", value: "See products and stock" },
    ],
    result: "The administrator enters the key in Shelf Screen; it shows prices and stock, and can change nothing.",
  },
  "support-requests": {
    story: "Priya in Gulf Electronics' sales team can't print a quotation.",
    data: [
      { label: "What is it about?", value: "Something doesn't work" },
      { label: "In a few words", value: "A quotation doesn't print" },
      { label: "Tell us more", value: "I open QT-2026-0012 and click Print. Nothing happens." },
    ],
    result: "MyTrade answers the same day. Priya's bell tells her, the quotation prints, and she clicks Mark as solved.",
  },
  "platform-support-requests": {
    story: "Al Bina can't post invoices this morning and ticked that it can't work.",
    data: [
      { label: "Subject", value: "Invoices don't post" },
      { label: "From", value: "Omar, Al Bina" },
      { label: "Your answer", value: "Your December period was closed. Open it under Accounting periods." },
    ],
    result: "The request stood at the top of the list. After Answer and close, Omar is told in the bell; if he writes again, it opens again.",
  },
  "support-access": {
    story: "Al Noor Building Materials lets Falcon's consultant in to check its first invoices.",
    data: [
      { label: "Person", value: "Noor Said" },
      { label: "Rights", value: "Only see: Sales, Invoice" },
      { label: "Time", value: "4 hours" },
    ],
    result: "Noor opens Al Noor in a tab with a yellow bar, and after 4 hours the company is closed again.",
  },
  "my-customers": {
    story: "Falcon Business Solutions plans its calls for the week.",
    data: [
      { label: "Al Noor Building Materials", value: "Trial until 6 Jan 2027" },
      { label: "Emirates IT Mart", value: "10 / 10 users" },
    ],
    result: "Falcon calls Al Noor about its trial and offers Emirates IT Mart a bigger plan.",
  },
  "platform-groups": {
    story: "Gulf Electronics and its free zone company ask to be read together.",
    data: [
      { label: "Parent company", value: "Gulf Electronics Trading LLC" },
      { label: "Company", value: "Gulf Electronics FZE, 80%, since 1 Jan 2026" },
    ],
    result: "Gulf Electronics' finance manager sees Consolidation; the free zone company's people don't.",
  },
  "platform-adoption": {
    story: "The platform admin prepares the two-weekly customer calls.",
    data: [
      { label: "Company", value: "Gulf Electronics Trading LLC" },
      { label: "Score", value: "32 · Low" },
      { label: "Not used", value: "Purchase, Delivery" },
    ],
    result: "Gulf Electronics is called first, about purchase orders and deliveries.",
  },
  "system-health": {
    story: "Gulf Electronics' administrator opens System health after a cashier says receipts are slow.",
    data: [
      { label: "Needs a look", value: "3 · Counter sales waiting for their invoice (oldest 25 min)" },
      { label: "Alerts", value: "1 · counter sales still without a tax invoice after 15 minutes" },
      { label: "Business steps, last 24 h", value: "412 (Sales 268, Finance 96, Inventory 48)" },
    ],
    result: "They click Point of Sale beside the line and retry the three invoices once finance is back.",
  },
  "platform-plans": {
    story: "The platform admin defines a mid-size plan.",
    data: [
      { label: "Plan", value: "Business" },
      { label: "Users", value: "Up to 75" },
      { label: "Modules", value: "All" },
      { label: "Price", value: "AED 2,400 / month" },
    ],
    result: "Companies on Business can add users until they reach 75.",
  },
};
