import type { HelpRole, HelpTopic } from "../types";

// Who can do what on the Sales pages. SALES:APPROVE (Sales Manager) is checked by the server too.
const SALES_WHO: HelpRole[] = [
  { role: "Sales Manager", can: "Everything, including approving: accept or reject quotations, confirm orders and dispatches, release credit holds, cancel or close orders short, POS returns." },
  { role: "Sales Executive", can: "Add and edit quotations, orders, returns and the rest; send quotations and dispatch goods. Not approve, delete or export." },
];

// Sales: from the quotation to the dispatched order, the counter, online stores, returns and the sales team (menu: Sales).
export const SALES_TOPICS: HelpTopic[] = [
  {
    id: "sales-dashboard",
    route: "/sales-dashboard",
    module: "Sales",
    title: "Sales Dashboard",
    summary: "A view of sales at a glance: total sales, orders, customers and top products, monthly sales, and shortcuts to the Sales and Service pages.",
    who: [{ role: "Anyone with Sales access", can: "Read the dashboard. It shows only figures, nothing can be changed here." }],
    tasks: [
      { title: "See how sales are going", steps: ["Read the cards at the top: Total Sales, Total Orders, Total Customers and Top Products.", "Check the Monthly sales chart and the Monthly sales data table below it.", "Use Top products to see what sells most.", "Click a figure to open what it counts: its list holds the same records, and the line above the list says so. Show everything takes that filter off again."] },
      { title: "Go to a Sales page", steps: ["Click a shortcut under Sales or Service to open that page."] },
    ],
    rules: ["The figures come from the sales report, so they count orders as they are recorded in Sales Orders."],
    related: [
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/quotations", label: "Quotations" },
    ],
    flows: ["order-to-cash"],
  },
  {
    id: "quotations",
    route: "/quotations",
    module: "Sales",
    title: "Quotations",
    summary: "Price offers to customers. A quotation goes Draft → Sent → Accepted or Rejected; an accepted one becomes a sales order with one click.",
    who: SALES_WHO,
    tasks: [
      {
        title: "Make a quotation",
        steps: [
          "Click Add (or open a deal in CRM and create the quotation from it: the customer and lines are filled in).",
          "Choose the customer: type a name or code. The currency comes from the customer.",
          "Set the Sales Person, Quote Date and Valid Until.",
          "Add the lines: product or service, quantity, price and discount. Prices come from the customer's own price or price list, else the catalogue.",
          "Fill payment terms, credit days, delivery terms and the notes the customer should see; Internal Notes stay inside the company.",
          "Save. It is a Draft and can still be edited.",
        ],
      },
      {
        title: "Offer what goes with it",
        steps: [
          "Switch on Items sold together under Company → Smart checks (a company administrator does this).",
          "Add a product: under the lines you see what is often ordered with it, and similar products when it is short of stock.",
          "Click Add to put one on the quotation, or Use instead to put it in the place of the one that is short. The customer's price is filled in.",
        ],
      },
      {
        title: "Find a product in plain words",
        steps: [
          "Switch on Search in plain words under Company → Smart checks (a company administrator does this).",
          "Type the product the way you say it, such as red cable 10 mm, or كابل أحمر 10 مم when it has an Arabic name. Words may be in any order, and one typing mistake in a word is fine.",
          "Under your usual matches, Also close lists what else was found. Click the product, or go to it with the arrow keys and press Enter: it is never picked by itself.",
          "Not used in the search names an amount no product has, such as 100 m. Nothing with names a word no product has. A product in another size is never shown.",
          "Typed an amount as well, such as red cable 100 m? Once the product is picked, Use 100 METER fills in the quantity and unit with one tap. It is offered only in a unit the product is sold in.",
          "Chosen for these words before marks the product your team chose for the same words in Quote from a request, the customer's own words first.",
          "Sales Orders without a quotation and Rep Mode search the same way. A new product can take about 3 minutes to appear under Also close.",
        ],
      },
      {
        title: "Send it to the customer",
        steps: [
          "Click Email quotation to the customer: the PDF goes with the email, and a draft becomes Sent.",
          "Or choose Sent in the status box if you gave it another way. Export quotation as PDF downloads it.",
          "India: the tax shows as CGST and SGST, or IGST, by the state of the delivery address; without a known state it stays one amount.",
        ],
      },
      { title: "Record the customer's answer", steps: ["A Sales Manager sets the status to Accepted or Rejected."], who: "Sales Manager" },
      { title: "Turn it into an order", steps: ["On an accepted quotation click Convert to sales order.", "The order opens in Sales Orders as a Draft with the same customer and lines."] },
      {
        title: "Let accepted quotations become orders by themselves",
        who: "Sales Manager",
        steps: [
          "Click Accept to order. Choose Try, enter the Largest order the rule may make, and Save.",
          "Take the goods from: leave The one warehouse that has everything, or choose the warehouse the rule always uses.",
          "For a week or two look at the list: Would make shows the orders it would have made, Left to a person shows the others and why.",
          "When you agree with it, choose On. From then on an accepted quotation becomes a confirmed order, with its stock reserved, within a few minutes.",
          "Open To look at now and then, check the orders picked there, and click Looked at.",
        ],
      },
      {
        title: "See stock, promise date and margin as you type",
        steps: [
          "Under each product line: Free (stock not reserved, per warehouse), what is due from purchase orders and inbound shipments with dates, and the promise for the quantity: Can deliver now, Can promise <date>, or Short by.",
          "If you may see cost (finance viewers and sales approvers), the line also shows its cost after freight, duty and landed costs, the margin % and the floor price.",
          "A red Below the margin floor or Below the price list chip means saving will ask a sales approver.",
          "With the smart check Win price per line on, Prices that won before under the lines suggests a price for each: what this customer accepted last, or the usual accepted price, kept below prices that were turned down. Only quotations for half to twice the quantity count. Use puts it on the line.",
          "With the smart check Expected landed cost on, people who may see cost also get What the next delivery will cost under the lines: what the goods on order will cost in your store, today's cost, and the margin that would leave, in amber when it falls under the company floor. A product shows only when the two costs differ. It changes no price and asks for no approval.",
        ],
      },
      {
        title: "Approve or reject prices",
        steps: [
          "The bell shows Quotation … needs price approval; click it to open the draft.",
          "Read the reasons, type why, then click Approve prices or Reject prices.",
          "Approved: the quotation can be sent. Rejected: the rep changes the prices and saves to ask again.",
        ],
        who: "Sales Manager",
      },
    ],
    fields: [
      { name: "Customer Reference", meaning: "The customer's PO or enquiry number; printed on the quotation." },
      { name: "Valid Until", meaning: "The last day the prices hold." },
      { name: "Customer Notes / Terms and Conditions", meaning: "Printed on the quotation." },
      { name: "Internal Notes", meaning: "Only for your team; not shown to the customer." },
    ],
    statuses: [
      { name: "Draft", meaning: "Being prepared; the only status that can be edited." },
      { name: "Sent", meaning: "Given to the customer; waiting for an answer." },
      { name: "Accepted", meaning: "The customer agreed (set by a Sales Manager). Can be converted to a sales order." },
      { name: "Rejected", meaning: "The customer said no." },
    ],
    rules: [
      "Only drafts can be edited: change a sent quotation by making a new one.",
      "Accepting or rejecting needs SALES:APPROVE (a Sales Manager).",
      "Accept to order only takes quotations accepted after it was switched, a couple of minutes after they are accepted, so you can still convert one yourself. It leaves to a person an order over the customer's available credit or the rule's largest order, a customer who isn't active, a quotation out of date or without a delivery address, and goods that no warehouse, or more than one, has in full.",
      "An order it made is marked Made by the rule in Sales Orders. If the stock went in between, the order stays a Draft and the bell tells the sales approvers. If you cancel an order it made, the rule doesn't make it again.",
      "Accept to order uses the right of whoever last switched it. If that person may no longer confirm orders, it switches itself off and the people who may are told.",
      "A price typed on a line stays; otherwise the line takes the customer price, the price list price, or the catalogue price.",
      "A product with other units (Products → Units) can be quoted in any of them, e.g. CARTON: the quantity and rate are per carton, the product's usual selling unit comes first, and a list or catalogue price per piece is multiplied by the carton's size.",
      "The chat icon sends the quotation PDF to the customer's WhatsApp, from your company's WhatsApp number (Notification Settings → Alert channels → WhatsApp, with a document template); a draft becomes Sent.",
      "Pricing rules (Price Lists → Pricing rules): a line under the company's margin floor, or below its price-list price when the company asks for that, makes the quotation wait for price approval. While it waits, or after a rejection, it can't be sent (by hand, email or WhatsApp) or accepted. With Discount bands on, a discount within your role's band needs no approver, and the form says so.",
      "Prices are approved by someone with the sales approval right other than whoever saved them, always with a reason, and it is in the audit log. Saving the same prices keeps the approval; changing them asks again; prices back within the rules need none.",
      "Cost and margin are shown only to finance viewers (INVOICE:VIEW) and sales approvers (SALES:APPROVE). Free stock already leaves out confirmed orders' reservations, which cover their draft dispatches.",
    ],
    related: [
      { route: "/opportunities", label: "Deals", why: "Quotations can start from a deal." },
      { route: "/sales-orders", label: "Sales Orders", why: "Where an accepted quotation goes." },
      { route: "/sales-price-lists", label: "Price Lists", why: "Where the line prices come from." },
    ],
    flows: ["lead-to-order", "order-to-cash"],
  },
  {
    id: "quote-from-request",
    route: "/quote-from-request",
    module: "Sales",
    title: "Quote from a request",
    summary: "Turn a customer's request (an email, a WhatsApp message, a PDF enquiry, a photo of a handwritten list, or words you dictate) into a draft quotation in seconds. Claude reads the items in English or Arabic; MyTrade finds each in your catalogue, prices it the way a quotation would and checks the stock. The AI never sets a price.",
    who: [
      { role: "Anyone who may add quotations (Sales: create)", can: "Read requests and open them as quotations." },
      { role: "Company administrator", can: "Turn AI on in Company Settings; each request read counts as one AI use in the month." },
      { role: "Anyone who may add sales orders (Sales: create, on the Sales Orders page too)", can: "Make a draft sales order straight from the request." },
    ],
    tasks: [
      {
        title: "Read a request",
        steps: [
          "Paste the email or message into The customer's words, or click Dictate and speak it (choose Arabic or English first), or drop its PDF or photo. You can use both: a photo and a few words about it.",
          "If you already know the customer, choose them; otherwise they are found from the email, phone or name on the request.",
          "Click Read the request.",
        ],
      },
      {
        title: "Check the lines",
        steps: [
          "Each line shows what was asked and the product found. A product found by its code or barcode is filled in; when two products look alike you choose (the % shows how close each name is).",
          "Choose Another product… to search the whole catalogue, Quote as a service line for something you don't stock, or Leave out.",
          "Correct the quantity and unit (a carton, a piece); the price and stock are worked out again.",
          "Price shows where it comes from: the customer's own price, a price list, or the catalogue. Stock shows In stock, From <date> (goods coming), or Short.",
          "Lines marked in amber need a look: no price in the books, not enough stock, or it can't arrive by the date wanted.",
          "Asked in a unit you don't sell in? Tons become kilograms by themselves, and the line shows the sum. For others, such as m² of a tile sold in boxes, answer \"How many m² in 1 BOX?\" or type the quantity; until then the line can't go on. Boxes are rounded up. To be asked no more, add the unit (SQM) to the product.",
        ],
      },
      {
        title: "Read a contractor's bill of quantities (BOQ)",
        steps: [
          "An administrator switches on BOQ reading under Smart checks. For Excel it uses no AI.",
          "Choose the Excel or CSV file, or copy the rows in Excel and paste them into The customer's words. Click Read the list. For a PDF or a photo, see the next task.",
          "Tick the sections for this quotation, at most 200 lines. Not used shows the totals, lump sums and rate only rows; a lump sum or rate only row can be added.",
          "If the columns were taken wrongly, click Columns, say which is which and click Read again.",
          "Click Show the lines and check them as any request. To choose and Unit to answer show only the lines that need you. Includes work marks lines that ask for laying or installing too: your price is for the goods only.",
          "The same product in several sections stays on separate lines; Add up the same products makes one line of them, and Separate them again undoes it.",
          "Open as quotation. Each line keeps the client's section and item number: the printed quotation shows the sections as headings with their totals, and the item numbers in a column. The × beside them on a line takes them off. For the next sections, come back to this page and click Continue with the file's name; it is kept only until you close or reload the page.",
        ],
      },
      {
        title: "Read a BOQ from a PDF or a photo",
        steps: [
          "BOQ reading must be on under Smart checks, and AI on in Company Settings. Choose the file, and under What is in the file? choose A bill of quantities (BOQ), with its sections.",
          "If the list is only on some pages of a PDF, write them, such as 5-18. Claude copies up to 3 pages at a time, and each time is one AI use: 12 pages are 4 uses. At most 40 pages are read in one go.",
          "Click Read the list. You see how many pages are read, and can Stop: what was read stays, and Read the rest goes on from there. The same happens when a page fails or the month's AI uses run out.",
          "Quantities that don't appear in the text of their PDF page are listed, and marked again on their line: check them. A scanned page or a photo has no text to look in, so compare every quantity with it.",
          "Choose the sections and go on as with an Excel file. If the PDF has several quantity columns and no total, no quantity is taken: ask for the Excel file.",
        ],
      },
      {
        title: "Send the client's own Excel back with your rates",
        steps: [
          "Save the quotation made from the BOQ. On Quotations, open its actions and click Fill in the client's Excel (BOQ reading must be on).",
          "Choose the client's file again; it isn't kept. It must be .xlsx or .xlsm: save an .xls or CSV file as .xlsx in Excel first.",
          "Check the columns the rates and amounts go in, and the list. Rates are in the client's units, after line discounts and before tax: 591 boxes at 140 for their 850 m² is 97.341 per m².",
          "Rates that are in the file already stay, unless you tick Write over rates that are in the file already. A rate that is a formula always stays. What isn't filled in is listed with the reason, such as another quantity in a revised file.",
          "A discount on the whole quotation isn't in the rates: the page reminds you.",
          "Click Download the filled file, open it in Excel and look it over before you send it. Only the rate and amount cells are changed. Quoted in parts? Fill the downloaded file again from the next quotation.",
        ],
      },
      {
        title: "Open it as a quotation",
        steps: [
          "Check the customer, their reference and the date wanted, then click Open as quotation.",
          "The usual quotation form opens with the customer, lines and reference filled in, and its own stock and margin checks. Save it as a Draft and send it as any quotation.",
        ],
      },
      {
        title: "Let it learn your customers' words",
        steps: [
          "When you open a request as a quotation, the product you chose for each line is remembered for that customer's words (\"blue tape\", \"كرتون صغير\"). The next time they write the same words, that product comes first, marked (remembered).",
          "A choice is remembered for the customer and, until someone chooses differently, for every customer. A code or barcode written on the request still wins.",
          "If you chose wrong, choose the right product next time: the latest choice is the one remembered.",
        ],
      },
      {
        title: "Start from a WhatsApp message, an email or a deal",
        steps: [
          "On a lead, contact, customer or deal, click Quote from this in its WhatsApp box (what they wrote since your last answer, with the last photo or PDF they sent) or under one of their emails.",
          "On Deals, the ✦ button on a deal with a customer opens Quote from a request with that customer: paste or dictate what they asked.",
          "Quote from a request opens with the words, file and customer filled in; click Read the request. A quotation started from a deal is linked to it, as Create quotation does, while the deal's customer is the one quoted.",
          "WhatsApp voice messages aren't read: listen and dictate them, or type them in.",
        ],
      },
      {
        title: "Answer price requests by rule",
        steps: [
          "Click Answer price requests at the top right. Someone who may approve prices and discounts (Sales: approve) chooses Off, Try or On, the largest quotation and the most in a day. Start with Try: nothing is sent, and the list shows what the rule would have done and why it leaves the others.",
          "When it is on, a customer who asks for prices by WhatsApp or email (for example: quote 10 pcs TAPE-48 and 3 cartons CB-40) gets the quotation in the same conversation about 5 minutes after their last message. What they add in those minutes joins the request.",
          "Every line must be certain: the product's code, barcode or whole name, or words already remembered for this customer, with a quantity and a clear unit. Prices are the books' own, as on any quotation, and everything must be in stock now.",
          "Left to a person: someone who never ordered, a second request within 24 hours, a photo, file or voice message, a question about a discount, delivery or payment, prices that need an approver, a total above the limit, and a conversation someone already answered. The list gives the reason.",
          "If the quotation was made but couldn't be sent, it stays a draft: click Open the draft and send it yourself. If the list says it isn't certain that it went out, look at the conversation first.",
          "The customer gets the lines, tax and total as text, not a PDF; send the PDF from Quotations if they want one. The quotation is marked Sent by rule on the Quotations page.",
          "The first one, and then one in every so many, is marked To look at: open the conversation, check it and click Looked at.",
        ],
      },
      {
        title: "Turn the customer's purchase order into a sales order",
        steps: [
          "Read their purchase order here like any request. It is recognised as an order and compared with the quotation it answers: the quotation number written on it, else the customer's open quotation with the most of the same items.",
          "Each line shows As quoted, or what differs: another quantity, another unit, their price against the quoted price (after the line discount), or Not on the quotation. Quotation lines they didn't order are listed too.",
          "Click Open as sales order: the usual Sales Order form opens from that quotation, with only the ordered lines, their quantities and their PO number. Prices stay as quoted; if they wrote another price, settle it with them before saving.",
          "A quotation that was sent but not marked accepted is accepted when you click Accept and open as sales order, because the order is the customer's yes. A draft, rejected, expired or already ordered quotation can't be used: the box says what to do.",
          "Items that aren't on the quotation can't go on the order: revise the quotation, or click Open as quotation to quote them. Changing the customer or a product compares again, with no extra AI use.",
        ],
      },
      {
        title: "Repeat an earlier quotation",
        steps: [
          "When the customer writes \"same as last time\" or \"repeat quote 12 with 50 cartons\", the lines start from their quotation with that number, or else their latest one, marked (last quote).",
          "Changes they ask for (another quantity, an extra item) are applied to it. Free goods from a scheme are left out; the quotation works them out again.",
          "Prices and stock are those of today, not of the earlier quotation.",
        ],
      },
      {
        title: "Make a sales order straight from the request",
        steps: [
          "When the customer simply orders (\"send 10 bags of cement and 5 cartons of tiles\") and no quotation is needed, check the lines and the customer, then click Make a sales order.",
          "Every line needs a product: choose one or leave the line out. Service lines go through a quotation.",
          "The order is shown before it is made: each line's price (the customer's price, a price list or the catalogue; a price the customer wrote is kept), any trade scheme's discount and free goods, the total with tax, and whether it fits the customer's credit. The credit figures are shown only to finance and sales managers.",
          "Click Make the sales order. It is made as a Draft on Sales Orders, marked as from a message, with their reference; confirm it there as any order. Over the credit, it is made on credit hold until a manager releases it.",
          "Clicking twice, or after a lost connection, makes no second order: the one already made is named.",
        ],
      },
      {
        title: "Make an order from a WhatsApp message or an email",
        steps: [
          "In the WhatsApp box of a lead, contact, customer or deal, click Make an order (what they wrote since your last answer, with the last photo or PDF they sent); under one of their emails, click Make an order.",
          "This page opens with their words, marked as linked to the conversation. Read it, check the lines and the customer, then click Make a sales order: it is the main button here.",
          "The order remembers the conversation: the WhatsApp or email box then lists Orders from this conversation, with each order's number, status, total and credit hold. On Sales Orders the order is marked WhatsApp or Email.",
          "Only people who may add sales orders see Make an order; those who may see sales orders see the list.",
        ],
      },
      {
        title: "Send the confirmation back to the customer",
        steps: [
          "In the list of Orders from this conversation, click Write the confirmation beside the order. The answer box fills with it in your screen's language: thank you, the order number and their reference, each line with its quantity, unit and amount, the total, and what happens next (on its way, part delivered, delivered).",
          "Change it as you like, then click Send. Nothing goes out by itself; credit hold isn't mentioned to the customer.",
          "Once it is sent, the order shows Confirmation sent with the time; Write the confirmation again sends an update later (for example when it is delivered).",
          "WhatsApp: only while their number can be answered freely (24 hours after they last wrote); after that, use Send a message with a template. Email: the answer goes in the thread of the mail the order was made from.",
        ],
      },
      {
        title: "Read without AI",
        steps: [
          "Typed or pasted words can be read without AI: click Read without AI. Each line such as \"10 bags opc 53 cement\" or \"tiles 60x60 x 3\" is split into a quantity, a unit and the product's name, which is looked up in your catalogue. Lines that aren't items (greetings, delivery notes) are left out.",
          "Rows copied from Excel can be pasted too. A price such as @ 250 each is never taken as the quantity, and the page says that the customer named one. If a line has two numbers and it isn't clear which one is how many, the quantity stays empty for you to fill in.",
          "It uses no AI use. When AI is off for the company or this month's uses are used up, Read the request reads typed words this way by itself and says so.",
          "A PDF or photo always needs AI. Check each line: rules find less than the AI does.",
        ],
      },
    ],
    rules: [
      "The AI only reads; prices always come from the books (customer price, price list, catalogue). Nothing is saved until you save the quotation.",
      "Dictation is turned into words by your browser (Chrome, Edge or Safari); MyTrade keeps no sound, but your browser may send it to its maker to do so. The words and any file are sent to Anthropic to be read and aren't kept.",
      "Reading a PDF or photo needs AI turned on for the company and an AI use left this month; typed words can be read without AI. Changing a line afterwards uses none.",
      "A sales order made here is only a draft: stock is reserved when it is confirmed on Sales Orders.",
      "Up to 20,000 characters of text and a file up to 10 MB (PDF, JPG, PNG, WebP).",
    ],
    related: [
      { route: "/quotations", label: "Quotations", why: "Where the request becomes a quotation." },
      { route: "/sales-price-lists", label: "Price Lists", why: "Where the prices come from." },
      { route: "/sales-orders", label: "Sales Orders", why: "Where an order made from a request is confirmed." },
      { route: "/company-settings", label: "Company Settings", why: "Turn AI on." },
    ],
  },
  {
    id: "sales-orders",
    route: "/sales-orders",
    module: "Sales",
    title: "Sales Orders",
    summary:
      "Orders the customer has placed. A Sales Manager confirms an order to reserve stock; the goods then go out in one or more dispatches, and each confirmed dispatch can be invoiced.",
    who: SALES_WHO,
    tasks: [
      {
        title: "Add an order",
        steps: [
          "Click Add, or convert an accepted quotation.",
          "Choose the customer, order date and due date; the currency comes from the customer.",
          "Add the items with quantities and prices (at least one is required).",
          "Check the billing and shipping addresses and where the goods go (for a designated zone, enter it; for imports, the customs entry no.).",
          "Save. The order is a Draft.",
        ],
      },
      {
        title: "Confirm the order",
        steps: [
          "Click Confirm order (reserve stock) and choose the warehouse the products come from.",
          "If the order is over the customer's available credit it shows Credit hold: a Sales Manager other than the person who raised it can Release credit hold with a reason.",
          "With the smart check Credit hold advice on, Release credit hold also shows three ways out with figures: release, the lines that fit the credit left for a part delivery, and the advance that covers the rest, with one suggested.",
          "There, or on the order's card in Approvals, click Split the order to do the part delivery: the order keeps the lines shown and is off hold, and the rest moves to a new order that stays on hold.",
          "To ask for the advance, click Write the message to the customer, choose English or Arabic, change it if you like, and click Copy. Nothing is sent from there: paste it into an email or WhatsApp.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Have ordinary repeat orders confirmed as they are saved",
        steps: [
          "Click Rules, then Quick order. Choose Try, enter the Largest order the rule may confirm, and Save.",
          "Click Add, leave Quotation empty, choose the customer, and add the products under Items. Prices come from the price list.",
          "After some days look at the list: what the rule would have confirmed, and what it left to a person and why.",
          "Switch it to On. An order that meets the rule is confirmed and its stock reserved at once; any other stays a draft, with the reason.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Have orders confirmed once they are paid in advance",
        steps: [
          "Click Rules, then Confirm on payment. Choose Try, enter the Largest order the rule may confirm, and Save.",
          "On the draft order open Proforma invoice, issue it and send it to the customer.",
          "When the money comes, click Record advance there. The receipt must name the proforma number (PF-2026-00001) in its reference or notes; Record advance fills it in.",
          "After some days look at the list, then switch it to On. An order paid in full is confirmed within a few minutes and its stock reserved; one paid in part waits for the rest.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Have credit holds released once the customer pays",
        steps: [
          "Click Rules, then Hold released on payment. Choose Try, enter the Largest order, and Save.",
          "When a customer with an order on credit hold pays, record it in Payment Receipts as usual.",
          "After some days look at the list, then switch it to On. The hold goes a minute or two after a payment that brings the customer back within the limit; the order stays a draft for someone to confirm.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Have portal orders confirmed by rule",
        steps: [
          "Click Rules, then Confirm portal orders. Choose Try, enter the Largest order the rule may confirm, and Save.",
          "After some days look at the list: what the rule would have confirmed, and what it left to a person and why.",
          "Switch it to On. An order placed in the portal is confirmed about 10 minutes later, its stock reserved, and the customer gets the confirmation email. Until then the customer can still cancel it.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Confirm an order and send its goods in one step",
        steps: [
          "Once for the company: click Rules, then Confirm and dispatch. Tick Offer it in Confirm Order and Save.",
          "On the draft order click Confirm order (reserve stock) and choose the warehouse.",
          "Tick Send the goods now, and choose whether the customer collects them or they go on your own vehicle.",
          "Click Confirm and send. The order is confirmed, all its goods leave the stock, and the dispatch can be invoiced.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Dispatch the goods",
        steps: [
          "On a confirmed order click Dispatch goods.",
          "Enter the quantity going out now for each line (less than ordered is fine: the rest stays pending).",
          "Save the dispatch. A Sales Manager confirms it: the stock leaves the warehouse and the dispatch can be invoiced.",
        ],
      },
      { title: "Give a proforma invoice", steps: ["Click Proforma invoice to print or email it, for example to ask for an advance.", "India: its tax shows as CGST and SGST, or IGST, with the place of supply."] },
      {
        title: "Stop an order",
        steps: [
          "Nothing delivered yet: Cancel order, with a reason. The reserved stock is released.",
          "Part delivered: Close short, with a reason. The rest won't be delivered and its stock is released.",
        ],
        who: "Sales Manager",
      },
      {
        title: "See which order to dispatch first",
        steps: [
          "Switch on Dispatch first under Company → Smart checks.",
          "Click Show in its box at the top: the orders in the order to take them, and why. Click a number to open it.",
        ],
      },
    ],
    fields: [
      { name: "Paid / Balance Amount", meaning: "What the customer has paid against the order and what is left." },
      { name: "Where the goods go", meaning: "Local, export or a designated zone; decides the VAT treatment." },
      { name: "Sales Channel / Sales Person", meaning: "Used for the sales reports, targets and commission." },
    ],
    statuses: [
      { name: "Draft", meaning: "Just entered; can be edited or deleted. May be on Credit hold." },
      { name: "Confirmed", meaning: "Approved and stock reserved; ready to dispatch." },
      { name: "Partially delivered", meaning: "Some items have gone out; the rest are pending." },
      { name: "Delivered", meaning: "Everything has gone out." },
      { name: "Cancelled", meaning: "Stopped before anything was delivered." },
      { name: "Closed short", meaning: "Shown under the status when the rest of a part-delivered order was dropped." },
    ],
    rules: [
      "Only drafts can be edited; only drafts and cancelled orders can be deleted.",
      "An order the customer sent from the portal, or one made from their message, has no quotation: its draft can be edited without one, and without a sales channel or sales person.",
      "Quick order looks only at orders saved without a quotation, Rep Mode's too. It leaves to a person a customer who hasn't ordered in the last 12 months or isn't active, an order over the customer's available credit or the rule's largest order, a price below the price list that isn't known to be over the company's margin floor, and goods that no warehouse, or more than one, has in full.",
      "Confirm on payment counts only money recorded after it was switched on that isn't used on an invoice yet; a post-dated cheque counts once it has cleared. It releases a credit hold only when this order alone caused it. It leaves to a person a customer's first order, a customer over their limit without this order, an ordinary cheque, money in another currency, and a receipt that names several proformas. Online payment links are for invoices, so they don't pay a proforma.",
      "Confirm on payment uses the right of whoever last switched it, and switches itself off if that person may no longer confirm orders.",
      "Hold released on payment adds up the customer's open invoices, their other orders not invoiced yet and this order, less money not used yet. A cheque that may not have cleared counts as not paid, and one payment never frees two orders that only fit alone.",
      "Hold released on payment leaves to a person a customer's first order, a customer who isn't active, and an order raised by whoever switched the rule on. It switches itself off if that person may no longer release holds.",
      "Confirm portal orders waits until nobody has changed the order for 10 minutes. It leaves to a person a customer's first order, a customer who isn't active or is over their credit limit, an order above the rule's largest, one with a note from the customer, a proforma invoice or a wanted-by date more than 30 days ahead, one the office made cheaper than the portal sells it for, and goods that no warehouse, or more than one, has in full.",
      "Confirm portal orders uses the right of whoever last switched it, and switches itself off if that person may no longer confirm orders.",
      "Quick order uses the right of whoever last switched it. If that person may no longer confirm orders, it switches itself off and the people who may are told.",
      "Dispatch goods only from this page. A draft dispatch doesn't count as delivered until it is confirmed.",
      "Send the goods now is offered only when everything on the order is goods, some of it kept in stock and none with serial numbers. Goods kept in batches go too when Only batch is on (Batches page) and the warehouse has one batch of each. If the goods can't be sent, the order stays confirmed with a draft dispatch: confirm that draft instead of making a new one.",
      "Services are dispatched too (as delivered), without stock.",
      "Batch-tracked goods leave from the first-expiring batches of the order's warehouse; Dispatch Goods shows which ones (B-1 × 30, expires in 9 days). Expired batches never go out.",
      "A line sold in a larger unit (CARTON of 24) keeps that unit from its quotation: the order, dispatch and invoice count cartons at the carton price, while stock is reserved and taken out in pieces (2 cartons = 48 pieces).",
      "A customer with no credit limit is never held; the limit is set on the customer.",
    ],
    related: [
      { route: "/quotations", label: "Quotations" },
      { route: "/credit-limit", label: "Credit Limit" },
      { route: "/return-requests", label: "Return Requests", why: "When the customer sends goods back." },
    ],
    flows: ["order-to-cash", "sales-returns"],
  },
  {
    id: "sales-pos",
    route: "/sales-pos",
    module: "Sales",
    title: "Point of Sale",
    summary: "Sell at the counter. Open a shift on a till, scan or search the items, take cash or card; each sale becomes a tax invoice. Close the shift by counting the cash.",
    who: [
      { role: "Cashier (Sales Executive)", can: "Open and close shifts, sell at the till price, print receipts, retry an invoice, take returns up to the till's limit and exchanges." },
      { role: "Supervisor (Sales Manager)", can: "Also sell below the price, give a discount, take returns of any amount and approve or reject the ones over the till's limit." },
    ],
    tasks: [
      { title: "Set up a till", steps: ["Click Till settings.", "Enter the code, name and currency.", "Choose the warehouse it sells from and the walk-in customer.", "Choose where cash and card money go (or the company default).", "Save."] },
      { title: "Open a shift", steps: ["Choose the till.", "Enter the cash in the till at the start.", "Click Open shift."] },
      {
        title: "Make a sale",
        steps: [
          "Scan a barcode, or search by code or name, and pick the product.",
          "Change the quantity with − and +; enter the batch number or serial numbers when the product needs them (the batch starts on the first-expiring one in the till's warehouse; with Only batch on, a product's only batch there is just shown).",
          "Leave the customer as Walk-in or choose one.",
          "Take the payment: Cash received, Card (with the card reference), Exact cash or All on card.",
          "Complete the sale; the change and the invoice number are shown. Print receipt from the shift's sales.",
        ],
      },
      {
        title: "Take a return",
        steps: [
          "Click Return on the sale, or click Return and find the sale by its receipt or invoice number.",
          "Enter how many of each item are coming back (never more than Can come back); tick the serial numbers that came back.",
          "Enter the reason, and untick Goods can be sold again for damaged goods.",
          "Choose Refund by: Cash or Card (up to what the sale took that way), or Exchange.",
          "Click Make the return (or Send for approval when it is over the till's limit), then Print return slip.",
        ],
      },
      { title: "Approve a return", steps: ["Open the till's shift: returns over the limit show Awaiting a supervisor.", "Click Approve to pay it back and put the goods into stock, or Reject with a reason."], who: "Sales Manager" },
      { title: "Approve at the cashier's till", steps: ["Once, the supervisor clicks My till PIN and sets 6 to 8 digits.", "At the till, the cashier clicks Approve with PIN on the waiting return.", "Choose the supervisor; they type their PIN. Five wrong tries lock it for 15 minutes."], who: "Sales Manager" },
      {
        title: "Let cashiers give a small discount without the PIN",
        steps: [
          "First set the company's margin floor on the Price Lists page: the rule never goes under it.",
          "Click Discount band. Choose Try, enter the most taken off one sale, the most such sales a day for each cashier and how far under the price an item may go, and Save.",
          "With Try the PIN is still asked for. After a few days look at the list: Would allow are the sales the rule would have let go, and Needed the PIN says why not.",
          "Choose On and Save. The first sale and then one in so many is under To look at: click Looked at on each.",
        ],
        who: "Sales Manager",
      },
      { title: "Exchange an item", steps: ["Make the return with Refund by Exchange: the credit appears on the sale panel.", "Scan the new items (worth at least the credit) and take any difference in cash or card.", "Complete the sale. An unused credit can be paid out in cash or to the card; credits from other tills and shifts are under Unused exchange credits from other shifts."] },
      {
        title: "Sell without a connection",
        steps: [
          "Once, in Till settings, tick Sales may be made without a connection and sent later. The page then says the till can sell without one.",
          "When the connection is lost, go on selling to walk-in customers at the till price; print the receipt with its offline number.",
          "When it is back, the sales are sent by themselves and get their tax invoices. Sales not sent yet lists what still waits, or was refused.",
          "Under Offline sales to check, put the stock right and click Take the stock and invoice it; a supervisor clicks Checked on sales below the price.",
        ],
      },
      {
        title: "Set up a card terminal",
        steps: ["Click Card terminals, then Add a terminal.", "Enter its name, till, provider and terminal number.", "For Pine Labs, tick Connected and enter the IDs and token from Pine Labs. Other machines are typed by the cashier.", "Save."],
        who: "Sales administrator (SALES:ADMIN)",
      },
      {
        title: "Take a card on a terminal",
        steps: [
          "Enter the Card amount (or All on card) and choose the terminal when the till has more than one.",
          "Connected: click Send to the terminal and wait for the approval. Otherwise key the amount on the machine and enter its Approval code.",
          "With no answer, read the machine: The terminal says approved (with its code), or It wasn't taken.",
          "Complete the sale. A payment left without one shows under Card payments without a sale: use it for the sale, or a supervisor marks it as given back.",
        ],
      },
      { title: "Close the shift", steps: ["Click Close shift: it shows the cash expected (float + cash sales − cash refunds).", "Count the cash and enter it under Cash counted, with notes if needed.", "Close it: any difference is posted to the ledger. Returns awaiting a supervisor or unfinished stop the close."] },
      {
        title: "Offer what goes with it",
        steps: [
          "Switch on Often bought with these under Company → Smart checks.",
          "Once items are on the sale, up to 3 others show under the search box. Click one to add it.",
        ],
      },
      {
        title: "Start from the shop's usual order",
        steps: [
          "Switch on Usual order per shop under Company → Smart checks.",
          "Choose the customer: under it is what they usually buy and are due for again, with the usual quantity.",
          "Click + on an item, or Add all, then change the quantities as the shop asks. When the van holds less than the usual, only what is there is added.",
        ],
      },
    ],
    fields: [
      { name: "Prices", meaning: "Till prices can include tax (shelf prices); the invoice shows them net plus tax." },
      { name: "Unit", meaning: "Scanning a unit's own barcode (a carton's) adds one carton at the carton price; a product with other units shows a unit list on its line. Stock moves in pieces: a carton of 24 takes 24 off the shelf, and a carton returned puts 24 back." },
      { name: "Float at the start", meaning: "The cash in the till when the shift opened." },
      { name: "Returns a cashier may make alone, up to", meaning: "Till settings: returns up to this amount need no supervisor; empty means every return needs one." },
      { name: "Credit note", meaning: "Each return is a credit note against the original tax invoice, with the VAT of the returned lines reversed (and sent for e-invoicing like any credit note)." },
    ],
    statuses: [
      { name: "Invoice pending", meaning: "The goods are sold but the invoice couldn't be made yet: click Retry the invoice." },
      { name: "Stock pending", meaning: "Sold without a connection, but the stock isn't there: its money counts in the shift; put the stock right, then take it." },
      { name: "Awaiting a supervisor", meaning: "The return is over the till's limit; nothing has been paid or put back yet." },
      { name: "Not finished", meaning: "Finance or stock couldn't be reached: click Retry the return; nothing is done twice." },
    ],
    rules: [
      "Selling below the price or giving a discount needs a supervisor: signed in, or with their PIN at the till when the sale is completed. With the Discount band on, a sale within the band and over the margin floor goes without the PIN; when one item is over it, the whole sale needs the PIN.",
      "Money goes back the way it came: no more in cash than the sale took in cash, no more to a card than by card.",
      "Returned goods go back into the till's warehouse, into the same batch and serial numbers.",
      "If the cash difference couldn't be posted, the page shows it with Post it now.",
      "Without a connection: no returns, exchanges, other customers or trade schemes, and only a supervisor changes a price. The sale keeps its own date. Sales wait on the device they were made on, for the person who made them.",
      "The shift can't close while its sales are kept on this device, or while a card payment has no sale.",
    ],
    related: [{ route: "/sales-orders", label: "Sales Orders" }],
    flows: ["pos-day"],
  },
  {
    id: "van-sales",
    route: "/van-sales",
    module: "Sales",
    title: "Van Sales",
    summary: "Sell from vans on a route. Each van has its own stock; a load sheet moves goods from the home warehouse into the van before it leaves.",
    who: [
      { role: "Administrator", can: "Set up vans: the till, the warehouse they load from, the sales person and the vehicle." },
      { role: "Store keeper", can: "Make load sheets and load the van (needs rights to move stock in Inventory)." },
      { role: "Sales person", can: "See the van's load sheets and what is in the van, sell on account, collect payments on the road and settle the van at the end of the day." },
    ],
    tasks: [
      {
        title: "Set up a van",
        steps: [
          "Make a warehouse for the van in Inventory, then a till for it under Point of Sale that sells from that warehouse.",
          "Here, on the Vans tab, click Add: give a code and name, choose that till and the warehouse it loads from.",
          "Choose the sales person who drives it and add the vehicle number.",
        ],
      },
      {
        title: "Load a van",
        steps: [
          "On the Load sheets tab, click Add, choose the van and the date.",
          "Add the products and how many go into the van, and save.",
          "Open the sheet and click Load the van: the goods move from the home warehouse into the van.",
        ],
      },
      {
        title: "Start a load sheet from the suggestion",
        steps: [
          "Switch on Suggested van load under Company → Smart checks.",
          "On a load sheet, choose the van and the date, then click Show beside Suggested load: each product with how much to load and why.",
          "Click Put these on the sheet, change what you know better, and save. Nothing moves until you load the van.",
        ],
      },
      { title: "See what is in a van", steps: ["On the Vans tab, click the van: In the van now lists its stock."] },
      {
        title: "Sell on account from the van",
        steps: [
          "On the van's till (Point of Sale), choose the customer.",
          "Enter how much stays owing in On account (or click All on account), and take the rest in cash or by card.",
          "Complete the sale: the invoice stays open for what is on account.",
        ],
      },
      {
        title: "Collect a payment on the road",
        steps: [
          "On the van's till click Collect a payment, or open the Collections tab here and choose the van.",
          "Choose the customer: their open invoices and the total owed show.",
          "Enter the amount and the method (cash, cheque or card); for a cheque add its number, date and bank.",
          "Click Collect: finance makes the receipt and puts it on the oldest invoice first, or on the one you chose in Pay first.",
        ],
      },
      {
        title: "Settle the van at the end of the day",
        steps: [
          "On the van's till click End of day, or open the End of day tab here and choose the van.",
          "Click Count the van: the products that should be in it show. Enter how many of each you counted (0 when none is left); add anything found that isn't on the list.",
          "Enter the cash handed in: all the cash in the van, the float included.",
          "Tick Keep the stock in the van for tomorrow if nothing goes home, then click Settle.",
          "Shortages post as stock adjustments, what was counted goes home on an unload sheet and the van's shift closes with the cash difference.",
        ],
      },
      { title: "See the day's route summary", steps: ["On the End of day tab choose the van and the day: sales, collections, stock loaded, sold and sent home, shortages and cash show together."] },
    ],
    rules: [
      "The van sells through its till like any counter, from the van's own stock.",
      "Each line moves on its own. A line that can't move (not enough stock at home) stays with the reason: click Load the rest once there is stock, or Drop what didn't move to close the sheet with what did.",
      "A draft can be changed or cancelled until any line has moved. A loaded sheet can't be changed.",
      "The same product twice on a sheet becomes one line.",
      "Goods move at their cost, so the van's stock is valued like the warehouse's.",
      "Only a van's till sells on account, only to a named customer, and only with a connection. What they already owe on open invoices plus this sale must fit within their credit limit; a customer with no limit isn't checked.",
      "Collections need the van's shift to be open. Cash collected counts in the cash expected when the shift closes; cheques and card don't.",
      "You can't collect more than the customer owes on open invoices in the van's currency.",
      "If finance can't be reached the payment is kept as Not in finance yet: click Send again later. It is never recorded twice.",
      "If the van sells after it was counted, settling stops: click Take the figures again and check the count.",
      "Settling goes step by step: differences, unload, shift. If a step stops, the reason shows and Settle carries on from there; nothing is posted twice.",
      "More found than expected of a product kept by batch or serial number can't be posted from the count: add it on Stock Adjustments with its batch or number, then take the figures again.",
      "Serial-numbered goods don't go home on the unload sheet: move them on Stock Movements with their numbers.",
      "A count can be cancelled only while nothing from it is posted.",
    ],
    related: [
      { route: "/sales-pos", label: "Point of Sale", why: "The van's till." },
      { route: "/stock-adjustment", label: "Stock Adjustments", why: "The van's count differences post here." },
    ],
  },
  {
    id: "van-collect",
    route: "/van-collect",
    module: "Sales",
    title: "Van Collect",
    summary: "Collect payments from customers on the road on the phone, with or without a connection. Sell from the van's till, which works offline too.",
    who: [{ role: "Sales person", can: "Collect from the van's customers; needs rights to create in Sales." }],
    tasks: [
      {
        title: "Get ready before the route",
        steps: [
          "While connected, open Sales → Van Collect on the phone and choose your van.",
          "Tap Get ready for offline: the van's customers and what each owes on open invoices are kept on the phone for 3 days.",
          "Open the van's shift on its till before leaving, and get the till ready for offline too, to sell without a connection.",
        ],
      },
      {
        title: "Collect a payment",
        steps: [
          "Search the customer by name, code or phone: what they owe and their open invoices show.",
          "Choose an invoice to pay first, or leave Oldest first. Enter the amount and the method (cash, cheque or card); for a cheque add its number, date and bank.",
          "Tap Collect: it is kept on the phone and sent as soon as there is a connection. What the customer owes on the phone goes down at once.",
        ],
      },
      {
        title: "When something is refused",
        steps: [
          "A collection the server refuses shows the reason under Not sent yet, and on Company → Sync.",
          "Put right what was in the way (for example, the van's shift was never opened), then Send again. Discard it only if the money was given back.",
        ],
      },
    ],
    rules: [
      "Each collection is taken once, however often the phone sends it (no answer, a retry).",
      "It is recorded at the time the money was taken, not when it arrived (unless the phone's clock was ahead, or it is more than 7 days old: then it says so in the note).",
      "Once the server has it, it is the office's: it shows on Van Sales → Collections. If finance refuses it (more than the customer owes, say), it is still kept there with the reason, because the money is in the van.",
      "A collection that arrives after the van's shift closed joins the van's last shift, with a note; cash counts in that shift.",
      "The phone has the van's sales person's customers; when none are theirs, every active customer (up to 500).",
      "Data older than 3 days must be downloaded again before collecting.",
      "Or say it: tap the microphone beside the amount or the cheque date, such as \"two fifty\" for 250 or \"next Sunday\", and Dictate for the note. The phone shows what it heard and the value it made of it: check that before you go on. One value at a time; anything unclear changes nothing. Choose English or Arabic beside Dictate. Speaking needs a connection and a secure (https) address.",
    ],
    related: [
      { route: "/van-sales", label: "Van Sales", why: "Vans, load sheets, collections and the end of day" },
      { route: "/sync", label: "Sync", why: "Everything this phone still has to send" },
    ],
  },
  {
    id: "sales-online-stores",
    route: "/sales-online-stores",
    module: "Sales",
    title: "Online Stores",
    summary: "Connect Shopify, Salla, Zid, Amazon or noon. MyTrade sends them your stock, brings their orders in as sales orders every 5 minutes, and takes marketplace payouts to finance.",
    who: [
      { role: "Sales administrator (SALES:ADMIN)", can: "Connect, change or disconnect a store and make a new webhook secret." },
      { role: "Sales Manager / Executive", can: "Run a sync, link products and upload payout statements." },
    ],
    tasks: [
      {
        title: "Connect a store",
        steps: [
          "Click Connect a store and choose the platform.",
          "Follow the steps shown to get the platform's token, then enter the store address and token (and seller ID or warehouse code where asked).",
          "Choose the warehouse it sells from and the date to bring in orders from.",
          "Tick Confirm orders as they come in to reserve stock at once, or untick to check each draft first.",
          "For noon, copy the webhook address and secret into noon's developer portal straight away: the secret isn't shown again.",
        ],
      },
      { title: "Link the products", steps: ["Give every product in the store a SKU equal to its MyTrade product code.", "Use Link products by SKU."] },
      { title: "Upload a marketplace payout", steps: ["Click Upload a payout statement.", "Choose the CSV (download the template): Order number, Type, Amount and Description; the lines must add up to the amount paid out.", "Enter the statement number, period and paid-on date, and upload."] },
    ],
    rules: [
      "Orders come in as sales orders; dispatch and invoice them in Sales Orders as usual.",
      "A new webhook secret stops the old one working at once.",
    ],
    related: [
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/products", label: "Products", why: "The product code must match the store's SKU." },
    ],
    flows: ["order-to-cash"],
  },
  {
    id: "sales-rep",
    route: "/sales-rep",
    module: "Sales",
    title: "Rep Mode",
    summary: "For sales people, on their phone at the customer's: find the customer, see what they owe, take an order or a payment.",
    who: [
      { role: "Sales people", can: "Take orders: needs the Sales create right and Sales Orders' page access." },
      { role: "Those who collect", can: "Record payments: needs the Invoice view and create rights and Payment Receipts' page access." },
    ],
    tasks: [
      {
        title: "Take an order",
        steps: [
          "Choose the customer (My customers shows the ones whose sales person you are) and tap New order.",
          "Scan items with the camera or a scanner, or type a barcode, code or name; set the quantities and units.",
          "With Search in plain words switched on, type it as you say it, such as red cable 100 m: tap the product under Also close, then Use 100 METER.",
          "Check the total, the trade schemes it earns and any credit warning, add the customer's order number if they have one, and tap Send order.",
        ],
      },
      {
        title: "Collect a payment",
        steps: [
          "Open the customer and tap Collect payment; enter the amount and how it was paid (a cheque needs its number; one dated later is kept until it clears).",
          "Untick invoices it isn't for: it pays the ticked ones, the oldest due first, and the rest is kept as the customer's credit.",
          "Tap Record the payment; Tell the customer on WhatsApp opens a message with the receipt number to send.",
        ],
      },
      {
        title: "Send again after a lost connection",
        steps: ["If no answer came back, the customer shows \"not answered yet\". Open the order or payment and tap Send again: it's never saved twice."],
      },
    ],
    rules: [
      "Prices are the customer's own, their price list's or the catalogue's, and can't be typed here. The order is a draft the office confirms, unless the company's Quick order rule confirms it as it is saved; over the customer's credit it waits on credit hold.",
      "An order not sent yet stays on the phone, for you only, until you send it.",
      "The order is yours (your sales person record), else the customer's sales person's. Money goes to the company's default cash box or bank account for the method.",
      "Blocked and inactive customers get no new orders; payments can still be taken.",
      "Reading customers, prices and invoices needs a connection.",
      "Or say it: tap the microphone beside a quantity, an amount or a cheque date, such as \"two fifty\" for 250 or \"next Sunday\", and Dictate for the note. The phone shows what it heard and the value it made of it: check that before you go on. One value at a time; anything unclear changes nothing. Choose English or Arabic beside Dictate. Speaking needs a connection and a secure (https) address.",
    ],
    related: [
      { route: "/sales-orders", label: "Sales Orders", why: "Where the office confirms them." },
      { route: "/paymentReceipts", label: "Payment Receipts" },
      { route: "/sales-persons", label: "Sales Persons", why: "Link your login to your sales person record." },
    ],
  },
  {
    id: "sales-price-lists",
    route: "/sales-price-lists",
    module: "Sales",
    title: "Price Lists",
    summary: "Special prices: price lists with quantity breaks, and a customer's own price for a product. Quotations and orders pick them up.",
    who: SALES_WHO,
    tasks: [
      {
        title: "Make a price list",
        steps: [
          "Add a price list with a name (e.g. Wholesale AED) and currency.",
          "Tick Default for this currency to use it for every customer without a list of their own.",
          "Add lines: product, from quantity and price. Add the same product again with a higher from-quantity for a quantity break (e.g. 1 → 40, 100 → 35).",
          "Save, then give the list to customers on the customer record.",
        ],
      },
      {
        title: "Give everyone a price for a while",
        steps: [
          "Add a price list and tick Temporary prices, or open a draft made under Price Suggestions.",
          "Enter Valid to (needed) and check the prices.",
          "Tick Active and save. Until that date these prices replace the catalogue price; a customer's own price, their list and the default list still come first.",
        ],
      },
      { title: "Give one customer a price", steps: ["Under customer prices, search the customer, choose the product and enter the price.", "Save."] },
      {
        title: "Set the pricing rules for quotations",
        steps: [
          "Under Pricing rules for quotations, enter the Margin floor (%) (empty = no floor), e.g. 15.",
          "Tick A price below the price list needs approval if discounts off the list must be approved too.",
          "Save. From now on a quotation saved under these rules waits for a sales approver before it can be sent.",
        ],
        who: "Sales administrator",
      },
      {
        title: "Let each role give a small discount without an approver",
        steps: [
          "First set the Margin floor and tick A price below the price list needs approval.",
          "Click Discount bands. Enter how far under the price list each role may go, e.g. Sales rep 5 and Sales lead 10; leave a role empty if it always needs an approver.",
          "Enter the most that may be taken off one quotation and how many such quotations a person may save a day.",
          "Choose Try and Save: quotations still wait, and the list shows which ones the bands would have let through. For example, a rep quotes 57 for a cable listed at 60 (5% under): Would allow. At 55 (8.3% under): Needed an approver, over the role's band.",
          "Once you agree with the list, choose On. A quotation within the band can be sent at once and shows Prices approved by Discount band (rule).",
        ],
        who: "Sales approver",
      },
      {
        title: "Run a trade scheme",
        steps: [
          "Open the Trade schemes tab and click New scheme; give it a code (e.g. BUY10GET1), a name and the period.",
          "Free goods: choose the product to buy, how many, how many go free and which product (empty = the same); tick Repeat so 25 bought gives 2 free.",
          "Slab discount: slabs by quantity or by value (in one currency), the products it covers (none = all), and the % from each slab.",
          "Give it to all customers or tick the ones it is for, then Save. Untick Active to pause it.",
        ],
      },
      {
        title: "See whether a scheme worked",
        steps: [
          "An administrator switches on Scheme effect under Company → Smart checks.",
          "On the Trade schemes tab, below What the schemes gave, click Show beside Scheme effect: each scheme of the last 180 days, ended or still running.",
          "Each shows the paid units a day before and during, the extra sales less sales bought early, what other products of the same category lost, what it gave away and a verdict: paid for itself, gave away more than it brought in, no real lift, or too little sold to tell.",
        ],
      },
      {
        title: "See what a new scheme may do",
        steps: [
          "An administrator switches on Promotion planning under Company → Smart checks.",
          "While writing a scheme (New scheme, or editing one), pick its products and period; Expected effect below the form fills in after a moment. Click Show.",
          "Each product and sales channel shows the paid units a day now, the lift and what it was learnt from, the expected and extra units and the extra value; below are what it would give away, the extra value less that, and any other scheme on the same products at the same time.",
        ],
      },
      {
        title: "Bring a customer up to its rebate target",
        steps: [
          "An administrator switches on Scheme advice under Company → Smart checks.",
          "On the Trade schemes tab, below Rebates earned, click Show beside Scheme advice: customers whose pace ends just short of their next target, those with the most to sell first.",
          "Each shows what reaching the target would sell and cost in rebate, and up to three running schemes that would give the customer a reason to order more: the orders it takes, what the scheme would cost, and whether the customer is on it already.",
          "To use one, tell the customer about it, or edit the scheme and tick the customer. A small gap may only need a reminder.",
        ],
        who: "People who may approve sales",
      },
      {
        title: "Give a period rebate and settle it",
        steps: [
          "New scheme → Period rebate: set From and To (both needed), whether targets go by quantity or value, the products (none = all), and each target with its rebate %.",
          "Under Rebates earned (finance), each customer shows what it reached, the next target, the rebate earned so far and what is accrued.",
          "After each month ends, choose the month and click Accrue month: the rebate earned since the last accrual is booked (Dr 4120 Sales rebates, Cr 2550 Customer rebates accrued).",
          "Once the period is over, click Settle on a customer: credit notes go against the period's invoices, newest first, with their VAT, and the accrual is released.",
        ],
        who: "Finance",
      },
    ],
    rules: [
      "Quotation lines take the customer's own price, else their price list's (the quantity break the quantity reaches), else the catalogue price.",
      "A rate typed on the line always stays.",
      "Discount bands never go under the margin floor. A line whose cost isn't known, a service below its price, prices saved by the person who switched the bands on, and a quotation whose prices a person refused still wait for an approver. Someone with several roles has the widest of their bands.",
      "With no price lists, every customer gets the catalogue price.",
      "Trade schemes are put on quotations and sales orders entered by hand when they are saved: free goods as their own lines at no price (marked Free: scheme …), a slab discount on each covered line that has no discount typed. Saving again works them out again; a discount you type takes the line off the scheme. Several slab schemes on one line: the best one applies. Free goods aren't judged against the margin floor.",
      "At the till the same schemes apply when the sale is made: free goods are added at the end of the sale at no price, and a slab discount goes on lines the cashier didn't discount; neither needs a supervisor. What the schemes gave in a period (orders, customers, free goods, discount given) is under What the schemes gave, below the schemes.",
      "Scheme effect: for each trade scheme with products whose period touched the last 180 days. Scheme products are the slab products, or the product to buy for free goods; only its customers when it has a list; paid lines of sales orders and counter sales that are not drafts or cancelled, in base units. Before: the days just before it began, as many as it ran (28 to 90). Extra units = (during − before a day) × its days, less any dip below the before figure in the 14 days after it ended. Taken from others: the drop a day of the other products in the same categories, at their price before. Given away: the discount on its lines and its free goods at the price paid during; period rebates are settled by credit note and not counted. Value is net of tax, in the scheme's currency (else the one most of its lines are in). Season, stock or price changes at the same time are not taken out.",
      "Promotion planning: a day now = the paid units a day in the 8 weeks before the scheme starts (or before today, when it starts later), for its customers, per sales channel. The lift is the middle of what past schemes of the last 180 days really did, as Scheme effect measures them: first that channel's schemes on the same product, then all channels'; then the same category; then the same kind. A fall counts as no lift; with no past scheme the lift isn't predicted. No end date: 30 days are assumed. A slab discount gives away between its first and its top slab's %; free goods at the rate the last 8 weeks' lines would have earned them, at the free product's price; a period rebate isn't known ahead. It saves nothing.",
      "A line in another unit (a CARTON of 24) takes the list's carton price at the cartons' quantity break; with no carton price, the base price at the break its 24 pieces reach × 24. A customer's own price is per base unit (× 24 for a carton).",
    ],
    related: [
      { route: "/quotations", label: "Quotations" },
      { route: "/customer-management", label: "Customers" },
    ],
  },
  {
    id: "credit-limit",
    route: "/credit-limit",
    module: "Sales",
    title: "Credit Limit",
    summary: "Check a customer's credit before you sell: their limit, what they owe and what is still available, with a history of credit actions.",
    who: [
      { role: "Sales Manager and finance", can: "Check credit and see the history (INVOICE:VIEW or SALES:APPROVE)." },
      { role: "Sales Executive", can: "Doesn't see this page: an order only says whether it fits the customer's credit." },
      { role: "With SALES:EXPORT as well", can: "Export the credit history." },
    ],
    tasks: [
      { title: "Check a customer's credit for an order", steps: ["Choose the customer.", "Choose Check Credit and enter the order amount.", "Run Credit Check: it says whether the credit is sufficient and how much is available."] },
      { title: "See what is available", steps: ["Choose the customer and Get Available."] },
      { title: "Export the history", steps: ["Click Export history.", "Choose the date range and format, and download."] },
    ],
    fields: [
      { name: "Credit Limit", meaning: "Set on the customer. Empty means no limit. Every amount on this page is in the customer's own currency." },
      { name: "Outstanding", meaning: "What the customer owes on unpaid invoices." },
      { name: "Available", meaning: "Credit limit minus outstanding, orders not invoiced yet and post-dated cheques that haven't cleared, plus money received and not used yet." },
    ],
    rules: [
      "An order over the available credit is put on Credit hold in Sales Orders until a Sales Manager releases it.",
      "Available is the same figure the order form and the credit hold use. A draft on Credit hold doesn't count until it is released, unless it has a proforma. If finance can't be reached, every order not marked paid counts, so more orders are held.",
      "Outstanding follows the invoices and payments; Add / Clear Outstanding are manual corrections.",
    ],
    related: [
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/customer-management", label: "Customers", why: "Where the limit is set." },
    ],
    flows: ["order-to-cash"],
  },
  {
    id: "return-requests",
    route: "/return-requests",
    module: "Sales",
    title: "Return Requests",
    summary: "Goods a customer sends back after delivery. Approve the return, then refund the customer or exchange the items.",
    who: SALES_WHO,
    tasks: [
      {
        title: "Record a return",
        steps: [
          "Click Add.",
          "Choose the sales order (only delivered or invoiced orders) and the item, and enter the return quantity.",
          "Choose the reason and the resolution: Refund the customer, or Exchange (send the same items again).",
          "Leave Refund Amount blank to use the value of the returned items.",
          "Save. The return is Pending.",
        ],
      },
      { title: "Approve or reject it", steps: ["Change the status in the row to Approved or Rejected."] },
      {
        title: "Take the goods in when the customer hasn't paid yet",
        steps: [
          "When all the goods of an approved return are back, click Goods received in its row.",
          "Confirm. Finance raises a credit note on the order's invoice, the goods go back into stock (not when damaged) and the return is Completed.",
          "If the customer has already paid, it is refused: use Refund instead, as money has to go back.",
        ],
      },
      {
        title: "Let ordinary returns be approved by rule",
        steps: [
          "Click Rules, then Return auto-approve. Choose Try, enter the Largest return, the most days since the goods were sent and the most other returns a customer may have made, tick the reasons, and Save.",
          "Look at the list for a while: it shows which returns the rule would have approved, and why others are left to a person.",
          "When you agree with it, choose On and Save. Look at the ones picked under To look at.",
        ],
        who: "Sales Manager",
      },
      {
        title: "Refund the customer",
        steps: [
          "On an approved refund return click Refund.",
          "Enter the refund date, payment method and the account it is paid from.",
          "When the refund is Processed, finance raises a credit note on the invoice: what the customer had paid is paid back; anything still owed is simply reduced.",
        ],
      },
      { title: "Complete an exchange", steps: ["Set an approved exchange to Completed: the same items go out again from the order's warehouse and the returned ones come back into stock (not when damaged)."] },
    ],
    fields: [
      { name: "Reason", meaning: "Damaged product, wrong item, customer changed mind, late delivery or other." },
      { name: "Resolution", meaning: "Refund or exchange. An exchange has no refund." },
    ],
    statuses: [
      { name: "Pending", meaning: "New; waiting for a decision." },
      { name: "Approved", meaning: "Accepted: when the goods are back click Goods received, refund it, or complete the exchange." },
      { name: "Approved by rule", meaning: "Return auto-approve approved it as it was saved; nobody looked at it first." },
      { name: "Rejected", meaning: "Not accepted." },
      { name: "Completed", meaning: "Done. Set automatically once the goods are received or the refund is processed." },
    ],
    rules: [
      "Only goods that were delivered can come back.",
      "One refund per return.",
      "Return auto-approve leaves to a person an exchange, a return with the reason Other or one you didn't tick, one above the largest or sent out too long ago (goods sent in parts count from the first part), a customer with too many other returns in 12 months, goods that aren't invoiced yet, and a return entered with its refund.",
      "Return auto-approve never moves goods or pays money back. It uses the right of whoever last switched it, and switches itself off if that person may no longer approve.",
      "Completed and rejected returns can't be edited; only open or rejected returns without a processed refund can be deleted.",
    ],
    related: [
      { route: "/refunds", label: "Refunds" },
      { route: "/sales-orders", label: "Sales Orders" },
    ],
    flows: ["sales-returns"],
  },
  {
    id: "refunds",
    route: "/refunds",
    module: "Sales",
    title: "Refunds",
    summary: "Money given back for approved returns. Mark each refund Processed once it is paid, or Failed if it didn't go through.",
    who: SALES_WHO,
    tasks: [
      { title: "Add a refund", steps: ["Click Add.", "Choose the return request (only approved ones not yet refunded).", "Enter the amount, refund date and payment method.", "Save. It is Pending."] },
      { title: "Mark it paid", steps: ["Change the status to Processed. The return becomes Completed and finance raises the credit note."] },
    ],
    statuses: [
      { name: "Pending", meaning: "Recorded, not paid yet." },
      { name: "Processed", meaning: "Paid back (or set off against what the customer owes)." },
      { name: "Failed", meaning: "The payment didn't go through." },
    ],
    rules: ["A return can have only one refund."],
    related: [{ route: "/return-requests", label: "Return Requests" }],
    flows: ["sales-returns"],
  },
  {
    id: "service-schedules",
    route: "/service-schedules",
    module: "Sales",
    title: "Service Schedules",
    summary: "Book service visits for sold orders: who goes, when, and how far the job has got.",
    who: SALES_WHO,
    tasks: [
      {
        title: "Book a visit",
        steps: ["Click Add.", "Choose the service order and the customer.", "Choose the assigned employee, the scheduled date and the start and end times.", "Add remarks and save."],
      },
      { title: "Update the job", steps: ["Click Set status and choose the new status."] },
      { title: "Book a similar visit", steps: ["Click Copy to create on an existing schedule and change what differs."] },
    ],
    statuses: [
      { name: "Pending / Assigned / Accepted", meaning: "Booked; the employee has been given or has taken the job." },
      { name: "In progress", meaning: "The visit is under way." },
      { name: "Completed", meaning: "Done." },
      { name: "Cancelled", meaning: "Not going ahead." },
    ],
    related: [
      { route: "/service-schedule-notify", label: "Service Reminders" },
      { route: "/sales-orders", label: "Sales Orders" },
    ],
  },
  {
    id: "service-schedule-notify",
    route: "/service-schedule-notify",
    module: "Sales",
    title: "Service Reminders",
    summary: "Service visits with a notice to the assigned employee, so nobody forgets the job.",
    who: SALES_WHO,
    tasks: [
      { title: "Add a reminder", steps: ["Click Add.", "Choose the sales order, the customer and the assigned employee.", "Set the scheduled date and remarks, and save: the employee is notified."] },
      { title: "Change who goes", steps: ["Edit the schedule and choose another employee."] },
    ],
    related: [{ route: "/service-schedules", label: "Service Schedules" }],
  },
  {
    id: "sales-persons",
    route: "/sales-persons",
    module: "Sales",
    title: "Sales Persons",
    summary: "The people who sell. Each sales person is a user with a region; orders, targets and commission are recorded against them.",
    who: SALES_WHO,
    tasks: [
      { title: "Add a sales person", steps: ["Click Add.", "Select the user and the region.", "Save."] },
      { title: "Stop using a sales person", steps: ["Change their status to Inactive; they stay on the orders they already have."] },
    ],
    statuses: [
      { name: "Active", meaning: "Selling now." },
      { name: "Inactive", meaning: "No longer selling; kept for history." },
    ],
    rules: ["The same user can't be added twice."],
    related: [
      { route: "/sales-targets", label: "Sales Targets" },
      { route: "/quotations", label: "Quotations" },
    ],
  },
  {
    id: "sales-channels",
    route: "/sales-channels",
    module: "Sales",
    title: "Sales Channels",
    summary: "The ways you sell (direct, online and so on). Choose the channel on each order to see which ones bring the sales.",
    who: SALES_WHO,
    tasks: [{ title: "Add a channel", steps: ["Click Add.", "Enter the channel name, choose the channel type and add contact info.", "Save."] }],
    related: [{ route: "/sales-orders", label: "Sales Orders" }],
  },
  {
    id: "sales-targets",
    route: "/sales-targets",
    module: "Sales",
    title: "Sales Targets",
    summary: "Targets for each sales person by month or period, with the amount achieved and how far along they are.",
    who: SALES_WHO,
    tasks: [
      {
        title: "Set a target",
        steps: ["Click Add.", "Choose the sales person and target type.", "Enter the target amount, year and month (or a date range).", "Save."],
      },
      { title: "Update progress", steps: ["Edit the target and enter the achieved amount: the status follows the amounts.", "Or click Mark achieved when it is reached."] },
      {
        title: "Set targets from recent sales",
        steps: ["Open Suggested targets under the month-end forecast (an administrator switches it on in Company → Smart checks).", "Pick the month.", "Compare each person's suggestion, likely range and past targets met with any target already set.", "Click Use to save a suggestion as the person's revenue target, or type your own with Add."],
      },
    ],
    fields: [{ name: "Achievement %", meaning: "Achieved amount ÷ target amount." }],
    statuses: [
      { name: "Not started", meaning: "Nothing achieved yet." },
      { name: "On track / Ongoing", meaning: "Some achieved, below the target." },
      { name: "Completed", meaning: "Target reached." },
      { name: "Exceeded", meaning: "More than the target." },
      { name: "Missed", meaning: "The period ended below the target." },
    ],
    rules: [
      "Revenue targets also show in the CRM's Sales Forecast, Sales Team Performance and Results by Team, beside what is won and expected. Link the sales person to a login in Sales Persons, or their target doesn't count there.",
      "In those reports a target counts for its year and month.",
      "Suggested targets: the average of the person's last 3 full months × how that month usually sells against them, from up to 24 months of the company's sales (not with under 12 months). Too little to go by with sales in fewer than 3 of the last 6 months. A set target over 1.25× the suggestion is a stretch, under 0.8× low. Seen by people who may see sales reports; Use needs the right to add sales records.",
    ],
    related: [
      { route: "/sales-persons", label: "Sales Persons" },
      { route: "/reports/sales-forecast", label: "Sales Forecast", why: "The targets beside the pipeline." },
    ],
  },
];
