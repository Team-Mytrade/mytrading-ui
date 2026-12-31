import type { HelpExample } from "../types";

// Examples for CRM (topics/crm.ts). Sample data: Gulf Electronics Trading LLC (tools/demo-data).
export const CRM_EXAMPLES: Record<string, HelpExample> = {
  "crm-dashboard": {
    story: "Maria opens CRM at her desk at 9:00.",
    data: [
      { label: "Late", value: "Call Anna Haddad about 42U racks" },
      { label: "Due today", value: "10:30 Al Noor Electronics · 15:00 Hive Coworking Spaces" },
      { label: "Deal closing", value: "Hive: 40 desks · AED 38,000" },
    ],
    result: "She calls Anna first, ticks the task done, and Late goes down to 0.",
  },
  leads: {
    story: "A buyer from a new coworking chain calls asking about 40 laptops; Maria D'Souza records the lead.",
    data: [
      { label: "Lead name", value: "Hive Coworking Spaces" },
      { label: "Contact", value: "Sameer Qureshi" },
      { label: "Email", value: "sameer@hive-cowork.test" },
      { label: "Phone", value: "+971 50 412 7781" },
      { label: "Status", value: "New → Contacted → Qualified" },
    ],
    result: "Once qualified, Maria converts it: Hive Coworking Spaces becomes a customer ready for a quotation.",
  },
  deals: {
    story: "Maria opens a deal for Hive's laptop order to follow it through the pipeline.",
    data: [
      { label: "Deal", value: "Hive – 40 ThinkPads for new branch" },
      { label: "Customer", value: "Hive Coworking Spaces" },
      { label: "Value", value: "AED 147,960" },
      { label: "Stage", value: "Negotiation · 60%" },
      { label: "Expected close", value: "30 Nov 2026" },
    ],
    result: "From the deal she makes a quotation with 40 × Lenovo ThinkPad E14 at AED 3,699.",
  },
  "crm-tasks": {
    story: "After sending the quotation, Maria plans a follow-up call.",
    data: [
      { label: "Task", value: "Call Sameer about the ThinkPad quotation" },
      { label: "Due", value: "18 Nov 2026, 11:00" },
      { label: "Assigned to", value: "Maria D'Souza" },
      { label: "Linked to", value: "Deal: Hive – 40 ThinkPads" },
    ],
    result: "The task shows on her list and Command Center; she closes it after the call.",
  },
  "crm-interactions": {
    story: "Maria records what was agreed on the call.",
    data: [
      { label: "Type", value: "Call" },
      { label: "Customer", value: "Hive Coworking Spaces" },
      { label: "Subject", value: "Quotation QT-2026-0042 follow-up" },
      { label: "Notes", value: "Wants 2-week delivery; asks for 3% discount on 40 units." },
    ],
    result: "Anyone opening Hive's history sees the discount request before calling them.",
  },
  "crm-phone": {
    story: "At 8:30 Maria opens My day on her phone before leaving for Deira.",
    data: [
      { label: "New alert", value: "Visit to Hive Coworking Spaces on 24 Nov 2026 at 15:00 · Ravi planned this visit for you" },
      { label: "Today's visits", value: "10:30 Al Noor Electronics · 15:00 Hive Coworking Spaces" },
      { label: "Task, late", value: "Call Anna Haddad about 42U racks · due yesterday 16:00" },
      { label: "New lead", value: "Marina Gym · 60 lockers" },
      { label: "Deal closing", value: "Hive: 40 desks · AED 38,000 · closes 27 Nov" },
    ],
    result: "She calls Anna from the list and marks the task done, then drives to her first visit.",
  },
  "crm-brief": {
    story: "Before her 10:30 visit Maria opens Al Noor Electronics and presses Brief.",
    data: [
      { label: "1", value: "Say when order SO-1182 will arrive · expected 20 Nov 2026, 4 of 10 pieces still to deliver" },
      { label: "2", value: "Ask when the late invoices will be paid · late invoices: 2, the oldest is 38 days late" },
      { label: "3", value: "Ask what they think of quotation QT-1042 · sent 17 Nov 2026, no answer yet" },
      { label: "Last contact", value: "2 Nov 2026 · Visit · Ravi · Asked for a better price on TVs" },
    ],
    result: "She checks the delivery day with the warehouse before she leaves, so she has an answer ready.",
  },
  "crm-visits": {
    story: "Maria plans her Tuesday round in Dubai and checks in at each shop on her phone.",
    data: [
      { label: "Customer", value: "Al Noor Electronics, Deira" },
      { label: "Day and time", value: "Tue 24 Nov 2026, 10:30" },
      { label: "Purpose", value: "Show the new Samsung range" },
      { label: "Checked in / out", value: "10:34 – 11:12 · 38 min · at the usual place" },
      { label: "Outcome", value: "Ordered 12 Galaxy A55; call back Thursday about TVs" },
    ],
    result: "Her manager sees the visit with times and place; the shelf photo is kept with it.",
  },
  "crm-visit-map": {
    story: "At noon on Tuesday Huda, who manages the Dubai team, looks at where her people are.",
    data: [
      { label: "At a customer now", value: "2 · Maria at Al Noor Electronics, Deira since 11:40" },
      { label: "Done", value: "7" },
      { label: "To come", value: "9" },
      { label: "Far from the usual place", value: "1 · 1.4 km, visit 3 of Ravi's round" },
    ],
    result: "Ravi's customer has moved to a new shop. Huda sends Maria to the one visit in Deira that Ravi won't reach.",
  },
  "crm-customer-health": {
    story: "Monday morning Maria opens Customer health to plan her calls.",
    data: [
      { label: "Customer", value: "Al Noor Electronics, Deira" },
      { label: "Health", value: "Slipping · score 58" },
      { label: "Usually every", value: "14 days" },
      { label: "Next order", value: "9 days late" },
      { label: "Last 90 days", value: "-62%" },
    ],
    result: "She calls first: a competitor offered lower prices on TVs, and she sends a quotation the same day.",
  },  "my-earnings": {
    story: "On 12 December Ravi checks his commission before the month closes.",
    data: [
      { label: "Earned, not yet approved", value: "AED 1,840" },
      { label: "Approved, to be paid", value: "AED 2,310 (November)" },
      { label: "Still to come", value: "AED 3,050 · AED 1,200 held back by 2 overdue invoices" },
      { label: "Oldest overdue", value: "INV-2026-00412 · Al Noor Electronics · 18 days overdue · 40% paid" },
    ],
    result: "He calls Al Noor first; when they pay the rest, AED 720 moves to Earned and goes on his December statement.",
  },
  campaigns: {
    story: "Before the year-end sale Maria sends an offer to customers who haven't bought for 60 days.",
    data: [
      { label: "Segment", value: "Quiet customers (rules: days since last purchase more than 60)" },
      { label: "Template", value: "Year-end offer · Email · Marketing" },
      { label: "In the segment", value: "84 · 9 without an email address" },
      { label: "Would get it now", value: "51 (24 haven't said yes to news and offers)" },
      { label: "When", value: "Thursday 9:00" },
    ],
    result: "On Thursday 51 emails go out in a few minutes, each logged on the customer; 3 people click the opt-out link and won't get the next one.",
  },
  "operations-opportunities": {
    story: "Hive Coworking Spaces' maintenance contract ends in three weeks and nobody has renewed it.",
    data: [
      { label: "Why", value: "Maintenance contract ending · AMC-2026-00014, 11 Jan 2027" },
      { label: "Products", value: "Split AC 2 ton × 3" },
      { label: "Value", value: "12,000" },
      { label: "Looked after by", value: "Ravi Kumar" },
    ],
    result: "Ravi clicks Make a deal: a renewal deal of 12,000 with the three AC units, to close by 11 January. The line moves to Decided.",
  },
  "amc-contracts": {
    story: "Hive Coworking Spaces signs a year's maintenance for the AC units at its main floor.",
    data: [
      { label: "Customer", value: "Hive Coworking Spaces" },
      { label: "Period", value: "1 Jan – 31 Dec 2027" },
      { label: "Covers", value: "Parts and labour · 3 serial numbers" },
      { label: "Preventive visits a year", value: "4" },
      { label: "Looked after by", value: "Ravi Kumar" },
    ],
    result: "On 1 April a Maintenance ticket opens for Ravi; a call about one of the units is marked Under maintenance contract; on 1 December Ravi is reminded to renew.",
  },
  tenders: {
    story: "The municipality invites bids for street lighting in Al Quoz; the BOQ comes as an Excel file.",
    data: [
      { label: "Client", value: "Dubai Municipality" },
      { label: "Client's tender number", value: "DM-2026-114" },
      { label: "Submission deadline", value: "29 Dec 2026, 12:00" },
      { label: "BOQ", value: "Imported: 2 sections, 46 lines" },
      { label: "Pricing", value: "Cost 1,000, overheads 10%, markup 20% → 1,320 a light" },
      { label: "Bid bond", value: "25,000 AED" },
      { label: "Result", value: "Won at 1,672,000 after a 5% discount, letter DM-LOA-88" },
    ],
    result: "The deal closes as won at 1,672,000; every BOQ price goes down 5%, and the finance admin makes project T26-9 with the BOQ to claim from.",
  },
  "service-tickets": {
    story: "Hive Coworking Spaces calls: an AC unit sold last month stopped cooling.",
    data: [
      { label: "Customer", value: "Hive Coworking Spaces" },
      { label: "Subject", value: "Split AC not cooling – meeting room 2" },
      { label: "Category", value: "Repair" },
      { label: "Serial number", value: "AC-24K-118842" },
      { label: "Assigned to", value: "Ravi (service)" },
    ],
    result: "Ravi gets the bell alert, visits, and resolves the ticket with \"Gas refilled, cooling OK\".",
  },
  "knowledge-base": {
    story: "Ravi has solved the same AC problem for four customers and writes it down for his colleagues.",
    data: [
      { label: "Title", value: "AC does not cool after a power cut" },
      { label: "How it shows", value: "The unit runs but the room stays warm" },
      { label: "What solves it", value: "1. Reset the breaker. 2. Hold Mode for 5 seconds." },
      { label: "Category", value: "Repair" },
    ],
    result: "The next ticket about an AC that is not cooling after a power cut shows the article, and one click puts the steps in the answer.",
  },
  "key-contacts": {
    story: "Sales adds the person who approves payments at Smart Office Solutions.",
    data: [
      { label: "Customer", value: "Smart Office Solutions FZE" },
      { label: "Name", value: "Lina Haddad" },
      { label: "Role", value: "Finance Manager" },
      { label: "Email", value: "lina.haddad@smartoffice.test" },
    ],
    result: "Finance knows exactly who to call when an invoice is overdue.",
  },
  segments: {
    story: "Marketing groups the retail shops to send them a festive offer.",
    data: [
      { label: "Segment", value: "Retail shops – Dubai" },
      { label: "Customers", value: "Al Noor Electronics Retail, Emirates IT Mart, Creek Side Computers" },
    ],
    result: "Price lists and reports can target the three shops together.",
  },
  "crm-reports": {
    story: "Ahmed reviews the month's pipeline before the sales meeting.",
    data: [
      { label: "Open deals", value: "9 · AED 612,400" },
      { label: "Won this month", value: "4 · AED 198,300" },
      { label: "Lost", value: "2 (price)" },
      { label: "Leads converted", value: "3 of 7" },
    ],
    result: "He exports the open deals to Excel for the meeting.",
  },
  "crm-duplicates": {
    story: "Gulf Steel wrote through the website and was also entered by hand after GITEX.",
    data: [
      { label: "Same phone", value: "Gulf Steel LLC · 04 321 6543 and Gulf Steel L.L.C. · +971 4 321 6543" },
      { label: "Kept", value: "Gulf Steel LLC, with 2 tasks and 1 deal" },
      { label: "Taken from the other", value: "Email sales@gulfsteel.example" },
    ],
    result: "One lead is left, with both its notes, 3 tasks and the deal.",
  },
  "compliance-updates": {
    story: "Gulf Electronics in Dubai gets the bell alert Rule change: UAE e-invoicing starts for large businesses.",
    data: [
      { label: "Starts", value: "1 January 2027 (revenue of AED 50 million or more)" },
      { label: "What to do", value: "Choose an accredited service provider, fill in UAE e-invoicing, send a test invoice" },
      { label: "Note", value: "ASP signed on 20 June; test invoice accepted" },
    ],
    result: "Huda marks it done with her note. It moves to Done with her name and the date, and the alert closes for everyone.",
  },  "privacy-requests": {
    story: "Anna Haddad, who once enquired about racks, asks Gulf Electronics to be erased.",
    data: [
      { label: "Found", value: "1 lead with 3 tasks, 2 notes and a copy of her ID; 1 contact; 4 invoices of her company" },
      { label: "Unticked", value: "A lead Another Anna with the same landline" },
      { label: "Goes or is emptied", value: "Her lead, contact, notes and ID; the words of the tasks" },
      { label: "Stays", value: "The 4 invoices" },
    ],
    result: "The request says A. H. · a**a@creekside.example, Erased, with what each module did. Nobody can write to her any more.",
  },
  "consents": {
    story: "Anna of Creek Side Computers said yes to offers at GITEX. In June she answers a WhatsApp reminder with STOP.",
    data: [
      { label: "At GITEX", value: "Email and WhatsApp · Agreed to news and offers · On paper" },
      { label: "June, her reply", value: "WhatsApp · Nothing at all · Reply to a message · themselves" },
      { label: "Email since", value: "Agreed to news and offers" },
    ],
    result: "Her invoices and reminders go by email; nothing goes to her WhatsApp, and Recent deliveries says why.",
  },
  "crm-teams": {
    story: "Huda runs sales. Asha manages the Dubai team, Nora the one for the Northern Emirates.",
    data: [
      { label: "Sales", value: "Manager Huda Saleh" },
      { label: "Dubai", value: "Under Sales · Manager Asha Khan · Members Omar Aziz, Lina Haddad" },
      { label: "Northern Emirates", value: "Under Sales · Manager Nora Said · Member Ravi Menon" },
    ],
    result: "With the own records setting on, Asha sees Omar's and Lina's leads, Nora sees Ravi's, and Huda sees them all.",
  },
  "crm-territories": {
    story: "Two reps share the Emirates, and one key account belongs to the head office team wherever it orders from.",
    data: [
      { label: "Dubai", value: "United Arab Emirates, Dubai · Asha Khan" },
      { label: "Northern Emirates", value: "United Arab Emirates · Omar Aziz" },
      { label: "Key accounts", value: "Emirates IT Mart by name · Huda Saleh" },
    ],
    result: "A lead from Dubai is Asha's territory, one from Sharjah Omar's, and Emirates IT Mart's deals are Huda's.",
  },
  "crm-assignment": {
    story: "Gulf Electronics gets enquiries from its website all day. Racking goes to Huda, the rest to Asha and Omar in turn.",
    data: [
      { label: "Rule 1", value: "Interest or Notes mention racking · Huda Saleh" },
      { label: "Rule 2", value: "Every lead · Asha Khan, Omar Aziz" },
      { label: "When nobody follows up", value: "8 working hours, 2 times" },
    ],
    result: "Three enquiries arrive: one about racking goes to Huda, the others to Asha and Omar. Omar is away, so after 8 working hours without a follow-up his goes to Asha.",
  },
  "workflow-rules": {
    story: "Gulf Electronics wants a welcome call on every new lead, and a reminder before a customer's trade licence runs out.",
    data: [
      { label: "Rule 1", value: "When a lead is added · Task \"Call ${name}\" for the owner, due in 1 day" },
      { label: "Rule 2", value: "30 days before a document's Expiry date · Only if Document type is Trade licence · Bell alert to the owner" },
      { label: "Trade licence of Creekside Trading", value: "Expires 15 March" },
    ],
    result: "Anna Haddad's website enquiry arrives and Asha gets the task Call Anna Haddad for tomorrow. On 13 February, from 8 in the morning, Huda gets an alert about Creekside's licence. The run log shows both.",
  },
  "message-templates": {
    story: "Asha answers Anna Haddad's website enquiry about racks, in Arabic.",
    data: [
      { label: "Template", value: "Thank you for your enquiry (English, Arabic), for leads" },
      { label: "To", value: "anna@creekside.example" },
      { label: "Filled in", value: "Anna; racks; Asha Menon; Gulf Electronics" },
    ],
    result: "The email comes from Asha Menon (Gulf Electronics), right to left. Anna's answer goes to Asha, and the lead shows the email among its interactions.",
  },
  "crm-settings": {
    story: "The sales team has grown to five, and Ahmed wants each salesperson to work only their own leads and deals.",
    data: [
      { label: "Sales people see only their own", value: "On" },
      { label: "Maria D'Souza sees", value: "12 + 3 unassigned leads · 5 deals" },
      { label: "Ahmed (CRM admin) sees", value: "48 leads · 21 deals" },
    ],
    result: "When Maria goes on leave, Ahmed gives her open deals to a colleague; the colleague gets a bell alert for each one.",
  },
};
