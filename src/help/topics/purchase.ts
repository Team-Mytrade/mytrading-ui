import type { HelpRole, HelpTopic } from "../types";

// Who can do what on the Purchase pages (purchase-service SecurityConfig): PURCHASE:APPROVE approves requisitions and
// orders, posts landed costs and customs entries, and cancels or closes orders short; PURCHASE:ADMIN changes the approval
// limits and customs settings; deleting needs PURCHASE:DELETE. The demo Purchase Manager has all of them.
const PURCHASE_WHO: HelpRole[] = [
  {
    role: "Purchase Manager",
    can: "Everything, including approving requisitions and purchase orders, posting landed costs and customs entries, cancelling or closing orders short, deleting, exporting, and the approval limits and customs settings.",
  },
  {
    role: "Purchase Executive",
    can: "Raise requisitions, RFQs, purchase orders, shipments, goods receipts, returns, customs entries and landed costs. Not approve, post, cancel orders, delete or export.",
  },
];

// Purchase: from the need to the goods in stock, with imports and costs (menu: Purchase).
export const PURCHASE_TOPICS: HelpTopic[] = [
  {
    id: "purchase-requisitions",
    route: "/purchase-service/requisitions",
    module: "Purchase",
    title: "Purchase Requisitions",
    summary: "A request to buy: what is needed, how many and by when. It is submitted, approved, and then becomes a purchase order or an RFQ.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Ask for goods",
        steps: [
          "Click Add Purchase Requisition.",
          "Choose the Required By Date (today or later).",
          "Leave Requester as Myself, or find the employee it is for by name or code.",
          "Add the products and quantities (each product once) and any remarks.",
          "Save. It is a Draft and can still be edited or deleted.",
        ],
      },
      {
        title: "Write or say what you need",
        steps: [
          "Switch on Requisition from a note under Company → Smart checks (a company administrator does this).",
          "On a new or draft requisition, open Items and type, paste or dictate what is needed, such as 20 bags cement and 5 rolls red cable 10 mm for site B by Sunday. Click Read the note.",
          "You can also paste a chat message, or rows copied from Excel. Prices, times and row numbers are not taken as quantities. If it isn't clear how many are needed, the quantity stays empty for you to fill in.",
          "A photo of a handwritten list, a PDF or a long email? Click From a photo or a long email (AI), add the photo or paste the email, and click Copy into the note. AI copies the items as written into the box, one a line, and the note is read at once; it never chooses the products. Figures not in the email are named for you to check. This needs AI features on, and each copy is one AI use.",
          "Check the lines. Clear ones are ticked. For the others choose the product, or enter the quantity or unit, and tick them. Asked for before marks products your company bought or asked for in the last 12 months; they are listed first.",
          "The date fills in Required By Date if it is empty; before Thursday means Wednesday. The place goes to Remarks.",
          "Something not in the catalogue? Put the words in Remarks, so that the approver sees them.",
          "Click Add to the requisition, check the lines once more and save. Reading a note never saves or submits anything.",
        ],
      },
      { title: "Submit it", steps: ["Click Submit on the draft. It is now Pending Approval."] },
      { title: "Approve or reject it", steps: ["Click Approve and confirm, or Reject with a reason (shown on the requisition)."], who: "Purchase Manager" },
      {
        title: "Approve small requisitions by rule",
        steps: [
          "Click Approve small requisitions above the list. Off: every requisition waits for an approver. Try: the list shows which ones the rule would have approved. On: they are approved as they are submitted.",
          "Set the largest requisition, the most one department may ask for in a month (the same for every department), and how many a day.",
          "The rule approves only products bought in the last 12 months, for a requester who has a department on their employee record. It uses the last price or the requester's estimate, whichever is higher.",
          "The same person asking for the same product again within 7 days waits for an approver. So does a product rejected for them in the last 30 days.",
          "Anything else waits for an approver, and the requester is told why. Requisitions the rule approved are marked Approved by the rule, and their purchase orders always wait for a person.",
          "Look at the ones under To look at: the first, and then one in so many. Someone else looks at your own.",
        ],
        who: "Purchase Manager",
      },
      { title: "Order the goods", steps: ["On an approved requisition click Create Purchase Order: a new order opens with its items.", "Or, to compare vendors first, start a Request for Quotation from the requisition."] },
    ],
    statuses: [
      { name: "Draft", meaning: "Being prepared; can be edited, deleted or cancelled." },
      { name: "Pending Approval", meaning: "Submitted; waiting for a Purchase Manager. Can still be cancelled." },
      { name: "Approved", meaning: "Can be ordered." },
      { name: "Partially ordered / Ordered", meaning: "Purchase orders have been raised for some or all of it." },
      { name: "Rejected", meaning: "Not approved; the reason shows on the requisition." },
      { name: "Cancelled / Closed", meaning: "No longer needed, or finished." },
    ],
    rules: ["The required-by date can't be in the past.", "A product is asked for in its own units, such as CARTON or ROLL. Quantities are whole numbers: for 2.5 KILOGRAM ask for 2500 GRAM if the product has that unit.", "Only drafts can be edited or deleted (deleting: Purchase Manager)."],
    related: [
      { route: "/purchase-service/orders", label: "Purchase Orders" },
      { route: "/purchase-service/rfqs", label: "Requests for Quotation" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "purchase-rfqs",
    route: "/purchase-service/rfqs",
    module: "Purchase",
    title: "Requests for Quotation",
    summary: "Ask several vendors for prices, compare their quotes item by item, and award each item to the best vendor: purchase orders are raised for you.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Ask vendors for prices",
        steps: [
          "Click New request; choose a requisition to start from (optional).",
          "Add the products and quantities, the reply-by date and notes to the vendors.",
          "Choose the vendors to ask, and save.",
          "With the smart check Vendor suggestion on, Vendors you could ask lists who sold you these products, then who sold you similar ones (same category), better scorecards first, with the last price; Add ticks one.",
          "Print it or click Email to vendor (the PDF is attached); or Mark as sent if you sent it another way.",
        ],
      },
      { title: "Enter a vendor's quote", steps: ["Click Enter quote for the vendor.", "Enter the unit price and lead time for each item they quoted; leave the price empty for items they did not quote.", "Or tick Vendor declined. Click Save quote. A quote past its valid-until date shows Expired."] },
      {
        title: "Prepare to negotiate",
        steps: [
          "Switch on Negotiation brief under Company → Smart checks (a company administrator does this).",
          "Open the request and click Show beside Negotiation brief, above the vendor scorecards.",
          "Each item shows the last, lowest and typical price paid in the last 12 months, how much was bought, a Target price and a Walk away above price. Notes say when prices rose or fell, when this order is much bigger than usual, or when only one vendor ever supplied it.",
          "As quotes come in, the best one is put against the target. Below the table is what you bought from each invited vendor in the last 12 months.",
          "It comes from your own purchase orders of the last 24 months, in your currency; no market index is connected. It changes nothing.",
        ],
      },
      {
        title: "See what each quote would cost in your store",
        steps: [
          "Switch on Expected landed cost under Company → Smart checks (a company administrator does this).",
          "Open a request with quotes and click Show beside Expected cost in your store, above the Comparison. It appears when a vendor quotes in another currency or has shipped to you before.",
          "Each quote is shown with freight, insurance, customs duty and clearing added. The mode and Incoterm come from the vendor's last shipment, the charges from your earlier shipments, and the duty from your duty rates.",
          "For a vendor who never shipped to you, choose the Mode and Incoterm. If you have a freight quote, type it: it is for everything that vendor quoted.",
          "Cheapest in your store marks the best quote for each item. When the lowest price isn't the cheapest, it says how much more it would cost. A quote whose freight isn't known is shown but not compared.",
          "Pick the cheapest in your store ticks them in the Comparison; you still award them yourself. For example, a cable at AED 36.73 from abroad may cost AED 42.63 in your store, more than one bought here at AED 38.",
          "It is an estimate, and what you choose or type is not saved.",
        ],
      },
      {
        title: "Award and order",
        steps: [
          "Open the request: the Comparison shows every quote, with the best marked.",
          "Click Pick the best prices, or choose the vendor for each item yourself.",
          "To say why, click Write with AI under Explain the choice: a few sentences on price, lead time and terms, and what the choice costs against the cheapest quotes. Add what else decided it if you like. Correct the text and copy it: it is not saved. AI features must be on for your company.",
          "Click Award and raise purchase orders: one order per vendor, waiting for approval. The RFQ closes.",
        ],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Being prepared." },
      { name: "Waiting for quotes", meaning: "Sent to the vendors; enter their quotes as they come." },
      { name: "Awarded", meaning: "Purchase orders raised from it." },
      { name: "Cancelled", meaning: "Closed without an award." },
    ],
    related: [
      { route: "/purchase-service/requisitions", label: "Purchase Requisitions" },
      { route: "/purchase-service/orders", label: "Purchase Orders" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "purchase-rate-contracts",
    route: "/purchase-service/rate-contracts",
    module: "Purchase",
    title: "Rate Contracts",
    summary: "Prices agreed with a vendor for a time, for up to a quantity of each product. A contract is approved once; orders are then placed on it at its prices.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Prepare a contract",
        steps: [
          "Click New contract and choose the vendor. Check the currency, and enter the first and last day.",
          "Add each product with its unit, the most to order and the agreed price for that unit, without tax.",
          "If the vendor agreed to a total as well, enter the most to order in all. Left empty, it is what the products come to.",
          "Save. The contract waits for its approval, and can be changed or deleted until then.",
        ],
      },
      {
        title: "Read a vendor's contract",
        steps: [
          "Click Read a contract and upload the vendor's contract or price agreement (PDF or photo), or paste its text. Claude, Anthropic's AI, reads it; your company must have AI turned on.",
          "It shows the vendor, dates, currency, payment terms, the notice the contract asks and its penalties, with each product matched to one you bought before and the price you last paid beside it. Prices above what you last paid, products not found, a contract number already entered and dates already past are pointed out.",
          "Click Fill the contract form. Nothing is saved yet: choose any vendor or product not found, check each price against the contract, and save as usual. Penalties, notice and renewal are added to the notes.",
          "The days' notice is kept with the contract. Purchasing is reminded 30 days before its last day (earlier when the notice is long), and again 7 days before or on the notice day. No reminder comes when a newer contract with the vendor carries on from it. Change the notice from the contract's page.",
        ],
      },
      {
        title: "Approve or end it",
        steps: [
          "Open the contract and click Approve. The purchase approval limits apply to its whole value: above them someone else, or two people, must approve it.",
          "To stop it before its last day, click End contract and say why. Orders already placed stay as they are.",
          "An approved contract can't be changed. To agree new prices, click Copy, change the copy, and end the old one.",
        ],
        who: "Purchase Manager",
      },
      {
        title: "Order on it",
        steps: [
          "Open an active contract and click Order on it.",
          "Enter how many you want of each product; the Left column shows what the contract still allows. Prices come from the contract, and tax is added from each product.",
          "Click Place the order. It becomes a purchase order, listed under Orders on this contract, and waits for approval.",
        ],
      },
      {
        title: "Approve orders with their contract",
        steps: [
          "Click Approve with contract above the list. Off: every order waits for an approver. Try: the list shows which orders the rule would have approved. On: they are approved as they are placed.",
          "Set the largest order, and how many a day.",
          "The rule approves an order only when it is within the contract's dates and prices, all the contract's orders together stay within its quantities and value, and the total is under the approval limits.",
          "Anything else waits for an approver, and the list says why. Orders the rule approved are marked Approved by the rule.",
          "Look at the ones under To look at: the first, and then one in so many.",
        ],
        who: "Purchase Manager",
      },
    ],
    statuses: [
      { name: "Waiting for approval / 1 of 2 approved", meaning: "Can still be changed or deleted; no orders yet." },
      { name: "Not started", meaning: "Approved; its first day is still to come." },
      { name: "Active", meaning: "Orders can be placed on it." },
      { name: "Expired", meaning: "Its last day has passed." },
      { name: "Ended", meaning: "Stopped before its last day; the reason shows on it." },
    ],
    rules: [
      "A cancelled or rejected order gives its quantity back to the contract. An order closed short doesn't.",
      "An order for more than the contract has left can be placed, but an approver always decides about it.",
      "An order moved to another vendor or currency no longer counts on the contract.",
    ],
    related: [
      { route: "/purchase-service/orders", label: "Purchase Orders" },
      { route: "/purchase-service/rfqs", label: "Requests for Quotation", why: "To find the best price first." },
      { route: "/purchase-service/approval-limits", label: "Approval Limits" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "purchase-orders",
    route: "/purchase-service/orders",
    module: "Purchase",
    title: "Purchase Orders",
    summary: "Orders to vendors. A purchase order is approved by a Purchase Manager (by amount, under the approval limits), sent to the vendor, and received through goods receipts.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Raise an order",
        steps: [
          "Orders start from an approved requisition: click Create Purchase Order on it and the order form opens with its items. (Awarding an RFQ, ordering on a rate contract and Reorder Suggestions also raise orders.)",
          "Choose the vendor; check the order date, expected delivery date, currency, payment terms and shipping address.",
          "Check the products, quantities and prices; tax is added from each product.",
          "Save. The order waits for approval.",
        ],
      },
      {
        title: "Approve it",
        steps: [
          "Click Approve (or Reject) in the Approval column, check the order and total, and confirm.",
          "Over the second-approval limit, a second person must approve too: until then it shows 1 of 2 approved.",
        ],
        who: "Purchase Manager",
      },
      {
        title: "Approve orders with their requisition",
        steps: [
          "Click Approve with requisition above the list. Off: every order waits for an approver. Try: the list shows which orders the rule would have approved. On: they are approved as they are saved.",
          "Set the largest order, how many a day, and how far a price may be from the last one (5% unless you change it).",
          "The rule approves an order only when its products are on the approved requisition, all the requisition's orders together stay within its quantities, the prices are close to the last ones a person approved, and the total is under the approval limits.",
          "Anything else waits for an approver as before, and the list says why. Orders the rule approved are marked Approved by the rule.",
          "Look at the ones under To look at: the first, and then one in so many.",
        ],
        who: "Purchase Manager",
      },
      { title: "Send it to the vendor", steps: ["Print purchase order, or email it, from the row's document actions. An unapproved order prints marked NOT APPROVED."] },
      {
        title: "Take the vendor's confirmation onto the order with AI",
        steps: [
          "Click Read vendor confirmation. Paste the vendor's order confirmation or shipping notice (an email is fine) or drop its PDF or photo, then click Read it. Each reading is one AI use.",
          "The order is found from the PO number on it, else the vendor's open order with its products; choose it if not.",
          "Each line shows what you ordered and asked for beside what the vendor says, with what to look at: later than you asked or promised, a different price, lines left out or added, the last shipment with goods still missing.",
          "Tick what to take: a new promised date, a lower quantity (never below what was received or is on its way; its discount and tax go down with it), and the vendor's acceptance or refusal. Click Take onto the order.",
          "A quantity is never raised here, and a price never changes: raise a new order for more, and take a different price up with the vendor.",
        ],
      },
      {
        title: "Stop an order",
        steps: [
          "Nothing received yet: Cancel purchase order. Its requisition can be ordered again.",
          "Part received: Close purchase order short. What wasn't received won't be; what was received stays billable.",
        ],
        who: "Purchase Manager",
      },
      {
        title: "See what the goods will cost in your store",
        steps: [
          "An administrator switches on Expected landed cost under Company → Smart checks. Open an order for imported goods: the line Expected landed cost shows the total and how far it is above the vendor's price; click Show for the rest.",
          "The mode and Incoterm are those of the order's shipment, or of the vendor's last one; change them if this order goes another way. What the Incoterm puts in the vendor's price isn't added again.",
          "Freight, insurance and clearing come from what is already recorded, else from your own earlier shipments; click Show the shipments to see which. With fewer than three to go by, nothing is filled in: type the amount, or click Use to take the earlier percentage.",
          "Type a freight quote over the amount to see the cost with it, in your currency or the order's. Nothing typed here is saved, and no stock value, account, order or price changes.",
        ],
      },
      {
        title: "Look at where the money went",
        steps: [
          "An administrator switches on Spend analysis under Company → Smart checks; the Spend analysis button then shows above the list, with how many things it found.",
          "Orders that look split: one buyer's orders to one vendor within a week, each under an approval limit and together over it.",
          "Same item, prices far apart: an item bought from several vendors, and what buying it all at the best price would have saved. Bought off a rate contract: lines priced above an approved contract that covered the item.",
          "Click an order number to open the order.",
        ],
        who: "Purchase Manager",
      },
    ],
    statuses: [
      { name: "Pending / 1 of 2 approved", meaning: "Waiting for approval; the only time the order can be edited." },
      { name: "Approved", meaning: "Can be sent and received." },
      { name: "Rejected", meaning: "Not approved." },
      { name: "Partially received / Received", meaning: "Some or all of the goods have come in." },
      { name: "Cancelled / Closed", meaning: "Stopped, or closed short." },
    ],
    rules: [
      "Approval is decided only while the order is a draft; changing the order starts the approvals over.",
      "Above the own-approval limit, the buyer who raised an order can't approve it.",
      "A line can be ordered in any of the product's units (Products → Units), e.g. CARTON: its quantity and price are per carton, and the product's usual buying unit is chosen first. Changing the unit changes the price to match (a piece price × 24 for a carton of 24).",
    ],
    related: [
      { route: "/purchase-service/goods-receipt-notes", label: "Goods Receipts (GRN)" },
      { route: "/purchase-service/approval-limits", label: "Approval Limits" },
      { route: "/purchase-service/shipments", label: "Inbound Shipments", why: "For imports." },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "purchase-reorder",
    route: "/purchase-service/reorder",
    module: "Purchase",
    title: "Reorder Suggestions",
    summary: "What to buy now, worked out from what each product really sold, how long vendors really take, and what is already on order. Chosen lines become draft purchase orders.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Order what is running low",
        steps: [
          "Set the chance of not running out and the lead time to use when it is unknown.",
          "Open a row to see how its numbers were reached.",
          "Tick the products to order and check the vendor, quantity and unit price of each.",
          "Click Raise draft purchase orders: one per vendor and currency, waiting for approval as usual.",
        ],
      },
      {
        title: "Have several drafts prepared from one request",
        steps: [
          "Under Do it for me, write what you want bought, for example: Order the urgent items from Gulf Steel, and ask Delta and Noor for quotes on the rest.",
          "Click Prepare. Only your words go to the AI; the vendors, quantities and prices are looked up in your own data.",
          "Read the notes in each step: a vendor or product that was not clear, or items left out, is said there. Write it more exactly and prepare again if needed.",
          "Untick what you do not want, correct quantities and prices, and set a date if you need one.",
          "Click Create in each step you want. Purchase orders are drafts that wait for approval; a request for quotation is not sent until you email the vendors from it.",
        ],
      },
      {
        title: "Compare vendors and pin one",
        steps: [
          "Open a row: Vendors compared lists every vendor the product was bought from, with its last price, real lead time, on-time and filled shares.",
          "Click Use on a vendor to put it and its last price on the line for this order only.",
          "To always buy from one vendor, click Set preference, choose the preferred vendor and save. Add a minimum order or a multiple (both in the base unit) when the vendor needs them.",
          "Remove preference lets the suggestions choose again.",
        ],
      },
      {
        title: "Review reorder levels per warehouse",
        steps: [
          "Switch on Reorder levels to review under Company → Smart checks.",
          "On Reorder Suggestions, under the settings, click Show beside Reorder levels to review: each product in each warehouse where the level is not set, too low or too high, with the proposed level, maximum and safety stock.",
          "The proposal follows the Chance of not running out and Order enough for chosen above; change them and it is worked out again.",
          "Click Use to set the proposed level on that warehouse's stock (it needs the right to change inventory). Nothing changes until you do.",
        ],
      },
      {
        title: "Let the reorder agent do it",
        steps: [
          "Open Reorder agent above the table. Choose Suggest only (it tells the buyers what to order) or Raise drafts (it raises the draft purchase orders).",
          "Tick the days it runs (none = every day) and the hour it starts from, company time. Add also products to order soon if you want them too.",
          "Set the limits if you need them: the least an order to one vendor may come to, the most a run may raise and the most orders a run.",
          "Click Save agent settings. Click Run now to try it at once: while it is off, Run now only suggests.",
          "Open a run under Last runs to see each product: raised (with its order), would raise, or held and why.",
          "To keep a product away from the agent, open its row, click Set preference and tick Leave it out of the reorder agent.",
        ],
      },
      {
        title: "Approve the agent's orders and send them",
        steps: [
          "The agent's drafts reach the approvers like any order: in the bell, and on WhatsApp with Approve and Reject buttons for those who linked their number. The message says Raised by the reorder agent.",
          "To have approved orders go to the vendor by themselves, tick Email each order to its vendor once it is approved in the agent's settings.",
          "Once an order is fully approved it is emailed to the vendor's contact address with its lines and marked sent. The buyers get a bell item either way; without an address it tells them to send the order themselves.",
          "Last 7 days in the agent's panel counts its orders raised, approved, rejected and waiting. On Mondays the morning summary carries the same line.",
        ],
      },
      {
        title: "Let a rule approve the agent's ordinary orders",
        steps: [
          "Set the preferred vendor of each product it may order on its own: open its row and click Set preference. Without one, its order waits for an approver.",
          "In the agent's panel click Approve its orders by rule. Choose Try first: nothing is approved, and the list shows which orders would have been.",
          "Enter the largest order, the most the rule may approve in a month, how far a price may be from the last one, and how many orders a day.",
          "When the list looks right, choose On and Save. Orders that fit are approved as the agent raises them and are marked Approved by the rule; the others wait for an approver and the run says why.",
          "Look at the orders under To look at (the first one, then one in every so many) and click Looked at.",
        ],
      },
    ],
    fields: [
      { name: "Reorder point", meaning: "Demand over the lead time + safety stock, or the product's reorder level when one is set." },
      { name: "Stock position", meaning: "Available + on order + in draft orders." },
      { name: "Suggested quantity", meaning: "Brings the stock up to the reorder point plus some days of sales, then up to the preference's minimum and multiple." },
      { name: "Lead time (vendor)", meaning: "Average days from order (or from when it went to the vendor) to the first goods, over its orders of the product in the last year, else all its orders." },
      { name: "On time", meaning: "Share of its orders whose first goods came by the expected delivery date. Only orders with a date that got goods or are past it count." },
      { name: "Filled", meaning: "Accepted ÷ ordered on its orders that got goods or are past their date." },
    ],
    rules: [
      "Products that sold nothing in the period get no suggestion.",
      "Figures are in the product's base unit (orders in cartons count their pieces). A product bought in cartons is suggested in whole cartons, rounded up, at the last price per carton; the unit list on the row switches to pieces.",
      "Which vendor: a preferred vendor always wins. Otherwise the cheapest (last price per base unit after discount) of those whose lead time lands before the product runs out; when none does, the fastest. Prices are compared in the currency of the last order only.",
      "Setting a preference needs the right to edit purchases.",
      "The reorder agent runs once a day at most, on its days from its hour. It takes the products to order now with the vendor, quantity and price the suggestions chose. Products without a vendor or price are held for you to order by hand.",
      "Lines go together per vendor and currency, the soonest to run out first. An order under the least value is held; so is whatever would take the run past its most value or most orders. Limits are in the company's currency at today's exchange rate.",
      "The agent's drafts say Raised by the reorder agent and wait for approval like any other order, unless the rule approves them. Each run leaves one bell item for the buyers, replaced by the next run's, and is written to the audit log.",
      "The rule approves an order of the agent only when every product goes to its preferred vendor, the vendor had an order before, each price is close to the last one a person approved in the last 12 months, and the order fits the rule's largest order, its amount for the month and the company's approval limits. A product on an order of the agent that an approver rejected waits for a person for 30 days.",
      "With both the rule and Email each order to its vendor once it is approved switched on, an order can reach the vendor without anyone having looked at it.",
      "Changing the agent's settings or the rule needs the right to approve purchases; Run now needs the right to raise them. The rule switches itself off when whoever switched it on loses that right.",
      "The agent's email has no PDF (the PDF is made in your browser); send the PDF from the order if the vendor needs it. Only the agent's own orders are emailed, never orders people raised.",
      "A product with a year of sales or more uses the Demand Forecast instead of the average: the demand over its lead time and cover is the forecast's for those very days, so a season such as Ramadan coming within the lead time is ordered for. The row says seasonal and names the season, with short when stock and orders won't last to its end. It also counts for a product that sold nothing lately but sells in a season.",
      "Each morning the buyers get one bell item per coming season (once a year) when it starts within a product's lead time plus 14 days and some products won't last to its end, the worst five named.",
    ],
    related: [
      { route: "/purchase-service/orders", label: "Purchase Orders" },
      { route: "/inventory", label: "Stock on Hand", why: "Set reorder levels." },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "purchase-shipments",
    route: "/purchase-service/shipments",
    module: "Purchase",
    title: "Inbound Shipments",
    summary: "Imported goods on their way: the containers, the purchase order lines they carry and the dates. When the shipment arrives, receive it in one go.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Record a shipment",
        steps: [
          "Click Book a shipment and choose the vendor: their approved orders with goods still to come are listed.",
          "Tick the order lines on the shipment and the quantities.",
          "Enter the mode, carrier, Incoterm, route, ETD and ETA, and the containers (number, type, seal).",
          "Save.",
        ],
      },
      {
        title: "Fill the shipment from its documents with AI",
        steps: [
          "On the shipment's form (new or Edit), click Fill from documents. Upload the bill of lading or waybill, commercial invoice, packing list or certificate of origin as a PDF or photo, or paste its text, then click Read it. Each reading is one AI use; one PDF can hold several documents.",
          "Click Read another document for the next file. The documents are compared with each other, with the form and with the vendor's approved orders.",
          "The vendor is found from the order numbers, else from the shipper's name; choose it if not.",
          "Look at the marks: documents that don't agree, a container number that can't be right, more goods than the order still has to come, a different price, goods on no order.",
          "What fills an empty box and agrees is ticked for you. Tick or untick the details, containers and goods, then click Take into the form.",
          "Look the form over and save it as usual: nothing is saved before that. If the documents show the goods have left, record Departed afterwards; the date is filled in.",
        ],
      },      { title: "Follow it", steps: ["Move the status on as it travels: Departed, Arrived, Cleared by customs (a step can be skipped; it never goes back). Overdue shows when the ETA has passed."] },
      { title: "Declare to customs", steps: ["Click Declare to customs to start the customs declaration for this shipment."] },
      {
        title: "Receive the goods",
        steps: ["Once it has arrived (or been cleared by customs), click Receive now.", "Choose the warehouse and enter what was received and rejected, with batch, expiry and serials where needed.", "One goods receipt is made per purchase order; the goods go into stock straight away."],
      },
      {
        title: "See what the goods will cost in your store",
        steps: [
          "An administrator switches on Expected landed cost under Company → Smart checks. Open the shipment: the line Expected landed cost shows the total and how far it is above the vendor's price; click Show for the rest.",
          "It uses the shipment's own mode and Incoterm, and what is already known: charges recorded on it, the cargo insurance taken, and its customs entry.",
          "Freight, insurance and clearing come from what is already recorded, else from your own earlier shipments; click Show the shipments to see which. With fewer than three to go by, nothing is filled in: type the amount, or click Use to take the earlier percentage.",
          "Type a freight quote over the amount to see the cost with it, in your currency or the order's. No stock value, account, order or price changes.",
        ],
      },
      {
        title: "Compare the expected cost with the real one",
        steps: [
          "Open Expected landed cost on the shipment, type the freight quote if you have one, and click Keep this estimate. It is kept with its date and your name; without keeping it, what you typed is gone when you leave.",
          "The kept quote is used until a bill is recorded, on the shipment and on its orders. Keep this one instead replaces it; Remove it takes it away.",
          "Post the freight, insurance, clearing and duty as landed costs as the bills come in. The card shows each beside what you expected, and what is still to come. Drafts don't count.",
          "Once the goods are received and every cost is in, it shows the difference in all and for one unit of each item. Example: 392 expected for a roll of cable, 405 really.",
          "The estimate can't be changed once a cost is posted or the goods are received. A cost you expected but never had, such as insurance, stays under Still to come.",
        ],
        who: "Whoever may change shipments",
      },
      { title: "Add its costs", steps: ["Use Add freight, duty… to put the shipment's charges on its goods as a landed cost."] },
    ],
    statuses: [
      { name: "Booked", meaning: "Planned; what it carries can still change." },
      { name: "In transit", meaning: "The shipment has left; what it carries can't change." },
      { name: "Arrived", meaning: "Ready to receive." },
      { name: "Customs cleared", meaning: "Released by customs; ready to receive." },
      { name: "Fully received", meaning: "Everything on it has been received." },
      { name: "Cancelled", meaning: "Not coming; a reason is asked. Only before anything is received." },
    ],
    rules: ["A container number's last digit is a check digit: a mistyped number is refused."],
    related: [
      { route: "/purchase-service/customs", label: "Customs" },
      { route: "/purchase-service/landed-costs", label: "Landed Costs" },
      { route: "/purchase-service/goods-receipt-notes", label: "Goods Receipts (GRN)" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "purchase-customs",
    route: "/purchase-service/customs",
    module: "Purchase",
    title: "Customs",
    summary: "Customs declarations for inbound shipments: the customs value, duty and import VAT of each product. Posting adds the duty to the goods' cost and bills the customs authority or clearing agent.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Set up customs (once)",
        steps: [
          "Add the customs authority or your clearing agent as a vendor first.",
          "On the HS tariff & settings tab, under Customs settings: the default duty % (GCC common tariff: 5% on most goods), import VAT % (UAE 5%, Saudi Arabia 15%) and who duty is paid to.",
          "Under Duty by HS code, add rates that differ from the default.",
        ],
        who: "Purchase Manager",
      },
      {
        title: "Declare a shipment",
        steps: [
          "Click New declaration: choose the shipment and enter the customs entry (bill of entry) no.",
          "Enter the customs exchange rate (blank = finance's rate) and freight + insurance to the border (0 when the price already includes them, CIF / CFR).",
          "Save to work out the customs value, duty and import VAT for each product.",
        ],
      },
      {
        title: "Read a bill of entry with AI",
        steps: [
          "Click Read bill of entry. Paste the declaration or drop its PDF or photo, then click Read the bill of entry. Each reading is one AI use.",
          "The shipment is found from its containers, bill of lading or air waybill, else the order numbers on it; choose it if not. Each product shows its HS code and duty rate from the bill of entry.",
          "Freight in a foreign currency is turned into yours at the bill of entry's rate.",
          "Click Open as declaration, then save it: what customs worked out is shown beside what the draft works out, with any difference marked.",
        ],
      },
      {
        title: "Check the HS codes and duty rates",
        steps: [
          "Switch on HS code and duty under Company → Smart checks (a company administrator does this).",
          "Save the draft, then open HS codes and duty above the products. Use this code or Use this rate types the suggestion in.",
          "Click Work it out again to see the new duty. Confirm new codes with your customs broker.",
        ],
      },
      {
        title: "Post it",
        steps: ["Post the declaration once the goods are in stock: duty goes into the goods' cost and customs bills the amount payable. It can't be changed afterwards."],
        who: "Purchase Manager",
      },
    ],
    fields: [
      { name: "Customs value", meaning: "The goods at the customs rate + freight, insurance and other costs to the border, spread by value (CIF)." },
      { name: "HS code", meaning: "The tariff code. The most specific code wins: a rate for 8544 covers 8544.42.00 unless that has its own." },
    ],
    statuses: [
      { name: "Draft", meaning: "Can be changed or deleted." },
      { name: "Posted", meaning: "In the cost and billed; final." },
    ],
    related: [
      { route: "/purchase-service/shipments", label: "Inbound Shipments" },
      { route: "/purchase-service/landed-costs", label: "Landed Costs" },
    ],
  },
  {
    id: "purchase-cargo-insurance",
    route: "/purchase-service/cargo-insurance",
    module: "Purchase",
    title: "Cargo Insurance",
    summary: "Insure inbound shipments: quotes from your insurers on each shipment, the policy you take, and its premium added to the goods' cost. Claim on the policy for goods short, damaged, lost or rejected, and follow each claim until the insurer pays. This page lists the policies and claims and keeps the insurers and their terms.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Set up your insurers (once)",
        steps: [
          "Add each insurer as a vendor first: premiums are billed by it.",
          "On Insurers and settings, click Add an insurer. Choose how it quotes: from its terms (premium rate, minimum premium, deductible) or its own system.",
          "Set how much above the goods' value is insured (10% by custom, to cover freight and costs).",
        ],
        who: "Purchase Manager",
      },
      {
        title: "Insure a shipment",
        steps: [
          "Open the shipment under Inbound Shipments. Cargo insurance says who carries the risk under its incoterm.",
          "Choose the cover (or each insurer's usual one), change the sum insured if needed, and click Get quotes. Every insurer asked for quotes answers; the cheapest is first.",
          "Click Take this cover. For an insurer quoting from its terms, enter the policy or certificate number it gave you.",
        ],
      },
      {
        title: "Put the premium into the goods' cost",
        steps: ["Once goods from the shipment are in stock, click Put the premium into stock cost: a landed cost spreads it over the goods by value, and the insurer bills it."],
        who: "Purchase Manager",
      },
      {
        title: "Claim for goods short, damaged or lost",
        steps: [
          "Open the insured shipment under Inbound Shipments and click Open a claim (once the goods have left).",
          "Each line shows what was shipped, accepted and rejected; the quantity not accepted is filled in. Change the quantities and say what happened to each.",
          "The claim is the loss at cost, raised to the insured value, less the deductible. Click Open the claim, then add the survey report, photos and the bill of lading under Documents.",
          "Click Sent to the insurer when you send it, and Record the survey when the surveyor reports.",
        ],
      },
      {
        title: "Record what the insurer agreed and paid",
        steps: [
          "Click Insurer agreed and enter the amount: it is booked as a receivable from the insurer.",
          "When the money arrives, click Insurer paid, choose the bank account and enter what it received: the receivable closes, and any difference goes to insurance recoveries.",
          "If the insurer refuses, click Insurer refused and say why.",
        ],
        who: "Purchase Manager",
      },
      {
        title: "See claims by insurer and by what happened",
        steps: ["On the Claims tab, the tables at the top total each insurer's claims (claimed, agreed, received, refused) and the losses by what happened."],
      },
    ],
    fields: [
      { name: "Cover", meaning: "Institute Cargo Clauses: ICC A covers all risks; ICC B and C only named perils (C the fewest)." },
      { name: "Sum insured", meaning: "The order value of what the shipment carries, plus your uplift, in the orders' currency." },
      { name: "Deductible", meaning: "What you carry of each loss yourself, as a share of the sum insured." },
      { name: "At the insured value", meaning: "The loss at cost raised by the same share as the sum insured (by your uplift), as the insurer pays it." },
      { name: "Claimed", meaning: "The loss at the insured value less the deductible, never more than the policy has left." },
    ],
    statuses: [
      { name: "In force", meaning: "The shipment is insured." },
      { name: "Cancelled", meaning: "Given up before the goods left; a reason is kept." },
      { name: "Draft (claim)", meaning: "Being prepared; it can be changed or deleted." },
      { name: "Sent to the insurer / Surveyed", meaning: "With the insurer; the claim can no longer be changed, only documents added." },
      { name: "Agreed", meaning: "The insurer accepted an amount: a receivable from it in the books." },
      { name: "Paid / Refused / Withdrawn", meaning: "The claim is closed." },
    ],
    rules: [
      "Under EXW, FCA, FAS, FOB, CFR and CPT the goods travel at your risk: insure them. Under CIF and CIP the seller insures (CIF with minimum cover); under DAP, DPU and DDP the seller carries the risk to the named place.",
      "A shipment that departs at your risk without a policy raises an alert to purchasing; it closes when the shipment is insured, arrives or is cancelled.",
      "Quotes are asked for before the goods arrive, and kept 7 days. Taking one ends the others. A policy can be cancelled only before the goods leave and before its premium is in stock cost.",
      "Until an insurer is connected, an insurer quoting from its own system is a test insurer: nothing is really insured.",
      "Claims on one policy can't add up to more than its sum insured, and no product can be claimed for more than was shipped. The goods themselves stay with the receipt, rejection and return; the claim moves only money.",
      "A claim still open 60 days after it was sent raises a reminder to purchasing, once. Agreeing, paying and refusing a claim needs approval rights.",
    ],
    related: [
      { route: "/purchase-service/shipments", label: "Inbound Shipments" },
      { route: "/purchase-service/landed-costs", label: "Landed Costs" },
    ],
  },
  {
    id: "goods-receipt-notes",
    route: "/purchase-service/goods-receipt-notes",
    module: "Purchase",
    title: "Goods Receipts (GRN)",
    summary: "Record goods that arrived against a purchase order. Accepted goods go into stock as soon as the receipt is saved, and finance can bill them.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Receive goods",
        steps: [
          "Click Add Goods Receipt Note and select the purchase order (only approved orders still waiting for goods).",
          "Choose the warehouse and the receipt date.",
          "For each line enter the received, accepted and rejected quantities. For rejected goods choose Why rejected.",
          "Enter the batch, manufacturing and expiry dates, and one serial number per accepted unit where the product tracks them.",
          "Save: the accepted goods go into stock.",
        ],
      },
      {
        title: "Read a delivery note with AI",
        steps: [
          "Click Read delivery note. Paste the vendor's delivery note or packing list, or drop its PDF or photo, then click Read the note. Each reading is one AI use.",
          "The purchase order is found from the PO number on the note, else the vendor and the products; choose it if not. Each line shows All that's left, Part, More than ordered, Already received or Not on the order; cartons are turned into the order's unit.",
          "Check what each line receives, then click Open as goods receipt: the form opens with only the lines that came, their batches and dates. Nothing is saved until you save the receipt.",
        ],
      },
      {
        title: "Count from a photo",
        steps: [
          "Shown on a new receipt when Receiving from a photo is on (Company → Smart checks) and AI is on for your company.",
          "Take or choose a photo of the goods and click Count the goods. AI counts what it can see and puts it to the order's lines. Each photo is one AI use, and the photo isn't kept.",
          "Correct the products and quantities, untick what shouldn't go on, then click Add to the receipt. Nothing is saved until you save the receipt.",
        ],
      },
      { title: "Receive the rest later", steps: ["Click Receive Pending Goods on a receipt to make a new receipt for what is still to come."] },
      { title: "When the stock didn't post", steps: ["If Stock shows Not posted (Inventory was unreachable), click Retry posting to Inventory."] },
    ],
    fields: [
      { name: "Accepted / Received", meaning: "Accepted goods go into stock; rejected ones don't." },
      { name: "Stock", meaning: "In stock, Waiting or Not posted (hover to see why)." },
    ],
    rules: [
      "A receipt can be cancelled (Purchase Manager) only while its goods aren't in stock.",
      "Goods go only into active warehouses (not a vendor's consignment location).",
      "Goods ordered in a larger unit go into stock in the product's base unit: 10 CARTONs of 24 add 240 PIECES, each costing the carton price ÷ 24. Serial-numbered goods need one serial per piece.",
    ],
    related: [
      { route: "/purchase-service/orders", label: "Purchase Orders" },
      { route: "/purchaseInvoices", label: "Purchase Invoices", why: "Bill the receipt." },
      { route: "/purchase-service/returns", label: "Purchase Returns" },
    ],
    flows: ["procure-to-pay"],
  },
  {
    id: "receive-goods",
    route: "/purchase-service/receive",
    module: "Purchase",
    title: "Receive Goods",
    summary: "For the storekeeper's phone: receive purchase orders by scanning, also where there's no connection. Receipts made offline are sent when it's back.",
    who: [{ role: "Purchase Manager, Purchase Executive", can: "Receive goods: needs the Purchase create right and Goods Receipts' page access." }],
    tasks: [
      {
        title: "Receive an order",
        steps: [
          "Choose the order and the warehouse the goods came into.",
          "Scan what came with the camera or a scanner, or type quantities. A carton's own barcode adds a carton; on a line ordered in pieces it adds its pieces.",
          "Enter what you rejected and why, and the batch, expiry date or serial numbers the product asks for.",
          "Tap Save receipt: it's sent at once, and the goods are in stock.",
        ],
      },
      {
        title: "Count from a photo",
        steps: [
          "Shown with a connection, when Receiving from a photo is on (Company → Smart checks) and AI is on for your company.",
          "Take a photo of a stack from the side with the labels and tap Count the goods. Photograph each stack once: goods on two photos are counted twice.",
          "Check each number against the goods. AI counts only what it can see and can miscount; it says when more may stand behind, and when something looks damaged.",
          "Choose the product where the print doesn't name it, type the quantity where the photo doesn't tell, then tap Add to the receipt. Save it as usual.",
        ],
      },
      {
        title: "Receive without a connection",
        steps: [
          "While connected, tap Get ready for offline: the open orders, products and warehouses are downloaded to this device.",
          "Receive as usual. Each receipt waits under Not sent yet and is sent by itself when the connection is back.",
          "One that's refused (the goods were received by someone else meanwhile, say) shows why: Change it, Send again or Discard it.",
        ],
      },
    ],
    rules: [
      "A receipt is never saved twice, also when its answer was lost and it's sent again.",
      "What this device has received and not sent yet counts: the same goods can't be received on it twice.",
      "The receipt is dated the day it was made on the phone.",
      "The download holds no prices. It's kept for 7 days and deleted when you sign out; receipts not sent yet stay on the device, for you only.",
      "For goods on an inbound shipment, use Inbound Shipments.",
    ],
    related: [
      { route: "/purchase-service/goods-receipt-notes", label: "Goods Receipts (GRN)" },
      { route: "/purchase-service/shipments", label: "Inbound Shipments" },
      { route: "/stock-count", label: "Stock Count" },
    ],
  },
  {
    id: "purchase-returns",
    route: "/purchase-service/returns",
    module: "Purchase",
    title: "Purchase Returns",
    summary: "Send goods back to a vendor. The vendor either credits you (a debit note reduces their bill) or sends replacement goods.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Return goods",
        steps: [
          "Click New Return and choose the goods receipt the items came in on.",
          "Enter the return quantity for each item (up to what can still be returned), the reason and the return date.",
          "Choose Settled by: a debit note, or Replacement (vendor sends the goods again).",
          "Save. It is a draft: nothing leaves stock until you send it back.",
        ],
      },
      { title: "Send it back", steps: ["Click Send back to vendor on the draft when the goods leave: they are taken out of stock, and for a debit note finance records it against the vendor."] },
      { title: "Receive the replacement", steps: ["When the vendor's goods arrive, click Receive replacement: they go into stock."] },
      {
        title: "Return goods rejected at receipt",
        steps: [
          "In New Return choose the goods receipt, then Which goods: Goods rejected at receipt. What was rejected and isn't on a return yet is filled in.",
          "Create the draft and click Send back to vendor. No stock moves, because the goods never came into it, and the vendor's bill stays as it is, because it is for the accepted goods only. The debit note tells the vendor.",
          "What the vendor sends instead is received on the purchase order (Receive Pending on the receipt).",
        ],
      },
      {
        title: "Let a rule return rejected goods",
        steps: [
          "Click Return rejected goods. Try only lists what the rule would do; On makes the return and its debit note as soon as a receipt with rejected goods is saved.",
          "Set the largest return and how many a day. The rule uses the right of the person who last switched it, and switches itself off when they lose it.",
          "Look at the ones under To look at: the first one, then one in so many.",
        ],
        who: "Purchase Manager",
      },
      {
        title: "See why goods go back, and which vendors stand out (Return reasons)",
        steps: [
          "An administrator turns on Return reasons under Company → Smart checks.",
          "Click Show in the Return reasons box. First come the vendors and products with clearly more sent back than in the year before (marked rising), or than the others. Each says how many of its goods receipts had goods sent back, the usual reason and the value.",
          "Click a name to see its latest returns. Below are the reasons, for the last 90 days and the year before.",
        ],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Saved; nothing has left stock. Cancel draft removes it (Purchase Manager)." },
      { name: "Sent back", meaning: "The goods have left; settled by a debit note." },
      { name: "Awaiting replacement", meaning: "The goods have left; waiting for the vendor's replacement." },
      { name: "Replaced", meaning: "The replacement has arrived." },
      { name: "Cancelled", meaning: "Not going back." },
    ],
    rules: [
      "Returns are raised against a goods receipt whose goods are in stock.",
      "If the debit note couldn't be recorded, the return says so (Debit notes not recorded).",
      "The rule leaves to a person: rejected goods with no reason noted on the receipt, goods of an inbound shipment (the damage may be for the insurer), goods already on a return, and a value above its largest.",
      "Return reasons reads the reason picked and the words in the notes, in English or Arabic, for the last 15 months. Drafts and cancelled returns don't count; goods rejected at receipt count once they are on a return.",
      "While Return reasons is on, the purchase approvers are told in the bell, once a month, when a reason, or what is sent back to a vendor or of a product, has started rising. Each is told once, and again only after a month in which it wasn't rising.",
    ],
    related: [
      { route: "/purchase-service/goods-receipt-notes", label: "Goods Receipts (GRN)" },
      { route: "/accountsPayable", label: "Accounts Payable" },
    ],
  },
  {
    id: "purchase-landed-costs",
    route: "/purchase-service/landed-costs",
    module: "Purchase",
    title: "Landed Costs",
    summary: "Put freight, duty, insurance and other costs of bringing goods in onto the goods receipts they belong to, so the stock carries its true cost.",
    who: PURCHASE_WHO,
    tasks: [
      {
        title: "Add a landed cost",
        steps: [
          "Click New landed cost and enter a reference (e.g. the container number).",
          "Choose the goods receipts it covers (for a shipment, only its receipts).",
          "Add the charges: type, description, amount without tax, tax, and who billed it with their bill no. and date.",
          "Choose how to spread it over the goods, check the share per product, and save as a draft.",
        ],
      },
      {
        title: "Post it",
        steps: ["Click Post: the items' average cost goes up, the charges are booked as accrued landed costs, and a bill is made in finance for each charge with a vendor and bill number. It can't be changed afterwards."],
        who: "Purchase Manager",
      },
    ],
    fields: [
      { name: "Added to stock value", meaning: "The part of the cost on goods still in stock." },
      { name: "To cost of sales", meaning: "The part on goods already sold." },
    ],
    rules: ["Amounts are without tax: tax is reclaimed, so it doesn't go on the stock."],
    related: [
      { route: "/purchase-service/shipments", label: "Inbound Shipments" },
      { route: "/purchase-service/customs", label: "Customs" },
    ],
  },
  {
    id: "purchase-approval-limits",
    route: "/purchase-service/approval-limits",
    module: "Purchase",
    title: "Approval Limits",
    summary: "Who may approve purchase orders, by amount: when the buyer can't approve their own order, and when two people must approve.",
    who: [
      { role: "Purchase Manager", can: "Change the limits (needs the Purchase admin right)." },
      { role: "Others with Purchase access", can: "See the limits." },
    ],
    tasks: [{ title: "Set the limits", steps: ["Enter the own-approval limit and the second-approval limit (or leave empty for no limit).", "Click Save limits."] }],
    fields: [
      { name: "Own-approval limit", meaning: "Above this, the buyer who raised an order can't approve it themselves." },
      { name: "Second-approval limit", meaning: "Above this, two different people (neither the buyer) must approve." },
    ],
    rules: ["Orders are measured by their total in the company's currency, at the rate on the order date.", "Empty = no limit: anyone allowed to approve purchase orders approves any order."],
    related: [{ route: "/purchase-service/orders", label: "Purchase Orders" }],
  },
];
