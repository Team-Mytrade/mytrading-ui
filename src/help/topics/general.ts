import type { HelpRole, HelpTopic } from "../types";

// Home (Command Center, Ask MyTrade), Reports and Settings. Rights: the reports follow their module's access; company
// settings need USERS:ADMIN (the Tenant Administrator, "Company Admin" in the demo); Users needs the Users rights (adding
// CREATE, changing roles and resending invites UPDATE); Tenants & Modules and Plans are the platform Super Admin's.
const TENANT_ADMIN: HelpRole[] = [{ role: "Tenant Administrator", can: "Change these settings (needs the Users admin right). Others can't open the page." }];

const SUPER_ADMIN: HelpRole[] = [{ role: "Super Admin", can: "Run the platform: every company, its modules and plan. Company users never see these pages." }];

const moduleReader = (module: string): HelpRole[] => [{ role: `Anyone with ${module} access`, can: "Read the report." }];

export const HOME_TOPICS: HelpTopic[] = [
  {
    id: "command-center",
    route: "/",
    module: "Home",
    title: "Command Center",
    summary: "Your start page: the work waiting for you across the modules, and each module's dashboard.",
    who: [{ role: "Everyone", can: "Their own queues and the dashboards of the modules they can open." }],
    tasks: [
      {
        title: "See what waits for you",
        steps: [
          "Needs your attention lists your queues: approvals, orders to confirm, dispatches to invoice, overdue invoices and bills, products to reorder, expiring batches and more. Click one to open it.",
          "Check again refreshes it; it shows All clear when nothing waits.",
        ],
      },
      {
        title: "Start with what is most urgent",
        steps: [
          "With the smart check What needs me today on (Company → Smart checks), Needs your attention begins with a ranked list: approvals, late orders, customers to collect from, bills to pay, a cash shortage ahead, products out of stock, late shipments and your own tasks. Each says why it is there.",
          "Click the button beside an item for the next step: Decide opens the approval on the spot, Open order shows that order, Mark done finishes your task, the others open the right page.",
          "Show all lists up to 50. The cross (Not today) puts an item off until tomorrow, on this device only.",
        ],
      },
      { title: "Open a dashboard", steps: ["Pick a module (Reports, Common, CRM, Sales, Purchase, Inventory, Delivery, Invoice, HRMS or Attendance) to load its dashboard.", "Click a figure to open what it counts: its list holds the same records, and the line above the list says so. Show everything takes that filter off again."] },
      {
        title: "See how much AI is used (administrators)",
        steps: ["Pick AI usage: this month's AI uses against your plan's limit, the failed calls, and the input and output tokens of each service. AI settings opens Company Settings."],
      },
      {
        title: "See what you earned today, this week and this month",
        steps: [
          "Open the Reports dashboard. Profit shows the sales before tax, the gross profit (less what the goods cost) and the margin of today, this week and this month so far. Below each figure is the same point before: the same day last week, the same days last week, the same days last month.",
          "Net profit this month comes from the books, with rent, salaries and other monthly costs spread by day. Costs not posted yet are counted as last month and named below.",
          "Click a row for the Gross Margin report of those days, or Net profit this month for the Financial Statements.",
        ],
      },
      {
        title: "Finish setting up (administrators)",
        steps: ["Until the company is set up, a Getting started banner shows the next step: click Continue setup, or Hide from the Command Center."],
      },
    ],
    rules: [
      "Each queue shows only what your rights let you act on.",
      "What needs me today follows fixed rules: a late order, a waiting approval and a cash shortage start high, each day late and a large amount move an item up, and at most two of one kind come first while others wait.",
      "Profit shows what goods cost, so only people who can open the Gross Margin report see it; the net profit only those who can also open Financial Statements. Someone limited to some branches sees those branches' figures.",
      "Today is still running, so it isn't given a percentage against a whole day last week.",
    ],
    related: [
      { route: "/ask", label: "Ask MyTrade" },
      { route: "/getting-started", label: "Getting started" },
    ],
  },
  {
    id: "approvals",
    route: "/approvals",
    module: "Home",
    title: "Approvals",
    summary: "Everything waiting for your decision on one page, made for a phone: credit holds, quotation prices, purchase orders and requisitions, vendor payments, stock count differences, leave and attendance requests.",
    who: [{ role: "Anyone who approves something", can: "Decide what their rights cover. The same rules apply as on each thing's own page." }],
    tasks: [
      {
        title: "Decide something",
        steps: [
          "Each card at the top counts one kind of request. Click a card to list only those; click it again for all of them.",
          "Click Review: the amount, who it is for and what is on it are shown.",
          "Give a reason where one is asked for, then Approve (Release hold, Approve prices, Approve and pay), or Reject.",
          "Open the page (the arrow beside Review) shows it with everything else on its own page, for changes or a closer look.",
        ],
      },
    ],
    rules: [
      "What you raised yourself is marked as yours: someone else decides it. A large purchase order still needs its second person.",
      "Without a connection nothing can be decided. If an answer doesn't come back the list is read again: what's gone from it went through.",
      "Resignations and payroll are decided on their own pages, since they need more than yes or no.",
      "With the Approval helper switched on (Company → Smart checks), a suggestion with its reasons stands beside each one except cancellations and stock counts. The decision stays yours. Where your company uses AI, Explain with AI under it weighs the points in two or three sentences and says what to ask first (orders on credit hold, quotation prices, purchase orders, requisitions, vendor payments and expense claims).",
      "A stock count difference shows what may explain it instead, when that smart check is on.",
      "An expense claim is approved in full here. To approve less or see the receipts, open Expense Claims.",
      "Export and Share are shown when you may export in every module that has something on the list.",
    ],
    related: [
      { route: "/", label: "Command Center" },
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/purchase-service/orders", label: "Purchase Orders" },
    ],
  },
  {
    id: "ask-mytrade",
    route: "/ask",
    module: "Home",
    title: "Ask MyTrade",
    summary: "Ask about sales, money owed, profit, cash, stock or headcount in your own words. Claude (Anthropic's AI) answers from the reports you can open, with a link to each; nothing is changed.",
    who: [{ role: "Everyone", can: "Ask about the reports they can open; a report they can't open isn't used." }],
    tasks: [
      {
        title: "Ask a question",
        steps: [
          "Type your question and click Ask, or open a module (Finance, Sales and stock, Customers and follow-up, Purchasing and suppliers, Delivery, Employees and departments, Risk and compliance) and click one of its questions. Click the open module again to close it. You see only the modules and questions your reports allow.",
          "Read the answer. Every answer has the same order: the answer itself, Key figures, Details, Next step, Good to know and the Reports used; a part with nothing to say is left out. Customers, products, weeks or causes side by side come as a table.",
          "Open the reports it links to, or ask a follow-up question below it. New chat starts over.",
        ],
      },
      {
        title: "Find or export an earlier chat",
        steps: [
          "Choose it under Chat history (on a phone, click Chat history at the top). You can go on asking in it; its figures are from the date and time on each answer.",
          "Click Export and choose PDF or Excel (laid out like the answers, with the tables), for this chat or for all chats of the last 7 days. Copy on an answer takes just that one.",
          "Delete one chat with its bin, or all of them with Clear history.",
        ],
      },
      {
        title: "Ask by voice",
        steps: [
          "Choose the language beside the microphone (English, or Arabic as spoken in the UAE, Saudi Arabia or Egypt) and click Dictate.",
          "Speak your question, click Stop, check the words and click Ask.",
          "Click the speaker beside an answer to hear it, or turn on the speaker beside Ask (Read answers aloud) to hear every one.",
        ],
      },
      {
        title: "Say what you want to do",
        steps: [
          "On any page, click the microphone at the top (or press Ctrl+Shift+V, ⌘+Shift+V on a Mac) and speak, in English or Arabic: \"Remind Ravi to call Al Noor tomorrow at 10\", \"I visited Bright Mart this morning\", \"Quote Al Noor for 50 cartons of water\". You can type it instead.",
          "Click Stop, check the words and click Make a draft.",
          "Check who it is for and which customer or lead it is about. When two names fit, choose one. Tick Read the draft aloud to hear it, in the language you spoke.",
          "Click the button to open it: a task or activity opens filled in, a quotation in Quote from a request, a question here. Check it and save it there.",
        ],
      },
    ],
    rules: [
      "AI must be switched on for the company in Company Settings; each question counts against the monthly AI uses.",
      "The figures a question needs are sent with it to Anthropic.",
      "Ask why the profit went up or down and it explains from the Profit Bridge, with the same causes and figures, and links to it for those dates. Without dates, last month is compared with the month before; costs booked once a month count by day unless whole months are compared. It explains figures, not why people acted.",
      "With CRM access you can ask about sales work too: deals by stage or closing soon, deals won and lost and why, leads by source, overdue or today's tasks, customers buying less or due to reorder, and what is happening with one customer, deal or lead by name. Only the leads, deals and customers you can see in the CRM are used; phone numbers and email addresses are not sent.",
      "With Delivery access you can ask about fuel and CO2: which vehicle uses more than its usual, or the CO2 by vehicle, driver, route, customer or month. The CO2 is an estimate, and the answer says what it leaves out.",
      "With HR view access you can ask how many departments there are and which ones. HR approvers can also ask how many employees work in each, how many joined or left in a period of up to three years, and the staff turnover. These are numbers only: employees' names, salaries, attendance and leave are not sent to Anthropic for these questions. For who joined or left, open the Headcount report.",
      "Answers can be wrong: check the figures in the report.",
      "Chats are kept only in the browser you asked in, for 7 days after the last question, also after you sign out. Only you are shown them when you sign in there, but on a shared computer clear them when you finish. Nothing is kept during a support visit.",
      "Export leaves out answers from reports you have no export right for.",
      "Dictation works in Chrome, Edge and Safari, on a secure (https) address. MyTrade keeps no sound and gets only the words; your browser may send the sound to its maker to turn it into words. The same Dictate button is on CRM notes, task descriptions, visit outcomes, service tickets, Rep Mode, Site Store and Van Collect; nothing is saved or sent until you click the button for it.",
      "Answers are read with your device's own voices; an Arabic answer needs an Arabic voice on the device.",
      "The microphone at the top only makes drafts: nothing is saved, sent, approved or paid by voice, and you need the same rights as on the page it opens. Only your words go to Anthropic; names are looked up in the customers, leads and people you can already see. Each draft counts as one AI use.",
      "One draft at a time: anything else you asked for is listed on the draft, so you can say it next. While you are typing in a box, Ctrl+Shift+V stays the browser's paste without formatting.",
      "Name a branch in the question (e.g. \"Dubai sales this month\") to have the finance and sales reports read for that branch; answers never show branches you don't work in.",
      "Ask MyTrade is for your company's figures. To learn how to do something, press F1 on any page or open the Help Center, type the question there in English or Arabic and click Ask AI: the answer comes from the help of the pages you can open, with links to them. Your question and those help pages go to Anthropic, never company data; the question isn't saved, and each one is one AI use.",
    ],
    related: [{ route: "/company-settings", label: "Company Settings" }],
  },
];

const financeReader: HelpRole[] = [
  { role: "Anyone with Invoice access", can: "Read the report. Excel, PDF and Print need the Invoice export right." },
];

const purchaseReader: HelpRole[] = [
  { role: "Anyone with Purchase or Invoice access", can: "Read the report. Excel, PDF and Print need the export right in Purchase or Invoice." },
];

const salesReader: HelpRole[] = [
  { role: "Anyone with Sales or Invoice access", can: "Read the report. Excel, PDF and Print need the export right in Sales or Invoice." },
];

const crmReader: HelpRole[] = [
  { role: "Anyone with CRM access", can: "Read the report, for the leads and deals they can see. Excel, PDF and Print need the CRM export right." },
];

export const REPORT_TOPICS: HelpTopic[] = [
  {
    id: "report-center",
    route: "/reports",
    aliases: ["/reports/sales", "/reports/purchase", "/reports/inventory", "/reports/delivery", "/reports/finance", "/reports/hr"],
    module: "Reports",
    title: "Report Center",
    summary: "The business reports, by module: Sales, Purchase, Inventory, Delivery, Finance and HR & Payroll. All reports lists every one; each module's entry lists just its own. You see only the reports your rights let you open.",
    who: [{ role: "Everyone", can: "The reports of the modules they can open." }],
    tasks: [
      {
        title: "Open a report",
        steps: [
          "In the menu, open Reports and pick a module (Sales, Purchase, Inventory, Finance or HR & Payroll) to see its reports, or All reports to see every one.",
          "Type in Search reports to find one by name. On All reports, Only these opens a module's own page.",
          "Click a report to open it. Reports marked Excel · PDF · Print share the same filters and can be exported or printed with the company header.",
        ],
      },
      {
        title: "Have AI explain a report",
        steps: [
          "Open a report and set its filters; choose a comparison too if the report has one, so the note can say what moved.",
          "Click Explain beside Excel, PDF and Print. A short note says what stands out: the largest items, their share, and what moved most against the comparison.",
          "Numbers in the note that aren't in the table are listed for you to check: they were worked out from it or are wrong. The note says why only as far as the table shows.",
          "The table goes to the AI as you see it (at most 60 rows, with the totals), so Explain shows only for people who may export the report, and only when AI is set up and on for your company. Nothing is saved; each note is one AI use.",
        ],
      },
      {
        title: "Save a view of a report",
        steps: [
          "Set the report's filters, then click Views and name the view under Save these filters.",
          "When the dates are a known period, choose Always This month (it moves on with the calendar) or Always these dates.",
          "Tick Share with everyone in the company if others may use it, then Save view. The name of one of your own views updates it.",
          "Open a view from Views on its report, or from Saved views on the Report Center. The bin removes it.",
        ],
      },
      {
        title: "Get a view by email",
        steps: [
          "Open Views on the report and click the envelope beside a saved view.",
          "Choose every day, week or month, the day and the hour (company time), then Start emails. Send one now sends it at once.",
          "To end it, open the envelope again and click Stop emails.",
        ],
      },
      {
        title: "Choose the dates and compare them",
        steps: [
          "Period offers days (today, yesterday, last 7 or 30 days), weeks and fortnights, months and quarters, this and last financial year, or set From and To.",
          "On Sales Analysis, Gross Margin, Purchase Analysis and Expenses by Account, choose Compare with: Previous period, Same period last year, Same Hijri dates last year (companies that show Hijri dates) or Other dates.",
          "The rows then show the compared amount, the difference and the change in percent, and the totals what they changed by. Something sold only then, or only now, has its own row. Excel, PDF and Print carry the columns.",
        ],
      },
    ],
    rules: [
      "A module's report needs that module's access; the sales reports open with Sales or Invoice access.",
      "A module shows in the menu only when you can open at least one of its reports.",
      "A saved view is yours alone until you share it. Others use a shared view only for reports they can open, and see only the figures their rights allow. Only its owner changes it; an administrator can also remove a shared one. A year or month chosen on its own (Leave Balances, TDS Register) stays the one you saved.",
      "Ten sales, purchase and finance reports can be emailed: Sales Register, Sales Analysis, Open Orders, Dispatched Not Invoiced, Gross Margin, Purchase Register, Purchase Analysis, Open Purchase Orders, Goods Received Not Billed and Expenses by Account. You need the report's export right. The Excel goes only to your own email address with what your rights show on that day; it stops when you lose the right, and compared or split columns stay on the report. A failed email is tried again an hour later, three times in all.",
      "Periods of now end today. Weeks start on the company's first day of the week; quarters and years follow its financial year. Previous period is the same part of the one before (1–12 November with 1–12 October), or as many days just before; last year, weeks keep their weekdays.",
      "With more than one branch, the reports that count finance, sales and purchase documents have a Branch picker: All branches, or one (documents without a branch are then left out). Someone limited to some branches sees only theirs. Stock, purchase order, CRM, HR and delivery reports cover the whole company.",
    ],
    related: [
      { route: "/reports/sales-register", label: "Sales Register" },
      { route: "/reports/sales-analysis", label: "Sales Analysis" },
      { route: "/reports/open-orders", label: "Open Orders" },
      { route: "/reports/dispatched-not-invoiced", label: "Dispatched Not Invoiced" },
      { route: "/reports/quotation-conversion", label: "Quotation Conversion" },
      { route: "/reports/returns-refunds", label: "Returns & Refunds" },
      { route: "/reports/secondary-sales", label: "Secondary sales" },
      { route: "/reports/gross-margin", label: "Gross Margin" },
      { route: "/reports/purchase-register", label: "Purchase Register" },
      { route: "/reports/purchase-analysis", label: "Purchase Analysis" },
      { route: "/reports/open-purchase-orders", label: "Open Purchase Orders" },
      { route: "/reports/received-not-billed", label: "Goods Received Not Billed" },
      { route: "/reports/vendor-performance", label: "Vendor Performance" },
      { route: "/reports/sales-forecast", label: "Sales Forecast" },
      { route: "/reports/sales-team", label: "Sales Team Performance" },
      { route: "/reports/lead-sources", label: "Lead Sources" },
      { route: "/reports/win-loss", label: "Win / Loss Reasons" },
      { route: "/reports/tender-results", label: "Tender Results" },
      { route: "/reports/day-book", label: "Day Book" },
      { route: "/reports/cash-bank-book", label: "Cash & Bank Book" },
      { route: "/reports/receipts-payments", label: "Receipts & Payments" },
      { route: "/reports/customer-ledger", label: "Customer Ledger" },
      { route: "/reports/vendor-ledger", label: "Vendor Ledger" },
      { route: "/reports/expenses", label: "Expenses by Account" },
      { route: "/reports/headcount", label: "Headcount" },
      { route: "/reports/payroll-register", label: "Payroll Register" },
      { route: "/reports/leave-balances", label: "Leave Balances" },
      { route: "/reports/stock-aging", label: "Stock Aging" },
      { route: "/reports/abc-analysis", label: "ABC Analysis" },
    ],
  },
  {
    id: "sales-register",
    route: "/reports/sales-register",
    module: "Reports",
    title: "Sales Register",
    summary: "Every issued invoice and credit note in a period, one line each, with net, tax and total in the company currency.",
    who: salesReader,
    tasks: [
      {
        title: "Read the register",
        steps: [
          "Choose the Period (days, weeks, months, quarters, this or last financial year) or set From and To.",
          "Narrow it to one Customer or Sales person if you need to.",
          "The cards show Invoiced, Credit notes, Net sales and Total with tax; the table lists each document, with credit notes as minus amounts in red.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print. The file has the company header, the period, the filters and a total line."] },
    ],
    fields: [
      { name: "Net", meaning: "Before tax, in the company currency; a document in another currency is converted at its own exchange rate." },
      { name: "Document currency", meaning: "The document's total in the currency it was issued in." },
    ],
    rules: [
      "Invoices count on their invoice date; credit notes on their own date, even when the invoice is from an earlier period.",
      "Drafts, cancelled invoices and opening invoices (from Data Import) are left out.",
    ],
    related: [
      { route: "/reports/sales-analysis", label: "Sales Analysis" },
      { route: "/invoices", label: "Invoices" },
    ],
  },
  {
    id: "sales-analysis",
    route: "/reports/sales-analysis",
    module: "Reports",
    title: "Sales Analysis",
    summary: "Net sales for a period grouped by customer, product, category, sales person or month, after credit notes, with each one's share.",
    who: salesReader,
    tasks: [
      {
        title: "Analyse sales",
        steps: [
          "Choose the Period and, if you need to, a Customer or Sales person.",
          "Pick By customer, By product, By category, By sales person or By month. The chart shows the top 10 (every month for By month).",
          "Click a row to look closer: a customer, sales person or month opens its documents in the Sales Register; a product shows who bought it; a category shows its products. Remove a product or category filter with its ×.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print; the grouping and the filters are printed in the header."] },
    ],
    fields: [
      { name: "Net sales", meaning: "Invoiced less credit notes, before tax." },
      { name: "Credit notes", meaning: "Issued in the period, split over the invoice's lines by their value, so each product and category gets its part." },
      { name: "Share", meaning: "The row's part of the period's net sales." },
      { name: "Quantity", meaning: "By product only: the quantity invoiced, in the product's base unit (a CARTON of 24 counts 24)." },
    ],
    rules: [
      "Invoices count on their invoice date, credit notes on theirs; drafts, cancelled and opening invoices are left out.",
      "A period can be at most three years.",
      "If the product catalogue can't be read, By category shows everything under No category, with a warning.",
    ],
    related: [
      { route: "/reports/sales-register", label: "Sales Register" },
      { route: "/salesCommission", label: "Sales Commission" },
    ],
  },
  {
    id: "open-orders",
    route: "/reports/open-orders",
    module: "Reports",
    title: "Open Orders",
    summary: "Confirmed sales orders with lines still to deliver: what is waiting, its value before tax, how late it is, and the backlog by product.",
    who: salesReader,
    tasks: [
      {
        title: "See what is still to deliver",
        steps: [
          "The report opens on All dates: every open order now. Choose an Order date period to see only the orders placed then, and a Customer or Sales person if you need to.",
          "The cards show Open orders (and how many are on credit hold), Still to deliver, Late (orders past their expected delivery date) and the Ordered value of those orders.",
          "Still to deliver by product adds up each product's pending quantity and value across the orders.",
          "The table lists each order, the most days late first, with what each line still has to deliver (for example Steel bolts 2 of 4).",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print. The file lists each order with its days late, ordered value and pending value, and a total line."] },
    ],
    fields: [
      { name: "Pending value", meaning: "The quantity still to deliver at the order line's price after discounts, before tax, in the company currency. Under it, the amount in the order's own currency when that is another one." },
      { name: "Expected delivery", meaning: "The order's expected delivery date (it comes from its quotation); days late count from it." },
    ],
    rules: [
      "Drafts, cancelled orders and orders closed short are left out. An order shows while any line has quantity pending; quantity on a draft dispatch is still pending.",
      "An order in another currency uses finance's exchange rate on or before its order date; without a rate its value is left out of the totals, with a warning naming the currency.",
    ],
    related: [
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/reports/dispatched-not-invoiced", label: "Dispatched Not Invoiced" },
    ],
  },
  {
    id: "dispatched-not-invoiced",
    route: "/reports/dispatched-not-invoiced",
    module: "Reports",
    title: "Dispatched Not Invoiced",
    summary: "Confirmed dispatches (goods or services that went out) that no issued invoice bills yet: no invoice made, only a draft, or the invoice was cancelled.",
    who: salesReader,
    tasks: [
      {
        title: "Find what is still to invoice",
        steps: [
          "The report opens on All dates. Choose a Dispatch date period, a Customer or a Sales person to narrow it.",
          "The cards show what is Waiting to be invoiced (with tax), the value Before tax, how many dispatches waited Over a week, and how many have an Invoice started (a draft or a cancelled invoice).",
          "The table lists each dispatch, the oldest first, with its Stage: Not invoiced, Draft invoice or Invoice cancelled.",
        ],
      },
      {
        title: "Invoice a dispatch",
        who: "Finance Manager",
        steps: [
          "Click Invoice it: Invoices opens with Generate invoice and that dispatch chosen. Check the date, click Create draft, then issue the invoice.",
          "For a draft or a cancelled invoice, Open invoice shows it on Invoices.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Waiting", meaning: "Days since the dispatch date; more than a week shows in red." },
      { name: "Net", meaning: "The quantities sent at the order's prices after discounts, before tax, in the company currency at the dispatch date's rate. The invoice itself is worked out when it is made." },
    ],
    rules: [
      "Invoice it needs the Invoice create right.",
      "A dispatch has one invoice. Once that invoice is cancelled the dispatch can't be invoiced again, so it stays here as Invoice cancelled for finance to follow up.",
      "Without an exchange rate for a dispatch's currency, its value is left out of the totals, with a warning.",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/reports/open-orders", label: "Open Orders" },
    ],
  },
  {
    id: "quotation-conversion",
    route: "/reports/quotation-conversion",
    module: "Reports",
    title: "Quotation Conversion",
    summary: "The quotations of a period and what each came to: how many and how much became orders, by sales person, customer or month.",
    who: salesReader,
    tasks: [
      {
        title: "Read the conversion",
        steps: [
          "Choose the Period (by quotation date) and, if you need to, a Customer or Sales person.",
          "Pick By sales person, By customer or By month. The cards show the Conversion rate (and by value), the Value quoted, what Became orders and how many were Lost (refused or run out).",
          "Each row shows Sent, Value quoted, Became orders, Conversion, By value, Accepted, Open, Refused, Ran out and the average Days to order.",
          "Click a row to list only its quotations below; remove that with its ×. Click a quotation number to open it.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print; the grouping and the filters are printed in the header."] },
    ],
    fields: [
      { name: "Conversion", meaning: "The quotations that became orders, out of those sent. By value: the same by their value before tax." },
      { name: "Outcome", meaning: "Became an order, Accepted, no order yet, Waiting for the customer, Refused, Ran out, or Not sent yet (a draft)." },
      { name: "Days to order", meaning: "From the quotation date to its order's date, on average." },
    ],
    rules: [
      "Drafts are not counted in the rates. A sent quotation past its valid-until date counts as run out, even if nobody marked it expired.",
      "Values are before tax, in the company currency at each quotation's date.",
    ],
    related: [
      { route: "/quotations", label: "Quotations" },
      { route: "/reports/sales-analysis", label: "Sales Analysis" },
    ],
  },
  {
    id: "returns-refunds",
    route: "/reports/returns-refunds",
    module: "Reports",
    title: "Returns & Refunds",
    summary: "Goods returned in a period, from sales orders and at the counter: why they came back, their value, and what was refunded or is still to refund.",
    who: salesReader,
    tasks: [
      {
        title: "Read the returns",
        steps: [
          "Choose the Period and, if you need to, a Customer or Sales person (counter returns have no sales person, so they leave the list when you pick one).",
          "The cards show the Returns (with exchanges and rejected ones), the Value returned, what was Refunded and what is Still to refund.",
          "Returns by reason shows the value per reason. The table lists each return with its order or sale, reason, status, value and refund.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
      {
        title: "See why goods come back, and what comes back more (Return reasons)",
        steps: [
          "An administrator turns on Return reasons under Company → Smart checks.",
          "Click Show in the Return reasons box. First come the products and customers with clearly more returns than in the year before (marked rising), or than the others, against the orders delivered.",
          "Why goods come back compares the last 90 days with the year before, reason by reason.",
          "Click a line to see the latest returns behind it, with their notes.",
        ],
      },
    ],
    fields: [
      { name: "Value", meaning: "What the return refunds, tax included, in the company currency: the amount entered on its lines, else the value of the goods returned." },
      { name: "Refund", meaning: "Its refund's status, amount and date, and the credit notes finance made; Exchanged for a return settled by sending the items again." },
      { name: "Still to refund", meaning: "Money-back returns (not exchanges, not rejected) with no processed refund yet." },
    ],
    rules: [
      "Sales order returns count on their request date, counter returns on the day they were made.",
      "Rejected returns are listed (struck through) but not counted in the totals. A till return waiting for a supervisor (Awaiting approval) isn't counted either, until it is approved.",
      "Return reasons reads the reason picked and the words in the note (at the till, the reason typed), in English or Arabic. It always covers the last 15 months, whatever Period says. A return can count under several reasons, and walk-in customers are not compared as one customer.",
      "While Return reasons is on, the sales approvers are told in the bell, once a month, when a reason, or the returns of a product or customer, have started rising. Each is told once, and again only after a month in which it wasn't rising.",
    ],
    related: [
      { route: "/return-requests", label: "Return Requests" },
      { route: "/sales-pos", label: "Point of Sale" },
    ],
  },
  {
    id: "secondary-sales",
    route: "/reports/secondary-sales",
    module: "Reports",
    title: "Secondary sales",
    summary: "What your dealers sold on to shops each month, as they report it in the customer portal, next to what they bought from you, with the shops they reach and the months they haven't reported.",
    who: [
      ...salesReader,
      { role: "Sales staff who can update (SALES:UPDATE)", can: "Reopen a sent report so the dealer can correct it." },
    ],
    tasks: [
      {
        title: "Read the reports",
        steps: [
          "Choose the Period (last month at first) and, if you need to, one Dealer. Reports are whole months.",
          "The cards show how many dealers reported, the reports sent, the months not reported and the shops reached.",
          "Dealers shows each dealer's months sent out of those expected, shops and products; click a month to open that report.",
          "Products shows what was bought from you and what was sold on to shops, in the base unit, and the difference. Shops lists each shop with its dealer. Not reported lists the past months each dealer still owes.",
        ],
      },
      {
        title: "Let a dealer correct a report",
        steps: ["Open the report from Dealers and click Reopen for the dealer. It goes back to a draft the dealer can change and send again."],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print: you get the view you are on."] },
    ],
    fields: [
      { name: "Bought from us", meaning: "What was dispatched to the dealer in those months (confirmed dispatches), in the product's base unit." },
      { name: "Sold on to shops", meaning: "The quantities in the dealer's sent reports for those months, turned into the base unit." },
      { name: "Difference", meaning: "Bought from us less Sold on to shops. Below zero means they reported selling more than they bought in the period, for example from earlier stock." },
    ],
    rules: [
      "Dealers are customers who sent a report or ordered in the portal in the last 12 months. The month in progress is never counted as missing.",
      "Drafts are shown on the dealer but never counted; a reopened report counts again once the dealer sends it.",
      "The note under the chart shows the reminder day and when the last reminders went. On that day the order desk (SALES:UPDATE) gets a bell alert naming the dealers who owe last month; it opens Not reported and clears once they have all sent.",
      "A period can cover 24 months at most.",
    ],
    related: [{ route: "/portal-accounts", label: "Customer Portal" }],
  },
  {
    id: "till-report",
    route: "/reports/till-report",
    module: "Reports",
    title: "Till Report",
    summary: "What each till and each cashier did in a period: sales, discounts, prices a supervisor lowered, counter returns, each shift's cash difference and the margin.",
    who: [{ role: "Supervisors (Sales Approve)", can: "Read the report, with the margin. Excel, PDF and Print need the Sales export right. Cashiers can't open it." }],
    tasks: [
      {
        title: "Check the tills",
        steps: [
          "Choose the Period (this month at first) and, if you need to, one till.",
          "The cards show the sales, the margin, the cash difference and the price overrides.",
          "Tills, Cashiers, Shifts and Price overrides each show a table. A cashier with shortages on several shifts, or many overrides, is worth a word.",
        ],
      },
      {
        title: "Plan how many tills to open",
        steps: [
          "An administrator switches on Tills per hour under Company → Smart checks.",
          "Click Show beside Tills per hour: each store has a grid of weekdays and hours with the tills to open. Amber hours had fewer tills open than needed, green ones more; red is more than the store has.",
          "Hover a cell for its sales on an average and a busy week. If one till takes more or fewer sales an hour than the figure used, enter it and click Work out again.",
        ],
      },
      { title: "Export or print", steps: ["Pick the tab, then click Excel, PDF or Print: the export is that tab's table."] },
    ],
    fields: [
      { name: "Overrides", meaning: "Lines a supervisor sold below the customer's price; Approved by names the supervisor." },
      { name: "Returns", meaning: "Counter returns made in the till's shifts and what they refunded; rejected returns don't count, those awaiting a supervisor are shown." },
      { name: "Cash difference", meaning: "Counted less expected cash when the shift closed; negative is a shortage. It counts on the day the shift opened." },
      { name: "Margin", meaning: "Sales net of tax less what their goods cost when they left stock, and as a percentage of those sales." },
    ],
    rules: [
      "A till sale is never voided: a mistake is put right with a counter return, so returns stand in for voids.",
      "The margin is shown only for tills selling in the company's currency, and returns are not taken off it. If inventory can't be read, the report says so and shows no margin.",
      "Tills per hour: from the till sales of the last 8 whole weeks, per store (the tills of one warehouse), counting only the days the store sold anything. Each weekday and hour plans for a busy week: the 80th of every hundred of that hour's sales on those days (0 where it sold nothing). Tills = those sales ÷ what one till takes an hour, rounded up, at least 1 where anything is expected. One till's figure: as entered, else the 90th of every hundred of the till-hours that sold anything (each till, day and hour; from 30 of them), never under 20, because tills that were never stretched sell less than they could. Opened: the tills that sold in that hour, on average over the open days.",
    ],
    related: [
      { route: "/sales-pos", label: "Point of Sale" },
      { route: "/reports/returns-refunds", label: "Returns & Refunds" },
      { route: "/reports/gross-margin", label: "Gross Margin" },
    ],
  },
  {
    id: "profit-bridge",
    route: "/reports/profit-bridge",
    module: "Reports",
    title: "Profit Bridge",
    summary: "Why the net profit is not what it was: the change against another period, or the difference from the budget, split into causes that add up to it.",
    who: [{ role: "Anyone with Invoice access", can: "Read it. Excel, PDF and Print need the Invoice export right." }],
    tasks: [
      {
        title: "Find why the profit fell or rose",
        steps: [
          "Choose the Period (last month to start with) and Compare with: the previous period, the same period last year, the Budget or other dates.",
          "Read the bars from the top: the earlier net profit, then every cause pushing it up (blue) or down (red), to the net profit now. The figure beside each bar is what it did to the profit; the percentage, its share of the change.",
          "Click a cause: a sales cause shows the products that moved it most, an expense its accounts. Click an account to open its ledger and the documents behind it, or follow the link to the report with the details.",
        ],
      },
      { title: "Have it explained", steps: ["Click Ask MyTrade beside Why the profit changed: the question is filled in with these dates. Click Ask to send it (one AI use); the answer comes in the screen's language."] },
      { title: "Compare a week or a fortnight fairly", steps: ["Tick Spread monthly costs by day, so rent and salaries booked once a month count by day."] },
    ],
    fields: [
      { name: "Volume, Product mix, Selling price, Discounts, Cost of goods a unit", meaning: "What sales did, as in Price, Volume and Mix." },
      {
        name: "Purchase prices, Exchange rates on purchases, Landed costs",
        meaning: "The cost of goods a unit, split: suppliers' prices at the earlier exchange rates, the change in the rate of a currency the goods were bought in, and freight, duty and insurance a unit. What can't be split shows as Cost of goods, not split.",
      },
      { name: "Other sales and cost entries", meaning: "Sales and cost of sales in the books that the invoices' own margins don't explain: landed cost added after the goods were sold, goods dispatched in one period and invoiced in another, journals by hand." },
      { name: "One-off items", meaning: "Income and costs marked as one-off, taken out of their own causes." },
    ],
    rules: [
      "The causes always add up to the change in net profit of Financial Statements.",
      "If stock costs can't be read, Sales and Cost of sales from the books stand in for the sales causes, with a warning. Against the budget they always do: a budget has no products.",
      "Budgets are for the whole company, so they can't be compared while one branch is viewed or by someone limited to some branches.",
      "Overtime is inside Salaries and staff, and lost sales (the pipeline) and holding cost are not in the books: their own reports have them.",
    ],
    related: [
      { route: "/reports/price-volume-mix", label: "Price, Volume and Mix" },
      { route: "/financialStatements", label: "Financial Statements" },
    ],
  },
  {
    id: "price-volume-mix",
    route: "/reports/price-volume-mix",
    module: "Reports",
    title: "Price, Volume and Mix",
    summary: "Why the gross margin of sales changed between two periods, by product, customer, sales person or branch.",
    who: [{ role: "Anyone with Invoice access", can: "Read it (it shows what goods cost). Excel, PDF and Print need the Invoice export right." }],
    tasks: [
      {
        title: "See what moved the margin",
        steps: [
          "Choose the Period and Compare with (the previous period unless you choose another).",
          "Pick By product, By customer, By sales person or By branch. Each row goes from its earlier margin to its margin now, part by part; those that moved most come first.",
          "Click a row to see its sales in Gross Margin, with the same dates.",
        ],
      },
    ],
    fields: [
      { name: "Volume", meaning: "What the earlier margin would have gained or lost had everything sold grown alike." },
      { name: "Product mix", meaning: "The rest of the change in quantities: more of what earns more, or of what earns less." },
      { name: "Selling price", meaning: "The change in price before discount, times the quantity sold now." },
      { name: "Discounts", meaning: "The change in discount a unit, times the quantity sold now." },
      {
        name: "Cost of goods a unit",
        meaning: "The change in what a unit cost when it left stock, times the quantity sold now. Where it can be split it shows as Purchase prices, Exchange rates on purchases and Landed costs; the rest as Cost of goods, not split.",
      },
      { name: "Newly sold, No longer sold", meaning: "The whole margin of what was sold in only one of the two periods." },
      { name: "Sales returns, Other credit notes", meaning: "The margin given back with returned goods, and credit notes for price, discount or corrections." },
    ],
    rules: [
      "The parts of a row add up to its change, and the rows to the total.",
      "By customer, prices are compared customer by customer, so selling to one who pays less is mix; by product it is price.",
      "Goods without a known cost stand by themselves, at their sales.",
      "The cost of goods is split for goods received since stock kept its purchases by currency and landed cost, where at least half of a product's cost in each period is known that way. Buying a product from another supplier or in another currency than before counts as purchase price.",
    ],
    related: [
      { route: "/reports/profit-bridge", label: "Profit Bridge" },
      { route: "/reports/gross-margin", label: "Gross Margin" },
    ],
  },
  {
    id: "gross-margin",
    route: "/reports/gross-margin",
    module: "Reports",
    title: "Gross Margin",
    summary: "Net sales less what the goods cost when they left stock, for a period, by product, customer, category, sales person, branch, day, week or month, with the margin in money and as a percentage.",
    who: [{ role: "Anyone with Invoice access", can: "Read the report (it shows what goods cost, so Sales access alone doesn't open it). Excel, PDF and Print need the Invoice export right." }],
    tasks: [
      {
        title: "Read the margin",
        steps: [
          "Choose the Period and, if you need to, a Customer or Sales person.",
          "Pick By product, By customer, By category, By sales person, By branch, By day, By week or By month. The cards show Net sales, Cost of goods, Gross margin (with Gross margin %) and the sales Without a cost.",
          "Click a row to look closer: a product shows who bought it, a category its products, a customer what they bought, a sales person their customers. Remove a filter with its ×.",
        ],
      },
      {
        title: "Follow the gross profit day by day or week by week",
        steps: [
          "Choose the Period (this month, the last 30 days) and By day or By week. Weeks start on the company's first day of the week; days without sales show too, and a week that isn't over is marked.",
          "Read the two charts: the gross margin as bars (paler where the week isn't whole), and the margin as a percentage. Click a day or a week to see what was sold in it.",
          "In Split by, choose Branch or Sales person: each gets a column (the six with the most, the rest under Others), with its gross margin, gross margin % or net sales.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print; the grouping and the filters are printed in the header."] },
    ],
    fields: [
      { name: "Net sales", meaning: "Invoiced less credit notes, before tax, in the company currency, counted as in Sales Analysis." },
      { name: "Cost of goods", meaning: "What each invoice line's goods cost when its dispatch took them out of stock (the average cost then), less the cost given back by returns." },
      { name: "Gross margin", meaning: "Net sales less Cost of goods, worked out only on sales whose cost is known. Gross margin %: the margin out of those sales." },
      { name: "Without a cost", meaning: "Sales whose goods have no known cost: stock held from before costing, or goods sold without a stock issue. They are kept out of the margin so it isn't overstated." },
      { name: "Share of margin", meaning: "The row's part of the period's gross margin." },
    ],
    rules: [
      "Services cost nothing from stock, so their margin is their whole value.",
      "A credit note for returned goods gives back the cost in the same share as the value it credits; a price, discount or correction credit note lowers sales only.",
      "Landed costs added after goods were sold are in the ledger's cost of goods sold but not here.",
      "Sales count on the invoice's day and credit notes on their own: a day with only a return is negative. Gross profit leaves rent, salaries and other costs out; Profit trend (Financial Statements) has them.",
      "While the rows are split by branch or sales person, Compare with shows on the totals only.",
      "If stock costs can't be read, goods show as Without a cost, with a warning. A period can be at most three years.",
    ],
    related: [
      { route: "/reports/sales-analysis", label: "Sales Analysis" },
      { route: "/inventory-report", label: "Inventory Report" },
    ],
  },
  {
    id: "purchase-register",
    route: "/reports/purchase-register",
    module: "Reports",
    title: "Purchase Register",
    summary: "Every vendor bill and debit note in a period, one line each, with net, tax and total in the company currency.",
    who: purchaseReader,
    tasks: [
      {
        title: "Read the register",
        steps: [
          "Choose the Period or set From and To, and a Vendor if you need to.",
          "The cards show Billed, Debit notes, Net purchases and Total with tax; the table lists each document, with debit notes as minus amounts in red.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print. The file has the company header, the period, the vendor and a total line."] },
    ],
    fields: [
      { name: "Net", meaning: "Before tax, in the company currency at the bill's exchange rate (a debit note at its bill's)." },
      { name: "Order / receipt", meaning: "The purchase order and goods receipt a bill was made from, when it was." },
    ],
    rules: [
      "Bills count on their bill date; cancelled and opening bills (from Data Import) are left out.",
      "A debit note counts on its own date when it was applied to a bill. A note for goods sent back before the bill was made is already left out of that bill, so it isn't counted again.",
    ],
    related: [
      { route: "/reports/purchase-analysis", label: "Purchase Analysis" },
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
    ],
  },
  {
    id: "purchase-analysis",
    route: "/reports/purchase-analysis",
    module: "Reports",
    title: "Purchase Analysis",
    summary: "What was bought in a period, by vendor, product or month: goods accepted on goods receipts, less goods sent back for a debit note.",
    who: purchaseReader,
    tasks: [
      {
        title: "Analyse purchases",
        steps: [
          "Choose the Period and, if you need to, a Vendor.",
          "Pick By vendor, By product or By month. The chart shows the top 10 (every month for By month).",
          "Click a row to look closer: a vendor shows what was bought from them, a product who it came from, a month opens its bills in the Purchase Register. Remove a product filter with its ×.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print; the grouping and the filters are printed in the header."] },
    ],
    fields: [
      { name: "Received", meaning: "Accepted quantity at the purchase order line's price after its discount, before tax, on the receipt date, in the company currency." },
      { name: "Sent back", meaning: "Goods returned to the vendor for a debit note, on the return date. Goods sent back for a replacement don't lower purchases." },
      { name: "Quantity", meaning: "By product only: accepted less sent back, in the product's base unit (a CARTON of 24 counts 24)." },
    ],
    rules: [
      "Only accepted goods receipts count; drafts and cancelled receipts are left out.",
      "This is what came in, so it can differ from the Purchase Register while receipts wait for their bills.",
      "An order in another currency uses finance's exchange rate on or before the receipt date; without one its value is left out of the totals, with a warning.",
    ],
    related: [
      { route: "/reports/purchase-register", label: "Purchase Register" },
      { route: "/reports/vendor-performance", label: "Vendor Performance" },
    ],
  },
  {
    id: "open-purchase-orders",
    route: "/reports/open-purchase-orders",
    module: "Reports",
    title: "Open Purchase Orders",
    summary: "Approved, sent and partly received purchase orders with goods still to receive: their value before tax, how late they are, and what is waiting by product.",
    who: purchaseReader,
    tasks: [
      {
        title: "See what is still to come",
        steps: [
          "The report opens on All dates: every open order now. Choose an Order date period or a Vendor to narrow it.",
          "The cards show Open orders (and units to receive), Still to receive, how many are Late and the Ordered value of those orders.",
          "The table lists each order, the most days late first, with what each line still has to receive (for example Hex nuts 10 of 20).",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Still to receive", meaning: "Ordered less accepted on goods receipts, at the order line's price after discount, before tax, in the company currency." },
      { name: "Expected delivery", meaning: "The order's expected delivery date; days late count from it." },
    ],
    rules: [
      "Drafts, cancelled orders and orders closed short are left out.",
      "Rejected goods stay on the order as still to receive.",
    ],
    related: [
      { route: "/purchase-service/orders", label: "Purchase Orders" },
      { route: "/reports/received-not-billed", label: "Goods Received Not Billed" },
    ],
  },
  {
    id: "received-not-billed",
    route: "/reports/received-not-billed",
    module: "Reports",
    title: "Goods Received Not Billed",
    summary: "Accepted goods receipts that no vendor bill covers yet, oldest first: what the vendors will still bill you for.",
    who: purchaseReader,
    tasks: [
      {
        title: "Find receipts waiting for a bill",
        steps: [
          "The report opens on All dates. Choose a Receipt date period or a Vendor to narrow it.",
          "The cards show what is Waiting for a bill (with tax), the value Before tax and how many receipts have waited Over a month.",
          "Make the bill from the receipt on Purchase Invoices when the vendor's invoice arrives.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Net", meaning: "What was accepted, less goods sent back for a debit note, at the purchase order's prices, before tax, in the company currency at the receipt date." },
      { name: "Waiting", meaning: "Days since the receipt date; more than a month shows in red." },
    ],
    rules: [
      "A receipt is billed once; a cancelled bill doesn't count, so its receipt shows here again.",
      "A receipt whose goods all went back for a debit note has nothing to bill and isn't listed.",
      "If finance can't be reached the report says so instead of listing every receipt.",
    ],
    related: [
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
      { route: "/reports/open-purchase-orders", label: "Open Purchase Orders" },
    ],
  },
  {
    id: "vendor-performance",
    route: "/reports/vendor-performance",
    module: "Reports",
    title: "Vendor Performance",
    summary: "How each vendor did in a period: deliveries on time, goods rejected and sent back, how much was bought, and their prices against other vendors for the same products.",
    who: purchaseReader,
    tasks: [
      {
        title: "Compare vendors",
        steps: [
          "Choose the Period (it opens on this quarter) and, if you need to, a Vendor.",
          "The cards show On time and Rejected for all vendors, what was Bought and how many vendors delivered.",
          "The table shows each vendor's purchases, receipts, On time (with the average days late), Rejected, Sent back and Price vs average.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "On time", meaning: "Goods receipts on or before their order's expected delivery date, out of the receipts whose order has one." },
      { name: "Rejected", meaning: "Quantity refused at receipt, out of the quantity received." },
      { name: "Price vs average", meaning: "What the vendor charged against the average price paid to any vendor for the same products in the period, for products bought from more than one vendor. Minus is cheaper." },
    ],
    rules: [
      "Counts accepted goods receipts by receipt date; prices are after discount, before tax, in the company currency.",
      "A vendor whose products nobody else sold you has no price comparison (—).",
    ],
    related: [
      { route: "/reports/purchase-analysis", label: "Purchase Analysis" },
      { route: "/common/vendors", label: "Vendors" },
    ],
  },
  {
    id: "sales-forecast",
    route: "/reports/sales-forecast",
    module: "Reports",
    title: "Sales Forecast",
    summary: "What the pipeline should bring month by month: open deals by their expected close month, weighted by their probability, next to what was won and lost in each month.",
    who: crmReader,
    tasks: [
      {
        title: "Read the forecast",
        steps: [
          "Choose the Close dates (it opens on this month and the five after it) and, if you like, one Owner (or Unassigned).",
          "The cards show the Weighted total, the Open value, what was Won, and the open deals whose close date has passed.",
          "Each row is a month: open deals and their value, Weighted, Won (with the number of deals) and Lost.",
          "Months with a revenue target show it too: how much of it is won, and how much is expected with the weighted deals. The bars show won and weighted, and a line where the target is.",
          "Choose a team as the Owner to compare the team's targets with its deals.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Weighted", meaning: "Each open deal's amount × its probability (the stage's default from CRM Settings when the deal has none), added up." },
      { name: "Target", meaning: "The month's revenue targets from Sales → Sales Targets, of the people the report is about. Reached: what is won of it." },
      { name: "Expected", meaning: "Won and weighted together, in percent of the target. The card counts only the months that have a target." },
      { name: "Close date passed", meaning: "Open deals whose expected close date is before today, whatever the period: move them on, or set a new date." },
    ],
    rules: [
      "Money is in the company's currency at the latest exchange rate; deals in a currency without a rate are counted but left out of the sums, and named above the cards.",
      "Open deals without a close date aren't in any month; their number and value are shown under the chart.",
      "When CRM Settings shows sales people only their own, the figures count only the deals you can see, and only your target, or your team's.",
      "A target counts for the login its sales person is linked to in Sales Persons. Targets of sales persons without a login are named above the cards and don't count.",
      "If the targets can't be read, the report says so and shows the rest.",
      "With more than one pipeline, choose one under Pipeline to count only its deals. Targets aren't shown then: they are for all pipelines together.",
    ],
    related: [
      { route: "/opportunities", label: "Deals" },
      { route: "/sales-targets", label: "Sales Targets", why: "Where the targets are set." },
      { route: "/reports/sales-team", label: "Sales Team Performance" },
    ],
  },
  {
    id: "sales-team",
    route: "/reports/sales-team",
    module: "Reports",
    title: "Sales Team Performance",
    summary: "Each owner's results: leads added and converted, deals won and their value, win rate, and the pipeline they still hold.",
    who: crmReader,
    tasks: [
      {
        title: "Compare the team",
        steps: [
          "Choose the Period (it opens on this quarter).",
          "The cards show the team's Won value, Win rate, Conversion and Open pipeline.",
          "Each row is an owner (and Unassigned): Leads, Conversion, Deals won, Won value, Win rate and Open pipeline with its weighted value.",
          "When there are revenue targets, each owner's Target and how much of it is won. Choose a Team to see only its people.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Conversion", meaning: "Of the leads added in the period, the share that are customers now." },
      { name: "Win rate", meaning: "Deals won out of deals won and lost in the period." },
      { name: "Open pipeline", meaning: "Every deal still open today, whatever the period, with its weighted value." },
      { name: "Target", meaning: "The revenue targets of the whole months the period touches, from Sales → Sales Targets. All dates have no target." },
    ],
    rules: [
      "A deal counts in the period it was won or lost; a lead in the one it was added. The owner is the record's owner now.",
      "Money is in the company's currency at the latest exchange rate.",
      "When CRM Settings shows sales people only their own, a sales person sees only their own row (and Unassigned), and a manager their team's.",
      "Someone with a target and no deals yet has a row too.",
      "With more than one pipeline, choose one under Pipeline to count only its deals. Leads are in no pipeline, so they all still count, and targets aren't shown then: they are for all pipelines together.",
    ],
    related: [
      { route: "/crm-settings", label: "CRM Settings" },
      { route: "/sales-targets", label: "Sales Targets", why: "Where the targets are set." },
      { route: "/reports/win-loss", label: "Win / Loss Reasons" },
    ],
  },
  {
    id: "crm-team-results",
    route: "/reports/crm-teams",
    module: "Reports",
    title: "Results by Team",
    summary: "Each sales team's results with those of the teams under it: leads added and converted, deals won and their value, win rate, and the pipeline still open.",
    who: crmReader,
    tasks: [
      {
        title: "Compare teams",
        steps: [
          "Choose the Period (it opens on this quarter).",
          "Each row is a team with the teams under it, which follow. When a team has teams under it, a row for the team itself shows what its own people did.",
          "The last row is what is in no team. If you see only some records, it is everything else you can see.",
        ],
      },
      {
        title: "Export or print",
        steps: [
          "Click Excel, PDF or Print.",
        ],
      },
    ],
    fields: [
      { name: "Conversion", meaning: "Of the leads added in the period, the share that are customers now." },
      { name: "Win rate", meaning: "Deals won out of deals won and lost in the period." },
      { name: "Open pipeline", meaning: "Every deal still open today, whatever the period, with its weighted value." },
      { name: "Target", meaning: "The revenue targets of the team's people and of the teams under it, for the whole months the period touches." },
    ],
    rules: [
      "A lead or deal counts in the team its owner is a member of now, or else in the one they manage.",
      "Only the leads and deals you can see count, as on the CRM pages: a manager gets rows for the teams they manage.",
      "Money is in the company's currency at the latest exchange rate.",
      "With more than one pipeline, choose one under Pipeline to count only its deals. Leads are in no pipeline, so they all still count, and targets aren't shown then: they are for all pipelines together.",
    ],
    related: [
      { route: "/crm-teams", label: "Teams" },
      { route: "/sales-targets", label: "Sales Targets", why: "Where the targets are set." },
      { route: "/reports/sales-team", label: "Sales Team Performance", why: "The same results person by person; choose a team to see only its people." },
      { route: "/reports/crm-territories", label: "Results by Territory" },
    ],
  },
  {
    id: "crm-territory-results",
    route: "/reports/crm-territories",
    module: "Reports",
    title: "Results by Territory",
    summary: "Each territory's results: leads added and converted, deals won and their value, win rate, and the pipeline still open, with what falls in no territory last.",
    who: crmReader,
    tasks: [
      {
        title: "Compare territories",
        steps: [
          "Choose the Period (it opens on this quarter).",
          "Each row is a territory, also one with nothing in it yet; No territory is what none covers.",
        ],
      },
      {
        title: "Export or print",
        steps: [
          "Click Excel, PDF or Print.",
        ],
      },
    ],
    fields: [
      { name: "Conversion", meaning: "Of the leads added in the period, the share that are customers now." },
      { name: "Win rate", meaning: "Deals won out of deals won and lost in the period." },
      { name: "Open pipeline", meaning: "Every deal still open today, whatever the period, with its weighted value." },
    ],
    rules: [
      "A lead or deal counts in the territory it falls in now.",
      "Only the leads and deals you can see count, as on the CRM pages.",
      "Money is in the company's currency at the latest exchange rate.",
      "With more than one pipeline, choose one under Pipeline to count only its deals; leads are in no pipeline, so they all still count.",
    ],
    related: [
      { route: "/crm-territories", label: "Territories" },
      { route: "/reports/sales-team", label: "Sales Team Performance" },
    ],
  },
  {
    id: "lead-sources",
    route: "/reports/lead-sources",
    module: "Reports",
    title: "Lead Sources",
    summary: "Which sources bring business: leads added from each source, how many became customers, how many were lost, and the value of the deals won from them.",
    who: crmReader,
    tasks: [
      {
        title: "Compare sources",
        steps: [
          "Choose when the leads were added (it opens on this year) and, if you like, one Owner.",
          "Each row is a source: Leads, Converted, Conversion, Lost and Won value (with the number of deals).",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    rules: [
      "A lead's won deals are those on the lead, or on the customer it became, whenever they were won.",
      "The sources are the company's list in CRM Settings; leads without one are under No source.",
      "Leads from the website form have the source Website when it is on the list.",
      "With more than one pipeline, choose one under Pipeline to count only its deals in Won value; leads are in no pipeline, so they all still count.",
    ],
    related: [
      { route: "/leads", label: "Leads" },
      { route: "/crm-settings", label: "CRM Settings" },
    ],
  },
  {
    id: "tender-results",
    route: "/reports/tender-results",
    module: "Reports",
    title: "Tender Results",
    summary: "How you do in tenders: won and lost in a period, against which competitors, how their prices compared with yours, and why tenders were lost.",
    who: crmReader,
    tasks: [
      {
        title: "See who you lose to",
        steps: [
          "Choose the Period (it opens on this year). Tenders count on the day of their result.",
          "The cards show the Win rate, the value Won and Lost, and what still waits for a result.",
          "By competitor shows how often you met each one, who won, and their price against yours.",
          "Why lost adds up the reasons; Tenders lists each result. Click a tender number to open it.",
        ],
      },
      { title: "Export or print", steps: ["Choose a view, then click Excel, PDF or Print."] },
    ],
    rules: [
      "Win rate counts won and lost tenders only; no bid and cancelled ones are counted below the chart.",
      "A competitor shows only when written down on the tender, with its price when you know it.",
      "Their price against ours is the average difference over the tenders where both prices are known: −8% means they were 8% cheaper.",
      "Totals are in the company's currency; a tender in a currency without an exchange rate is left out of them, and a note says so.",
    ],
    related: [
      { route: "/tenders", label: "Tenders", why: "Where results and competitors are written down." },
      { route: "/reports/win-loss", label: "Win / Loss Reasons" },
    ],
  },
  {
    id: "win-loss",
    route: "/reports/win-loss",
    module: "Reports",
    title: "Win / Loss Reasons",
    summary: "Why business is won and lost: the deals won and lost in a period, the reasons given for the lost ones, and the leads marked Lost with their reasons.",
    who: crmReader,
    tasks: [
      {
        title: "See why deals are lost",
        steps: [
          "Choose the Period (it opens on this quarter) and, if you like, one Owner.",
          "The cards show the Win rate, the value Won and Lost, and the leads lost.",
          "The chart and table give each reason with its count, share and value.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
      {
        title: "See what keeps coming back (Lost deal themes)",
        steps: [
          "An administrator turns on Lost deal themes under Company → Smart checks. You need to see all deals.",
          "Click Show in the Lost deal themes box. The table compares the last 90 days with the year before; a theme marked rising has grown clearly.",
          "What stands out names a product, sales person or competitor that loses more often for one reason than the rest. Who won instead lists the competitors.",
          "Click a line to see the latest deals behind it, with their notes.",
          "When some notes say why in words the fixed list doesn't know, the box offers Sort with AI. AI sorts the notes of the last 90 days into the same reasons, each with the note's own words; click a reason to see its deals. It counts as one AI use and needs AI switched on in Company Settings. Only the notes are sent, without e-mail addresses or phone numbers, never the deal, customer or sales person. A reason without words found in the note is left out, and nothing is saved or added to the table.",
        ],
      },
      {
        title: "See why leads are lost (Lost lead reasons)",
        steps: [
          "The same smart check, Lost deal themes, shows a second box, Lost lead reasons. Click Show. The table gives each reason for the last 90 days and the year before.",
          "Sources and campaigns that lose more leads names those that lose clearly more of their leads than the others.",
          "Lost without being contacted counts the lost leads with no call, meeting or message of yours logged and no follow-up done. Click it to see the latest and open them.",
        ],
      },
    ],
    fields: [{ name: "Share", meaning: "For deals: of the deals won and lost in the period. For leads: of the leads lost in it." }],
    rules: [
      "The reasons are the company's Lost reasons in CRM Settings, asked whenever a lead or deal is marked Lost. Older records without one are under No reason given.",
      "A lead's value is its expected value, in the company's currency.",
      "Lost deal themes reads the reason picked and the words in the note, in English or Arabic. A deal can count under several themes, and the box always covers the last 15 months, whatever Period says.",
      "Lost lead reasons reads only the reason picked, not the lead's notes, which mostly hold the enquiry itself. A lead counts on the day it was last changed.",
      "While Lost deal themes is on, the CRM admins are told in the bell, once a month, when a reason for lost deals or lost leads has started rising. Each reason is told once, and again only after a month in which it wasn't rising.",
      "With more than one pipeline, choose one under Pipeline to count only its deals; leads are in no pipeline, so the lost leads all still count.",
    ],
    related: [
      { route: "/reports/sales-team", label: "Sales Team Performance" },
      { route: "/crm-settings", label: "CRM Settings" },
    ],
  },
  {
    id: "crm-activity",
    route: "/reports/crm-activity",
    module: "Reports",
    title: "Activity by Sales Person",
    summary: "What each sales person did in a period: calls, meetings, emails and messages logged, tasks completed and promises to pay taken, with the tasks overdue for them now, against the weekly targets in CRM Settings.",
    who: crmReader,
    tasks: [
      {
        title: "See who is doing the work",
        steps: [
          "Choose the Period (it opens on this month) and, if you like, one Sales person.",
          "The cards show the calls, meetings and tasks done with their targets for the period, and the tasks overdue now.",
          "The chart shows the activity day by day (week by week for periods longer than a month); the table shows each person against their targets.",
        ],
      },
      { title: "Set the targets", steps: ["In CRM Settings → Weekly activity targets, enter the calls, meetings and tasks each person should do in a week.", "Click Save."], who: "CRM admin" },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Calls / Meetings / Emails / Messages", meaning: "Interactions the person logged in the period (a video call counts as a meeting; chat, SMS and social media as messages)." },
      { name: "Tasks done", meaning: "Tasks assigned to the person and completed in the period." },
      { name: "% next to a number", meaning: "Against the weekly target × the weeks in the period: green at 100%, amber from 60%, red below." },
    ],
    rules: [
      "An interaction counts for whoever logged it; a task for whoever it is assigned to.",
      "Only the records you can see count, as on the CRM pages.",
    ],
    related: [
      { route: "/activities", label: "Tasks" },
      { route: "/communication-history", label: "Interactions" },
      { route: "/crm-settings", label: "CRM Settings" },
    ],
  },
  {
    id: "crm-documents",
    route: "/reports/crm-documents",
    module: "Reports",
    title: "Expiring Customer Documents",
    summary: "The trade licences, VAT certificates, contracts and other documents kept with customers, leads and deals that expire soon or have already expired, soonest first, so the renewed copies are asked for in time.",
    who: crmReader,
    tasks: [
      {
        title: "See what needs renewing",
        steps: [
          "Choose Expiring within (it opens on 60 days) and, if you like, one Kind of document or what it Belongs to.",
          "The cards count the documents already expired and those expiring within 30 days.",
          "Click the name under Belongs to to open that customer, lead or deal; Download opens the file.",
        ],
      },
      {
        title: "Keep a document",
        steps: [
          "Customers: open the customer, then the Documents tab. Leads and deals: click the row in the list; the details panel has Documents.",
          "Click Add document, choose the kind, enter the number and the issue and expiry dates, and attach the file (PDF, picture, Word or Excel, up to 10 MB).",
          "When the renewed copy arrives, add it as a new document of the same kind with its new expiry date: the old one leaves this list and its reminder closes.",
        ],
      },
      { title: "Choose the reminder days", steps: ["In CRM Settings → Document reminders, enter the days before expiry, e.g. 60, 30, 7.", "Click Save."], who: "CRM admin" },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Expires", meaning: "The document's expiry date, and how many days are left (or how long ago it expired)." },
      { name: "Status", meaning: "Expired (red), expiring within 30 days (amber), or valid." },
      { name: "Belongs to", meaning: "The customer, lead or deal the document is kept with." },
    ],
    rules: [
      "A lead's or deal's owner gets the bell reminders; for a customer's document, whoever added it and the CRM admins.",
      "A lead's documents move to its customer when the lead is converted.",
      "A customer, lead or deal with documents can't be deleted until its documents are.",
      "Only the records you can see are listed, as on the CRM pages.",
    ],
    related: [
      { route: "/opportunities", label: "Deals" },
      { route: "/leads", label: "Leads" },
      { route: "/crm-settings", label: "CRM Settings" },
    ],
  },
  {
    id: "ticket-report",
    route: "/reports/tickets",
    module: "Reports",
    title: "Ticket Report",
    summary: "The service tickets opened in a period: how many, how soon they got a first answer and were resolved, how many opened again after resolving and, when the company has service levels, how many were answered and resolved in time. By category, priority, how they came in, who works on them, customer, product and week or month.",
    who: crmReader,
    tasks: [
      {
        title: "See how support is doing",
        steps: [
          "Choose the Period (it opens on this month) and, if you like, who the tickets are Assigned to: a person, a team or Unassigned.",
          "The cards show the tickets opened, how many are resolved and still open, the time to the first answer and to resolving, and how many opened again.",
          "Pick a view (By category, By priority, By how it came in, By who works on it, By customer, By product, or week by week) to see its bars and its table.",
        ],
      },
      {
        title: "List one group's tickets",
        steps: [
          "In the view's table, click a group's name, e.g. Repair: the ticket list below shows only its tickets.",
          "Click the Only: chip above the list (or the name again) to show all of them.",
          "Click a ticket number to open the ticket.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print: you get the ticket list as shown (only the chosen group's, if you chose one)."] },
    ],
    fields: [
      { name: "First answer", meaning: "From opening to the first comment, move to another status or answer to the customer (resolving counts too), read as the service levels read it." },
      { name: "Time to resolve", meaning: "From opening to resolving (or closing, if it was never resolved). A ticket opened again counts to its last resolving." },
      { name: "Half got it within this", meaning: "The big figure is the median: half the tickets took less, half more. The average is under it; one very late ticket pulls the average up, not the median." },
      { name: "Opened again", meaning: "Tickets moved back to work after being resolved or closed, by staff or because the customer wrote again." },
      { name: "Answered in time / Resolved in time", meaning: "Of the tickets with a service level, the share whose clock finished on time. A clock still running past its time counts as late." },
    ],
    rules: [
      "A ticket counts in the period it was opened in; what happened to it since (answers, resolving) counts too.",
      "Times are calendar hours, nights and weekends included.",
      "A period of up to 92 days goes week by week, a longer one (or All dates) month by month.",
      "Service level figures show only when the company has service levels for tickets.",
      "Only the tickets you can see on the Service tickets page count.",
    ],
    related: [
      { route: "/tickets", label: "Service tickets" },
      { route: "/reports/crm-activity", label: "Activity by Sales Person" },
    ],
  },
  {
    id: "visit-report",
    route: "/reports/visits",
    module: "Reports",
    title: "Visit Report",
    summary: "The field sales visits planned for a period: how many were made, missed or cancelled, how long people stayed, and how often they checked in far from the customer. By person, by customer or lead, and by day, week or month.",
    who: [{ role: "Anyone with CRM access", can: "Read the report, for the visits they can see. Excel, PDF and Print need the CRM export right." }],
    tasks: [
      {
        title: "See how the visits went",
        steps: [
          "Choose the Period (it opens on this month) and, if you like, Whose visits: a person or a team.",
          "The cards show the visits planned, the share made, those missed, the time on site, the check-ins far away, and how many customers and leads were visited.",
          "Pick a view (By person, By customer or lead, or day by day) to see its bars and its table.",
        ],
      },
      {
        title: "List one person's or customer's visits",
        steps: [
          "In the view's table, click a name: the list below shows only those visits, with the times, the distance and the outcome.",
          "Click the day to open it on Visits, or Map to see that person's round on the Visit map.",
          "Click the Only: chip above the list (or the name again) to show all of them.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print: you get the visits as listed (only the chosen group's, if you chose one)."] },
      {
        title: "Look at unusual visits",
        steps: [
          "Switch on Visits to look at under Company → Smart checks.",
          "Click Show in its box: who, which visits, and why. It follows the Period and Whose visits you chose.",
        ],
      },
    ],
    fields: [
      { name: "Visits made", meaning: "Checked in, whether checked out or not. The share counts those due: made or missed. Cancelled visits and those still to come are left out." },
      { name: "Missed", meaning: "The day passed without a check-in." },
      { name: "Time on site", meaning: "From check-in to check-out. The figure is the median: half stayed longer. The average is under it; a check-out forgotten until the next day pulls the average up, not the median." },
      { name: "Checked in far away", meaning: "More than 300 m from the customer's or lead's usual place, which is learnt at the first check-in there." },
    ],
    rules: [
      "A visit counts on the day it was planned for.",
      "A period of up to 31 days goes day by day, up to 92 days week by week, a longer one month by month. One year at most.",
      "Only the visits you can see on the Visits page count. The report says how far from the usual place people checked in, not where.",
      "The newest 5,000 visits are listed and exported. If there are more, the figures still count them all and the page says how many are not listed.",
    ],
    related: [
      { route: "/crm-visit-map", label: "Visit map", why: "One day on a map." },
      { route: "/crm-visits", label: "Visits" },
      { route: "/reports/crm-activity", label: "Activity by Sales Person" },
    ],
  },
  {
    id: "day-book",
    route: "/reports/day-book",
    module: "Reports",
    title: "Day Book",
    summary: "Every journal entry in the ledger for a period, oldest first, with each one's debit and credit lines: automatic postings from documents and entries made by hand.",
    who: financeReader,
    tasks: [
      {
        title: "Read the day book",
        steps: [
          "Choose the Period (at most a year) and, if you need to, a Source such as Customer receipt or Vendor bill.",
          "Each row is one entry: its number and source, then its lines, debits first (Dr) and credits indented (Cr), with the cost centre when there is one.",
          "The cards show the number of Entries, the Debits and the Credits, which should be equal.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print. The file has one row per line, so every debit and credit is there."] },
    ],
    rules: ["Amounts are in the company currency, as posted.", "The day book covers at most a year; use a shorter period for a busy company."],
    related: [
      { route: "/journalEntries", label: "Journal Entries" },
      { route: "/generalLedger", label: "General Ledger" },
    ],
  },
  {
    id: "cash-bank-book",
    route: "/reports/cash-bank-book",
    module: "Reports",
    title: "Cash & Bank Book",
    summary: "One cash box's or bank account's money in and out for a period, with the opening balance, the balance after each line and the closing balance: the cash book or the bank book.",
    who: financeReader,
    tasks: [
      {
        title: "Read a book",
        steps: [
          "Choose the Cash box or bank (it opens on the default account) and the Period.",
          "The cards show the Opening balance, Received, Paid and the Closing balance.",
          "Each line shows its Particulars (the other accounts of the entry, such as Receivables or Rent), the entry and its source, what was Received or Paid, and the Balance after it.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print. The file starts with the opening balance and ends with the totals and the closing balance."] },
    ],
    fields: [
      { name: "Balance", meaning: "The account's balance in the books after the line: its opening balance plus everything posted to it." },
      { name: "Own currency", meaning: "For an account in another currency, each amount and balance also shows in that currency, under the company-currency one." },
    ],
    rules: ["The balances are the same as Bank & Cash shows as Balance in books."],
    related: [
      { route: "/bankAccounts", label: "Bank & Cash" },
      { route: "/reports/receipts-payments", label: "Receipts & Payments" },
    ],
  },
  {
    id: "receipts-payments",
    route: "/reports/receipts-payments",
    module: "Reports",
    title: "Receipts & Payments",
    summary: "All the money that came in and went out of every cash box and bank account in a period, and what it was for: customer receipts, vendor payments, expenses, payroll and so on.",
    who: financeReader,
    tasks: [
      {
        title: "See where the money went",
        steps: [
          "Choose the Period and, if you need to, one Cash box or bank.",
          "The cards show Received, Paid, the Net and the Transfers between your own accounts.",
          "By what it was for adds up each kind of movement; the table lists every line with its account and particulars.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "For", meaning: "Where the entry came from: Customer receipt, Vendor payment, Expense or income, Payroll, Journal entry and so on." },
      { name: "Transfer", meaning: "Money moved between two of your own cash boxes or bank accounts. It is listed but not counted as received or paid." },
    ],
    rules: ["Amounts are in the company currency, as posted to the ledger."],
    related: [
      { route: "/reports/cash-bank-book", label: "Cash & Bank Book" },
      { route: "/paymentReceipts", label: "Payment Receipts" },
    ],
  },
  {
    id: "customer-ledger",
    route: "/reports/customer-ledger",
    module: "Reports",
    title: "Customer Ledger",
    summary: "One customer's account for a period: the opening balance, every invoice, payment, credit note and reversal, and the balance after each, in the documents' own currency.",
    who: financeReader,
    tasks: [
      {
        title: "Read a customer's ledger",
        steps: [
          "Choose the Customer and the Period (it opens on this year).",
          "The cards show the Opening balance, the Debits (invoiced), the Credits (received and credited) and the Closing balance the customer owes.",
          "A customer with documents in several currencies has one ledger for each: choose the Currency.",
          "Grey lines are shown for reference and don't change the balance.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print to send the customer their statement."] },
    ],
    rules: ["It is the same statement as on Accounts Receivable, with a running balance and export.", "WhatsApp sends this statement as a PDF to the customer's WhatsApp (the phone on the customer to start with); it needs the export right and the right to create invoices."],
    related: [
      { route: "/accountsReceivable", label: "Accounts Receivable" },
      { route: "/reports/vendor-ledger", label: "Vendor Ledger" },
    ],
  },
  {
    id: "vendor-ledger",
    route: "/reports/vendor-ledger",
    module: "Reports",
    title: "Vendor Ledger",
    summary: "One vendor's account for a period: the opening balance, every bill, debit note, payment and advance, and what you owe after each, in the documents' own currency.",
    who: financeReader,
    tasks: [
      {
        title: "Read a vendor's ledger",
        steps: [
          "Choose the Vendor and the Period (it opens on this year).",
          "The cards show the Opening balance, the Debits (paid and debited), the Credits (billed) and the Closing balance you owe.",
          "Grey lines are shown for reference only: an advance used on a bill, a debit note already left out of its bill, a cancelled cheque.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print, for example to agree balances with the vendor."] },
      {
        title: "Compare it with the vendor's own statement",
        steps: [
          "Switch on Vendor statement match under Company → Smart checks (a company administrator does this once).",
          "Choose the vendor and click Compare with their statement, then choose their Excel or CSV file, or a PDF or photo when AI features are on.",
          "For Excel or CSV, check which column is which. For a PDF or photo, AI reads the lines: look at the yellow ones, such as an amount that doesn't lead to the balance printed next to it, and correct them.",
          "Statement in several files or photos: click Add more pages for each of the others.",
          "Click Compare. The list shows what isn't in your books, what isn't on their statement and what has another amount; nothing is saved or posted.",
        ],
      },
    ],
    rules: [
      "Bills count on their bill date, opening bills (from Data Import) included; cancelled, void and rejected bills don't.",
      "Payments awaiting approval or rejected don't count. An advance lowers what you owe when it is paid; using it on a bill only moves it.",
      "If the vendor's documents are in more than one currency, the report says so.",
    ],
    related: [
      { route: "/accountsPayable", label: "Accounts Payable" },
      { route: "/vendorPayments", label: "Vendor Payments" },
    ],
  },
  {
    id: "expenses-by-account",
    route: "/reports/expenses",
    module: "Reports",
    title: "Expenses by Account",
    summary: "What every expense account took in a period, by account, category, cost centre or month, with each one's breakdown and share.",
    who: financeReader,
    tasks: [
      {
        title: "Analyse expenses",
        steps: [
          "Choose the Period and, if you need to, a Cost centre (or No cost centre).",
          "Pick By account, By category, By cost centre or By month. Each row shows its breakdown: an account by cost centre, a category, cost centre or month by account.",
          "Click a row to look closer: an account shows its months, a cost centre its accounts.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Amount", meaning: "Debits less credits on expense accounts, in the company currency; refunds and corrections lower it." },
      { name: "Without a cost centre", meaning: "Expense lines not charged to a cost centre." },
      { name: "One-off", meaning: "The part of the amount from entries, bills or expenses marked one-off; shown when there are some." },
    ],
    rules: ["Year-end closing entries are left out.", "Cost of goods sold is an expense account, so it is included."],
    related: [
      { route: "/costCentres", label: "Cost Centres" },
      { route: "/financialStatements", label: "Financial Statements" },
    ],
  },
  {
    id: "delivery-cost",
    route: "/reports/delivery-cost",
    module: "Reports",
    title: "Delivery Cost",
    summary: "Your own fleet in a period: trips, kilometres and deliveries per vehicle, driver, route or customer, and what each vehicle cost per delivery and per km.",
    who: [{ role: "Delivery staff (Delivery view right)", can: "Trips and deliveries. The cost columns also need the Finance (Invoice) view right." }],
    tasks: [
      {
        title: "Set up vehicle costs",
        steps: [
          "In Finance → Cost Centres make one cost centre per vehicle (or per group of vehicles).",
          "On Vehicles, choose each vehicle's Cost centre.",
          "Charge the vehicle's fuel, repairs, insurance and driver costs to that cost centre when you record expenses and bills.",
        ],
      },
      {
        title: "Read the report",
        steps: [
          "Choose the Period.",
          "Pick By vehicle, By driver, By route or By customer. By vehicle adds Cost, Cost / delivery and Cost / km.",
          "The cards show trips and km, deliveries (with how many have proof of delivery), failed deliveries and the fleet cost.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Trips / Distance", meaning: "Trips started in Driver Mode in the period and the kilometres their GPS recorded." },
      { name: "Delivered / Partly / Failed", meaning: "Delivery orders whose last status in the period was delivered, partly delivered, or returned / cancelled on the road with a reason." },
      { name: "Cost", meaning: "What the vehicle's cost centre's expense accounts took in the period." },
      { name: "Cost / delivery", meaning: "Cost divided by the vehicle's delivered, partly delivered and failed deliveries." },
    ],
    rules: [
      "A delivery counts in the period its last status changed in.",
      "A vehicle without a cost centre shows no cost; a parked vehicle still shows its cost.",
      "Kilometres come only from trips in Driver Mode, which needs HTTPS for GPS.",
    ],
    related: [
      { route: "/reports/failed-deliveries", label: "Failed Deliveries" },
      { route: "/vehicle", label: "Vehicles" },
      { route: "/costCentres", label: "Cost Centres" },
    ],
  },
  {
    id: "failed-deliveries",
    route: "/reports/failed-deliveries",
    module: "Reports",
    title: "Failed Deliveries",
    summary: "Deliveries that came back or were cancelled on the road in a period: why, by which driver, on which route and vehicle, for which customer, and whether they went out again.",
    who: [{ role: "Delivery and sales staff (Delivery view right)", can: "The whole report. The re-delivery cost also needs the Finance (Invoice) view right." }],
    tasks: [
      {
        title: "Find what goes wrong",
        steps: [
          "Choose the Period.",
          "By reason shows the reasons drivers gave, most frequent first; By driver, By route, By customer and By vehicle show who and where fails most.",
          "The list below has every failed delivery with its reason, driver, vehicle, route and whether it was sent again.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Failed", meaning: "Returned, or cancelled on the road with a reason (a planner's own cancel is left out)." },
      { name: "Sent again on", meaning: "The next delivery order made for the same sales order; Not yet when there is none." },
      { name: "Re-delivery cost (estimate)", meaning: "The vehicle's cost per delivery in the period, for each failed delivery." },
    ],
    rules: ["Reasons are grouped whatever their capitals and spaces.", "Drivers give the reason in Driver Mode when they tap Not delivered."],
    related: [
      { route: "/reports/delivery-cost", label: "Delivery Cost" },
      { route: "/deliveryStatus", label: "Delivery Status" },
      { route: "/driver", label: "Driver Mode" },
    ],
  },
  {
    id: "fuel-co2",
    route: "/reports/fuel-co2",
    module: "Reports",
    title: "Fuel and CO2",
    summary: "An estimate of the fuel burnt on the trips driven with Driver Mode and the CO2 it gave in a period, by vehicle, driver, route, customer and month, from the GPS kilometres of each trip.",
    who: [{ role: "Delivery staff (Delivery view right)", can: "The whole report. Changing the CO2 factors on the Fuel page needs the Delivery change right." }],
    tasks: [
      {
        title: "Get the figures right first",
        steps: [
          "On Vehicles, set each vehicle's Fuel type and its Expected use per 100 km.",
          "Have drivers use Driver Mode on every trip, so the kilometres are recorded by GPS.",
          "Enter fuel on the Fuel page and tick Filled to the top on full tanks: after three full tanks the vehicle's real use replaces the expected one.",
          "For electric vehicles, enter your grid's CO2 factor on the Fuel page (CO2 factors).",
        ],
      },
      {
        title: "Read the report",
        steps: [
          "Choose the Period.",
          "Pick By vehicle, By driver, By route, By customer or By month. By vehicle also says each vehicle's use per 100 km and how it was found.",
          "The cards show the CO2, the kilometres, the fuel used and the CO2 per delivery.",
          "The yellow box lists the trips left out and why, with the vehicles to fix.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Fuel used", meaning: "GPS km × the vehicle's use per 100 km, in litres, kg (CNG) or kWh (electric)." },
      { name: "CO2", meaning: "The fuel used × the CO2 factor of its fuel: burning the fuel only, not making or carrying it." },
      { name: "Use / 100 km", meaning: "The real use from full tanks once three are measured; until then the expected use set on the vehicle, and the report says so." },
      { name: "kg CO2 / delivery", meaning: "The CO2 of the trips that could be worked out, over their deliveries." },
    ],
    rules: [
      "A trip's total is shared over its run's deliveries by the km to each stop; without a run or without map pins, equally over the deliveries made while it was on the road.",
      "A trip counts in the period it started in.",
      "Trips without GPS km, vehicles without a fuel type or any known use, and fuels without a CO2 factor are left out, counted and named, never guessed.",
      "Deliveries by transporters, or without a recorded trip, have no CO2 here: they are counted in the grey box, by transporter.",
      "Figures are for information and are not posted to finance.",
    ],
    related: [
      { route: "/reports/co2-statement", label: "CO2 Statement" },
      { route: "/fuel", label: "Fuel" },
      { route: "/reports/delivery-cost", label: "Delivery Cost" },
      { route: "/delivery-runs", label: "Delivery Runs" },
    ],
  },
  {
    id: "co2-statement",
    route: "/reports/co2-statement",
    module: "Reports",
    title: "CO2 Statement",
    summary: "One page for a year: the CO2 of your deliveries, for the whole company or one customer, beside the year before, with the method and the factors.",
    who: [{ role: "Delivery staff (Delivery view right)", can: "Read the statement. Excel, PDF and Print need the Delivery export right." }],
    tasks: [
      {
        title: "Make the company's statement",
        steps: [
          "Choose the Year: financial years first, and calendar years too when yours doesn't start in January.",
          "Read Key figures: the CO2, distance, fuel and deliveries of the year, the year before, and the change.",
          "Read What the figures cover before you send it: what is left out, and how much comes from the vehicles' real use.",
          "Click PDF for one page to send, or Excel for the figures.",
        ],
      },
      {
        title: "Answer a customer who asks for their CO2",
        steps: [
          "Choose the Customer: the list has those delivered to on a trip in the year.",
          "The page then shows only their part of each trip. Click PDF and send it to them.",
        ],
      },
    ],
    fields: [
      { name: "Change", meaning: "This year against the year before, in %. For CO2 and fuel, less is green." },
      { name: "kg CO2 / delivery", meaning: "The fairest figure to compare when you delivered more or less than last year." },
      { name: "Factor", meaning: "The kg of CO2 one litre, kg or kWh gives, with where the figure comes from. Set on the Fuel page." },
    ],
    rules: [
      "A year that isn't over ends today and is compared with the same days a year earlier.",
      "When the year before has trips only from its second month or later, the totals are not compared; the figures per delivery and per km still are.",
      "Both years use today's CO2 factors, so a change comes from the driving and the vehicles.",
      "A trip's CO2 is shared over its deliveries as in the Fuel and CO2 report, so the customers' statements never add up to more than the company's.",
      "Deliveries by transporters, or without a recorded trip, have no CO2 here: they are counted and named.",
      "It is an estimate for information, not a certified or audited carbon footprint: the statement says so.",
    ],
    related: [
      { route: "/reports/fuel-co2", label: "Fuel and CO2" },
      { route: "/fuel", label: "Fuel" },
    ],
  },  {
    id: "headcount",
    route: "/reports/headcount",
    module: "Reports",
    title: "Headcount",
    summary: "How many people the company had at the start and end of a period, who joined and who left, by department and month, and the turnover.",
    who: [{ role: "HR and managers (HRM approve right)", can: "Read the report. Excel, PDF and Print need the HRM export right." }],
    tasks: [
      {
        title: "Read the headcount",
        steps: [
          "Choose the Period (it opens on this year) and, if you need to, a Department.",
          "The cards show the Opening and Closing headcount, the Joiners, the Leavers and the Turnover, with the closing headcount by employment type.",
          "The chart shows the headcount at each month's end; the table shows each department; Joiners and Leavers list the people, with each leaver's months of service.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print for the department table."] },
    ],
    fields: [
      { name: "Turnover", meaning: "Leavers out of the average of the opening and closing headcount, in %." },
      { name: "Leaving date", meaning: "The last working day, or the exit date when there is none." },
    ],
    rules: [
      "Filter by Location too (the employee's location now), alone or with a department.",
      "Someone counts from their joining date to their leaving date; opening + joiners − leavers = closing.",
      "An employee made inactive without an exit date can't be placed, so they are left out, with a note saying how many.",
    ],
    related: [
      { route: "/employeeRecords", label: "Employees" },
      { route: "/reports/payroll-register", label: "Payroll Register" },
    ],
  },
  {
    id: "payroll-register",
    route: "/reports/payroll-register",
    module: "Reports",
    title: "Payroll Register",
    summary: "What each employee was paid in the months of a period, from the payroll runs: gross, deductions, net pay and the employer's contributions, by employee, department or month.",
    who: [{ role: "HR and managers (HRM approve right)", can: "Read the report. Excel, PDF and Print need the HRM export right." }],
    tasks: [
      {
        title: "Read the register",
        steps: [
          "Choose the Period (its months count) and, if you need to, a Department.",
          "Pick By employee, By department or By month. For employees and departments the table shows each month's net pay.",
          "The cards show Gross, Deductions (with loss of pay), Net pay and Employer contributions.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print; the file has every month's net pay."] },
    ],
    fields: [
      { name: "Employer contributions", meaning: "What the company pays on top of gross pay: employer PF and ESI, and the employer's share of Gulf pension and social insurance." },
    ],
    rules: [
      "Filter by Location too, and group By location or By department and location. Each salary counts in the location it was paid in (recorded with the salary, like the department); salaries paid before locations were recorded use the employee's current location.",
      "Only salaries of processed payroll runs count. A run still waiting for approval is left out, with a warning.",
      "If the employee list can't be read, employees show by their number.",
      "When people are paid in more than one currency, the register shows one at a time: choose the Currency beside the filters (the company's own comes first). Amounts in different currencies are never added up. Excel, PDF and Print have the currency shown.",
    ],
    related: [
      { route: "/payrollSummary", label: "Payroll Summary" },
      { route: "/reports/headcount", label: "Headcount" },
    ],
  },
  {
    id: "overtime-absence",
    route: "/reports/overtime-absence",
    module: "Reports",
    title: "Overtime & Absence",
    summary: "What overtime and absence cost each department, month by month, from the approved payroll runs: overtime pay and hours, loss of pay and sick leave, against each department's overtime budget.",
    who: [{ role: "HR and managers (HRM approve right)", can: "Read the report and set the overtime budgets. Excel, PDF and Print need the HRM export right." }],
    tasks: [
      {
        title: "Read the cost",
        steps: [
          "Choose the Period (its months count) and, if you need to, a Department.",
          "The cards show overtime pay (with its hours), overtime against the budget, loss of pay and what sick leave cost.",
          "By department shows each department's overtime against its budget; By month shows how it moved month by month.",
        ],
      },
      {
        title: "Set the overtime budgets",
        steps: [
          "Click Set budgets. The departments in the report are listed; enter each one's monthly overtime budget and its Currency. A department that pays in two currencies can have a budget in each.",
          "Clear an amount or click Remove to drop a budget, then click Save budgets.",
        ],
      },
      { title: "Export or print", steps: ["Pick By department or By month, then click Excel, PDF or Print."] },
      {
        title: "See which teams may lose people",
        steps: [
          "Switch on Team leaving risk under Company → Smart checks.",
          "At the top of the report click Show beside Team leaving risk: each department of 5 people or more, with its resignations, overtime, sick and unpaid days and pay rises; the signs that are rising are in red.",
          "High means three or more signs, Watch two. Talk with the team's manager about workload and pay; it names nobody.",
        ],
      },
    ],
    fields: [
      { name: "Overtime pay", meaning: "Every earning named overtime on the month's salaries: the overtime the payroll worked out, or an overtime amount added to the run." },
      { name: "Overtime hours", meaning: "From the Attendance module's locked months; without that module, hours are not shown." },
      { name: "Loss of pay", meaning: "The pay held back for absent days and unpaid leave, and how many days." },
      { name: "Sick leave cost", meaning: "Paid sick days not worked, at the month's gross pay per working day." },
      { name: "Budget", meaning: "The department's monthly overtime budget times the months chosen; Over budget is overtime pay above it." },
    ],
    rules: [
      "When people are paid in more than one currency, the report shows one at a time: choose the Currency beside the filters (the company's own comes first). Amounts in different currencies are never added up, and overtime is only compared with a budget in the same currency. Excel, PDF and Print have the currency shown.",
      "Filter by Location too; the rows stay by department, as overtime budgets are per department. Each salary counts in the location it was paid in (recorded with the salary, like the department); salaries paid before locations were recorded use the employee's current location.",
      "Only salaries of processed payroll runs count. A run still waiting for approval is left out, with a warning.",
      "Team leaving risk compares the last 3 approved payroll months with the 9 before: resignations of the last 6 months (from Exit requests) at 1.5× the company's rate, with 2 or more; overtime pay at 1.25× its share of gross before and 5% or more; sick and unpaid days a person at 1.5× before and half a day or more; and each person's 12-month pay change, the team's typical one 3 points or more behind the company's. It ignores the period and filters above. Teams under 5 people aren't shown.",
    ],
    related: [
      { route: "/reports/payroll-register", label: "Payroll Register" },
      { route: "/reports/headcount", label: "Headcount" },
    ],
  },
  {
    id: "leave-balances",
    route: "/reports/leave-balances",
    module: "Reports",
    title: "Leave Balances",
    summary: "Every employee's leave of one leave year, by leave type: what they are entitled to, what they have taken and what is left.",
    who: [{ role: "Leave approvers (Attendance approve right)", can: "Read the report. Excel, PDF and Print need the Attendance export right." }],
    tasks: [
      {
        title: "Read the balances",
        steps: [
          "Choose the Leave year (it opens on the latest) and, if you need to, a Leave type.",
          "The cards show each leave type's days left and days taken of those entitled.",
          "Each cell shows the days left, with the days taken of those entitled under it; point at it for the days waiting for approval.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print. The file has entitled, taken, waiting and left for every leave type."] },
    ],
    fields: [
      { name: "Entitled", meaning: "Allocated, plus carried forward, plus adjustments." },
      { name: "Left", meaning: "The balance as kept: leave waiting for approval is already taken off." },
    ],
    rules: ["Year closed marks an employee whose leave year has been closed."],
    related: [
      { route: "/att_attendanceApproval", label: "Leave Approvals" },
      { route: "/att_leaveType", label: "Leave Types" },
    ],
  },
  {
    id: "near-expiry",
    route: "/reports/near-expiry",
    module: "Reports",
    title: "Near-Expiry Stock",
    summary: "Batch stock that has expired or expires within 30, 60, 90, 180 or 365 days, by warehouse, first-expiring first, with its value.",
    who: [{ role: "Anyone with Inventory access", can: "Read the report. Excel, PDF and Print need the Inventory export right." }],
    tasks: [
      {
        title: "Act on stock before it expires",
        steps: [
          "Choose Expiring within (90 days at first) and, if you need to, one warehouse.",
          "The cards show the batch stock at risk, what has already expired and what expires in 30 days.",
          "Sell or move stock expiring soon first; write expired stock off with a stock adjustment (reason Expired) or return it to the vendor.",
          "With the smart check Expiry actions on, What to do before it expires lists the batches that won't sell in time at each warehouse's pace, with a move, a return to the vendor, a discount or a write-off for each.",
          "On a batch that hasn't expired, Who might buy lists up to 10 customers who bought the product in the last year. You need the right to see sales orders.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    rules: [
      "Only batch-tracked products with an expiry date, in your own warehouses (not vendors' consignment stock). Values are at the warehouse's average cost.",
      "Expired batches can't be dispatched or sold at the till. Dispatch takes the first-expiring batches, so the stock listed first goes out first.",
      "Expiry actions: a warehouse sells at its pace of the last 90 days, first-expiring batch first, and reserved units go out anyway. With 14 days or more left it suggests moving what won't sell to a warehouse that sells it fast enough after its own stock (a week allowed for the move); then a return when the batch's goods receipt is at most 120 days old; then a discount by days left (50% with 14 days or less, 30% up to 30, 20% up to 60, else 10%). Expired stock too old to return is written off. It suggests only.",
      "Who might buy: first regular customers due for the product before the batch expires, then those who stopped buying it, then regular ones due later, then occasional ones; bigger buyers first in each group. Customers who are inactive, blocked or need more shelf life than is left (Minimum shelf life on the customer) are left out, and someone limited to some branches sees only those branches' orders. It sends nothing to customers.",
    ],
    related: [
      { route: "/batch", label: "Batches" },
      { route: "/stock-adjustment", label: "Stock Adjustments" },
    ],
  },
  {
    id: "stock-loss",
    route: "/reports/stock-loss",
    module: "Reports",
    title: "Stock Loss",
    summary: "Stock written off or found in a period (damaged, lost, expired, count differences and corrections) with its value, by reason, product, warehouse and the person who entered it.",
    who: [{ role: "Anyone with Inventory access", can: "Read the report. Excel, PDF and Print need the Inventory export right." }],
    tasks: [
      {
        title: "See where stock is lost",
        steps: [
          "Choose the period (this month at first) and, if you need to, one warehouse or one reason.",
          "The cards show the stock lost, the stock found and the net.",
          "Click Reason, Product, Warehouse or Person to see who or what lost the most; the table lists every entry with its reference.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    rules: [
      "Every stock adjustment counts under its reason; a stock count's differences count as Count difference with the count's reference. Damage issues count as Damaged, and stock added or removed on the Stock Level screen as Stock Level screen. Opening stock is not counted.",
      "Values are at the average cost the stock had when it left or came in. Stock with no cost yet counts with no value, and the report says so.",
      "Entered by is the person signed in when the entry was made.",
    ],
    related: [
      { route: "/stock-adjustment", label: "Stock Adjustments" },
      { route: "/stock-count", label: "Stock Count" },
      { route: "/reports/near-expiry", label: "Near-Expiry Stock" },
    ],
  },
  {
    id: "count-accuracy",
    route: "/reports/count-accuracy",
    module: "Reports",
    title: "Count Accuracy",
    summary: "How often the cycle counts of a period matched the books, and what the differences were worth, by warehouse, class (A, B, C) and month.",
    who: [{ role: "Anyone who may approve in Inventory", can: "Read the report: it shows what the books say, which whoever counts doesn't see. Excel, PDF and Print need the Inventory export right." }],
    tasks: [
      {
        title: "See how right the books are",
        steps: [
          "Choose the period (this month at first) and, if you need to, one warehouse.",
          "The cards show the share Counted right, the Stock short, the Stock over, the Net, and the items Not counted in time.",
          "Click Warehouse, Class or Month to compare them; the table below lists every item that differed, who counted it and what became of it.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    rules: [
      "Each line of a cycle count list counts once, on the day of the list; a recount replaces the count before it. Counts entered on Stock Count are not in it.",
      "Right: the count matched the books, or the difference was rejected because the count was wrong. A difference waiting for approval counts as wrong until it is rejected.",
      "Values are at the average cost when the item was counted. Differences without a cost count with no value, and the report says how many.",
      "Not counted in time: items left on a list when it closed. They don't change the percentage.",
      "The class is the one the item had when the list was made.",
    ],
    related: [
      { route: "/cycle-counts", label: "Cycle Counts" },
      { route: "/reports/stock-loss", label: "Stock Loss" },
    ],
  },
  {
    id: "stock-aging",
    route: "/reports/stock-aging",
    module: "Reports",
    title: "Stock Aging",
    summary: "The stock on hand today by how long it has been in: 0–30, 31–60, 61–90, 91–180 and 181–365 days, over a year, or of unknown age, with its value, when each product last sold, how much of it is slow or excess and what keeping it costs.",
    who: [{ role: "Anyone with Inventory access", can: "Read the report. Excel, PDF and Print need the Inventory export right." }],
    tasks: [
      {
        title: "Find old stock",
        steps: [
          "The cards show the Stock value, what is Over 90 days, Over a year and of Unknown age.",
          "The table shows each product's value on hand, the quantity in each age band and when it last sold.",
          "Sort by an age band or by Last sold to find slow and old stock.",
        ],
      },
      {
        title: "See what keeping the stock costs",
        steps: [
          "Slow stock is what came in longer ago than the slow age; Excess stock is what is more than the days of sales it should cover. Both are valued, with their own columns per product.",
          "With a holding cost rate set, the cards show the Holding cost a month of all the stock, and what slow and excess stock cost a year.",
        ],
      },
      {
        title: "Get suggestions for slow stock",
        steps: [
          "Switch on What to do with slow stock under Company → Smart checks.",
          "Under the cards click Show beside What to do with slow stock: for each product with slow stock, a move to a warehouse that sells it, a return against a recent goods receipt, or a discount.",
          "The discount is about what keeping the stock until it sells would cost at your holding cost rate. Without a rate no percent is given.",
          "Nothing is done for you: make the transfer on Stock Movements, the return on Purchase Returns and the price on Price Lists.",
        ],
      },
      {
        title: "Set the holding cost (inventory administrators)",
        who: "Inventory administrator",
        steps: [
          "Click Holding cost: enter the rate as a percent of the stock's value a year (money tied up, space, insurance, losses: often 15 to 30 %), choose when stock is slow (30, 60, 90, 180 or 365 days) and the days of sales stock should cover. Save.",
          "Leave the rate empty to stop costing stock.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    rules: [
      "Stock goes out oldest first, so what is on hand is matched to the newest receipts; stock no receipt explains (from before the movement history) is of unknown age.",
      "Only your own warehouses count, not vendors' consignment stock. Transfers between warehouses don't make stock younger. Values are at the average cost.",
      "Excess is measured on the last 90 days' sales: a product that didn't sell in them is all excess. Stock of unknown age is never counted as slow. Slow and excess stock can overlap, so don't add them up.",
      "The holding cost is an estimate for decisions, not posted to the books. Until 90 days of sales history exist, excess reads high.",
    ],
    related: [
      { route: "/inventory-report", label: "Inventory Report" },
      { route: "/reports/abc-analysis", label: "ABC Analysis" },
    ],
  },
  {
    id: "abc-analysis",
    route: "/reports/abc-analysis",
    module: "Reports",
    title: "ABC Analysis",
    summary: "Products ranked by what their sales cost in a period: class A is the first 80% of that value, B the next 15%, C the rest; products held in stock that didn't sell are listed apart.",
    who: [{ role: "Anyone with Inventory access", can: "Read the report. Excel, PDF and Print need the Inventory export right." }],
    tasks: [
      {
        title: "Rank products",
        steps: [
          "Choose the Period (it opens on this year).",
          "The cards show each class's cost of sales and share, and the stock held of products with No sales.",
          "The table lists each product with its class, quantity sold, cost of sales, share, cumulative share and the stock held.",
        ],
      },
      {
        title: "Decide how to stock each class",
        steps: [
          "Switch on Stock classes under Company → Smart checks (a company administrator does this).",
          "Under the cards, the rows A, B and C stand for value and the columns X, Y and Z for how steadily the items sell.",
          "Click a class: it says how to stock it and lists its items, the most money in stock first, with how many weeks the stock lasts.",
          "Look first at Z items with stock for many weeks, and at A items that last only a few days.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print."] },
    ],
    fields: [
      { name: "Cost of sales", meaning: "Sales issues at cost less customer returns in the period, as in the Inventory Report." },
      { name: "Cumulative", meaning: "The share of the period's cost of sales of this product and every one above it." },
    ],
    rules: ["A product's class is decided by the share before it: under 80% A, under 95% B, the rest C."],
    related: [
      { route: "/reports/stock-aging", label: "Stock Aging" },
      { route: "/reports/gross-margin", label: "Gross Margin" },
    ],
  },
  {
    id: "inventory-report",
    route: "/inventory-report",
    module: "Reports",
    title: "Inventory Report",
    summary: "Stock reports from the live stock records: current stock, low stock, valuation, reservations, movements, cost of goods sold, adjustments, fast / slow / dead stock, batches, serial numbers and inspections.",
    who: moduleReader("Inventory"),
    tasks: [
      { title: "Choose a report", steps: ["Choose the Report, the Warehouse (or All warehouses) and, for movements and costs, the Period (last 30 days to 12 months)."] },
    ],
    fields: [
      { name: "Stock Valuation", meaning: "Stock on hand × its weighted-average cost from purchase receipts; stock with no cost yet uses the product's standard cost." },
      { name: "Cost of Goods Sold", meaning: "What the goods sold in the period cost: dispatches at the average cost when they left, less customer returns." },
      { name: "Fast / Slow / Dead Stock", meaning: "Fast = top third by quantity issued, Slow = the rest, Not issued = received or moved but not issued, Dead = no movement at all." },
    ],
    rules: ["Low Stock & Reorder: order at least the shortfall to get back to the reorder level.", "Batches & Expiry: expiring soon = within 30 days."],
    related: [
      { route: "/inventory", label: "Stock on Hand" },
      { route: "/purchase-service/reorder", label: "Reorder Suggestions" },
    ],
  },
  {
    id: "gst-summary",
    route: "/reports/gst-summary",
    module: "Reports",
    title: "GST Summary (India)",
    summary: "India's GST in a period, for your GST returns: sales by kind of supply, state and rate and by HSN / SAC code, purchases, and the tax left to pay.",
    who: moduleReader("Invoice"),
    tasks: [
      {
        title: "Read the period's GST",
        steps: [
          "Choose the period (last month at first). The cards show the taxable value, CGST, SGST / UTGST and IGST after credit notes, and what was credited.",
          "By supply and state: registered customers (B2B), other customers (B2C), exports, special economic zones, reverse charge, and nil rated and exempt, by place of supply and rate. Credit notes are rows of their own, in red.",
          "By HSN / SAC: each code by unit and rate, B2B and B2C apart.",
          "Purchases: bills and debit notes by registered vendors, other vendors, imports and reverse charge. The table above sets the tax on sales and reverse charge against the tax on purchases, for CGST, SGST and IGST each; a minus is credit.",
          "Open the yellow notice, if there is one: those documents' tax isn't divided because the state wasn't known, and they are not in the figures.",
        ],
      },
      { title: "Export or print", steps: ["Click Excel, PDF or Print: you get the view you are on."] },
    ],
    rules: [
      "Issued invoices and credit notes count by their own date, in the company currency at the invoice's rate. Drafts, cancelled and opening invoices don't.",
      "A customer is registered when the invoice has their GSTIN.",
      "HSN values are after credit notes; quantities are as invoiced, as a credit note has no quantity.",
      "A credit note's tax is divided as its invoice's was. Invoices issued before GST was divided are listed in the notice.",
      "A bill under reverse charge is owed and claimed at once, so it changes nothing to pay. All other tax on bills counts as claimable: leave out what you may not claim (such as on cars or meals) in the return.",
      "IGST paid to customs on imported goods isn't on the vendor's bill, so it isn't in the figures.",
    ],
    related: [
      { route: "/reports/sales-register", label: "Sales Register" },
      { route: "/taxTypes", label: "Tax Types" },
    ],
    flows: ["month-end"],
  },
  {
    id: "gst-returns",
    route: "/reports/gst-returns",
    module: "Reports",
    title: "GST Returns (India)",
    summary: "GSTR-1 and GSTR-3B of a month or quarter with the JSON for the GST portal, and your bills checked against GSTR-2B.",
    who: moduleReader("Invoice"),
    tasks: [
      {
        title: "Prepare GSTR-1 or GSTR-3B",
        steps: [
          "Choose the return month. If you file quarterly, choose the quarter's last month and tick Whole quarter (QRMP).",
          "Choose GSTR-1 or GSTR-3B.",
          "Read Check before you file: what may be refused, and the documents left out of the return. Correct them and open the page again.",
          "Click Download JSON (needs the Export right) and upload the file on the GST portal or in its offline tool.",
        ],
      },
      {
        title: "See what is unusual before you file",
        steps: [
          "An administrator switches on Return review under Company → Smart checks.",
          "Choose the return month. Against your past returns, above the tables, lists what is far from your past returns, more input tax than tax on sales when you usually pay, and products billed at a rate they never had.",
          "Explain with AI, below the findings when AI is set up, says what they mean together and what to look at first. Each click is one AI use. Customer and vendor names, document numbers and the text of entries aren't sent, nothing is saved, and it may be wrong.",
          "Click a line to see its largest documents. Click an invoice number to open the invoice.",
        ],
      },
      {
        title: "Check your bills against GSTR-2B",
        steps: [
          "On the GST portal download the month's GSTR-2B as JSON.",
          "Choose GSTR-2B here, click Choose GSTR-2B file and pick it (needs the right to create invoices). The file itself isn't kept.",
          "Matched: the same number and amounts. Amounts differ: correct your bill, or ask the vendor to correct theirs.",
          "Probably the same: the same vendor and amounts under another number, or the same number and amounts on a bill whose vendor has no GSTIN.",
          "Only in GSTR-2B: a bill you haven't entered. Only in your books: a bill of that month the vendor hasn't reported, so its tax can't be claimed yet.",
          "Excel, PDF and Print give the rows you see.",
        ],
      },
    ],
    rules: [
      "A return is for the whole company and its own GSTIN: it can't be opened for one branch, and invoices issued with another GSTIN are left out.",
      "Issued invoices and credit notes count by their own date, in rupees at the invoice's rate. Documents whose tax isn't divided are left out and listed.",
      "Sales to customers without a GSTIN in another state are listed one by one above 1,00,000 rupees an invoice (2,50,000 before August 2024). The others are summed by state and rate after credit notes.",
      "HSN quantities are after returned goods. Services have no quantity.",
      "In GSTR-3B all tax on your bills counts as input tax, less debit notes. Take off on the portal what you may not claim, and add IGST paid to customs.",
      "The check allows a difference of 1 rupee and ignores spaces, dashes, capitals and leading zeros in numbers. It looks at bills from 18 months before the month to 2 months after it.",
      "Nothing is sent to the portal: you upload and file there yourself.",
    ],
    related: [
      { route: "/reports/gst-summary", label: "GST Summary (India)" },
      { route: "/reports/sales-register", label: "Sales Register" },
    ],
    flows: ["month-end"],
  },
  {
    id: "vat-return",
    route: "/vatReturn",
    module: "Reports",
    title: "VAT Return",
    summary: "The figures for your VAT return, box by box: output VAT on supplies and input VAT you can recover, with the documents behind each box.",
    who: moduleReader("Invoice"),
    tasks: [
      {
        title: "Prepare the return",
        steps: [
          "Choose the period (this month, last month, this quarter, last quarter or custom).",
          "Read each box (standard-rated, zero-rated and exempt supplies, reverse charge, credit notes, expenses and imports) and open its Documents to check them.",
          "Enter the figures on the tax authority's portal, then lock the period on Posting Accounts.",
        ],
      },
      {
        title: "Check the return against past returns before filing",
        steps: [
          "An administrator switches on Return review under Company → Smart checks.",
          "Before you file, above the boxes, lists each box far from your past returns, a refund when you usually pay, and a VAT rate on standard-rated supplies that differs from the usual one.",
          "Explain with AI, below the findings when AI is set up, says what they mean together and what to look at first. Each click is one AI use. Customer and vendor names, document numbers and the text of entries aren't sent, nothing is saved, and it may be wrong.",
          "Open a line for the largest documents behind it; an invoice number opens the invoice.",
        ],
      },
    ],
    rules: [
      "The company must be set as VAT registered, with its TRN, in Company Settings.",
      "Zero-rated exports without proof of exit after 90 days are flagged: record the proof on Export Evidence, or they are taxed at the standard rate.",
      "Documents in a foreign currency use the exchange rate of their date.",
    ],
    related: [
      { route: "/exportEvidence", label: "Export Evidence" },
      { route: "/postingAccounts", label: "Posting Accounts", why: "Lock the period" },
      { route: "/taxTypes", label: "Tax Types" },
    ],
    flows: ["month-end"],
  },
  {
    id: "report-builder",
    route: "/report-builder",
    module: "Reports",
    title: "Report builder",
    summary: "Make your own report from a list you can open (invoices, orders, leads, customers, products…), with your custom fields: pick the columns, filter, group and total, then save it.",
    who: [
      { role: "Everyone", can: "Build reports on the lists their rights let them open; each person sees only their own records in a shared report." },
      { role: "Anyone with the module's export right", can: "Excel and PDF." },
    ],
    tasks: [
      {
        title: "Build a report",
        steps: [
          "Click New report and pick the Data: the list the report reads.",
          "Choose the period, then tick the Columns. Your custom fields of those records are at the end of the list.",
          "Add filter narrows the rows (contains, is, before, after, is empty…).",
          "Group by a column to get one line per group, by day, month or year for a date; Add figure adds a count, total, average, lowest or highest.",
          "Set Sort by and Show at most for a top 10. Bar chart draws the first figure.",
        ],
      },
      {
        title: "Ask for a report in words",
        steps: [
          "Under Ask for a report, write what you want to see, such as \"confirmed sales orders by customer this quarter, largest first\", and click Design it.",
          "The report opens unsaved, with its list, columns, filters, groups and period filled in. Check it, change anything, and save it as usual.",
          "Notes under the box say what couldn't be done, such as comparing two periods side by side or a column the list doesn't have.",
          "Only your question and the names of the lists and columns you can open go to the AI, never your data. Each design is one AI use of your company's allowance, and the box shows only when AI is set up.",
        ],
      },
      {
        title: "Save and share it",
        steps: [
          "Give it a Name and click Save. Tick Share with everyone in the company to let others open it.",
          "Only the person who made a report can change it; Save as new keeps your own copy.",
        ],
      },
    ],
    rules: [
      "Amounts in different currencies are never added together: grouped figures get a line per currency.",
      "A saved report keeps a named period (this month, last quarter…); custom dates aren't kept.",
      "The report reads the same lists as the pages, so branches and CRM ownership apply as there.",
    ],
    related: [
      { route: "/custom-dashboards", label: "My dashboards" },
      { route: "/customFields", label: "Custom fields" },
      { route: "/reports", label: "Report Center" },
    ],
  },
  {
    id: "custom-dashboards",
    route: "/custom-dashboards",
    module: "Reports",
    title: "My dashboards",
    summary: "Put your saved reports side by side on one page: each as a single figure, as bars or as its top rows.",
    who: [{ role: "Everyone", can: "Make dashboards from the reports they can open." }],
    tasks: [
      {
        title: "Make a dashboard",
        steps: [
          "Save one or more reports in the report builder first.",
          "Click New dashboard, then Add tile: pick a report and Show as A figure, Bars or Top rows.",
          "Move tiles up or down, give the dashboard a Name and Save. Share with everyone in the company lets others open it.",
        ],
      },
      { title: "Change a report on it", steps: ["Click Open in the report builder on the tile."] },
    ],
    rules: [
      "A tile shows what the person looking may see: a report they can't open, or one not shared with them, says so.",
    ],
    related: [{ route: "/report-builder", label: "Report builder" }],
  },
];

export const SETTINGS_TOPICS: HelpTopic[] = [
  {
    id: "my-profile",
    route: "/profile",
    module: "Settings",
    title: "My Profile",
    summary: "Your own account: photo, name, emails, designation and social links, and the company you belong to.",
    who: [{ role: "Everyone", can: "Their own profile." }],
    tasks: [
      { title: "Change your photo", steps: ["Click Change photo and choose an image (up to 20 MB); crop it and save."] },
      { title: "Update your details", steps: ["Click Edit Info under Personal Information: first and last name, emails and designation."] },
      { title: "Language, time zone, date format", steps: ["Open My preferences from your name at the top right."] },
      {
        title: "Get your alerts on your own WhatsApp",
        steps: [
          "Open My preferences from your name at the top right. Under My WhatsApp, check the Mobile on your user (an administrator changes it on Users).",
          "Click Send me a code, type the 6-digit code WhatsApp brings you and click Confirm.",
          "From then on your alerts and the morning summary also come to your WhatsApp. Turn off stops them.",
          "An approval comes with Approve and Reject buttons when your company has them. After Reject, write the reason as your next message (or cancel). The answer tells you whether it was done.",
          "Write to your company's WhatsApp number from your proven number: a question (\"How much did we sell yesterday?\") is answered by Ask MyTrade with what you may see; summary sends today's morning summary; approvals sends what waits for your decision; help lists these; stop ends MyTrade messages to you.",
        ],
      },
      {
        title: "Get your alerts on your phone",
        steps: [
          "On the phone, open My preferences (or CRM → My day). Under Phone notifications tap Turn on for this device and allow notifications.",
          "On an iPhone or iPad, install MyTrade as an app first and open it from its icon.",
          "Send a test shows that it works. Turn off stops them on that device; signing out does too.",
        ],
      },
      {
        title: "Install MyTrade as an app",
        steps: [
          "On a computer or an Android phone (Chrome or Edge): click your name at the top right and choose Install the app. If it isn't there, use Install in the browser's own menu.",
          "On an iPhone or iPad (Safari): tap Share, then Add to Home Screen.",
          "Open MyTrade from its icon: it has its own window, without the browser's address bar.",
        ],
      },
      { title: "Load a new version", steps: ["When \"A new version is ready\" appears at the foot of the screen, save what you're doing and click Reload. Later keeps the version you have until you next open the app."] },
    ],
    rules: [
      "Installing needs an address that begins with https. Install the app is shown only when the browser offers it, so not once it's installed.",
      "Without a connection the app still opens, with the pages opened on that device since the last update, and a notice says so. Nothing can be loaded or saved until the connection is back, except on Stock Count and Receive Goods after Get ready for offline.",
      "What is kept for opening without a connection is the program itself. Company data is only kept when someone taps Get ready for offline, and it's deleted when they sign out.",
    ],
    related: [{ route: "/my-preferences", label: "My preferences" }],
  },
  {
    id: "users",
    route: "/role_config",
    module: "Settings",
    title: "Users",
    summary: "Everyone who signs in: add them, give them roles, link them to their employee record, and switch them off when they leave.",
    who: [
      { role: "Tenant Administrator", can: "Everything on the page." },
      { role: "Users manager", can: "Add users (create right), change roles, resend invites and reset two-step sign-in (update right); only roles within their own rights." },
    ],
    tasks: [
      {
        title: "Add a user",
        steps: [
          "Click Add user: First name, Last name, Email, Designation.",
          "Link their Employee record so attendance and HR self-service work for them.",
          "Tick their Roles and save. No password is set here: they get an email to choose their own.",
        ],
      },
      { title: "Change someone", steps: ["Click Edit: role and employee changes apply from their next sign-in."] },
      { title: "Lost phone", steps: ["Click Reset two-step sign-in: they sign in with their password and set it up again."] },
      { title: "Someone leaves", steps: ["Click Deactivate; Activate brings them back."] },
    ],
    statuses: [
      { name: "Active", meaning: "Can sign in." },
      { name: "Invite pending", meaning: "Hasn't set a password yet; resend the invite if needed." },
      { name: "Inactive", meaning: "Can't sign in." },
    ],
    rules: [
      "A user with permissions beyond yours shows as Restricted: only a higher administrator can change their account.",
      "Without a role a user can only use self-service.",
      "The invite email needs the user service's mail settings.",
      "Once the company has branches: tick the Branches a person works in (none ticked means every branch) and their Default branch, where their new documents go. They then see and change only those branches' documents (and those without a branch). Applies from their next sign-in.",
    ],
    related: [
      { route: "/rolesPermissions", label: "Roles & Permissions" },
      { route: "/employeeRecords", label: "Employees" },
      { route: "/branches", label: "Branches" },
    ],
    flows: ["company-setup"],
  },
  {
    id: "roles-permissions",
    route: "/rolesPermissions",
    module: "Settings",
    title: "Roles & Permissions",
    summary: "What each role may do, module by module: view, create, update, delete, approve, export and admin.",
    who: [
      { role: "Tenant Administrator", can: "Add, change and delete custom roles." },
      { role: "Everyone with Users access", can: "See the roles." },
    ],
    tasks: [
      { title: "See a role", steps: ["Select a role to see its permissions."] },
      { title: "Make a role", steps: ["Click New role and name it (e.g. Sales Executive).", "Tick the permissions per Module and save."] },
      { title: "Change or remove one", steps: ["Click Edit role, or Delete the role (custom roles only). Not assigned counts the roles nobody has."] },
      {
        title: "Limit a role's pages",
        steps: [
          "Edit the role and open Page access.",
          "Open a module and untick what the role may not do on a page; untick View to hide the page from the menu.",
          "Save. People with the role get the change at their next sign-in.",
        ],
      },
      {
        title: "Review who has too many rights",
        steps: [
          "Switch on Role review under Company → Smart checks (a company administrator does this).",
          "Click Show in the Role review box above the roles.",
          "Unused logins: click the name and deactivate the login if the person no longer needs it.",
          "Rights that are safer with two people: give one of the two roles to somebody else. In a small company that can't, let the owner look over the payments instead.",
          "Unused rights: ask the person, then give them a smaller role or edit the role itself.",
        ],
      },
    ],
    rules: [
      "Greyed boxes are permissions you don't hold or don't administer: nobody can give more than they have.",
      "Admin includes every action of its module.",
      "System roles (with a lock) come from the platform: only the Super Admin can change them.",
      "A page limit always applies: a page or action switched off in one of a person's roles stays off even if another of their roles allows it. Only the Tenant Administrator and the Super Admin are never limited.",
    ],
    related: [{ route: "/role_config", label: "Users" }],
  },
  {
    id: "getting-started",
    route: "/getting-started",
    module: "Settings",
    title: "Getting started",
    summary: "The steps to set up a new company: company and region, chart of accounts, bank and cash accounts, opening data and first users.",
    who: [{ role: "Tenant Administrator", can: "Set up the company." }],
    tasks: [
      {
        title: "Set up the company",
        steps: [
          "Work down the steps; each button opens the page for it (Open Company Settings, Review the accounts, Add a bank account, Open Data Import, Invite users).",
          "Steps are ticked off from what the system shows; some can be confirmed or skipped by hand. Click Check again after doing one.",
        ],
      },
      {
        title: "Find out which other settings matter for you",
        steps: [
          "Under What should we set up?, write in a few words what the company does and tick what applies, then click Suggest settings.",
          "AI lists the settings to look at before you start and those that can wait, each with the reason, and an industry edition when one fits.",
          "Click Open and set it on its own page. Come back to Getting started for the next one: the list stays while the browser tab is open.",
        ],
      },
    ],
    rules: [
      "The suggestions change nothing by themselves, and AI can be wrong. Only pages your plan and rights open are suggested. Each click on Suggest settings is one AI use of the month.",
    ],
    statuses: [
      { name: "Done", meaning: "Set up." },
      { name: "Skipped", meaning: "Left out on purpose; it can be reopened." },
    ],
    related: [
      { route: "/company-settings", label: "Company Settings" },
      { route: "/data-import", label: "Data Import" },
    ],
    flows: ["company-setup"],
  },
  {
    id: "go-live-check",
    route: "/go-live-check",
    module: "Settings",
    title: "Go-live check",
    summary: "Checks the opening data before the first real transaction: products, customers and vendors, stock and the books. It only reads; nothing is changed.",
    who: [{ role: "Tenant Administrator", can: "Run the check and see every part of it." }],
    tasks: [
      {
        title: "Check the data before going live",
        steps: [
          "Import the opening data first (Data Import), then open the go-live check; it runs by itself.",
          "Fix every line marked Must fix: its button opens the page to fix it, and Show the list names the first 20 records.",
          "Look at each line marked Look at: it may be right for your company (a customer with no tax number because it isn't registered, for example).",
          "Click Check again after each fix, until the top says Ready to go live.",
        ],
      },
    ],
    fields: [
      { name: "Products", meaning: "Without a tax code, without a standard cost (stock items), without a selling price, and the same name or barcode twice." },
      { name: "Customers", meaning: "Businesses without a tax number, customers without an address, credit customers without a credit limit, and the same tax number, name, phone or e-mail twice." },
      { name: "Vendors", meaning: "Without a tax number, and the same tax number, name, phone or e-mail twice." },
      { name: "Stock", meaning: "Stock on hand without a cost, stock below zero, expired batches still in stock, movements not yet in the books, and the stock value against the stock account." },
      { name: "Books", meaning: "The ledger balances, opening balance equity is empty, and the receivables and payables accounts equal the unpaid invoices and bills. In the United Arab Emirates also Corporate Tax: its settings, accounts that may need a treatment, and, in a free zone, income without a place." },
    ],
    statuses: [
      { name: "Passed", meaning: "Nothing found." },
      { name: "Must fix", meaning: "Documents, stock or the books will be wrong until it is fixed." },
      { name: "Look at", meaning: "Worth a look; it may be right for your company." },
      { name: "Not checked", meaning: "Not in your plan, not in your rights, or the service didn't answer." },
      { name: "Not needed", meaning: "Tax checks for a company not registered for VAT or GST, or not in the United Arab Emirates (Corporate Tax)." },
    ],
    rules: [
      "Only active records are checked; customers marked inactive and prospects (Lead) are left out of the missing-details checks.",
      "Retail customers need no tax number, and cash customers no credit limit. A credit limit of 0 counts as a limit.",
      "Names are compared without case, punctuation or legal forms (LLC, FZE, W.L.L., ذ.م.م), and Arabic letter forms are folded (أ إ آ as ا, ة as ه); phones by their last eight digits.",
      "A vendor's consignment stock is not yours, so it needs no cost and is not in the stock value.",
      "Stock movements get 30 minutes to reach the books before they are reported.",
      "Amounts are compared in the company's currency at each document's rate; up to 1 unit (or 0.1 %) of rounding is allowed.",
    ],
    related: [
      { route: "/getting-started", label: "Getting started" },
      { route: "/data-import", label: "Data Import" },
      { route: "/financialStatements", label: "Financial Statements" },
    ],
    flows: ["company-setup"],
  },
  {
    id: "branches",
    route: "/branches",
    module: "Settings",
    title: "Branches",
    summary: "The company's branches (Dubai, Abu Dhabi, Riyadh…), each with its own address, contact and commercial registration. One is the head office. Warehouses and users are given their branch.",
    who: [{ role: "Tenant Administrator", can: "Add and change branches." }],
    tasks: [
      {
        title: "Add the branches",
        steps: [
          "Click Add branch: a short Code (DXB, AUH-2), the Name and, for Arabic documents, the Name in Arabic.",
          "Fill in the Address, City, Emirate / region, Country, Phone, Email and Commercial registration no., and save.",
          "The first branch is the head office. To move it, edit another branch and tick Head office.",
        ],
      },
      {
        title: "Give each warehouse and person their branch",
        steps: [
          "Inventory → Warehouses: edit each warehouse and choose its Branch.",
          "Settings → Users: edit each person, tick the Branches they work in and choose their Default branch.",
        ],
      },
      { title: "A branch closes", steps: ["Edit it and untick In use. Its warehouses, users and documents keep it."] },
    ],
    fields: [
      { name: "Code", meaning: "Up to 20 letters, digits, dashes and underscores, unique in the company; later the start of the branch's document numbers." },
      { name: "Commercial registration no.", meaning: "The branch's own CR or licence number, if it has one. The tax number stays the company's." },
    ],
    statuses: [
      { name: "Head office", meaning: "The company's main branch; there is always exactly one." },
      { name: "Active", meaning: "In use: can be given to warehouses and users." },
      { name: "Switched off", meaning: "Closed: kept by what already has it, not given to anything new." },
    ],
    rules: [
      "A branch is never deleted, only switched off, because documents keep pointing at it.",
      "The head office can't be switched off; make another branch the head office first.",
      "Everyone signed in sees the branch list (for the branch pickers); only a company administrator changes it.",
      "The books by branch: invoices, bills, receipts, payments, expenses and journals take a branch (stock takes its warehouse's), and Financial Statements read one branch.",
      "Sales orders, dispatches, counter sales and goods receipts take the branch of their warehouse (else the person's default branch), and the invoices and bills made from them follow. A transfer to another branch's warehouse moves the stock value between the two branches' books.",
      "Someone limited to some branches (Settings → Users) sees and opens only those branches' documents and books, and those without a branch; they can't put a document in another branch or change one there. Warehouses and stock stay open to everyone, so stock can be sent to another branch.",
      "Number documents by branch (above the list, for a company administrator): new invoices, receipts, credit and debit notes, expenses, journals, sales orders, dispatches and goods receipts in a branch get that branch's own numbers with its code in front (DXB-INV-202611-000001), counting from 1 in each branch. Documents without a branch, and numbers already given, stay as they are; POS sales, quotations and purchase orders keep the company's numbers. A change reaches every service within a minute.",
      "Reports and dashboards by branch: the finance, sales and purchase reports that count documents (Sales Register, Sales Analysis, Gross Margin, Open Orders, Dispatched Not Invoiced, Purchase Register, Purchase Analysis, Goods Received Not Billed, Day Book, Receipts & Payments, Expenses by Account) and the Sales and Invoice dashboards have a Branch picker; one branch leaves out documents without a branch, and exports name the branch. Ask MyTrade answers for a branch when the question names it.",
    ],
    related: [
      { route: "/warehouse", label: "Warehouses" },
      { route: "/role_config", label: "Users" },
      { route: "/company-settings", label: "Company Settings" },
    ],
    flows: ["company-setup"],
  },
  {
    id: "company-settings",
    route: "/company-settings",
    module: "Settings",
    title: "Company Settings",
    summary: "Everything about the company: legal details, region and formats, tax registration, logo and colour, sign-in rules, AI, the company's own address, plan, data export and retention.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Company and region",
        steps: [
          "Enter the company's details, Country, State, Currency and Decimal places, then Language, Time zone, Date format, Time format, Number format, Week starts on, Financial year starts in and Weekend days.",
          "Choose the Tax registration (VAT registered, GST registered or not registered) with its number. Show Hijri dates adds the Umm al-Qura date on documents. Save.",
          "Gulf companies: fill in Registered name in Arabic and, under Registered address, the address in Arabic (in Saudi Arabia the street, district, city and region). They print under the usual ones on invoices, quotations, orders, challans and till receipts.",
        ],
      },
      { title: "Logo and colour", steps: ["Upload the logo (PNG, JPEG or WebP up to 512 KB): it prints on invoices, quotations, payslips and PDF exports.", "Pick the Company colour and a Browser tab icon."] },
      { title: "Sign-in", steps: ["Choose Two-step sign-in: off, optional, required for administrators or for everyone.", "Set up single sign-on with Microsoft Entra ID or Google: the client secret, Directory (tenant) ID and email domains."] },
      { title: "AI", steps: ["Tick Use AI (Claude, by Anthropic) to let Finance read vendor bills and everyone use Ask MyTrade and Ask AI in the help.", "While AI is on, a bar shows this month's AI uses against your plan's limit, with a warning from 80%. Under it, Tokens by service this month lists the uses and tokens of Finance, Sales, Purchase, CRM and the others. The limit counts uses, not tokens."] },
      {
        title: "Outside services",
        steps: [
          "Under Outside services untick a service to stop anything of your company going to it: text messages, WhatsApp, Slack and Teams, phone notifications, webhooks, payment gateways, card terminals, bank feeds, online stores, leads from ads.",
          "It works within a minute, whatever is set up on the service's own page; whoever tries to use it is told it is switched off. Tick it again to go on with the same set-up.",
        ],
      },
      { title: "Your own domain", steps: ["Enter your domain (e.g. erp.yourcompany.com), add the DNS records shown, click Check DNS now, then ask your provider to switch on HTTPS."] },
      {
        title: "Export and retention",
        steps: [
          "Click Export all data for all the company's records (CSV files in one ZIP) and Download it when ready. Tick Include pictures and documents first to get employee documents, payslips, invoice PDFs, proofs of delivery and product pictures too: the file is larger and takes longer.",
          "Set how many days to keep entries such as the audit log; older ones are deleted every night.",
        ],
      },
    ],
    rules: [
      "The currency is Locked once the company has quotations, invoices or other transactions.",
      "An invoice keeps the company's name and address, also in Arabic, as they were when it was made: a change here shows on invoices made after it.",
      "Invoices, the ledger, stock and payroll records are never deleted automatically (tax law needs them kept).",
      "The export leaves out passwords, keys and other secrets. An export with pictures and documents holds personal papers such as passports: store it safely and delete it here when you no longer need it.",
      "Email and government tax portals can't be switched off under Outside services, and AI has its own switch. Each change is in the audit log.",
      "Plan, users, employees and storage limits are shown here; to change the plan, contact your provider.",
      "Your partner is shown when a MyTrade partner looks after your company. It sees your plan, renewal and number of users, and your data only while you let one of its people in.",
      "Support access: click Answer the request, choose the modules, Only see or See, add and edit, and for how long, then Allow or Refuse. End puts them out within 5 minutes. Their work is in the audit log under their name.",
    ],
    related: [
      { route: "/getting-started", label: "Getting started" },
      { route: "/notification-settings", label: "Notification Settings" },
      { route: "/document-templates", label: "Document Templates" },
    ],
    flows: ["company-setup"],
  },
  {
    id: "document-templates",
    route: "/document-templates",
    module: "Settings",
    title: "Document Templates",
    summary: "The page the company's documents print on: background, header, footer, the area documents print in and a watermark. Once finalized, quotations, proforma invoices, tax invoices, credit notes, purchase orders, requests for quotation and delivery challans are printed, downloaded and sent on it.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Design a template",
        steps: [
          "Click New template. It starts with the company logo and details in the header and a line of text in the footer; rename it in the box at the top.",
          "Under Page choose the Page colour, or upload a Background picture (full letterhead artwork, best at A4 shape) and choose its Fit and Strength. When the artwork already has the company's header and footer, click My picture already has the header and footer.",
          "Under Header set the Header height, the Company logo and its Logo position, the Text (one line per row), and if you like a Header picture, a Colour band or a Line under the header. Do the same under Footer.",
          "Under Content area set the Left margin, Right margin, Space below the header and Space above the footer. The dashed frame in the Page preview is where documents print.",
          "Optional: under Watermark choose Company logo, Text or Picture, with its Strength, Size and Angle.",
          "Click Save draft to keep your work, and Preview a document to open a sample quotation on the design as a PDF.",
        ],
      },
      {
        title: "Finalize and choose the documents",
        steps: [
          "Click Finalize and confirm. The company's first finalized template is used for every document straight away.",
          "Under Use for tick the documents that print on this template, or tick Default to use it for every document not ticked on another template, then click Save choice.",
        ],
      },
      {
        title: "Change a template in use",
        steps: [
          "Change the design and click Save draft: documents keep printing on the finalized version, and the template shows Changes not finalized.",
          "Click Finalize to update the documents, or Back to finalized to throw the draft's changes away.",
          "To try another look without touching the one in use, click Make a copy (the copy button), change the copy and finalize it.",
        ],
      },
      {
        title: "Print quotations as a letter",
        steps: [
          "Open Quotation layout and choose Letter, and the Font (Serif looks like a typed letter).",
          "Write the Opening lines (the first line is the greeting) and the Closing words, such as Thanks & Regards.",
          "Upload the Signature (a scan, best on a transparent background), set its Signature height, and write the lines Under the signature, such as a job title and mobile number.",
          "Click Preview a document to check a sample, then Finalize. Quotations print as a letter from then on.",
        ],
      },
    ],
    fields: [
      { name: "Text", meaning: "The header or footer lines. {company}, {legalName}, {address}, {phone}, {email}, {website} and {taxNumber} are filled in from Company Settings." },
      { name: "Quotation layout", meaning: "Standard: the boxed layout. Letter: ref and date, the customer and Attn (the customer's primary contact), the subject, your opening lines, one plain table showing discount and tax columns only when used, the total in words, terms, notes and validity, then the closing and signature. {customer}, {contact}, {salesPerson} and {salesPersonEmail} fill in." },
      { name: "Picture placement", meaning: "Fill the whole area (edge to edge, trimmed to fit), or left, centre or right inside the margins." },
      { name: "Content area", meaning: "Where documents print: below the header and its space, above the footer and its space, between the side margins." },
      { name: "Use for", meaning: "The documents that print on the template. A document prints on the template it is ticked on, else on the Default one, else in the standard look." },
    ],
    statuses: [
      { name: "Draft", meaning: "Never finalized: no document prints on it yet." },
      { name: "Final", meaning: "Documents print on this version (v1, v2…)." },
      { name: "Changes not finalized", meaning: "The draft differs from the finalized version; documents still print on the finalized one." },
    ],
    rules: [
      "Only the finalized version prints. Documents already printed or sent don't change.",
      "The company details in the header and footer are filled in when you finalize: after changing the address or phone in Company Settings, finalize the template again.",
      "The content area must be at least 140 mm wide and 150 mm high, and the side margins 5 to 40 mm.",
      "On a template, documents leave out their own coloured band and logo: the document's name and number print at the top of the content area.",
      "Pictures: PNG, JPEG or WebP, up to 2 MB each; bigger pictures, GIF and BMP are made smaller and converted for you. A company can keep up to 20 templates.",
      "The letter layout is for quotations; the other documents keep their own layout on the template. A quotation's internal notes never print.",
      "Payslips, statements, reports and list exports keep their own look.",
    ],
    related: [
      { route: "/company-settings", label: "Company Settings", why: "The logo, colour and details the template fills in" },
      { route: "/quotations", label: "Quotations" },
      { route: "/invoices", label: "Invoices" },
    ],
    flows: ["company-setup"],
  },
  {
    id: "notification-settings",
    route: "/notification-settings",
    module: "Settings",
    title: "Notification Settings",
    summary: "Which channels carry the company's alerts (bell, email, SMS, WhatsApp, Slack, Teams, webhook), and the automatic payment reminders customers get, with their text.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Switch a channel on",
        steps: [
          "Under Alert channels, turn on the channel's switch.",
          "Choose its Provider (SMS: Twilio, Unifonic, Msegat or Taqnyat; Email: MyTrade's mail server or your own SMTP) and fill in the account details from that provider.",
          "Tick Which alerts it carries, and choose Send: all alerts, medium and high, or high only (SMS and WhatsApp are charged per message).",
          "Click Save, then Send test: SMS, WhatsApp and email go to you; Slack, Teams and the webhook post to their place.",
        ],
      },
      {
        title: "Send emails from your own address",
        steps: [
          "On the Email channel choose Your mail server (SMTP), enter its details and the Send from address, and click Save. It also counts when the channel's switch is off: the switch is only for alerts. The server must be reachable on the internet: one inside your office network is refused.",
          "From then on quotations, proformas, portal order emails, purchase orders, RFQs, payslips, payment reminders and statements go out from that address.",
          "Without your own server MyTrade sends them in your company's name, and answers go to the email in Company Settings. Check that it is right.",
          "What was sent, and why something wasn't, is in Recent deliveries.",
        ],
      },
      {
        title: "Mobile numbers for SMS and WhatsApp",
        steps: ["Enter each person's Mobile on Settings → Users. A local number (050…) gets your company's country code; one typed with + is used as it is."],
      },
      {
        title: "WhatsApp template",
        steps: ["In WhatsApp Manager create a template with two body variables, {{1}} for the title and {{2}} for the details, get it approved, then enter its name and language here."],
      },
      { title: "Switch a channel off", steps: ["Turn its switch off and click Save. Its settings stay for when you switch it back on."] },
      {
        title: "Phone notifications",
        steps: [
          "On the Phone notifications channel choose which alerts it carries (approvals, reminders and deliveries to begin with) and click Save.",
          "Ask your people to turn them on themselves on each phone or computer: CRM → My day, or My preferences → Phone notifications.",
        ],
      },
      {
        title: "Staff WhatsApp",
        steps: [
          "On the WhatsApp channel set Staff WhatsApp to ON and click Save.",
          "Optional: in WhatsApp Manager create an authentication template with a copy-code button, and enter its name and language under Code template name. Without it the code goes in your alert template.",
          "Ask your people to prove their number on My preferences → My WhatsApp. Until they do, they get nothing on WhatsApp.",
          "To decide approvals from WhatsApp: create a template with {{1}} for the title, {{2}} for the details and two quick-reply buttons, Approve then Reject (and an Arabic one if you like), get it approved, and enter its name under Approval template name.",
        ],
      },
      {
        title: "Payment reminders",
        steps: [
          "Tick Send automatic payment reminders and set the Days before the due date (0 = none), Then every (days) and At most (overdue reminders).",
          "Enter Replies go to (empty: the company email on the invoice).",
          "Change the Subject and Message templates if you like (Use built-in text restores them), then Save template.",
        ],
      },
      {
        title: "Email templates in Arabic",
        steps: [
          "Under Email templates, click Arabic. The customer emails (payment reminders, statement of account, payment plan and its instalments, and the invoice sent when goods go out) each have a built-in Arabic text, edited right to left.",
          "Change the Arabic subject and message like the English ones and click Save template; Use built-in text brings back the built-in Arabic and leaves your English text as it is.",
          "A customer whose Message language (on the customer) is Arabic gets the Arabic text; the others get English. Emails to staff are sent in English only.",
        ],
      },
      {
        title: "Reminders to approvers",
        steps: [
          "Under Reminders to approvers, set Remind after (days): a leave, attendance or comp-off request still waiting that many days later is emailed to its approver again, in the morning (company time), then every as many days, at most 3 times. 0 = no reminders; until you choose, 2 days.",
          "Reminders go only when approval emails are on (the Email channel carries Approvals).",
        ],
      },
    ],
    rules: [
      "Reminders are emailed in the morning (company time) to the customer email on each unpaid invoice; Send payment reminder on Invoices sends one by hand. Tick Also by SMS / Also by WhatsApp to text them too, to the phone on the customer (that channel must be on under Alert channels).",
      "A send that fails because the provider is down or busy is tried again after 1, 5, 15, 60 and 240 minutes (Retrying in Recent deliveries); a wrong key or number is not retried. Each person can turn SMS and WhatsApp off for themselves on My preferences.",
      "Keys and passwords are stored encrypted and never shown again; leave a saved one empty to keep it. A channel that fails never stops the others; Recent deliveries shows what went out and why something failed.",
      "Slack, Teams and the webhook must be https:// addresses on the internet; addresses inside your network are refused.",
      "Phone notifications go through the phone's or browser's own push service (Google, Apple, Mozilla or Microsoft), encrypted so that only the person's device can read them. They need MyTrade on https and push keys on the server, which whoever runs the server sets once. Each person has up to 10 devices.",
      "Reminder stages (optional, up to four) replace the repeating overdue reminder: each goes once, from its number of days after the due date, in its tone (Friendly, Firm or Final notice, each with its own template). A missed stage jumps to the one reached. A promise to pay logged on a CRM conversation holds automatic reminders to that customer until the promised day and three days after; sending by hand still works.",
      "Monthly statements: on the chosen day (1 to 28) each month, from 9:00 company time, every customer who owes you gets a statement of account by email: their open invoices oldest due first, what is overdue and the total (per currency). Send statements now sends one to everyone who owes today. Customers without an email are skipped and listed under Recent runs.",
      "Late payment fees: once a month on the chosen day, each issued invoice overdue by more than the grace days is charged once: a percent a month of what is still owed, or a fixed amount (fees below the smallest fee are left out). One customer's fees in one currency become one fee invoice, due on receipt, without tax, posted to Other income (4900) and never charged a fee itself. They are drafts to check and issue unless Issue fee invoices automatically is ticked; delete a draft or cancel an issued one to waive it. Preview this month shows what would be charged.",
      "Morning summary: once a day at the chosen hour (5:00 to 11:00, company time), company admins, finance managers and/or sales managers get yesterday's sales invoiced and money received, cash and bank, what customers owe overdue and the bills due within a week, in the company's currency. It is a System alert, so it goes on the alert channels that carry System alerts. Show today's shows it without sending; Send now sends it at once. Profit in it adds the gross profit and margin of yesterday, the last seven days and the month so far against the same days before, and (Gross and net profit) the month's net profit, an estimate with monthly costs spread by day. Until you choose, sales managers are not told the net profit. A text message is cut at 480 letters, so the month's figures come last.",
      "Profit alerts: once a day, from 6:00 company time, each ticked cause is checked against your limit: gross margin, sales returns, till cash differences, stock written off, failed deliveries and fines of the last 7 days; landed cost of 4 weeks against the 12 before; each expense category over the last month against the three before; and overtime of the last approved payroll month. Company admins and/or finance managers are told once, as a System alert; it closes by itself when it is back within the limit, and can come again later. Rises smaller than the amount you set are ignored. Check now shows what is past its limit without alerting anyone. A cause whose figures can't be read waits for the next day. Seeing and setting them needs the finance approval right.",
      "The bell shows each alert to the people who can act on it, and it clears once that's done. Approvals: purchase requests and orders, vendor payments over the limit, leave and attendance requests, exit requests, payroll runs, and sales orders on credit hold (go to whoever can release them). Stock: low and out of stock, and batches with stock left 30 and 7 days before they expire and once expired. Invoices: overdue invoices, e-invoices rejected by ZATCA or the UAE network, and till sales whose invoice couldn't be made. Reminders: CRM calls, meetings and tasks 30 minutes before they're due and again once overdue (to the person assigned), leads and open deals with no follow-up for the days set in CRM Settings and deals past their expected close date (to the owner), post-dated cheques the day before their date, letters of credit before their expiry and latest shipment dates, employee documents before they expire, and compensatory off a week before it lapses (to the employee). Deliveries: returned or failed, and still not delivered after their delivery day. System: online store orders that need attention, store syncs that fail, and API keys 14 and 3 days before they expire.",
      "WhatsApp: an optional Arabic template goes to people who use MyTrade in Arabic (their own language on My preferences, else the company's). An optional document template (a Document header and two body variables: the customer's name and what is sent) lets invoices, quotations and statements go to customers as PDFs. Customers whose Message language is Arabic get the Arabic alert template and, when you enter one, the Arabic document template.",
      "Arabic emails read from right to left. If you wrote the English text itself in Arabic and saved no Arabic one of your own, everyone keeps getting yours.",
      "Staff WhatsApp ON: alerts go on WhatsApp only to people who proved their own number with a code, and only while it is still the mobile on their user; the morning summary comes too, even when System alerts aren't ticked. From 21:00 to 07:00 (their time zone, else the company's) only High alerts go at once; the rest wait until 07:00. Each link is a short address that opens the record only for the person it was sent to, after they sign in, and stops working after 60 days. OFF: WhatsApp alerts go to every mobile on a user, as before.",
      "Approvals on WhatsApp: leave, on-duty / WFH, regularization and comp-off requests and their cancellations, purchase orders and requisitions, vendor payments over the limit, sales orders on credit hold and quotation price approvals come with Approve and Reject buttons. A press counts once, only from the number it was sent to, within 72 hours. It is decided as that person, exactly as on the approval page: their rights, approval limits and \"not your own request\" apply, and it shows in the audit log under their name. Reject (and releasing a credit hold) needs a reason: the next message within 30 minutes is taken as it. Reject on a credit hold leaves the order on hold. Something a button can't do (already decided, over your limit, a second approval) is answered with the reason and a link to open it. An approval held for quiet hours goes at 07:00 without buttons.",
      "Asking on WhatsApp: a message from a staff member's proven number goes to MyTrade, never into the WhatsApp inbox; everyone else's stays with the inbox. A question is answered by Ask MyTrade as that person: only the reports their rights open, read only, counted in the company's AI allowance, at most 20 questions an hour each; the last few questions and answers of the past 15 minutes are kept so a follow-up works. summary (ملخص) sends today's morning summary to people who may see it; approvals (موافقات) sends the newest five things waiting for their decision, with buttons when the approval template is set; stop turns their Staff WhatsApp off (and opts the number out, as STOP always does). Answers can only go within 24 hours of their message, which is always the case for an answer.",
    ],
    related: [{ route: "/invoices", label: "Invoices" }],
  },
  {
    id: "compliance-updates",
    route: "/compliance-updates",
    module: "Settings",
    title: "Compliance updates",
    summary: "The tax, e-invoicing and payroll rule changes for your company's country, brought with each MyTrade release: what changed, what to do, and who dealt with it.",
    who: [
      { role: "Tenant Admin", can: "See every change for the company, mark changes done, and mark them not done again." },
      { role: "Finance approver (INVOICE:APPROVE)", can: "See and mark done the VAT, e-invoicing, Corporate Tax, GST and TDS changes." },
      { role: "HR approver (HRM:APPROVE)", can: "See and mark done the payroll changes." },
    ],
    tasks: [
      {
        title: "Deal with a new change",
        steps: [
          "Click the bell alert Rule change: …, or open Settings → Compliance updates. New changes are under To do.",
          "Read What changed and What to do. Click Open the page to go where it is set up in MyTrade.",
          "Where MyTrade can count it, the change says what is still to fix, for example 12 products without an HSN / SAC code. Click Fix them to open that list.",
          "Do what it asks, or ask your tax adviser to.",
          "Click Mark done, write what you did (for example the codes you changed), and click Mark done again. The bell alert closes.",
        ],
      },
      { title: "See what was done earlier", steps: ["Open Done: each change shows who marked it, when, and their note.", "Earlier changes lists changes from before the last 90 days that nobody marked done."] },
      { title: "Undo a done mark", steps: ["Open Done, find the change and click Mark not done. Only a company administrator can."] },
      {
        title: "See the rules in force",
        steps: [
          "Open Rules in force: the rates and limits your tax and payroll calculations use now, by area, with the day they apply from.",
          "Built into MyTrade means it changes with MyTrade releases; Your settings means you set it, on the page the rule links to.",
          "Or ask MyTrade, for example: What changed for us this year? or Which TDS rates do we use?",
        ],
      },
    ],
    fields: [
      { name: "To do", meaning: "Changes in force since the last 90 days, not yet marked done." },
      { name: "Coming up", meaning: "Changes that start later, not yet marked done. You can prepare and mark them done before they start." },
      { name: "Still to fix", meaning: "What MyTrade counted in your records that the change still needs: tax codes at an old rate, products without an HSN / SAC code, employees in Saudi Arabia without a GOSI number. Counted each time you open the page." },
      { name: "Done", meaning: "Changes someone marked done, with their note." },
      { name: "Earlier changes", meaning: "Changes that started more than 90 days ago and were never marked done: for reference." },
      { name: "Checked against the law", meaning: "The day a person compared the entry with the law. Without it, confirm with your adviser before relying on it." },
      { name: "Rules in force", meaning: "UAE Corporate Tax and VAT or GST codes, India's TDS sections, PF, ESI and gratuity, Gulf pension and GOSI rates and gratuity: what the calculations use, read from them, so it is what your figures are worked out with." },
    ],
    rules: [
      "Changes follow the country, tax regime and modules in Company Settings: an Indian company with GST and Invoice gets the GST changes, a UAE company the UAE ones.",
      "Each new change raises one bell alert, to company administrators and that area's approvers. Marking it done closes the alert; marking it not done doesn't raise it again.",
      "A change not done yet is reminded 30 days before it starts and on the day, with what is still to fix. A change announced within those 30 days isn't reminded again before the day.",
      "Marking done and not done is written in the Audit Log.",
      "The changes come with MyTrade releases; nothing is fetched from tax authorities.",
      "Ask MyTrade answers from the same changes and rules, and only with the areas the person asking deals with.",
    ],
  },  {
    id: "privacy-requests",
    route: "/privacy-requests",
    module: "Settings",
    title: "Privacy requests",
    summary: "Someone outside your company asks what you hold about them, for a correction, or to be erased. Finds them in every module, and keeps what you did as proof.",
    who: [{ role: "Tenant Admin", can: "Note requests, download, correct and erase a person's data, and close requests." }],
    tasks: [
      {
        title: "Note a request",
        steps: [
          "Click New request, or They ask for their data, or to be erased… on their lead, contact or customer page.",
          "Choose what they ask for, and enter their email addresses and phone numbers. Both are looked for, however they are written.",
          "Enter the day it came and how. It should be answered within 30 days.",
          "Click Save and look: everything found is shown, module by module.",
        ],
      },
      {
        title: "Make sure that it is them",
        steps: ["Call back on a number you already have, or see a document.", "Click Edit and write down how. Nothing is given out, changed or erased before."],
      },
      { title: "Give them a copy of their data", steps: ["Click Download their data: a ZIP with one table (CSV) for each kind of record.", "Send it to them in a safe way, and click Close as answered."] },
      {
        title: "Correct it",
        steps: ["Click Correct…", "Enter the new name, or the new address instead of the old one.", "Untick leads and contacts that are somebody else's, and click Correct."],
      },
      {
        title: "Erase it",
        steps: [
          "Look through what was found, and untick leads and contacts that are somebody else's.",
          "Open what says Stays with Give them another address first, and change it there.",
          "Click Erase…, read what it warns of, type ERASE and click Erase for good. It can't be undone.",
          "If a module could not be asked, the request says Partly erased: click Erase… again later.",
        ],
      },
      { title: "Refuse it", steps: ["Click Refuse… and write down why, as you told them. For example when it isn't them."] },
    ],
    fields: [
      { name: "Goes", meaning: "The record is deleted: contacts, notes and documents with their files, one-time codes, waiting messages, a customer's or vendor's further addresses." },
      { name: "Is emptied", meaning: "The record stays for your figures without the person in it: leads, the words of tasks and interactions, the name in deals, the messages sent." },
      { name: "Stays", meaning: "Invoices, orders, quotations, proofs of delivery, logins, and the main address of a customer or vendor. The reason is written beside it." },
    ],
    rules: [
      "A phone number matches with its country's code, or without it if it has at least eight digits. Look through the leads and contacts: what matches could be somebody else.",
      "An erased lead is called Erased person and set to Lost, so nobody follows it up. One that became a customer stays converted.",
      "Nothing is sent to them any more. Only their bare address is kept in Consent & Opt-outs, so that a list pasted in later doesn't have them written to again.",
      "Erased, the request itself forgets them: their initials and a masked address are left, with what was done, when and by whom.",
      "Invoices and other documents stay as they were issued, as tax law asks. So do the names in the Audit Log, until its own time is over.",
      "Your own employees are HR's: they are shown, and nothing of them is changed here.",
      "Files stored with a lead aren't in the download; give them on request. Customers' names and points of sale aren't searched, only addresses.",
      "You are reminded a week and a day before a request is due, and when it is overdue.",
    ],
    related: [
      { route: "/consents", label: "Consent & Opt-outs" },
      { route: "/audit-log", label: "Audit Log", why: "That a request was answered, without the person." },
    ],
  },
  {
    id: "audit-log",
    route: "/audit-log",
    module: "Settings",
    title: "Audit Log",
    summary: "Who did what and when: every important change in every module, with the fields before and after.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Find a change",
        steps: ["Choose From and To, the module, action and user, and search (invoice no., name…).", "Click Details for the fields that changed: Before and After."],
      },
      {
        title: "Look into unusual sign-ins",
        steps: [
          "Switch on Unusual sign-ins under Company → Smart checks.",
          "Click Show at the top of the log, then a person's name for all their sign-ins.",
          "Ask them. If it was not them, change their password and turn on two-step sign-in.",
        ],
      },
    ],
    rules: ["Entries are kept for the retention set in Company Settings."],
    related: [{ route: "/company-settings", label: "Company Settings" }],
  },
  {
    id: "data-location",
    route: "/data-location",
    module: "Settings",
    title: "Data location",
    summary: "Where each kind of your company's data is kept, what always stays on the main server, what is sent outside MyTrade, and copies left by a move.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "See where your data is",
        steps: [
          "Your business data shows the country of your records, custom field values, stored files and exports. (main server) after a country means they are on the server every company uses.",
          "Always on the main server lists what stays there even when your business data is in another country.",
        ],
      },
      {
        title: "Answer a customer or an auditor",
        steps: [
          "Read both lists, then Sent outside MyTrade for the services your company allows. Click Change in Company Settings to switch one off.",
          "Under Copies and backups see whether an old copy is still kept somewhere, and until when. Moves so far has the dates.",
        ],
      },
    ],
    rules: [
      "The page shows where the data is now, not what was agreed: files that couldn't move with the records are shown where they still are.",
      "After a move the old copy is kept for 30 days, unless your provider deletes it sooner. Backups made before the move last until they expire.",
      "Only your provider can move the company to another country. During a move everyone can look, but nobody can change anything.",
      "Whether this meets the law of your country is for a lawyer to say.",
    ],
    related: [
      { route: "/company-settings", label: "Company Settings", why: "Outside services, AI and data export" },
      { route: "/audit-log", label: "Audit Log", why: "Who started a move" },
    ],
  },
  {
    id: "my-customers",
    route: "/my-customers",
    module: "Settings",
    title: "My customers",
    summary: "For MyTrade partners: the companies you brought, with their plan, renewal and users, and your requests for new ones.",
    who: TENANT_ADMIN,
    tasks: [
      { title: "See which customers need a call", steps: ["Look at Renewal for trials and plans that end soon, and at Users for companies at their limit (red)."] },
      {
        title: "Ask for a new customer",
        steps: [
          "Click Ask for a new customer: the Company name, its administrator's name and email, the Plan, and Trial days if you agreed a trial. Send request.",
          "Follow it under Your requests. A notification tells you the answer; Withdraw takes back one that is still waiting.",
        ],
      },
      {
        title: "Ask a customer to let someone in",
        steps: [
          "Under Support access click Ask to help: the Customer, Who will help, what for, the Modules, what they may do and for how long.",
          "The customer's administrator decides. Your person is told, and opens the company from Support access. End finishes it early.",
        ],
      },
    ],
    rules: [
      "The menu shows this page only to companies that are MyTrade partners.",
      "Nothing is created before MyTrade approves. The administrator then gets an email to choose a password.",
      "You see a customer's plan, status, renewal and number of users. You see its data only while it lets one of your people in.",
      "Under Your commission a month appears once MyTrade has approved it. The percents are of the agreed plan price before tax: one for periods started in the customer's first year, one after it.",
    ],
    related: [{ route: "/support-access", label: "Support access" }, { route: "/company-settings", label: "Company Settings" }],
  },
  {
    id: "support-requests",
    route: "/support-requests",
    module: "Settings",
    title: "MyTrade support",
    summary: "Ask the people who run MyTrade when something doesn't work or you can't find how, and read their answers.",
    who: [
      { role: "Everyone at the company", can: "Send requests and follow their own." },
      { role: "Tenant Administrator", can: "Read and write on everyone's requests in the company (needs the Users admin right)." },
    ],
    tasks: [
      {
        title: "Ask for help",
        steps: [
          "Click New request. Or press F1 on the page you need help with and click Ask MyTrade support: the request then names that page.",
          "Choose what it is about, say it in a few words, then what you did, what you expected and what happened. Give document numbers.",
          "Tick We can't work until this is solved only when that is so: those are answered first. Click Send.",
        ],
      },
      { title: "Read the answer", steps: ["The bell tells you when MyTrade answered. Click it, or open the request from the list.", "Write again if it didn't help, or click Mark as solved."] },
    ],
    statuses: [
      { name: "With MyTrade", meaning: "MyTrade has to answer." },
      { name: "MyTrade answered", meaning: "It's your turn: write again or mark it as solved." },
      { name: "Solved", meaning: "Closed by you or by MyTrade. Writing on it opens it again." },
    ],
    rules: [
      "Never write passwords or card numbers. MyTrade doesn't ask for them.",
      "Files can't be attached. Give the document's number instead.",
      "You can send 10 requests in 24 hours.",
    ],
    related: [{ route: "/help", label: "Help" }],
  },
  {
    id: "platform-support-requests",
    route: "/platform/support-requests",
    module: "Settings",
    title: "Support requests",
    summary: "What people at the companies asked MyTrade, answered here.",
    who: SUPER_ADMIN,
    tasks: [
      {
        title: "Answer a request",
        steps: [
          "Open one from the top: those who can't work come first, then whoever has waited longest.",
          "Write Your answer and click Answer, or Answer and close when nothing is left to do. The person is told in the bell.",
        ],
      },
      {
        title: "Sort a request",
        steps: [
          "Open it. Under Sort this request choose the kind, urgency, module and the help page that fits, or click Sort with AI to have them proposed with a summary and what to ask the company.",
          "Check the proposal, correct it and click Save the sort. The urgency and module then show in the list.",
        ],
      },
    ],
    statuses: [
      { name: "To answer", meaning: "The company wrote last." },
      { name: "Waiting for them", meaning: "You answered; it's the company's turn." },
      { name: "Solved", meaning: "Closed by either side. It comes back to the top list when the company writes again." },
    ],
    rules: ["Sort with AI shows only when AI is set up on the server. For a problem it can also name the section of RUNBOOKS.md to open.", "The sort is on none of the company's pages, but the full export of its data has it.", "AI answers no request and saves nothing. The company's and person's names aren't sent, and email addresses, long numbers and passwords in the text are hidden.", "The company sees MyTrade as the writer, not your name.", "The list shows at most 200 requests of each status.", "An email about each new message goes out only when the server has an address for it (support.notify-email)."],
    related: [{ route: "/platform/tenants", label: "Tenants & Modules" }],
  },
  {
    id: "support-access",
    route: "/support-access",
    module: "Settings",
    title: "Support access",
    summary: "For a MyTrade partner's people: the customers that let you in to help, each opened in a tab of its own.",
    who: [{ role: "People of a MyTrade partner", can: "Open the companies whose administrator let them in, for the time and modules agreed." }],
    tasks: [
      {
        title: "Help a customer",
        steps: [
          "Click Open beside the company. It opens in a new tab with a yellow bar that says whose company it is, what you may do and until when.",
          "Click Leave when you are done. Your own company stays open in your other tabs.",
        ],
      },
    ],
    rules: [
      "A company is listed only while its administrator lets you in. When they end it, or the time is over, the tab closes the company within 5 minutes.",
      "Everything you do there is in the customer's audit log under your name and your company's.",
      "You never reach users and rights or company settings, and you can't approve, delete or export.",
      "A link opened in another new tab opens your own company, so stay in the tab with the yellow bar.",
    ],
    related: [{ route: "/my-customers", label: "My customers" }],
  },
  {
    id: "my-add-ons",
    route: "/my-add-ons",
    module: "Settings",
    title: "My add-ons",
    summary: "For MyTrade partners: programs of your own that companies can connect to MyTrade, and where each stands with MyTrade's review.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Offer an add-on",
        steps: [
          "Click New add-on: the Name, a line on what it does, the Email for help, and After installing (where the key and the signing secret go in your program).",
          "Tick the Rights it needs, then the Events to tell it about and the https address they go to. Save draft.",
          "Click Send for review. MyTrade approves it, or refuses it with a reason; you are told in the bell.",
        ],
      },
      { title: "Change it later", steps: ["Click New version, change it and send it for review. Companies that have the add-on keep the old rights until they agree to the new version."] },
      { title: "Stop offering it", steps: ["Click Stop offering: no new company sees it. Those that have it keep it."] },
    ],
    rules: [
      "An add-on works through the API with a key of each company, and is told about events by signed calls, as described on API keys and Webhooks. Try it first with an API key of your own company. None of your code runs inside MyTrade.",
      "It can never have rights to users or a module's Admin right. An event can be chosen only with the right to see its module.",
      "Each call names the company (companyId) and is signed with that company's own secret.",
      "You see how many companies have it, not which. MyTrade takes no payment for add-ons: what yours costs is between you and the company.",
    ],
    related: [{ route: "/my-customers", label: "My customers" }, { route: "/api-keys", label: "API keys" }, { route: "/webhooks", label: "Webhooks" }],
  },
  {
    id: "adoption",
    route: "/adoption",
    module: "Settings",
    title: "Adoption",
    summary: "How much your company uses MyTrade: a score from 0 to 100, with each person's and each module's use.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Find who isn't using the system",
        steps: ["Choose the last 4, 8 or 12 weeks.", "Open People: the least active come first, with their active weeks and the modules they may use but didn't."],
      },
      { title: "Find unused modules", steps: ["Open Modules: each one's score, how many of the people who may use it did, and when it was last used."] },
      {
        title: "See what to start with next",
        steps: [
          "Switch on What to start with next under Company → Smart checks.",
          "Its box names up to 3 modules you have but don't use. Click one to open it.",
        ],
      },
    ],
    rules: [
      "A person is active in a week when they signed in or did something the audit log records. Weeks before their login existed don't count.",
      "A module counts for each 4 weeks in which somebody worked in it. The company's score is half people, half modules. 70 and more is good, below 40 is low.",
      "Only staff logins that are active now count: no customer portal accounts, API keys or scheduled jobs. People who left are gone from earlier weeks too.",
      "Looking at pages isn't recorded, and neither are attendance punches: Attendance has no score.",
      "The score before is left out when the audit log isn't kept that long.",
    ],
    related: [{ route: "/audit-log", label: "Audit Log", why: "What was recorded" }],
  },
  {
    id: "risk-findings",
    route: "/risk-findings",
    module: "Settings",
    title: "Risk & fraud",
    summary: "What looks unusual in the audit log: bank details changed before a payment, money moved at night, people approving their own requests.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Look at what was found",
        steps: [
          "Open Company → Risk & fraud: open findings come first, high before medium and low.",
          "Click a finding: what the rule saw and the audit log entries behind it.",
          "Check it, for example call the vendor on a number you already had, then write a note and click Mark reviewed, or Dismiss when it is fine.",
        ],
      },
      { title: "Check now", steps: ["The rules run every night. Click Check now to run them at once, for example after changing a vendor."] },
      {
        title: "Hear about high findings",
        steps: [
          "A high finding shows in the bell of every administrator, except the person it is about.",
          "It also goes out on the alert channels (WhatsApp, email, SMS…) switched on for System alerts under Alert channels.",
          "Ask MyTrade answers questions like \"anything suspicious this week?\" from the open findings.",
        ],
      },
    ],
    rules: [
      "Bank details changed, then paid (high): a vendor's bank details changed and the vendor was paid within 14 days.",
      "Unusual bank detail change (medium): a vendor's or the company's bank details changed out of working hours, or by someone who made no such change in the half year before while others did.",
      "Out of working hours: payments, refunds, price and order approvals, role changes and till PIN removal before 7:00, from 20:00 or on the weekend (from Company profile). Medium when money moved, else low; one finding per person and day.",
      "Approved own request (medium): the person who raised a payment, order or price approval approved it too. Approval limits can make a second person approve.",
      "Many in one day (medium): one person deleted 10 or more records, or recorded 5 or more refunds, in a day.",
      "Duplicate vendor payment: a bill paid beyond its total (high), or the same vendor paid the same amount in the same currency twice within 7 days (medium).",
      "Manual journal to cash or bank (medium): a journal typed in by hand that moves a cash or bank account, by someone who posted no such journal in the half year before while others did.",
      "Till difference: a shift closed with cash over or short by more than 50 (medium; high from five times that). Till often short (medium): one cashier's shifts closed short 3 times in 30 days.",
      "Quick cash refunds of own sales (medium): in 30 days a cashier paid cash back on 3 or more of their own sales within an hour of selling. A till sale is never voided, only returned, so this is where a void would show. The finding says how many no other person approved.",
      "More refunds, or more discounts, than other cashiers (medium): in 30 days a cashier made 5 or more counter refunds, or sold 5 or more lines below the price, and at least 3 times the other cashiers' share. Cashiers are compared only when they and the others sold enough; exchanges don't count as refunds. A finding may only mean that this person handles the returns.",
      "Stock shrinkage: in a warehouse, a product's stock written off as lost or damaged in the last 30 days is at least 2% of what was sold or issued, and worth at least 500 (high from three times the share, or when nothing went out).",
      "Unusual overtime (medium): in last month's payroll, a person's overtime pay is at least twice both their own average of the six months before and the median of others in their department. Only overtime paid in the same currency is compared.",
      "Open Rules and limits to turn a rule off or change its numbers and the working hours; amounts are in the company currency. Changes count from the next check and are in the audit log.",
      "Findings never block or change anything, and are never deleted: a dismissed finding keeps its note. Each is raised once.",
      "A finding about you is reviewed by another administrator. Reviewing and dismissing are in the audit log.",
      "Scheduled jobs are left out of the rules about people.",
      "Each high finding is announced once; reviewing or dismissing it takes it off the bell. The morning summary adds a line with the new findings when it goes to administrators only.",
    ],
    related: [
      { route: "/audit-log", label: "Audit Log", why: "The entries behind each finding" },
      { route: "/purchase-service/approval-limits", label: "Approval limits", why: "A second person for payments and orders" },
    ],
  },
  {
    id: "smart-checks",
    route: "/smart-checks",
    module: "Settings",
    title: "Smart checks",
    summary: "Checks that point at what is worth a second look before you confirm, award, issue, close or approve. All are off until you switch them on.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Switch a check on",
        steps: [
          "Open Company → Smart checks and tick the ones you want. Each says what it looks at and where its result shows.",
          "Change the limits if you like: how many times the usual makes an order unusual (5 at first), and how far above the usual a price is flagged (10% at first).",
          "Click Save. The change reaches every page within half a minute.",
        ],
      },
      {
        title: "Book a missing cost at month end",
        steps: [
          "Switch on Accrual suggestions, then open Month Close for the month.",
          "Under the steps, find the bills and expenses that usually come and aren't in yet.",
          "Click Open as journal entry: the date, amount and reversal are filled in. Check the accounts and save it. Nothing is posted before that.",
        ],
      },
    ],
    rules: [
      "Lead scoring: on Leads, a grade A, B or C and a score out of 100 for each open lead, with the reasons. Source, country, expected value and company name count by how often such leads were won in your last two years (fixed starter points under 20 won or lost leads); status, recent contact, an open deal, quiet time and contact details count fixed points. A from 70, B from 45.",
      "Campaign audience: on Campaigns, whom to write to for five goals, and how many such customers bought before, after a campaign and without one.",
      "Meeting brief: the Brief button on a customer, lead or deal opens one page for a call or visit, with up to five things to talk about. Everyone sees only what they may open already.",
      "Call and visit notes: after a visit, an interaction or a recorded communication is saved, Next steps offers the follow-up tasks, promise to pay and new close date or value of the deal its note mentions, to check and save. In My day, a call or meeting marked done offers Add a note. Fixed rules, no AI.",
      "Tone alerts: a mark, Unhappy or May leave, on customers who write so on WhatsApp, by email or on a ticket, with their own words, for 30 days. Whoever looks after them gets one alert per conversation in 7 days, and Customer health shows the mark beside the health. Fixed rules, no AI, so it can be wrong. See Service tickets help.",
      "Search in plain words: on quotations, sales orders without a quotation, Rep Mode and the customer portal, products are found by words in any order, in English or Arabic, also with a typing mistake. They are listed under Also close and never picked by themselves. Fixed rules, no AI. See Quotations help.",
      "Questions in the customer portal: customers get a tab Ask, where AI (Claude, by Anthropic) answers questions about their own orders, invoices, payments, statement and rebates. It uses your plan's AI uses, at most half of them in a month. See Customer Portal help.",
      "Requisition from a note: on a new or draft purchase requisition, what is needed is typed, pasted or said, and the lines, date and place are proposed to check and add. Nothing is saved or submitted by it. Fixed rules, no AI. See Purchase Requisitions help.",
      "Margin guard: the lines of a sales order below the margin floor, shown when you confirm it, with the price that keeps the floor. Set the floor in Pricing rules. Only people who may see cost see it.",
      "Unusual order check: a quantity or total many times the customer's usual, an item or address they haven't had, or much shorter notice. It needs at least 3 earlier orders in the last twelve months.",
      "Vendor scorecard: shown on a request for quotation. The score counts on-time delivery for 50, goods not rejected or sent back for 30 and the price trend for 20. A from 85, B from 70, C from 50, else D; no grade under 3 receipts.",
      "Price variance alert: a purchase order line against the middle price of the same item in the last twelve months (at least 2 purchases), and a bill without a goods receipt against the vendor's earlier ones (at least 3).",
      "Stock count picks: on Stock Count, what to count next in the warehouse. Items that make up the first 80% of its stock value are due every 30 days, the next 15% every 90, the rest every 180; half that after a difference in the last year. Stock below zero is always listed first; then value, past differences, movement and time since the last count decide. The stock on hand isn't shown, so the count isn't led by it.",
      "Data quality score: on Products, Customers and Vendors, how complete the records in use are; 100% only when nothing is missing. Tax codes, HS codes and tax numbers are asked for only when your company's country has VAT or GST, and a tax number only from customers and vendors in that country. Retail customers who pay cash and leads are left out. A vendor that isn't registered for tax stays below 100%.",
      "Tax number check: on Customers and Vendors, the tax numbers of records in use that need a look: not in their country's format, a mistyped GSTIN (its last character is a check on the others), the same number on two records, a PAN that isn't the one inside the GSTIN, or a GSTIN from a state where the record has no address. The last one can be right for a buyer with several branches. A wrong number is also refused when you enter or change one, whether this is on or off; one saved earlier doesn't stop other changes. It doesn't ask the tax authority whether a number is registered.",
      "Address clean-up: on Customers, Vendors and Customer Addresses, for people who may change them. It suggests the names the forms use for countries, emirates, Saudi regions and Indian states, your own most used spelling of each city and the postal code in the country's format, and moves a state, country or PIN code out of the city. What only follows from the rest of the address, another name of a city and what looks like a typing slip are marked check this one. To look at lists what is missing or doesn't fit together, such as a city in another emirate or a PIN code of another state; retail customers who pay cash are left out of that. It asks no outside service and finds no map positions, and nothing changes until you tick and save. Documents already made keep their address.",
      "Duplicate masters: on Products, Customers and Vendors, active records that look entered twice: the same tax number, barcode, name, phone or email, or a name a letter or two apart (for products only the same words in another order). Two with different tax numbers or barcodes are listed only when the name is the same. The fuller record is proposed to keep, or the one entered first. It merges nothing: documents, balances and stock stay with the record they were made on. Choose Not the same and the pair isn't shown again.",
      "Coding suggestions: on a new bill, the cost centre, tax rate, reverse charge and credit days of the vendor's last 12 bills without a goods receipt; on a new expense or income, the category and account of entries with a like description in the last two years. Offered when at least 2 and 6 out of 10 had the same. Nothing is filled in until you click it.",
      "Vendor statement match: on the Vendor Ledger, choose the vendor and click Compare with their statement. Choose the Excel or CSV file, check which column is which, then Compare. When AI features are on you can also choose a PDF or photo: AI (Claude, by Anthropic) reads its lines, one AI use for each file. Lines in yellow need a look, such as an amount that does not lead to the balance printed next to it; correct them, use Add more pages for the rest of a long statement, then Compare. Lines are matched by document number, then by the same amount near the date (a payment may reach them up to 45 days later). The list shows what is not in your books, not on their statement, or has another amount. It needs the right to create invoices; the file is not kept and nothing is posted.",
      "Expected payment date: the middle of the customer's own payments in the last year (at least 3), counting only payments at least as late as the invoice already is. A promise to pay logged in CRM comes first; with little history, all customers' payments are used. Accounts Receivable says how close the dates have been. The cash-flow forecast uses them too, but never earlier than the due date.",
      "Collector call list: on Collections, who to call first. A larger amount counts more, but ten times the money only about three times as much. A broken promise or payment plan, a credit grade of D or E, no reminder left to send, more than 60 days late and later than the customer's habit move a customer up. Still within their usual lateness, or called in the last 3 days, moves them down. A running promise, a payment plan or a call today leaves them out. The best time comes from at least 3 calls logged in CRM in the last 180 days.",
      "Payment promises in messages: looks at WhatsApp and email conversations and call notes with customers of the last 14 days, in English, Arabic and common Hindi words. A sentence counts when it promises a payment and names a day; questions, refusals, conditions (once you deliver) and payments already made don't. Words like next week become that week's Thursday, marked About. Only each customer's latest promise shows, until it is logged. Our own messages are left out by our users' names.",
      "Short payment reasons: lists invoices with a payment in the last 180 days and up to 20% still open, or more when the payment's note names a reason. The note counts first: words for damage, price, tax, discount or bank charges, in English and Arabic. Without one, the open amount is compared with the invoice's tax, usual discounts, the price of up to 10 of one item or a whole line, tax rates deducted in India, and, for a payment in another currency, a bank's fee of up to 1%. Customers on a payment plan are left out. Nothing is posted.",
      "Accrual suggestions: what came in at least 4 of the 6 months before and isn't in for this one. Goods received and not billed are in the books already, so they are not listed.",
      "Journal review: when a hand-made journal entry is posted, against your entries of the last year. An account at least 95% posted by documents (20 lines or more), an account not used by hand (once you have 10 hand-made entries), a round thousand when under a fifth of yours are round, more than three times your 90th-percentile entry, a weekday with at most 2% of your entries (under 100 entries: Friday and Saturday in Qatar, Saudi Arabia, Kuwait, Bahrain and Oman, Sunday in India, else Saturday and Sunday), a date ahead or over 7 days back (as in Audit samples), no description, the same total and accounts as a hand-made entry within 60 days, one account on both sides. You can post anyway.",
      "Budget overrun: for each budget running this month, measured like Budget against actual. An expense account is ahead when spend so far is more than 10% above the plan so far (this month's plan counted by the days gone) and by at least 100 or 1% of the budget's year of expenses, whichever is more; above this month's plan when this month already passed its whole plan by that much; not budgeted when it has no plan this year and spent that much. The pace to the year's end grows the year's plan as much as spend so far is ahead. The bell alert waits longer: it comes when spend passes the plan counted to the end of this month by that much, or has no plan.",
      "Year-end forecast: on Budgets, for each budget running this month, expense accounts only, measured like Budget against actual. Still to come: when the account had postings a year earlier in at least 6 of the months gone, each month left is last year's same month × this year's spend ÷ last year's for the months gone (the ratio kept between 0.5 and 2); else the average of the last 3 closed months; in the budget's first month, the plan. This month counts its expected whole less what is already posted. Over or under plan: the year end differs from the year's plan by more than 5% and by the minimum (100, or 1% of the budget's year of expenses if more). Open purchase orders not yet billed aren't counted.",
      "Reorder levels to review: under the settings on Reorder Suggestions. Each warehouse's own net sales per week over the last 13 weeks give the daily sales and their spread (weekly spread ÷ √7). The lead time and its spread come from the product's orders of the last year, else its last vendor's (the spread needs 3 orders); without orders, the default lead time. Safety stock = z × √(lead time × daily spread² + daily sales² × lead-time spread²); reorder level = daily sales × lead time + safety stock; maximum = reorder level + the cover days. Too low: under 80% of the proposal or not set; too high: over 150% and a week of sales above it. Warehouses with no sales get no proposal.",
      "Return review: on VAT Return, each box against the middle figure of the same box in past returns (the four periods before and the same period last year, those with documents; at least two). A box is flagged when it moved by more than half and by at least 100 or 0.5% of usual sales, whichever is more; when it is usually empty; when net VAT is refundable but usually payable; and when VAT on standard-rated supplies is more than half a point off the usual rate, with the invoices furthest from that rate. On GST Returns (India) it does the same with taxed sales to registered customers and to others, exports, nil-rated sales, credit notes, input tax, reverse charge and the tax to pay, for a change of at least 1,000 rupees or 0.5% of usual sales. Instead of one average rate it lists products billed at a rate they never had in those returns (billed at least twice before). While the period isn't over, low figures and the tax to pay are not judged.",
      "Spend analysis: the last 90 days of purchase orders, drafts and cancelled ones left out, in the company's currency at each order's rate. Split orders: one buyer, one vendor, orders within 7 days of the first, each under the own- or second-approval limit and at least a fifth of it, together over it. Prices far apart: an item from two vendors or more whose price per base unit differs by more than the price-variance percent, when buying all at the best price would have saved at least 100 or 0.2% of the period's spend. Off contract: a line not on a contract priced above an approved rate contract valid that day, in the same currency. By category: the lines before tax and after line discounts, each category against the 90 days before, and a note when three vendors or more share a category and none has half of it. Small vendors: the smallest that together make up at most 5% of the spend.",
      "Bank line coding: on Bank Reconciliation, a statement line no bank rule takes gets the account at least 2 lines like it went to in the last 12 months, when at least two thirds of them went there. Alike: the same way, two words in common (one long word when a line has only one), leaving out numbers, months and words every transfer has. From lines posted from the statement or matched to a hand-made journal entry; never accounts kept by documents. A line that names nobody gets the customer or vendor whose receipts or payments at least 2 lines like it, and two thirds of them, were matched to, leaving out words three or more of them share.",
      "Expiry actions: on Near-Expiry Stock, for each batch, what won't sell before it expires at the warehouse's 90-day pace (first-expiring first), and a move, return, discount or write-off for it.",
      "Credit hold advice: for an order on credit hold. Release is suggested when the customer pays well (grade A or B, nothing overdue, no cheque returned), is within the credit without the order, and it goes over by at most a tenth of itself. A part delivery keeps whole lines, biggest first, then whole units of the next, within the credit left; it is suggested when at least half the order fits. Otherwise, and always for a customer who pays badly, an advance of the amount over the credit. Only for finance viewers and sales approvers. It changes nothing by itself; a sales approver can click Split the order. The split is worked out again by the credit of that moment and only done if it is still what was shown; whoever raised the order counts as having raised both. Orders with a trade scheme, a proforma, money recorded on them or from an online store are split by editing them.",
      "Win price per line: from your quotations of the last year that were accepted, turned into orders or turned down, in the same currency and unit and for half to twice the line's quantity, per unit after the line's discount. It suggests what this customer last accepted, else the median accepted price (two quotations at least). When that is at or above the lowest turned-down price (two at least) and accepted prices were lower, the median accepted price instead. It notes a price at or above what was turned down, well under the usual accepted price, or more than a tenth from the customer's last.",
      "Expected landed cost: the goods after discount at finance's latest exchange rate, plus what the Incoterm leaves to you. Freight, insurance and clearing: what you type, else what is recorded on the shipment, else the middle percentage of the goods' value on your received shipments of the last 24 months by the same mode, ten at most: this vendor's, else the same country's, else all, with three at least. Duty: on goods, freight and insurance, at the rate set by hand on the item's last posted customs entry from this vendor, else your rate for its HS code, else your default. Import VAT is shown apart, as it is claimed back. Costs are spread by value or by quantity.",
      "Vendor suggestion: from your placed purchase orders of the last two years. A vendor that sold you the request's products comes first (the more of them the higher), then one that sold you other products of the same category; within that the better vendor scorecard, then who was bought from last. Vendors already chosen, inactive or graded D are left out; five at most.",
      "Payment run advice: open bills in this order: overdue (oldest due first), early-payment discounts ending in the next 7 days (largest saving first; read from vendor terms like 2/10 net 30), then bills due in the next 7 days; a vendor with more bills in the last year first on the same day. Bills are taken while they fit in the cash room: today's bank balance less the cash-flow watch's minimum balance and this week's other forecast payments. A bill whose payment awaits approval or that a finance partner pays is left out.",
      "Day plan for each rep: candidates are the parties you visited in the last year or planned today, and customers on your quotations still waiting for an answer. Visits planned today are always in; others score for not being visited for 30 days or more (a point per 3 days, up to 30), quotations waiting (25, plus 5 for each further one, up to 40) and overdue invoices (20, plus up to 20 by how large the amount is; by how many invoices when you may not see amounts). Eight stops at most, ordered from your last check-in to the nearest stop next; stops with no known place come last. Places come only from check-ins and never leave the server: the page shows distances.",
      "Bid or no bid: a score out of 100 for a tender being prepared. Fit (25): the share of BOQ lines that are your products. Margin (20): the priced lines over cost, all from 15%, none under 5%; half when not priced or costs aren't shown to you. Past wins (25): the win rate with this client (two or more decided), else on all tenders of two years at 80%; half without history. Capacity (15): other tenders being prepared due within two weeks; four or more give none. Time (15): days left against 3 days plus 2 per open checklist item. A competitor entered on the tender that won one of yours before takes 5 off (10 at most). 60 or more: bid; 40 to 59: think it over; under 40 or past the deadline: don't bid.",
      "Prices from earlier tenders: for each BOQ line without a cost, the cost of a line in a tender you submitted, won or lost in the last two years, in the same currency. A line matched to a product takes the newest line for that product; any other line takes the one with the same words, else the most alike sharing at least 60% of its words (words like supply and install don't count), in the same unit. Its markup is the middle one of the matching lines in tenders you won. Also shown: the middle markup of won and of lost tenders, each tender once. It fills the form only, as typed costs noting the earlier tender; only people who may see tender costs see it.",
      "Count difference explained: for approvers of a cycle count's difference. Counted fewer: goods picked for dispatches not shipped yet, or a receipt booked the day of the count or the day before. Counted more: goods receipts not in stock yet (drafts, or accepted but not reached stock, last 90 days), or an issue booked the day of the count or the day before. Either way: counted in another unit of the product, or mixed up with another product counted in the warehouse within a week with the opposite difference. A reason fits (green) when it covers the difference to within one piece or 5%; reasons covering more than the difference are left out. Nothing is changed.",
      "Variation cost and time: on a project's variation order before it is approved. Cost: the amount times the project's cost budget over its contract with approved variations (without a budget, the cost share of earlier approved variations), adjusted once the project is 10% done by how its costs run (the chosen cost code's, else the whole project's, kept between half and double). A cost budget typed on the variation is used instead, adjusted the same way, and called tight when more than 10% under the estimate. Days: the amount at the pace claimed so far (from 10% done), else at the planned pace; work left out gives days back. It warns when the variation would lose money, when its margin is more than 5 points under the project's, and when the project is already late at its pace. Nothing is changed.",
      "Tax code check: a draft invoice against the items' own tax codes, the kind of supply, the customer and the place of supply; a saved bill against your rates and the vendor's registration.",
      "Pay run check: flags in the payroll review for each part of the pay that is new, missing or far from the person's last six months.",
      "Items sold together: under the lines of a quotation, or of a sales order without one. It offers products that were on at least 5 orders of the last twelve months with one on the form, on 20% or more of that product's orders, and more often than chance; drafts and cancelled orders don't count, and products out of stock are left out. When a product lacks free stock it offers others of the same category and unit, priced within 30% of it, with enough stock. Check that a similar product fits what the customer needs.",
      "Dispatch first lists confirmed orders with something still to go out and no draft dispatch. Often bought with these: from 5 till sales with both items in 6 months. Better places: from 5 pick lists in 90 days, for bins at least a quarter of the walk sooner. Samples to check first needs the approver right in finance.",
      "Usual order per shop: at the till, from the customer's sales orders and till sales of the last 180 days (drafts, cancelled orders and free lines don't count). An item needs 3 buying days. The quantity is the middle of the last five; the rhythm is the middle of the days between them. It is due from 80% of the rhythm, probably sold out from one and a half times it, and left out once it is more than three times it and 28 days. At most 20 items; without a connection it isn't shown.",
      "Suggested van load: from the van's own till sales of the last 90 days. A shop is regular after 3 buying days. It is expected once its usual days between visits have passed, and dropped after more than three times that and 28 days. Each expected shop takes its usual quantity of what it is due for. Everyone else counts with the average per selling day of the last 30 days, from 3 such days on. What is free in the van is taken off, and no more is suggested than the home warehouse has free. Returns aren't taken off.",
      "Where is my order: looks at what the customer wrote since your last answer. It covers their open orders and, when they name one, those finished lately. A van on its way gives its live time; a planned run gives its plan plus the usual delay. A time that has passed is never repeated: the reply says you are checking the new one. It needs the right to see sales orders, and nothing is sent by itself.",
      "Vehicle service forecast: a service is due soon within 14 days or 500 km. Without an interval entered, it is learned from the last services of that kind (3 at least). The usual driving is measured over the last 90 days and needs 14 days. 3 repairs in 180 days, or 20% more fuel than usual, are pointed out.",
      "Spare parts forecast: starts 60 days after the first part is noted, for parts used on at least 3 tickets. The pace of the last year (or since the first part) goes on for 90 days, up or down with the serial numbers sold: a unit counts for 5 years, and growth counts at most double. The figure to keep is enough in about nine periods of ten. Units a customer returned still count.",
      "Scheme advice: looks at customers on a running period rebate once 14 days of the period have passed, from issued invoices less returns. Their pace goes on to the period's end; those ending between 60% and 100% of the next target are listed, and a gap of 10% or less only gets a reminder. The usual goods and number of orders come from the last year's sales orders. A scheme is listed when an order big enough to reach the target gives back at least half a percent more than an order of the usual size. Its cost is what it gives, free goods at their selling price; it is suggested when that cost is less than the profit on the extra sales after the larger rebate. When a cost isn't known, the extra sales are used instead and the box says so.",
      "Failed delivery patterns: a place is listed from 2 failed deliveries in 180 days. A window of 3 hours is suggested when nobody was there at least twice, at least 3 drops were taken inside it, and its share of failures is at most half that of the whole day. Only times given on the driver's phone within 1 km of the address's pin count.",
      "Forgotten check-outs: needs at least 5 days with a check-out on the same shift in 60 days, most of them within an hour of each other. Rising lateness: at least 3 late or absent days for a person, 5 for a department of 3 or more. Visits: under 5 minutes, over 300 m away, or faster than 150 km/h from the visit before. Driver scores: from 20 drops with a planned time on; drivers don't see them.",
      "Learned win chance: at the top of Deals. A deal won or lost in the last two years counts for the furthest stage it reached and every stage before it; deals from before stage history was kept count for the first stage. The learned figure is (won + 5 × fixed) ÷ (closed + 5).",
      "Pipeline forecast: on Deals, under Learned win chance. Each open deal counts its value × the win chance learned for its stage (the fixed one where too few deals closed). A rep's usual lateness is the middle of how many days after the expected close date their deals were won in the last two years (early is on time), from 5 won deals or more; else everyone's from 10; else none. A deal is likely won on its expected date plus that, and no sooner than today. Won so far: deals won in the period. Deals with no expected date, or in a currency with no rate, are counted apart.",
      "Purchase orders likely late: above the list on Purchase Orders. A past order's lateness is its first goods receipt against its expected delivery date in the last 12 months (early is on time). A vendor's usual delay is the three-quarter mark of its orders' lateness, from 5 orders or more; else all vendors' from 10; else none. An open order is likely in on its expected date plus that delay, and one already past its date no sooner than today. Customer orders waiting: open sales orders (confirmed to partly delivered, not closed short) for the same products, wanted before that day or with no date; at most 5 named an order.",
      "Month-end sales against target: at the top of Sales Targets, for people who may see sales reports. Sales are issued invoices net of tax less credit notes, in your currency, as on the Sales Register; only revenue targets of this month count, two for one person add up. How busy each weekday is comes from the 13 weeks before the month; a weekday with under 5% of a usual day's sales is closed; with sales on fewer than 20 days every day counts the same. The pace is this month's blended with those 13 weeks', the past weighing most early in the month. Needed a day is what is still short divided by the selling days left from tomorrow. Outlook: Reached, On course (forecast at or above target), Close (90% or more), Short. Branches are forecast the same way, without targets.",
      "Unusual numbers in reports: beside Excel on every Report Center report, for everyone who sees it. Reports by month, week, day or period: a figure is unusual when it is more than 3.5 spreads (1.4826 × the median absolute deviation) from the column's middle value and at least half that value again, up or down. Registers with a Date column: only documents far larger than usual. Reports compared with another period: a change more than 3 spreads from the other rows' changes (and at least 25%), or up 100% / down 50% on a row with 2% of the total or more. Fewer than 6 rows, or a list of customers or products without a comparison, isn't judged. At most 25 marks; worked out from the rows on screen, no AI.",
      "Late delivery risk: on Delivery Runs. Promised by is the delivery window's end, else the planned time plus 30 minutes. The usual delay is the three-quarter mark of how late stops arrived against plan in the last 30 days, from 10 stops on, never below zero; a vehicle's own from 10 of its stops. Close means within 15 minutes of the promise. Stops without a map pin can't be judged.",
      "Move stock between branches: on Demand Forecast. Each branch's need is its 13-week seasonal forecast scaled to your days of cover, rounded up; free stock is on hand less reserved. Only warehouses with a branch count; closed and vendor-owned ones never do. The shortest branch is filled first, from the one with most to spare; the 200 largest moves by value are shown.",
      "What to do with slow stock: on Stock Aging. A transfer needs a warehouse that sold the product in the last 90 days and holds less than its days of cover; a return needs a goods receipt at most 120 days old with no sale since. The discount is the holding cost rate over the months the rest would take to sell (at most 24), rounded to 5% and kept between 5% and 50%; at least 25% for stock not sold in a year. The 200 products with the most slow stock are shown.",
      "Cost at completion: on a project's Costs tab. From 10% of the work done, the rest of each cost code's budget is scaled by how it has cost so far (never more than double or less than half), and never below what is spent and agreed with subcontractors.",
      "HS code and duty: on Customs, in a draft declaration. The product's own last posted entry comes first, then products named alike when at least 60% of them share a code, then your HS tariff when the product's name, category or description says every word of an entry's description. Entries of the last 3 years count. The rate is your tariff's, else what customs took on the last entry with that code, else your default.",
      "Asset from a bill: on Fixed Assets. Only bills that went to purchases and expenses are read, by their Notes; goods received into stock, bills already named on an asset, and running costs such as repairs, rent or spare parts are left out. The cost is before tax and less the vendor's debit notes. Life and method follow your own assets of that kind; without any, usual ones (in India, Schedule II).",
      "Commission explained: on My earnings, and when finance opens a sales person's statement on Sales Commission. Approved months are compared as approved, others as they stand today; a month left unapproved is taken out of the next one, so each month is compared for itself. More or less sales are valued at the earlier month's average rate, and the rest is the change of rate.",
      "LC document check: on an open letter of credit, under its documents. Documents must reach the bank within 21 days of shipment and before the LC expires; insurance covers at least 110% of the invoice. The day of shipment comes from the order's inbound shipment when you type none. Goods, ports, names and special conditions are not compared: read those yourself.",
      "Cash curve: on a project's Costs tab, before VAT or GST. Claims and milestones come in after the credit days and this customer's usual delay, less the retention and the advance taken back; the rest of the contract, subcontracts and the cost still expected are spread over the days to the end date. Invoices more than 90 days overdue and amounts without a date are named and left out. Tax the customer keeps back and small differences written off are not money in.",
      "Cut plan: at the top of Batches. It never joins a length from two drums, leaves out expired batches, and uses only the free quantity. An end shorter than the length you enter counts as a short end.",
      "Unusual sign-ins: at the top of the Audit Log. It reads the last 30 days of sign-ins, and the 90 days before to know each person's usual networks. A network is new when neither the person nor a colleague used it before; people known for less than two weeks and people who use many networks are left out. Addresses from which 3 or more people normally sign in count as an office. It can't tell the country of an address.",
      "Service level risk: above the list on Service Tickets, when CRM Settings has service levels. It compares with your tickets resolved in the last year (same priority, and same category when there are 10 or more); fewer than 10 say nothing. A person's pace is the most tickets they resolved in any seven days of the last eight weeks. Tickets waiting on the customer are left out. Colleagues are named only to people who see every ticket, and it doesn't know who is on leave.",
      "Ticket sorting and earlier answers: on Service Tickets. Reads the subject, what was reported and the customer's later messages, in English, Arabic and common Hindi words; earlier mails quoted below are left out. A type is suggested only for tickets under Question or Other, and only when the words fit one type. The priority only goes up: to Urgent for danger (smoke, fire, electric shock, gas leak), to High when their work has stopped, they ask for speed, it happened before, or the same serial number was solved within the 30 days before. Solved tickets like it come from the last two years, by the words they share, the same product first; you only see tickets you may see.",
      "Ticket details from the message: on Service Tickets. A number the customer calls a serial number is held against your sales and stock: sold to this customer, sold to another, known without a sale, or not in your records. Any other number is offered only when it is a serial sold to this customer; its product comes with it. Otherwise the product is found by its code, or by most of the words of its name in the catalogue; when more than three fit as well, none is shown. A subject is offered only when the ticket's own says nothing, such as Help or Urgent. Product names are read again every 10 minutes.",
      "Contract renewal risk: above the list on Maintenance Contracts. For complaints and unused contracts it looks at your own contracts that ended in the last three years: with 10 or more like it, it says how many were renewed, and when 8 in 10 were, that sign isn't shown.",
      "Warranty claim check: on a service ticket for a complaint, repair or return that has a serial number. The warranty is judged on the day the ticket was opened, not today. Three or more earlier claims by the customer on the same product within a year are pointed out.",
      "Unusual punches: on Offline Punches, under Punches to check. It reads the punches people made themselves in the last 7, 14 or 31 days: places at least 10 km apart that need more than 150 km/h (900 km/h from 300 km on, for flights), more than 18 hours between a check-in and its check-out, and one device used by several people on the same day. Crew punches by a supervisor are fine, and a device of 5 or more people is taken as a shared terminal.",
      "Load plan: on Delivery Runs, above the runs. It takes the open orders due by the day (up to 200) and the vehicles in use that have a capacity and no run that day, puts near orders together, and uses as few vehicles as it can. It keeps to each vehicle's kg and, where entered, its load space, to 60 stops and to the longest run you give. Weights come from the products; when one is missing it says so and never guesses. Weights of packages from the pick lists are not used.",
      "Stock classes: on ABC Analysis, always over the last 52 weeks. A, B and C are the report's own classes; X, Y and Z say how far sales in each 4 weeks lie from their average: up to 50% X, up to 100% Y, more Z. What sold is counted as in the demand forecast, less customer returns. An item with fewer than 12 weeks in stock records gets no letter yet. An item that sells only in its season comes out as Z, though the demand forecast may foresee it well. It changes no reorder setting.",
      "Role review: on Roles & Permissions, for administrators only. From up to 90 days of the audit log it lists logins with no sign-in and no recorded work, and modules in which someone may create, edit, delete or approve but no recorded work was seen. Rights to view and export, Attendance, and logins or logs younger than 30 days are never judged. It also lists people who hold two rights that are safer apart, whether or not they used them; a role's page limits aren't taken into account. Company administrators are only counted. It takes no right away.",
      "Leave cover: where a leave request is decided, it warns on working days when, with this leave, half or more of the team (the same manager), the department or the work location would be away, or everyone with the same job in the department. The leave alone never sets it off: somebody else must be away too. Only approved leave counts; a half day counts as away; working elsewhere doesn't. Colleagues are named for the team only. It offers the nearest dates before and after, up to four weeks away, but not for sick leave or leave that has begun.",
      "Approval helper: on Approvals, and where a credit hold, quotation prices, a purchase order, an attendance request, a loan request or a vendor's change of details is decided, a suggestion to approve, look closer or hold, with its reasons. One serious point (a sale below cost, a bill already paid, a badly paying customer on credit hold, too little leave, a loan the salary can't carry, a receipt already on another claim, a vendor changing bank and contact details together) means hold; new bank details are never simply suggested for approval; one open point means look. The margin shows only to people who may see cost, and who else is away only to whoever decides the leave. Explain with AI words the suggestion and never changes it; each click is one AI use. Names of customers, vendors and employees aren't sent with it unless they stand in the document's notes, and requests about employees and changes of bank details are never explained with AI.",
      "The checks only warn: none stops, changes or posts anything in your books. They follow fixed rules and send nothing to an AI.",
      "Each person sees a result only where they may open the record it is about. Changes on this page are in the audit log.",
    ],
    related: [
      { route: "/risk-findings", label: "Risk & fraud", why: "What looked unusual afterwards, from the audit log" },
      { route: "/monthClose", label: "Month Close", why: "Where accrual suggestions show" },
    ],
  },
  {
    id: "short-paths",
    route: "/short-paths",
    module: "Settings",
    title: "Rules that shorten steps",
    summary: "Every rule that takes a step off a flow when its conditions hold, on one page: whether it is on, on trial or off, what it did in the last 30 days and what waits to be looked at.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "See what the rules are doing",
        steps: [
          "Open Company → Rules that shorten steps. The rules are listed by module, each with On, Try or Off.",
          "Under each rule you see what it did in the last 30 days: what it would have done on trial, what it did, what it left to a person and what it is trying again.",
          "Click To look at at the top to see only the rules with documents picked for a second look.",
          "Click Open the page to switch a rule, change its limits or look at its documents.",
        ],
      },
    ],
    rules: [
      "The page only reads. A rule is switched on its own page, by someone with the right that page needs.",
      "Can't be read means you don't have the right to see that rule, or its service isn't running.",
      "Switched off by itself: the rule stopped, for example because the person whose rights it uses lost them. The reason is shown under it.",
      "Two rules are plain switches with nothing to look at afterwards: Confirm and dispatch, and Only batch used.",
      "Home: when rules picked documents nobody has looked at yet, Needs your attention shows Documents picked by rules to look at; clicking it opens this page on To look at. The number is read again at most every 15 minutes.",
      "The bell: once an hour, the person whose right a rule uses is told when it picked new documents to look at, one item per rule, such as 3 documents picked by Quick order to look at. It goes away when the last one is marked as looked at. No email is sent.",
    ],
    related: [
      { route: "/smart-checks", label: "Smart checks", why: "Checks that only warn" },
      { route: "/approvals", label: "Approvals", why: "What still waits for a person" },
    ],
  },
  {
    id: "sync",
    route: "/sync",
    module: "Settings",
    title: "Sync",
    summary: "Everything this device still has to send (goods receipts, counter sales, site moves, van collections, item counts, Rep Mode), what is downloaded for offline, and which devices have been out of reach.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Send what waits",
        steps: [
          "Open Company → Sync on the phone or computer that worked offline.",
          "Each item shows whether it is waiting for a connection, sent without an answer yet, or refused with the reason.",
          "Click Send now. A refused item: fix what was in the way, then Send again, or Open its page to change or discard it.",
        ],
      },
      {
        title: "Look at site moves to check",
        steps: [
          "Under Site moves to check, each line that couldn't move says why (usually not enough stock in the store).",
          "Put the stock right and click Send again, or write what was done about it and click Put aside.",
        ],
      },
      {
        title: "See devices out of reach",
        steps: [
          "Administrators see Devices: each person's phone or computer that worked offline in the last 30 days, when it was last in reach and how much it still has to send.",
          "A device with unsent work and no connection for a day is marked, and raises one alert.",
        ],
      },
    ],
    rules: [
      "Nothing waiting is lost: items stay on the device until the server has them, and are never saved twice.",
      "MyTrade sends what waits by itself every 15 minutes while the device is in reach, and tells the server how much is left.",
      "A device with unsent work not in reach for 24 hours raises one alert, in the bell and on the alert channels switched on for system alerts, for administrators and the device's user. It goes once the device has sent everything.",
      "Only devices that worked offline report; others say nothing.",
      "Downloads older than 3 days are marked: download them again on their page before relying on them.",
      "Site moves to check need the Inventory approve right; Devices needs the administrator right.",
    ],
    related: [
      { route: "/site-moves", label: "Site Store", why: "Issues to projects and transfers on the phone" },
      { route: "/purchase-service/receive", label: "Receive Goods", why: "Goods receipts on the phone" },
    ],
  },
  {
    id: "api-keys",
    route: "/api-keys",
    module: "Settings",
    title: "API keys",
    summary: "Keys that let other programs (a web shop, Power BI, Shopify) read and write your data, each limited to what you tick.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Make a key",
        steps: [
          "Click New API key: the Name (the program that uses it), Expires on (empty: until revoked) and What it may do.",
          "Click Make the key and copy it now: it is shown only this once.",
        ],
      },
      { title: "Stop a key", steps: ["Click Revoke: programs using it stop within 15 minutes."] },
    ],
    rules: [
      "A key can do only what you may grant yourself; user administration and Admin rights stay with people.",
      "Keep a key like a password: anyone with it can do what the key allows.",
      "For developers: the page explains how to trade the key for a 15-minute token and call the API.",
    ],
    related: [{ route: "/webhooks", label: "Webhooks" }],
  },
  {
    id: "webhooks",
    route: "/webhooks",
    module: "Settings",
    title: "Webhooks",
    summary: "Tell another program when something happens (an order, an invoice…): MyTrade calls its address for the events you tick.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Add a webhook",
        steps: ["Click Add webhook: the Address (https), a Description and the Events.", "Save and give the signing secret shown to the receiving program: it is shown only now."],
      },
      { title: "Check it works", steps: ["Click Send a test, then the Delivery log: each call's attempts and answer. Send again repeats one."] },
    ],
    rules: [
      "The receiver must answer with any 2xx within 10 seconds; otherwise the call is tried again after 1, 5 and 15 minutes, then 1, 3, 6 and 12 hours.",
      "New signing secret stops the old one at once.",
      "CRM events: lead.created (also from the website form and imports), lead.converted, deal.won and deal.lost; crm.workflow when a workflow rule tells the webhooks.",
    ],
    related: [{ route: "/api-keys", label: "API keys" }],
  },
  {
    id: "add-ons",
    route: "/add-ons",
    module: "Settings",
    title: "Add-ons",
    summary: "Programs of MyTrade's partners that you can connect to your company: read what each may do, install it, remove it.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "Install an add-on",
        steps: [
          "Click Look and install and read what it may do and when it is told something. Amber words are more than seeing.",
          "Click Install. The key, and the signing secret if it is told about events, are shown only this once: enter them in the add-on's own settings.",
        ],
      },
      { title: "Agree to a new version", steps: ["Click Look at the new version: what it may do on top is named first. Click Agree. Until then it may do only what you agreed to before."] },
      { title: "Replace a lost key", steps: ["Click New key and enter it in the add-on. The old one stops."] },
      { title: "Remove an add-on", steps: ["Click Remove. It is told nothing more and its key gets no more access; access it already has ends within 15 minutes."] },
    ],
    rules: [
      "MyTrade reviews each add-on, but it runs at the partner. What it has read stays there when you remove it, so ask the partner to delete it.",
      "You can give an add-on only what you may do yourself, and only in modules your company has. It never gets users and rights or a module's Admin right.",
      "Everything it does is in the audit log. Its webhook can be paused on Webhooks, but its address and events can't be changed there.",
      "MyTrade can stop an add-on everywhere, for example after a leak: it is then removed from your company and you are told why.",
    ],
    related: [{ route: "/api-keys", label: "API keys" }, { route: "/webhooks", label: "Webhooks" }, { route: "/audit-log", label: "Audit Log" }],
  },
  {
    id: "custom-fields",
    route: "/customFields",
    module: "Settings",
    title: "Custom fields",
    summary: "Your own fields on customers, leads, deals, quotations, orders, invoices, bills, projects, vendors and products. People fill them in on the record's details, and the report builder can show, filter and group by them.",
    who: [
      { role: "Company administrators", can: "Add, change, order and switch off fields." },
      { role: "People who can change the record", can: "Fill the fields in; those who can only view it see them." },
    ],
    tasks: [
      {
        title: "Add a field",
        steps: [
          "Pick the Records on the left, then Add field.",
          "Give the Name (and Name in Arabic), what it Holds (text, long text, number, date, yes/no or a choice) and, for a choice, the Choices, one per line.",
          "Tick Must be filled in if it is required, then Save. The arrows set the order.",
        ],
      },
      {
        title: "Fill one in",
        steps: ["Open the record's details: Custom fields shows them. Click Edit, fill them in and Save."],
      },
    ],
    rules: [
      "Up to 30 fields in use per kind of record. What a field holds and its records can't change after it is made.",
      "A field that has been filled in on any record can't be removed: untick In use to switch it off.",
      "Required fields are asked for on the record's details, not when the record is made: Still to fill in lists them.",
      "Not for personal details such as ID numbers or addresses: privacy requests don't cover these fields.",
    ],
    related: [{ route: "/report-builder", label: "Report builder" }],
  },
  {
    id: "customer-portal",
    route: "/portal-accounts",
    module: "Settings",
    title: "Customer Portal",
    summary: "Let a contact at a customer sign in to see that customer's invoices, payments, credit notes and statement, and download the PDFs. When you turn ordering on, they can also order from their own prices and follow their orders. They can't see anything else.",
    who: [
      { role: "Users managers", can: "Invite contacts and stop their access." },
      { role: "Sales administrators (SALES:ADMIN)", can: "Turn ordering in the portal on or off and choose what customers see." },
      { role: "Anyone in sales", can: "See the ordering settings, and confirm the orders customers send (SALES:APPROVE)." },
    ],
    tasks: [
      { title: "Invite a contact", steps: ["Click Invite a contact: the Customer, First name, Last name and Email, then Send invitation."] },
      {
        title: "Invite several contacts at once",
        steps: [
          "Click Invite several. It lists the contacts and emails already saved for your customers; Only customers nobody has access for is ticked at first.",
          "Fill in a missing name or email in the row. A row can be ticked once it says Ready.",
          "Tick who to invite, or tick everyone shown at the top of the list, then click Invite.",
          "Each row shows its result. One that is refused says why and doesn't stop the others; correct it and invite it again.",
        ],
      },
      {
        title: "Let one contact open several customers",
        steps: [
          "Click Choose customers on the contact's row, tick every customer they may open, then Save.",
          "Or invite them again with the other customer: the customer is added to the account they have, and no new invitation goes out.",
          "In the portal they choose the customer they are working for at the top of the page. Invoices, orders, statements and requests are always for that one customer.",
        ],
      },
      { title: "Manage access", steps: ["Send the invitation again, Stop access, or Restore access on the row."] },
      {
        title: "Let customers order in the portal",
        steps: [
          "In Ordering in the portal tick Customers can order in the portal.",
          "Optionally set the Smallest order, before tax, whether customers see stock (In stock, low or out, never how many, or Not shown), Low stock below in sales units (10 when empty) and a Note to customers such as your order cut-off time.",
          "Click Save. Customers' portal accounts get two new tabs: Order and My orders.",
          "Email the customer when an order is confirmed and when goods are dispatched is on unless you untick it: the portal account that placed the order gets an email at each step.",
        ],
      },
      {
        title: "What the customer does",
        steps: [
          "Order lists the products they can buy with their own price (their customer price, their price list, else the catalogue price), the offers open to them and, if you show it, whether each is in stock.",
          "They add quantities, optionally their reference, a wanted-by date and notes, and click Send order.",
          "My orders shows every order for them, sent from the portal or taken by you, with its progress. They can cancel an order they sent until you confirm it.",
          "Opening an order shows its Deliveries: each dispatch with its date, carrier, tracking number and vehicle, what went, and the Proof of delivery (who received it, when, signature and photos) once the driver records it.",
          "Order again puts the products of an earlier order into a new order at today's prices. Free goods from offers aren't copied; products that can't be ordered any more are named.",
          "Products with a picture show it in the list; a click shows it large.",
          "With Search in plain words switched on (Company → Smart checks), they can type the way they speak, such as \"10 mm red cable 100 m\". Words no product has are named above the list.",
        ],
      },
      {
        title: "Let customers ask about their account",
        steps: [
          "Turn AI features on first, then in Company → Smart checks turn on Questions in the customer portal.",
          "Every customer portal account gets a tab Ask. They type a question, such as How much do I owe, and what is overdue? or Where is my last order?, in any language.",
          "AI answers from that customer's account alone: orders and what was sent, invoices, payments, credit notes, the statement and rebates. Buttons under the answer open the list it came from.",
          "When an answer has a number that isn't in the account, the customer doesn't see it: the page says it can't answer for certain and offers the lists and Support.",
          "Read what customers asked in the Audit Log.",
        ],
      },
      {
        title: "Handle an order from the portal",
        steps: [
          "The order desk (SALES:UPDATE) and the customer's sales person get a bell alert: Customer placed order SO-… in the portal.",
          "The order is in Sales Orders as a Draft marked Portal, priced and with trade schemes applied as if you had entered it.",
          "Check it, change it if needed, and Confirm it as usual. The alert clears when the order is confirmed or cancelled. Confirm portal orders in Sales Orders can confirm ordinary ones by rule.",
          "To see only these orders, pick From the customer portal or From the portal, to confirm above the list in Sales Orders. The alert opens the list that way.",
          "Dispatch it as usual from Sales Orders. The carrier, tracking number and vehicle you enter on the dispatch are what the customer sees and what the dispatch email says.",
        ],
      },
      {
        title: "Ask dealers for their sales to shops",
        steps: [
          "In Ordering in the portal tick Dealers report their sales to shops each month, then Save.",
          "Every customer portal account gets a My sales tab. Customers who haven't bought from you in the last 15 months see that there is nothing to report.",
          "Choose the day in Remind dealers on (day 5 at first), or No reminders. On that day, dealers who haven't sent last month get one email, and the order desk a bell alert naming them.",
          "Read what they send in Reports → Sales → Secondary sales.",
        ],
      },
      {
        title: "What the dealer does in My sales",
        steps: [
          "Choose the Month: last month at first, or this month and the 12 before it.",
          "Add a line for each shop and product: the Shop, its Town, the Product (only products they bought from you, in the unit they last bought) and the Quantity. Shops from earlier months are offered as they type.",
          "Or click Paste from a spreadsheet and paste four columns: shop, town, product code and quantity.",
          "Click Save draft to finish later, or Send report once the month is over. A sent month can't be changed until you reopen it.",
        ],
      },
    ],
    rules: [
      "When the company takes payments online, open invoices show Pay now: the customer pays by card and the payment shows on the invoice.",
      "In the portal, My account lets the contact change their password and turn on two-step sign-in with an authenticator app.",
      "One contact can open up to 50 customers. A customer you take away closes in their portal within 15 minutes. Stop access ends the account for all of them.",
      "Changing the customer applies to that browser only, not to the contact's phone. When another tab still shows the earlier customer, it asks which one to go on with before anything can be sent.",
      "An email belongs to one person: a staff login, or a contact of another company using MyTrade, can't be invited.",
      "Ordering is off until a sales administrator turns it on. Customers never see stock quantities, costs, other customers' prices or offers, or your internal notes on a scheme.",
      "Products without a price for the customer, service items and inactive products can't be ordered in the portal.",
      "A customer on credit hold can still order: the order waits as a draft over its credit limit until it is released. A Blocked or Inactive customer sees the products but can't order.",
      "The order uses each product's sales unit. An order sent twice (for example after a lost connection) is saved once.",
      "Emails go only for orders sent from the portal, to the account that sent them, and never to an address that asked for no emails. They need email set up for the sales service; if sending fails, the order and the dispatch still stand.",
      "Customers see only confirmed dispatches of their own orders, and only proof of delivery recorded for them.",
      "Ask changes nothing: it can't place, change or cancel an order, or pay. Each contact can ask 20 questions a day, and all customers together use at most half of your plan's AI uses for the month. The questions, and what is looked up in the account to answer them, go to Anthropic.",
      "Sales to shops are quantities only, never prices. The same shop and product twice in a month is added up into one line.",
      "Reminders go once a month, only to dealers who bought from you in the last 15 months, at their active portal accounts (first the ones that sent their reports or orders), never to an address that asked for no emails. Until last month is sent, the dealer also sees a notice in the portal.",
    ],
    related: [
      { route: "/customer-management", label: "Customers" },
      { route: "/vendor-portal-accounts", label: "Vendor portal accounts" },
      { route: "/reports/secondary-sales", label: "Secondary sales" },
    ],
  },
  {
    id: "vendor-portal-accounts",
    route: "/vendor-portal-accounts",
    module: "Purchase",
    title: "Vendor portal accounts",
    summary: "Let people at a vendor sign in to see the purchase orders sent to that vendor and accept or decline each with delivery dates, and to follow what was received and returned, their bills, the payments made to them and their statement. They can't see anything else or change prices or quantities.",
    who: [
      { role: "Purchasing administrators and user administrators", can: "Invite people and stop their access." },
      { role: "Anyone in purchasing", can: "See who has an account." },
    ],
    tasks: [
      { title: "Invite a person", steps: ["Click Invite a person: the Vendor, First name, Last name and Email, then Send invitation. They set their own password from the email."] },
      { title: "Manage access", steps: ["Send the invitation again, Stop access, or Restore access on the row."] },
      {
        title: "What the vendor does",
        steps: [
          "In the vendor portal they see each order once it was sent to them (emailed or marked as sent); drafts and unsent orders stay hidden.",
          "They open an order, download its PDF, and click Accept the order with the date they will deliver each line, or Decline the order with the reason.",
          "The order's buyer gets a bell alert; the order's details show the Vendor's answer and each line's promised date.",
        ],
      },
      {
        title: "What else the vendor sees",
        steps: [
          "Deliveries: each goods receipt against their orders (delivered, accepted, rejected) and each return sent back to them, with its debit note or replacement.",
          "Bills: each bill with their own invoice number, due date, what is paid and still owed, and which are overdue.",
          "Payments: each payment with the bills it settles, the TDS kept back and the amount sent; Remittance advice downloads it as a PDF.",
          "Statement: a period's bills, payments, advances and debit notes with the opening and closing balance, one table per currency, and Download PDF.",
        ],
      },
      {
        title: "What the vendor sends",
        steps: [
          "Requests for quotation: each RFQ they were asked on, with a price and lead time per item (Send quote, Change quote) or Decline to quote with a reason. The RFQ's buyer gets a bell alert and the quote shows on the RFQ as staff would have entered it; staff still award. After the award they see only which of their own lines they won.",
          "Shipping notices: New shipping notice on an order, with how much of each item ships, batch and expiry, ship and arrival dates, carrier, tracking and vehicle. Never more than is still open on the order. The buyer gets a bell alert.",
          "Send an invoice: their invoice number, date, total and the PDF or photo (up to 10 MB). Finance sees it on Read a Vendor Bill; the vendor sees it Waiting, Billed (with our bill number) or Rejected (with the reason).",
          "Our details: their contact and bank details as the company has them (the account number shows only its last 4 characters), and a request to change some of them.",
        ],
      },
      {
        title: "Approve a vendor's change of details",
        steps: [
          "Detail change requests at the top of this page lists what vendors asked for, with what the company has now crossed out.",
          "Click Approve to change the vendor, or Reject with a reason the vendor sees.",
          "For a bank change, first call the vendor on a number you already had (not one in the request), then tick the box that you did.",
        ],
      },
      {
        title: "Receive goods from a shipping notice",
        steps: [
          "In a new goods receipt choose the order, then Start from the vendor's shipping notice: the quantities, batches and expiry dates come from the notice.",
          "Count what arrived and correct it before saving. The notice shows as received; cancelling the receipt puts it back to waiting.",
        ],
      },
    ],
    rules: [
      "One vendor per account; a vendor can have several people.",
      "Drafts, cancelled receipts and bills, returns not yet sent, and payments waiting for approval never show.",
      "An order can be answered, and the answer changed, until goods are received against it or it is cancelled or closed.",
      "A vendor never changes prices or quantities: if they are wrong, the vendor declines and says why.",
      "An email can be used by one account only: never by staff and a vendor at once. Portal accounts aren't users in the plan.",
      "In the portal, My account lets the person change their password and turn on two-step sign-in.",
      "A vendor never sees other vendors or their prices on an RFQ. Quotes can be sent or changed until the RFQ is awarded or cancelled.",
      "A shipping notice is the vendor's word: the goods receipt still counts what arrives. The vendor can cancel a notice until the goods are received.",
      "Uploading an invoice books nothing: finance creates the bill. The same invoice number can't be sent twice unless it was rejected.",
      "Details change only when someone approves; approving needs Purchase approve and the right to change vendors. One request waits at a time per vendor.",
    ],
    related: [{ route: "/purchase-service/orders", label: "Purchase Orders" }, { route: "/common/vendors", label: "Vendors" }],
  },
  {
    id: "data-import",
    route: "/data-import",
    module: "Settings",
    title: "Data Import",
    summary: "Bring your existing records in from Excel or Tally, and send the books to Tally. Business records: products, customers and vendors, then opening stock, unpaid invoices and bills, and ledger balances on the go-live date, and CRM leads at any time. HR, payroll & attendance: employees, salaries, leave and attendance from the old HR system, step by step, then go live.",
    who: [
      { role: "Anyone with the right to create the records", can: "Use Business records; each import shows the permission it needs." },
      { role: "HR administrator (HRM admin)", can: "Use HR, payroll & attendance and go live." },
    ],
    tasks: [
      {
        title: "Import a file",
        steps: [
          "Choose what to import and click Download template; read Columns in this template (required, examples, notes).",
          "Fill it in and upload it. Every row is checked first.",
          "If problems are listed, nothing was saved: fix them in the file (Download list) and upload it again.",
          "Check the First rows, as they will be saved, and click Import.",
        ],
      },
      {
        title: "Import another system's file",
        steps: [
          "Choose what to import and upload the file as it is; you don't have to copy it into the template.",
          "When its headers aren't the template's, Match the columns opens. Look at Found by, and choose a column for the rest or leave Ignore this column.",
          "For headers that weren't matched, click Suggest with AI (one AI use) and check each suggestion, first those marked not sure.",
          "Under Values that aren't in MyTrade's list, choose what each one means, such as Nos = Pieces.",
          "Click Check with these columns. The problems show the row numbers of your own file.",
        ],
      },
      {
        title: "Move from Tally",
        steps: [
          "In Tally export All Masters as XML, with closing balances as opening and the bills of bill-wise ledgers.",
          "Open the Tally tab, click Choose Tally file, and set the date of the balances, the customer type, and the category and warehouse for names that aren't in MyTrade.",
          "Choose the account of each other ledger. Those left Not imported stay in opening balance equity.",
          "Work down the lists: click Check, look at the result, and Import. Come back to the Tally tab for the next list.",
          "Open To look at: advances and stock below zero, which aren't imported, and bank balances to enter on Bank Accounts.",
        ],
      },
      {
        title: "Send the books to Tally",
        steps: [
          "On the Tally tab, under To Tally, choose the days (a year at most; needs the finance Export right).",
          "Download 1. Ledgers, with opening balances the first time, and then 2. Vouchers.",
          "In Tally import the ledgers, then the vouchers, first into a copy of the company.",
        ],
      },
      {
        title: "Bring in HR, payroll and attendance",
        steps: [
          "Open the HR, payroll & attendance tab; set the Go-live date and where the data is Coming from, and Save.",
          "Work down What to import, in order: Download template, fill it and Upload filled file (or Type in rows); or use Everything in one workbook.",
          "Fix problems in Files uploaded (Fix): edit the cells, translate the old system's values or create missing records; then Import each file.",
          "With the payroll register imported, compare a month in Parallel run and sign off for HR and finance.",
          "Click Go live: every migrated employee gets a login.",
        ],
      },
    ],
    rules: [
      "Nothing is saved until the whole file is right.",
      "Suggest with AI sees the headers, what values look like with letters and digits masked, and short words that repeat, such as units or cities; never the rows. For HR, payroll and attendance files it sees only the headers.",
      "Past imports lists what was imported, by whom.",
      "Products: Other units lists each unit with how many base units it holds, optionally its barcode: CARTON=24@6291041500220; PACK=6. Buying unit and Selling unit name one of them (blank = the base unit).",
      "Leads (needs CRM create): the Source must be one of the lead sources in CRM Settings; Owner is a login's username or email (empty = unassigned); Status is New, Contacted or Qualified. A row whose email or phone is already on a lead, a customer or another row is a problem unless Allow duplicate is Yes. Owners get no bell alert for imported leads.",
      "From Tally: ledgers under Sundry Debtors become customers and those under Sundry Creditors vendors. Their open bills become open invoices and bills; whatever the bills don't explain is one document named OB- and the code. Past vouchers aren't imported.",
      "Tally: new records get codes TP-, TC- and TV- (a stock item's alias is its code). Records of the same name already in MyTrade are used as they are. The GST rate becomes the tax code, such as GST18.",
      "To Tally: every journal entry is a voucher, with one ledger per customer and vendor; hand-made journals stay on the receivables or payables account. Bills aren't allocated, and stock items and year-end closing entries aren't sent.",
    ],
    related: [{ route: "/getting-started", label: "Getting started" }, { route: "/leads", label: "Leads" }],
    flows: ["company-setup"],
  },
  {
    id: "industry-edition",
    route: "/industry-edition",
    module: "Settings",
    title: "Industry edition",
    summary: "Choose your company's industry and add its edition: product categories, product attributes, price lists, charge items, saved reports and a ready dashboard made for how your trade works. Nothing you already have is changed.",
    who: [{ role: "Tenant Administrator", can: "Choose the industry and apply an edition. Each part is added with their own rights, so a part they can't add is listed as not added." }],
    tasks: [
      {
        title: "Apply your industry's edition",
        steps: [
          "Open Getting started → Choose your industry, or this page.",
          "Click your industry. The page checks what you already have and marks each part New or Already there.",
          "Click Apply the edition. Then set the things listed under Set these yourself on their own pages (credit limits and terms, approval limits, vehicles, product units).",
          "Open the dashboard: the edition's dashboard is under My dashboards, shared with the company.",
        ],
      },
      {
        title: "Example: a building materials trader",
        steps: [
          "Categories Steel and rebar, Cement and blocks, Sand and aggregates and others are added, with Charges and services for Delivery charge and Cutting and bending.",
          "A rebar product (base unit KILOGRAM) gets Grade B500B, Size / diameter 12 mm, Length 12 m, and on its Units tab + TON = 1000 KILOGRAM; cement gets + BAG = 50 KILOGRAM.",
          "Put contractors on the Contractor price list and walk-in buyers on Retail; give each contractor a credit limit, so an order over it waits on credit hold until finance releases it.",
          "The Building materials dashboard shows the top 10 contractors this year, unpaid orders by customer, quotations by status, contractors' credit and outstanding, and products by grade.",
        ],
      },
      {
        title: "Example: an electrical and cable trader",
        steps: [
          "Categories Cables and wires, Switchgear, Lighting, Conduits and trays, Wiring accessories and Electrical tools are added, with Cable charges and services for Cable cutting and Delivery charge.",
          "A cable (base unit METER) gets Cross-section 2.5 mm², Cores 3, Voltage 450/750 V, Insulation PVC, and on its Units tab + COIL = 100 METER and + DRUM = 500 METER (change the drum length to the item's).",
          "Buy in drums, sell in metres: an order for 135 m of a cable is written in METER, and Cut lengths on the quotation and order says how it is cut (3 × 45 m from drum D-112), so the store cuts it right.",
          "Put project customers on the Project price list. The Electrical and cable dashboard shows the top 10 project customers, unpaid orders, quotations by status, cables by cross-section and products by brand.",
        ],
      },
      {
        title: "Example: an FMCG and food distributor",
        steps: [
          "Categories Beverages, Dairy and chilled, Frozen, Dry food, Snacks and confectionery, Household and Personal care are added, with Trade charges and services for Listing fee and Delivery charge.",
          "Fresh milk 2 L (base unit PIECES) gets Pack size 2 L, Storage Chilled (0–5 °C), Shelf life 7 days, and on its Units tab + CASE = 12 PIECES; rice in KILOGRAM gets + SACK = 25 KILOGRAM.",
          "Turn on batch and expiry tracking on food products: dispatch takes the first-expiring batch and refuses expired ones; a chain with a 60-day minimum shelf life only gets batches that last that long. Check Near-expiry weekly.",
          "Put groceries on Wholesale, small shops on Retail and chains on Modern trade, and add trade schemes on the price lists page. The FMCG and food dashboard shows the top 10 outlets, unpaid orders, sales by month, products by storage and by brand.",
        ],
      },
    ],
    fields: [
      { name: "Product categories", meaning: "Added with their own codes (e.g. BMSTEEL); one with the same code or name is left as it is." },
      { name: "Attributes", meaning: "Custom fields, filled in on each record and usable in the report builder: on products (Grade; Cross-section, Cores, Voltage; Pack size, Storage, Shelf life…), and for electrical also Cut lengths on quotations and sales orders. Brand is the product's own field." },
      { name: "Price lists", meaning: "Added empty in the company currency; add prices and customers on each list." },
      { name: "Charge items", meaning: "Service items (no stock) at price 0; set the price on the product or on the document." },
      { name: "Saved reports and dashboard", meaning: "Report builder designs shared with everyone who may read their data; anyone without the right to a report's data doesn't see its figures." },
      { name: "Units offered on each product", meaning: "On a product's Units tab, the units usual in your industry for its base unit are offered with one click; change the size if yours differs." },
    ],
    rules: [
      "An edition only adds. Running it again adds only what is missing; a second industry's edition can be added too, for a trader of both.",
      "Choosing an industry changes nothing by itself: help examples, unit suggestions and the ready dashboard follow it.",
      "The industry and each edition applied are kept with the company and written to the audit log.",
      "Three editions are ready: building materials, electrical and cable, and FMCG and food. Pharma and medical, auto parts, contracting and MEP, and electronics come later.",
    ],
    related: [{ route: "/getting-started", label: "Getting started" }, { route: "/custom-dashboards", label: "My dashboards" }, { route: "/common/products", label: "Products" }],
  },
  {
    id: "platform-tenants",
    route: "/platform/tenants",
    module: "Settings",
    title: "Tenants & Modules",
    summary: "Every company on the platform: create one with its modules and first administrator, change its plan or modules, and suspend, close or reactivate it.",
    who: SUPER_ADMIN,
    tasks: [
      {
        title: "Create a company",
        steps: [
          "Click New tenant and go through the steps: Company (name and plan), Menus (main menus and sub menus, when there is no plan), Administrator (name and email).",
          "Review shows everything: click a sub menu to leave it out or put it back, or Change to go back to a step. Confirm and create.",
          "When new companies get a database of their own, a last step shows Preparing the company's database: each part of MyTrade ticks off as it makes its tables (up to a minute). Wait for Done; if a part fails, click Retry, or Close and retry later from the company's badge.",
          "They get an email to set their own password, then fill in the company details under Company Settings.",
        ],
      },
      {
        title: "Keep a new company's data in another country",
        steps: [
          "In New tenant, on the Company step, choose the server under Where its business data is kept. The choice shows only when other database servers are set up.",
          "The text below the choice says whether the company's stored files (documents, photos, PDFs, exports) are kept there too. If it says This server is far away, every page of that company will be slow.",
          "A server that can't be reached can't be chosen, nor one whose folder for stored files can't be used: Monitoring shows what is wrong.",
          "Once the company is made, its badge shows the country: Own database · Saudi Arabia.",
        ],
      },
      { title: "Change one", steps: ["Edit name and modules; Plan, limits and prices; Change status (suspend, close or reactivate). Resend invite for an administrator who hasn't signed in."] },
      { title: "Work inside one", steps: ["Choose it in Working in at the top; Switch to all tenants goes back."] },
      {
        title: "Move a company to its own database",
        steps: [
          "At a quiet hour for the company, click Move to own database on its row and Move now.",
          "Its badge shows Moving · read-only and what the move is doing; meanwhile its people can look but not change anything (a few minutes).",
          "Own database: done. Shared · move stopped: nothing changed for the company; the reason is on the badge and in the dialog, and you can move it again.",
        ],
      },
      {
        title: "Move a company to a server in another country",
        steps: [
          "At a quiet hour for the company, click the database icon on its row, choose the server under Move to, then Move now. This shows only when other database servers are set up.",
          "During the move its people can look at everything but not change anything. Its stored files are copied along when that server has a folder for them, each compared with the original. Afterwards the badge shows the new country. If it says move stopped, the company works where it did before; the reason is on the badge.",
          "The old copy, the files included, stays for 30 days. To delete it sooner, check that the company works well, then click the same icon and Delete the old copy now. This can't be undone.",
          "When a server gets its folder for stored files later, choose the server the company is on again: only its files are moved.",
        ],
      },
      {
        title: "Close a company for good",
        steps: [
          "Click Close the company and delete its data on its row, give the Reason, type the company's name and click Close company. Its people can't sign in from then on.",
          "A final export is made with all its records, pictures and documents. Open the row's Closure and final export, click Download final export and hand it over. If it says some parts are missing, click Make the export again.",
          "After 30 days everything is deleted: the records and the stored files in every module, and its earlier exports. Until then Cancel closure brings the company back.",
          "When the company has its copy, click Delete final export: after that only backups hold its data, until they expire.",
        ],
      },
    ],
    rules: [
      "Users is a core module and is always on.",
      "Once any company has a database of its own, pages outside Platform ask a Super Admin to choose a company in Working in first: the all-companies view no longer holds every company.",
      "Under Main menus and sub menus, tick a main menu for all its sub menus, or open it and choose sub menus. A sub menu left unticked is seen by nobody in the company, the Tenant Administrator included, and the services refuse changes on it.",
      "Common Service is products, categories, vendors and customers.",
      "Under Status, each company shows where its data is: Shared (the shared database) or Own database. Database being prepared shows how many parts are done; Database failed · Retry makes only the parts that failed. Until its database is ready, the company's people see \"please try again in a minute\".",
      "Closing a company with its own database removes its stored files and then the whole database after the grace period, once the final export is made.",
      "Another server holds the company's business records and custom field values, and its stored files and exports when it has a folder for them. Its users, sign-in, company details, logo, document templates and audit log stay on the main server, so don't promise that all its data is in that country.",
      "After a move the old copy of the company's data stays where it was for 30 days, then is deleted. While it is there, not all of the company's data has left that country; the backups made there before keep it until they expire.",
      "A module that can't delete everything is tried again every hour; the closure dialog shows which under Not deleted yet, and how many records and files are deleted so far.",
    ],
    related: [{ route: "/platform/plans", label: "Plans" }],
  },
  {
    id: "platform-plans",
    route: "/platform/plans",
    module: "Settings",
    title: "Plans",
    summary: "The plans companies subscribe to: modules, limits (users, employees, storage, AI uses) and prices.",
    who: SUPER_ADMIN,
    tasks: [
      {
        title: "Make a plan",
        steps: [
          "Click New plan: Code, Name, Description, Modules, Most users, Most storage (MB), Most active employees, AI uses a month, Monthly price, Yearly price, Currency.",
          "Tick Active (can be given to companies) and save.",
        ],
      },
      { title: "See who is on it", steps: ["Click Show the companies on this plan."] },
    ],
    rules: [
      "A company's modules follow its plan; agree different limits or prices for a company on Tenants & Modules.",
      "Active employees are counted every hour. From 80% of the plan's number the company's administrators get an alert, and again when they go over; nothing is blocked. Tenants & Modules shows the count under the plan, in red when over.",
      "Billing events go to the billing system's webhook; failed ones are retried every 10 minutes, 5 times.",
    ],
    related: [{ route: "/platform/tenants", label: "Tenants & Modules" }],
  },
  {
    id: "platform-monitoring",
    route: "/platform/monitoring",
    module: "Settings",
    title: "Monitoring",
    summary: "Is MyTrade healthy right now: services up or down, alerts firing, companies with something stuck, and the way into the Grafana dashboards.",
    who: SUPER_ADMIN,
    tasks: [
      {
        title: "Check the platform",
        steps: [
          "Look at the four cards: services up, alerts firing, critical ones, companies with something stuck.",
          "In Alerts firing now, open an alert's Runbook for what to check and do.",
          "In Companies with something stuck, open Company health to see that company in Grafana.",
        ],
      },
      {
        title: "Have AI explain an alert",
        steps: [
          "In Alerts firing now, click Explain beside the alert (shown when AI is set up on the server).",
          "Read what it means, what it affects and what to look at first.",
          "Follow the steps: each shows the runbook line it comes from. A step marked Not found in the runbook wasn't found in the alert's section: check it before doing it.",
        ],
      },
      { title: "Open a dashboard", steps: ["Click a dashboard under Dashboards, or Open Grafana at the top. Grafana opens in a new tab with its own sign-in."] },
    ],
    rules: [
      "The page refreshes every minute; Refresh reads it again now.",
      "Explain sends the alert and its section of RUNBOOKS.md to the AI, never which company it is about. It runs nothing and isn't counted against any company's AI uses. The runbook copy it reads ships with common-service: deploy it again after changing docs/RUNBOOKS.md.",
      "Figures come from Prometheus on the server. When it can't be reached, a message says so; the companies' work is not affected.",
      "Dashboards open only when user-service knows Grafana's address (GRAFANA_URL); each company row in Tenants & Modules then has a Company health link too.",
      "Company administrators never see Grafana: they have Settings → System health, with their own company's figures only.",
      "Company databases (shown once a company has a database of its own) lists those that need a look: could not be made, preparing for over 15 minutes, a part that could not update it after an update of MyTrade, or behind on a part's version. Retry is on Tenants & Modules.",
      "Database servers (shown when companies' data can be kept on other servers) tells for each one its country, how many companies have their own database there, how long one query takes and whether it answers. When one can't be reached, only its companies wait.",
      "Stored files in that list: Kept there, or On the main server when the server has no folder for them. Can't be used by names the parts of MyTrade that can't open the folder: until it is connected again, its companies' documents and photos can't be opened or added there, and no company can be moved to it.",
    ],
    related: [
      { route: "/platform/tenants", label: "Tenants & Modules" },
      { route: "/system-health", label: "System health", why: "What a company's administrator sees" },
    ],
  },
  {
    id: "platform-adoption",
    route: "/platform/adoption",
    module: "Settings",
    title: "Adoption (platform)",
    summary: "Every active company's adoption score, least used first, with its people, modules not used and last activity.",
    who: SUPER_ADMIN,
    tasks: [
      { title: "Find companies that need help", steps: ["Choose the last 4, 8 or 12 weeks.", "The companies at the top use MyTrade least: see their modules not used and when anyone last worked."] },
    ],
    rules: ["The score is worked out as on the company's own Adoption page. Suspended and closed companies are left out."],
    related: [{ route: "/platform/tenants", label: "Tenants & Modules" }],
  },
  {
    id: "platform-partners",
    route: "/platform/partners",
    module: "Settings",
    title: "Partners",
    summary: "The companies that sell and support MyTrade: their terms, their customers, and the new customers they ask for.",
    who: SUPER_ADMIN,
    tasks: [
      { title: "Make a company a partner", steps: ["Click New partner: the Company, Contact person, Email, Phone, Partner since and the Terms agreed (the partner can read these). Save."] },
      { title: "Say whose customer a company is", steps: ["Click Add customer on the partner and choose the company and the first day (empty: today).", "When it leaves the partner, click End and give the last day (empty: today)."] },
      {
        title: "Settle a month's commission",
        steps: [
          "Enter the two percents with Edit: first year and renewals.",
          "Click Commission on the partner and choose a month that is over. Untick the periods that weren't paid, then Approve.",
          "When you have paid, click Note the payment and give the day and reference. Until then you can Take the approval back. The partner sees approved statements.",
        ],
      },
      {
        title: "Review an add-on",
        steps: [
          "Under Add-ons of partners click Review and read what it may do, what it is told and where that is sent. For a new version, what it asks on top is named first.",
          "Click Approve: companies are offered it, and those that have an earlier version are asked to agree. Or write why and click Refuse.",
          "To end one everywhere, open it, say why and click Stop everywhere: it is removed from every company at once, and its access ends within 15 minutes. Only a newly approved version brings it back.",
        ],
      },
      {
        title: "Answer a request for a new customer",
        steps: [
          "Click Review. Correct the Company name, Plan and Trial days if needed, and choose the Billing after that.",
          "Click Approve and create: the company is made, becomes the partner's customer, and its administrator is emailed a link to choose a password. Or write why in Answer to the partner and click Refuse.",
        ],
      },
    ],
    rules: [
      "A company has one partner at a time; earlier ones stay on the list with their last day.",
      "Commission is a percent of the agreed plan price (before tax) of every paid period that starts while the company is the partner's customer: one percent for its first year, another after it. Leave both empty for no commission.",
      "A period that started isn't proof that it was paid, so look through the lines before you approve. Nothing is posted to finance or paid from here.",
      "Periods are recorded from this version on; those that started before it are not listed.",
      "A partner sees its customers' plan, status, renewal and number of users, and their data only while a customer lets one of its people in. Each customer's audit log says when it began and ended.",
      "A Paused partner sees no customers and can't ask for new ones; its customers no longer see it in Company Settings.",
      "The new administrator's name, email and phone are deleted from the request once it is answered.",
    ],
    related: [{ route: "/platform/tenants", label: "Tenants & Modules" }, { route: "/platform/plans", label: "Plans" }],
  },
  {
    id: "platform-groups",
    route: "/platform/groups",
    module: "Settings",
    title: "Company Groups",
    summary: "Which companies a parent company reads as one: its consolidated statements.",
    who: SUPER_ADMIN,
    tasks: [
      { title: "Set up a group", steps: ["Click New group: its name, the parent company, and each company it owns with the share and the day it joined (empty: always).", "Save. The parent finds Consolidation under Finance, Accounting."] },
    ],
    rules: [
      "The share must be more than 50%. A company can be in one group only.",
      "People of the parent with finance approval rights in every branch read the books of every company in the group: make sure all of them agree first.",
      "Each change is in the audit log of every company concerned.",
    ],
    related: [{ route: "/platform/tenants", label: "Tenants & Modules" }],
  },
  {
    id: "system-health",
    route: "/system-health",
    module: "Settings",
    title: "System health",
    summary: "Whether anything is stuck in your company right now, alerts about it, and how much business went through in the last day.",
    who: TENANT_ADMIN,
    tasks: [
      {
        title: "See what needs a look",
        steps: [
          "Needs a look lists what should have gone through by now (counter sales without their invoice, store orders, e-invoices, stock postings) with how long the oldest has waited.",
          "Click the page name beside a line to finish or retry it there.",
        ],
      },
      { title: "Follow the day's work", steps: ["Work in progress shows normal work waiting for someone; Business steps, last 24 h shows activity by module."] },
    ],
    rules: [
      "Only your company's figures are shown; nothing comes from other companies.",
      "The page refreshes every minute. Figures are live and approximate: Report Center has the exact ones.",
      "When monitoring can't be reached a message says so; your data and work are not affected.",
    ],
    related: [
      { route: "/audit-log", label: "Audit Log", why: "Who did what" },
      { route: "/company-settings", label: "Company Settings" },
    ],
  },
];
