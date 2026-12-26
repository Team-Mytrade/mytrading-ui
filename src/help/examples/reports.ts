import type { HelpExample } from "../types";

// Examples for the reports (Reports topics in topics/general.ts). Sample data: Gulf Electronics Trading LLC,
// November 2026, matching the other examples (INV-2026-00318, PO-2026-0088 …).
export const REPORT_EXAMPLES: Record<string, HelpExample> = {
  "report-center": {
    story: "Fatima needs last month's sales by customer.",
    data: [
      { label: "Family", value: "Sales" },
      { label: "Report", value: "Sales Register" },
      { label: "Period", value: "1 – 30 Nov 2026" },
    ],
    result: "The report opens with a filter bar, Excel, PDF and Print.",
  },
  "report-builder": {
    story: "Ahmed wants November's invoices totalled by the custom field Region.",
    data: [
      { label: "Data", value: "Invoices and credit notes · This month" },
      { label: "Group by", value: "Region (custom field)" },
      { label: "Figures", value: "Count · Total of Total" },
    ],
    result: "Dubai 64 invoices AED 198,400 · Abu Dhabi 41 · Sharjah 37; saved and shared as Sales by region.",
  },
  "custom-dashboards": {
    story: "Fatima wants her Monday figures on one page.",
    data: [
      { label: "Tile 1", value: "Sales by region · Bars" },
      { label: "Tile 2", value: "Open quotations · A figure (18)" },
      { label: "Tile 3", value: "Top customers this month · Top rows" },
    ],
    result: "One page shows all three, each with what Fatima may see.",
  },
  "sales-register": {
    story: "Every sales invoice for November, one line each.",
    data: [
      { label: "INV-2026-00318", value: "14 Nov · Emirates IT Mart · AED 38,839.50" },
      { label: "INV-2026-00322", value: "16 Nov · Muscat Digital LLC · AED 18,495.00 (0% VAT)" },
      { label: "Total for November", value: "142 invoices · AED 412,580 before VAT" },
    ],
    result: "Exported to Excel for the auditors.",
  },
  "sales-analysis": {
    story: "Ahmed looks at November sales by category.",
    data: [
      { label: "Laptops & Computers", value: "AED 248,950 (60%)" },
      { label: "Mobiles & Tablets", value: "AED 121,300 (29%)" },
      { label: "Accessories", value: "AED 42,330 (11%)" },
    ],
    result: "Laptops drive the month; accessories are the place to grow.",
  },
  "open-orders": {
    story: "What has been ordered but not yet delivered.",
    data: [
      { label: "SO-2026-0124", value: "Emirates IT Mart · 7 × Galaxy A55 · on credit hold" },
      { label: "SO-2026-0126", value: "Bluewave Telecom · 20 × Anker charger · 12 left to send" },
    ],
    result: "The warehouse knows what to prepare next.",
  },
  "dispatched-not-invoiced": {
    story: "Finance looks for goods that left without an invoice.",
    data: [
      { label: "Dispatch", value: "SO-2026-0126 · 8 × Anker 65W Charger · 18 Nov" },
      { label: "Value", value: "AED 1,335.60" },
    ],
    result: "Fatima invoices it straight from the report.",
  },
  "quotation-conversion": {
    story: "How many quotations became orders in November.",
    data: [
      { label: "Quotations", value: "18 · AED 512,000" },
      { label: "Became orders", value: "11 · AED 318,400" },
      { label: "Conversion", value: "61% by count · 62% by value" },
    ],
    result: "Rahul converts best: 5 of his 6 quotations were won.",
  },
  "returns-refunds": {
    story: "November's returns, by reason.",
    data: [
      { label: "RR-2026-0009", value: "Al Noor · 2 × JBL Flip 6 · defective · AED 942.90 refunded" },
      { label: "Total returns", value: "3 · AED 2,310.40" },
    ],
    result: "Most returns are speakers; quality is raised with the vendor.",
  },
  "secondary-sales": {
    story: "A building supplies distributor checks what its dealers sold on to shops in November.",
    data: [
      { label: "Gulf Traders", value: "2 of 2 months sent · 14 shops · 6 products" },
      { label: "Cement 50 kg", value: "1,200 bags bought from us · 1,050 sold on to shops" },
      { label: "Not reported", value: "Al Noor Hardware · October 2026" },
    ],
    result: "The sales person calls Al Noor Hardware about October; dealers still hold about a week of cement.",
  },
  "till-report": {
    story: "The store manager reviews November at the two Deira tills.",
    data: [
      { label: "Front counter T1", value: "1,284 sales · AED 96,420 · margin 23.6 %" },
      { label: "Cashier Rahul", value: "4 shifts short, AED 87.50 in all" },
      { label: "Price overrides", value: "11, all approved by the supervisor Sara" },
    ],
    result: "Rahul's shortages are discussed and his cash is counted mid-shift for a week.",
  },
  "profit-bridge": {
    story: "The owner asks why November earned less than October.",
    data: [
      { label: "Net profit", value: "AED 31,200 in October · AED 24,900 in November" },
      { label: "Discounts", value: "-4,100, most of it on Lenovo ThinkPad E14" },
      { label: "Delivery and vehicles", value: "-2,200" },
    ],
    result: "Discounts on the ThinkPad are capped and the courier contract is renegotiated.",
  },
  "price-volume-mix": {
    story: "Sales grew in November but the margin did not.",
    data: [
      { label: "Volume", value: "+5,300" },
      { label: "Product mix", value: "-3,900 (more laptops, fewer accessories)" },
      { label: "Cost of goods a unit", value: "-1,600" },
    ],
    result: "Sales people offer an accessory with every laptop.",
  },
  "gross-margin": {
    story: "Finance checks the margin on November's sales.",
    data: [
      { label: "Lenovo ThinkPad E14", value: "Sold 3,699 · cost 2,950 · margin 20.2%" },
      { label: "Anker 65W Charger", value: "Sold 159 · cost 95 · margin 40.3%" },
      { label: "Whole month", value: "AED 80,680 · 19.6%" },
    ],
    result: "Accessories earn the highest margin per sale.",
  },
  "purchase-register": {
    story: "Every vendor bill for November.",
    data: [
      { label: "SGE/INV/77120", value: "Samsung Gulf · AED 52,920" },
      { label: "554018", value: "Ingram Micro Gulf · AED 15,487.50" },
      { label: "Total", value: "AED 298,744.50" },
    ],
    result: "Matched against the VAT input claimed.",
  },
  "purchase-analysis": {
    story: "Who the company bought the most from this quarter.",
    data: [
      { label: "Samsung Gulf Electronics FZE", value: "AED 214,300" },
      { label: "Ingram Micro Gulf FZE", value: "AED 168,900" },
      { label: "Redington Gulf FZE", value: "AED 139,200" },
    ],
    result: "Purchase uses it to negotiate better terms with Samsung.",
  },
  "open-purchase-orders": {
    story: "What has been ordered from vendors but not yet arrived.",
    data: [
      { label: "PO-2026-0088", value: "Samsung Gulf · 2 of 50 Galaxy A55 still to come" },
      { label: "PO-2026-0091", value: "Redington · 40 HP ProBook · at sea, ETA 28 Nov" },
    ],
    result: "Sales can promise dates based on what's on the way.",
  },
  "received-not-billed": {
    story: "Goods received but no vendor bill yet.",
    data: [
      { label: "GRN-2026-0110", value: "30 × Dell 27\" Monitor · AED 29,400 · 9 days" },
    ],
    result: "Finance asks Redington for the missing bill.",
  },
  "vendor-performance": {
    story: "How reliable the vendors were this quarter.",
    data: [
      { label: "Samsung Gulf", value: "On time 92% · returns 4%" },
      { label: "Ingram Micro Gulf", value: "On time 98% · returns 0%" },
    ],
    result: "Ingram is preferred for urgent orders.",
  },
  "sales-forecast": {
    story: "What the pipeline should bring this quarter.",
    data: [
      { label: "November", value: "6 open deals · AED 412,000 · weighted AED 158,600" },
      { label: "December", value: "4 open deals · AED 260,000 · weighted AED 141,000" },
      { label: "Close date passed", value: "3 deals · AED 48,500" },
    ],
    result: "The sales manager asks for new close dates on the three late deals before the weekly meeting.",
  },
  "sales-team": {
    story: "How each sales person did this quarter.",
    data: [
      { label: "Asha Khan", value: "18 leads · 39% converted · 5 won · AED 186,000 · win rate 63%" },
      { label: "Ravi Menon", value: "22 leads · 18% converted · 2 won · AED 54,000 · win rate 29%" },
    ],
    result: "Ravi gets help qualifying leads before turning them into deals.",
  },
  "crm-team-results": {
    story: "How the sales teams did this quarter.",
    data: [
      { label: "Sales", value: "58 leads · 31% converted · 11 won · AED 402,000" },
      { label: "Dubai", value: "40 leads · 35% converted · 8 won · AED 318,000" },
      { label: "Northern Emirates", value: "15 leads · 20% converted · 2 won · AED 61,000" },
      { label: "Sales itself", value: "3 leads · 33% converted · 1 won · AED 23,000" },
    ],
    result: "Nora's team gets two of the next exhibition's lead lists.",
  },
  "crm-territory-results": {
    story: "How the territories did this quarter.",
    data: [
      { label: "Dubai", value: "31 leads · 35% converted · 6 won · AED 214,000" },
      { label: "Northern Emirates", value: "9 leads · 22% converted · 1 won · AED 26,000" },
      { label: "No territory", value: "7 leads from Oman" },
    ],
    result: "Oman gets a territory of its own.",
  },
  "lead-sources": {
    story: "Which sources brought business this year.",
    data: [
      { label: "Exhibition", value: "64 leads · 22% converted · AED 520,000 won" },
      { label: "Website", value: "130 leads · 6% converted · AED 140,000 won" },
    ],
    result: "Marketing books GITEX again and reviews what the website form asks.",
  },
  "tender-results": {
    story: "The tenders decided this year.",
    data: [
      { label: "Win rate", value: "40% · 4 won, 6 lost" },
      { label: "Alpha Electric", value: "Met 5 times · they won 4 · −8% against our price" },
      { label: "Why lost", value: "Price 5, delivery time 1" },
    ],
    result: "Alpha is 8% cheaper on average, so the estimator asks the cable vendors for tender prices before the next bid.",
  },
  "win-loss": {
    story: "Why deals were lost this quarter.",
    data: [
      { label: "Won", value: "9 deals · AED 312,000 · 45%" },
      { label: "Price", value: "6 deals · 55% of those lost" },
      { label: "Delivery time", value: "3 deals · 27%" },
    ],
    result: "Purchasing looks for a second supplier with shorter lead times.",
  },
  "crm-activity": {
    story: "How the sales team worked this month, against 20 calls and 5 meetings a week each.",
    data: [
      { label: "Fatima Khan", value: "92 calls · 107% · 21 meetings · 98%" },
      { label: "Joseph Haddad", value: "41 calls · 48% · 6 overdue tasks" },
      { label: "Busiest week", value: "Week of 9 Nov: 64 calls, 15 meetings" },
    ],
    result: "The sales manager sits with Joseph to clear his overdue follow-ups.",
  },
  "crm-documents": {
    story: "Which customer documents need renewing in the next 60 days.",
    data: [
      { label: "Trade licence · Gulf Steel Trading", value: "Expired 3 days ago" },
      { label: "VAT certificate · Emirates IT Mart", value: "Expires in 21 days" },
      { label: "Contract · Bluewave Telecom (deal)", value: "Expires in 54 days" },
    ],
    result: "Sales asks Gulf Steel for the renewed licence before the next order is invoiced.",
  },
  "ticket-report": {
    story: "Asha wants to know how fast November's tickets were handled.",
    data: [
      { label: "Tickets opened", value: "48 · 6 still open" },
      { label: "First answer", value: "2.5 h (average 4 h)" },
      { label: "Time to resolve, by category", value: "Repair 3.2 days · Question 6 h" },
    ],
    result: "Repairs take longest; she moves the installation tickets to Omar so the technicians catch up.",
  },
  "visit-report": {
    story: "Huda goes through November's visits before the team meeting.",
    data: [
      { label: "Visits planned", value: "164 · 9 cancelled" },
      { label: "Visits made", value: "91% · 141 of the 155 due" },
      { label: "Time on site", value: "28 min (average 34 min)" },
      { label: "Missed, by person", value: "Ravi 9 · Maria 3 · Omar 2" },
    ],
    result: "Ravi's round is too long: she gives his six customers in Sharjah to Omar.",
  },
  "day-book": {
    story: "Everything posted on 14 November.",
    data: [
      { label: "INV-2026-00318", value: "Sales AED 36,990 · VAT 1,849.50" },
      { label: "RCPT-2026-0209", value: "Bluewave Telecom · AED 8,200" },
      { label: "Entries that day", value: "23" },
    ],
    result: "Finance checks the day was posted completely.",
  },
  "cash-bank-book": {
    story: "Money in and out of the main bank account in November.",
    data: [
      { label: "Account", value: "Emirates NBD current account" },
      { label: "Opening", value: "AED 241,380.40" },
      { label: "In / out", value: "AED 402,118.00 / AED 374,870.70" },
      { label: "Closing", value: "AED 268,627.70" },
    ],
    result: "The closing matches the reconciled bank balance.",
  },
  "receipts-payments": {
    story: "Where November's money came from and went.",
    data: [
      { label: "Received from customers", value: "AED 402,118" },
      { label: "Paid to vendors", value: "AED 284,920" },
      { label: "Paid for expenses", value: "AED 89,950.70" },
    ],
    result: "More came in than went out this month.",
  },
  "customer-ledger": {
    story: "Everything with Emirates IT Mart this year.",
    data: [
      { label: "14 Nov", value: "INV-2026-00318 · Dr 38,839.50" },
      { label: "02 Dec", value: "RCPT-2026-0211 · Cr 38,839.50" },
      { label: "Balance", value: "AED 0" },
    ],
    result: "Sent to the customer as a statement.",
  },
  "vendor-ledger": {
    story: "Everything with Samsung Gulf this year.",
    data: [
      { label: "Bill SGE/INV/77120", value: "Cr 52,920" },
      { label: "Debit note PRT-2026-0005", value: "Dr 2,205" },
      { label: "Payment", value: "Dr 50,715" },
      { label: "Balance", value: "AED 0" },
    ],
    result: "Agrees with Samsung's own statement.",
  },
  "expenses-by-account": {
    story: "November's expenses by account.",
    data: [
      { label: "6000 Salaries", value: "AED 486,400" },
      { label: "6100 Rent", value: "AED 15,000" },
      { label: "6200 Utilities", value: "AED 2,940" },
      { label: "6400 Marketing", value: "AED 14,350" },
    ],
    result: "Marketing is over budget this month.",
  },
  "delivery-cost": {
    story: "November's own-fleet delivery cost, by vehicle.",
    data: [
      { label: "DXB-3-24680 (Isuzu NPR)", value: "38 trips, 1,240 km, 112 deliveries, AED 9,860 → AED 88 a delivery" },
      { label: "DXB-7-11223 (Hino van)", value: "29 trips, 610 km, 96 deliveries, AED 4,320 → AED 45 a delivery" },
      { label: "Failed", value: "11 of 208 (5.3%)" },
    ],
    result: "The truck costs twice as much per drop: give it the bulk orders and the van the small ones.",
  },
  "failed-deliveries": {
    story: "Why November's deliveries came back.",
    data: [
      { label: "Customer closed", value: "6 (55%)" },
      { label: "Wrong address", value: "3 (27%)" },
      { label: "Sent again", value: "9 of 11; re-delivery cost about AED 790" },
    ],
    result: "Call ahead before deliveries to shops that close at noon on Friday.",
  },
  "fuel-co2": {
    story: "November's fuel and CO2, by vehicle.",
    data: [
      { label: "DXB-3-24680 (Isuzu NPR, diesel)", value: "1,240 km × 14.2 L / 100 km = 176 L → 474.9 kg CO2, 4.24 kg a delivery" },
      { label: "DXB-7-11223 (Hino van, diesel)", value: "610 km × 9.5 L / 100 km = 58 L → 156.3 kg CO2, 1.63 kg a delivery" },
      { label: "Not counted", value: "3 trips without GPS km" },
    ],
    result: "The truck gives 2.6 times the CO2 per delivery: put the small drops on the van, and have its driver keep Driver Mode on.",
  },
  "co2-statement": {
    story: "Gulf Mart asks for the CO2 of its deliveries in 2026, for its own report.",
    data: [
      { label: "2026", value: "1,180 kg CO2 · 312 deliveries · 3.78 kg a delivery" },
      { label: "2025", value: "1,240 kg CO2 · 296 deliveries · 4.19 kg a delivery" },
      { label: "Not included", value: "18 deliveries by Express Logistics" },
    ],
    result: "Each delivery gave 9.8% less CO2 than in 2025. The one-page PDF goes to Gulf Mart with the method and the factors on it.",
  },
  headcount: {
    story: "How many people work where.",
    data: [
      { label: "Total", value: "54" },
      { label: "Joined in November", value: "2 (Omar Haddad, Joseph D'Souza)" },
      { label: "Left in November", value: "1 (Maria D'Souza)" },
    ],
    result: "Headcount is up by one on October.",
  },
  "payroll-register": {
    story: "Each employee's pay for November.",
    data: [
      { label: "Joseph D'Souza", value: "Gross 8,000 · deductions 266.67 · net 7,733.33" },
      { label: "Totals", value: "Gross 486,400 · net 482,550" },
    ],
    result: "Matches the payroll run and the WPS file.",
  },
  "overtime-absence": {
    story: "The warehouse's overtime keeps growing during the Ramadan rush.",
    data: [
      { label: "Warehouse, March", value: "AED 14,200 overtime · 410 hours" },
      { label: "Budget", value: "AED 9,000 a month: AED 5,200 over" },
      { label: "Sick leave cost", value: "AED 2,350 · 11 days" },
    ],
    result: "Two seasonal pickers are hired for the next rush instead of more overtime.",
  },
  "leave-balances": {
    story: "Who has leave left at the end of November.",
    data: [
      { label: "Joseph D'Souza", value: "Annual 22 · sick 15" },
      { label: "Fatima Khan", value: "Annual 8 · sick 12" },
    ],
    result: "HR reminds Fatima to plan her leave before carry-forward limits apply.",
  },
  "near-expiry": {
    story: "A pharmacy distributor checks which batches expire before they sell.",
    data: [
      { label: "Nitrile Gloves M, batch B-2611", value: "40 boxes, expires in 18 days" },
      { label: "Expired stock", value: "AED 1,260" },
    ],
    result: "The gloves go to the next hospital order first; the expired batch is written off.",
  },
  "stock-loss": {
    story: "The owner asks why stock keeps going missing at the Deira store.",
    data: [
      { label: "Stock lost in November", value: "AED 3,480 (damaged AED 1,950, count difference AED 1,130)" },
      { label: "Stock found", value: "AED 410" },
      { label: "Most lost by", value: "Deira store · night shift counts" },
    ],
    result: "Damaged cartons point to the racking; the count differences go back to the store manager.",
  },
  "count-accuracy": {
    story: "After three months of cycle counts the owner asks whether the stock figures can be trusted.",
    data: [
      { label: "Counted right", value: "94.2% (1,130 of 1,200 counts)" },
      { label: "By class", value: "A 98.1% · B 95.0% · C 91.3%" },
      { label: "By warehouse", value: "Jebel Ali 96.8% · Deira 88.4%" },
      { label: "Net", value: "AED −2,140" },
    ],
    result: "Deira's receiving is looked at first; the A items there are counted every 14 days for a while.",
  },
  "stock-aging": {
    story: "How long stock has been sitting.",
    data: [
      { label: "Dell 27\" Monitor P2723D", value: "6 units over 120 days" },
      { label: "Value over 90 days", value: "AED 14,720" },
    ],
    result: "Sales runs a monitor offer to clear the old units.",
  },
  "abc-analysis": {
    story: "Which products matter most by sales value.",
    data: [
      { label: "A (70% of value)", value: "ThinkPad E14, HP ProBook, Galaxy A55" },
      { label: "B (20%)", value: "iPad, Dell Monitor" },
      { label: "C (10%)", value: "Mouse, Charger, Speaker" },
    ],
    result: "A items get the tightest stock checks and reorder levels.",
  },
  "inventory-report": {
    story: "The warehouse manager needs stock value by warehouse.",
    data: [
      { label: "Jebel Ali Main Warehouse", value: "AED 612,450" },
      { label: "Deira Showroom Store", value: "AED 48,230" },
    ],
    result: "Exported as PDF for the insurance renewal.",
  },
  "gst-summary": {
    story: "Pune Trading prepares its GST returns for November 2026.",
    data: [
      { label: "Registered customers, Maharashtra, 18%", value: "₹ 4,00,000 · CGST 36,000 · SGST 36,000" },
      { label: "Registered customers, Gujarat, 18%", value: "₹ 1,50,000 · IGST 27,000" },
      { label: "Credit note, Maharashtra, 18%", value: "₹ −10,000 · CGST −900 · SGST −900" },
    ],
    result: "Both views are exported to Excel and the figures entered on the GST portal.",
  },
  "gst-returns": {
    story: "Pune Trading files for November 2026 and checks its input tax.",
    data: [
      { label: "GSTR-1, registered customers", value: "42 documents · ₹ 5,50,000 · CGST 36,000 · SGST 36,000 · IGST 27,000" },
      { label: "GSTR-2B, matched", value: "31 bills · tax 64,800" },
      { label: "GSTR-2B, only in your books", value: "Kochi Pipes K-7 · tax 9,000" },
    ],
    result: "The JSON is uploaded on the GST portal, and Kochi Pipes is asked to report K-7 before its tax is claimed.",
  },
  "vat-return": {
    story: "Finance prepares the VAT return for Oct – Dec 2026.",
    data: [
      { label: "Box 1a Standard rated, Dubai", value: "AED 1,184,200 · VAT 59,210" },
      { label: "Box 3 Zero rated", value: "AED 52,300" },
      { label: "Box 9 Standard rated expenses", value: "AED 772,400 · VAT 38,620" },
      { label: "Net VAT due", value: "AED 20,590" },
    ],
    result: "The figures are copied into the FTA EmaraTax portal and the quarter is locked.",
  },
};
