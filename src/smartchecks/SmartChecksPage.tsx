import { useEffect, useState } from "react";
import axios from "axios";
import { ShieldCheck } from "lucide-react";
import PageMeta from "../components/common/PageMeta";
import PageBreadcrumb from "../components/common/PageBreadCrumb";
import { ToasterService } from "../Services/ToasterService";
import { errorText } from "../access/accessApi";
import { formatDateTime } from "../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { t } from "../i18n/i18n";
import { st } from "./smartCheckWords";

const API = "/v1/api/user/company/smart-checks";

interface Settings { all: string[]; on: string[]; orderTimes: number; pricePercent: number; changedBy: string | null; changedAt: string | null }

// In the order the server lists them; what each looks at and where its result is seen
const CHECKS: { id: string; name: string; about: string; where: string }[] = [
  { id: "crm.lead-scoring", name: "Lead scoring", where: "Leads, as a Score column and in each lead's details",
    about: "Gives every open lead a grade A, B or C and a score out of 100, with the reasons: source, country and value as they did in your own won and lost leads, then status, recent contact, an open deal and how long it has been quiet." },
  { id: "crm.next-best-action", name: "Better next steps", where: "Leads, Deals and Customer health, as the Next step, and on the lead, deal and customer",
    about: "Looks at more before it suggests the next step: a customer waiting for an answer, a quotation that expired, is about to or was never sent, a deal much longer in its stage than the ones you won, a missed promise to pay and the lead's grade. Shows up to two other things worth doing, and adds the suggestion to the deal. Do these first, on My day and Deals, lists your own most important steps. Not now hides a step for everyone for some days. It sends and changes nothing." },
  { id: "crm.meeting-brief", name: "Meeting brief", where: "On the customer, lead, deal, a planned visit and My day, as the Brief button",
    about: "Puts what you need before a call or visit on one page: up to five things to talk about, the last contact, open orders, unanswered quotations, late money, tickets, deals and what they usually buy. Everyone sees only what they may open already. It sends, changes and stores nothing." },
  { id: "crm.call-notes", name: "Call and visit notes", where: "After checking out of a visit, adding an interaction, Record Communication on Customers, or a call or meeting marked done in My day",
    about: "Reads the note just saved and suggests what to do next: follow-up tasks, a promise to pay and a new close date or value for the deal, each with the words it came from. The person changes, leaves out or saves them; the note stays as written. Works by fixed rules in English, Arabic and common Hindi words, without AI." },
  { id: "crm.sentiment", name: "Tone alerts", where: "Service tickets, Interactions, Customer health, and on the customer, lead and contact",
    about: "Marks customers who write that they are unhappy, or that they may leave, in WhatsApp, email and tickets of the last 30 days, with their own words. Dealt with or Not a complaint takes the mark away for everyone. Works by fixed rules in English, Arabic and common Hindi words, without AI; it can be wrong. Whoever looks after them gets an alert, once a conversation in 7 days. With Better next steps and Meeting brief on, it comes first there too. The health score doesn't change, and nothing goes to the customer." },
  { id: "portal.product-search", name: "Search in plain words", where: "Quotations, Sales Orders without a quotation, Rep Mode and the customer portal, when a product is searched for",
    about: "Finds products by words in any order, in English or Arabic, also with a typing mistake: \"red cable 10 mm\" finds Cable 10mm Red. They are listed under Also close, below the usual matches, and are never picked by themselves. A wrong size is never shown; an amount no product has, such as 100 m, is left out and named, and staff can fill it in with one tap. Words your team chose a product for in Quote from a request find it too. Works by fixed rules, no AI." },
  { id: "portal.assistant", name: "Questions in the customer portal", where: "Customer portal, under Ask",
    about: "Customers and dealers ask about their own orders, invoices, payments, statement and rebates in their own words, and AI (Claude, by Anthropic) answers from their account alone. It changes nothing and never sees another customer. An answer with a number that isn't in their account is held back, and they are sent to the lists or to Support. At most 20 questions a day for each contact, and all customers together use at most half of your plan's AI uses for the month. Each question is in the Audit Log. Needs AI features on." },
  { id: "sales.margin-guard", name: "Margin guard", where: "Sales Orders, when an order is confirmed",
    about: "Shows the lines of a sales order that fall below your margin floor (set in Pricing rules), and the price that keeps it." },
  { id: "sales.order-check", name: "Unusual order check", where: "Sales Orders, when an order is confirmed",
    about: "Compares an order with the customer's last twelve months: quantity, total, new item, new address, short notice." },
  { id: "sales.cross-sell", name: "Items sold together", where: "Quotations, and Sales Orders without a quotation, under the lines",
    about: "Suggests products often ordered together with those on the form, from your last twelve months of orders, and similar products when one is short of stock. One click adds it." },
  { id: "purchase.vendor-scorecard", name: "Vendor scorecard", where: "Requests for Quotation, above the comparison",
    about: "On-time delivery, rejected and returned goods and the price trend of each vendor asked for a quote, with a grade." },
  { id: "purchase.price-variance", name: "Price variance alert", where: "Purchase Orders, in the details; Purchase Invoices, when a bill is opened",
    about: "Flags purchase order prices above what the item usually costs, and vendors' bills above what they usually bill." },
  { id: "purchase.negotiation-brief", name: "Negotiation brief", where: "RFQ page, above the vendor scorecards",
    about: "Before an RFQ round, shows what each item cost before (last, lowest and typical price of the last 12 months, rising or falling), how big this order is against the usual one, and a target and walk-away price, with the quotes already in put against them. From your own purchase orders; no market index; it changes nothing." },
  { id: "purchase.spend-analysis", name: "Spend analysis", where: "Purchase Orders, the Spend analysis button",
    about: "The last 90 days of purchase orders: orders that look split to stay under an approval limit, the same item bought from several vendors at prices far apart, buying above an approved rate contract, and where the money went by category and vendor." },
  { id: "inventory.count-picks", name: "Stock count picks", where: "Stock Count, once a warehouse is chosen",
    about: "Chooses what to count next in a warehouse, with the reasons: the most valuable items, past differences, how much an item moves and when it was last counted." },
  { id: "inventory.abc-xyz", name: "Stock classes", where: "ABC Analysis, above the table",
    about: "Sorts items by value and by how steadily they sell over the last 52 weeks, says how to stock each class, and how long the stock of each item lasts." },
  { id: "platform.sign-in-signals", name: "Unusual sign-ins", where: "Audit Log, at the top",
    about: "Points out 5 or more refused sign-ins within an hour and whether the person then got in, one address trying several people, and sign-ins from a network new to the person and the company. It blocks nobody." },
  { id: "service.warranty-check", name: "Warranty claim check", where: "Service Tickets, on a ticket with a serial number",
    about: "Holds a complaint, repair or return against the serial number, its sale, the warranty dates and earlier claims, and flags repeats. You decide." },
  { id: "service.parts-forecast", name: "Spare parts forecast", where: "Service Tickets, on each ticket and under the list",
    about: "Lets people note the parts used on a ticket, and works out how many of each the next 90 days will probably need, against the free stock. Counts whether more or fewer units are with customers." },
  { id: "service.sla-risk", name: "Service level risk", where: "Service Tickets, above the list",
    about: "Points out running tickets that will probably miss their time to resolve: tickets like them usually took longer, the person working on them has too many due first, or nobody has them. Names a colleague who has room." },
  { id: "service.ticket-fields", name: "Ticket details from the message", where: "Service Tickets, on a ticket and on New ticket",
    about: "Reads the serial number, product and problem from the customer's email, WhatsApp or portal message and offers them for fields still empty. Serial numbers are held against your sales and stock. A person fills them in." },
  { id: "service.knowledge-articles", name: "Articles from solved tickets", where: "Knowledge base, at the top",
    about: "Points out problems solved three times or more in the last 12 months that no knowledge base article covers. Write the article yourself, or let AI draft it from those tickets when you ask. A person reads, saves and publishes it; customers never see it." },
  { id: "service.ticket-triage", name: "Ticket sorting and earlier answers", where: "Service Tickets, above the list and on each ticket",
    about: "Reads what the customer wrote and suggests the ticket's type and a higher priority: danger, stopped work, a hurry, or the same trouble again. On a ticket, shows solved ones like it and what was answered. A person decides and sends." },
  { id: "service.amc-renewal", name: "Contract renewal risk", where: "Maintenance Contracts, above the list",
    about: "Points out maintenance contracts ending within 90 days that may not be renewed: late invoices, complaints, a ticket open for long, a contract nobody used, or an earlier one the customer let end. Drafts a renewal offer to copy." },
  { id: "edition.cut-plan", name: "Cut plan", where: "Batches, at the top",
    about: "For cables and anything else sold in cut lengths: says which drum to cut each length from, so that few short ends are left and full drums stay whole. Each batch counts as one drum. It changes no stock." },
  { id: "inventory.reorder-levels", name: "Reorder levels to review", where: "Reorder Suggestions, under the settings (one row per product and warehouse)",
    about: "Proposes a reorder level, a maximum and safety stock for each product in each warehouse from that warehouse's own weekly sales and how evenly the vendor delivers, and flags levels that are missing, too low or too high. Use sets the proposed level; nothing else changes." },
  { id: "purchase.late-risk", name: "Purchase orders likely late", where: "Purchase Orders, above the list",
    about: "Judges each open purchase order against how late its vendor's goods usually arrive (the last 12 months' receipts), lists the ones likely to arrive after their expected date, and names the customer orders waiting for the same products. It changes nothing." },
  { id: "sales.target-forecast", name: "Month-end sales against target", where: "Sales Targets, at the top",
    about: "Forecasts where this month's sales will end for each sales person with a revenue target, from this month's pace and the last 13 weeks' sales with their busy days, and what each needs a selling day to reach the target. Branches are forecast too. It changes nothing." },
  { id: "reports.targets", name: "Suggested targets", where: "Sales Targets, under the month-end forecast",
    about: "Suggests a realistic revenue target for each sales person for a coming month: the average of their last 3 full months, adjusted for how that month usually sells (from up to 24 months of the company's sales), with a likely range, last year's same month, how often they met past targets, and whether a target already set is low, fair or a stretch. Use saves a suggestion as the target; nothing else changes." },
  { id: "reports.highlights", name: "Unusual numbers in reports", where: "Every Report Center report, beside Excel",
    about: "Marks figures far from the usual level in reports by month, week or day, documents far larger than usual in registers, and odd changes in reports compared with another period. Worked out from the rows on screen; nothing leaves the company." },
  { id: "delivery.where-is-my-order", name: "Where is my order", where: "A customer's WhatsApp or email conversation, above the answer box",
    about: "When a customer asks where their order is, shows where their orders stand and when they should arrive, and writes a reply in their language into the answer box. A person reads and sends it." },
  { id: "delivery.late-risk", name: "Late delivery risk", where: "Delivery Runs, at the top",
    about: "Checks every open stop of today's and tomorrow's runs against what the customer was promised (the delivery window, else the plan plus 30 minutes), adding the usual delay of past runs to runs not started yet, and drafts a notice in the customer's language for the stops expected late. It sends nothing." },
  { id: "inventory.transfers", name: "Move stock between branches", where: "Demand Forecast, at the top",
    about: "Compares each branch's free stock with its seasonal forecast for your days of cover, and suggests moving stock from branches with more than enough to those that will run short. A sender always keeps its own need plus a quarter. It moves nothing." },
  { id: "inventory.slow-stock", name: "What to do with slow stock", where: "Stock Aging, under the cards",
    about: "For each product with slow stock: move it to a warehouse that sells it, return what was bought lately and not sold since, or discount the rest by about what keeping it would cost (the holding cost rate). It moves, prices and returns nothing." },
  { id: "inventory.expiry-actions", name: "Expiry actions", where: "Near Expiry, above the batches",
    about: "For batches near or past expiry, works out how many won't sell in time at each warehouse's pace, and suggests moving them to a warehouse that sells them, returning them to the vendor, a discount, or a write-off. Who might buy lists customers who bought the product before, for people who may see sales orders." },
  { id: "sales.credit-hold-advice", name: "Credit hold advice", where: "Sales Orders, when releasing a credit hold, and Approvals",
    about: "For an order on credit hold, works out the lines that fit the credit left for a part delivery and the advance that would cover the rest, and suggests releasing, delivering part, or asking for the advance." },
  { id: "sales.win-price", name: "Win price per line", where: "Quotations, under the lines",
    about: "For each quotation line, suggests the price from what this customer accepted before, or the usual accepted price, kept below prices that were turned down, and says when the line's price is far from them." },
  { id: "purchase.requisition-from-note", name: "Requisition from a note", where: "Purchase Requisitions, on a new or draft requisition, above the items",
    about: "Reads what is needed, typed, pasted or said, such as \"20 bags cement and 5 rolls red cable 10 mm by Sunday\", and proposes the lines, the date and the place. Clear lines are ticked; for the others it asks which product, unit or quantity. Nothing is saved or submitted by it, and the note isn't kept. Works by fixed rules in English and Arabic, no AI." },
  { id: "edition.boq-reading", name: "BOQ reading", where: "Quote from a request (an Excel, CSV or PDF file, a photo, or pasted rows), Quotations and the BOQ of a tender",
    about: "Reads a contractor's bill of quantities, from Excel, CSV, a PDF, a photo or rows pasted from a sheet, into sections and items. You choose the sections, check the products found, and open them as a quotation or keep them as a tender's BOQ. The quotation prints the client's sections and item numbers, and its rates can be filled into the client's own Excel. Titles, totals, lump sums and hidden rows are kept apart and shown. Works by fixed rules in English and Arabic, no AI. Only a PDF or photo is first copied by AI, when AI is on for your company; its quantities are looked up in the PDF's own text. The file isn't kept." },
  { id: "trade.landed-estimate", name: "Expected landed cost", where: "Purchase Orders, in an order's details, and Inbound Shipments, in a shipment",
    about: "Before the goods arrive, shows what each item is expected to cost in your store: the vendor's price plus freight, insurance, customs duty and clearing, from your own earlier shipments and duty rates. A freight quote can be typed in. It changes no stock value, account, order or price, and saves nothing. Works by fixed rules, no AI." },
  { id: "purchase.vendor-suggestion", name: "Vendor suggestion", where: "Requests for Quotation, under Vendors to ask",
    about: "For the products on a request for quotation, suggests vendors to ask from your purchase orders: who sold you these products, then who sold you similar ones, better vendor scorecards first." },
  { id: "ap.payment-run", name: "Payment run advice", where: "Vendor Payments, at the top",
    about: "Suggests this week's vendor payments: overdue bills first, then early-payment discounts that end this week, then bills due this week, as far as the cash above your minimum balance goes." },
  { id: "field.visit-plan", name: "Day plan for each rep", where: "CRM → My day, under Today's visits",
    about: "Chooses up to eight visits for today from visits planned, customers not seen for a month, quotations waiting for an answer and overdue invoices, and puts them in route order from your last check-in." },
  { id: "project.go-no-go", name: "Bid or no bid", where: "CRM → Tenders, a tender's Details while it is being prepared",
    about: "Scores a tender being prepared out of 100 on fit, margin, past wins, capacity and time left, and says bid, think it over or don't bid." },
  { id: "project.boq-pricing", name: "Prices from earlier tenders", where: "CRM → Tenders, a tender's Pricing tab while it is being prepared",
    about: "Suggests a cost and markup for each BOQ line without a cost from your earlier tenders: the same product, the same description or a similar one; markups from tenders you won." },
  { id: "inventory.count-explain", name: "Count difference explained", where: "Inventory → Cycle counts, deciding on a difference",
    about: "Says what may explain a cycle count's difference: goods picked not shipped, receipts not in stock yet, documents booked just before the count, another unit, or a product counted in its place." },
  { id: "project.variation-impact", name: "Variation cost and time", where: "Projects → Billing, writing or opening a draft variation",
    about: "Before a variation order is approved, estimates what it would cost (from the project's planned cost share and how its costs run), the margin it leaves and the days it adds at the project's pace." },
  { id: "crm.campaign-audience", name: "Campaign audience", where: "Campaigns, above the list (for people who may make campaigns)",
    about: "Suggests the customers for five goals: win back, keep, reorder, second order and something new. For each it shows how many such customers bought within 30 days in the last year, after a campaign and without one. It makes a segment only when you press the button, and sends nothing." },
  { id: "crm.win-chance", name: "Learned win chance", where: "Deals, at the top (for people who see all deals)",
    about: "Works out each pipeline stage's chance of winning from your own deals won and lost in the last two years, beside the fixed percentage, and weighs the open pipeline both ways. It changes no deal or stage." },
  { id: "crm.pipeline-forecast", name: "Pipeline forecast", where: "Deals, above the list, under the learned win chance (for people who see all deals)",
    about: "Adds up the value likely won this month, next month, this quarter and next quarter: deals already won, plus each open deal's value times the win chance learned for its stage, moved later by how late each rep's deals are usually won. Shows it per rep and lists the deals that will likely slip out of this month. It changes no deal." },
  { id: "crm.contact-timing", name: "Best time to call", where: "Tasks, at the top",
    about: "Learns when each customer or lead is usually reached, from the last year's WhatsApp and email they sent, calls and meetings logged and call tasks done on their day, and lists the call follow-ups of the next two weeks (and overdue ones) set outside that time, with a better time. Move changes only the follow-up's time." },
  { id: "crm.lost-reasons", name: "Lost deal themes", where: "Reports, on Win / Loss Reasons (for people who see all deals)",
    about: "Groups the deals lost in the last 15 months by why, from the reason picked and the words in the note, and shows what is rising, which product, sales person or competitor stands out, and who won instead. A second box does the same for lost leads: why, which sources and campaigns lose more of their leads, and who was lost without being contacted. Once a month the CRM admins are told in the bell when a reason starts rising. It changes no deal or lead." },
  { id: "sales.return-reasons", name: "Return reasons", where: "Reports, on Returns & Refunds; Purchase Returns",
    about: "Groups the order and counter returns of the last 15 months by why, from the reason picked and the words in the note, and lists the products and customers with clearly more returns than before, or than the others, against what was sold. On Purchase Returns it does the same for goods sent back to vendors, and lists the vendors and products with clearly more sent back, against their goods receipts. Once a month the sales approvers, or the purchase approvers for goods sent back, are told in the bell when a reason, or the returns of a product, customer or vendor, start rising. It changes nothing." },
  { id: "project.cost-at-completion", name: "Cost at completion", where: "Projects, on a project's Costs tab",
    about: "Forecasts each cost code's final cost from what it has cost against the work done (the latest progress claim, else the time gone), and the profit that leaves. It changes nothing in the books." },
  { id: "project.cash-curve", name: "Cash curve", where: "Projects, on a project's Costs tab",
    about: "Shows a project's money in and out by month, so far and expected: claims and milestones on the day this customer usually pays, subcontracts and the cost still expected over the time left. It names the month the project needs the most of the company's money and when that is covered. It changes nothing in the books." },
  { id: "trade.hs-duty", name: "HS code and duty", where: "Customs, in a draft declaration",
    about: "Looks at each product of a draft declaration: no HS code, a code with fewer than 6 digits, another code than last time, or the default duty where customs took another rate. Suggests the code and rate from your own posted entries, products named alike and your HS tariff. It is not an official tariff: confirm codes with your customs broker. It changes nothing by itself. Works by fixed rules, no AI." },
  { id: "assets.from-bill", name: "Asset from a bill", where: "Fixed Assets",
    about: "Lists bills of the last 12 months that went to purchases and expenses but, by their own words, bought an asset (a vehicle, computers, furniture, machinery) that isn't in the register. Each fills in the asset form: cost before tax, category, life and method, as for your own assets like it when there are any. Nothing is registered until someone saves the form." },
  { id: "sales.commission-explain", name: "Commission explained", where: "My earnings, and a sales person's statement on Sales Commission",
    about: "Says why a sales person's commission for a month differs from the month before: more or less sold or collected, another average rate, credit notes, payments that came back, cancelled or moved invoices, and rates changed later. The reasons add up to the change, with the customers behind it. Sales people see only their own. It changes nothing." },
  { id: "trade.lc-check", name: "LC document check", where: "Letters of Credit, under the documents of an open LC",
    about: "Compares what the vendor's shipping documents say with the terms of the letter of credit before they go to the bank: shipment and presentation dates, amount, currency, delivery term, freight, insurance and the papers still missing. It goes by the banks' usual rules (UCP 600). It changes nothing, and what is typed isn't kept." },
  { id: "sales.dispatch-priority", name: "Dispatch first", where: "Sales Orders, at the top",
    about: "Lists the confirmed orders still to go out in the order to take them: past their promised date first, then by date, reserved stock and regular customers." },
  { id: "sales.scheme-advice", name: "Scheme advice", where: "Price lists, Trade schemes tab, under Rebates earned",
    about: "Finds the customers whose pace ends short of their next period rebate target, and suggests the running trade scheme that gives them a reason to order more, with what it would cost. For people who may approve sales. It changes nothing." },
  { id: "edition.promo-plan", name: "Promotion planning", where: "Price lists, Trade schemes tab, on the scheme form",
    about: "While a trade scheme is being written, shows what it is likely to do per product and sales channel: units a day in the last 8 weeks, the lift learnt from what past schemes really did (same product, then category, then kind; the channel's own first), the extra units and value, what it would give away, and other schemes on the same products at the same time. It saves nothing." },
  { id: "pos.promo-effect", name: "Scheme effect", where: "Price lists, Trade schemes tab, under What the schemes gave",
    about: "For each trade scheme that ran in the last 180 days, measures the real lift in paid units against the days before, less sales bought early and what other products of the same category lost, and sets it against what the scheme gave away. It changes nothing." },
  { id: "pos.staffing", name: "Tills per hour", where: "Till Report, above the totals",
    about: "Suggests how many tills to open per weekday and hour in each store, from the last 8 weeks of till sales planned for a busy week, and marks the hours that had more or fewer tills open than needed. It changes nothing." },
  { id: "pos.basket", name: "Often bought with these", where: "Point of Sale, under the search box",
    about: "Offers what customers often buy with the items on the sale, from the till's own sales; one click adds it." },
  { id: "field.order-suggestion", name: "Usual order per shop", where: "Point of Sale (vans too), under the customer",
    about: "When a customer is chosen at the till, lists what they usually buy and are due for again, with their usual quantity and what is left in the van. One click adds it to the sale." },
  { id: "field.van-load", name: "Suggested van load", where: "Van Sales, the load sheet form",
    about: "Works out what a van will probably sell on the day from the shops due for a visit, what they usually take and its other sales, less what is already in the van. One click puts it on the load sheet." },
  { id: "inventory.photo-receiving", name: "Receiving from a photo", where: "Receive Goods on the phone, and a new Goods Receipt",
    about: "Take a photo of the goods that came. AI counts the cartons, bags or pieces it can see, reads their labels and puts them to the lines of the purchase order. It says when more may be hidden, when something looks damaged and when it isn't on the order. You correct the numbers and add them to the receipt; nothing is saved by itself and the photo isn't kept. Each photo is one AI use." },
  { id: "inventory.slotting", name: "Better places for what is picked often", where: "Bins & Putaway, Bins",
    about: "Suggests bins sooner on the pick walk for what is picked often, and names products picked together that lie far apart." },
  { id: "audit.samples", name: "Samples to check first", where: "Audit Pack",
    about: "Picks bills, vendor payments and manual journals to check first, with the reason for each, and some at random." },
  { id: "platform.next-feature", name: "What to start with next", where: "Adoption",
    about: "Names the modules you have but don't use, those that similar companies use most first." },
  { id: "attendance.missing-punch", name: "Forgotten check-outs", where: "Regularization Approvals, at the top",
    about: "For a day the system closed because nobody checked out: suggests when the person probably left, from their own days on the same shift. The correction still goes through the usual approval." },
  { id: "attendance.lateness", name: "Rising lateness or absence", where: "Attendance Reports, Day Summary",
    about: "Points out departments and people whose late arrivals or absence without leave rose in the last 4 weeks against the 8 before. Managers see their own team." },
  { id: "field.shelf-photo", name: "Shelf photo check", where: "CRM → Visits, on a visit with a photo",
    about: "Reads the shelf on a visit's photo with AI: how many facings each product has, empty places and price tags, yours and other makers'. MyTrade marks your own products by their names and brands and works out your share of the shelf. The rep can take the finding over into the visit's outcome. Only the photo is sent, nothing is saved by itself, and each reading is one AI use." },
  { id: "field.visit-check", name: "Visits to look at", where: "Reports, Visit Report",
    about: "Points out visits under 5 minutes, checked in far from the customer, or too soon after the visit before to have driven there." },
  { id: "delivery.driver-score", name: "Driver scores", where: "Delivery Runs, below planned against actual",
    about: "Per driver over 90 days: drops on time, drops brought back and the vehicle's fuel. Only for whoever manages deliveries." },
  { id: "delivery.failed-drops", name: "Failed delivery patterns", where: "Delivery Runs, at the bottom",
    about: "Groups the reasons deliveries failed in the last 180 days, lists the addresses where it keeps happening, and suggests a delivery window where nobody was there to receive. A person decides on the window." },
  { id: "delivery.vehicle-service", name: "Vehicle service forecast", where: "Vehicles, under the list",
    about: "Notes each vehicle's services and repairs, says when the next one is due by kilometres or months, and points out vehicles with many repairs or clearly more fuel than usual." },
  { id: "attendance.punch-check", name: "Unusual punches", where: "Offline Punches, under Punches to check",
    about: "Lists punches that can't be right as they stand: two places too far apart for the time between them, more than 18 hours without a check-out, and one device punching for several people on a day. Managers see their own team." },
  { id: "delivery.load-plan", name: "Load plan", where: "Delivery Runs, above the runs",
    about: "Fits the day's open delivery orders into the free vehicles by weight, volume and drop order, and says what doesn't fit. You make the runs from it. Weights come from the products, capacities from the vehicles." },
  { id: "master.data-quality", name: "Data quality score", where: "Products, Customers and Vendors, above the list",
    about: "Scores how complete each record is and lists what to fix, the least complete first: tax codes and numbers, units, prices, HS codes, addresses, contacts, payment terms and bank accounts." },
  { id: "master.duplicates", name: "Duplicate masters", where: "Products, Customers and Vendors, above the list",
    about: "Finds products, customers and vendors that look entered twice, and proposes which one to keep and what to copy to it. It merges nothing by itself." },
  { id: "ap.coding", name: "Coding suggestions", where: "Purchase Invoices and Expenses & Revenue, on a new entry",
    about: "While a new bill or expense is typed in, offers the cost centre, tax rate, category or account the same thing had before. One click takes it over." },
  { id: "ap.statement-match", name: "Vendor statement match", where: "Vendor Ledger, as a button once a vendor is chosen",
    about: "Reads a vendor's statement and lists every difference with your books: missing bills, other amounts, payments they don't have. Excel and CSV files follow fixed rules only; a PDF or photo is read by AI first, when AI features are on." },
  { id: "ar.pay-date", name: "Expected payment date", where: "Accounts Receivable, as a column; Cash-flow Forecast",
    about: "Works out when each open customer invoice will probably be paid, from the customer's own payments and promises. The cash-flow forecast then uses these dates too." },
  { id: "ar.call-list", name: "Collector call list", where: "Collections, as a list above the table",
    about: "Puts customers with overdue money in the order to call them, with the reasons: how much, broken promises, the credit grade, their habits and calls already made. Shows the phone and the best time to call." },
  { id: "ar.promises", name: "Payment promises in messages", where: "Collections, above who to call first",
    about: "Reads what customers wrote by WhatsApp or email, and call notes, of the last 14 days, and lists what promises a payment (\"we pay Thursday\") and isn't logged yet, with the day and amount. A person checks and logs it; reminders then wait for that day." },
  { id: "ar.short-payment-reasons", name: "Short payment reasons", where: "Collections, below who to call first",
    about: "Lists invoices a customer paid a little short, with what the reason may be: the payment's note, the tax, a discount, a few of one item, or a bank's fee. A person confirms the reason and can tell the invoice's sales person. Below it, the reasons of the last 12 months are added up, with what was paid, credited or written off since." },
  { id: "ar.dispute-summary", name: "Dispute summary", where: "An issued invoice, Collections, and Summary on invoices paid short",
    about: "For whoever settles a disagreement about an invoice: what supports the invoice, what supports the customer and what is not settled, whether returns not yet credited explain the open amount, what to do next, and what happened by day. From its order, deliveries, returns, credit notes, payments, reminders, messages and tickets, as far as the person may open them. AI writes it up only when asked; it changes nothing." },
  { id: "bank.line-coding", name: "Bank line coding", where: "Bank Reconciliation, under open lines",
    about: "For statement lines no bank rule takes, shows the account your lines like it went to before, when most of them went there. One click opens Post with that account; another makes it a bank rule." },
  { id: "gl.accruals", name: "Accrual suggestions", where: "Month Close",
    about: "At month end, lists bills and expenses that come most months and are not in yet, ready to open as a journal entry that reverses itself." },
  { id: "gl.journal-review", name: "Journal review", where: "Journal Entries, when an entry is posted",
    about: "Before a hand-made journal entry is posted, lists what is unusual against your own entries of the last year: an account documents post, one never used by hand, a round or large sum, a day you don't post on, an old or future date, a copy of a recent entry. You can still post." },
  { id: "budget.overrun-alert", name: "Budget overrun", where: "Budgets, above the list",
<<<<<<< Updated upstream
    about: "For each budget running this month, lists the expense accounts spending ahead of plan so far, already above this month's plan, or spending with no plan, with the largest postings behind each." },
  { id: "budget.rolling-forecast", name: "Year-end forecast", where: "Budgets, above the list, under Running ahead of budget",
    about: "For each budget running this month, forecasts where every expense account will end the budget year: spend so far plus the months left from last year's season grown by this year's pace, or the recent run rate, against the year's plan. It changes nothing." },
  { id: "tax.return-review", name: "Return review", where: "VAT Return, above the boxes",
    about: "Before a VAT return is filed, compares each box with your past returns and the VAT rate on standard-rated sales with the usual one, and lists the largest documents behind each change." },
=======
    about: "For each budget running this month, lists the expense accounts spending ahead of plan so far, already above this month's plan, or spending with no plan, with the largest postings behind each, and the income accounts behind plan, with what each month left must bring. Once a day, whoever looks after the cost centre is told in the bell when its budget is overspent." },
  { id: "budget.rolling-forecast", name: "Year-end forecast", where: "Budgets, above the list, under Running ahead of budget",
    about: "For each budget running this month, forecasts where every expense account will end the budget year: spend so far plus the months left from last year's season grown by this year's pace, or the recent run rate, against the year's plan. It changes nothing." },
  { id: "tax.return-review", name: "Return review", where: "VAT Return and GST Returns, above the boxes; Corporate Tax, on a draft return",
    about: "Before a VAT or GST return is filed, compares each box with your past returns, and the tax rates with the usual ones, and lists the largest documents behind each change. On a UAE Corporate Tax return it looks for amounts adjusted twice, accounts on the wrong side, fines or entertaining inside ordinary costs, and what differs from the last return and the year before." },
>>>>>>> Stashed changes
  { id: "master.addresses", name: "Address clean-up", where: "Customers, Vendors and Customer Addresses, above the list",
    about: "Suggests one way of writing addresses: the names the forms use for countries, states and emirates, your usual spelling of each city, and postal codes in the country's format. It also lists what is missing or doesn't fit together, and how many delivery addresses have no map pin. You tick what to change; it doesn't look addresses up on a map." },
  { id: "tax.number-check", name: "Tax number check", where: "Customers and Vendors, above the list",
    about: "Lists the tax numbers that need a look and why: not in their country's format, a mistyped GSTIN, the same number on two records, a PAN that isn't the GSTIN's, or a GSTIN from another state than the address. It doesn't ask the tax authority whether a number is registered." },
  { id: "tax.code-check", name: "Tax code check", where: "Invoices, on a draft; Purchase Invoices, when a bill is opened",
    about: "Checks an invoice's tax codes against the items, the kind of supply, the parties and the place of supply before it is issued; and vendors' bills against your rates and their registration." },
  { id: "hr.pay-run-check", name: "Pay run check", where: "Payroll approvals, when a run is reviewed",
    about: "Adds flags for each part of an employee's pay (allowances, overtime, tax...) that differs from their last six months, also when the net pay looks the same." },
  { id: "hr.leave-cover", name: "Leave cover", where: "Leave Approvals and Approvals, when a leave request is opened",
    about: "Warns when approving leave would leave the team, department, work location or job with too few people, and offers other dates of the same length when enough stay." },
  { id: "hr.team-attrition", name: "Team leaving risk", where: "Overtime & Absence report, at the top",
    about: "Shows the departments of 5 people or more where the risk of people leaving is rising, never named people: resignations of the last 6 months against the company's rate, overtime and sick or unpaid days now against the 9 months before, and pay rises against the company's typical rise. From the approved payroll months and exit requests; it changes nothing." },
  { id: "attendance.roster", name: "Week roster", where: "Shift Schedule, above the assignments (people who approve attendance)",
    about: "Suggests a shift's roster for a week: how many people each day needs from how many worked on that weekday in the last 8 weeks, leaving out approved leave, holidays and weekly days off, at most 6 days each and spread fairly. You change who works or how many are needed and save it; punches and pay still follow the shift assignment." },
  { id: "platform.role-review", name: "Role review", where: "Roles & Permissions, above the roles (administrators only)",
    about: "Lists logins nobody uses, modules people may change but don't work in, and rights that are safer with two people, such as entering a payment and approving it. It takes no right away." },
  { id: "assistant.approval-helper", name: "Approval helper", where: "Approvals, and where credit holds, prices, purchase orders, attendance requests, loan requests and vendor changes are decided",
    about: "Beside each thing you decide, suggests approving it, looking closer or holding it, with the reasons: how the customer pays, the margin, usual prices and sizes, stock, what a bill still owes, leave left and who else is away, what was recorded on a day, whether a loan fits the salary, new bank details of a vendor, and claims without receipts or claimed before." },
  { id: "assistant.attention", name: "What needs me today", where: "Home, inside Needs your attention",
    about: "One ranked list for each person of what waits for them: approvals, late orders, customers and bills to settle, a cash shortage ahead, products out of stock, late shipments and their own tasks. Each has its reason and a button for the next step. People see only what their role lets them act on." },
  { id: "assistant.document-questions", name: "Ask a document", where: "Documents on a lead, deal or customer",
    about: "Ask a question about a contract, tender or other document kept with a lead, deal or customer. AI answers from that file alone and quotes the sentences with their page; MyTrade looks each one up in the file and says when it isn't there. ID papers are never sent." },
];

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

/** The company's smart checks, each switched on or off by an administrator (USERS:ADMIN). All are off at first. */
export default function SmartChecksPage() {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [on, setOn] = useState<string[]>([]);
  const [times, setTimes] = useState("");
  const [percent, setPercent] = useState("");
  const [saving, setSaving] = useState(false);

  const show = (s: Settings) => {
    setSaved(s);
    setOn(s.on);
    setTimes(String(s.orderTimes));
    setPercent(String(s.pricePercent));
  };
  useEffect(() => {
    axios.get<Settings>(API).then((r) => show(r.data)).catch((err) => ToasterService.error(t("Could not load"), errorText(err, t("Please try again."))));
  }, []);

  const save = () => {
    setSaving(true);
    axios.put<Settings>(API, { on, orderTimes: Number(times) || null, pricePercent: Number(percent) || null })
      .then((r) => {
        show(r.data);
        ToasterService.success(st("Saved. The change reaches every page within half a minute."));
      })
      .catch((err) => ToasterService.error(t("Could not save"), errorText(err, t("Please try again."))))
      .finally(() => setSaving(false));
  };

  const changed = !!saved && ([...on].sort().join() !== [...saved.on].sort().join() || Number(times) !== Number(saved.orderTimes) || Number(percent) !== Number(saved.pricePercent));

  return (
    <>
      <PageMeta title={st("Smart checks")} description="Rule-based checks that point at what is worth a second look" />
      <PageBreadcrumb pageTitle="Smart checks" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex items-start gap-3 p-4`}>
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-cyan-600" aria-hidden="true" />
          <p className="text-sm text-slate-600 dark:text-gray-300">
            {st("Checks that point at what is worth a second look before you confirm, award, issue, close or approve. They follow fixed rules, send nothing to an AI unless the check says so, and only warn: none stops, changes or posts anything.")}
          </p>
        </div>
        {saved && (
          <>
            <ul className={`${CARD} divide-y divide-slate-100 dark:divide-gray-800`}>
              {CHECKS.filter((c) => saved.all.includes(c.id)).map((c) => {
                const isOn = on.includes(c.id);
                return (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-start gap-3 p-4">
                      <input type="checkbox" role="switch" className="mt-1 h-4 w-4 accent-cyan-600" checked={isOn} aria-label={st(c.name)}
                        onChange={(e) => setOn(e.target.checked ? [...on, c.id] : on.filter((x) => x !== c.id))} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-800 dark:text-white">{st(c.name)}</span>
                        <span className="block text-xs text-slate-600 dark:text-gray-300">{st(c.about)}</span>
                        <span className="block text-xs text-slate-500">{st("Shown on")}: {st(c.where)}</span>
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${isOn ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{st(isOn ? "On" : "Off")}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className={`${CARD} space-y-3 p-4`}>
              <h3 className={CARD_TITLE}>{st("Limits")}</h3>
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <label className={LABEL} htmlFor="smart-times">{st("Unusual order: times the customer's usual")}</label>
                  <input id="smart-times" type="number" min="1.5" max="100" step="0.5" className={INPUT} value={times} onChange={(e) => setTimes(e.target.value)} />
                </div>
                <div>
                  <label className={LABEL} htmlFor="smart-percent">{st("Price above the usual by (%)")}</label>
                  <input id="smart-percent" type="number" min="1" max="500" step="1" className={INPUT} value={percent} onChange={(e) => setPercent(e.target.value)} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={PRIMARY_BUTTON} disabled={saving || !changed} onClick={save}>{st("Save")}</button>
                {saved.changedBy && saved.changedAt && (
                  <p className="text-xs text-slate-500">{st("Last changed by {who} on {when}.", { who: saved.changedBy, when: formatDateTime(`${saved.changedAt}Z`) })}</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
