import type { HelpExample } from "../types";

// Examples for Finance (topics/invoice.ts). Sample data: Gulf Electronics Trading LLC (tools/demo-data); ZATCA uses
// Al Bina Building Materials (Saudi Arabia). Main case: INV-2026-00318, Emirates IT Mart, AED 38,839.50.
export const INVOICE_EXAMPLES: Record<string, HelpExample> = {
  invoices: {
    story: "Fatima invoices the 10 ThinkPads delivered to Emirates IT Mart.",
    data: [
      { label: "Invoice", value: "INV-2026-00318 (from dispatch of SO-2026-0117)" },
      { label: "Date / due", value: "14 Nov 2026 / 14 Dec 2026 (NET30)" },
      { label: "Subtotal", value: "AED 36,990.00" },
      { label: "VAT 5%", value: "AED 1,849.50" },
      { label: "Total", value: "AED 38,839.50" },
    ],
    result: "Issuing it posts the sale and VAT and adds AED 38,839.50 to the customer's balance.",
  },
  "recurring-invoices": {
    story: "Smart Office Solutions pays a monthly IT support fee.",
    data: [
      { label: "Template", value: "IT support – Smart Office Solutions" },
      { label: "Line", value: "Monthly support contract · AED 2,500 + VAT" },
      { label: "Every", value: "Month, on the 1st" },
      { label: "Next", value: "01 Dec 2026" },
    ],
    result: "An invoice for AED 2,625 is made and issued on the 1st of every month.",
  },
  "payment-receipts": {
    story: "Emirates IT Mart pays the laptop invoice by bank transfer.",
    data: [
      { label: "Receipt", value: "RCPT-2026-0211" },
      { label: "Customer", value: "Emirates IT Mart" },
      { label: "Amount", value: "AED 38,839.50" },
      { label: "Into", value: "Emirates NBD current account" },
      { label: "Applied to", value: "INV-2026-00318" },
    ],
    result: "The invoice becomes Paid and the customer's balance drops to zero.",
  },
  "accounts-receivable": {
    story: "Finance reviews who owes money at month-end.",
    data: [
      { label: "Emirates IT Mart", value: "AED 38,839.50 · 1–30 days" },
      { label: "Bluewave Telecom LLC", value: "AED 12,410 · 31–60 days" },
      { label: "Creek Side Computers", value: "AED 4,725 · not due" },
      { label: "Total", value: "AED 55,974.50" },
    ],
    result: "Finance sends Bluewave a statement and a reminder.",
  },
  collections: {
    story: "Bluewave Telecom is 34 days late; the agent prepared its morning reminder.",
    data: [
      { label: "Overdue", value: "AED 12,410 · 2 invoices" },
      { label: "Stage", value: "2 of 3 (firm)" },
      { label: "How", value: "WhatsApp, in Arabic, with pay-online links" },
      { label: "Next step", value: "Send today's reminder" },
    ],
    result: "Finance clicks Send; Bluewave promises to pay by Thursday, so reminders wait until three days after.",
  },
  "export-evidence": {
    story: "Laptops sold to a customer in Oman were invoiced with 0% VAT; proof of export is needed.",
    data: [
      { label: "Invoice", value: "INV-2026-00322 · Muscat Digital LLC" },
      { label: "Exit document", value: "Customs exit cert. DXB-EX-2026-88211" },
      { label: "Date of exit", value: "16 Nov 2026" },
    ],
    result: "The zero-rated sale is backed by evidence if the tax authority asks.",
  },
  "expense-claims": {
    story: "Omar claims a hotel night and a taxi; the hotel is above what the company pays.",
    data: [
      { label: "Claim", value: "EC-2026-0003 · Omar Aziz" },
      { label: "Claimed", value: "AED 620.00" },
      { label: "Paid back", value: "AED 540.00 (hotel up to AED 400 a night)" },
      { label: "Paid from", value: "Emirates NBD current account" },
    ],
    result: "AED 540.00 is booked as travel, and Omar sees why it is less.",
  },
  "sales-commission": {
    story: "Rahul earns 2% of what his customers paid in November.",
    data: [
      { label: "Sales person", value: "Rahul Menon" },
      { label: "Collected in November", value: "AED 184,300" },
      { label: "Rate", value: "2%" },
      { label: "Commission", value: "AED 3,686" },
    ],
    result: "Approved, it is paid with his December salary.",
  },
  "marketplace-payouts": {
    story: "noon pays out a week of marketplace sales, less its fees.",
    data: [
      { label: "Payout", value: "noon · 10–16 Nov 2026" },
      { label: "Sales", value: "AED 6,842.50 (14 orders)" },
      { label: "Fees", value: "AED 821.10" },
      { label: "Paid to bank", value: "AED 6,021.40" },
    ],
    result: "The 14 invoices are marked paid and the fees go to marketplace expenses.",
  },
  "purchase-invoices": {
    story: "Samsung Gulf's bill arrives for the 48 phones received.",
    data: [
      { label: "Bill", value: "SGE/INV/77120 (GRN-2026-0102)" },
      { label: "Vendor", value: "Samsung Gulf Electronics FZE" },
      { label: "Amount", value: "48 × 1,050 = AED 50,400 + VAT 2,520" },
      { label: "Total", value: "AED 52,920" },
      { label: "Due", value: "29 Dec 2026 (NET45)" },
    ],
    result: "The bill is matched to the receipt and AED 52,920 is owed to Samsung.",
  },
  "bill-reader": {
    story: "Fatima uploads a PDF bill instead of typing it in.",
    data: [
      { label: "File", value: "ingram-INV-554018.pdf" },
      { label: "Read as", value: "Ingram Micro Gulf FZE · 554018 · 12 Nov 2026" },
      { label: "Lines", value: "5 × Lenovo ThinkPad E14 @ 2,950" },
      { label: "Total", value: "AED 15,487.50" },
    ],
    result: "She checks the filled-in bill and saves it; nothing is saved until she does.",
  },
  "group-bills": {
    story: "The parent company invoiced its free-zone company for a management fee; the free-zone company's finance bills it.",
    data: [
      { label: "Seller", value: "Noor Trading LLC" },
      { label: "Invoice", value: "INV-2026-00412 · 30 Nov 2026" },
      { label: "Total", value: "AED 10,500 (tax AED 500)" },
      { label: "Vendor", value: "Noor Trading LLC (chosen by the parent)" },
    ],
    result: "One click saves the bill with the same number and amounts, and the invoice drops off the list.",
  },
  "vendor-payments": {
    story: "Finance pays Samsung Gulf's bill, less the returned phones.",
    data: [
      { label: "Bill", value: "SGE/INV/77120 · AED 52,920" },
      { label: "Debit note", value: "PRT-2026-0005 · −AED 2,205" },
      { label: "Paid", value: "AED 50,715 by transfer" },
      { label: "Approval", value: "Finance Manager (over AED 50,000)" },
    ],
    result: "After approval the payment posts and the bill is settled.",
  },
  "accounts-payable": {
    story: "Finance plans this week's payments.",
    data: [
      { label: "Samsung Gulf Electronics FZE", value: "AED 50,715 · due 29 Dec" },
      { label: "Ingram Micro Gulf FZE", value: "AED 15,487.50 · overdue 3 days" },
      { label: "Total owed", value: "AED 66,202.50" },
    ],
    result: "Ingram is paid first because it is overdue.",
  },
  "bank-cash": {
    story: "Finance matches the bank statement to the books.",
    data: [
      { label: "Account", value: "Emirates NBD current account" },
      { label: "Statement balance", value: "AED 284,115.20" },
      { label: "Not yet on statement", value: "Cheque 000184 to Ingram · AED 15,487.50" },
      { label: "Book balance", value: "AED 268,627.70" },
    ],
    result: "The difference is explained by the uncleared cheque, so the account is reconciled.",
  },
  cheques: {
    story: "Creek Side Computers pays with a cheque dated next month.",
    data: [
      { label: "Cheque", value: "Mashreq 004512" },
      { label: "Amount", value: "AED 4,725" },
      { label: "Cheque date", value: "10 Dec 2026" },
      { label: "Status", value: "Post-dated → Deposited → Cleared" },
    ],
    result: "It counts as paid only when it clears; if it bounces, the invoice opens again.",
  },
  "online-payments": {
    story: "Bluewave Telecom pays invoice INV-2026-00318 by card from the link in its reminder.",
    data: [
      { label: "Gateway", value: "Tap Payments (live)" },
      { label: "Paid", value: "AED 36,990 · Visa" },
      { label: "Receipt", value: "RCPT-202611-000214 · ONLINE · Tap Payments chg_…" },
    ],
    result: "The invoice is paid and the money shows in Emirates NBD Current, ready to match with Tap's payout.",
  },
  "cash-position": {
    story: "The owner opens the page in the morning to see where the cash stands.",
    data: [
      { label: "Yesterday", value: "AED 262,147.70" },
      { label: "Money in", value: "AED 12,480.00 (customer receipts)" },
      { label: "Money out", value: "AED 6,000.00 (a vendor payment)" },
      { label: "Today", value: "AED 268,627.70" },
    ],
    result: "Cash went up by AED 6,480.00, and it says which receipt and which payment did it.",
  },
  "cash-flow-forecast": {
    story: "Finance looks at the next 30 days.",
    data: [
      { label: "Opening bank", value: "AED 268,627.70" },
      { label: "Expected in", value: "AED 55,974.50 (customer invoices)" },
      { label: "Expected out", value: "AED 66,202.50 (vendor bills)" },
      { label: "Closing", value: "AED 258,399.70" },
    ],
    result: "Enough cash to pay every bill on time; no payment needs delaying.",
  },
  "bank-applications": {
    story: "Steel worth USD 40,000 is on the water and the vendor wants to be paid now. The bank is asked for a 90-day loan.",
    data: [
      { label: "Application", value: "BA-2026-00004, for shipment SHP-2026-0018" },
      { label: "Pays", value: "Bill SZC-1187, USD 40,000" },
      { label: "Bank's terms", value: "8 % a year for 90 days, charges USD 100" },
      { label: "Paid back", value: "USD 40,900 (interest USD 800)" },
    ],
    result: "Taking the terms makes a draft request under Invoice Finance. Once the bank has paid the vendor, the bell reminds you before the USD 40,900 is due.",
  },
  "letters-of-credit": {
    story: "A large laptop import is paid by letter of credit.",
    data: [
      { label: "LC", value: "ENBD-LC-2026-0193" },
      { label: "Beneficiary", value: "Redington Gulf FZE" },
      { label: "Amount", value: "USD 37,900" },
      { label: "Expiry", value: "31 Jan 2027" },
    ],
    result: "When the bank pays Redington, the payment closes PO-2026-0091's bill.",
  },
  "bank-guarantees": {
    story: "A fit-out contract with Dubai Municipality needs a 10 % performance bond.",
    data: [
      { label: "Guarantee", value: "BG-2026-00004 · ENBD-PG-5521" },
      { label: "Amount", value: "AED 200,000 until 30 Jun 2027" },
      { label: "Margin held", value: "AED 20,000 (10 %) from the ENBD current account" },
      { label: "Bank charges", value: "AED 750" },
    ],
    result: "When the project is handed over the bond is returned: Release brings the AED 20,000 margin back to the account.",
  },
  "invoice-finance": {
    story: "Two invoices are due in 60 days, but a vendor must be paid this week. Gulf Factors pays 80 % now.",
    data: [
      { label: "Invoices", value: "INV-2026-00318 AED 10,000 · INV-2026-00321 AED 5,000" },
      { label: "Advance", value: "AED 12,000 (80 %)" },
      { label: "Fee kept back", value: "AED 240 (2 %)" },
      { label: "Into the bank", value: "AED 11,760" },
    ],
    result: "When the customers pay Gulf Factors AED 15,000, AED 12,000 pays back the advance and AED 3,000 comes to you: the money cost AED 240.",
  },
  "journal-entries": {
    story: "Finance books the office rent accrual for November.",
    data: [
      { label: "Debit", value: "6100 · Rent expense · AED 15,000" },
      { label: "Credit", value: "2200 · Accrued expenses · AED 15,000" },
      { label: "Narration", value: "Al Fahidi Tower office rent, Nov 2026" },
    ],
    result: "Debits equal credits, so the entry posts.",
  },
  "general-ledger": {
    story: "Finance reads the sales account for November.",
    data: [
      { label: "Account", value: "4000 · Sales" },
      { label: "Opening", value: "AED 0" },
      { label: "Postings", value: "142 entries · AED 412,580" },
      { label: "Closing", value: "AED 412,580 Cr" },
    ],
    result: "Clicking INV-2026-00318's line opens the invoice behind it.",
  },
  "financial-statements": {
    story: "Management reviews November's profit.",
    data: [
      { label: "Revenue", value: "AED 412,580" },
      { label: "Cost of goods sold", value: "AED 331,900" },
      { label: "Gross profit", value: "AED 80,680 (19.6%)" },
      { label: "Expenses", value: "AED 61,200" },
      { label: "Net profit", value: "AED 19,480" },
    ],
    result: "The balance sheet balances and the figures can be exported to Excel or PDF.",
  },
  "corporate-tax": {
    story: "The company works out its Corporate Tax for 2025.",
    data: [
      { label: "Profit in the books", value: "AED 2,905,000" },
      { label: "Client entertainment", value: "AED 80,000, half added back: AED 40,000" },
      { label: "Fines", value: "AED 15,000 added back" },
      { label: "Losses of 2024", value: "AED 172,500" },
      { label: "Taxable income", value: "AED 2,787,500" },
    ],
    result: "AED 375,000 is taxed at 0% and AED 2,412,500 at 9%: AED 217,125, due with the return by 30 September 2026.",
  },
  "fixed-assets": {
    story: "The new delivery van is recorded as an asset.",
    data: [
      { label: "Asset", value: "Toyota Hiace van D-51907" },
      { label: "Cost", value: "AED 132,000" },
      { label: "Life", value: "5 years, straight line" },
      { label: "Monthly depreciation", value: "AED 2,200" },
    ],
    result: "Running depreciation each month posts AED 2,200 to depreciation expense.",
  },
  "finance-month-close": {
    story: "On 2 December the Finance Manager closes November.",
    data: [
      { label: "Reconcile the bank", value: "To do: Emirates NBD, 4 statement lines not matched" },
      { label: "Depreciate", value: "To do: AED 3,350 not posted yet" },
      { label: "Approve commission", value: "To do: Rahul, AED 3,686" },
      { label: "File the VAT return", value: "You confirm: Sep–Nov return due 28 Dec" },
    ],
    result: "Once the three steps are fixed on their pages, Check again shows them done and Lock up to 30 Nov 2026 locks November.",
  },
  "government-filings": {
    story: "On 21 January Gulf Electronics in Dubai opens Government filings.",
    data: [
      { label: "Salaries through WPS", value: "December 2026 · due 15 Jan · Late, 6 days" },
      { label: "VAT return (VAT 201)", value: "Oct–Dec 2026 · due 28 Jan · Due soon" },
      { label: "Figures for the return", value: "Output VAT AED 48,200 · input VAT AED 21,650 · net VAT to pay AED 26,550" },
      { label: "Mark filed", value: "Filed on 24 Jan · reference 230012345678 · paid AED 26,550" },
    ],
    result: "HR sends the SIF to the bank and marks WPS filed; finance files VAT 201 on EmaraTax, and both reminders go away.",
  },
  "management-pack": {
    story: "Gulf Electronics closes November on 5 December and prints the pack for its board meeting.",
    data: [
      { label: "Revenue", value: "AED 684,251, +12.1% on October" },
      { label: "Gross margin", value: "35.5%, +1.5 points" },
      { label: "Net profit", value: "AED 97,409, budget AED 75,000" },
      { label: "Commentary", value: "Written with AI, one sentence corrected, saved in English and Arabic" },
    ],
    result: "The directors get the same two pages in English and in Arabic, and spend the meeting on the questions at the end.",
  },
  "audit-pack": {
    story: "The FTA asks Gulf Electronics for its books from January to June 2026.",
    data: [
      { label: "Period", value: "1 Jan 2026 – 30 Jun 2026 (locked up to 30 Jun)" },
      { label: "General ledger", value: "1,842 entries, 5,960 lines" },
      { label: "Sales invoices", value: "412, all cleared with the e-invoicing provider" },
      { label: "VAT return", value: "2 quarters, net VAT due AED 61,240" },
    ],
    result: "One ZIP goes to the auditor the same day instead of a week of exports.",
  },
  "credit-score": {
    story: "Finance reviews credit limits before the new quarter.",
    data: [
      { label: "Customer", value: "Creek Side Electricals · 30 days terms · limit AED 50,000" },
      { label: "How they paid", value: "22 days late on average; 2 cheques bounced; AED 18,400 overdue 75 days" },
      { label: "Grade", value: "D (score 44)" },
      { label: "Suggested limit", value: "AED 9,000 (buys AED 9,000 a month × 2 × 0.5) · Lower it" },
    ],
    result: "Finance lowers the limit and asks for cheques to clear before the next big order.",
  },
  projects: {
    story: "Gulf Electronics fits out a villa and follows its cabling cost.",
    data: [
      { label: "Project", value: "VILLA12 · contract AED 180,000" },
      { label: "Cost code", value: "01 · Cabling, budget AED 40,000" },
      { label: "Bill", value: "AED 36,500 → VILLA12-01" },
      { label: "Progress claim", value: "Work AED 60,000 less 10% retention = AED 54,000 + VAT" },
    ],
    result: "Cabling shows 91.3% used and AED 3,500 left.",
  },
  budgets: {
    story: "Finance compares marketing spend with the budget.",
    data: [
      { label: "Account", value: "6400 · Marketing" },
      { label: "Budget Nov", value: "AED 12,000" },
      { label: "Actual Nov", value: "AED 14,350" },
      { label: "Variance", value: "AED 2,350 over (19.6%)" },
    ],
    result: "The over-spend is flagged for the management meeting.",
  },
  "expense-revenue": {
    story: "The office pays its DEWA electricity bill.",
    data: [
      { label: "Type", value: "Expense" },
      { label: "Account", value: "6200 · Utilities" },
      { label: "Amount", value: "AED 2,940 + VAT 147" },
      { label: "Paid from", value: "Emirates NBD current account" },
    ],
    result: "It posts at once: utilities up, bank down, VAT recoverable recorded.",
  },
  "tax-records": {
    story: "Finance checks November's VAT before filing.",
    data: [
      { label: "Output VAT", value: "AED 20,629.00" },
      { label: "Input VAT", value: "AED 13,940.40" },
      { label: "Net payable", value: "AED 6,688.60" },
    ],
    result: "These figures feed the VAT Return for the quarter.",
  },
  "chart-of-accounts": {
    story: "Finance adds an account for marketplace fees.",
    data: [
      { label: "Code", value: "6450" },
      { label: "Name", value: "Marketplace fees" },
      { label: "Type", value: "Expense" },
      { label: "Under", value: "6400 · Selling expenses" },
    ],
    result: "noon and Amazon fees can now be posted to 6450.",
  },
  "posting-accounts": {
    story: "At month-end, finance locks October so no one changes it.",
    data: [
      { label: "Locked up to", value: "31 Oct 2026" },
      { label: "Payment approval limit", value: "AED 50,000" },
      { label: "Sales posts to", value: "4000 · Sales" },
    ],
    result: "Any attempt to post into October is refused.",
  },
  "exchange-rates": {
    story: "A USD bill is due; finance enters today's rate.",
    data: [
      { label: "Currency", value: "USD → AED" },
      { label: "Rate", value: "3.6725" },
      { label: "Date", value: "13 Nov 2026" },
    ],
    result: "The USD 37,900 LC shows as AED 139,187.75 in the books.",
  },
  consolidation: {
    story: "Gulf Electronics owns 80% of a free zone company and reads November for both.",
    data: [
      { label: "Net profit", value: "AED 54,480" },
      { label: "Of which other shareholders", value: "AED 7,000" },
      { label: "Eliminations", value: "Sales AED −120,000, cost of sales AED −120,000" },
    ],
    result: "The sales between the two companies are out, and AED 47,480 of the profit is the owners'.",
  },
  "cost-centres": {
    story: "Costs are split between the warehouse and the showroom.",
    data: [
      { label: "Cost centres", value: "JAFZ Operations, Deira Showroom" },
      { label: "Example posting", value: "DEWA bill AED 2,940 → Deira Showroom" },
    ],
    result: "Reports show each location's own expenses.",
  },
  zatca: {
    company: "ABM",
    story: "Al Bina in Riyadh sends its invoices to ZATCA (Fatoora).",
    data: [
      { label: "Invoice", value: "INV-2026-00451 · AlRajhi Contracting" },
      { label: "Total", value: "SAR 28,750 incl. VAT 15%" },
      { label: "Status", value: "Cleared by ZATCA" },
      { label: "QR code", value: "Printed on the invoice" },
    ],
    result: "The invoice carries ZATCA's stamp and QR code; it can't be changed after clearing.",
  },
  "uae-einvoicing": {
    story: "Gulf Electronics sends its invoices through its accredited service provider.",
    data: [
      { label: "Provider", value: "Accredited ASP (connected)" },
      { label: "Invoice", value: "INV-2026-00318" },
      { label: "Status", value: "Sent · accepted" },
    ],
    result: "Emirates IT Mart receives the e-invoice through the UAE network.",
  },
  tcs: {
    story: "Pune Trading sells scrap to Om Metals for ₹1,18,000 with GST.",
    data: [
      { label: "Invoice", value: "₹1,18,000" },
      { label: "TCS at 2%", value: "₹2,360" },
      { label: "Om Metals pays", value: "₹1,20,360" },
    ],
    result: "Sales and GST show the invoice; ₹2,360 waits in TCS payable.",
  },  tds: {
    story: "Pune Trading pays Fit-out Works ₹47,200 for a bill with ₹7,200 GST, under section 194C.",
    data: [
      { label: "Taxed amount", value: "₹40,000" },
      { label: "Tax deducted", value: "₹800 (2%)" },
      { label: "The vendor is given", value: "₹46,400" },
    ],
    result: "The bill is paid by ₹47,200; ₹800 waits in TDS payable.",
  },  "eway-bills": {
    story: "Pune Trading sends goods worth ₹1,18,000 to Surat by truck, 450 km away.",
    data: [
      { label: "Invoice", value: "INV-202612-00031" },
      { label: "Vehicle", value: "MH12AB1234" },
      { label: "Distance", value: "450 km" },
    ],
    result: "The e-way bill is valid for 3 days, to midnight of the third.",
  },
  "india-einvoicing": {
    story: "Pune Trading issues an invoice to a registered business in Surat; its PIN code was missing.",
    data: [
      { label: "Invoice", value: "INV-202612-00031" },
      { label: "Filled in", value: "PIN code 395002" },
      { label: "Status", value: "IRN received" },
    ],
    result: "The invoice and its PDF show the IRN and the signed QR code.",
  },
};
