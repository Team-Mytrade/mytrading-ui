import type { HelpRole, HelpTopic } from "../types";

// Who can do what on the Invoice pages (invoice-service SecurityConfig): INVOICE:APPROVE issues and cancels invoices,
// approves vendor payments over the limit, bounces cheques, cancels our cheques, runs recurring invoices, posts
// marketplace payouts, approves and pays commission and works letters of credit; INVOICE:ADMIN (a finance administrator)
// sets up bank accounts, posting accounts, the lock date, revaluation, year-end close, budgets, cost centres,
// depreciation and disposals, commission rates and e-invoicing; DELETE deletes, EXPORT downloads PDFs.
// The demo Finance Manager has all of them; the Finance Executive has view, create and update.
const FINANCE_WHO: HelpRole[] = [
  { role: "Finance Manager", can: "Everything, including issuing and cancelling invoices, approving, deleting, downloading PDFs and the finance set-up." },
  { role: "Finance Executive", can: "Everyday entries: draft invoices, credit notes, receipts, bills, vendor payments and journal entries. Not issue or cancel invoices, approve, delete or download." },
];

// Set-up pages: a finance administrator changes them, everyone else with Invoice access reads them
const SETUP_WHO = (what: string): HelpRole[] => [
  { role: "Finance Manager", can: `${what} (needs the finance administrator right).` },
  { role: "Finance Executive", can: "See it; not change it." },
];

// Invoice: receivables, payables, banking, accounting and finance set-up (menu: Invoice).
export const INVOICE_TOPICS: HelpTopic[] = [
  /* ================= Receivables ================= */
  {
    id: "invoices",
    route: "/invoices",
    module: "Invoice",
    title: "Invoices",
    summary: "Tax invoices to customers, made from confirmed sales dispatches. Check the draft, issue it (numbered, posted to the ledger, e-invoiced where required) and follow it until it is paid.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Make an invoice",
        steps: [
          "Click Generate invoice and choose the confirmed dispatch. Lines, prices and taxes come from the sales order and dispatch.",
          "Click Create draft. Open the draft to check it; Edit changes the invoice date and remarks.",
        ],
      },
      {
        title: "Let invoices make themselves when goods go out",
        who: "Finance Manager",
        steps: [
          "Click Invoice on dispatch. Choose Try, enter the Largest invoice the rule may make, and Save.",
          "For a week or two look at the list: Would make shows the invoices it would have made, Left to a person shows the others and why.",
          "When you agree with it, choose On. From then on a confirmed dispatch is invoiced, issued and emailed with its PDF within a minute or two.",
          "Open To look at now and then, check the invoices picked there, and click Looked at.",
        ],
      },
      {
        title: "Issue it",
        who: "Finance Manager",
        steps: ["Open the draft and click Issue invoice. It gets its number, the receivable opens and the entry posts to the ledger.", "Where e-invoicing applies (ZATCA, UAE), the e-invoice is made as it is issued; its status shows on the invoice."],
      },
      {
        title: "Get paid",
        steps: ["Click Record payment: Payment Receipts opens for this invoice.", "Send payment reminder emails the customer (they need an email address)."],
      },
      {
        title: "Correct an issued invoice",
        steps: [
          "Click Credit note: enter the Amount, the Type (Sales return, Price adjustment or Discount) and the Reason, then Issue credit note.",
          "It comes off the balance at once; anything beyond the balance goes to the customer's credit.",
          "Apply credit uses the customer's unused credit (an advance, an overpayment or a credit note) on this invoice.",
          "If the customer questions it, look at Dispute summary on the invoice first (see the Collections help; it is a smart check a company administrator switches on).",
        ],
      },
      {
        title: "Cancel it",
        who: "Finance Manager",
        steps: ["While nothing is paid, click Cancel invoice and give the reason. The receivable is closed and the invoice stays on record as cancelled."],
      },
      { title: "Print it", steps: ["Click Download PDF (needs the export right)."] },
    ],
    fields: [
      { name: "Sales person", meaning: "Earns the sales commission on the invoice; it comes from the sales order. Change sets another one." },
      { name: "Balance due", meaning: "What is still to be paid after payments, credit notes and credits." },
    ],
    statuses: [
      { name: "Draft", meaning: "Made, not issued; can be edited or deleted." },
      { name: "Issued", meaning: "Numbered and posted; waiting for payment." },
      { name: "Partially Paid", meaning: "Part of it has been paid." },
      { name: "Overdue", meaning: "Past its due date and not fully paid." },
      { name: "Paid", meaning: "Fully paid or credited." },
      { name: "Cancelled", meaning: "Cancelled before any payment; kept on record." },
    ],
    rules: [
      "Invoices come only from confirmed sales dispatches; each dispatch is invoiced once.",
      "Invoice on dispatch only takes dispatches confirmed after it was switched. It always leaves to a person a customer's first invoice, a missing tax number, billing address or tax rate, anything above the largest invoice or the day's number, and counter sales. An invoice it made is marked Made by the rule; a mistake is corrected with a credit note, as for any issued invoice.",
      "The rule uses the right of whoever last switched it. If that person may no longer issue invoices, it switches itself off and the people who may are told.",
      "Where an invoice must be cleared first (ZATCA) or needs an IRN (India), the email waits for that. Its wording is the template Invoice in Notification Settings.",
      "Only drafts can be edited or deleted (Delete draft: Finance Manager).",
      "India (GST): goods are supplied where they are delivered, services where the registered customer is. Inside your state the tax is CGST and SGST (UTGST in some union territories), otherwise IGST; exports and special economic zones are always IGST. The invoice and its PDF show the place of supply, HSN / SAC codes and the tax by code. Edit changes a draft's place of supply; it is fixed when issued. The total never changes. Without a known state the tax stays undivided and the draft says so.",
      "An invoice in another currency is booked at the rate of its date; the rate shows under the totals.",
      "Nothing dated in a locked period can be posted, changed or cancelled.",
      "Send by WhatsApp sends the invoice PDF to the customer's WhatsApp (the phone kept on the invoice unless you type another), from your company's WhatsApp number with its document template.",
      "Pay link gives the invoice's pay-online address when Online Payments is set up; the customer pays what is still due by card and the receipt is recorded by itself.",
    ],
    related: [
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/paymentReceipts", label: "Payment Receipts" },
      { route: "/accountsReceivable", label: "Accounts Receivable" },
      { route: "/recurringInvoices", label: "Recurring Invoices" },
    ],
    flows: ["order-to-cash", "delivery-run"],
  },
  {
    id: "recurring-invoices",
    route: "/recurringInvoices",
    module: "Invoice",
    title: "Recurring Invoices",
    summary: "Invoices that repeat on a schedule, such as rent, maintenance contracts or subscriptions. Services only: nothing leaves the stock.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Set one up",
        steps: [
          "Click New recurring invoice.",
          "Enter the Name (e.g. Office rent), choose the Customer, how often (Every), the Credit days and the First invoice on date; Last invoice by is optional. Leave Currency blank to use the customer's.",
          "Add the lines: Description, Qty, Price and Tax % (Add line for more).",
          "Tick Issue each invoice straight away, or leave it to make drafts you check and issue. Save.",
        ],
      },
      { title: "Stop for a while", steps: ["Click Pause on the row; Resume starts it again."] },
      { title: "Make what is due now", who: "Finance Manager", steps: ["Click Create due invoices now instead of waiting for the hourly check."] },
    ],
    statuses: [
      { name: "Active", meaning: "Makes its invoice on each next date." },
      { name: "Paused", meaning: "Makes nothing until resumed." },
      { name: "Ended", meaning: "Past its last date." },
    ],
    rules: [
      "Due invoices are checked every hour; missed periods are caught up.",
      "The customer's details are taken when you save; later invoices are made from them.",
      "Deleting stops new invoices; the ones it made stay.",
      "The Last run failed card lists the ones whose invoice couldn't be made.",
    ],
    related: [{ route: "/invoices", label: "Invoices" }],
  },
  {
    id: "payment-receipts",
    route: "/paymentReceipts",
    module: "Invoice",
    title: "Payment Receipts",
    summary: "Money received from customers, allocated to their open invoices. Anything left over is kept as an advance they can use later.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Record a payment",
        steps: [
          "Click Record payment (or Record payment on an invoice).",
          "Choose the Customer and enter the Amount received, Currency, Payment date, Method and Deposit to.",
          "Under Open invoices, click Allocate oldest first or enter what each invoice gets.",
          "Save. The invoices are paid; the rest is kept as an advance.",
        ],
      },
      {
        title: "Read a payment advice with AI",
        steps: [
          "Click Read payment advice. Paste the customer's remittance advice or the bank's credit email, or drop its PDF or photo, then click Read the advice. Each reading is one AI use.",
          "The customer is found from their tax number, the invoices the advice names, their email or their name; choose them if not. Each invoice shows In full, Short by, Over by, Already paid, Another customer's or Not found.",
          "Check the amount received and what each invoice gets. Bank charges stay open on the invoices; anything not put on an invoice is kept as an advance.",
          "Click Open as receipt: the usual form opens filled in, with the allocations. Nothing is saved until you click Record payment.",
        ],
      },
      {
        title: "Read several cheques with AI",
        steps: [
          "When a customer hands over a set of cheques, for example post-dated cheques for the coming months, click Read cheques. Drop photos or PDFs (several cheques on a page, or one per photo; up to 6 files), then click Read the cheques. Each file is one AI use.",
          "Each cheque is a line: number, date, bank, amount and customer (found from the drawer, or choose it). The line says what to look at: the amount in words isn't the figures, made out to someone else or to cash, not signed, dated more than 6 months ago (3 in India), already on a receipt, or read twice.",
          "Correct a line and it is checked again. Clean lines start ticked; tick the others yourself once you have checked them.",
          "Choose Received on and Deposit into, and whether each cheque goes on the customer's oldest open invoices (otherwise it is kept as their credit). Click Record receipts: one receipt per ticked cheque. Cheques dated after Received on wait on Cheques until they clear.",
        ],
      },
      {
        title: "A cheque dated later",
        steps: ["Choose cheque as the method and enter the Cheque date and Drawn on (bank).", "Dated after the payment date, it is post-dated: the invoices are settled now and the cheque waits on Cheques until it clears or bounces."],
      },
      {
        title: "Tax the customer kept back (India)",
        steps: [
          "For a company in India and a receipt in rupees, enter the money that came in as the Amount received, then TDS deducted by the customer and the TDS section.",
          "Allocate up to the money and the tax together: the tax settles the invoices too. It is booked as TDS receivable (1520).",
          "Check it each quarter on TDS on payments, under Deducted by customers.",
        ],
      },
      {
        title: "Undo a payment",
        steps: ["Open the receipt and click Reverse payment, with the reason. For a bounced cheque or a payment recorded by mistake: the invoices it paid become due again and any advance it created is cancelled."],
      },
      {
        title: "Let small differences be written off by themselves",
        who: "Finance Manager",
        steps: [
          "Click Small differences. Choose Try, enter the Largest write-off, and check the percent of the invoice (1) and the Days to wait after the payment (3). Save.",
          "Once those days have passed, Would write off lists what the rule would have written off. For example, a bank kept 3.50 of a transfer for an invoice of 1,000: the customer paid 996.50.",
          "Once you agree with it, choose On. The rest is then written off and the invoice is paid.",
          "Open To look at now and then, check what was picked there and click Looked at.",
          "Do you want the money after all? Open the receipt marked Written off by the rule and click Reverse payment: the rest is owed again, and the rule leaves that invoice alone.",
        ],
      },
    ],
    statuses: [
      { name: "Posted", meaning: "Counted against the invoices." },
      { name: "Reversed", meaning: "Undone; the reason and date show on the receipt." },
    ],
    rules: [
      "The allocations can't add up to more than the amount received, nor more than an invoice's balance.",
      "An advance is customer credit: use it with Apply credit on a later invoice.",
      "A small difference written off shows as a receipt without money: it isn't in a bank account, and neither the morning summary's money received nor commission counts it. It goes to the account Small payment differences, and the invoice's VAT or GST stays as it was. Reversing the customer's payment brings it back too.",
      "The rule leaves to a person: a customer with unused credit or 3 write-offs in 12 months already, an invoice with a finance partner, and in rupees what may be TDS. What a customer paid too much stays their credit.",
      "Tax the customer kept back must be less than the money received. It counts as paid on the customer's statement, and reversing the receipt reverses it too.",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/cheques", label: "Cheques" },
      { route: "/accountsReceivable", label: "Accounts Receivable" },
    ],
    flows: ["order-to-cash"],
  },
  {
    id: "accounts-receivable",
    route: "/accountsReceivable",
    module: "Invoice",
    title: "Accounts Receivable",
    summary: "What customers owe: every issued invoice still open, what is overdue and each customer's unused credit.",
    who: FINANCE_WHO,
    tasks: [
      { title: "See what to collect", steps: ["The cards show Outstanding, Unused credit, Open invoices and Overdue invoices; search by invoice or customer."] },
      { title: "Send a customer statement", steps: ["Click Customer statement on a row.", "Choose From and To and click Show: invoices, payments and credits in the period, with the running balance.", "A customer with documents in several currencies has one statement for each: click the currency."] },
      { title: "Check that the balances are right", steps: ["Click Check balances. Each invoice is compared with its receipts, credit notes and the customer credit used on it.", "An invoice that differs is listed with what it shows and what its documents add up to. Open its Customer statement to see the documents.", "Nothing is changed. Ask support to correct an invoice that is wrong."] },
    ],
    rules: ["Receivables appear when invoices are issued.", "The totals at the top are in your company's currency, each invoice at its own exchange rate; the list shows each invoice in its own currency.", "A customer's credit limit is checked against what they owe here."],
    related: [
      { route: "/paymentReceipts", label: "Payment Receipts" },
      { route: "/credit-limit", label: "Credit Limit" },
    ],
  },
  {
    id: "collections",
    route: "/collections",
    module: "Invoice",
    title: "Collections",
    summary: "Customers with overdue money and the collections agent: each morning it prepares one reminder per customer, in the customer's language, by WhatsApp / SMS or email with pay-online links, for you to send or skip, or sends them itself.",
    who: [
      { role: "Finance Manager", can: "Everything, including switching the agent on and choosing how it sends (needs the Invoice approve right)." },
      { role: "Finance Executive", can: "Send or skip today's reminders, set a customer's language and log promises to pay (needs the Invoice update right)." },
    ],
    tasks: [
      {
        title: "Switch the agent on",
        who: "Finance Manager",
        steps: [
          "Under Collections agent choose Prepare, finance sends (you check each reminder) or Send by itself, and the Default language, then click Save.",
          "The reminder stages (Friendly, Firm, Final) and whether reminders also go by WhatsApp / SMS are set in Notification Settings.",
        ],
      },
      {
        title: "Send today's reminders",
        steps: [
          "Rows with Send today's reminder have one ready. Click Show the message to read it.",
          "Click Send or Skip on the row, or Send all to send every one prepared today.",
          "Click Prepare now to have them prepared without waiting for the morning run.",
        ],
      },
      {
        title: "Add your own words to a reminder",
        steps: [
          "Click Show the message on the row. Type a sentence or two in the box, for example to ask if something is wrong with the goods.",
          "Or click Suggest with AI: it words them for the stage and how this customer has paid, in the reminder's language. Type what you want said first and it uses that.",
          "Read them, change them and click Save the words. The message above shows them in place. Then click Send as usual.",
        ],
      },
      {
        title: "Log a promise to pay",
        steps: ["Click the coins button on the row, enter the Amount and the day (By), and click Log a promise. Reminders to that customer wait until three days after that day."],
      },
      {
        title: "Work through the call list",
        steps: [
          "Switch on Collector call list under Company → Smart checks (a company administrator does this). Who to call first then shows above the table.",
          "Start at the top: each customer shows why they are there, the phone and, when enough calls are logged, the best time to call.",
          "After the call click Log the call, write what was said, and add the amount and day if they promised to pay. The customer then leaves today's list.",
        ],
      },
      {
        title: "Log promises customers wrote in messages",
        steps: [
          "Switch on Payment promises in messages under Company → Smart checks (a company administrator does this). Promises found in messages then shows above Who to call first, when there are any. You also need the right to see the CRM.",
          "Read the sentence, then click Log it. Check the Amount and Will pay by, and click Log the promise. Reminders then wait as for any promise.",
          "Click Not a promise to hide one on this device.",
          "Under About paying, in words the rules can't read, click Read with AI on a message the rules couldn't make sense of (\"the transfer goes out after the weekend\"). A promise the AI finds joins the list, marked Read by AI, with the customer's own words: check the day and amount, then Log it. It counts as one AI use and needs AI switched on in Company Settings and the right to create in CRM. Only the customer's words are sent, without e-mail addresses, account or phone numbers, never their name; words the customer didn't write, a day that doesn't fit or an amount not in the message are left out.",
        ],
      },
      {
        title: "Find out why an invoice was paid short",
        steps: [
          "Switch on Short payment reasons under Company → Smart checks (a company administrator does this). Invoices paid short then shows below Who to call first, when there are any.",
          "Each invoice shows the open amount and what the reason may be, and why: for example the payment's note, or the price of 2 of an item. Check with the customer.",
          "When the payment's note is in other words than the rules know, click Read the payment's note with AI (shown when AI is set up). It shows the reason, the note's own words it relied on, and any amount or item the note names; Use this reason fills the reason for you to check and save. Only the note and the invoice's figures are sent, never the customer, the invoice number, e-mails or account numbers; each reading is one AI use.",
          "Click Give the reason, choose it and add details. Save and tell sends the invoice's sales person a bell alert; Save only just keeps the reason.",
          "The invoice stays open: record the rest of the payment, or make a credit note on Invoices. It then leaves the list.",
          "Click Show on Short payments by reason for the last 12 months: how often each reason came up, how much was short, and what of it was paid, credited, written off or is still open, in the company's currency. Below are the customers who paid short more than once. Click a reason or a customer's invoices to see the latest. Only invoices with a confirmed reason count.",
        ],
      },
      {
        title: "See everything about a disputed invoice",
        steps: [
          "Switch on Dispute summary under Company → Smart checks (a company administrator does this).",
          "Open the issued invoice and click Show what is on file under Dispute summary. Or on Collections type the invoice number in Dispute summary and click Show the summary, or click Summary on an invoice paid short.",
          "Three boxes show what supports the invoice, what supports the customer and what is not settled yet: prices against the order, proof of delivery, returns and credit notes, cheques that bounced, promises to pay and open tickets.",
          "When the open amount is what the returns not yet credited are worth, it says so. Follow What to do next: for example issue a credit note for the returns, or ask delivery for proof. Below it is what happened day by day, with messages that name the invoice.",
          "Where the company uses AI, Write it up with AI puts it in a few sentences. Check it against the facts above it: it doesn't decide who is right.",
        ],
      },
      {
        title: "Agree a payment plan",
        who: "Finance Manager",
        steps: [
          "Click the calendar button on the row. Tick the invoices the plan pays (one currency).",
          "Enter the number of Instalments, First on and Every (days), and click Spread evenly; change any day or amount. The instalments must add up to what the invoices owe.",
          "Leave Send the plan to the customer ticked to send it now, and click Agree the plan. It shows under Payment plans, where you can send it again or cancel it.",
        ],
      },
    ],
    statuses: [
      { name: "Wait for the promised day", meaning: "A promise to pay is running; no reminders until three days after it." },
      { name: "Call: the promise was not kept", meaning: "The promised day and the three days went by and money is still overdue." },
      { name: "Call: every reminder has gone", meaning: "Every stage has been sent; a reminder won't do more." },
      { name: "Add an email or phone", meaning: "Its invoices have neither, so nothing can be sent." },
      { name: "On a payment plan", meaning: "A plan runs; its instalments are reminded instead." },
      { name: "Call: the payment plan was not kept", meaning: "An instalment was still unpaid three days after its day; the usual reminders start again." },
    ],
    rules: [
      "At most one reminder per customer a day, about all its overdue invoices together, in the tone of the highest stage reached.",
      "Dispute summary counts returns accepted for money back (not exchanges) against the return credit notes on the invoice; the difference is not yet credited. When the order has more than one invoice, it doesn't say which invoice the returns belong to. Each person sees only the parts their role may open; what they may not open, or what couldn't be read, is named. The AI gets the facts only when somebody clicks; phone numbers and email addresses are taken out, names written inside messages and notes are not. Nothing is kept or changed.",
      "By WhatsApp / SMS when the company sends reminders by text and the customer has a phone; else by email (the company's reminder templates). A text that can't go is sent by email.",
      "The language is the Message language on the customer. Another one chosen here wins, for reminders, statements and payment plans; customers with none get the Default language.",
      "Nobody who opted out gets a reminder.",
      "Added words go into this one reminder, after the template's text and before the pay links; the amounts and invoices always come from the template. In an email they come where the reminder template has its pay-online line, so keep that line in your template. Changing the customer's language takes them out. A payment plan's reminder can't have any.",
      "Suggest with AI needs AI switched on in Company Settings and counts as one AI use. The AI gets the stage, the amounts, how late they are, a broken promise or plan and how the customer usually pays, never the name, contacts or invoice numbers. It marks numbers it can't trace, and words about legal steps, discounts or more time. Nothing is saved or sent until you do it; Send by itself never uses AI.",
      "With the agent on, the old automatic overdue reminders stop (the friendly one before the due date stays); Off brings them back.",
      "Logging a promise also needs CRM access: it is saved on the customer in CRM.",
      "A payment plan's instalments are paid by whatever the plan's invoices are paid (receipts, online payments, credit notes), oldest instalment first; when everything is paid the plan is completed.",
      "Each instalment gets one reminder three days before its day and one the day after if unpaid, with pay-online links for that instalment only; this happens even with the agent off. No interest or fee is added.",
      "Agreeing or cancelling a plan needs the Invoice approve right; sending it, the update right.",
      "The customer's sales person (the one on its newest overdue invoice, with a login) gets a bell alert, once each, when a promise to pay is broken, a payment plan breaks or the customer gets the last reminder stage.",
      "Every Monday each sales person gets an email of their customers' late money (a bell alert when they have no email); this needs the agent switched on.",
      "Quotations and sales orders warn about a customer's late money, broken promise or payment plan when the customer is chosen. They never stop the save; only the credit hold does. Amounts show only to those who can see customer figures.",
      "The finance dashboard's Collections card shows overdue money, promises due this week, promises kept and broken over 90 days, running plans and DSO (what customers owe ÷ the last 90 days' invoices × 90).",
    ],
    related: [
      { route: "/accountsReceivable", label: "Accounts Receivable" },
      { route: "/notification-settings", label: "Notification Settings" },
    ],
  },
  {
    id: "export-evidence",
    route: "/exportEvidence",
    module: "Invoice",
    title: "Export Evidence",
    summary: "Proof of exit for exports: an export or re-export is zero-rated only when you hold proof the goods left the country within 90 days of the invoice.",
    who: FINANCE_WHO,
    tasks: [
      { title: "Record the proof", steps: ["Click Record proof of exit on the invoice.", "Enter the Document, Document number and Date the goods left, and save."] },
      { title: "See what still needs proof", steps: ["Tick Only those still needing proof."] },
    ],
    statuses: [
      { name: "Proof held", meaning: "Recorded; the zero rate stands." },
      { name: "Proof due", meaning: "Still within the 90 days." },
      { name: "Overdue", meaning: "Past 90 days without proof: taxed at the standard rate." },
    ],
    rules: ["Recording or removing proof needs the Invoice update right."],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/vatReturn", label: "VAT Return" },
    ],
  },
  {
    id: "sales-commission",
    route: "/salesCommission",
    module: "Invoice",
    title: "Sales Commission",
    summary: "Monthly commission statements per sales person: each invoice's sales person earns their rate on its value before tax.",
    who: [
      { role: "Finance Manager", can: "Approve, pay or send statements to payroll, and undo them. The commission rule and rates need the finance administrator right." },
      { role: "Finance Executive", can: "See the statements and rates." },
    ],
    tasks: [
      {
        title: "Set the rates",
        who: "Finance Manager",
        steps: [
          "Under Rates, choose when Commission is earned: as the customer pays (collected) or when the invoice is issued (invoiced).",
          "Click Add rate: the Sales person and/or Product, the Rate %, For invoices from and Notes. Leave both empty for everyone.",
        ],
      },
      { title: "Approve a month", who: "Finance Manager", steps: ["Choose the Month and click Approve on each sales person's statement (Invoices on it shows what it is made of)."] },
      {
        title: "Pay it",
        who: "Finance Manager",
        steps: [
          "Record payment: Paid on, Method, Paid from and Reference (UTR, cheque no.).",
          "Or Pay with salary: choose the Payroll month; it shows on the payslip as Sales commission. The sales person must be linked to an employee (Sales → Sales Persons).",
          "Undo takes an approval or payment back.",
        ],
      },
    ],
    statuses: [
      { name: "To approve", meaning: "Earned this month, not approved yet." },
      { name: "Approved, unpaid", meaning: "Booked as commission owed." },
      { name: "Paid or with salaries", meaning: "Paid, or sent to payroll." },
    ],
    rules: [
      "The most specific rate wins: the sales person on the product, then the product, then the sales person, then everyone.",
      "A statement is what was earned by the month's end less what was approved before, so credit notes, cancelled invoices and bounced receipts come back as negative lines.",
      "A month can be approved once it is over; a month left unapproved rolls into the next one approved.",
      "To change a rate from a date, add a new rate: editing one also changes invoices already approved at it.",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/payrollEngine", label: "Payroll" },
    ],
  },
  {
    id: "marketplace-payouts",
    route: "/marketplacePayouts",
    module: "Invoice",
    title: "Marketplace Payouts",
    summary: "Payouts from Amazon and noon, sent in from Online Stores. Each order's money is matched to its invoice; posting books the receipts, refunds and fees, so the bank moves by the payout.",
    who: [
      { role: "Finance Manager", can: "Post payouts." },
      { role: "Finance Executive", can: "See and check payouts." },
    ],
    tasks: [
      { title: "Bring a payout in", steps: ["On Online Stores, use Get payouts for Amazon or Upload payout statement for noon."] },
      {
        title: "Post it",
        who: "Finance Manager",
        steps: ["Open the payout and check its lines: each order, refund and fee with its invoice.", "Click Post payout: it goes into the bank account the marketplace pays (or the default bank account)."],
      },
    ],
    statuses: [
      { name: "Ready to post", meaning: "Every line is matched and the lines add up to the payout." },
      { name: "To match", meaning: "Some orders have no invoice yet." },
      { name: "Doesn't add up", meaning: "The lines differ from the amount paid out; check the payout in the marketplace's seller portal." },
      { name: "Posted", meaning: "Receipts, refunds and fees are in the books." },
    ],
    rules: ["A payout can't be posted until its lines add up to the amount paid out."],
    related: [
      { route: "/sales-online-stores", label: "Online Stores" },
      { route: "/bankAccounts", label: "Bank & Cash" },
    ],
  },

  /* ================= Payables ================= */
  {
    id: "purchase-invoices",
    route: "/purchaseInvoices",
    module: "Invoice",
    title: "Purchase Invoices",
    summary: "Vendors' bills: what you owe and when. Bill goods from their goods receipt; enter services and expenses directly.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Bill goods received",
        steps: [
          "Click Bill from GRN and choose the Goods receipt: the amount comes from what was accepted, at the purchase order prices.",
          "Enter the Vendor's invoice number and Invoice date (and the vendor's total, to check), then Record bill.",
        ],
      },
      {
        title: "Enter another bill",
        steps: [
          "Click Add Purchase Invoice.",
          "Choose the Vendor; enter the Vendor's invoice number, Invoice Date, Due Date, Bill amount (incl. tax), VAT and Currency, and a Cost centre if you use them. Save.",
          "Under Expense account choose where the cost goes (rent, repairs, software…). Left blank, it goes to Purchases and expenses.",
        ],
      },
      { title: "Correct a bill", steps: ["Click Debit note on the bill for a price difference or short supply: Amount, Date and Reason. It reduces what is owed."] },
      {
        title: "Divide the GST (India)",
        steps: [
          "The tax is CGST and SGST when the vendor's GSTIN or state is your own, IGST for another state or abroad. Add the GSTIN or state to the vendor first.",
          "If the list shows Not divided or it is wrong, edit the bill and choose CGST + SGST or IGST under GST on the bill.",
        ],
      },
      {
        title: "Make a self-invoice (India)",
        steps: [
          "Tick Reverse charge on the bill and enter the GST you account for. When the vendor has no GSTIN, or for a service from abroad, Self-invoice opens once the bill is added; later, click Self-invoice in the list.",
          "Check the supplier's address and PIN code. Under What was bought enter the description, HSN or SAC, amount and GST rate. The lines must add up to the bill.",
          "Click Make self-invoice. It gets its own number (SI-…) and, when the company is connected to the portal, its IRN. Click PDF to print it.",
          "Rejected by the portal: click Correct, put it right and click Save and send again. To take one back, click Cancel self-invoice and say why; then you can make a new one.",
        ],
      },
      {
        title: "Put a bill on another expense account",
        steps: [
          "Edit the bill, choose the Expense account and click Update Invoice. The first posting is reversed and the cost posted to the new account.",
          "The bill's debit notes, and an asset registered from the bill, move with it. In a locked month nothing can change.",
        ],
      },
      {
        title: "Have AI suggest the account and cost centre",
        steps: [
          "On a new bill, write in Notes what it is for. Under Cost centre, click Suggest the account and cost centre with AI (shown when Coding suggestions is on in Smart checks and AI is set up, while one of the two is still blank).",
          "When the vendor's earlier bills, or bills and expenses with like words, say where it goes, that is shown as As booked before and uses no AI. For the rest AI picks from your own expense accounts and active cost centres, or says it can't tell.",
          "Click a suggestion to put it in the form, then check it before saving. Likely, Possible or A guess tells how sure AI is.",
        ],
      },
      { title: "Let AI read the bill", steps: ["Use Read a Vendor Bill to fill a bill in from its PDF or photo."] },
      { title: "Mark a bill one-off", steps: ["Tick One-off item on the bill, or click the flag in the list (also for a bill in a closed month): a large repair or a settlement then shows apart on the profit and loss."] },
    ],
    statuses: [
      { name: "Open / Partial", meaning: "Not (fully) paid yet." },
      { name: "Overdue", meaning: "Past its due date." },
      { name: "Paid", meaning: "Fully paid." },
    ],
    rules: [
      "VAT can't be negative and must be less than the bill amount, which includes it.",
      "The due date can't be before the invoice date.",
      "A bill with payments against it can't be deleted: delete its vendor payments first.",
      "Each accepted goods receipt is billed once.",
      "Only a bill for services or expenses has an expense account: goods and landed costs go into the stock. A subcontractor's bill of a project stays on Purchases and expenses.",
      "Only a bill for services or expenses can be one-off: a bill for goods, landed costs or from before go-live isn't in the profit and loss. Its debit notes are one-off with it.",
      "India: while a bill has a self-invoice, its vendor, amounts and GST can't change and it can't be deleted. Cancel the self-invoice first; once its IRN is older than 24 hours, use a debit note instead.",
    ],
    related: [
      { route: "/purchase-service/goods-receipt-notes", label: "Goods Receipt Notes" },
      { route: "/vendorPayments", label: "Vendor Payments" },
      { route: "/accountsPayable", label: "Accounts Payable" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "bill-reader",
    route: "/billReader",
    module: "Invoice",
    title: "Read a Vendor Bill",
    summary: "Upload a vendor's bill as a PDF or photo. Claude (Anthropic's AI) reads it in English or Arabic and fills in the bill; nothing is saved until you create it.",
    who: [
      { role: "Finance Manager / Executive", can: "Read bills and create them (needs the Invoice create right)." },
    ],
    tasks: [
      {
        title: "Read a bill",
        steps: [
          "Drop the PDF or photo on the page, or choose a file (PDF, JPG, PNG or WebP, up to 10 MB).",
          "Click Read the bill.",
          "Check What was read: the vendor (found by its tax number), the lines and the totals. Anything doubtful is marked.",
          "Click Create the bill. When a goods receipt matches, Bill goods receipt bills it from the receipt instead.",
        ],
      },
      {
        title: "Let bills make themselves",
        who: "Finance Manager",
        steps: [
          "Click Bills from vendors' invoices. Choose Try, enter the Largest bill the rule may make, and Save.",
          "For a week or two look at the list: Would make shows the bills it would have made and their goods receipts, Waiting shows invoices whose goods aren't received yet, Left to a person shows the others and why.",
          "When you agree with it, choose On. From then on an invoice a vendor sends in the vendor portal becomes a bill when its purchase order, the goods received and its total agree; the vendor sees it billed.",
          "Open To look at now and then, compare the bills picked there with the vendor's file, and click Looked at. Those bills are marked Made by the rule on Purchase Invoices.",
        ],
      },
    ],
    rules: [
      "Bills from vendors' invoices compares what the vendor typed in the portal; it doesn't read the file. The bill is worth what was received, at the order's prices; a total more than 1 away is left to a person. So are an invoice without a purchase order number, a number already in the books and a vendor's first bill.",
      "It takes invoices sent after it was switched on. While the goods aren't received it looks again every half hour, for 30 days.",
      "AI must be switched on for the company in Company Settings, and there is a monthly allowance of readings.",
      "The file is sent to Anthropic to be read and isn't kept in MyTrade.",
      "It warns when a bill with the same number from this vendor is already in the books.",
    ],
    related: [{ route: "/purchaseInvoices", label: "Purchase Invoices" }],
  },
  {
    id: "group-bills",
    route: "/group-bills",
    module: "Invoice",
    title: "Bills from group companies",
    summary: "For a company in a group: invoices the group's other companies made out to you that have no bill here yet. One click makes the bill with the seller's number and amounts, so both books agree.",
    who: [
      { role: "Finance Manager / Executive", can: "See the list; make the bills (needs the Invoice create right)." },
      { role: "Finance Manager", can: "Let a rule make them (needs the Invoice approve right)." },
    ],
    tasks: [
      {
        title: "Bill an invoice from a group company",
        steps: [
          "Choose the period (From, To).",
          "On the invoice's line, click Make the bill.",
          "Check the Vendor (the one the parent chose for that company, else one with its name), the Bill date and the Due date, then click Make the bill.",
        ],
      },
      {
        title: "Let a rule make the bills",
        who: "Finance Manager",
        steps: [
          "Click Make bills by rule. Choose Try first: the list shows which bills it would make, and nothing is saved.",
          "Enter the largest bill the rule may make and the most bills a day.",
          "When the list is right, choose On and save. Invoices group companies issue from then on become bills within about five minutes.",
          "Look at the ones under To look at (the first, then one in 20). Everything the rule leaves stays on this page, and its list says why.",
        ],
      },
    ],
    rules: [
      "The rule bills an invoice with goods from the goods receipt it agrees with. By hand, use Bill from GRN on Purchase Invoices for such an invoice: Make the bill would count goods you received a second time.",
      "The rule waits up to 30 days for the goods. Give the seller your purchase order number as the customer reference, so it finds the right receipt.",
      "Always left to a person: a seller in another country or a free zone (its tax is accounted for differently), a seller the parent hasn't linked to one of your vendors, and a total or tax that differs from the goods received.",
      "If the seller cancels an invoice after the bill was made, cancel the bill yourself: Consolidation → Between companies shows the difference.",
      "Only invoices to a customer the parent marked as your company under Consolidation → Between companies are listed, from the day both companies were in the group.",
      "An invoice drops off the list once a bill here has its number (as the bill's number or reference).",
      "The bill is an ordinary bill: it posts to the ledger and opens the payable at once.",
    ],
    related: [
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
      { route: "/consolidation", label: "Consolidation" },
    ],
  },
  {
    id: "vendor-payments",
    route: "/vendorPayments",
    module: "Invoice",
    title: "Vendor Payments",
    summary: "Money paid to vendors: against one bill, across several bills, or ahead of the bills as an advance.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Pay a vendor",
        steps: [
          "Click Pay vendor and choose the Vendor.",
          "Enter the Amount paid, Payment date, Method, Paid from and Currency (and the Cheque date for a cheque).",
          "Under Bills, click Fill oldest first or enter what each bill gets (Pay now). Anything beyond the bills is kept as an advance.",
          "Click Record payment. To pay just one bill you can also click Pay on Accounts Payable.",
        ],
      },
      { title: "See this week's payments", steps: ["With the smart check Payment run advice on, This week's payments at the top lists overdue bills, early-payment discounts ending this week and bills due this week, as far as your cash room goes; the rest wait.", "Click Pay on a line: the payment to that vendor opens with its suggested bills and discounts filled in. Check it and click Record payment."] },
      {
        title: "Take a discount for paying early",
        steps: [
          "In Pay vendor, enter the discount under Early-payment discount on the bill's line, and what you really pay under Pay now. For example, on a bill of 10,000 with 2% off: discount 200, pay now 9,800.",
          "Click Record payment. The bill closes: 9,800 leaves the bank and 200 is booked as purchase discounts (account 4600).",
        ],
      },
      { title: "Use an advance", steps: ["Under Advances to vendors, click Use on a bill and choose the bill and amount."] },
      {
        title: "Approve a large payment",
        who: "Finance Manager",
        steps: ["A payment over the approval limit shows Awaiting approval. Someone with approval rights, other than the person who recorded it, clicks Approve payment; only then is the bill paid.", "Reject payment, with the reason, leaves it on the list as rejected."],
      },
      {
        title: "Pay the week's bills with one approval",
        who: "Finance Manager",
        steps: [
          "Click Payment run. Choose Try, the Day of the week, how many days ahead bills may be due, the account they are Paid from and the most for one vendor. Save.",
          "On that day, from 6 in the morning, the rule makes a run. For example, Monday's run holds 34 matched bills of 12 vendors, and lists 3 bills left to a person with the reason.",
          "Once you agree with what it lists, choose On. Each week's run then shows at the top of this page and in the bell. Click Review.",
          "Untick a vendor you don't want to pay now, then click Approve and record. Every bill is looked at again first: one paid or changed meanwhile is left out.",
          "Click List for the bank and send the money from your bank: the app records payments, it doesn't move money.",
        ],
      },
    ],
    statuses: [
      { name: "Awaiting approval", meaning: "Over the limit; the bill isn't paid yet." },
      { name: "Rejected", meaning: "Not approved; nothing was paid." },
      { name: "Post-dated", meaning: "A cheque dated later: the bill is paid now and the cheque is owed until it clears." },
    ],
    rules: [
      "The approval limit is set on Posting Accounts (in the company's currency).",
      "A post-dated cheque pays bills only, not an advance.",
      "Take off this bill moves a payment off a bill: the bill is due again.",
      "An advance can be deleted only while none of it is used.",
      "An early-payment discount counts toward the approval limit, and goes when its payment is deleted, rejected or its cheque cancelled: the whole bill is due again.",
      "The discount doesn't change the VAT on the bill. If the vendor sends a tax credit note for it, enter a debit note instead of the discount; ask your accountant if you are unsure.",
      "A payment run holds only bills made from a goods receipt. It leaves out a vendor whose bank details are new or changed in the last 30 days, or who has an advance; and a bill over the approval limit, overdue for more than 90 days, with a letter of credit, or with a payment already waiting.",
      "A run nobody approves is replaced by the next week's. Approving needs the right to approve in finance and to work in every branch.",
    ],
    related: [
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
      { route: "/accountsPayable", label: "Accounts Payable" },
      { route: "/cheques", label: "Cheques" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "accounts-payable",
    route: "/accountsPayable",
    module: "Invoice",
    title: "Accounts Payable",
    summary: "What you owe vendors: open bills, what is overdue or due this week, the aging by days past due, and debit notes.",
    who: FINANCE_WHO,
    tasks: [
      { title: "Pay a bill", steps: ["Click Pay on the bill.", "Enter the Amount paid, Payment date, Method, Paid from and Reference (UTR, cheque no.), then Record payment."] },
      { title: "See what is late", steps: ["Aging by days past due groups each vendor's balance; Due in the next 7 days lists this week's bills."] },
    ],
    statuses: [
      { name: "Applied", meaning: "Debit note taken off the bill's balance." },
      { name: "Left off bill", meaning: "The bill was made without these goods." },
      { name: "Waiting for bill", meaning: "Applied when the goods receipt is billed." },
    ],
    rules: ["Payables are created from purchase invoices.", "Debit notes (goods returned to vendors, corrections on a bill) reduce what is owed, like payments."],
    related: [
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
      { route: "/vendorPayments", label: "Vendor Payments" },
      { route: "/purchase-service/returns", label: "Purchase Returns" },
    ],
  },

  /* ================= Banking ================= */
  {
    id: "bank-cash",
    route: "/bankAccounts",
    module: "Invoice",
    title: "Bank & Cash",
    summary: "Your bank accounts and cash boxes. Receipts and payments choose one; each is kept in an asset account of the chart and reconciled against its bank statement.",
    who: [
      { role: "Finance Manager", can: "Add and change accounts (finance administrator right), and reconcile." },
      { role: "Finance Executive", can: "Reconcile: import statements, match and post lines." },
    ],
    tasks: [
      {
        title: "Add an account",
        who: "Finance Manager",
        steps: [
          "Click Add account.",
          "Enter the Name and Kind (bank or cash), the Bank, Account number, IBAN, SWIFT / BIC and Currency; choose the Ledger account.",
          "Enter the Opening date and Balance on the opening date; choose what it is the Default for. Save.",
        ],
      },
      {
        title: "Reconcile with the bank statement",
        steps: [
          "Click Reconcile with the bank statement on the account.",
          "Import statement: the CSV or Excel file from online banking (lines already imported are skipped). Auto-match runs on every import.",
          "Click Auto-match, then Match the rest: tick the ledger lines a bank line clears (a deposit of several receipts can clear many).",
          "Each open line says why it is still open; click one of its suggestions to match it in one go.",
          "A line naming a customer or vendor (an invoice or bill number, or their name): click Record receipt or Record payment to record it by bank transfer and match it.",
          "A bank line not in the books yet (charges, interest): Post it to the books. Tick Do this every time to save a bank rule, so Auto-match posts lines like it from then on.",
          "With the smart check Bank line coding on, a line like ones you posted before shows the account they went to: Post to <code> opens Post with that account, Post to <code> every time also saves a bank rule with the words those lines share.",
          "It also learns who pays under another name: a line that names nobody shows Lines like it were from <customer> (or paid to <vendor>). Check that it is theirs, then click Record receipt or Record payment: it is recorded on the documents shown, oldest first, and matched.",
        ],
      },
      {
        title: "Let receipts record themselves",
        who: "Finance Manager",
        steps: [
          "On Reconcile, click Receipts from bank lines. Choose Try, enter the Largest receipt the rule may record, and Save.",
          "For a week or two look at the list: Would record shows the receipts it would have recorded and the invoices they pay, Left to a person shows the others and why.",
          "When you agree with it, choose On. From then on money in that names a customer's invoices, and is exactly what they still owe, is recorded and matched within a minute or two of the import.",
          "Open To look at now and then, check the receipts picked there, and click Looked at. Those receipts are marked Recorded by the rule on Payment Receipts.",
          "One is wrong? Unmatch the line, then reverse the receipt on Payment Receipts. The rule doesn't take that line again.",
        ],
      },
      {
        title: "Connect the account to its bank",
        who: "Finance Manager",
        steps: [
          "On Reconcile, under Bank feed, click Connect to the bank.",
          "The bank asks you to allow MyTrading to read the account's transactions and balance (it can't move money). Allow.",
          "If you shared several accounts and none has this account's IBAN or number, choose which one it is.",
          "The bank's transactions come in straight away and then every day by themselves; Fetch now reads the bank at once. Auto-match runs each time.",
          "When the bank's consent ends, click Reconnect the account. Disconnect the feed stops it; the lines already there stay.",
          "In the week before the consent ends, the panel shows Renew the consent: allow again and the feed goes on from where it was.",
          "Reads lists the feed's latest reads: when, how (on connecting, Fetch now, daily), what came in, or why it failed.",
        ],
      },
      {
        title: "Import a card or gateway settlement report",
        steps: [
          "On Reconcile, click Card & gateway payouts, then Import settlement report.",
          "Choose whether it comes from your card acquirer or your payment gateway, then the CSV or Excel report from its portal.",
          "Check the columns: takings date, takings (gross), refunds, fees (and tax on fees), net paid out, payout date and payout reference. Import.",
          "Auto-match runs straight away. A payout it can't match says what is missing: receipts, refunds, or the bank line.",
        ],
      },
    ],
    rules: [
      "The opening balance posts against opening balance equity on the opening date (an overdraft as a negative amount). Linking an account that already has postings? Leave the balance at 0.",
      "Closed (inactive) accounts can't take new receipts or payments.",
      "Until you add an account, receipts and payments post to the Cash or Bank posting account by their method.",
      "A journal entry matched to a statement line can't be changed until it is unmatched.",
      "Auto-match takes only what is certain: the one entry of the same amount within 5 days (of several, the one with the statement's reference), the only set of one day's entries that adds up to the line, and card payouts.",
      "A card payout is the card receipts of one day, or of up to 3 days in a row, less the acquirer's fee of at most 3%; the fee posts to Card fees (5640). Unmatching reverses it.",
      "When you match by hand and the bank paid a little less, post the difference to Card fees (card receipts, up to 3%) or Bank charges (up to 2%).",
      "A bank rule posts lines whose text has all its words, in any order, with an amount in its range; Auto-match applies the rules to lines nothing in the books matches, the rule with the most words first. Rules can't post to receivables, payables, inventory or other accounts kept by documents.",
      "Bank line coding suggests an account when at least 2 lines like it in the last 12 months went there, and at least two thirds of them. Lines are alike when they go the same way and share two words, or one long word when a line has only one; numbers, dates, months and words every transfer has (TRF, NEFT, REF...) don't count. It reads lines posted from the statement or matched to a journal entry made by hand; never accounts kept by documents.",
      "It suggests a customer or vendor the same way, from the receipts and payments lines like it were matched to: at least 2, and two thirds of all matched lines like it. Words on the lines of three or more customers (or vendors) don't count. Only for a line that names nobody and has nothing near it in the books, and only when they have an open invoice or bill in the account's currency.",
      "A line naming an open invoice's or bill's number, or the customer's or vendor's name, is offered as a receipt or payment: the named documents first, then their other open ones oldest due first, the rest as their credit or an advance. Only documents in the bank account's currency count.",
      "Recording from a line needs the right to record receipts or vendor payments. A payment over the approval limit, or one tax would be deducted from, is recorded on Vendor Payments and then matched here.",
      "Receipts from bank lines works for all accounts, on money in imported after it was switched on that Auto-match left open. It leaves a line to a person when it names no invoice number or invoices of several customers, when the amount differs at all, when the money may already be in the books, or when an invoice is with a finance partner.",
      "That rule uses the right of whoever last switched it. If that person may no longer approve in finance, it switches itself off and the people who may are told.",
      "Settlement report lines paid together (the same payout reference, else the same payout date) are one payout. It is matched when the card receipts (online receipts, for a gateway) of its days come to its takings, the refunds it lists are in the books, and one bank line of the net arrived; its fees post to Card fees (5640).",
      "A marketplace payout (Amazon, noon) is matched to its bank line when it is posted, or by Auto-match once the statement has the line. One not posted yet shows on a bank line of its amount.",
      "Statement lines neither matched nor posted 7 days after their date raise one bell alert per account for finance and are counted in Monday's morning summary. Bank & Cash shows how much of each statement is matched.",
      "Bank feed: only booked transactions come in, each once; today's wait until the bank books them. The feed starts the day after the latest statement line already there (90 days back for an account with none), so a statement imported before isn't brought again. Importing a statement while the feed is on can bring the same transactions twice.",
      "Only a finance administrator connects, reconnects or disconnects a bank feed; anyone who reconciles can Fetch now. Transactions in another currency than the account's are left out.",
      "Until your company has a contract with a bank feed provider, the feed is a test bank with made-up transactions, marked Test bank.",
      "Bank feed alerts go to finance once per account: when the bank's consent ends within 7 days, when it has ended, and when reading has failed 3 times running. Each closes by itself once the account is renewed, reconnected, read again or disconnected.",
    ],
    related: [
      { route: "/cheques", label: "Cheques" },
      { route: "/generalAccounts", label: "Chart of Accounts" },
    ],
    flows: ["month-end"],
  },
  {
    id: "cheques",
    route: "/cheques",
    module: "Invoice",
    title: "Cheques",
    summary: "Post-dated cheques: customers' cheques in hand and your cheques to vendors not yet cleared, until the bank pays them.",
    who: FINANCE_WHO,
    tasks: [
      { title: "Find a cheque", steps: ["Choose From customers or To vendors, and Show the ones you need."] },
      { title: "A customer's cheque", steps: ["Click Deposit when it goes to the bank (Paid into).", "Click Cleared when the bank pays it (from its date on)."] },
      { title: "It bounced", who: "Finance Manager", steps: ["Click Bounced; add the Bank charge (optional). The invoices it paid are open again."] },
      { title: "Your cheque", steps: ["Click Cleared when it leaves the bank. Cancel (Finance Manager) makes the bills due again."] },
    ],
    statuses: [
      { name: "In hand", meaning: "Received, not yet deposited." },
      { name: "Deposited", meaning: "Paid into the bank, waiting to clear." },
      { name: "Issued", meaning: "Your cheque, not yet cleared." },
      { name: "Cleared", meaning: "The bank paid it." },
      { name: "Bounced", meaning: "The customer's bank refused it." },
      { name: "Cancelled", meaning: "Your cheque was stopped." },
    ],
    rules: ["A cheque dated after its payment date is post-dated: record it on a receipt or vendor payment with its cheque date, and it shows here until it clears."],
    related: [
      { route: "/paymentReceipts", label: "Payment Receipts" },
      { route: "/vendorPayments", label: "Vendor Payments" },
    ],
  },
  {
    id: "online-payments",
    route: "/onlinePayments",
    module: "Invoice",
    title: "Online Payments",
    summary: "Let customers pay invoices by card through your own payment gateway account (Tap, Checkout.com, PayTabs, Network International or Razorpay); each payment is checked with the gateway and recorded as a receipt.",
    who: [
      { role: "Finance administrator", can: "Choose the gateway and enter its keys (needs the Invoice admin right)." },
      { role: "Finance staff", can: "Make and send pay links on invoices, and check a payment." },
    ],
    tasks: [
      {
        title: "Set up your gateway",
        steps: [
          "Choose your Gateway and enter what it asks for (keys from your gateway's dashboard; secret keys are stored encrypted and never shown again).",
          "Choose where Payments go: the bank account the gateway pays out to.",
          "Tick Test mode while you try it with the gateway's test keys, then untick it for real payments.",
          "Tick Take payments online and Save.",
        ],
        who: "Finance administrator",
      },
      {
        title: "Get paid for an invoice",
        steps: [
          "Open an issued invoice with something left to pay and click Pay link.",
          "Copy the address and send it to the customer any way you like; payment reminders and the customer portal include it too.",
          "When the customer has paid, the invoice shows it and a receipt (method ONLINE) is recorded.",
        ],
      },
    ],
    fields: [
      { name: "Test mode", meaning: "Uses the gateway's sandbox (Checkout.com, N-Genius) or your test keys (Tap, PayTabs, Razorpay): no real money moves." },
      { name: "Payments go to", meaning: "The bank account online receipts are recorded in; empty = your default bank account." },
      { name: "Pay later", meaning: "Shown when a provider is connected on the server: the pay link asks the customer to pay now or later, the provider pays you at once less its fee, and the customer owes the provider." },
    ],
    rules: [
      "The customer pays what is still due when they open the link, so it stays right after part payments. Anything paid above what is due is kept as customer credit.",
      "MyTrade asks the gateway whether a payment went through; it never relies on the customer coming back to the page. Unfinished payments are checked every few minutes for three days.",
      "A link is paid once: opening it again after paying says so.",
      "Gateway fees aren't recorded automatically: post them from the gateway's payout statement.",
      "The server needs payments.secret (to store keys) and payments.public-url (the app's address, for the links).",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/bankAccounts", label: "Bank & Cash" },
      { route: "/portal-accounts", label: "Customer Portal" },
    ],
  },
  {
    id: "cash-position",
    route: "/cashPosition",
    module: "Invoice",
    title: "Cash Position",
    summary: "How much money is in each bank and cash account at the end of a day, and what came in and went out since the day before, a week before, a month before or any other day. Also by branch, and for the parent of a group, every company's cash.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "See today's cash",
        steps: [
          "Open Cash Position: it shows today against yesterday.",
          "Read What moved: how much cash went up or down, which kind of business most of it came from and went to, and the five largest amounts each way. Click an amount to open its journal entry.",
          "Read Expected today: the money the cash-flow forecast expects in and out today, with the five largest each way. Amounts already late are named below it and not counted.",
          "Under By account, click an account to open its bank reconciliation.",
        ],
      },
      {
        title: "Look at another day or a longer time",
        steps: [
          "Choose the day under At the end of.",
          "Under Compare with, choose Previous day, A week before, A month before, or Another day and its date.",
        ],
      },
      {
        title: "See the whole group's cash",
        steps: [
          "Sign in to the group's parent company with the right to approve in the Invoice module.",
          "Scroll to Group: each company's cash is in the parent's currency, at the exchange rate of the day you chose.",
        ],
      },
    ],
    rules: [
      "The figures come from the books. A receipt or payment that isn't recorded yet isn't in them; bank statement lines the books don't have yet are counted next to the account.",
      "Money moved between your own accounts shows on both accounts, and isn't money in or money out of the company.",
      "A document corrected or taken back within the days shown counts once, with its last amount.",
      "A post-dated cheque counts on the day it clears, not when you receive or give it.",
      "By branch shows what each branch's own receipts and payments left in the accounts. Opening balances have no branch.",
      "Someone who works in some branches only sees the money of those branches and what has no branch, and not the group.",
      "In the group, a company without an exchange rate is shown in its own currency and left out of the total. Money between the companies is counted in both.",
      "You can compare with a day at most 92 days earlier.",
    ],
    related: [
      { route: "/bankAccounts", label: "Bank & Cash" },
      { route: "/cashFlowForecast", label: "Cash Flow Forecast", why: "Where cash goes in the coming weeks." },
      { route: "/consolidation", label: "Consolidation" },
    ],
  },
  {
    id: "cash-flow-forecast",
    route: "/cashFlowForecast",
    module: "Invoice",
    title: "Cash Flow Forecast",
    summary: "The money in your bank and cash accounts today, then week by week from what the books already expect: customer invoices, cheques, recurring invoices, vendor bills, payroll and UAE Corporate Tax; and what they don't hold yet: VAT / GST due, purchase orders not billed and sales orders not invoiced. Try what ifs, keep them by name, and get a bell alert on Mondays when cash may run short.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Look ahead",
        steps: [
          "Choose how many weeks to Look ahead and, optionally, the balance to Keep at least; click Work out again.",
          "Open a week to see each amount and where it comes from.",
        ],
      },
      {
        title: "Set the VAT period",
        steps: [
          "Choose the VAT period you file: Monthly, Quarterly, or No VAT / GST.",
          "For quarters, choose the month they start in (January for January to March, February for February to April, and so on). The forecast is worked out again.",
        ],
      },
      {
        title: "Try a what if",
        steps: [
          "Under What if, add the changes to try: A customer pays late (or Doesn't pay within these weeks), Pay vendors later or earlier, Move a payment, Salaries change, or a One-off amount such as a loan or a bonus.",
          "Click Try it: the chart, the tiles and the weeks show the what if next to the forecast, and each change says how many amounts it touched and what it does to the balance at the end.",
          "Click Back to the forecast when done. Nothing changes in the books.",
        ],
      },
      {
        title: "Keep a what if",
        steps: [
          "After trying the changes, enter a name under Keep as, tick Check on Mondays to be warned about it, and click Keep the what if. It is kept with the weeks and minimum shown.",
          "Open it again from Kept what ifs: it is worked out on today's forecast. A change that can't be tried any more (a payment paid, a date passed) is left out and named.",
          "To change it, edit the changes and keep it under the same name; Delete removes it.",
        ],
      },
      {
        title: "Run the stress test",
        steps: [
          "Click Stress test: the three customers with the most money expected in these weeks pay 30 days late, and each VAT / GST payment goes out in the same week as the nearest salaries.",
          "Read it like any what if, and keep it to look at it again.",
        ],
      },
      {
        title: "Get a warning on Mondays",
        steps: [
          "Under Monday check, tick The forecast, The stress test or both, choose how many weeks to Look ahead and the balance to Keep at least, and click Save.",
          "Every Monday morning the finance managers and company admins get a bell alert when the balance falls below it within the weeks; it clears once the balance stays above it. Kept what ifs ticked Check on Mondays are checked too, over their own weeks and minimum.",
          "Click Check now to see what the check finds today, without warning anyone.",
        ],
      },
    ],
    rules: [
      "Customer invoices are moved by how late each customer usually pays.",
      "In a what if, cheques keep their dates, pay already booked stays as it is, nothing is moved before today, and up to 20 changes can be tried at once.",
      "Salaries change only the estimated months; with no payroll in the app, an amount a month is paid at each month's end.",
      "Invoices more than 90 days overdue are left out: chase them, and count them once a date is agreed.",
      "UAE Corporate Tax counts on its due date once it is posted or its return is filed, until it is paid.",
      "VAT / GST counts output less input tax of the period so far, and of the last period while it isn't due yet, on the return's due date: in the UAE 28 days after the period, in Saudi Arabia and Bahrain the end of the next month, in Oman 30 days after, in India the 20th of the next month (quarterly filers pay monthly, on the 25th, and on the 22nd with the return). A period that gives tax back isn't counted.",
      "Purchase orders not billed are paid their payment terms after the goods come: received goods from the receipt, goods on an inbound shipment from its arrival date, the rest from the promised or expected delivery date. Bills made from the order are taken off.",
      "Sales orders not invoiced are counted from the delivery date (delivered goods from today), then the order's credit days and the customer's usual delay. Issued invoices of the order are taken off. A customer or vendor who pays later in a what if moves their orders too.",
      "Not in it yet: social security payments, rent and other costs not entered as bills, and loans.",
      "A company keeps up to 20 what ifs. Keeping or deleting one and changing the Monday check need the right to update in the Invoice module; anyone who can see the forecast can open them and check now.",
      "The stress test is made afresh from each day's forecast, so the Monday check always tries today's biggest customers and the coming VAT and salaries.",
      "Ask MyTrade can try a what if too, for example \"What if Al Noor pays 60 days late?\" or \"Run the stress test over 8 weeks\".",
    ],
    related: [
      { route: "/accountsReceivable", label: "Accounts Receivable" },
      { route: "/accountsPayable", label: "Accounts Payable" },
    ],
  },
  {
    id: "bank-applications",
    route: "/bankApplications",
    module: "Invoice",
    title: "Bank Applications",
    summary: "Ask a bank for a letter of credit for a purchase order, or for a loan against a shipment, follow the answer, and turn the bank's terms into a draft LC or a draft finance request.",
    who: [
      { role: "Finance Manager", can: "Everything, including approving an application, sending it online, taking the bank's terms and withdrawing it." },
      { role: "Finance Executive", can: "Write and change applications, note that one was given to the bank, and enter the bank's answer." },
    ],
    tasks: [
      {
        title: "Ask for a letter of credit",
        steps: [
          "Click Letter of credit, or Apply to the bank first on a new LC.",
          "Choose the bank and the purchase order. Leave the amount empty for the whole order.",
          "Enter the Expiry date, Latest shipment date, Payable, Incoterm and the documents the vendor must present. Save draft.",
        ],
      },
      {
        title: "Ask for an import loan",
        steps: [
          "Click Import loan, here or on the shipment, and choose the bank and after how many days you pay it back.",
          "Tick the vendor's bills the loan pays; the ones for the shipment's orders are ticked already. With no bill, choose the order it is a deposit on. Save draft.",
        ],
      },
      {
        title: "Approve it and give it to the bank",
        who: "Finance Manager",
        steps: [
          "Open the application, read What the bank gets, and click Approve. A change makes it a draft again.",
          "Download the PDF, sign it, give it to the bank and click Given to the bank. For a bank connected online, click Send online.",
        ],
      },
      { title: "Enter the bank's answer", steps: ["Click Enter the bank's answer: the amount, and the LC number, margin and charges, or the interest and the day the loan is paid back.", "A bank connected online answers by itself; the bell tells the finance managers."] },
      {
        title: "Take the terms",
        who: "Finance Manager",
        steps: [
          "Click Take the terms. An LC becomes a draft under Letters of Credit: open it there when the bank has issued it.",
          "A loan becomes a draft request under Invoice Finance, Vendor bills and deposits: record there when the bank has paid the vendor. The debt, the interest and the repayment reminder start then.",
        ],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Being written; nothing leaves the company." },
      { name: "Approved to send", meaning: "A finance manager read and approved it." },
      { name: "Waiting for the bank", meaning: "The bank has it." },
      { name: "Bank approved", meaning: "The bank's terms are in; take them or withdraw." },
      { name: "Not confirmed", meaning: "The connected bank didn't answer; do the step again. It counts once." },
      { name: "Done", meaning: "The draft LC or finance request was made." },
      { name: "Declined", meaning: "The bank said no. Edit it to ask again." },
    ],
    rules: [
      "One open application for each order, and one for each shipment.",
      "The bank is a finance partner with your account chosen; its limit counts for loans, not for letters of credit.",
      "If the bank lends less than was asked for, the bills due first are paid first.",
      "Interest is counted on 360 days a year, for rupees and pounds on 365. Enter the bank's own figure if it differs.",
      "No real bank is connected yet, only a made-up test bank.",
    ],
    related: [
      { route: "/lettersOfCredit", label: "Letters of Credit" },
      { route: "/invoiceFinance", label: "Invoice Finance" },
    ],
  },
  {
    id: "letters-of-credit",
    route: "/lettersOfCredit",
    module: "Invoice",
    title: "Letters of Credit",
    summary: "LCs your bank opens for a purchase order: the margin is held from the bank account and released as the bank pays the vendor.",
    who: [
      { role: "Finance Manager", can: "Everything, including marking an LC issued, paying under it, amending and closing it." },
      { role: "Finance Executive", can: "Prepare draft LCs and record the documents." },
    ],
    tasks: [
      {
        title: "Prepare the LC",
        steps: [
          "Click New letter of credit.",
          "Enter the LC number (from the bank), Purchase order, Issuing bank (your account), Payable At sight or Usance, Advising bank, Tolerance ± %, Margin % and Opening charges.",
          "Enter the Issue date, Expiry date, Latest shipment date, Incoterm, and the Documents the vendor must present. Save draft.",
        ],
      },
      { title: "The bank issued it", who: "Finance Manager", steps: ["Open the draft and click Issued by the bank: the margin and charges leave the bank account."] },
      { title: "Documents arrive", steps: ["Enter when each document was Received on and any Discrepancy, then Save documents.", "With LC document check on (Company → Smart checks), open Check against the LC's terms and type what the papers say: it names what the bank would likely refuse. Nothing typed there is kept."] },
      {
        title: "The bank paid the vendor",
        who: "Finance Manager",
        steps: ["Click Record a payment: the bills paid, the bank's reference and charges. Make the bill from the goods receipt first."],
      },
      { title: "Change or finish it", who: "Finance Manager", steps: ["Amend for a new amount or dates (the margin follows the amount).", "Close, with the reason: the rest of the margin comes back into the bank."] },
    ],
    statuses: [
      { name: "Draft", meaning: "Prepared; can be edited or deleted." },
      { name: "Open", meaning: "Issued by the bank; payments can be made under it." },
      { name: "Closed", meaning: "Finished; nothing more can be paid." },
      { name: "Cancelled", meaning: "Not used." },
    ],
    rules: ["A discrepant document stops payments until the discrepancy is cleared or waived."],
    related: [
      { route: "/purchase-service/orders", label: "Purchase Orders" },
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
    ],
  },
  {
    id: "bank-guarantees",
    route: "/bank-guarantees",
    module: "Invoice",
    title: "Bank Guarantees",
    summary: "Bonds your bank gives for the company (performance, bid, advance payment...): the margin it holds from your account, its charges, and when each one can still be claimed.",
    who: [
      { role: "Finance Manager", can: "Everything, including marking a guarantee issued, extending, releasing it and recording a claim." },
      { role: "Finance Executive", can: "Prepare and change draft guarantees." },
    ],
    tasks: [
      {
        title: "Prepare it",
        steps: [
          "Click New guarantee: choose the type, the beneficiary and the contract or tender it secures.",
          "Choose the bank account (the margin and charges leave it), the currency, amount, Margin %, issue and expiry dates, and Claims until if the beneficiary can claim after the expiry. Save draft.",
        ],
      },
      { title: "The bank issued it", who: "Finance Manager", steps: ["Click Issue, enter the bank's reference and its charges: the margin moves to Bank guarantee margin (1570), the charges to bank charges."] },
      { title: "Extend it", who: "Finance Manager", steps: ["Click Extend: the new expiry, a new amount if it changes (the margin follows it) and the bank's charges."] },
      {
        title: "End it",
        who: "Finance Manager",
        steps: [
          "Returned by the beneficiary, or the claim period is over: click Release; the margin comes back to the account.",
          "Called by the beneficiary: click Claim, with the amount and why; it is a cost (5630), taken from the margin first and the rest from the account.",
        ],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Prepared; can be edited or deleted." },
      { name: "Issued", meaning: "Given by the bank; the margin is held." },
      { name: "Released", meaning: "Ended without a claim; the margin came back." },
      { name: "Claimed", meaning: "The beneficiary called it." },
    ],
    rules: [
      "The bell reminds finance 30, 7 and 0 days before the last claim day; extending, releasing or a claim clears it.",
      "A guarantee in another currency is put in the company's currency at the rate of its issue day, for every later step.",
      "A claim can't be more than the guarantee, nor after its last claim day.",
    ],
    related: [
      { route: "/lettersOfCredit", label: "Letters of Credit" },
      { route: "/journalEntries", label: "Journal Entries" },
    ],
  },
  {
    id: "invoice-finance",
    route: "/invoiceFinance",
    module: "Invoice",
    title: "Invoice Finance",
    summary: "Customer invoices a finance partner (a bank or factoring company) pays you early, and vendor bills or deposits it pays for you: what you owe it and when, what it still has to pay you, what it costs, and the entries for all of it.",
    who: [
      { role: "Finance Manager", can: "Everything: finance partners, approving and sending applications, recording that a request was funded, and every step after that." },
      { role: "Finance Executive", can: "Prepare and change requests, mark them given to the partner, declined or cancelled." },
    ],
    tasks: [
      {
        title: "Add a finance partner",
        who: "Finance Manager",
        steps: [
          "On Finance partners, click Add partner and enter its usual terms: Advance %, fee, limit, and the bank account it pays into.",
          "Choose With recourse if you pay it back when a customer doesn't pay, Without recourse if it takes that loss.",
          "Tick The partner collects from customers if customers pay it directly, and enter where: that is printed on the invoices.",
        ],
      },
      {
        title: "Have invoices paid early",
        steps: [
          "On Customer invoices, click New request, choose the partner and tick the invoices. The advance and the fee come from its terms; change them if this one differs. Save draft.",
          "Give the application to the partner yourself, then click the request and Mark as given to the partner.",
        ],
      },
      {
        title: "Make the application",
        who: "Finance Manager",
        steps: [
          "Open the request and click Read the application: your company, the invoices, how these customers have paid and your receivables by age. Other customers are only in the total.",
          "Click Approve, then download it as PDF or Excel. If the request or its invoices change, it has to be approved again.",
        ],
      },
      {
        title: "Apply to a partner online",
        who: "Finance Manager",
        steps: [
          "On Finance partners, choose what the partner is connected through. Until a real one is contracted there is only a made-up test partner.",
          "Open the request, approve the application and click Send online. The bell tells you when the partner answers.",
          "Check the advance, the fee and the last day, then click Accept the offer, or Withdraw. When the money is in your bank, click Partner paid the advance.",
        ],
      },
      { title: "Find what to finance", steps: ["Ask MyTrade: which invoices could we finance to cover next month? It takes the shortage from the cash flow forecast and the partners' usual terms."] },
      { title: "The partner paid", who: "Finance Manager", steps: ["Open the request, click Partner paid the advance, and check the date, the advance and the fee it kept back."] },
      {
        title: "Have a vendor paid by the partner",
        steps: [
          "On Vendor bills and deposits, click New request and choose Vendor bills or A deposit on a purchase order, then the partner and the vendor.",
          "Tick the bills (or enter the deposit), check the partner's fee, and enter when you pay it back: one date, or 3, 6 or 12 monthly. Save draft.",
          "A finance manager opens it and clicks Partner paid the vendor. The bills are paid (a deposit becomes an advance to the vendor), and you owe the partner instead.",
        ],
      },
      {
        title: "Pay the partner back",
        who: "Finance Manager",
        steps: [
          "The bell reminds you 7 days before, 1 day before and on the day. Pay it from your bank, then open the request and click Pay the partner back.",
          "If you agree other dates, click Change the dates. What is already paid stays as it is.",
        ],
      },
      { title: "See what it costs", steps: ["Cost and limits shows how much of each partner's limit is used, what falls due, and the fees as a yearly rate, so you can compare partners with a bank loan."] },
      {
        title: "Settle it: with recourse",
        who: "Finance Manager",
        steps: [
          "The partner collects: click Customers paid the partner and enter what each customer paid. It pays back the advance first; enter the last fee and what the partner paid on to you.",
          "You collect: record the customer's receipt as always, then click Pay the partner back.",
          "A customer doesn't pay: click Pay the partner back and tick the invoice under Buy back. You collect it again.",
        ],
      },
      {
        title: "Settle it: without recourse",
        who: "Finance Manager",
        steps: [
          "Click Partner paid the rest when the partner pays what it kept back.",
          "A customer paid you by mistake: click Customer paid us, then Pay the partner back.",
          "The partner gives an invoice back because the customer disputes it: click Partner returned an invoice.",
          "When nothing is owed either way, click Close.",
        ],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Being prepared; can be changed." },
      { name: "Sent", meaning: "Given to the partner; waiting for its answer." },
      { name: "Funded", meaning: "The partner paid the advance." },
      { name: "Settled", meaning: "Nothing is owed either way any more." },
      { name: "Declined", meaning: "The partner said no; the invoices are free again." },
      { name: "Cancelled", meaning: "Given up before it was funded." },
    ],
    rules: [
      "Only issued invoices that aren't overdue can be chosen, each in one request at a time and not while it is in a payment plan. A request is in one currency.",
      "With recourse the advance is a loan (2170 Owed to finance partners) and the invoices stay in receivables. Without recourse they leave receivables, and what the partner still has to pay is in 1580 Due from finance partners. Fees go to 5650.",
      "While the partner collects a funded invoice, no reminders, late fees or payment links are sent for it, and its PDF says whom to pay. Make the PDF again after funding.",
      "An invoice in an open request can't be cancelled. Tell the partner before you issue a credit note for one.",
      "Undo last step takes back the last step with its entries and receipts. A returned invoice can't be undone.",
      "The fee is booked without VAT or GST. Ask your accountant about the tax on it, and whether a sale without recourse may leave receivables.",
      "MyTrade sends nothing to the partner, and doesn't register an assignment of invoices where the law asks for it.",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/creditScore", label: "Customer Credit", why: "How well the customers pay." },
      { route: "/cashFlowForecast", label: "Cash Flow Forecast" },
    ],
  },

  /* ================= Accounting ================= */
  {
    id: "journal-entries",
    route: "/journalEntries",
    module: "Invoice",
    title: "Journal Entries",
    summary: "Every posting in the books. Invoices, receipts, bills, payments and stock post their own entries; add manual entries for anything else.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Add a manual entry",
        steps: [
          "Click New journal entry.",
          "Enter the Date, Source and Description.",
          "Add the lines: the Account, a Debit or a Credit, a Narration and a Cost centre where useful (Add line for more).",
          "Save once debits equal credits.",
        ],
      },
      {
        title: "Check a manual entry before it is posted",
        steps: [
          "An administrator switches on Journal review under Company → Smart checks.",
          "Click Post entry as usual: if anything is unusual against your hand-made entries of the last year, Before you post lists it first.",
          "It flags an account documents post (correct the invoice or receipt instead), an account never used by hand, a round or very large sum, a day your company doesn't post on, an old or future date, no description, a copy of a recent entry, and one account on both sides.",
          "Change the entry and post, or click Post anyway. Fixed rules; nothing is sent to an AI.",
        ],
      },
      {
        title: "Accrue a cost that reverses itself",
        steps: [
          "In the entry, set Reverse on (e.g. the 1st of next month).",
          "On that date its reversal is posted (checked every hour), so the real bill booked later isn't counted twice.",
        ],
      },
      {
        title: "Post the same entry every period",
        steps: [
          "Open the Recurring journals tab and click New recurring journal.",
          "Enter the Name, Every (monthly, quarterly, half-yearly or yearly), the First entry on date and, if it ends, the Last entry by date.",
          "Add the lines as on a journal entry; tick Reverse each entry the next day for an accrual.",
          "Each entry is posted on its date (checked every hour); Post due entries now does it at once. Pause, Resume, Edit or Delete it from the list.",
        ],
      },
      {
        title: "Spread a prepaid cost, an accrual or income received in advance",
        steps: [
          "Open the Spread schedules tab and click New spread schedule.",
          "Enter the Name, the Amount to spread, Over how many months and the First month on date.",
          "Choose the account debited and the one credited each month: a year's rent paid upfront is rent expense ← prepaid rent; a bonus built up monthly is bonus expense → accrued bonus; a contract billed upfront is deferred income → revenue.",
          "One entry a month is posted on its date (checked every hour), the last one taking the rounding. Post the rest now ends it early with what's left in one entry.",
        ],
      },
      {
        title: "Mark an entry one-off",
        steps: [
          "Tick One-off item on the entry, or click the flag in the list, or Mark as one-off on an entry you opened: also one posted from a document (an asset sold) or in a closed month, as no amount changes.",
          "One-off items shows only those. Financial Statements shows the profit with and without them.",
        ],
      },
    ],
    rules: [
      "An entry needs at least one debit and one credit line, and its debits and credits must be equal.",
      "Entries posted automatically from a document can't be edited or deleted: correct or cancel the document instead.",
      "An entry matched in a bank reconciliation must be unmatched before it changes.",
      "Nothing can be posted, changed or deleted on or before the lock date.",
      "Once the company has branches, a manual entry belongs to one Branch (all its lines): the one chosen, else your default branch. Entries from documents take the document's branch; stock takes its warehouse's.",
      "Once an entry has reversed itself, it and its reversal stand together: it can't be edited or deleted, so post a new entry to correct it. Until then it can change, and the reversal copies it as it is on the day.",
      "A recurring journal catches up the periods it missed (up to 12 at a time) and moves on; its entries are ordinary manual entries in its branch. If one can't be posted (a closed period, an account switched off), the reason shows on the template and it is tried again every hour. Resuming a paused one skips the periods that passed.",
      "One-off: only an entry with an income or expense line can be one-off. Its reversal is marked with it, so a reversed one-off item leaves nothing. An entry of a bill or an expense entry marks the document itself, and a corrected posting keeps the mark.",
      "A spread schedule's months add up to its amount exactly: each is the amount ÷ months, the last takes the rest. Once a month is posted only its name and description can change; resuming a paused schedule catches up the months passed, since the amount is owed. Deleting it keeps the entries posted; what's left stays in its account.",
    ],
    related: [
      { route: "/generalLedger", label: "General Ledger" },
      { route: "/generalAccounts", label: "Chart of Accounts" },
    ],
  },
  {
    id: "general-ledger",
    route: "/generalLedger",
    module: "Invoice",
    title: "General Ledger",
    summary: "One account's postings in a period, with the opening balance, every debit and credit and the closing balance.",
    who: FINANCE_WHO,
    tasks: [
      { title: "Read an account", steps: ["Choose the Account and the From / To dates.", "Each posting shows its entry and running balance. Clicking an account on Chart of Accounts opens it here."] },
    ],
    rules: ["Postings come from journal entries; the totals check that debits equal credits."],
    related: [
      { route: "/journalEntries", label: "Journal Entries" },
      { route: "/financialStatements", label: "Financial Statements" },
    ],
  },
  {
    id: "financial-statements",
    route: "/financialStatements",
    module: "Invoice",
    title: "Financial Statements",
    summary: "Profit & loss, its trend period by period, balance sheet and trial balance from the ledger, for any period and cost centre.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Read the statements",
        steps: [
          "Choose Profit & loss, Balance sheet or Trial balance.",
          "Choose the Period: days (today, yesterday, last 7 or 30 days), weeks and fortnights, months, quarters, this or last financial year, or Custom dates.",
          "For a part of the business, choose the Cost centre.",
          "For one branch, choose it instead of All branches (No branch: entries made before branches, and company-wide ones).",
          "For a week's or a fortnight's profit, tick Spread monthly costs by day: rent, salaries and depreciation then count their share of the month.",
          "Click PDF to print it (needs the export right).",
        ],
      },
      {
        title: "Compare the profit with another period or the budget",
        steps: [
          "On Profit & loss, choose Compare with: Previous period, Same period last year, Same Hijri dates last year (companies that show Hijri dates), Budget, or Other dates you pick.",
          "Each account, total and card then shows the compared amount, the difference and the change in percent: green is good news (more income, less cost), red isn't.",
          "PDF prints the same columns.",
        ],
      },
      {
        title: "See the profit week by week or month by month",
        steps: [
          "Open Profit trend. Choose the Columns (days, weeks, fortnights, months or quarters) and the period: the last 14 days, 13 weeks, 13 fortnights, 12 months or 8 quarters, or any other dates.",
          "The charts show revenue, gross and net profit, and the margins. The table has every account per column, with the gross and net margin %; clear Show accounts for the totals only.",
          "Click a column's name for its profit and loss, an account for its ledger. Excel carries every account; PDF and Print hold up to 13 columns, more are printed as one row per period.",
        ],
      },
      {
        title: "See expenses by category, and the profit without one-off items",
        steps: [
          "Tick Expenses by category: the expense accounts are gathered under Rent and premises, Salaries and staff and the rest, each with its total.",
          "Where entries, bills or expenses are marked one-off, the profit and loss ends with Of which one-off items and Net profit without one-off items. Tick Without one-off items to leave them out of every figure, compared columns and the trend too.",
        ],
      },
    ],
    rules: [
      "Profit trend: each column is the profit and loss of its own dates, for the same cost centre, branch and spreading of monthly costs. A column marked so far runs to today, and its point on the chart is hollow; part means the chosen dates cut it. Weeks start on the company's first day of the week, quarters follow its financial year, fortnights are those of This fortnight. At most 62 columns.",
      "For days, weeks and fortnights tick Spread monthly costs by day: otherwise the column rent or salaries were posted in carries the whole month's.",
      "Periods of now end today: this week, this month, this quarter and this year are so far. Weeks start on the company's first day of the week, quarters and years follow its financial year. This fortnight is last week and this one so far; Last fortnight the two weeks before them.",
      "Previous period is the same part of the one before: 1–12 November with 1–12 October, this quarter so far with as much of the last one, a week with the week before, any other dates with as many days just before. Same period last year takes the same dates; weeks and fortnights keep their weekdays (52 weeks back). To compare Ramadan with last Ramadan, use Same Hijri dates last year.",
      "Compared with the budget, each month counts its share of days, and months no budget covers are named above the statement. The whole company compares with the company's budget, a cost centre with its own; there is none for one branch. It needs access to Budgets.",
      "Change % shows — where there was nothing, or a loss, to measure it by.",
      "Profit to date is income less expenses since the last year-end close, which moves them to retained earnings.",
      "One-off items are taken out of the accounts they were posted to; spread by day, their share is spread too, and a month not over is estimated from last month without last month's one-off items. Budgets have none.",
      "Accounts without a statement type are listed separately: give them a type on Chart of Accounts.",
      "A branch's statements read its own entries: invoices, bills, receipts, payments, expenses and journals in that branch, and stock moved in its warehouses. An invoice from a dispatch takes the branch of the warehouse the goods left from, and a bill from a goods receipt the receiving warehouse's, so sales and their cost land in the same branch. Stock transferred to another branch's warehouse moves its value through Inter-branch balances (1590): what the receiving branch owes the sending one, which nets to zero for the company. Each entry stays in one branch, so a branch's balance sheet balances. Opening balances typed on accounts, payroll and depreciation are under No branch for now.",
      "Spread monthly costs by day: an account spread counts each month's amount × the period's days in that month ÷ the month's days, wherever in the month it was posted. Which accounts: Chart of Accounts → an expense account → On a short-period P&L (Automatic spreads salaries, employer contributions, gratuity and depreciation; Spread by day for rent and other monthly costs; As posted). A month not over with nothing posted yet uses last month's amount, tagged as an estimate. Other accounts count as posted, and a whole month comes out the same either way.",
    ],
    related: [
      { route: "/generalLedger", label: "General Ledger" },
      { route: "/costCentres", label: "Cost Centres" },
      { route: "/budgets", label: "Budgets" },
    ],
    flows: ["month-end"],
  },
  {
    id: "corporate-tax",
    route: "/corporateTax",
    module: "Invoice",
    title: "Corporate Tax (UAE)",
    summary: "The UAE Corporate Tax return of each tax period, worked out from the books: taxable income, what isn't deducted, losses, credits and the tax payable.",
    who: [
      { role: "Finance Manager", can: "Everything: how accounts are treated, the settings, adjustments, and marking a return as filed (finance administrator right)." },
      { role: "Finance staff", can: "Read the returns. Excel, PDF and Print need the export right. The Tax group tab needs the finance approval right, in the parent company." },
    ],
    tasks: [
      {
        title: "Set it up once",
        steps: [
          "Settings: the Corporate Tax registration number, the first day of the first tax period, whether the realisation basis was elected, and losses and interest brought forward from before the first return here.",
          "Account treatment: say which accounts are entertainment, fines, donations, dividends, interest and so on. Accounts whose name looks like one are marked To be checked: confirm the guess or choose Ordinary. Depreciation is known by itself.",
          "Registered in a free zone? Tick it in Settings, and say under Account treatment where each income account belongs: qualifying, not qualifying, a place of business outside the free zones, property, intellectual property. Costs are shared unless you say whose they are.",
        ],
      },
      {
        title: "A company in a free zone",
        steps: [
          "Open the return: the Free zone card says whether the company is a Qualifying Free Zone Person in the period and why. Answer the three conditions nobody can read from the books: substance, prices with related parties, audited statements.",
          "Place any income that has no place yet. Where an account holds more than one kind, click Move a part; also for goods or services the zone and a place of business give each other, at the price between independent companies.",
          "Shared costs are split by revenue. Click the pencil beside one to give it a fairer key, such as headcount, and write what it rests on.",
          "Read the table: qualifying income at 0%, each other part at 9%. Or elect the usual rates, from this period or the next, for five periods.",
        ],
      },
      {
        title: "Work out a period",
        steps: [
          "On Returns, click New return and check the tax period's first and last day: usually the financial year.",
          "Read the calculation from the profit in the books to the tax payable; each line names the article of the law. Click an account to see its ledger.",
          "Add an adjustment for a part of an account (a fine inside office costs) or for what the books don't hold (an owner's pay above market value). The kind says whether it adds, deducts, or is only read by the limit on interest.",
          "Under Chosen for this period: Small Business Relief, audit adjustments not posted, foreign income and the tax paid on it, withholding tax and other credits.",
        ],
      },
      {
        title: "Companies taxed as one group",
        steps: [
          "In the parent company, open Tax group. Tick the companies it owns at least 95% of, choose the first day of the group's first tax period, and answer the conditions the books can't show.",
          "A company that joins later is in the group from the first day of one of its tax periods.",
          "Read what the group pays for a period, and next to it what each company would pay alone. Work through the notes: accounts to be checked, returns with other dates, sales the two books don't agree on.",
          "The group needs the Federal Tax Authority's approval: apply in EmaraTax before the first period ends.",
          "A company that is sold, or doesn't meet the conditions any more: click Change the group and choose the tax period it is out from. It takes the losses it brought in with it.",
        ],
      },
      {
        title: "The tax group's return",
        steps: [
          "On Tax group, choose the period and click Start the return.",
          "Add what only the group deducts or adds. Goods one company sold another that are still in stock: enter their cost at the buyer and the seller's margin. The profit is deducted now and comes back by itself in the next period.",
          "Under Chosen for this period: Small Business Relief for the whole group, whose losses from before go first, and credits that aren't on a company's own return.",
          "What concerns one company, such as a fine, goes on that company's own return for the same period. The group reads it there; that return itself isn't filed.",
          "File and pay in EmaraTax as the parent, then click Mark as filed. The return is kept as it was filed, and its losses pass on to the next period.",
        ],
      },
      {
        title: "The group's tax in the books",
        steps: [
          "On Tax group, with the return started, click Post the tax under In the books: the parent owes the whole tax. Record the payment there too.",
          "Read What each company carries. It is divided by each company's part of the income; click Divide it otherwise for what each would pay alone, the parent alone, or amounts you agreed.",
          "Click Post the shares: each company gets its share as Corporate Tax and owes it to the parent, in both books at once. If the tax or the way to divide it changes, post again: only the difference is posted.",
          "When a company pays the parent, enter it under Consolidated Statements, Journals, as Pays what it owes.",
          "Take a wrong share back with a reason. Take the shares back before the group's tax.",
        ],
      },
      {
        title: "For the group's auditor, and large groups",
        steps: [
          "On Tax group, choose the period and click Excel under Aggregated figures for the auditor. The first sheet says how the figures are made and what to complete by hand.",
          "Open Top-up tax for large multinational groups to see how near the whole group is to EUR 750 million of revenue. Enter the euro rate and any year that isn't in the books.",
        ],
      },
      {        title: "File it",
        steps: [
          "When the Return review smart check is on, read Before you file: amounts that seem adjusted twice, accounts on the wrong side, fines or entertaining inside ordinary costs, treatments and adjustments that differ from the last return, and accounts far from the year before. Open a line for its entries.",
          "Explain with AI, below the findings when AI is set up, says what they mean together and what to look at first. Each click is one AI use. Customer and vendor names, document numbers and the text of entries aren't sent, nothing is saved, and it may be wrong.",
          "Have the accountant or tax agent check it, then file the return and pay in EmaraTax by the date shown: nine months after the period.",
          "Click Mark as filed with the date and reference. The return is then kept as it was filed; if the books change later, it says by how much.",
          "Open again, with a reason, brings the last filed return back to a draft, e.g. for a voluntary disclosure.",
        ],
      },
      {
        title: "Post the tax and pay it",
        steps: [
          "On the return, under In the books, click Post the tax: the tax becomes an expense of the period and is owed (Corporate Tax payable). On a draft it is a provision; when the tax changes, Post the difference.",
          "Pay in EmaraTax, then click Record a payment: the date, the amount, the bank account and the reference. A part can be paid first.",
          "A wrong entry is taken back with a reason: it is reversed on its own date. Take a payment back before its tax.",
          "Reminders come 60, 30, 7 and 0 days before the due date: when a period has no return yet, when its return isn't filed, and when a filed return isn't paid. What is owed is in the Cash Flow Forecast.",
        ],
      },
    ],
    rules: [
      "Rates: 0% on the first AED 375,000 of taxable income, 9% above it. Amounts are in AED: books in another currency can't have a return here.",
      "Small Business Relief: revenue of at most AED 3,000,000 in this and every earlier tax period, periods ending by 31 December 2029, not for groups that file a Country-by-Country Report. No loss or interest of such a period is carried forward; older ones are kept. Revenue is the gross income, with an asset's sale: enter the statements' revenue where the books differ.",
      "Losses are carried forward without end and must be used, up to 75% of a period's income. They are lost if over half of the company changes hands and the business changes too.",
      "Net interest is deducted up to the higher of AED 12,000,000 (for twelve months) and 30% of adjusted EBITDA. The rest can be deducted in the ten periods after, this period's interest first, then the oldest.",
      "Entertaining customers, suppliers or owners is deducted by half; entertaining staff in full. Fines, donations not to a qualifying charity, owners' drawings, Corporate Tax itself and costs of exempt income aren't deducted.",
      "The posted tax lowers the profit in the books; the return adds it back by itself, so posting it changes neither the taxable income nor a filed return. Only an account for Corporate Tax alone takes it: the default 5900, or the one chosen under Posting Accounts.",
      "Returns are filed in the order of their periods, because losses and interest pass from one to the next. The tax is the whole company's: people limited to some branches can't open this page.",
      "A Qualifying Free Zone Person pays 0% on its qualifying income and 9% on the rest from the first dirham, with no AED 375,000 band and no Small Business Relief. Income that isn't qualifying is taxed at 0% too while it stays within the de minimis limit: the lower of 5% of the revenue and AED 5,000,000.",
      "If a condition isn't met, or the company elects the usual rates, they apply to all its income in that period and the four after it.",
      "The limit on interest and the losses look at the part at 9% alone. A loss on qualifying income is lost. Income from intellectual property and the rest keep their losses apart; the share of intellectual property that qualifies isn't worked out here: move it.",
      "The figures follow Federal Decree-Law 47 of 2022 and its decisions for the company's accountant or tax agent to check; they aren't tax advice. The top-up tax on large multinationals is only a first look: its return isn't made here.",
      "The law doesn't say how the companies divide a group's tax: agree on it in writing. Their shares change neither the group's tax nor who owes it to the Federal Tax Authority: all members answer for it together.",
      "The aggregated figures leave out Corporate Tax, and what the companies owe and sold each other. Unlike the consolidated statements, shares held in members and their capital stay in, and entries made on the consolidation aren't used. The statements themselves must be audited.",
      "A tax group is one taxpayer: one band of AED 375,000 at 0%, one limit on interest and one Small Business Relief test on its revenue without sales between its companies. Losses and interest a company had before it joined are used only against its own part of the income, before the group's losses; all losses together up to 75%.",
      "Interest a company brought in goes first, before this period's and the group's own from earlier. Each company can use it up to the higher of 30% of its own EBITDA and AED 12,000,000, never more than its part of the income. The parent's from before the group counts the same way; its losses are the group's.",
      "What a group lost before a company joined isn't used against that company's income: at most 75% of what is left after the losses brought in, less the part of the companies that joined since. The rest is carried forward.",
      "Tax paid abroad counts up to the Corporate Tax on that income: its share of the taxable income, so the AED 375,000 at 0% counts for it too. What is over can't be used later. With income from several countries each has its own limit: leave out what is over it.",
      "While a company is in a tax group, its own return for that period can't be marked as filed or posted, and it gets no reminders for it: the parent gets them, 60, 30, 7 and 0 days before the group's return is due.",
      "Once a return of the group is filed, the companies of that period and the group's first day can't change. Open the return again first.",
    ],
    related: [
      { route: "/financialStatements", label: "Financial Statements" },
      { route: "/generalAccounts", label: "Chart of Accounts" },
      { route: "/vatReturn", label: "VAT Return" },
    ],
    flows: ["month-end"],
  },
  {
    id: "fixed-assets",
    route: "/fixedAssets",
    module: "Invoice",
    title: "Fixed Assets",
    summary: "The asset register: what each asset cost, its depreciation month by month and its book value, until it is sold or scrapped.",
    who: [
      { role: "Finance Manager", can: "Everything, including running depreciation and disposing of assets (finance administrator right)." },
      { role: "Finance Executive", can: "Add and edit assets." },
    ],
    tasks: [
      {
        title: "Add an asset",
        steps: [
          "Click New asset.",
          "Enter the Name, Category (e.g. Vehicles) and Cost centre; say How it was acquired: on a bill entered here (Bill no.) or owned before go-live (with its Depreciation before go-live).",
          "Enter the Acquisition date, Cost, Salvage value, Depreciate from, Useful life (months from then) and the Method (Straight line, or Reducing balance with its Yearly rate). Save.",
        ],
      },
      {
        title: "Add an asset from its bill",
        steps: [
          "Switch on Asset from a bill under Company → Smart checks (a company administrator does this).",
          "Open Bills that look like assets and click Fill in the form next to a bill. Check the life, the salvage value and the method, then save.",
          "Not an asset hides a bill on this device only.",
        ],
      },
      { title: "Depreciate", who: "Finance Manager", steps: ["Under Run depreciation, choose Up to (the month) and click Post. Run it at each month's end."] },
      { title: "Sell or scrap it", who: "Finance Manager", steps: ["Open the asset and click Dispose: the Date, the Proceeds (empty if scrapped) and Deposit to."] },
    ],
    statuses: [
      { name: "Active", meaning: "In use and depreciating." },
      { name: "Disposed", meaning: "Sold or scrapped." },
    ],
    rules: [
      "Posted depreciation months can't be undone.",
      "Once depreciation is posted, only the name, category, cost centre and notes can change.",
      "The month of disposal isn't depreciated; months before it must be posted first. VAT on a sale is not included: invoice it separately if it applies.",
    ],
    related: [
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
      { route: "/journalEntries", label: "Journal Entries" },
    ],
    flows: ["month-end"],
  },
  {
    id: "finance-month-close",
    route: "/monthClose",
    module: "Invoice",
    title: "Month Close",
    summary: "The month-end close as a checklist: each step is checked against the books, with what is left and the page that fixes it. Tick what only you can confirm, then sign the month off: it is locked, and who closed it is kept.",
    who: [
      { role: "Finance Manager", can: "See the checklist (approver right) and lock the books (finance administrator right)." },
      { role: "Finance Executive", can: "Not this page; they do the steps on their own pages." },
    ],
    tasks: [
      {
        title: "Close a month",
        steps: [
          "Open Month Close: it shows the last month that has ended. Choose another at the top of the page.",
          "Work down the list. A step marked To do shows what is left (click Show); Go to opens the page that fixes it. Click To do or To confirm above the list to see only those.",
          "Click Check again after fixing something.",
          "File the VAT return ticks itself once the return is marked as filed on Government Filings (in India GSTR-1 and GSTR-3B both). Until then it is marked You confirm: if you don't use that page, click Mark as done, add a note if you like (e.g. filed on 20 Dec) and Confirm.",
          "A step marked Look at it can be marked as done the same way once you have looked. Undo takes the tick back. A To do step can't be ticked: fix it on its page.",
        ],
      },
      {
        title: "Sign the month off",
        who: "Finance Manager",
        steps: [
          "In Sign off the month, beside the steps (on a phone below them), click Sign off and lock up to (the month's end), add a note if you like, and click Close the month. While steps are still to do it says how many; Close anyway closes it.",
          "The books are locked up to that day, and the page shows who closed it, when, and what was still to do then. Months closed lists the last ones.",
          "Nothing dated up to that day can then be posted, changed or removed. To open it again, use Lock the books on Posting Accounts with a reason; then sign it off again once it is right.",
        ],
      },
      {
        title: "Write the notes on the figures",
        who: "Finance Manager",
        steps: [
          "Under the checklist, Notes on the figures says what moved in the profit and loss and the balance sheet. Type it yourself, or click Write with AI once the month has ended.",
          "Say what happened if you know it, for example: moved to the new warehouse on 10 November. Choose English or العربية and click Write the notes. It compares the month with the one before, and with the budget if one covers it.",
          "Read and correct it. Numbers that aren't in the books' figures are listed: check them. The AI doesn't know why an account moved unless the books or you say so; open points are under To look into. Do the closing steps first if you can: figures may still change.",
          "Click Save notes. Nothing is kept until then, and once the month is signed off they can only be read. Each writing is one AI use.",
        ],
      },
      {
        title: "Let steady costs be accrued by themselves",
        who: "Finance Manager",
        steps: [
          "Click Month-end accruals. Choose Try, enter the Largest accrual the rule may post, check the Account credited (your accrued expenses account) and Save.",
          "Some days after the month ends (3 unless you change it), look at the list: Would post shows what it would have accrued, Left to a person shows the rest with the reason. For example, rent of 20,000 paid in each of the last six months with no bill this month.",
          "Once you agree with it, choose On. From then on the accrual is posted on the month's last day and reverses itself on the first of the next month.",
          "Open To look at now and then, check the entries picked there and click Looked at. Click an entry's number to open it in Journal Entries.",
        ],
      },
      {
        title: "Follow the accruals the rule posted",
        who: "Finance Manager",
        steps: [
          "Accruals by the rule, under the checklist, lists what was posted for the month: the accrued amount, the real bill or expense once it is in, and the difference.",
          "A bill dated in the accrued month that comes in later takes its accrual back within a few minutes, by itself. For example, 20,000 rent accrued for November and a bill of 20,500 dated 28 November: the accrual goes and November has 20,500.",
          "A bill dated in the next month needs nothing: the accrual's reversal on the first offsets it. It shows as Next one.",
          "Don't agree with an accrual? Click Take back. The month then has no cost for it until its bill comes in.",
        ],
      },
      {
        title: "The reminder",
        steps: [
          "From the 5th of a month, if last month had entries in the books and isn't locked, finance administrators get one reminder in the bell. It opens the checklist for that month and goes away once the month is locked.",
        ],
      },
    ],
    fields: [
      { name: "Close the tills", meaning: "Till shifts opened up to the month's end still open, or closed with a cash difference that didn't reach the books." },
      { name: "Bill the goods received", meaning: "Goods receipts up to the month's end that no bill covers yet: enter the bills. Their cost is in the books since they were received, so don't accrue it: it would count twice." },
      { name: "Get received goods into stock", meaning: "Goods receipts whose goods didn't reach stock (Retry posting to Inventory), or are still waiting." },
      { name: "Invoice the goods dispatched", meaning: "Confirmed dispatches up to the month's end that no issued invoice bills (a draft invoice still counts)." },
      { name: "Put payroll in the books", meaning: "The month's payroll runs: approved, in the books and the salary payment recorded." },
      { name: "Reconcile the bank", meaning: "Every active bank account (not cash) has its statement imported to the month's end, every line matched or posted, and no difference with the books." },
      { name: "Clear the cheques", meaning: "Cheques dated up to the month's end still in hand, deposited but not cleared, or issued and not paid." },
      { name: "Depreciate", meaning: "Depreciation not posted yet up to the month." },
      { name: "Approve commission", meaning: "The month's commission statements not approved yet." },
      { name: "Revalue foreign currency", meaning: "Open foreign-currency invoices and bills not revalued at the month's end; a missing exchange rate is shown." },
      { name: "Run recurring journals", meaning: "Active recurring journals whose entry for the month isn't made." },
      { name: "Check the trial balance", meaning: "The month's debits and credits agree." },
    ],
    statuses: [
      { name: "Done", meaning: "Nothing left." },
      { name: "To do", meaning: "Something must be done before the month is right." },
      { name: "Look at it", meaning: "Worth a look (e.g. a statement imported only part of the month, or a check that couldn't run); doesn't hold up the close." },
      { name: "Issue the draft invoices", meaning: "Drafts dated up to the month's end that come from no dispatch, such as service and recurring invoices. They aren't in the books until they are issued." },
      { name: "You confirm", meaning: "Only a person can say, like the VAT return being filed when it isn't marked as filed." },
      { name: "Not needed", meaning: "The company has nothing of that kind (no fixed assets, no cheques…)." },
      { name: "Last step", meaning: "Locking the books. Signing the month off does it." },
    ],
    rules: [
      "The page only reads the books; each step is done on its own page. Only the Month-end accruals rule posts, when it is On.",
      "A month can be locked only once it has ended.",
      "Month-end accruals takes a cost that came in at least 5 of the 6 months before, the last one included, each within 10% of the usual amount (you can set 0 to 25%). It leaves a cost to a person when a bill, an expense or a journal entry of the month may hold it already, when its expense account isn't known, when the vendor isn't active, or when the month is locked.",
      "The rule starts with the month it was switched on in; months that had ended before are never touched. Each cost is taken once a month.",
      "Taking an accrual back posts a counter entry on the month's last day and one on the first of the next month, so neither month has it any more. The entries stay to be seen in Journal Entries.",
      "The rule looks for late bills every few minutes, for 13 months, also after it was switched off. It counts a vendor's bills that aren't for goods received and aren't one-off, and expenses on the same account. When what came in differs from the accrual by more than the percentage you allow, it is put under To look at: it may be only part of the cost.",
      "Once the month is locked nothing is taken back. If its bill is already in, the list says that the cost is there twice: open the month in Posting Accounts, and lock it again afterwards.",
      "Once a month, people who may approve in finance get one bell item that says how many accruals the rule posted and how many it left to a person.",
      "Goods received and not billed are never accrued: their cost is in the books since they were received.",
      "Switching the rule needs the right to approve in finance and to make journal entries. It uses the right of whoever last switched it: if that person may no longer approve, it switches itself off and the people who may are told.",
    ],
    related: [
      { route: "/postingAccounts", label: "Posting Accounts", why: "Lock the books, revalue foreign currency." },
      { route: "/financialStatements", label: "Financial Statements" },
      { route: "/bankAccounts", label: "Bank & Cash" },
    ],
    flows: ["month-end"],
  },
  {
    id: "government-filings",
    route: "/government-filings",
    module: "Invoice",
    title: "Government filings",
    summary: "Every return and payroll filing the company's country asks for, with its period, due day, what to file and on which portal, and the figures or file to use. File it on the portal, then mark it filed here with the portal's reference and what was paid. The connections (e-invoicing, and salary files to the WPS agent) and what is waiting there show too.",
    who: [
      { role: "Finance Manager / Executive", can: "See the tax filings (view right) and mark them filed (approver right)." },
      { role: "HR Manager", can: "See and mark the payroll filings: WPS, GOSI, Mudad, PF, ESI and 24Q (HR approver right)." },
      { role: "Finance or HR administrator", can: "Choose the filings the company makes and the monthly ones' due day, each for their own area." },
    ],
    tasks: [
      {
        title: "File a return",
        steps: [
          "Open Government filings. To file lists what is late, due soon and still to file; Filed and All show the rest. The last 12 months and the next 2 are shown.",
          "Click a filing. It says what to file, and opens the portal and the page with the figures or file (VAT Return, GST Returns, Gulf Pay Files…).",
          "For a VAT return the boxes are worked out from the books; the copy button next to each amount copies it to paste into the portal.",
          "File it on the portal and pay. Then enter the day it was filed and the portal's reference, if you like what was paid and the payment reference, and click Mark filed.",
          "Marked by mistake? Open it again, and say why.",
        ],
      },
      {
        title: "Choose the filings",
        who: "Finance or HR administrator",
        steps: [
          "Click Choose filings. The filings of the company's country are ticked to start with.",
          "Tick or untick filings. A branch in another country can add that country's filings.",
          "For monthly filings like WPS or Mudad, set the due day to your pay day if it is earlier.",
          "Untick the reminders to stop them, and click Save.",
        ],
      },
      {
        title: "The reminders",
        steps: [
          "Whoever marks the filing (finance approvers for tax, HR approvers for payroll) gets a reminder in the bell 7 and 2 days before the due day, on the day and once it is late. It opens the filing and goes away once it is marked filed.",
        ],
      },
      {
        title: "Keep a notice from the tax authority",
        who: "Finance approver",
        steps: [
          "Under Notices from the tax authority, click Read a notice. Upload the notice (PDF or photo) or paste the letter or email, and click Read with AI. Or fill it in by hand.",
          "Check every field against the notice: who sent it, its number and date, the tax and period, the day to reply by, the amounts and what it asks for. When it gives days instead of a date, the reply day is counted from the notice's date.",
          "Read the checks: whether it is addressed to the company's tax number, how many days are left, whether the amounts add up, and whether the company's filings for that period are marked filed. Each thing it asks for links to the page that has it (Sales Register, Purchase Register, Cash & Bank Book…).",
          "Click Save the notice. If you change a field, click Check again first. A notice already kept, or one whose reply day is before its date, can't be saved.",
          "Once replied, open it and Mark replied with the day and the reference. When it is settled, Close it with what came of it and what was paid. The authority gave more time? Change the reply day.",
        ],
      },
    ],
    fields: [
      { name: "Due", meaning: "The last day to file (and pay) as the rules were understood in December 2026; check them with your tax adviser." },
      { name: "Portal reference", meaning: "The acknowledgement, ARN or receipt number the portal gives." },
      { name: "Amount paid", meaning: "What was paid with it; for a VAT return the net VAT is filled in to start with." },
      { name: "Connections", meaning: "ZATCA, UAE e-invoicing, India IRN and e-way bills for finance, WPS salary files for HR approvers: connected or not, what is waiting, and what was refused." },
    ],
    statuses: [
      { name: "Late", meaning: "The due day has passed and it isn't marked filed." },
      { name: "Due soon", meaning: "Due within 7 days." },
      { name: "To file", meaning: "The period is over; it is due later." },
      { name: "Period running", meaning: "The period hasn't ended yet." },
      { name: "Filed", meaning: "Marked filed here, or on its own page (Corporate Tax, TDS and TCS returns)." },
    ],
    rules: [
      "Nothing is sent to a government portal from this page: you file there and keep the record here.",
      "Salaries through WPS is marked filed by itself once the WPS agent has accepted every payroll run sent to it from Gulf Pay Files. What a person marked is never changed. In Qatar, mark it yourself once the bank has paid.",
      "Corporate Tax and the TDS / TCS returns are marked filed on their own pages; they show as filed here.",
      "The day it was filed can't be in the future, or before its period starts.",
      "A tax notice read with AI is only sent to Anthropic to be read, and the file isn't kept. Only companies that turned AI on can read notices, within their plan's AI allowance. Finance approvers get a reminder in the bell 7 and 2 days before its reply day, on the day and once it is late, until it is marked replied.",
    ],
    related: [
      { route: "/vatReturn", label: "VAT Return", why: "The VAT boxes and their documents." },
      { route: "/gulfPayFiles", label: "Gulf Pay Files", why: "WPS SIF, Mudad workbook, GOSI contributions." },
      { route: "/reports/gst-returns", label: "GST Returns", why: "GSTR-1 JSON and GSTR-3B figures." },
      { route: "/monthClose", label: "Month Close" },
    ],
    flows: ["month-end"],
  },
  {
    id: "management-pack",
    route: "/managementPack",
    module: "Invoice",
    title: "Management Pack",
    summary: "An ended month for the owners and directors, usually on two pages: key figures against last month, last year and the budget, twelve-month charts, commentary, cash, the largest expenses, customers and products. Print it in English or Arabic.",
    who: [
      { role: "Finance Manager", can: "See the pack, write its commentary and print it (approver right; printing needs the export right)." },
      { role: "Finance Executive", can: "Not this page." },
    ],
    tasks: [
      {
        title: "Make and print the pack",
        steps: [
          "Open Management Pack: it shows the last month that has ended. Choose another under Month.",
          "Read the yellow box, if there is one: closing steps still to do mean the figures may change. Best close the month first (Month Close).",
          "Choose English or العربية under Print in. The whole pack prints in that language, whatever language your screen is in.",
          "Write the commentary (below) and save it. The pack also prints without one.",
          "Click Print, or PDF to save it as a file.",
        ],
      },
      {
        title: "Write the commentary",
        steps: [
          "Type it yourself, or click Use the Month Close notes to start from what was written at the close.",
          "Or click Write with AI. If you like, say what happened in the month, for example a new warehouse, then click Write the commentary.",
          "Read it and correct it. A yellow line lists numbers that aren't in the books' figures: check those first.",
          "Click Save commentary. While it isn't saved, the pack can't be printed in that language.",
          "For the second language, switch under Print in and click Write with AI: Say the same as the saved commentary keeps both languages alike.",
        ],
      },
    ],
    fields: [
      { name: "Revenue", meaning: "All income in the month's profit and loss, other income included." },
      { name: "Gross margin", meaning: "Gross profit as a percentage of revenue. Its change is in points: from 34.0% to 35.5% is +1.5 points." },
      { name: "Year to date", meaning: "From the first month of the financial year (Company Settings) to the end of this month." },
      { name: "Budget", meaning: "Shown when a budget covers the month." },
      { name: "Money at the end of the month", meaning: "Cash and bank, what customers owe, stock and what you owe vendors, from the balance sheet." },
      { name: "Overdue", meaning: "Unpaid past the due date as of today, not at the month's end: which invoices were unpaid then isn't kept." },
    ],
    rules: [
      "Every figure comes from the books when the page opens; only the commentary is saved. A later posting in the month changes the pack.",
      "Each language has its own commentary. Clear the text and save to remove it.",
      "A dash means there is nothing to compare with.",
      "A part that can't be read is left out, and the pack names it.",
      "The AI gets the month's totals, account names and closing steps; never the names of customers, products or vendors. Each use counts towards your plan's AI uses.",
      "The pack is about the whole company: people who work in some branches only don't see it.",
      "Saving and AI drafts are kept in the audit log.",
    ],
    related: [
      { route: "/monthClose", label: "Month Close", why: "Close the month first, so the figures stay as printed." },
      { route: "/financialStatements", label: "Financial Statements", why: "The full profit and loss and balance sheet behind the pack." },
      { route: "/budgets", label: "Budgets" },
    ],
  },
  {
    id: "audit-pack",
    route: "/auditPack",
    module: "Invoice",
    title: "Audit Pack",
    summary: "For a tax audit (FTA, ZATCA) or the external auditor: the period's books, audit trail and e-invoice files in one ZIP with a checksum for every file, instead of exporting a dozen reports by hand.",
    who: [
      { role: "Finance Manager", can: "Download the pack (approver right)." },
      { role: "Finance Executive", can: "Not this page." },
    ],
    tasks: [
      {
        title: "Make the pack",
        steps: [
          "Choose the period under From and To, or click Last month, Last quarter, Last year or This year. At most a year at a time.",
          "Close and lock the period first (Month Close), so the figures can't change after you send them; the cover says how far the books are locked.",
          "Under Given to and Purpose, say who the pack is for and why (for example the FTA audit team, a tax audit notice). Both are optional and kept with the pack.",
          "Click Download the pack. The page then shows how many entries, accounts, invoices, credit notes, bills, VAT periods, audit trail entries, e-invoice files and bill documents are in it.",
          "Send the ZIP as it is. Its README says what each file is; checksums.sha256 lets the auditor check that no file was changed.",
        ],
      },
      {
        title: "Show what you gave an auditor",
        steps: [
          "Packs made lists the last packs: when and by whom, the period, who it was for, the purpose, the number of files and the ZIP's SHA-256.",
          "To show a file is the one you gave, compare its SHA-256 (Get-FileHash -Algorithm SHA256 on Windows, sha256sum elsewhere) with the one listed.",
        ],
      },
      {
        title: "Pick samples to check first",
        steps: [
          "Switch on Samples to check first under Company → Smart checks.",
          "Choose the period at the top, how many documents, and click Pick samples. Each says why it is there.",
          "Export the list to work through it or to give it to your auditor.",
        ],
      },
    ],
    fields: [
      { name: "Cover", meaning: "Company, tax number, period, who prepared it and when, how far the books are locked, ledger totals, whether the trial balance agrees, net VAT due." },
      { name: "General ledger", meaning: "Every journal line of the period: entry, date, source document, account, debit, credit, cost centre." },
      { name: "Trial balance", meaning: "Opening, period and closing debit and credit of every account." },
      { name: "Sales invoices", meaning: "Issued invoices with net, VAT, total, paid and balance, and their e-invoice status and id (ZATCA, UAE or India)." },
      { name: "Credit notes", meaning: "Credit notes with their invoice, type, reason, VAT and e-invoice status." },
      { name: "Purchase bills", meaning: "Vendor bills with taxable value, input VAT, reverse charge, goods receipt and purchase order." },
      { name: "VAT return", meaning: "The return's boxes for each VAT period in the range (cut to the range at its ends)." },
      { name: "Audit trail", meaning: "Who changed what in finance, sales, purchasing, stock, payroll, users and settings during the period, in the company's time, with the old and new values. At most 50,000 entries; the cover says if it was cut or couldn't be read." },
      { name: "E-invoice files", meaning: "In the e-invoices folder: each invoice's and credit note's file as the tax authority has it (ZATCA cleared or reported XML, UAE XML, India signed JSON)." },
      { name: "FTA Audit File", meaning: "UAE companies only: FAF-<period>.csv in the Federal Tax Authority's FAF layout: company, purchases (one line per bill), supplies (one line per invoice line, credit notes as minus lines) and the general ledger with running balances, in AED." },
      { name: "Bill documents", meaning: "In the documents folder: the invoice file each vendor uploaded in the vendor portal, and the e-invoice XML received from the vendor, named by bill number. Up to 100 MB; README lists any left out." },
      { name: "Checksums", meaning: "checksums.sha256: the SHA-256 of every other file in the ZIP." },
    ],
    rules: [
      "Drafts are left out; cancelled documents are listed with their status.",
      "CRM, attendance and HR records aren't in the audit trail: they aren't about the books.",
      "The FAF's supplier tax numbers and countries (the emirate, in the UAE) come from the vendor list; what a vendor lacks stays blank.",
      "Every pack made is recorded with its SHA-256, even if the download is later deleted.",
      "Amounts are in each document's currency; the ledger and trial balance are in the company's currency.",
      "Each download is kept in the audit log.",
    ],
    related: [
      { route: "/monthClose", label: "Month Close", why: "Close and lock the period before making the pack." },
      { route: "/vatReturn", label: "VAT Return" },
      { route: "/financialStatements", label: "Financial Statements" },
    ],
  },
  {
    id: "credit-score",
    route: "/creditScore",
    module: "Invoice",
    title: "Customer Credit",
    summary: "How well each customer has paid over the last two years, as a score and a grade from A to E with the reasons, and the credit limit that fits what they buy, their payment terms and the grade.",
    who: [
      { role: "Finance Manager", can: "See every customer's score and suggested limit (approver right)." },
      { role: "Finance Executive", can: "Not this page." },
    ],
    tasks: [
      {
        title: "Review credit limits",
        steps: [
          "Open Receivables → Customer Credit. The riskiest customers come first.",
          "Filter by grade, or search for a customer. Why says what pulled the score down.",
          "Compare Credit limit with Suggested limit: Lower it means the limit is more than the customer's paying earns; Can raise means they could have more.",
          "Where you agree, click Apply under the suggested limit and then Yes: the customer's credit limit is set to it (kept in the audit log).",
        ],
      },
      {
        title: "Act on a grade alert",
        steps: [
          "When a customer drops to grade C, D or E, the bell shows an alert with the reasons.",
          "Click it: Customer Credit opens on that customer. Was shows the grade before.",
          "Lower the limit (Apply), ask for an advance, or talk to the customer. Show all customers goes back to the list.",
          "The alert closes by itself when the customer's grade gets better again.",
        ],
      },
      {
        title: "See who to act on first",
        steps: [
          "The three boxes at the top put paying next to buying: Good payer, buying less; Risky payer, still buying; Risky payer, leaving.",
          "Click a box to list only those customers; click it again (or Show all) for everyone.",
          "Buying shows Steady, Slipping, Stopped buying or New, the change against the 90 days before and the last purchase.",
          "Ask MyTrade can answer the same, e.g. 'which good customers are buying less?'.",
        ],
      },
      {
        title: "Raise limits of good payers by rule",
        who: "Finance Manager",
        steps: [
          "Click Raise limits by rule. Choose Try first: every morning the list shows whose limit it would raise, and nothing changes.",
          "Enter the highest limit the rule may set, the most raises a day and how much a limit goes up at a time (10%).",
          "When the list is right, choose On and save. From then on it raises those limits itself; the bell says for whom.",
          "Look at the ones under To look at (the first, then one in 20). To take a raise back, set the limit on the customer: the rule then leaves it alone for 6 months.",
        ],
      },
    ],
    fields: [
      { name: "Grade", meaning: "A 85–100, B 70–84, C 55–69, D 40–54, E below 40. The number beside it is the score." },
      { name: "Why", meaning: "Pays late on average (more than 7 days after the due date), share of payments late, money overdue now, bounced cheques, invoices that needed two or more reminders, little history." },
      { name: "Buys a month", meaning: "Invoiced in the last 12 months ÷ 12 (or ÷ the months since the first invoice, at least 3), in the company's currency." },
      { name: "Suggested limit", meaning: "Buys a month × (payment terms in months + 1) × 1.5 for A, 1.2 for B, 1 for C, 0.5 for D, 0 for E; rounded up to the next 1,000. Cash terms suggest no credit." },
    ],
    rules: [
      "The score starts at 100. It loses up to 30 for paying late on average, up to 20 for how much came late, up to 35 for money overdue now, 10 per bounced cheque (up to 30) and 2 per invoice that needed reminders (up to 10).",
      "A cheque counts as paid when it cleared, not when it was received.",
      "Customers with fewer than 3 paid invoices score at most 70 (grade B).",
      "Only customers with invoices in the last two years are listed; inactive customers are left out.",
      "Buying is worked out as on Customer Health in the CRM: Slipping when the last 90 days are under half the 90 before or the next order is half a usual gap late; Stopped buying after three usual gaps (at least 90 days), or 180 days without a usual gap.",
      "Good payer is grade A or B; risky payer is grade D or E. Grade C customers are in no box.",
      "On Mondays the morning summary says who fell to grade C or worse last week, how many got better and how many good payers are buying less.",
      "The grades are worked out again every morning. The first time only records them; after that a drop to C, D or E raises one alert for whoever approves invoices.",
      "On a quotation or sales order, a customer at grade C, D or E shows a warning with the reasons (no amounts). It never stops the order; credit hold still does that.",
      "Zero as the limit means cash or advance only, not no limit.",
      "The rule raises a limit only for grade A with a year of paying on time: at least 6 invoices paid in 12 months and none more than 7 days late, nothing overdue now, no bounced cheque in two years and no payment plan. Never above the suggested limit, and not within 6 months of any change to it.",
      "The rule leaves these to a person: a limit in another currency, one at the rule's highest already, and a customer who suddenly buys more than twice as much. Before you switch it on, check the Try list for limits you lowered lately: it only knows of changes since it was set to Try or On.",
    ],
    related: [
      { route: "/accountsReceivable", label: "Accounts Receivable" },
      { route: "/collections", label: "Collections", why: "Chase what is overdue." },
    ],
  },
  {
    id: "projects",
    route: "/projects",
    module: "Invoice",
    title: "Projects",
    summary: "Jobs with their own costs and billing: cost codes with budgets, warehouses on site, progress claims with retention, advances and variation orders.",
    who: SETUP_WHO("Add and change projects"),
    tasks: [
      {
        title: "Set up a project",
        who: "Finance Manager",
        steps: [
          "Click New project: the Code, Name, Customer, Status, dates and Contract value.",
          "Click Add cost code for each part you want to follow: its Code, Name, Category and Budget for the whole project.",
          "Under Site stores tick the warehouses kept on the site. Save.",
        ],
      },
      {
        title: "Put costs on it",
        steps: ["On a bill, journal, recurring journal, spread cost or fixed asset choose the cost code as the cost centre, such as VILLA12-01."],
      },
      {
        title: "Follow budget against cost",
        steps: [
          "Click the project: Budget, Cost, Left and Used per cost code and category. Red is over budget, amber is 90% used or more.",
          "Open a cost code's arrow for its accounts, or Ledger lines for the postings. Choose Up to for an earlier day.",
          "Export to Excel or PDF.",
        ],
      },
      {
        title: "See the forecast cost at completion",
        steps: [
          "Switch on Cost at completion under Company → Smart checks.",
          "On the project's Costs tab click Show beside Cost at completion: each cost code's forecast final cost against its budget, and the profit that leaves.",
          "The forecast follows the work done in the latest progress claim. Without claims it uses the share of the planned time gone; without dates each code is expected to cost its budget.",
          "It changes nothing in the books. Costs not yet posted or agreed with a subcontractor are not in it.",
        ],
      },
      {
        title: "See when it needs cash",
        steps: [
          "Switch on Cash curve under Company → Smart checks.",
          "On the project's Costs tab click Show beside Cash curve: the money in and out of each month, so far and expected, and the balance. The line above says how much of the company's money the project will need at most, in which month, and when that is covered.",
          "Click a month to see what is in it: claims, milestones, bills, subcontracts and the cost still expected.",
          "For a good picture give the project an end date, its milestones dates, and the billing terms the credit days and the date the retention is released. What has no date is named under the chart and left out of it.",
        ],
      },
      {
        title: "Put material and hours on it",
        steps: [
          "On Stock Movements add an issue and choose the cost code under Project or cost centre. A return with the cost code takes the cost off again.",
          "On the Hours tab click Add hours: who worked, the cost code, hours and the rate to charge. Remove a wrong line and enter it again.",
        ],
      },
      {
        title: "Work with subcontractors",
        who: "Finance Manager",
        steps: [
          "On the Subcontracts tab click New subcontract: the vendor, work, cost code, agreed value and retention. It needs the finance Approve right.",
          "Click Bill for work and enter their bill number, the work done and the tax on it. The vendor bill is made for the work less retention; pay it on Vendor Payments.",
          "Later click Release retention for a bill of what was kept back.",
        ],
      },
      {
        title: "See profit and work in progress",
        steps: [
          "The Profit tab shows a project's income and costs by account for any period.",
          "On the project list click Profit and WIP: what each project has earned against what was billed, and its expected profit.",
        ],
      },
      {
        title: "Set up its billing",
        who: "Finance Manager",
        steps: [
          "Open the Billing tab. Under Billing terms click Edit: retention and its limit, when to release it, how much of each claim recovers the advance, the tax and the credit days.",
          "Under Bill of quantities click Edit bill and add the lines, or use Paste from Excel. A lump sum is one line with quantity 1.",
        ],
      },
      {
        title: "Bill the customer",
        steps: [
          "Click Invoice an advance for money paid ahead, or New progress claim and enter how much of each line is done so far, as a quantity or a percent.",
          "Retention and the advance recovered follow the terms; enter an amount to use another.",
          "Click Make invoice on the claim, then check and issue the draft on Invoices.",
          "At the end click Release retention. Show on a progress claim prints it for the customer.",
        ],
      },
      {
        title: "Bill by milestone",
        steps: [
          "On the Billing tab click New milestone: its Title, when it is Due, and how much of each bill line you may claim once it is reached, as a quantity or a percent.",
          "When the work is finished click Mark as done. Once the customer accepts it click Sign off and enter who signed, when, and their certificate. Signing off needs the approval right in finance.",
          "New progress claim then starts with everything signed off so far.",
          "To have the claim drafted for you, click Claim on milestone and choose Try, which only lists, or On. Check the draft, then click Make invoice.",
        ],
      },
      {
        title: "Change the contract",
        steps: [
          "Click New variation and add its lines; give work that is left out a negative rate. You can add its cost to a cost code's budget.",
          "While you write it, What this variation adds shows its likely cost, margin and extra days, if the smart check Variation cost and time is on. The approver sees it too under Show.",
          "Someone with the finance Approve right approves or rejects it. Approved lines join the bill and can be claimed.",
        ],
      },
      { title: "Close it", who: "Finance Manager", steps: ["Click Edit, set the Status to Closed and save. Set it back to Active to open it again."] },
    ],
    rules: [
      "Each cost code is a cost centre named project code - cost code. It is changed here, not on Cost Centres.",
      "Codes can't be changed and projects and cost codes aren't deleted; make them inactive or closed.",
      "Projects that are on hold or closed take no new costs. A recurring journal that still uses one stops with an error.",
      "Cost and income are ledger lines in the company's currency. Draft bills, open purchase orders and stock on site don't count.",
      "A warehouse is the site store of one project at most. Stock values need the Inventory View right.",
      "People limited to branches see only their branches' ledger lines against the whole budget.",
      "Claims are in the company's currency, before tax. Tax is charged on what each claim invoices, so retention is taxed when it is released and an advance with its own invoice.",
      "The books show all the work as sales: what is kept back is in Retention receivable and advances are in Contract advances until recovered. The income is on the cost code BILLING.",
      "One claim of each kind is open at a time. Once work is claimed the bill changes by variation orders only, and no line can be claimed beyond its quantity.",
      "Deleting a draft invoice opens its claim again; cancelling an issued one cancels the claim. Only the last progress claim can be cancelled, and not once its retention was released or the advance recovered.",
      "A credit note on a project invoice lowers the project's income but not its claims.",
      "Milestones together never go beyond a bill line's quantity. The number under Claim is the claim that bills the milestone; a sign-off can be taken back while there is none.",
      "Claim on milestone only drafts. While a claim isn't issued, milestones signed off meanwhile wait for it and are then claimed together. A draft you delete isn't made again unless the milestone is signed off again.",
      "Issued stock reaches the project within minutes, at its average cost, on Project materials. Hours go to Project labour and are offset on Labour charged to projects, so salaries aren't counted twice.",
      "A subcontractor's work counts as cost in full; what is kept back is in Retention payable. Work can't be billed beyond the agreed value. A wrong bill is cancelled on Vendor Bills, not changed.",
      "Earned is the contract's share by cost: cost so far of expected cost. It is a report; nothing is posted.",
    ],
    related: [
      { route: "/costCentres", label: "Cost Centres" },
      { route: "/budgets", label: "Budgets" },
      { route: "/warehouse", label: "Warehouses" },
      { route: "/invoices", label: "Invoices" },
    ],
  },
  {
    id: "budgets",
    route: "/budgets",
    module: "Invoice",
    title: "Budgets",
    summary: "Yearly budgets per account, for the whole company or a cost centre, compared with what actually happened.",
    who: SETUP_WHO("Add and change budgets"),
    tasks: [
      {
        title: "Make a budget",
        who: "Finance Manager",
        steps: [
          "Click New budget: the Name, First month and Cost centre (or the whole company).",
          "Click Add account for each income or expense account and enter the amount for the Year (spread evenly), or month by month. Save.",
        ],
      },
      { title: "Compare with the actual", steps: ["Open Budget against actual, choose From and To: Budget, Actual and Better / worse per account, and the net profit."] },
      {
        title: "See where spending runs ahead of budget",
        steps: [
          "An administrator switches on Budget overrun under Company → Smart checks.",
          "Running ahead of budget, above the list, shows each budget running this month with the expense accounts ahead of plan so far, already above this month's plan, or spent with no plan.",
          "Open an account for the pace to the year's end, the month furthest over and the largest postings; click an entry number to open it in Journal Entries.",
          "Income behind plan, under the same budget, lists the income accounts short of the plan so far, where the finished months were short too: open one for the same time last year and what each month left needs to reach the year's plan. The box is then called Against the budget so far. The bell doesn't ring for income.",
          "Once a day, the cost centre's owner (without one, finance approvers) is told in the bell when spend passes the plan to the end of this month. It is told once, and closes when spend is back within the plan.",
        ],
      },
      {
        title: "See where each budget will end the year",
        steps: [
          "An administrator switches on Year-end forecast under Company → Smart checks.",
          "On Budgets, under Running ahead of budget, click Show beside Year-end forecast: each running budget's plan, spend so far, what is still to come and the likely year end.",
          "The table lists the expense accounts likely to end over or under plan, or spent with no plan, and what the forecast is based on: last year's season, the last 3 months' pace or the plan.",
        ],
      },
    ],
    related: [
      { route: "/financialStatements", label: "Financial Statements" },
      { route: "/costCentres", label: "Cost Centres" },
    ],
  },
  {
    id: "expense-claims",
    route: "/expenseClaims",
    module: "Invoice",
    title: "Expense Claims",
    summary: "What employees paid for the company themselves: approve it, all or in part, then record the payment. Employees send their claims from My Expenses.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Approve or refuse a claim",
        steps: [
          "Click a claim under To decide. Click Open the receipt on each expense, and read the amber notes: no receipt, more than 90 days old, or claimed or recorded before.",
          "Choose the Expense account of each line. The account last used for that kind of expense is filled in; without one it goes to Purchases and expenses.",
          "To pay back less, lower Pay back and say why. Click Approve. To turn it down, click Refuse and give the reason; the employee sees it and can send it again.",
        ],
      },
      {
        title: "Write the expense policy",
        steps: [
          "Click Expense policy above the list. Changing it needs the right to approve.",
          "For each kind of expense, enter Most per expense and Most per day. Leave a field empty for no limit.",
          "Enter above which amount a receipt is needed, within how many days expenses must be sent, and the Days off. Add a note for employees if you like, then click Save policy.",
        ],
      },
      {
        title: "Record the payment",
        steps: ["Pay the employee from your bank or cash box first; MyTrade doesn't send money.", "Click the claim under To pay, enter Paid on, Paid by, Paid from and the Reference, then click Record payment."],
      },
      {
        title: "Correct a mistake",
        steps: ["Open the claim and click Undo the payment, then Undo the approval. Each reverses its booking."],
      },
    ],
    rules: [
      "Nobody approves or pays their own claim.",
      "The expense policy only adds notes to an expense, for the employee and for you; nothing is refused or cut by itself. The limit for a day counts everything of that kind the employee spent that day, on other claims too. The notes go once the claim is approved.",
      "Approving books the expense accounts against Expense claims payable (2545), on the day of approval or the first open day. Paying clears it from the bank or cash account.",
      "VAT or GST on the receipts isn't claimed back this way. When the receipt is a tax invoice in the company's name, enter it as a vendor bill.",
      "Claims aren't paid with salaries: they aren't pay and aren't taxed.",
    ],
    related: [
      { route: "/myExpenses", label: "My Expenses" },
      { route: "/expenseRevenue", label: "Expense / Revenue" },
    ],
  },
  {
    id: "expense-revenue",
    route: "/expenseRevenue",
    module: "Invoice",
    title: "Expense / Revenue",
    summary: "Day-to-day expenses and income that don't come with a bill or an invoice, such as petty cash, bank charges or scrap sales. Each item posts to the ledger.",
    who: FINANCE_WHO,
    tasks: [
      {
        title: "Record one",
        steps: [
          "Click Record expense / income.",
          "Choose the Type and Category; enter the Description, Amount, Date and Payment method; choose Paid from (or Received into) and, optionally, the Ledger account.",
          "Save: it posts to the ledger.",
        ],
      },
      {
        title: "Have AI suggest the category and account",
        steps: [
          "Type the Description. When your earlier entries say how it is booked, As booked before offers it.",
          "For something never booked before, click Suggest the category and account with AI (shown when Coding suggestions is on in Smart checks and AI is set up).",
          "Click the category or account to put it in the form, then check it before saving. Likely, Possible or A guess tells how sure AI is.",
        ],
      },      {
        title: "Record a pile of receipts with AI",
        steps: [
          "Lay the receipts side by side and photograph them, or scan them to a PDF. Click Read receipts, drop the files (up to 6), then click Read the receipts. Each file is one AI use.",
          "Each receipt becomes a line. Correct the date, what it was for, the category, the amount or how it was paid. A category and account your earlier entries for the same shop or thing had are used first.",
          "Read the checks. A receipt with a red note starts unticked: recorded already as an expense or a vendor bill, read twice, not paid yet, a refund, in a locked month, or with something missing.",
          "Choose where the cash receipts and the others were paid from, then click Record. Each ticked receipt becomes its own expense and posts to the ledger.",
        ],
      },
      {
        title: "Post an older item",
        steps: ["Items recorded before automatic postings show Not posted: click Post to the ledger, only if it isn't already in the books (for example through its bank statement line)."],
      },
      { title: "Mark one one-off", steps: ["Tick One-off item on it, or click the flag in the list: a fine or a settlement then shows apart on the profit and loss."] },
    ],
    rules: [
      "Only expenses and income post. Record transfers and adjustments as a journal entry.",
      "A receipt in another currency is recorded in your company's currency at your own exchange rate for that day; type the amount your card was charged if it differs.",
      "An expense can't claim back VAT or GST. To claim the tax on a receipt, enter it as a vendor bill instead.",
      "Receipt photos aren't kept: keep the paper.",
      "Suggest with AI sends only the description and the names of your open accounts of that kind, never the amount, party or company. It can only pick one of those accounts, uses one of your company's AI uses, and saves nothing.",
      "Once the company has branches, choose the Branch the item belongs to; left empty, a new item goes to your default branch.",
    ],
    related: [{ route: "/journalEntries", label: "Journal Entries" }],
  },
  {
    id: "tax-records",
    route: "/taxRecords",
    module: "Invoice",
    title: "Tax Records",
    summary: "A record of tax collected and paid, with the taxable amount and where it came from.",
    who: FINANCE_WHO,
    tasks: [
      { title: "Record tax", steps: ["Click Record tax.", "Choose the Type and Tax type; enter the Taxable amount, Date, Source and, optionally, the Source document id. Save."] },
      { title: "See a period", steps: ["Choose From and To."] },
    ],
    rules: ["Tax records can't be edited or deleted afterwards."],
    related: [
      { route: "/taxTypes", label: "Tax Types" },
      { route: "/vatReturn", label: "VAT Return" },
    ],
  },

  /* ================= Set-up ================= */
  {
    id: "chart-of-accounts",
    route: "/generalAccounts",
    module: "Invoice",
    title: "Chart of Accounts",
    summary: "The company's accounts: assets, liabilities, equity, income and expenses. Every posting goes to one of them.",
    who: FINANCE_WHO,
    tasks: [
      { title: "Start the chart", steps: ["On an empty chart, click Start with a standard chart to add the usual accounts; change or add to them after."] },
      {
        title: "Add an account",
        steps: [
          "Click Add account.",
          "Enter the Code (unique within your company), Name, Type and Currency, and the Opening balance and Description if needed.",
          "Turn off Accepts postings for heading accounts that only group others. Save.",
        ],
      },
      { title: "See its postings", steps: ["Click the account: its General Ledger opens."] },
      {
        title: "Put expense accounts in categories",
        steps: [
          "Click Expense categories: every expense account with its category. Automatic goes by what the account is used for (salaries, depreciation, bank charges…) and the words of its name, in English or Arabic.",
          "Choose another where it's wrong and Save changes. An account's own form has Expense category too.",
        ],
      },
    ],
    rules: [
      "Inactive accounts are hidden from pickers.",
      "Categories are used by Financial Statements (Expenses by category) and Expenses by Account (By category). Bills not from a goods receipt all post to Purchases and expenses, so they count under its category: give expenses their own accounts through journal entries or Expense / Revenue for a finer view.",
      "An account with postings, or used by expense / income items, can't be deleted: make it inactive instead.",
    ],
    related: [
      { route: "/postingAccounts", label: "Posting Accounts" },
      { route: "/generalLedger", label: "General Ledger" },
    ],
  },
  {
    id: "posting-accounts",
    route: "/postingAccounts",
    module: "Invoice",
    title: "Posting Accounts",
    summary: "How the books run by themselves: which account each automatic posting uses, the lock date, the payment approval limit, month-end exchange revaluation and year-end close.",
    who: SETUP_WHO("Change any of it"),
    tasks: [
      {
        title: "Lock a closed month",
        who: "Finance Manager",
        steps: ["Under Lock the books, choose Lock up to and click Save lock date. Nothing dated on or before it can be posted, changed, cancelled or deleted.", "To open it again, move the date back (with the reason) or click Open all periods."],
      },
      { title: "Set the payment approval limit", who: "Finance Manager", steps: ["Enter the amount (in the company's currency) and click Save limit; leave it empty for no limit."] },
      {
        title: "Revalue foreign currency at month-end",
        who: "Finance Manager",
        steps: ["Under Month-end exchange revaluation, choose Revalue at (the date) and click Post revaluation. Undo reverses it."],
      },
      {
        title: "Close the year",
        who: "Finance Manager",
        steps: ["Under Year-end close, choose the Last day of the year and click Close the year.", "Reopen, with the reason, reverses the closing entry and moves the lock date back."],
      },
      {
        title: "Change where postings go",
        who: "Finance Manager",
        steps: ["Under Automatic postings, choose another account of the same type for any kind of amount. Companies in Indian rupees also have CGST, SGST and IGST accounts; tax that isn't divided stays on the single tax account.", "Post earlier documents posts invoices, receipts, notes, bills and payments recorded before automatic postings (those already posted are skipped)."],
      },
    ],
    rules: [
      "Lock a month once its VAT return is filed or its accounts are closed; corrections then go in an open period.",
      "Revaluation restates open foreign-currency invoices and bills at the rate on the date and reverses the next day. Bank balances, customer credits and vendor advances are not revalued.",
      "Closing a year moves its income and expenses to retained earnings in one entry dated the year end, and locks the books up to that date.",
    ],
    related: [
      { route: "/generalAccounts", label: "Chart of Accounts" },
      { route: "/exchangeRates", label: "Exchange Rates" },
      { route: "/vendorPayments", label: "Vendor Payments" },
    ],
    flows: ["month-end"],
  },
  {
    id: "exchange-rates",
    route: "/exchangeRates",
    module: "Invoice",
    title: "Exchange Rates",
    summary: "What one unit of each foreign currency is worth in the company's currency, from a date. Documents in that currency are booked at the rate of their date.",
    who: [
      { role: "Finance Manager / Executive", can: "Add rates; removing one needs the delete right (Finance Manager)." },
    ],
    tasks: [
      { title: "Add a rate", steps: ["Enter the Currency (e.g. USD), the rate, From (the date) and the Source (optional), then click Save rate."] },
      { title: "See the exchange result", steps: ["Exchange gains and losses shows what settlements in foreign currency made or lost."] },
      { title: "See what a rate move would cost", steps: ["Currency exposure adds up, per currency, your bank money, open invoices and bills, and orders not invoiced or billed yet.", "Enter If the rate rises by (%): the last column shows the gain or loss.", "The small line under each currency says how much its rate moved in the last 12 months, so you can choose a realistic percentage."] },
    ],
    rules: ["Use a 3-letter currency code such as USD.", "Removing a rate doesn't change documents that used it: they keep their rate.", "Currency exposure shows open letters of credit beside the total and doesn't add them, because they pay for orders and bills already counted."],
    related: [{ route: "/postingAccounts", label: "Posting Accounts", why: "Month-end revaluation" }],
  },
  {
    id: "consolidation",
    route: "/consolidation",
    module: "Invoice",
    title: "Consolidation",
    summary: "For the parent of a group of companies: the profit & loss and balance sheet of all its companies as one, in the parent's currency.",
    who: [
      { role: "Finance Manager of the parent company, working in every branch", can: "Read the statements" },
      { role: "Finance administrator of the parent company", can: "Choose accounts and make entries" },
    ],
    tasks: [
      {
        title: "Read the group's statements",
        steps: [
          "Choose Profit & loss or Balance sheet, and the period.",
          "Each company has a column; Eliminations are your entries, and Group is everything together.",
          "Look at the yellow notes first: an old exchange rate, an account on a line of its own, books that don't balance.",
          "Click Excel or PDF to save it (needs the export right).",
        ],
      },
      {
        title: "Bring accounts together",
        steps: [
          "Open Accounts and tick Only those on a line of their own.",
          "Under Goes to, choose the parent's account. Only accounts of the same type are offered. Work out takes your choice back.",
        ],
      },
      {
        title: "Take out what the companies owe and sold each other",
        steps: [
          "Open Between companies, Customers and vendors: choose the company each one is, or click Accept all suggestions. From then on it is taken out by itself.",
          "Under Reconciliation, look at the Difference and the documents that don't meet: a bill not entered yet, another amount, another exchange rate. What both books agree on is taken out; the rest stays.",
        ],
      },
      {
        title: "Make an entry for the rest",
        steps: [
          "Open Entries and click New entry: the date, what it is for, and the accounts with debits and credits that are equal.",
          "Don't repeat what Between companies already takes out.",
          "The parent's investment: debit the company's capital and, for what it earned before it joined, Profit of earlier periods; credit the investment.",
          "For profit still in stock at a period end, click Profit in stock: the seller, the buyer, the day, what the buyer still holds of the seller's goods at its cost and the seller's margin (suggested from its last 12 months). The entry is reversed the next day.",
        ],
      },
      {
        title: "Post a journal between two companies",
        steps: [
          "First choose under Between companies which customer and which vendor each company is.",
          "Open Journals and click New journal. Charges: a management fee, rent or costs one company bears for another. Pays what it owes: the money paid back.",
          "Choose the two companies, the currency, the amount, what it is for and an account in each company, then click Post in both books. Each company posts it at its own exchange rate.",
          "To undo it, click Cancel journal and give the day and the reason: both companies' entries are reversed.",
        ],
      },
    ],
    fields: [
      { name: "Of which other shareholders", meaning: "Their percentage of each company's own profit and net assets, before eliminations." },
      { name: "Translation difference", meaning: "What exchange rates did to a company that keeps its books in another currency." },
      { name: "Profit of earlier periods", meaning: "Everything earned before the period (or before a company joined); year-end closing entries are left out." },
    ],
    rules: [
      "Only the parent's people see it; the other companies see that they are in a group, and nothing else.",
      "Balances are translated at the rate of the last day; income, expenses and equity at the rate of each entry's day. Rates come from the parent's Exchange Rates.",
      "A company's income and expenses count from the day it joined the group.",
      "Entries are on these statements only and change no company's books. Journals are the exception: they are posted in both companies' books, on Due from group companies (1595) and Due to group companies (2160).",
    ],
    related: [
      { route: "/financialStatements", label: "Financial Statements" },
      { route: "/exchangeRates", label: "Exchange Rates" },
      { route: "/group-bills", label: "Bills from group companies" },
    ],
  },
  {
    id: "cost-centres",
    route: "/costCentres",
    module: "Invoice",
    title: "Cost Centres",
    summary: "Parts of the business you want a profit and loss for, such as a branch, a project or a department.",
    who: SETUP_WHO("Add and change cost centres"),
    tasks: [
      { title: "Add one", who: "Finance Manager", steps: ["Click New cost centre: Code, Name and Description; choose the Owner who is told when its budget is overspent; tick Active. Save."] },
      { title: "Use it", steps: ["Choose it on journal lines and bills, then read the profit and loss per cost centre in Financial Statements."] },
    ],
    rules: ["Only income and expense lines carry a cost centre.", "Inactive cost centres can't be chosen on new postings.", "The owner needs access to Budgets to open the alert. When they leave the company, finance approvers are told instead."],
    related: [
      { route: "/financialStatements", label: "Financial Statements" },
      { route: "/budgets", label: "Budgets" },
    ],
  },
  {
    id: "zatca",
    route: "/zatca",
    module: "Invoice",
    title: "ZATCA e-invoicing",
    summary: "For VAT-registered companies in Saudi Arabia: every issued invoice and credit note becomes a ZATCA e-invoice. With a certificate it is also signed and gets the ZATCA QR code, which the invoice PDF prints.",
    who: SETUP_WHO("Manage the certificate and onboarding"),
    tasks: [
      { title: "Try it locally", who: "Finance Manager", steps: ["Before onboarding, Create a local test certificate signs invoices without sending them to ZATCA (shown until a production certificate is in place)."] },
      {
        title: "Onboard with ZATCA",
        who: "Finance Manager",
        steps: [
          "Get an OTP for a new e-invoicing unit in the Fatoora portal.",
          "Enter the OTP from the Fatoora portal, the E-invoicing unit name, the Invoices issued, Branch (organisation unit), Branch location and Industry.",
          "Click Start onboarding: the compliance certificate, ZATCA's sample checks and the production certificate follow by themselves.",
        ],
      },
    ],
    rules: ["The zatca.secret setting must be set on the invoice service before certificates can be stored.", "Each invoice shows its ZATCA status; Send now retries one ZATCA couldn't be reached for.", "ZATCA wants tax invoices in Arabic: the e-invoice carries the company's, the customer's and the products' names in Arabic when they are on file, and the company's and the customer's address (the customer's when the invoice has one of the addresses on their record). Fill in the company's under Company Settings; this page says when they are missing."],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/company-settings", label: "Company Settings" },
    ],
  },
  {
    id: "uae-einvoicing",
    route: "/uae-einvoicing",
    module: "Invoice",
    title: "UAE e-invoicing",
    summary: "For VAT-registered companies in the UAE: invoices and credit notes to VAT-registered businesses and buyers abroad become PINT AE e-invoices when issued. The service provider delivers them and reports them to the FTA; suppliers' e-invoices arrive here.",
    who: SETUP_WHO("Connect the service provider"),
    tasks: [
      { title: "Connect", who: "Finance Manager", steps: ["Choose the Service provider and click Connect. The Peppol participant ID needs the company's TRN."] },
      {
        title: "Bill a supplier's e-invoice",
        steps: [
          "Under Received from suppliers, click Check inbox (it is also checked every 10 minutes).",
          "Open the e-invoice, choose the vendor and click Create bill: it books the payable and the input VAT.",
          "Set aside one you won't bill. Record a supplier's credit note as a debit note against its bill.",
        ],
      },
    ],
    rules: ["Each invoice is also checked for the buyer's TRN and address, HS codes and the 5% rate; the invoice screen lists what to fix."],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
    ],
  },
  {
    id: "tcs",
    route: "/tcs",
    module: "Invoice",
    title: "TCS on sales",
    summary: "For companies in India: income tax collected from customers on scrap, minerals, liquor, timber and costly vehicles (section 206C).",
    who: [
      { role: "Finance Manager", can: "Set the rates, products and customers (needs Admin in Invoice)." },
      { role: "Finance Executive", can: "See the register and record deposits; the tax is asked for when an invoice is issued." },
    ],
    tasks: [
      { title: "Check the rates", steps: ["Open Goods and rates and check them with your accountant; change them with Edit."] },
      { title: "Choose the products", steps: ["Under Products click Add product, choose the product and what goods it is."] },
      { title: "Add a PAN or a declaration", steps: ["Under Customers click Add customer. A declaration in Form 27C stops the tax until its last day."] },
      { title: "Deposit and report", steps: ["Under Deposits click Record deposit, then enter the BSR code and challan number.", "Under 27EQ choose the quarter, export to Excel, enter it in the government's return utility and Mark as filed."] },
    ],
    rules: [
      "Issuing an invoice also issues a TCS debit note (TCS- and the invoice number) for the tax on the amount with GST, rounded to the rupee. It is paid like an invoice and isn't a sale, a GST document or an e-invoice.",
      "Cancelling the invoice cancels its TCS debit note. Both stay while the tax is deposited: take it off the deposit first. A credit note doesn't give the tax back.",
      "Without a PAN the higher rate is used. Exports and invoices in other currencies have no TCS.",
      "The tax is due by the 7th of the next month; 27EQ by 15 July, 15 October, 15 January and 15 May.",
      "Not covered: lower-rate certificates and TCS when money is received before the invoice.",
    ],
    related: [{ route: "/invoices", label: "Invoices" }, { route: "/tds", label: "TDS on payments" }],
  },
  {
    id: "tds",
    route: "/tds",
    module: "Invoice",
    title: "TDS on payments",
    summary: "For companies in India: income tax kept back from vendor payments and advances. The bill is paid in full, the vendor is given the rest, and the tax is owed in TDS payable. Also the tax customers kept back from what they paid, checked against Form 26AS.",
    who: [
      { role: "Finance Manager", can: "Set the sections and the vendors (needs Admin in Invoice)." },
      { role: "Finance Executive", can: "See the register; tax is deducted when a payment is recorded. Check what customers deducted (needs Edit in Invoice)." },
    ],
    tasks: [
      { title: "Check the rates", steps: ["Open Sections and rates. Check each section's rates and limits with your accountant and change them with Edit."] },
      { title: "Set up a vendor", steps: ["Under Vendors click Add vendor. Choose the vendor and the section, enter the PAN (taken from the GSTIN when there is one) and a lower rate certificate, if any."] },
      { title: "Pay a vendor", steps: ["On Vendor Payments enter the full amount. Tax deducted (TDS) and what the vendor is given show before you record it.", "To deduct nothing, tick Don't deduct tax and say why."] },
      { title: "See what was deducted", steps: ["Under Register choose the dates. Totals are by section."] },
      { title: "Deposit the tax", steps: ["Under Deposits click Record deposit and tick the deductions it pays. When it is late, the interest is suggested.", "Enter the BSR code and challan number, now or later with Edit. The entry clears TDS payable from the bank."] },
      { title: "Prepare 26Q", steps: ["Under 26Q enter the company's TAN (needs Admin) and choose the year and quarter. Fix what is listed in amber.", "Export deductees and challans to Excel, enter them in the government's return utility, then Mark as filed."] },
      {
        title: "Check what customers deducted",
        steps: [
          "Under Deducted by customers choose the year. Each customer and quarter shows the TDS on its receipts.",
          "Click Check against 26AS and enter the customer's TAN, their Form 16A and what Form 26AS or the AIS shows. The status says whether 26AS matches, shows less or shows more.",
          "For a customer that 26AS shows and the receipts don't, click Customer missing from the list.",
        ],
      },
    ],
    rules: [
      "GST shown on the bill isn't taxed. Tax is rounded to the rupee.",
      "Below the limits nothing is deducted. A payment that passes the year's limit is taxed with the year's earlier untaxed payments, or only on what is above it for purchase of goods.",
      "The fourth letter of the PAN tells a person (P) or family (H) from others. Without a PAN the higher rate is used.",
      "Tax is deducted on payment and on advances, not when the bill is entered; a vendor has one section.",
      "The tax is due by the 7th of the next month (March: 30 April); 26Q by 31 July, 31 October, 31 January and 31 May. Reminders go to people with Admin in Invoice.",
      "A payment whose tax is deposited can't be changed or deleted: take it off the deposit first. The tax then shows as unused on the deposit.",
      "Tax customers deducted counts in the quarter of the receipt's date; reversed receipts don't count. 26AS showing less means the customer hasn't deposited or reported all of it.",
      "Not covered: payments in other currencies, payments under letters of credit, the file to upload (the government's utility makes it), Form 16A (from TRACES) and setting off TDS receivable against the company's own income tax.",
    ],
    related: [{ route: "/vendorPayments", label: "Vendor Payments" }, { route: "/paymentReceipts", label: "Payment Receipts" }, { route: "/postingAccounts", label: "Posting Accounts" }],
  },
  {
    id: "eway-bills",
    route: "/eway-bills",
    module: "Invoice",
    title: "E-way bills",
    summary: "For GST companies in India: the e-way bills that goods travel with, made from an invoice, or from a delivery note when the invoice comes later. The list shows which are valid, which expire soon and which aren't finished.",
    who: [
      { role: "Finance Manager / Executive", can: "Make, change, extend and cancel e-way bills (needs Create)." },
      { role: "Delivery Manager / Executive", can: "The same on a delivery note (needs Create in Delivery)." },
    ],
    tasks: [
      {
        title: "Make an e-way bill",
        steps: [
          "Open the issued invoice, or the delivery note, and click Make e-way bill.",
          "Check where the goods go, enter the distance and the vehicle number. Without a vehicle, enter the transporter's GSTIN or ID; the bill is valid once the vehicle is added.",
          "Click Make e-way bill. Its number is on the invoice's PDF and on the delivery challan.",
        ],
      },
      { title: "Change the vehicle", steps: ["Click Change vehicle, enter the new one, the place and state the goods are at and the reason, then Save."] },
      { title: "Extend", steps: ["From 8 hours before it expires to 8 hours after, click Extend. Enter where the goods are, the remaining distance and the reason."] },
      { title: "Goods have arrived", steps: ["Click Goods arrived. A confirmed delivery is noticed by itself."] },
      { title: "Cancel", steps: ["Within 24 hours, click Cancel bill and enter the reason."] },
    ],
    rules: [
      "Goods over ₹50,000 (with tax) need an e-way bill; some states set another limit inside the state.",
      "A bill is valid one day for every 200 km or part of it, to midnight, India's time.",
      "A document has one e-way bill at a time. Cancel it before you cancel the invoice.",
      "The bell tells you when a bill ends within 8 hours and its goods haven't arrived.",
      "The document must be at most 180 days old. Connect the company on India e-invoicing first; while the provider is Mock, the numbers are not real.",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/india-einvoicing", label: "India e-invoicing" },
    ],
  },
  {
    id: "india-einvoicing",
    route: "/india-einvoicing",
    module: "Invoice",
    title: "India e-invoicing",
    summary: "For GST companies in India: invoices to registered businesses, exports and SEZ supplies, and their credit notes, are sent to the invoice registration portal when issued. The portal gives the IRN, the acknowledgement number and the signed QR code, which the invoice and its PDF show.",
    who: SETUP_WHO("Connect the portal"),
    tasks: [
      { title: "Connect", who: "Finance Manager", steps: ["Enter the GSTIN, address and PIN code in Company Settings.", "Choose E-invoices from (the first invoice date) and click Connect."] },
      {
        title: "Connect to the government's portals",
        who: "Finance Manager",
        steps: [
          "This is there when the provider is the government's portals (NIC). On the e-invoice portal make an API user for the company's GSTIN.",
          "Enter its user name and password; also the client ID and secret, if they are asked for.",
          "Leave Use the same login for e-way bills ticked, or untick it and enter the e-way bill portal's own API user.",
          "Click Connect. The login is tried out first; a login the portal refuses is not saved.",
          "Click Test connection any time to try both portals again.",
        ],
      },
      {
        title: "Finish an e-invoice with missing details",
        steps: [
          "Under Not finished, click Open invoice.",
          "Fill in what is missing (the buyer's address or PIN code, an HSN / SAC code) and click Fill in and check again. It is sent once nothing is missing.",
          "For an invoice issued before you connected, click Make e-invoice on it.",
        ],
      },
      {
        title: "Register purchases under reverse charge",
        steps: [
          "Bills that need a self-invoice lists vendor bills under reverse charge from suppliers without a GSTIN, and services from abroad, with their last day.",
          "Click Make self-invoice, enter what was bought and click Make self-invoice again. It is sent to the portal like your invoices.",
          "One that isn't finished is under Not finished: click Open self-invoice to correct or send it.",
        ],
      },
    ],
    rules: [
      "The bell tells you when details are missing, the portal rejects an e-invoice or can't be reached for long, and when one still has no IRN 25 days after its date.",
      "Sales to consumers get no e-invoice. Invoice numbers have at most 16 characters, as India requires.",
      "Cancelling an invoice within 24 hours of its IRN cancels the IRN too. Later, or once it has a credit note, it can't be cancelled; issue a credit note. Its number can't be used again. Make the PDF again after the IRN arrives.",
      "While the provider is Mock, nothing is sent to the government and the IRN is not real.",
      "The portal's password is stored encrypted and never shown. When it changes at the portal, enter it here too: a refused login is not tried again until you change or test it, so the portal doesn't lock the user.",
      "Invoices issued while the portal can't be reached wait, and are sent again automatically.",
      "Self-invoices: the portal takes those dated 15 December 2026 or later, and they must be registered from 1 January 2027. A supplier with a GSTIN registers its own invoice, and goods from abroad go through customs. The last day is 30 days after the bill's date; the bell reminds you 5 days before.",
    ],
    related: [
      { route: "/invoices", label: "Invoices" },
      { route: "/purchaseInvoices", label: "Purchase Invoices" },
      { route: "/company-settings", label: "Company Settings" },
    ],
  },
];
