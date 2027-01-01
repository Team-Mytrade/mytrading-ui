import type { HelpTopic } from "../types";

const CRM_WHO = [
  { role: "CRM Manager", can: "Everything on the page, including delete and export." },
  { role: "CRM Executive", can: "Add, edit and follow up; not delete or export." },
];

// CRM: from the first contact to a customer and a quotation (menu: CRM).
export const CRM_TOPICS: HelpTopic[] = [
  {
    id: "crm-dashboard",
    route: "/crm_dashboard",
    module: "CRM",
    title: "CRM Dashboard",
    summary: "Your work for today in one list, late first, with your new alerts, new leads and deals about to close and the pipeline beside it. CRM opens here.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Work through your day",
        steps: [
          "Read the cards at the top: Late, Due today, Pipeline value and Won value.",
          "Go down My work today from the top: late things come first, then today's by the clock. The buttons above the list show only Do these first, Tasks or Visits.",
          "Click a line to open its record. Click the circle of a task when it is done; click it again to take that back.",
          "Look beside the list for new alerts, and use New leads and Closing soon to switch between new leads and deals closing within 7 days.",
        ],
      },
      { title: "See how the pipeline stands", steps: ["Deal pipeline by stage shows how many deals are in each stage.", "New leads per month shows the leads added each month and how many became customers (Lead conversion)."] },
    ],
    rules: [
      "Red means late or urgent, amber due today, green done or won. Everything else keeps your company's colour or grey.",
      "My work today, the alerts, new leads and closing deals are only your own, also for a manager. The pipeline and the charts cover the CRM records you may see.",
      "Do these first appears with the smart check Better next steps on.",
      "My day shows the same work on a page made for the phone too.",
    ],
    related: [
      { route: "/crm-phone", label: "My day" },
      { route: "/activities", label: "Tasks" },
      { route: "/opportunities", label: "Deals" },
    ],
  },
  {
    id: "leads",
    route: "/leads",
    module: "CRM",
    title: "Leads",
    summary: "People and companies that may become customers. Follow each lead from New to Qualified, then make it a customer.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Add a lead",
        steps: [
          "Click Add Lead.",
          "Enter the lead name and email (both required) and the phone.",
          "If the lead is a person, add the company they buy for and their job title.",
          "Choose the source: where the lead came from.",
          "Leave the status New.",
          "The owner is you; pick someone else, or Unassigned, if another person will look after it.",
          "On the Details tab add the country, city, what they are interested in, the expected value and notes.",
          "Save.",
        ],
      },
      {
        title: "Move a lead along",
        steps: [
          "After the first call set the status to Contacted.",
          "When they have a real need and budget, set Qualified.",
          "If it goes nowhere, set Lost and choose why.",
        ],
      },
      {
        title: "Make a lead a customer",
        steps: [
          "Open the lead's row menu.",
          "Choose Convert to Customer, or Link to existing customer if they already are one.",
          "Check the customer's name, type, country, city, address, tax number and sales person (filled in from the lead and its owner), then Convert.",
          "The lead becomes Converted; quote the customer under Sales → Quotations or from the lead's deal.",
        ],
      },
      {
        title: "Turn order requests into customers by themselves",
        steps: [
          "Click Lead fast conversion at the top of the page.",
          "Choose Try first: leads stay as they are, and the list shows which ones would have been converted, and why others are left to a person.",
          "Check the words that mean an order, one a line, and the most customers a day.",
          "Choose On and Save. From then on such an enquiry is a customer with its contact and a deal within moments; for example, a website form with company, tax number and “I want to place an order” ticked.",
          "Under To look at, open the ones picked for you and click Looked at.",
        ],
        who: "CRM admin",
      },
      { title: "Give a lead to someone", steps: ["Edit the lead.", "Choose the new person under Owner, or Unassigned.", "Save: the new owner gets a bell alert."] },
      {
        title: "When it says the lead may already be in the CRM",
        steps: [
          "Read the list: each lead or customer with the same email or phone.",
          "Open one to check it, or Go back to change the details.",
          "If it is someone else, choose Save anyway.",
        ],
      },
      {
        title: "Keep the lead's documents",
        steps: [
          "Click the lead's row: in its details panel, Documents lists what is kept with it.",
          "Click Add document: choose the kind (trade licence, VAT certificate…), enter its number and dates, and attach the file if you have it.",
          "With an expiry date, the lead's owner gets bell reminders before it expires. When the lead becomes a customer, its documents move to the customer.",
          "With the smart check Ask a document on, click Ask a question under a PDF (up to 100 pages), photo or Word file. The answer comes with its sentences and pages: click the page to open it, and check any sentence marked not found. ID papers can't be asked about.",
        ],
      },
      {
        title: "Write a note and name a colleague",
        steps: [
          "Click the lead's row: in its details panel, Notes is above Documents.",
          "Write the note and click Add note. To ask a colleague, type @ and pick them from the list; Attach files adds up to 5 files (10 MB together).",
          "Each colleague you name gets a bell alert saying where the note is, not what it says. Someone who can't open the record isn't told, and you see who that is when you save.",
          "Edit changes your own note; you or a CRM admin can delete it. A record with notes can't be deleted until they are.",
        ],
      },
      {
        title: "Change many leads at once",
        steps: [
          "Tick the leads in the list, or the box in the header for the rows on this page (up to 100 at once). Filtering the list drops the ones it hides.",
          "Choose Give to…, Change status… or Delete in the bar above the list, and confirm.",
          "Each lead follows the same rules as a single change. Those that can't change (already a customer, has deals, documents or notes…) are listed with the reason and stay selected.",
          "The new owner gets one alert for all of them, and the audit log has an entry for each.",
        ],
      },
      {
        title: "See which leads to call first",
        steps: [
          "A company administrator switches on Lead scoring under Company → Smart checks.",
          "The Score column then shows each open lead's grade (A, B or C) and score out of 100. Sort by it to put the best leads first.",
          "Click a lead's row: Lead score lists what raised or lowered it, for example \"Source Referral: 80% of such leads became customers (10)\" or \"Quiet for 45 days\".",
        ],
      },
    ],
    fields: [
      { name: "Lead name", meaning: "The person or company; required." },
      { name: "Email", meaning: "Required; used when the lead becomes a customer." },
      { name: "Company", meaning: "When the lead is a person: the company they buy for. On convert the company becomes the customer and the person its main contact." },
      { name: "Tax number", meaning: "Their TRN, VAT number or GSTIN. Read from the website form, or from a line such as “TRN: 100123456700003” in an email, WhatsApp message or ad enquiry; filled in for you when you convert." },
      { name: "Source", meaning: "Where the lead came from, from your company's list (CRM Settings)." },
      { name: "Campaign", meaning: "The campaign, ad or kind of enquiry it came from: filled in for leads from Meta Lead Ads and IndiaMART, and yours to type for any other." },
      { name: "Expected value", meaning: "What the business could be worth, in the currency chosen (the company's when none)." },
      { name: "Lost reason", meaning: "Why a Lost lead was lost, from your company's list; asked whenever a lead is set to Lost." },
      { name: "Owner", meaning: "Who looks after the lead. A new lead is yours unless you pick someone else; Unassigned means nobody yet." },
    ],
    statuses: [
      { name: "New", meaning: "Just came in; nobody has talked to them yet." },
      { name: "Contacted", meaning: "Someone has spoken to them." },
      { name: "Qualified", meaning: "A real opportunity: worth a deal and a quotation." },
      { name: "Lost", meaning: "Not going ahead." },
      { name: "Converted", meaning: "Now a customer. Set only by Convert to Customer / Link to existing customer." },
    ],
    rules: [
      "The cards count the leads in the list (all of them, or only yours under My leads) and those New, Contacted and Qualified.",
      "Next step suggests one thing to do per lead: an overdue task first, then a planned one; a lead nobody has contacted yet gets Call today; a qualified lead without a deal gets Make a deal; one with nothing done for your idle days gets Follow up. The red dot is urgent. Open the lead to act on it with one click. With Better next steps on (Company → Smart checks), a lead waiting for an answer comes first, grade A leads are followed up sooner, and up to two more things to do are listed. The Next step filter then shows only high priority ones, those waiting for an answer, with an overdue task, or quiet. Not now, on the open record, hides the step for everyone for 3, 7 or 30 days and shows who did it, with Undo; it comes back sooner when what it is about changes, such as a new contact. Suggest with AI, under the step on the open record, reads the record and its history and picks one of the steps possible now, with a sentence on why; it changes nothing, uses one of the plan's AI uses, and your own check comes first.",
      "When CRM Settings shows sales people only their own, you see the leads you own and the unassigned ones; CRM admins see all.",
      "Lead score starts every open lead at 50. Source, country, expected value and company name add or take away points according to how often such leads became customers in your company's leads won or lost in the last two years. With fewer than 20 of those, fixed starter points are used. Status, tasks done and messages in the last 30 days, an open deal, how long it has been quiet and whether it has an email and a phone always add fixed points. A is 70 or more, B 45 to 69, C below 45. It follows fixed rules and sends nothing to an AI. The panel says how the points did on your newest closed leads.",
      "Summarise with AI (on the lead, on the customer, and the page icon in a deal's row) reads the record and its history — contacts, tasks, notes, stage moves, tickets, health — and writes where things stand, key facts, what is still open and the risks, in the language of your screens. It uses one AI use of your company's allowance each time; AI must be on in Company Settings. Phone numbers and email addresses are not sent, and nothing is kept.",
      "Before a lead is saved, other leads and customers are checked for the same email or the same phone (compared by its digits, so +971 50 123 4567 and 050 1234567 match), including leads you can't open.",
      "A lead that is set back from Lost loses its lost reason.",
      "Lead fast conversion looks only at new enquiries from the website form, email, WhatsApp and ads that ask for an order. It leaves the lead to a person when the company, the tax number, or both email and phone are missing, when a customer or another lead already has the email, phone, name or tax number, or when your rules for new customers aren't met. The customer gets type Wholesale, no sales person and no credit limit; check these on the customer. It uses the right of the CRM admin who switched it on and stops when they lose it.",
    ],
    related: [
      { route: "/opportunities", label: "Deals", why: "Track what the lead wants to buy." },
      { route: "/activities", label: "Tasks", why: "Plan the follow-up." },
      { route: "/customer-management", label: "Customers" },
      { route: "/crm-settings", label: "CRM Settings", why: "Who sees which leads and deals." },
    ],
    flows: ["lead-to-order"],
  },
  {
    id: "deals",
    route: "/opportunities",
    module: "CRM",
    title: "Deals",
    summary:
      "Sales opportunities: what a lead or customer wants to buy, how much it is worth and how close it is. A deal can become a quotation with its lines filled in.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Add a deal",
        steps: [
          "Click Add Opportunity.",
          "Enter the deal name and link it to a lead or a customer (one of them is required).",
          "Add the products or services asked for, with quantities.",
          "Leave Amount empty to use the total of the lines, or enter the expected value.",
          "Choose the stage and the expected close date.",
          "The owner is you; pick someone else, or Unassigned, if another person will work the deal.",
          "Save.",
        ],
      },
      {
        title: "Move a deal through the pipeline",
        steps: [
          "Choose Board above the list: one column per stage, Prospecting → Qualified → Negotiation → Won and Lost.",
          "Drag the deal's card to the next column, or pick the stage under Move to… on the card (easier on a phone). The probability changes to the new stage's own.",
          "In the Table view, change the stage straight from the list, or edit the deal and set the stage.",
          "Moving a deal to Won asks you to confirm: it closes at 100%, dated today.",
          "Setting Lost asks why: pick the reason and, if you like, add a note.",
        ],
      },
      {
        title: "See your own win chance per stage",
        steps: [
          "Switch on Learned win chance under Company → Smart checks. It shows only to people who see every deal.",
          "At the top of Deals click Show beside Learned win chance: for each stage, the fixed percentage and the one learned from your deals won and lost in the last two years.",
          "A stage needs 10 closed deals that reached it before a learned figure shows; with few deals it leans on the fixed one.",
          "It changes nothing. To use a figure, change the stage's probability in CRM Settings → Pipelines.",
        ],
      },
      {
        title: "See the pipeline forecast for the month and quarter",
        steps: [
          "Switch on Pipeline forecast under Company → Smart checks. It shows only to people who see every deal.",
          "On Deals, under Learned win chance, click Show beside Pipeline forecast: for this month, next month, this quarter and next quarter, the value already won, the value likely won from open deals and the likely total.",
          "By the dates entered shows the same with each deal's expected close date as typed; the difference is each rep's usual lateness. If all were won is the best case.",
          "Expected this month, likely later lists the deals to chase or move: their owners usually win deals later than the date they enter.",
        ],
      },
      {
        title: "Work with more than one pipeline",
        steps: [
          "A CRM admin adds pipelines and names their stages in CRM Settings → Pipelines (for example Projects: Site survey, Design, Tender, Final offer, Won, Lost).",
          "With more than one pipeline, pick it in the list above the deals: the board and the table show that pipeline's deals and stages.",
          "A new deal goes to the pipeline shown; in the deal's form, Pipeline moves it to another one (to the stage there that stands for its current stage).",
          "A stage may need things before a deal moves there, such as its value, products or a quotation. The move is refused with what is missing; fill it in and move it again.",
          "A stage can also need your company's own deal fields (Settings → Custom fields). Moving a deal there asks for the empty ones in a small window: fill them in and choose Save and move; they are kept with the deal.",
        ],
      },
      {
        title: "See how a deal moved",
        steps: [
          "In the Table view, click the deal's row: its details open on the side.",
          "Stage history lists every move, newest first: from which stage to which, when, who moved it, and the deal's value and probability then.",
          "Moves made by Sales say so: a quotation made from the deal moves it to Negotiation, and the customer accepting the quotation wins it.",
          "Each move shows how long the deal stayed in that stage, and the chips above add up the days spent in each open stage.",
          "Deals from before stage history was kept show only their later moves.",
        ],
      },
      {
        title: "Keep the deal's documents",
        steps: [
          "In the Table view, click the deal's row: below Stage history, Documents lists what is kept with it (the customer's purchase order, the signed contract…).",
          "Click Add document, choose the kind, enter its number and dates, and attach the file (PDF, picture, Word or Excel, up to 10 MB).",
          "With an expiry date, the deal's owner gets bell reminders before it expires. A deal with documents can't be deleted until they are.",
          "With the smart check Ask a document on, click Ask a question under a PDF (up to 100 pages), photo or Word file. The answer comes with its sentences and pages: click the page to open it, and check any sentence marked not found. ID papers can't be asked about.",
        ],
      },
      {
        title: "Write a note and name a colleague",
        steps: [
          "In the Table view, click the deal's row: in its details panel, Notes is above Stage history.",
          "Write the note and click Add note. To ask a colleague, type @ and pick them from the list; Attach files adds up to 5 files (10 MB together).",
          "Each colleague you name gets a bell alert saying where the note is, not what it says. Someone who can't open the record isn't told, and you see who that is when you save.",
          "Edit changes your own note; you or a CRM admin can delete it. A record with notes can't be deleted until they are.",
        ],
      },
      {
        title: "Change many deals at once",
        steps: [
          "In the Table view, tick the deals, or the box in the header for the rows on this page (up to 100 at once). Filtering the list drops the ones it hides.",
          "Choose Give to…, Move to stage…, Change status… or Delete in the bar above the list, and confirm. Moving to Lost asks why, once for all.",
          "Won and lost deals aren't moved, and a deal whose customer's credit warns or blocks is skipped with the reason: move it on its own. Deals are marked won one at a time.",
          "Those that were skipped are listed and stay selected. The audit log has an entry for each deal.",
        ],
      },
      {
        title: "Find the deals that need you",
        steps: [
          "Pick a person under All owners to see their deals, or Unassigned for the ones nobody works yet.",
          "Pick Close date passed to see open deals whose expected close date is behind you; on the board their date is red.",
          "Or pick Closing this month, Closing next month, a month, or No close date.",
          "Clear filters shows every deal again. The page remembers whether you last used Board or Table.",
        ],
      },
      {
        title: "Make a quotation from a deal",
        steps: [
          "The deal must belong to a customer: convert or link its lead first.",
          "From the deal choose to create the quotation: Sales → Quotations opens with the customer and lines filled in, and the owner as sales person when the owner is set up as one.",
          "Check prices and save the quotation; the deal shows the quotation number.",
        ],
      },
    ],
    fields: [
      { name: "Amount", meaning: "The deal's value; empty = the total of its product lines." },
      { name: "Expected close date", meaning: "When you expect a decision; drives the pipeline report." },
      { name: "Lead / Customer", meaning: "Who the deal is with. A deal needs one of them." },
      { name: "Owner", meaning: "Who works the deal. A new deal is yours unless you pick someone else; a new owner gets a bell alert." },
      { name: "Probability", meaning: "How likely the deal is to be won, in %. It takes the stage's own (CRM Settings) when the deal moves; change it if this deal is different. Won is 100% and Lost 0%." },
      { name: "Lost reason", meaning: "Why a Lost deal was lost, from your company's list, with an optional note." },
    ],
    statuses: [
      { name: "Prospecting / Qualified / Negotiation", meaning: "Open stages, from first interest to agreeing terms." },
      { name: "Won", meaning: "The customer agreed: quote and sell. The day it was won is recorded." },
      { name: "Lost", meaning: "The customer said no. The day and the reason are recorded." },
      { name: "Active / Cancelled", meaning: "Status of an open deal; Won and Lost follow the stage." },
    ],
    rules: [
      "The cards show the deals in the list (all of them, or only yours under My deals): all, active, pipeline value, weighted pipeline (each open deal × its probability) and average deal size.",
      "Summarise with AI (on the lead, on the customer, and the page icon in a deal's row) reads the record and its history — contacts, tasks, notes, stage moves, tickets, health — and writes where things stand, key facts, what is still open and the risks, in the language of your screens. It uses one AI use of your company's allowance each time; AI must be on in Company Settings. Phone numbers and email addresses are not sent, and nothing is kept.",
      "Next step suggests one thing to do per deal: an overdue task first; then a close date that has passed; then a planned task; a qualified or negotiating deal without a quotation gets Send a quotation; one with nothing done for your idle days gets Follow up (the quotation, if it has one). With Better next steps on (Company → Smart checks), it also sees a customer waiting for an answer, a quotation that expired, is about to, was rejected or was never sent, and a deal stuck in its stage. The deal then shows the suggestion too. The Next step filter then shows only high priority ones, those waiting for an answer, with a quotation to act on, with an overdue task, or quiet. Do these first, at the top on a computer, opens to your own most important steps. Not now, on the open record, hides the step for everyone for 3, 7 or 30 days and shows who did it, with Undo; it comes back sooner when what it is about changes, such as a new quotation. A waiting message, an overdue task and an accepted quotation can't be hidden. Suggest with AI, under the step on the open record, reads the record and its history and picks one of the steps possible now, with a sentence on why; it changes nothing, uses one of the plan's AI uses, and your own check comes first.",
      "My deals, the owner and the close date filters apply to the cards, the board and the table alike.",
      "Each board column shows how many deals it has and their value in the company's currency; open stages also show the weighted value. Cancelled deals stay in their column but aren't counted.",
      "When CRM Settings shows sales people only their own, you see the deals you own and the unassigned ones; CRM admins see all.",
      "Money on the cards is in the company's currency: a deal in another currency counts at the latest exchange rate in Finance. One whose currency has no rate yet is named under the cards and left out.",
      "Reopening a Won or Lost deal clears its closing day and lost reason.",
      "Each product line shows free stock per warehouse, goods due from purchase orders and shipments, and when the quantity can be promised. People who may see cost (finance viewers, sales approvers) also see the line's cost after landed costs and its margin; everyone sees when a price will need approval on the quotation.",
      "When CRM Settings holds stock for deals at Negotiation, a deal reaching Negotiation reserves what is free (the form shows how much); it is given back when the deal is lost, won or moves back.",
    ],
    related: [
      { route: "/leads", label: "Leads" },
      { route: "/quotations", label: "Quotations", why: "The quotation made from the deal." },
      { route: "/crm-reports", label: "CRM Reports", why: "Pipeline and win rate." },
      { route: "/crm-settings", label: "CRM Settings", why: "Who sees which leads and deals." },
    ],
    flows: ["lead-to-order"],
  },
  {
    id: "crm-tasks",
    route: "/activities",
    module: "CRM",
    title: "Tasks",
    summary: "Follow-up work for the sales team: calls to make, meetings, emails and to-dos, each for a lead, customer or contact.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Plan a follow-up",
        steps: [
          "Click Add.",
          "Enter a title and choose the activity type (Call, Meeting, Email or Task); both are required.",
          "Choose who it is assigned to, the priority and the scheduled time.",
          "Link it to the lead, customer or contact it is about.",
          "Save.",
        ],
      },
      { title: "Close a task", steps: ["Edit it, set the status to Completed and the completed time.", "Or set Cancelled if it is no longer needed."] },
      {
        title: "See and move tasks on a calendar",
        steps: [
          "Click Calendar above the list, then Month, Week or Day; Today, the arrows and the person list pick what you see. Weeks start on the day chosen under Week starts on in Company Settings.",
          "Drag a pending task to another day to move it; it keeps its time of day.",
          "Click a task to open it. To add one at 10:00 that day, click an empty part of the day, or the + that shows when you point at it (with the keyboard: Tab to the +, then the arrow keys).",
          "On a computer the whole month fits in the window. +3 more beside a day's number means three more tasks than there is room for: click it to see that day.",
        ],
      },
      {
        title: "Call when the customer usually answers",
        steps: [
          "Switch on Best time to call under Company → Smart checks.",
          "At the top of Tasks click Show beside Best time to call: the call follow-ups of the next two weeks, and overdue ones, that are set outside the hours their customer or lead usually answers.",
          "Each row shows when they usually answer and a better time; click Move to set the follow-up to it, or open the task and pick your own time.",
        ],
      },
    ],
    statuses: [
      { name: "Pending", meaning: "Still to do." },
      { name: "Completed", meaning: "Done; the completed time is recorded." },
      { name: "Cancelled", meaning: "Not needed any more." },
    ],
    fields: [{ name: "Priority", meaning: "Low, Medium or High; high-priority tasks are counted on the card at the top." }],
    rules: [
      "The completed time can't be before the scheduled time.",
      "My tasks shows only the tasks assigned to you.",
      "When CRM Settings shows sales people only their own, you see the tasks assigned to you, added by you or on a lead you can see, and every task about a customer.",
      "Best time to call learns from the last year: WhatsApp and email the customer or lead sent, calls and meetings logged in Interactions, and call tasks marked done on the day they were due. Messages sent to them don't count. Hours go in 2-hour bands; a usual band needs at least 4 such times and 40% of them, and a usual weekday likewise. Move needs the right to edit CRM records and changes only the task's time; its reminder comes again for the new time.",
    ],
    related: [
      { route: "/communication-history", label: "Interactions", why: "Record what was said." },
      { route: "/leads", label: "Leads" },
    ],
  },
  {
    id: "crm-interactions",
    route: "/communication-history",
    module: "CRM",
    title: "Interactions",
    summary: "The history of every email, call, meeting and message with leads and customers, so anyone can see what was last said.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Record a conversation",
        steps: [
          "Click New Interaction.",
          "Choose the lead or the customer (one is required) and, if you like, the contact person.",
          "Choose the type (Email, Call, Meeting, Video call, WhatsApp, Chat, SMS, Other) and the date and time.",
          "Enter the subject and notes. Dictate types what you say into the notes; check names and numbers before you save.",
          "Save.",
        ],
      },
      {
        title: "Close the open tasks and plan the next follow-up",
        steps: [
          "After you add an interaction, a Follow up window opens.",
          "Under Open tasks, the lead's or customer's pending tasks are ticked: untick any the conversation didn't settle.",
          "Under Plan the next follow-up, change the title, type and date if you like (a call a week ahead at 10:00 is suggested), or untick it.",
          "Click Save to mark the ticked tasks done and add the new task, or Skip to leave everything as it is.",
        ],
      },
      {
        title: "Save what your note says to do next",
        steps: [
          "An administrator switches on Call and visit notes under Company → Smart checks. Next steps then opens in place of the Follow up window, also after Check out on Visits and Record Communication on Customers.",
          "From your note lists the tasks and the promise to pay it found, each with your own words below it. Write plainly: \"Call back Thursday\", \"Send quotation tomorrow\", \"They will pay 5,000 on Sunday\".",
          "Untick what is wrong, or press the pencil to change the title, type, time or amount. Another task adds one yourself.",
          "Their deal shows a new expected close date or value the note mentions, old and new side by side. Nothing there is ticked for you; with several open deals, choose which one first. If the deal sounds lost, a link opens it, where you give the reason.",
          "Under Open tasks, tick what is done now. Only a call or meeting that was due is ticked for you.",
          "Press Save, or Skip to leave everything. Your note is saved either way, just as you wrote it.",
        ],
      },
      {
        title: "Turn your call notes into the interaction, tasks and deal changes",
        steps: [
          "Click Notes to follow-ups. Opened from a customer's or lead's interactions it is already about them; otherwise choose Customer or Lead, then which one.",
          "Type what was said in your own words, or click the microphone and say it. Then click Read my notes.",
          "Claude (Anthropic's AI) proposes the interaction (how, when, subject, the contact), the follow-up tasks with day, time and who does them, a promise to pay, and changes to an open deal: stage, value, expected close and probability.",
          "Each part shows what was checked. Things that need a look start unticked: a task on a day that has passed or already planned, a deal marked won or lost, a value that changes by more than half.",
          "Change anything, choose another deal or Not about a deal, pick Tidy summary or My own words for the notes kept, and untick what you don't want. When it happened is now or earlier; for a next meeting or call, click Add a follow-up and choose the day under Planned for.",
          "Click the Save button, which says what it saves. Back to my notes lets you reword them and read again; Reset clears everything. Both ask first. Everything is saved together, or nothing is if one part is refused.",
        ],
      },
      { title: "Read the notes", steps: ["Click View Notes on a row."] },
    ],
    rules: [
      "Type, subject and date are required.",
      "Notes to follow-ups uses one AI use each time it reads; checking another deal and saving use none. Only what you save is kept, through the same rules as saving by hand: the deal's credit check, pipeline steps and stock holds apply, and a won or lost deal needs what the Deals page asks for.",
      "It never makes a new deal and never changes a deal's products or quantities; a deal whose value comes from its products keeps it. A promise to pay is kept only for a customer, in the company's currency.",
      "Adding tasks needs the right to create in CRM and changing a deal the right to update; without them those parts are only shown.",
      "The cards count all communications and the emails, calls and meetings.",
      "The new follow-up task is assigned to you and shows on Tasks; you get its reminder before it's due.",
      "An interaction counts as a follow-up: it closes the \"No follow-up\" bell alert on the lead or on the customer's open deals.",
      "Next steps reads by fixed rules, in English, Arabic and common Hindi words: at most three tasks a note. What is already done, refused or asked is no task, and an unusual sentence may give none. A plan without a day is set for the next day and says so; \"next week\" means its Thursday.",
      "The promise to pay shows only for a customer, and only to people who may also change invoices.",
      "A deal change shows only to people who may edit deals. The value isn't offered when the deal's priced products make it, or when it is written in another currency. A note never changes the stage. If a colleague changed the deal meanwhile, it isn't saved and you are told.",
      "Editing an interaction keeps the promise to pay logged with it.",
      "What was sent with Send a message is here by itself, with where it went. It can't be changed: it stays as it was sent.",
      "When CRM Settings shows sales people only their own, you see the interactions you logged, those on a lead you can see, and every one about a customer.",
    ],
    related: [
      { route: "/activities", label: "Tasks", why: "Plan the next step." },
      { route: "/contactPerson", label: "Key Contacts" },
    ],
  },
  {
    id: "crm-phone",
    route: "/crm-phone",
    module: "CRM",
    title: "My day",
    summary: "Your own day on one page, on the phone or at your desk: new alerts, today's visits, tasks due or late, new leads and deals about to close.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Go through your day",
        steps: [
          "Open CRM → My day on your phone. On the phone's Home Screen it is one tap away: install MyTrade as an app first (My Profile help).",
          "Tap a visit to open it on Visits, where you check in and out.",
          "Tap a task, lead or deal to open its record; the phone button calls.",
          "Tap the circle beside a task when it is done. Undo takes it back.",
          "With the smart check Call and visit notes on, Add a note appears on a call or meeting you just marked done. Type or dictate how it went: it is kept under Interactions, and Next steps then shows what it says to do.",
          "With the smart check Day plan for each rep on, Suggested route for today lists up to eight stops in route order from your last check-in, each with its reason; tap Plan to add one to today's visits.",
          "With the smart check Better next steps on, Do these first lists your five most important steps across your leads, deals and customers; Show more gives up to 20. Late tasks stay in their own list below.",
          "With the smart check Meeting brief on, the clipboard button beside a visit, or beside a call or meeting with a customer or lead, opens what to know before you go.",
          "The four figures at the top count what is late, due today, new and closing soon. Refresh reads everything again; coming back to the page after a minute does too.",
        ],
      },
      {
        title: "Get alerts on this phone",
        steps: [
          "Under Phone notifications, tap Turn on for this device and allow notifications when the phone asks.",
          "On an iPhone or iPad, first add MyTrade to the Home Screen (Share, then Add to Home Screen) and open it from its icon.",
          "Tap Send a test: it appears in a moment, also with MyTrade closed. Tapping an alert opens its record.",
          "Turn off stops them on this device; Remove takes another of your devices off, such as a phone you lost.",
        ],
      },
    ],
    rules: [
      "The page shows only what is yours, also for a manager who sees the team's records elsewhere.",
      "Tasks are those assigned to you (or added by you for nobody) that are still open and due today or earlier. Deals are your open ones expected to close within 7 days, or whose day has passed.",
      "A visit you forgot to check out of on an earlier day stays on the list until you check out.",
      "When someone else plans, moves, hands over or cancels a visit of yours, you get an alert.",
      "Which alerts come to phones is your company's choice (Notification Settings → Alert channels → Phone notifications): approvals, reminders and deliveries unless changed. They go only to the person each alert is for.",
      "Signing out stops notifications on that device; signing in there again turns them back on, unless someone else signed in there in between. Nobody else ever gets yours.",
      "Notifications need MyTrade opened over https, and push keys on the server. Without them the page says so, and the bell works as before.",
    ],
    related: [
      { route: "/crm-visits", label: "Visits", why: "Plan visits, check in and out." },
      { route: "/activities", label: "Tasks" },
      { route: "/sales-rep", label: "Rep Mode", why: "Orders and payments at the customer's." },
    ],
  },
  {
    id: "crm-brief",
    route: "/crm-brief",
    module: "CRM",
    title: "Meeting brief",
    summary: "One page before a call or visit: who they are, what is open, and up to five things to talk about.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Get ready for a call or visit",
        steps: [
          "An administrator switches on Meeting brief under Company → Smart checks.",
          "Open a customer, lead or deal and press Brief. On Deals, the clipboard icon on a row does the same.",
          "Read What to talk about first: problems to clear up, then what to sell. Each line says why it is there.",
          "Look through the sections below it. New marks what came after the last call, meeting or visit.",
          "Press a number or name to open that record, or Call beside a contact.",
          "On a phone the sections below Last contact are folded: tap one to open it. The clipboard button on My day and Brief on a planned visit open the same page.",
          "On a computer, Print puts it on A4 in black and white, with your name at the bottom.",
        ],
      },
    ],
    rules: [
      "With Tone alerts on, a customer who wrote that they are unhappy or may leave comes first of all: Start with what went wrong, with their own words.",
      "The points, in this order: a message waiting for an answer; a ticket waiting for us or open for more than 7 days; an order past its expected day; a missed promise to pay, or money more than 30 days late; a quotation without an answer; a deal expected to close within 7 days or already past it; buying much less; usual items due again; a maintenance contract ending within 60 days; a lead nobody has contacted. The first five that fit are shown.",
      "You see only what you may open already. Orders, quotations and usual items need the right to view sales. Without finance rights you see that money is late, not how much.",
      "A brief from a deal is about its customer, with that deal first; a deal with only a lead opens the lead's.",
      "Usual items need at least three buying days in the last 180 days.",
      "If something couldn't be read, the page says so and shows the rest. It is read when you open it; nothing is sent, changed or stored.",
    ],
    related: [
      { route: "/crm-visits", label: "Visits", why: "Plan the visit and write what came of it." },
      { route: "/communication-history", label: "Interactions", why: "Log the call afterwards, so the next brief knows it." },
    ],
  },
  {
    id: "crm-visits",
    route: "/crm-visits",
    module: "CRM",
    title: "Visits",
    summary: "Visits to customers and leads, made for the phone: plan the day, check in and out where you are, say how it went and add a photo.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Plan a visit",
        steps: [
          "Click Plan a visit.",
          "Choose Customer or Lead, then which one.",
          "Choose the day and, if you like, the time and the purpose.",
          "A manager can choose who makes the visit; otherwise it is yours.",
          "Click Plan the visit. It shows on that day's list.",
        ],
      },
      {
        title: "Check in and out at the customer's",
        steps: [
          "On the day, open Visits on your phone and click Check in on the visit. With the smart check Meeting brief on, Brief on a planned visit shows what to talk about first.",
          "The first time, read what is shared and click Agree and check in; the browser then asks to allow your location.",
          "While you are there, Add a photo takes a picture with the camera (a shelf, a delivery, the shop front).",
          "When you leave, click Check out, write how it went and what comes next, and click Check out again. With the smart check Call and visit notes on, Next steps then offers the tasks, promise to pay and deal changes your note mentions (Interactions help).",
          "Or click Follow-ups from my notes on the finished visit: it reads what you wrote with AI into follow-up tasks and deal changes, as Notes to follow-ups does on Interactions. The visit itself stays the record, so no interaction is added.",
        ],
      },
      {
        title: "Check the shelf from the photo",
        steps: [
          "Shown on a visit with a photo when Shelf photo check is on (Company → Smart checks), AI is on for your company and you may create in CRM.",
          "Take the photo straight from the front, close enough to read the price tags. Click Check the shelf, then Read the shelf. Each reading is one AI use, and only the photo is sent.",
          "It lists the facings and price tags of your products and of others, your share of all facings, and the empty places. Your products are known by the names and brands in Products; \"your brand, product not certain\" means the size or name fits none or several.",
          "While you are checked in, Use in the outcome opens the check-out with the finding as text. Compare it with the shelf and change it before you save; the reading itself isn't kept.",
        ],
      },
      {
        title: "Follow your team's visits",
        steps: [
          "A manager sees the visits of their team (or everyone's, when they see all records) and can pick one rep.",
          "Each visit shows when the rep checked in and out, the minutes on site, and whether they were at the customer's usual place.",
          "Use the arrows at the top to look at other days.",
          "See this day on the map opens the Visit map; the Visit Report counts a longer period.",
        ],
      },
    ],
    rules: [
      "Your location is taken only at check-in and check-out, never at other times, and only after you agreed. Stop sharing at the foot of the page; then you can't check in until you agree again.",
      "You check in only on the visit's own day, to one visit at a time, and only to your own visits.",
      "Where you checked in is shown only to you, whoever manages your team, and CRM administrators. Colleagues who see your visits see the times and how far you were from the usual place, not where you were.",
      "The first check-in at a customer or lead remembers where it is. Later check-ins say how far away you were; more than 300 m shows in amber.",
      "A finished visit counts as contact, like a call: it closes the \"No follow-up\" bell alert and is known to the next step on the lead, deal or customer.",
      "Checking out needs the outcome. A photo is a JPG, PNG or WEBP picture up to 10 MB, and counts towards the company's storage.",
      "A planned visit whose day has passed shows as Missed: cancel it or plan it again.",
      "Location needs the site to be opened over https on the phone.",
      "Whoever makes the visit gets an alert when someone else plans it for them, moves it, hands it over or cancels it.",
    ],
    related: [
      { route: "/crm-phone", label: "My day", why: "Today's visits, tasks and leads on one screen." },
      { route: "/crm-visit-map", label: "Visit map", why: "The day's visits and rounds on a map." },
      { route: "/activities", label: "Tasks" },
      { route: "/communication-history", label: "Interactions", why: "Calls and messages with the customer." },
    ],
  },
  {
    id: "crm-visit-map",
    route: "/crm-visit-map",
    module: "CRM",
    title: "Visit map",
    summary: "One day of field sales on a map: who is at a customer now, how far each person has come with their visits, and where they checked in, in order.",
    who: CRM_WHO,
    tasks: [
      {
        title: "See where your team is today",
        steps: [
          "Open CRM → Visit map. It opens on today and reads the visits again every minute.",
          "The figures at the top count the visits: at a customer now, done, to come, missed, and checked in far from the usual place.",
          "The list shows each person with how many of their visits are made and where they are now, or were last.",
          "Click a pin to read the visit: who, when, how long, how it went.",
        ],
      },
      {
        title: "Follow one person's round",
        steps: [
          "Click a person in the list. The map shows only their visits, numbered in the order they checked in and joined by a line.",
          "Click a visit in the list to find it on the map.",
          "An amber edge means they checked in more than 300 m from the customer's usual place; a dotted line leads to that place.",
          "Show everyone brings the others back.",
        ],
      },
      { title: "Look at another day", steps: ["Use the arrows or the date at the top; Today brings you back. The address keeps the day and the person, so you can send the link to a colleague."] },
    ],
    statuses: [
      { name: "At a customer now", meaning: "Checked in and not out yet. On an earlier day it reads Not checked out: the person forgot to." },
      { name: "To come", meaning: "Planned and not visited yet; a white pin with a dashed edge, where the customer usually is." },
      { name: "Missed", meaning: "The day passed without a check-in; a white pin with a dashed amber edge." },
    ],
    rules: [
      "Where people checked in is shown only to them, whoever manages their team (CRM → Teams), and CRM administrators. Under the map it says how many places are not shown to you.",
      "A pin is where someone checked in, not where they are at this moment: the location is taken only at check-in and check-out.",
      "The line joins the check-ins in order. It is not the road taken.",
      "A customer or lead nobody has checked in at yet has no place, so a visit planned there is only in the list. Cancelled visits are only in the list too.",
      "Visits to the same customer share one pin; on everyone's map a pin carries the person's initials and the number of the visit in their round.",
      "The map is OpenStreetMap and needs the internet.",
    ],
    related: [
      { route: "/crm-visits", label: "Visits", why: "Plan visits, check in and out." },
      { route: "/reports/visits", label: "Visit Report", why: "Visits over weeks and months, by person and customer." },
      { route: "/crm-teams", label: "Teams", why: "Who manages whom." },
    ],
  },
  {
    id: "crm-customer-health",
    route: "/crm-customer-health",
    module: "CRM",
    title: "Customer health",
    summary: "Which customers are buying as usual, due to reorder, buying less or have stopped, worked out from their invoices, so you know whom to call first.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Find whom to call",
        steps: [
          "Open CRM → Customer health. The customers who need attention come first.",
          "Click Slipping for those buying less or well past their usual reorder, or Due to reorder for those whose next order is due now.",
          "Read Why for the reason, then click the customer to open them and call, visit or send an offer.",
          "With Tone alerts on, What they say shows who wrote that they are Unhappy or May leave; tick Unhappy customers to see only them. Health and score stay about buying, so a Healthy customer can still be unhappy.",
        ],
      },
      {
        title: "See one customer's health",
        steps: [
          "Open the customer. The Customer health card shows the status, the score, when they last bought, how often they usually buy and when the next order is due.",
        ],
      },
      {
        title: "Act on a customer who is due or slipping",
        steps: [
          "Open the customer from the bell alert or from Customer health.",
          "Click Add a call to put a call on your task list for tomorrow at 10:00, with the reason in it.",
          "Or click New deal: the deal form opens for the customer with their usual order as the amount and the next order date as the close date. Check it and save.",
        ],
      },
    ],
    rules: [
      "Worked out from invoices of the last two years, before tax and in your company's currency. Drafts, cancelled invoices, opening balances and late fees don't count; returns are not taken off.",
      "Usually every: the middle value of the days between the customer's buying days (the last 12), once they have bought on 3 days. The next order is due that many days after the last one.",
      "Due to reorder: the next order is due within 3 days or is late. Slipping: it is late by more than half the usual gap, or the last 90 days came to less than half the 90 days before. Stopped buying: nothing for three usual gaps (at least 90 days), or 180 days for a customer without a usual gap. New: first bought in the last 90 days, on fewer than 3 days.",
      "The score (0–100) puts how recently, how often and how much they bought in the last 12 months against your other customers who bought then. It is relative: one customer's score can change when others buy more.",
      "Amounts show only to people who may see finance's figures.",
      "Summarise with AI (on the lead, on the customer, and the page icon in a deal's row) reads the record and its history — contacts, tasks, notes, stage moves, tickets, health — and writes where things stand, key facts, what is still open and the risks, in the language of your screens. It uses one AI use of your company's allowance each time; AI must be on in Company Settings. Phone numbers and email addresses are not sent, and nothing is kept.",
      "Next step, here and on the customer, suggests one thing to do: an overdue task; money over 30 days late; a planned task; then by health — ask why they buy less, call about a late order, offer the next order (or follow the deal already open), win back a stopped customer, or thank a new one. Healthy customers need nothing. With Better next steps on (Company → Smart checks), it also sees a message or ticket waiting for an answer and a missed promise to pay, and doesn't ask for late money while a promised day is still ahead. The Next step filter then shows only high priority ones, those waiting for an answer, with an overdue task, or quiet. Not now, on the open record, hides the step for everyone for 3, 7 or 30 days and shows who did it, with Undo; it comes back sooner when what it is about changes, such as a new purchase. With Tone alerts on too, Call them: they may leave comes first of all, and Call them about what went wrong right after a message that waits; these two go with Dealt with, not with Not now. Suggest with AI, under the step on the open record, reads the record and its history and picks one of the steps possible now, with a sentence on why; it changes nothing, uses one of the plan's AI uses, and your own check comes first.",
      "Every morning the bell tells the owner of the customer's latest deal (else the CRM admins) when a customer becomes due to reorder, starts slipping, or stops buying after that. Once per change, not every day; the alert goes away when they buy again. Customers already stopped when this started are not alerted.",
    ],
    related: [
      { route: "/crm-visits", label: "Visits", why: "Plan a visit to a customer at risk." },
      { route: "/crm-reports", label: "CRM Reports" },
    ],
  },  {
    id: "my-earnings",
    route: "/my-earnings",
    module: "CRM",
    title: "My earnings",
    summary: "Your own sales commission: what you have earned, what finance approved and paid, and what customers' unpaid invoices still hold back.",
    who: [
      { role: "Sales person", can: "Sees their own commission only, once their login is linked to their sales person." },
      { role: "Finance or sales approver", can: "Also sees how much is unpaid on each invoice." },
    ],
    tasks: [
      {
        title: "See what you have earned",
        steps: [
          "Open CRM → My earnings, or click My earnings on the CRM dashboard.",
          "Earned, not yet approved is what your next monthly statement will hold. Approved, to be paid is what finance approved and hasn't paid yet. Paid this year is what was paid to you or sent with your salary.",
        ],
      },
      {
        title: "Release commission held back by overdue invoices",
        steps: [
          "Look at Still to come: when it is red, part of it is held back by overdue invoices.",
          "In Invoices still to be paid the overdue ones come first, with how many days late they are and how much is paid so far.",
          "Follow up with those customers. When they pay, the commission moves to Earned, not yet approved.",
        ],
      },
      {
        title: "See why a month was better or worse",
        steps: [
          "Switch on Commission explained under Company → Smart checks (a company administrator does this).",
          "Open Why your commission changed and choose the month: it lists the reasons against the month before, and the customers behind them.",
        ],
      },
    ],
    rules: [
      "The figures come from Invoice → Sales Commission, with the same rates and the same rule. When commission is earned as customers pay, each invoice earns its share as it is paid; a credit note takes its share away, and a bounced cheque or reversed receipt takes it back.",
      "When your company pays commission on invoicing, nothing waits for customers, so Still to come and the invoice list don't show.",
      "Your login is matched to a sales person in Sales → Sales Persons: by its login, else by your employee record. Without that link the page says so and shows nothing.",
      "You see only your own commission. What is unpaid on each invoice shows only to people who may see customers' figures; everyone else sees how much is paid as a percentage.",
      "Finance approves each month's statement after the month ends, then pays it or adds it to your salary. A month that isn't approved rolls into the next one.",
    ],
    related: [
      { route: "/salesCommission", label: "Sales Commission", why: "Where finance sets the rates and approves the statements." },
      { route: "/sales-persons", label: "Sales Persons", why: "Where a login is linked to a sales person." },
    ],
  },
  {
    id: "service-tickets",
    route: "/tickets",
    module: "CRM",
    title: "Service tickets",
    summary: "Complaints, repairs and questions that come in after the sale, each with a number, an owner and a history until it is resolved.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Open a ticket",
        steps: [
          "Click New ticket.",
          "Enter the subject and choose the customer (and the contact, if you like) or, for someone not yet a customer, the lead.",
          "Choose the category, the priority and how it came in.",
          "Add the product, serial number and invoice number if the ticket is about something sold.",
          "Choose who works on it (you, unless you change it) and write what the customer reported.",
          "Save. The ticket gets a number such as TK-2026-00001.",
        ],
      },
      {
        title: "Work a ticket",
        steps: [
          "Click a row to open the ticket.",
          "Under Move to, click In progress, Waiting on customer or Resolved and save. Resolving asks what was done.",
          "Write a comment at the bottom to keep everyone up to date.",
          "To see what happened so far, click the history icon at the end of the row: the levels the ticket went through, and every step with who did it and when.",
          "Click Edit to change the details or give it to someone else.",
        ],
      },
      {
        title: "Close or reopen a ticket",
        steps: [
          "Open a resolved ticket and click Closed once the customer agrees.",
          "If the problem comes back, click Reopen and write why.",
        ],
      },
      {
        title: "Answer the customer",
        steps: [
          "Open the ticket. A Customer wrote badge shows they are waiting for an answer.",
          "Write in the Answer the customer box and click Send answer. It goes by email or WhatsApp when the ticket follows that conversation, otherwise on the customer portal.",
          "Use the comment box for notes inside the company: the customer never sees comments.",
        ],
      },
      {
        title: "See which customers are unhappy",
        steps: [
          "An administrator switches on Tone alerts under Company → Smart checks.",
          "Unhappy or May leave then shows beside a ticket's subject. Tick Unhappy customers to see only those tickets. The same mark is on Interactions and on the customer, lead or contact.",
          "Open the ticket. A strip at the top shows the customer's own words, who wrote them and when, and the words are lit up in the history.",
          "Call them. Then press Dealt with, or Not a complaint if the words don't mean it. The mark goes for everyone; Undo brings it back the same day.",
        ],
      },
      {
        title: "Get the alert when a customer is unhappy or may leave",
        steps: [
          "With Tone alerts on, the bell tells whoever looks after them: for a ticket, the person working on it; for a lead, its owner; for a customer, the owner of their latest open deal. When there is nobody, or that person is no longer a user, it goes to the CRM admins.",
          "For May leave, the deal's or lead's owner and their team managers are told too.",
          "Click the alert to open the ticket, conversation or lead and read their own words; the alert itself doesn't repeat them.",
          "Press Dealt with once someone has called. The alert closes for everyone.",
        ],
      },
      {
        title: "Make a ticket from an email or WhatsApp",
        steps: [
          "Open the lead, contact or customer and find the mail or the WhatsApp conversation.",
          "Click Make a ticket. New ticket opens filled in with what they wrote.",
          "Check the details and save. The ticket now follows that conversation.",
        ],
      },
      {
        title: "Let customers open tickets",
        steps: [
          "In CRM Settings → Email messages, change the support mailbox and tick Opens service tickets.",
          "In CRM Settings → Service tickets, choose who gets the tickets customers open.",
          "Customers with a portal account can also open and follow requests under Support on the customer portal.",
        ],
      },
      {
        title: "Let rules give and close tickets (CRM admins)",
        steps: [
          "Click Ticket rules.",
          "Click Add a rule. Name it, tick the kinds of ticket, type words such as a product name, choose territories, and tick the people who take turns. The first rule that fits is used, so put the narrow ones on top.",
          "Under Closing, enter after how many days without a word a resolved ticket, or one waiting on the customer, is closed. Leave it empty to never close them.",
          "Choose Try and Save. The list shows what the rules would have done.",
          "When the list looks right, choose On and Save. Look at the ones marked To look at now and then.",
        ],
      },
      {
        title: "Note the parts used and see what to keep in stock",
        steps: [
          "Switch on Spare parts forecast under Company → Smart checks.",
          "Open a ticket and click Add a part under Parts used. Type the code or name and choose the part, then enter how many and the day, and save.",
          "Click Take off beside a part noted by mistake.",
          "Under the list of tickets, click Show beside Spare parts forecast: what may run short comes first, with how many the next 90 days will probably need and how many to keep.",
          "Order the parts as usual. Noting a part doesn't take it out of stock.",
        ],
      },
      {
        title: "Accept or decline a warranty claim",
        steps: [
          "Open a repair, return or complaint that has a serial number. Warranty claim shows whether it is decided.",
          "Look at the warranty and the claim check above it.",
          "Click Accept, or Decline and write why, then Save. Take back opens the claim again.",
          "Tell the customer in an answer: they don't see the decision.",
        ],
      },
      {
        title: "Let a rule accept plain warranty claims (CRM admins)",
        steps: [
          "Click Warranty rule.",
          "Enter the largest value a unit may have been sold for, and tick the kinds of ticket (repairs only, to start with).",
          "Choose Try and Save. The list shows which claims the rule would have accepted, and why it left the others.",
          "When the list looks right, choose On and Save. Look at the ones marked To look at now and then.",
        ],
      },
    ],
    rules: [
      "Tone alerts reads what customers write by email, on WhatsApp and on the portal by fixed rules, in English, Arabic and common Hindi words. Words that are denied (\"no complaints\"), said about another supplier or about a price don't count. It misses polite complaints and voice messages.",
      "A mark lasts 30 days. Unhappy also ends when the ticket is resolved or the customer writes that it is solved; May leave stays until someone deals with it. A new message like that makes a new mark.",
      "One alert per conversation or ticket in 7 days, unless Unhappy becomes May leave, or they complain again after Dealt with. After Not a complaint only May leave rings in those days. It closes when the mark ends. Messages from before Tone alerts was switched on get a mark but no alert. The usual alert for a new message still comes.",
      "The warranty rule (off until a CRM admin switches it on) accepts a claim only when the unit is in warranty, an invoice sold it to this customer for no more than your limit, and there is no other claim on the serial number. It looks when a ticket is opened or changed. It never declines a claim, and once a person has decided a ticket's claim it leaves that ticket alone.",
      "Changing a ticket's serial number, product or customer opens its warranty claim again.",
      "Not finished shows the tickets that are open, in progress or waiting on the customer. Only mine shows those given to you.",
      "Subject and the customer or lead are required.",
      "Tickets are never deleted: a ticket opened by mistake is closed.",
      "When CRM Settings has service levels, the Service level column shows the clock that matters now: the first answer until someone answers, then resolving (On track, At risk once 80% of the time is used, Paused while waiting on the customer, Missed, Met). The ticket shows both clocks. The person working on it is alerted when time runs short; the CRM admins too when it runs out.",
      "With Service level risk on (Company → Smart checks), a box above the list names running tickets that will probably miss their time to resolve: at least half of the past tickets like it that took this long missed the time; the tickets due before it take its person longer than it has left; or half its time is used and nobody has it. For the last two it may name a colleague who has resolved that kind of ticket and has room: Give it to them, or Open the ticket first.",
      "With Ticket sorting and earlier answers on (Company → Smart checks), the box Tickets to sort above the list names open tickets whose type or priority may not fit what the customer wrote. Change to sets what is suggested; Fine as it is hides it on this device. On a ticket you also see up to three solved tickets like it: Put it in the answer copies the earlier answer to the answer box, where you read and change it before you send it.",
      "When your company has AI on and you may change tickets, Tickets to sort also offers Sort with AI for tickets still under Question or Other that the fixed rules say nothing about. One AI use reads up to 25, the one waiting longest first, and lists what it suggests under Suggested by AI with the customer's own words. Only what the customers wrote is sent, without e-mail addresses or phone numbers. Nothing changes until you choose Change to. A suggestion goes away when the customer writes again or the ticket is changed.",
      "When your company has AI on, Write the answer with AI sits under the answer box (one AI use each time). It writes from the ticket's conversation (not your comments), its product and warranty, the solved tickets like it with the other customers' names and numbers taken out, and your published help articles about it; what you typed in the box is taken as the point to make. It writes in the language of the customer's last message, as an email or a short WhatsApp or portal answer. It then warns when the answer promises what you didn't ask for (a refund, a replacement, something free, a discount, compensation, a visit on a set day, or warranty cover the ticket doesn't show) and lists numbers that aren't in the ticket. Nothing is sent until you choose Send answer; Put my text back brings back what you had typed.",
      "With Ticket details from the message on (Company → Smart checks), an open ticket shows Found in the message: the serial number, product and problem the customer wrote, for fields that are empty or a subject that says little. Fill in saves that one. On New ticket, write or paste the message under What the customer reported and choose Find the details in this text; choose the customer first, as serial numbers are checked against what they bought.",
      "When your company has AI on, Read with AI sits beside those (one AI use each time). It reads the customer's message for a product described in their own words, the serial numbers they gave, the problem, and the type and urgency. Each part is checked before it is shown: a serial only when it is written in the message, and checked against your invoices and stock; a product only from your catalogue, the ones this customer bought first (when more than three fit, it says so and you choose); a type or a higher priority only with the customer's own words, which it shows. Nothing is saved until you choose Fill in.",
      "With the Warranty claim check on (Company → Smart checks), a complaint, repair or return with a serial number is held against the sale, the warranty dates on the day it was opened, and earlier claims; what doesn't fit is listed on the ticket.",
      "A ticket with a serial number shows its warranty: In warranty, Out of warranty or Warranty not known. The serial's own warranty dates in inventory win; otherwise it runs from the date of the invoice that sold the serial, for the months in CRM Settings → Warranty terms. When the ticket names no product or invoice, they are filled in from that sale. Opening the ticket checks again; it also warns when the serial was sold to another customer.",
      "Every change, move and comment is kept in the history with who did it and when. On the open ticket the history is folded to its last step: click it to read all of it. It opens by itself when the customer waits for an answer.",
      "The person a ticket is given to gets a bell alert. It clears when the ticket is resolved, closed or given to someone else.",
      "When CRM Settings shows sales people only their own, they see the tickets given to them or their team, those they opened, and those on a lead they can see.",
      "When the customer writes on a ticket that follows their conversation, the message lands on the ticket: a waiting ticket moves to In progress and a resolved one opens again. A closed ticket takes nothing more.",
      "Ticket rules (off until a CRM admin switches them on) look only at tickets saved with nobody in Assigned to. New ticket starts with you there: choose Unassigned to let the rules choose. When no rule fits, tickets customers open go to the person in CRM Settings, as before.",
      "With the rules on, a ticket is closed after silence only when the customer was answered in writing and isn't waiting. Any comment, answer or change starts the days again, complaints are left alone unless you untick them, and the days count from when the rules were switched on at the earliest.",
      "With the rules on, a customer can close a resolved ticket: with It's solved on the portal, or a message that says only that it works now.",
      "While the customer waits, the person working on the ticket, or else the CRM admins, get a bell alert. It clears when someone answers or the ticket is resolved.",
      "WhatsApp messages never open a ticket by themselves: make one from the conversation.",
      "On the portal a customer sees the answers and the resolution, never comments, who works on it or its priority. They can open up to 20 tickets a day.",
      "A ticket for a lead that follows no conversation can't be answered from here.",
    ],
    related: [
      { route: "/communication-history", label: "Interactions", why: "What was said with the customer." },
      { route: "/activities", label: "Tasks" },
      { route: "/reports/tickets", label: "Ticket Report", why: "How fast tickets are answered and resolved." },
    ],
  },
  {
    id: "knowledge-base",
    route: "/knowledgeBase",
    module: "CRM",
    title: "Knowledge base",
    summary: "Your company's own articles about problems customers have and what solves them, so the next ticket like it is answered faster. For staff only.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Write an article",
        steps: [
          "Click New article.",
          "Under Title write the problem as a customer would say it, for example: AC does not cool after a power cut.",
          "Under How it shows use the customers' own words. Under What solves it write the steps, for example: 1. Reset the breaker. 2. Hold Mode for 5 seconds.",
          "Choose a category and type the product if it is about one.",
          "Tick Published when it is ready, and Save. Without the tick it stays a draft.",
        ],
      },
      {
        title: "Use an article on a ticket",
        steps: [
          "Open a ticket that isn't finished. From the knowledge base shows up to three published articles with the same words.",
          "Check that it is the same problem.",
          "Click Put it in the answer, read and change it, then send the answer.",
        ],
      },
      {
        title: "Write articles for problems you solve again and again",
        steps: [
          "An administrator switches on Articles from solved tickets under Company → Smart checks.",
          "At the top of Knowledge base you see problems solved three times or more in the last 12 months without an article. Show the tickets lists them.",
          "Click Draft with AI, or Write it myself to start from what was done on one of them.",
          "Read the draft against the tickets. The yellow box names what differs between them and any number they don't have.",
          "Tick Published and Save, or click Not needed.",
        ],
      },
    ],
    rules: [
      "Customers never see the articles, not on the portal either. An answer reaches them only when you send it.",
      "Everyone who can open CRM reads all articles, drafts too. Only published ones show on tickets.",
      "Tickets and articles are matched by the words they share, in the same language: an English article isn't found for an Arabic ticket.",
      "A problem leaves the top list once an article, even a draft, was written from one of its tickets or says the same. Not needed hides it on this device until three more are solved.",
      "Only tickets you can see are counted, and only those where somebody wrote what was done. Maintenance visits don't count.",
      "Draft with AI uses one of the company's AI uses and reads up to 10 of the tickets. The names of the customer, contact and staff, phone numbers, email addresses and serial numbers on the ticket are taken out first; other names typed in the text are not. Nothing is saved until you save it.",
    ],
    related: [
      { route: "/tickets", label: "Service tickets", why: "Where the articles show." },
    ],
  },
  {
    id: "key-contacts",
    route: "/contactPerson",
    module: "CRM",
    title: "Key Contacts",
    summary: "The people you deal with at each customer, and their part in buying decisions.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Add a contact",
        steps: [
          "Click Add Contact Person.",
          "Enter the full name (required), email, phone and designation.",
          "Choose the company (customer) they work for (required) and their role.",
          "Save.",
        ],
      },
    ],
    fields: [{ name: "Role", meaning: "Decision maker, Influencer, Buyer or User: who to talk to about what." }],
    rules: [
      "The cards count all contacts, those linked to customers, decision makers and influencers.",
      "No messages or No calls beside an address: they asked for nothing at all there. A contact's details show what they agreed to on each channel (Consent & Opt-outs).",
    ],
    related: [{ route: "/customer-management", label: "Customers" }],
  },
  {
    id: "segments",
    route: "/customer-segment",
    module: "CRM",
    title: "Segments",
    summary: "Groups of customers (e.g. Key accounts, Hospitals, Retail chains) for targeting and reports.",
    who: CRM_WHO,
    tasks: [
      { title: "Make a segment", steps: ["Click Add Segment.", "Enter the segment name (required) and a description.", "Save."] },
      {
        title: "Make a segment from rules",
        steps: [
          "Click Add Segment and set Who is in it to Worked out from rules; choose Customers or Leads.",
          "Add rules, e.g. Health is Slipping and City is Dubai, and choose all or any of the rules.",
          "Click Who is in it now? to see how many match, then save. Click the count in the list to see them.",
        ],
      },
      {
        title: "Add or remove customers",
        steps: ["Open the segment and choose Manage customers.", "Search by name, email, phone or code and tick the customers.", "Add or remove them in one go."],
      },
    ],
    rules: [
      "The cards count segments, active ones, customers in segments and empty segments.",
      "A segment worked out from rules covers customers or leads and is worked out each time it is opened, so they join and leave as their details change. Customer rules: type, city, country, health, days since last purchase, buying days, open deal, another segment, how long they have been a customer; bought in the last 12 months and overdue amount only for those who may see customers' money figures. Lead rules: status, source, campaign, city, country, interest, owner, how long ago it came in.",
      "Customers who never bought don't match purchase rules; use Health is No sales for them. A list of values (Dubai, Sharjah) matches any of them.",
      "Lead segments only show the leads you may see. Which kind a segment is, and whether it is of customers or leads, is chosen when it is made.",
    ],
    related: [{ route: "/customer-management", label: "Customers", why: "Add one customer at a time from its row menu." }],
  },
  {
    id: "campaigns",
    route: "/campaigns",
    module: "CRM",
    title: "Campaigns",
    summary: "Send a marketing email or WhatsApp template to everyone in a segment, now or at a time, and see who got it.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Send a campaign",
        steps: [
          "Make the message first under CRM → Message templates, with Marketing as its purpose (email, or a WhatsApp template Meta approved).",
          "Click New campaign, give it a name, and choose the segment and the template.",
          "Check how many would get it now, then choose Send now or Send at a time, and send or plan it.",
        ],
      },
      {
        title: "See what a campaign did",
        steps: [
          "Click a campaign in the list.",
          "The cards show how many it was sent to, skipped (no yes to news and offers, no address), failed, replied, opted out and bought within 30 days.",
          "Each person shows Sent, Skipped or Failed with the reason, and whether they replied, opted out or bought since.",
        ],
      },
      {
        title: "Find out who to write to",
        steps: [
          "On Campaigns, click Suggest customers in the box Who to write to (shown when the Campaign audience smart check is on).",
          "Compare the goals: how many customers each one means now, and how many such customers bought within 30 days after a campaign and without one.",
          "Click Make the segment and start a campaign; the new campaign opens with that segment chosen.",
        ],
      },
      { title: "Stop a campaign", steps: ["Open a planned or sending campaign and click Cancel campaign.", "Nobody who hasn't had it yet will get it."] },
    ],
    rules: [
      "Only people who said yes to news and offers on that channel get it; their yes is asked again just before their message goes. Record a yes under CRM → Consent & Opt-outs.",
      "Emails carry an opt-out link; a WhatsApp reply of STOP opts them out.",
      "A customer gets it through their main contact with an address, else at the customer's own address. Leads get it at theirs.",
      "Unless you choose a language for the campaign, each customer gets the template in their Message language, when it is written in it.",
      "Who gets it is fixed when the campaign is made, from the segment as you see it then. Up to 5,000 people a campaign.",
      "Messages go in batches of 40 a minute. Each one sent is logged as an interaction on the customer, contact or lead.",
      "Someone a template's field isn't known for (e.g. a first name) is skipped rather than sent a message with a gap.",
      "A campaign email can be written with AI under Message templates (Write it with AI): it is told what you wrote and the segment's rules, never who is in it, and adds no price, discount or date of its own.",
      "Replied: they wrote to the company's WhatsApp number or one of its mailboxes after their message. Opted out: they said no to news and offers on that channel since.",
      "Bought within 30 days: an invoice to the customer, or to the customer a lead became, in the 30 days after their message, whatever the reason. The amount (before tax) shows only to people who may see customers' money figures.",
    ],
    related: [
      { route: "/customer-segment", label: "Segments", why: "Who a campaign goes to." },
      { route: "/templates", label: "Message templates", why: "What a campaign says." },
      { route: "/consents", label: "Consent & Opt-outs", why: "Who said yes to news and offers." },
    ],
  },
  {
    id: "amc-contracts",
    route: "/amc-contracts",
    module: "CRM",
    title: "Maintenance contracts",
    summary: "Annual maintenance contracts (AMC) for a customer's products: tickets on them are marked, preventive visits open tickets by themselves, and you're reminded before one ends.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Make a contract",
        steps: [
          "Click New contract, choose the customer and give it a name.",
          "Set the start and end (a year by default), what it covers (parts and labour, or labour only) and how many preventive visits a year.",
          "Add the serial numbers or products it covers, or none for everything of the customer's, and choose who looks after it.",
        ],
      },
      {
        title: "Renew a contract",
        steps: ["Open the contract and click Renew.", "The next period starts the day after it ends, as long, with the same items, visits and value. Change anything with Edit."],
      },
      { title: "See its tickets", steps: ["Open the contract: its tickets are listed at the bottom. Click one to open it."] },
    ],
    rules: [
      "A ticket for the customer on a covered serial or product shows Under maintenance contract, unless it is still in warranty. A serial listed on a contract wins over a product, a product over a contract with nothing listed.",
      "Preventive visits are spread evenly over the contract from the start (4 a year: every 3 months). On the day, a Maintenance ticket opens for the person who looks after the contract.",
      "30 days before the end, they (or the CRM admins, when nobody looks after it) get a bell alert, unless it was renewed.",
      "Contracts are never deleted: cancel one instead. Its tickets keep their link and no more visits open.",
      "The contract value shows only to people who may see customers' money figures.",
      "With Contract renewal risk on (Company → Smart checks), a box above the list names contracts that end within 90 days, or ended up to 30 days ago, and may not be renewed. The signs: it ended already, an invoice more than 30 days late, two complaints or more, a ticket open for more than two weeks, no ticket in half a year but the planned visits, or an earlier contract the customer let end. Two signs or more are strong ones.",
      "Write a renewal offer, in that box, makes a text in the customer's language with the next period, the work done and, if you may see it, the price. Nothing is sent and nothing is renewed: copy it, and click Renew in the contract when the customer agrees.",
    ],
    related: [
      { route: "/tickets", label: "Service tickets", why: "Where AMC tickets and visits are worked on." },
      { route: "/crm-settings", label: "CRM Settings", why: "Warranty terms and service levels." },
    ],
  },
  {
    id: "operations-opportunities",
    route: "/operations-opportunities",
    module: "CRM",
    title: "Opportunities from operations",
    summary: "Customers worth contacting because of something the system already knows: a contract or warranty about to end, goods back in stock, new stock of a slow product, or credit that is free again. You decide what to do with each one.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Turn it on",
        steps: [
          "A CRM admin clicks Turn on (later: Settings).",
          "Set how many days before a contract or warranty ends to look (60 by default, 7 to 180).",
          "For each reason choose Off, Suggest, or Make a task by itself.",
          "Tick the lost reasons that mean the goods weren't there (Product not available, until you choose), and click Save. The first look runs at once.",
        ],
      },
      {
        title: "Work through the list",
        steps: [
          "Read why the customer is listed, what it is about and who looks after them.",
          "Click Make a deal to start a deal with the same products, or Make a task for a follow-up task. Where an open deal waits, open that deal instead.",
          "Click Dismiss if it is no opportunity, and say why.",
        ],
      },
      { title: "See what was decided", steps: ["Under Show, choose Decided in the last 90 days.", "Put back returns a dismissed one to the list."] },
      {
        title: "See which reasons pay off",
        steps: [
          "Under Show, choose Results by reason, and the period.",
          "Read for each reason how many were listed, dismissed, made a task or a deal, and how many of those deals were won.",
          "Turn off a reason that brings nothing in Settings.",
        ],
      },
    ],
    rules: [
      "It looks every morning. Look now does it at once.",
      "Whoever looks after a customer gets one bell alert when a look finds something new for them, with how many wait in all. What nobody looks after goes to the CRM admins. The alert closes when nothing waits any more.",
      "The CRM dashboard shows how many wait, and Ask MyTrade answers questions such as: Which maintenance contracts can we renew?",
      "The results count only deals made from this page, not those made later from a task.",
      "Maintenance contract ending: not cancelled, not renewed, and no later contract covers the same thing. One that ended up to 30 days ago is still listed.",
      "Warranty ending: units sold with serial numbers that no maintenance contract covers, one line per invoice. The date is the unit's own warranty date, else the invoice date plus the warranty term in CRM Settings. Units returned or sold on are left out.",
      "Back in stock, lost deal: lost in the last 180 days for one of the chosen reasons, some of the goods came in since, and all of them are free now. Services on the deal don't count.",
      "Back in stock, ended quotation: it ended in the last 90 days without an answer, there wasn't enough in stock that day, and there is now. A later quotation for the same product takes its place.",
      "New stock of a slow product: a delivery in the last 30 days of a product Stock Aging counts as slow. It is offered to customers who bought it in the last 12 months, one line per customer, at most 100 new customers a day. Products you decided on aren't offered to that customer again for 90 days.",
      "Credit is free again: a customer with an open deal or an ended quotation came off credit hold, has no invoice overdue too long, or is within the credit limit. The page notices this from the day it is switched on, and lists it for 30 days.",
      "Customers who bought the goods since, are closed, blocked or on credit hold, or stand for walk-in sales are left out. If stock, sales or finance can't be read, the lines that need them stay as they were.",
      "Each contract, invoice, deal or quotation is suggested once, and not while the customer has an open deal for one of the same products. One that no longer applies leaves the list by itself.",
      "Deals and tasks go to whoever looks after it: the contract's or deal's owner or the quotation's sales person, else the owner of the customer's latest deal. When nobody does, they are yours if you make them.",
      "Nothing is sent to the customer, and a deal is never made by itself.",
      "The value shows only to people who may see customers' money figures.",
    ],
    related: [
      { route: "/amc-contracts", label: "Maintenance contracts", why: "Renew the contract itself." },
      { route: "/crm-settings", label: "CRM Settings", why: "Warranty terms, lost reasons and the credit check." },
      { route: "/opportunities", label: "Deals", why: "Where the deals you make are worked on." },
    ],
  },
  {
    id: "tenders",
    route: "/tenders",
    module: "CRM",
    title: "Tenders",
    summary: "The tenders you bid for: each with its client, deadline and deal, the bill of quantities (BOQ) imported from Excel, a submission checklist and the competitors.",
    who: CRM_WHO,
    tasks: [
      {
        title: "Register a tender",
        steps: [
          "Click New tender and give its title and the client's tender number.",
          "Choose the client: a customer, a lead, or type the name of a client not in the CRM yet.",
          "Set the submission deadline, and the questions date, site visit, bid validity, estimated value and bid bond when the tender gives them.",
          "Leave Make its deal ticked to open a deal for it, in the Tenders pipeline when the company has a pipeline with Tender in its name.",
        ],
      },
      {
        title: "Fill a tender in from its document",
        steps: [
          "Needs AI features on in Company Settings. Click New tender (or Edit on one being prepared) and click Fill in from the tender document.",
          "Choose the PDF or a photo, up to 10 MB, or paste the text. For a long tender, upload only the instructions and conditions. Save a Word file as PDF first. Click Read it: this is one AI use.",
          "Check the dates, bid bond, validity and the rest against the document; the page each was found on is shown. What you had already entered stays unless you tick the new value.",
          "Read the notes: a deadline that is close or has passed, a date without a time (12:00 is filled in), a bond given as a percentage, or a tender you already registered.",
          "Tick the requirements to follow up, such as licences, certificates and papers to hand in. MyTrade doesn't decide whether you meet them.",
          "Click Fill in the form, check it and click Save. The requirements become checklist items, and the tender can't be marked submitted until they are ticked.",
        ],
      },
      {
        title: "Import the BOQ",
        steps: [
          "Open the tender, go to BOQ and click Import from Excel or CSV.",
          "The file needs a header row with a description and a quantity column; item number, unit and section columns are read when there.",
          "A row with a description but no quantity becomes the section title of the rows under it.",
          "Check the lines, match any to our products, and click Save the BOQ.",
        ],
      },
      {
        title: "Import the BOQ with BOQ reading on",
        steps: [
          "An administrator switches on BOQ reading under Smart checks. For Excel it uses no AI.",
          "Click Import from Excel, PDF or photo and choose the Excel or CSV file. For a PDF or a photo, see the next task. Every sheet is read, and totals, repeated headers and hidden rows are kept apart and shown under Not used.",
          "Tick the sections you want. Lump sums are ticked and go in as 1 LS. Rate only items can be added, and need a quantity before you save.",
          "If the columns were taken wrongly, click Columns, say which is which and click Read again. Then click Put in the BOQ.",
          "Our products are filled in where they are sure, marked Suggested or Chosen before. For the others, click one under Did they mean, or choose from the list. To choose and Without a product show only those lines.",
          "Click Save the BOQ. Your choices are remembered for the next BOQ with the same words. For a BOQ already there, click Suggest products.",
        ],
      },
      {
        title: "Import the BOQ from a PDF or a photo",
        steps: [
          "BOQ reading must be on under Smart checks, and AI on in Company Settings. Click Import from Excel, PDF or photo and choose the file.",
          "If the list is only on some pages of a PDF, write them, such as 5-18. Claude copies up to 3 pages at a time, and each time is one AI use: 12 pages are 4 uses. At most 40 pages are read in one go.",
          "Click Read the list. You can Stop: what was read stays, and Read the rest goes on from there. The same happens when a page fails or the month's AI uses run out.",
          "Choose the sections and click Put in the BOQ, as with an Excel file. The new lines replace those in the BOQ, so read all the pages you need first.",
          "Quantities that don't appear in the text of their PDF page are marked on their line: Quantity to check shows only those. Correct the quantity, or click It's right. A scanned page or a photo has no text to look in, so compare every quantity with it. Then click Save the BOQ.",
        ],
      },
      {
        title: "Price the BOQ",
        steps: [
          "Match the BOQ lines to our products, save, and open the Pricing tab.",
          "Click Fill empty costs: each line takes the lowest of its average stock cost, last purchase price and valid vendor quotes, in the tender's currency. Or choose one source, or type a cost.",
          "With the smart check Expected landed cost on, a purchase price or quote from abroad is also offered in your store, with freight and duty: AED 36.73 may become AED 42.63. Fill empty costs then compares those. If a line has the price alone, it says so; click Use that. When a vendor's freight isn't known, type the cost with it included.",
          "With the smart check Prices from earlier tenders on, lines still without a cost can take the cost of the same product, the same description or a similar one in your earlier tenders (and its markup from tenders you won): click Use these for lines still empty, check and save.",
          "Set the overheads (a percentage of cost, a fixed amount shared over the lines, or both) and the markup. A line can have its own markup, and a price you type wins over both.",
          "Check the bid, profit and margin at the top, then click Save the prices.",
          "Click Priced BOQ (Excel) or (PDF) for the copy to send; it never shows costs.",
        ],
      },
      {
        title: "Ask for the bid bond",
        steps: [
          "On Details, click Ask finance for the bond and check the amount and dates.",
          "Finance gets a bell alert and a draft under Bank guarantees, chooses the bank account and margin, and issues it.",
          "The tender then shows the bond's number, whether it is issued, and until when.",
        ],
      },
      {
        title: "Submit it",
        steps: ["With the smart check Bid or no bid on, the Details tab scores the tender out of 100 (fit, margin, past wins, capacity, time) and says Bid, Think it over or Don't bid; No bid records the choice not to.", "Tick each checklist item as it is done; add or remove items to suit the tender.", "When everything is ticked, click Mark submitted."],
      },
      {
        title: "Record the result",
        steps: [
          "Won: click We won, check the awarded value (change it when the price was negotiated), and give the letter of award's number and date.",
          "Lost: click We lost, choose why, and write who won and at what price when you know. The winner is added to the competitors.",
          "A mistake can be put right with Change the award or Take the result back, until the tender's project is made.",
        ],
      },
      {
        title: "Turn a won tender into work",
        steps: [
          "Make a quotation fills a new quotation with the awarded BOQ and prices.",
          "If a line is in a unit you don't sell in, it is converted (tons to kilograms) or you are asked, such as How many m² in 1 BOX. Boxes and other whole units are rounded up, and the line keeps its awarded value. Click Open the quotation.",
          "Save it, let the customer accept it, and make the sales order from it as usual.",
          "Make a project opens a project in finance with the awarded value, the BOQ to claim from and the bid's costs as its budget. Only a finance admin can make it.",
          "If the client wasn't a customer yet, choose the customer under Change the award first (or convert the lead).",
        ],
      },
    ],
    rules: [
      "Mark submitted needs a BOQ, every checklist item ticked, and the deadline not yet passed. If the client extends the deadline, change it with Edit first.",
      "Costs, overheads, markup and margin show only to people who may see finance or approve sales; others see the prices.",
      "Costs found are per our product's own unit: a warning shows when the BOQ line uses another unit.",
      "Importing the BOQ again keeps the prices of lines with the same item number, description and unit.",
      "Once submitted, the BOQ, prices and checklist are fixed; competitors and their prices can still be written down.",
      "Three days and one day before the deadline, the person who looks after it (or the CRM admins) gets a bell alert while it is being prepared.",
      "The deal follows the tender: submitted moves it to Negotiation with the bid as its value, won and lost close it. If the deal can't move (customer credit, a field its stage needs), the result is saved all the same and a message says why.",
      "When the awarded value isn't the bid, every price changes by the same share in the quotation or project.",
      "A deal with its own priced products keeps its value.",
      "Tenders are never deleted: mark No bid when you decide not to bid, or Client cancelled; both need a reason.",
    ],
    related: [
      { route: "/opportunities", label: "Deals", why: "The deal made for each tender; it follows the tender's result." },
      { route: "/reports/tender-results", label: "Tender Results", why: "Who you win and lose against, and why." },
      { route: "/projects", label: "Projects", why: "Where a won tender's project is run and billed." },
      { route: "/bank-guarantees", label: "Bank guarantees", why: "Where finance issues the bid bond." },
    ],
  },
  {
    id: "crm-reports",
    route: "/crm-reports",
    module: "CRM",
    title: "CRM Reports",
    summary: "How the pipeline is doing: leads, deals, pipeline value, won value, conversion and win rate, with charts by stage, status and activity type.",
    who: [
      { role: "CRM Manager", can: "See the reports and export leads, deals, segments, activities and communications." },
      { role: "CRM Executive", can: "See the reports." },
    ],
    tasks: [
      { title: "Read the pipeline", steps: ["Look at Pipeline (open deal value) and Won Value.", "Deals by Stage shows where deals are stuck."] },
      { title: "Export a list", steps: ["Choose what to export (Leads, Deals, Segments, Activities, Comms).", "The file downloads as a spreadsheet."], who: "CRM Manager" },
    ],
    fields: [
      { name: "Conversion", meaning: "Share of leads that became customers." },
      { name: "Win rate", meaning: "Won deals out of closed (won + lost) deals." },
      { name: "Avg deal", meaning: "Average value of the deals." },
      { name: "Weighted", meaning: "Under Pipeline: each open deal's amount × its probability, added up — what the pipeline is likely to bring." },
    ],
    rules: [
      "When CRM Settings shows sales people only their own, the figures and exports count only the leads, deals, tasks and interactions you can see.",
      "Money is in the company's currency: each deal at the latest exchange rate in Finance. Deals in a currency without a rate are left out and counted under Pipeline (\"not converted\"; hover to see them).",
    ],
    related: [
      { route: "/opportunities", label: "Deals" },
      { route: "/leads", label: "Leads" },
    ],
  },
  {
    id: "crm-duplicates",
    route: "/crm-duplicates",
    module: "CRM",
    title: "Duplicates",
    summary: "Finds leads that are the same person or company, leads that look like a customer, and contacts entered twice for one customer. Merge them into one, or say that they are not the same.",
    who: [
      { role: "Everyone in the CRM", can: "See the duplicates among the leads they can see, and the contacts." },
      { role: "Who may change", can: "Say that they are not the same, and link a lead to the customer it looks like." },
      { role: "Who may change and delete", can: "Merge them." },
      { role: "CRM admins", can: "Let a rule merge the plain ones." },
    ],
    tasks: [
      {
        title: "Merge duplicates",
        steps: [
          "Choose Leads or Contacts. Each card shows records that look alike, and why.",
          "Untick those that don't belong, and click Compare and merge.",
          "Choose which one to keep, and for each value that differs, whose to take.",
          "Click Merge: everything that hangs on the others moves to the kept one, and they are removed.",
        ],
        who: "Who may change and delete",
      },
      {
        title: "Merge leads you found yourself",
        steps: ["In Leads, select 2 to 10 of them and click Merge…"],
        who: "Who may change and delete",
      },
      {
        title: "They are not the same",
        steps: ["Click Not the same: they aren't shown together again."],
        who: "Who may change",
      },
      {
        title: "A lead that is already a customer",
        steps: ["Under Looks like customer, click It is: link them. If it isn't that customer, click It isn't."],
        who: "Who may change",
      },
      {
        title: "Merge plain duplicates by rule",
        steps: [
          "Click Merge rule.",
          "Choose Try and save. Within the hour the list shows which leads the rule would have merged, and why it left others.",
          "When the list looks right, choose On.",
          "Now and then open To look at, check the leads there, and click Looked at.",
        ],
        who: "CRM admins",
      },
    ],
    rules: [
      "Phones match however they are written: +971 50 123 4567, 00971 50 1234567, 050-1234567 and ٠٥٠١٢٣٤٥٦٧ are one number. A number without its country's code matches the same one of any country.",
      "Names match without the company's legal form (LLC, FZE, ذ.م.م), without accents and vowel marks, and however the Arabic letters are written (أ ا, ة ه, ى ي). The order of the words doesn't matter. One word alone is not enough for a lead without a company.",
      "A value more than 25 records share, such as info@, says nothing and is left out.",
      "A merged lead keeps the kept one's values where you chose nothing, and takes another's where it has none. Notes are added together, and the consent is kept.",
      "A lead that is a customer stays that customer. Leads of two different customers, and contacts of two companies, can't be merged.",
      "A merge is all or nothing and can't be undone. It is in the Audit Log.",
      "The merge rule (off until a CRM admin switches it on) merges only leads with the same tax number and the same phone or email, whose names, companies, countries, sales people and own fields don't differ. It leaves customers, lost leads, more than five at once, and leads somebody said aren't the same. A note on the kept lead lists what the removed one had that it hasn't.",
      "Tasks, interactions, deals, tenders, service tickets, visits, notes and documents move to the kept lead. So do the values in your own fields: where they differ, you choose.",
      "Customers themselves aren't merged here: their invoices and orders belong to other modules.",
    ],
    related: [
      { route: "/leads", label: "Leads" },
      { route: "/contactPerson", label: "Key Contacts" },
      { route: "/data-import", label: "Data Import", why: "Rows that are already there are refused." },
    ],
  },
  {
    id: "consents",
    route: "/consents",
    module: "CRM",
    title: "Consent & Opt-outs",
    summary: "Who agreed to get news and offers, by email, SMS, WhatsApp or phone, and who opted out. Asked before every message that leaves MyTrade for a customer, contact or supplier.",
    who: [
      { role: "CRM admin, Tenant Admin", can: "See the list and add a list to it." },
      { role: "Who may change in the CRM", can: "Change what someone agreed to, on their lead or contact." },
      { role: "Everyone who sees customers", can: "See what someone agreed to, and its history." },
      { role: "Tenant Admin", can: "Switch STOP replies on." },
    ],
    tasks: [
      {
        title: "Write down what someone told you",
        steps: [
          "Open their lead, contact or customer. Under Consent and opt-out, click Change.",
          "Choose for each channel: Agreed to news and offers, No news and offers, or Nothing at all.",
          "Say how you know, and add a note if it helps. Click Save.",
        ],
        who: "Who may change in the CRM",
      },
      {
        title: "Let them choose for themselves",
        steps: [
          "Click Copy their page, and send them the link. Nobody else should get it.",
          "They choose what they get, without signing in, in English or Arabic.",
        ],
        who: "Who may change in the CRM",
      },
      {
        title: "Bring in the opt-outs of another system",
        steps: ["Click Add a list.", "Choose the channel and what these people chose.", "Paste one address a line, a name after a comma if you like, and click Save."],
        who: "CRM admin, Tenant Admin",
      },
      {
        title: "Take STOP replies on WhatsApp",
        steps: [
          "In Notification Settings → Alert channels → WhatsApp, add the app secret of your Meta app and save.",
          "Here, under STOP replies, click Switch on for WhatsApp.",
          "In Meta → WhatsApp → Configuration, enter the callback URL and the verify token, and subscribe to messages and user_preferences.",
        ],
        who: "Tenant Admin",
      },
      {
        title: "Ask on your website",
        steps: ["In CRM Settings → Website form → News and offers, choose the channels to ask for and click Save.", "Paste the HTML on your website again: it has the second tick box now."],
        who: "CRM admin",
      },
    ],
    fields: [
      { name: "Agreed to news and offers", meaning: "They said yes. Only these people get them." },
      { name: "No news and offers", meaning: "They said no. Invoices, quotations, statements, reminders and delivery codes still go." },
      { name: "Nothing at all", meaning: "Nothing goes on that channel, invoices and reminders neither. For calls it is a mark beside the number." },
      { name: "Not asked", meaning: "Neither yes nor no: they get business messages, and no news and offers." },
    ],
    rules: [
      "Consent belongs to the address, not to the record: a lead, a contact and a customer with the same email or number share it, however the number is written. A new address starts as not asked.",
      "Asked before: payment reminders and statements, quotations, proforma invoices, purchase orders and requests for quotation by email, and every text, document and delivery code by SMS or WhatsApp. A message waiting to be tried again is asked about again.",
      "Not asked before: alerts to your own staff, payslips, invitations and passwords, and what you send from your own phone or mail program.",
      "Someone who opted out themselves is let back in only with a note that says when and how they changed their mind. A list and a ticked website form never undo an opt-out.",
      "STOP must be the whole reply, in English, Arabic or Hindi (stop, unsubscribe, إيقاف, إلغاء الاشتراك…). By SMS, CANCEL, END and QUIT count too. START lets business messages through again; news and offers need a new yes.",
      "A message that wasn't sent is under Recent deliveries in Notification Settings as Opted out, with the reason.",
      "When the list can't be read, a quotation or purchase order you send by hand goes all the same. News and offers never do.",
      "Every change is kept with its time, who made it, how it was known, and the words they agreed to. The list is in the company's data export.",
      "MyTrade doesn't send news and offers yet; what people agree to now is kept for when it does.",
    ],
    related: [
      { route: "/contactPerson", label: "Key Contacts" },
      { route: "/crm-settings", label: "CRM Settings", why: "The website form's tick boxes." },
      { route: "/notification-settings", label: "Notification Settings", why: "The channels, and what was sent." },
      { route: "/privacy-requests", label: "Privacy requests", why: "When someone asks for their data, or to be erased." },
    ],
  },
  {
    id: "crm-teams",
    route: "/crm-teams",
    module: "CRM",
    title: "Teams",
    summary: "Who manages whom in sales. A team has managers and members and can be under another team. Managers see what their team owns, reports add it up, and lead assignment can give leads to a team.",
    who: [
      { role: "CRM admin", can: "Add, change and delete teams." },
      { role: "Everyone in the CRM", can: "See the teams and filter the reports by them." },
    ],
    tasks: [
      {
        title: "Add a team",
        steps: [
          "Click Add team, or Add a team under it on the team it belongs to, and give it a name.",
          "Tick its managers and its members. A person is a member of one team, but can manage several.",
          "Click Save.",
        ],
        who: "CRM admin",
      },
      {
        title: "Let managers see their team",
        steps: [
          "In CRM Settings, let sales people see only their own leads and deals.",
          "From then on a manager sees, and can change, what the people of their team and of the teams under it own, and their tasks and interactions. Members don't see each other's.",
        ],
        who: "CRM admin",
      },
      {
        title: "Look at your team's work",
        steps: [
          "In Leads, Deals or Tasks, click My team. You have it when you manage a team.",
          "For results, open Report Center → Results by Team, or choose a team as the Owner in the other CRM reports.",
        ],
        who: "Manager",
      },
      {
        title: "Give new leads to a team",
        steps: ["In Lead Assignment, add a rule and choose The members of a team, in turn."],
        who: "CRM admin",
      },
    ],
    fields: [
      { name: "Under", meaning: "The team it belongs to. Managers of that team, and of those above it, see this one too." },
      { name: "Managers", meaning: "See what the team and the teams under it own. A manager can also be a member." },
      { name: "Members", meaning: "The people whose leads and deals the team's results are." },
    ],
    rules: [
      "Teams take nothing away: without the own records setting everyone sees all leads and deals, whatever the teams.",
      "Someone's results count in the team they are a member of, or else in the one they manage: the highest of several.",
      "A note can mention the managers of a lead's or deal's owner, and the managers hear of a lead nobody follows up.",
      "Deleting a team deletes no lead or deal. The teams under it move up, and a rule that gives leads to it passes them on to the next rule.",
    ],
    related: [
      { route: "/reports/crm-teams", label: "Results by Team" },
      { route: "/crm-settings", label: "CRM Settings", why: "Whether sales people see only their own leads and deals." },
      { route: "/crm-assignment", label: "Lead Assignment" },
      { route: "/crm-territories", label: "Territories" },
    ],
  },
  {
    id: "crm-territories",
    route: "/crm-territories",
    module: "CRM",
    title: "Territories",
    summary: "The areas your sales team divides its work by: each territory has places, reps and, if you like, customers by name. Every lead and deal falls in one, so you can filter the lists, compare results and let reps see their territory.",
    who: [
      { role: "CRM admin", can: "Add, change and delete territories, and choose whether reps see theirs." },
      { role: "Everyone in the CRM", can: "See the territories and filter the lists by them." },
    ],
    tasks: [
      {
        title: "Add a territory",
        steps: [
          "Click Add territory and give it a name.",
          "Add its areas: a country, or a country and a city. A city's own area wins over its country's.",
          "Tick its reps and, for key accounts that belong here wherever they are, the customers by name.",
          "Click Save: the leads and deals already there move into it at once.",
        ],
        who: "CRM admin",
      },
      {
        title: "Find places nobody covers",
        steps: [
          "Under Places no territory covers, see where leads come from that fall in no territory.",
          "Click one to start a territory there.",
        ],
        who: "CRM admin",
      },
      {
        title: "Let reps see their territory",
        steps: [
          "If CRM Settings shows sales people only their own leads and deals, switch on Reps also see their territories' leads and deals.",
          "A territory's reps then see, and can change, what falls in it, whoever owns it. Switch it off to take that back.",
        ],
        who: "CRM admin",
      },
      {
        title: "See one territory's leads or deals",
        steps: [
          "In Leads, or Deals in the Table view, use the Territory column: sort by it, or filter the columns by it.",
        ],
      },
      {
        title: "After customers' addresses changed",
        steps: [
          "Click Work out again: every lead and deal is put where it belongs now.",
        ],
        who: "CRM admin",
      },
    ],
    fields: [
      { name: "Areas", meaning: "The places of the territory. A place belongs to one territory only." },
      { name: "Reps", meaning: "The people who work it." },
      { name: "Customers by name", meaning: "Customers that belong to the territory whatever their address is; a customer is in one territory only." },
      { name: "Places no territory covers", meaning: "Where leads come from that fall in no territory, the most leads first. Shown to CRM admins." },
    ],
    rules: [
      "A lead falls in the territory of its city, or else of its country.",
      "A deal falls in its customer's territory: the one the customer is in by name, or else the one of its default address (then billing, then any other). A deal without a covered customer takes its lead's.",
      "A country counts however it is written: United Arab Emirates, UAE or AE.",
      "Territories never hide anything: without the setting, or when everyone sees all leads and deals, they change nothing about who sees what.",
      "Deleting a territory deletes no lead, deal or customer.",
    ],
    related: [
      { route: "/leads", label: "Leads" },
      { route: "/opportunities", label: "Deals" },
      { route: "/crm-settings", label: "CRM Settings" },
      { route: "/crm-assignment", label: "Lead Assignment", why: "A rule can give leads to their territory's reps." },
      { route: "/reports/crm-territories", label: "Results by Territory" },
    ],
  },
  {
    id: "crm-assignment",
    route: "/crm-assignment",
    module: "CRM",
    title: "Lead Assignment",
    summary: "Rules that give each lead that arrives without an owner to someone: people take turns, by where the lead comes from, its territory or what it asks for. A lead nobody follows up can go on to the next person.",
    who: [{ role: "CRM admin", can: "See, add, change, order and delete the rules, try them, and choose when a lead is handed on." }],
    tasks: [
      {
        title: "Give website leads to the team in turn",
        steps: [
          "In CRM Settings, set the website form's Leads go to to Unassigned.",
          "Here, click Add rule and name it.",
          "Leave the conditions empty, choose These people, in turn and tick the people. The turn goes round in the order you tick them.",
          "Click Save.",
        ],
        who: "CRM admin",
      },
      {
        title: "Send some leads to the right people",
        steps: [
          "Click Add rule and choose what it takes: the sources, the territories, or words its Interest or Notes mention, such as a product. All that you fill in must hold.",
          "Choose who gets them: people, the members of a team, or the reps of the lead's territory. Save.",
          "Move it up with the arrows until it stands before the rules that take every lead: the first rule that takes a lead decides.",
        ],
        who: "CRM admin",
      },
      {
        title: "Give leads to their territory's reps",
        steps: [
          "Add a rule and choose The reps of the lead's territory, in turn. Each territory has its own turn.",
          "Add a last rule for everyone else: a lead in no territory, or in one without reps, goes on to the next rule.",
        ],
        who: "CRM admin",
      },
      {
        title: "Hand on leads nobody follows up",
        steps: [
          "Under When nobody follows a lead up, switch on Give it to the next person of its rule.",
          "Enter the working hours, how often at most, and your working days and hours. Save.",
          "The one who had it and the one who gets it are told under the bell. After the last time the lead stays where it is and the CRM admins get an alert.",
        ],
        who: "CRM admin",
      },
      {
        title: "Check the rules",
        steps: [
          "Under Try the rules, fill in a lead's source, place or interest and click Try: you see who would get it now, and by which rule. Nobody's turn is used.",
        ],
        who: "CRM admin",
      },
      {
        title: "Assign the leads that are unassigned now",
        steps: ["In Leads, select them, click Assign by rules… and confirm. Those that have an owner are skipped."],
        who: "CRM admin",
      },
    ],
    fields: [
      { name: "In use", meaning: "Untick it to switch a rule off without deleting it." },
      { name: "The lead comes from", meaning: "The lead's Source. Several mean any of them." },
      { name: "It falls in", meaning: "The lead's territory. Several mean any of them." },
      { name: "Its Interest or Notes mention", meaning: "Words or products looked for in the lead's Interest and Notes. One of them is enough. What someone writes in your website form is in the Notes." },
      { name: "After working hours", meaning: "How long a lead may wait for a follow-up, counting only your working days and hours." },
      { name: "At most, times", meaning: "How often one lead is handed on." },
    ],
    rules: [
      "The rules apply to leads that arrive without an owner: from the website form set to Unassigned, imported rows without an owner, and connected apps. A lead someone adds by hand is theirs, and one they leave Unassigned stays so.",
      "Only people who can sign in and use the CRM get leads. Someone who has left, or has no CRM right, is passed over.",
      "If who may have a lead can't be checked at that moment, the lead is saved unassigned and assigned within about ten minutes. Someone who takes it meanwhile keeps it.",
      "A change to the lead, a task, an interaction or a note counts as a follow-up, and so does a task still planned ahead. Leads are handed on during your working hours only, about every ten minutes.",
      "A lead whose owner someone changed by hand is never handed on.",
      "An import gives each person one alert for all the leads they get.",
      "Switching a rule off or deleting it takes no lead from its owner.",
    ],
    related: [
      { route: "/leads", label: "Leads" },
      { route: "/crm-territories", label: "Territories" },
      { route: "/crm-settings", label: "CRM Settings", why: "The website form and whom its leads go to." },
      { route: "/workflowRules", label: "Workflow rules", why: "A rule can give leads out by these rules later, such as when one is qualified." },
    ],
  },
  {
    id: "workflow-rules",
    route: "/workflowRules",
    module: "CRM",
    title: "Workflow rules",
    summary: "Rules that act on leads, deals and documents for you: when one is added, changes, reaches a date or is left alone, and meets the conditions, the rule gives it to someone, adds a task, sends a template, sets a field, sends a bell alert or tells your webhooks. The run log shows what each rule did.",
    who: [{ role: "CRM admin", can: "See, add, change, switch off and delete the rules, try them on a record and read the run log." }],
    tasks: [
      {
        title: "Add a welcome call for every new lead",
        steps: [
          "Click Add rule, name it and choose Works on: Leads.",
          "Under Starts when, choose It is added.",
          "Under Then, choose Add a task, write a title such as Call ${name}, and Due in 1 day. Leave Task for on The owner to give it to the lead's owner.",
          "Click Save.",
        ],
        who: "CRM admin",
      },
      {
        title: "Be told 30 days before a trade licence expires",
        steps: [
          "Click Add rule and choose Works on: Documents.",
          "Under Starts when, choose A date comes, 30 days before, and the Expiry date.",
          "Under Only if, add Document type is Trade licence.",
          "Under Then, add Send a bell alert to the owner, or Add a task. Save.",
        ],
        who: "CRM admin",
      },
      {
        title: "Act when a deal reaches a stage",
        steps: [
          "Choose Works on: Deals and It changes, the field Stage and changes to, for example, Negotiation.",
          "Add the conditions it must meet too, such as Amount is more than 50,000.",
          "Add the actions: a task for the owner, a bell alert to the owner's team managers, or Set a field such as Probability %. Save.",
        ],
        who: "CRM admin",
      },
      {
        title: "Remind the owner of a lead nobody works on",
        steps: [
          "Choose Works on: Leads and Nothing is done on it for some days, with the days.",
          "Add a task or a bell alert for the owner. Save.",
        ],
        who: "CRM admin",
      },
      {
        title: "Try a rule before you switch it on",
        steps: [
          "Open the rule and, under Try it on a record, search for a lead, deal or document and click Try.",
          "You see each condition with the record's value, whether it meets them all, and what the rule would do. Nothing is done.",
        ],
        who: "CRM admin",
      },
      {
        title: "See what the rules did",
        steps: [
          "Open Run log, or click Run log on a rule. Each row is one time a rule ran on a record: when, which record it ran on, what started it, and what each action did.",
          "Filter by rule or result. Click a record to open it.",
        ],
        who: "CRM admin",
      },
    ],
    fields: [
      { name: "Works on", meaning: "Leads, deals or documents (trade licences, contracts and the others under Documents on a lead, deal or customer)." },
      { name: "Starts when", meaning: "What starts the rule: the record is added, it changes (any field, or one field, or to one value), a date comes, or nothing is done on it for some days. Documents only start on a date." },
      { name: "Only once for each record", meaning: "The rule runs on a record once, however often it is started again." },
      { name: "Only if", meaning: "The conditions, all of which must hold. None means every record it starts on." },
      { name: "Then", meaning: "The actions, done in turn." },
      { name: "${record}, ${owner}…", meaning: "Put in a task, alert or field's text to have the record's value written there: ${record} is its name, ${rule} the rule's, and each field has its own, such as ${name} or ${stage}." },
      { name: "In use", meaning: "Untick it to switch a rule off without deleting it." },
    ],
    rules: [
      "Changes a workflow rule makes, and records brought in by Data Import, start no rule. So one rule never starts another.",
      "One action that fails stops no other. The run log says what each did, and the result is Done, Partly done or Failed.",
      "Date rules are checked every hour from 8 in the morning, in your company's time. Dates that passed before the rule was switched on are left alone, and each record is acted on once for each date.",
      "Nothing is done means no change, task, interaction or note, and no task planned ahead. Only open leads and active deals count, and the rule acts once for each quiet stretch.",
      "Give it to someone only gives to people who use the CRM. Giving out by the lead assignment rules is only for a lead without an owner.",
      "A template goes to the first person on the record with an email address (or a mobile, for WhatsApp), only when every field it uses is known, and never to someone who said no to messages.",
      "A document on a customer has no owner: send its alert or task to people, or to everyone with a right.",
      "Up to 50 rules, with 10 conditions and 10 actions each. Runs are kept for 90 days.",
      "Tell the webhooks needs a webhook that listens to crm.workflow.",
    ],
    related: [
      { route: "/crm-assignment", label: "Lead Assignment", why: "Give it out by the lead assignment rules uses them." },
      { route: "/templates", label: "Message templates", why: "The emails and WhatsApp messages a rule can send." },
      { route: "/webhooks", label: "Webhooks", why: "Where crm.workflow is sent." },
    ],
  },
  {
    id: "message-templates",
    route: "/templates",
    module: "CRM",
    title: "Message templates",
    summary: "Emails and WhatsApp messages your people write often, in English and Arabic, filled in for each person. Used with Send a message on leads, contacts, deals and customers.",
    who: [
      { role: "CRM admin, Tenant Admin", can: "Add, change and delete templates, and read those in WhatsApp Manager." },
      { role: "Who may add interactions in the CRM", can: "Send messages, with or without a template." },
    ],
    tasks: [
      { title: "Let AI write a draft", steps: ["In Send a message, leave Template on None and click Draft it with AI.", "Choose what it is for — follow up, thanks, quotation, payment reminder, order again, meeting or something else — add a point if you like, and pick English or العربية.", "Click Write the draft: it goes into the message box with your name at the end. Read and change it, then send. Each draft is one AI use; phone numbers and email addresses are not sent to the AI."], who: "Who may add interactions in the CRM" },
      { title: "Start with ready-made ones", steps: ["Click Add ready-made templates: emails and WhatsApp texts in English and Arabic.", "Open one to change it. Those you don't need can be deleted."], who: "CRM admin, Tenant Admin" },
      {
        title: "Add a template",
        steps: [
          "Click Add template and choose: Email, WhatsApp from your company's number, or WhatsApp from your own phone.",
          "Give it a name, and say where it is used and what kind of message it is.",
          "Write it in English, in Arabic or in both. Click a field under Put in to have it filled in for each person.",
          "Look at it under As someone could get it, and click Save.",
        ],
        who: "CRM admin, Tenant Admin",
      },
      {
        title: "Have AI write a campaign email",
        steps: [
          "Click Add template, choose Email and set Kind of message to Marketing.",
          "Click Write it with AI. Choose the segment it is for (or say whether they are customers or leads), the tone, and write what the campaign is about, with every price, discount and date you want in it.",
          "Click Write the email: one AI use writes it in English and in Arabic. Read what it points out: fields it can't fill, numbers that aren't in what you wrote, a link, a promise or pressure to buy now.",
          "Click Put it in the form. It replaces both languages and sets Used on to customers or leads. Correct it, give the template a name and save it; then choose it in a campaign.",
        ],
        who: "Who may add campaigns",
      },
      {
        title: "Use the templates Meta approved",
        steps: [
          "Enter your WhatsApp Business Account ID on the WhatsApp channel, under Notification Settings. The access token needs the right whatsapp_business_management.",
          "Here, click Read now. They are then read every night.",
          "Click Add template, choose WhatsApp from your company's number, and the template.",
          "Say for each of its languages what goes into {{1}}, {{2}} and so on.",
        ],
        who: "Tenant Admin",
      },
      {
        title: "Answer a WhatsApp message",
        steps: [
          "Open the lead, contact or customer from the bell's alert. Under WhatsApp is the conversation with their numbers.",
          "Write your answer and click Send. It goes from your company's number and is added to the conversation.",
          "More than 24 hours after they last wrote, WhatsApp only lets a template through: use Send a message.",
        ],
        who: "Who may add interactions in the CRM",
      },
      {
        title: "Answer “Where is my order?”",
        steps: [
          "When a customer asks where their order is, a box above the answer box shows where their orders stand and when they should arrive. For an email, click Answer under it first.",
          "Click Write the reply. It is written in English or Arabic, as they wrote, and goes below anything you typed.",
          "When an order is late, or recorded as delivered, check with the driver or the warehouse first.",
          "Read it, change what you like and click Send. No AI is used.",
        ],
        who: "Who may add interactions in the CRM and see sales orders. A company admin switches it on under Smart checks.",
      },
      {
        title: "Let AI suggest the answer",
        steps: [
          "In the WhatsApp answer box, or after clicking Answer under an email, type the point to make if you have one and click Suggest a reply.",
          "It is written in the language they wrote in, from that conversation, the customer's open tickets, their orders (if you may see sales) and their unpaid invoices (if you may see finance's figures). Your notes and deals are not used.",
          "Numbers that aren't in the conversation or the records are listed below it: check them. Put my text back undoes it.",
          "Read and change it, then click Send: nothing is sent by itself. Each suggestion is one AI use; phone numbers and email addresses are not sent to the AI.",
        ],
        who: "Who may add interactions in the CRM",
      },
      {
        title: "Send a message",
        steps: [
          "Open a lead, contact, deal or customer and click Send a message.",
          "Choose whom it goes to, and a template. Choose its language if there are several.",
          "Change what you like. What is still written ${…} isn't known: write it yourself or take it out.",
          "Click Send email, Send by WhatsApp, or Open in WhatsApp.",
        ],
        who: "Who may add interactions in the CRM",
      },
    ],
    fields: [
      { name: "Email", meaning: "Comes from your company's address in the sender's name; the answer comes to the sender's own email." },
      { name: "WhatsApp, from your company's number", meaning: "Sent by MyTrade with a template that Meta approved." },
      { name: "WhatsApp, from your own phone", meaning: "Opens WhatsApp with the text; you press send there. Needs no set-up." },
      { name: "About their business with us", meaning: "Goes to everyone who didn't ask for nothing at all." },
      { name: "News and offers", meaning: "Goes only to people who agreed to them on that channel. An email has a link to unsubscribe." },
      { name: "A field like ${firstName|Customer}", meaning: "A field, and what to say when it isn't known. ${company|} says nothing then." },
    ],
    rules: [
      "Messages go only to addresses on the record. Before each one MyTrade asks what the person agreed to.",
      "The language starts as the Message language on the customer, when the template is written in it, else the company's. You can choose another.",
      "What was sent is an interaction on the record and can't be changed afterwards. It counts as a follow-up.",
      "A template Meta put under Marketing is news and offers, whatever you choose. Meta may move, pause or reject one at any time; it is red here then and can't be chosen.",
      "Templates with a picture, a video or a document at the top, a button with a value of its own, or one-time codes can't be sent from here.",
      "A field that is only known on some records (Deal, Deal amount) needs words to say instead, or a template that is used only there.",
      "With WhatsApp from your own phone MyTrade doesn't know whether you pressed send; the interaction says what was opened.",
      "Whoever may not add interactions can't send messages either.",
      "WhatsApp messages to your number come in through the address under Consent & Opt-outs → STOP replies. One from a contact, a customer or a lead is kept there as one conversation a day; a number nobody knows becomes a new lead (CRM Settings → WhatsApp messages).",
      "The lead's owner is told under the bell, else the CRM admins, until somebody answers. Pictures and documents can be opened as long as WhatsApp keeps them.",
    ],
    related: [
      { route: "/consents", label: "Consent & Opt-outs", why: "Who agreed to news and offers." },
      { route: "/communication-history", label: "Interactions", why: "What was sent." },
      { route: "/notification-settings", label: "Notification Settings", why: "The email and WhatsApp channels, and the wording of reminders." },
    ],
  },
  {
    id: "crm-settings",
    route: "/crm-settings",
    module: "CRM",
    title: "CRM Settings",
    summary:
      "Your company's own CRM rules: whether sales people see everyone's leads and deals or only their own, the lists of lead sources and lost reasons, each stage's win probability and when owners are reminded to follow up.",
    who: [
      { role: "CRM admin", can: "Change the settings and the lists (needs the CRM admin right, as the CRM Admin and Tenant Admin roles have)." },
      { role: "Everyone in the CRM", can: "See what is set." },
    ],
    tasks: [
      {
        title: "Show sales people only their own leads and deals",
        steps: [
          "Open CRM → CRM Settings.",
          "Switch on Sales people see only their own leads and deals.",
          "It applies at once: each person's lists, CRM dashboard and CRM reports now hold only what they can see.",
        ],
        who: "CRM admin",
      },
      {
        title: "Hand over a sales person's work",
        steps: ["Open Leads or Deals and edit each record.", "Pick the new person under Owner and save.", "The new owner gets a bell alert and sees the record straight away."],
      },
      {
        title: "Change the lead sources or lost reasons",
        steps: [
          "Under Lists, type a new entry and click Add, or remove one with its ×; the arrow moves an entry up.",
          "Click Save list.",
          "Use the standard list puts back the list every company starts with.",
        ],
        who: "CRM admin",
      },
      {
        title: "Set the win probability of each stage",
        steps: [
          "Under Win probability by stage, enter a percentage for Prospecting, Qualified and Negotiation.",
          "Click Save. Deals take the new value when they next move to that stage; deals already there keep theirs.",
        ],
        who: "CRM admin",
      },
      {
        title: "Take enquiries from your website",
        steps: [
          "Under Website form, choose who the leads go to (or Unassigned) and click Switch on.",
          "Copy the HTML to paste on your website and give it to whoever looks after the site (or use the Form address in your own form).",
          "Each enquiry becomes a New lead with source Website; its owner gets a bell alert.",
          "Under Privacy notice and consent, write the text by the tick box and your privacy policy's address; the lead keeps what the person agreed to and when.",
          "Under News and offers, choose the channels if the form should also ask for those; it gets a second tick box that nobody has to tick.",
          "Make a new key if the address is being misused; Switch off stops the form.",
        ],
        who: "CRM admin",
      },
      {
        title: "Take enquiries from your company's mailbox",
        steps: [
          "Under Email messages, click Add a mailbox and enter its address (sales@…), its incoming mail server (IMAP), the user name and the password. Gmail, Outlook.com and Yahoo need an app password made in their security settings.",
          "Choose whether someone nobody knows becomes a new lead, and whose. Click Save: MyTrade tries the mailbox first and says why if it can't read it.",
          "From then on mail to it is read every minute. A mail from a contact, customer or lead goes with them as an interaction (one per email conversation); someone nobody knows becomes a New lead with source Email. Its owner, or else the CRM admins, gets a bell alert.",
          "To send from it too, fill in its outgoing mail server (SMTP); it uses the same user name and password. Save tries that server as well.",
          "Count when mails are opened and links clicked (off at first) adds a hidden picture to what you send and leads its links through MyTrade. Each sent mail then shows when it was opened and which links were clicked.",
          "Check now tries it again; Switch off pauses it; the bin stops reading it.",
        ],
        who: "CRM admin",
      },
      {
        title: "Take leads from Facebook, Instagram and IndiaMART",
        steps: [
          "Meta Lead Ads: in your Meta app, make a long-lived page token (a system user with leads_retrieval, pages_manage_metadata, pages_show_list and pages_read_engagement). Under Leads from ads and marketplaces enter the page ID, the token and the app secret, choose whose new leads they are and click Connect: MyTrade checks the page and subscribes it.",
          "In the Meta app → Webhooks → Page, enter the Callback URL and the Verify token shown, and subscribe to leadgen. Each lead then comes in the moment it is filled in; the page's forms are also read every half hour for any the webhook missed.",
          "IndiaMART: in IndiaMART's Lead Manager, ⋮ → Import/Export Leads → Pull API → Generate Key. Enter the key and click Connect. Enquiries, buy-leads and calls are fetched every 5 minutes; for leads at once, give IndiaMART's Push API the address shown too.",
          "Each one becomes a New lead with its source and campaign (Meta's campaign, or IndiaMART's kind of enquiry). Someone with an open lead already (the same email or phone) gets the new enquiry noted on that lead instead, and its owner is told.",
        ],
        who: "CRM admin",
      },
      {
        title: "Answer an email",
        steps: [
          "Open the lead, contact, deal or customer. Email shows what they wrote to your mailboxes and what was sent to them from there, oldest first. Show the whole mail adds the earlier mails they quoted.",
          "Click Answer under a mail, write and click Send. It goes from the mailbox the mail came to, in your name, and stays in the same conversation in their mail program.",
          "Their next mail is shown there too and added to the same interaction. The bell alert closes when you answer.",
          "For a new conversation use Send a message: From offers the mailboxes that can send.",
        ],
        who: "Sales (create in CRM)",
      },
      {
        title: "Choose when owners are reminded to follow up",
        steps: [
          "Under Follow-up reminders, enter the days without a task or interaction (14 to start with).",
          "Click Save. Enter 0 to turn these reminders off.",
        ],
        who: "CRM admin",
      },
      {
        title: "Follow up quotations without an answer",
        steps: [
          "Under Quotation follow-up, enter the days after a quotation is sent (0, the start, is off).",
          "To write to the customer too, choose a template under Also send the customer: an email or an approved WhatsApp template that is for customers.",
          "Click Save. From 8 in the morning, hourly, each quotation marked sent that many days ago and not accepted, rejected or converted gets a call task on its customer.",
          "The task is for the quotation's sales person (when linked to a login that may use the CRM), else the deal's owner, else whoever made the quotation. It says whether the message went out.",
          "When the quotation is answered first, the open task is cancelled within the hour.",
        ],
        who: "CRM admin",
      },
      {
        title: "Decide what happens to deals for customers who owe too much",
        steps: [
          "Under Credit check on deals, choose Warn (the default), Block until finance releases the deal, or Nothing.",
          "Enter how many days an invoice may be overdue (30 to start with; 0 counts any overdue invoice) and click Save.",
          "Deals then show a chip when their customer is over its credit limit or overdue too long, and moving one to Negotiation or Won warns or is blocked.",
          "A blocked deal's owner clicks Ask finance to release; someone with the sales, finance or CRM approval right releases it with a reason.",
          "A release lasts 30 days, and only while the customer owes no more than it did then; after that the deal is checked again. Accepting the deal's quotation (which marks it Won) is checked the same way.",
          "Only people who may view finance see the amounts owed, the open invoices and the cheques; others see the warning and how many days late.",
        ],
        who: "CRM admin",
      },
      {
        title: "Choose when documents remind their people",
        steps: [
          "Under Document reminders, enter the days before expiry, separated by commas (60, 30, 7 to start with; up to 5).",
          "Click Save. A reminder goes out at each of these and once the document has expired; leave the box empty for no reminders.",
          "A lead's or deal's owner gets them; for a customer's document, whoever added it and the CRM admins. Report Center → Expiring Customer Documents lists them all.",
        ],
        who: "CRM admin",
      },
    ],
    fields: [
      { name: "Owner", meaning: "The login responsible for a lead or deal; set on Leads and Deals." },
      { name: "Lead sources", meaning: "The Source choices on a lead (Walk-in, Website, Exhibition…)." },
      { name: "Lost reasons", meaning: "The reasons offered when a lead or deal is set to Lost (Price, Lost to competitor…)." },
      { name: "Win probability by stage", meaning: "Each open stage's default probability: Prospecting 10%, Qualified 25%, Negotiation 60% until you change them; Won is always 100% and Lost 0%." },
      {
        name: "Follow-up reminders",
        meaning:
          "The owner of a lead still open, or of an open deal, gets a bell alert after this many days with no task or interaction and nothing planned ahead. A deal's tasks and interactions are those on its lead or customer. The alert closes by itself once something is done.",
      },
      {
        name: "Website form",
        meaning:
          "Name (required), email or phone (one is required), company, job title, tax number, country, city, interest, message, and whether they want to place an order. A hidden field catches spam robots; one address can send 5 enquiries an hour and the form 200. Only CRM admins see this card.",
      },
      {
        name: "Email messages",
        meaning:
          "Up to 5 company mailboxes MyTrade reads over IMAP with SSL or STARTTLS. Only mail that arrives after a mailbox is added is read; nothing in it is marked read, moved or deleted. The password is kept encrypted and never shown again.",
      },
      {
        name: "Leads from ads and marketplaces",
        meaning:
          "One Facebook / Instagram page (Meta Lead Ads) and one IndiaMART account a company. The page token, the app secret and the IndiaMART key are kept encrypted and never shown again. A source that can't be fetched tells the CRM admins and company administrators once.",
      },
      {
        name: "Service levels",
        meaning:
          "How many hours a ticket of each priority may wait for its first answer and to be resolved; a category (a repair, say) can have its own. Hours are calendar hours from opening. The first comment, answer to the customer or status change is the first answer. The resolve clock stops while the ticket waits on the customer, unless you untick it. With no levels, tickets have none.",
      },
      {
        name: "Warranty terms",
        meaning:
          "How many months your warranty runs from the invoice date: one general term for all products and, if wanted, a term for a product. A serial with its own warranty dates in inventory uses those instead. With no terms, a serial sold on an invoice shows Warranty not known.",
      },
      {
        name: "Pipelines",
        meaning:
          "Your own sales pipelines and their stages. Each stage stands for one of the fixed stages (Prospecting, Qualified, Negotiation, Won, Lost), which reports, credit checks and stock holds go by. Open stages come first in that order, any number of each, then one Won and one Lost. A stage can have its own probability, and can need things of a deal before it moves there: its value, expected close date, a customer, products, a quotation or an owner, and your own deal fields (the dashed choices, from Settings → Custom fields). Moving forward needs what the stages on the way need too. A custom field that is switched off isn't asked for any more. Until you first save a change every deal is in the standard pipeline; a stage or pipeline with deals can't be removed until they are moved. One pipeline is the default for new deals.",
      },
      {
        name: "Onboarding",
        meaning:
          "What a lead needs before Convert to Customer. E-invoice buyer details: Don't check, Show what is missing (the default: converting still works), or Don't convert until complete. Documents: the ones a business buyer (with a tax number, or wholesale, distributor, corporate or government) must have on the lead, not expired. The checks follow your company's country: Saudi Arabia (VAT number, building number, district, 5-digit postal code), the UAE (TRN, emirate) and India (GSTIN, 6-digit PIN). The customer form shows the same list.",
      },
    ],
    rules: [
      "Out-of-office answers, bounces, newsletters and mailing lists, and mail from your own colleagues (the mailbox's own domain) are kept but make no lead or interaction.",
      "A mail that came to two of your mailboxes counts once. A mailbox that can't be read is tried every quarter of an hour, and the CRM admins and company administrators are told once.",
      "Opened and clicked are an indication: some mail programs open mails themselves, others show no pictures. Looks within 10 seconds and by known mail filters aren't counted; only times and counts are kept. Nobody who said no to news and offers is counted.",
      "Emails go only to the addresses on the record, and never to someone who asked for no messages. Mail your people send from Outlook or a phone isn't shown here, and a mail sent from here may not be in the mailbox's own Sent folder.",
      "Microsoft 365 work mailboxes can't be read with a password yet: forward their mail to a mailbox that can.",
      "A lead from Meta or IndiaMART gets the source Meta ads (else Social media) or IndiaMART (else Marketplace) when your list of lead sources has it; add them to the list to report on them by name. The campaign is kept on the lead either way.",
      "A quotation is followed up once. Those already due when the follow-up is switched on, and those past their validity date, are left alone. For quotations sent before this was added, the quotation's date counts.",
      "CRM admins and Tenant Admins always see everything.",
      "Unassigned leads and deals stay visible to everyone, so anyone can take one by making themselves its owner.",
      "Tasks and interactions about a customer only stay visible to everyone: customers are shared by the whole company.",
      "A lead or deal you can't see can't be opened, edited or linked to a task, interaction or deal.",
      "Leads and deals added before owners existed are unassigned until someone becomes their owner.",
      "A list keeps at least one entry and up to 30, each up to 50 characters. Removing an entry doesn't change the leads and deals that already have it.",
    ],
    related: [
      { route: "/leads", label: "Leads" },
      { route: "/opportunities", label: "Deals" },
      { route: "/rolesPermissions", label: "Roles & Permissions", why: "Who has the CRM admin right." },
    ],
  },
];
