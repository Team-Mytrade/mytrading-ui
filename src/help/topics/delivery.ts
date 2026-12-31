import type { HelpRole, HelpTopic } from "../types";

// Who can do what on the Delivery pages (delivery-service SecurityConfig): every page needs the Delivery rights of its
// action (view, create, update, delete); confirming a delivery note and Driver Mode need DELIVERY:UPDATE. The demo
// Delivery Manager has every right; the Executive has view, create and update.
const DELIVERY_WHO: HelpRole[] = [
  { role: "Delivery Manager", can: "Everything, including deleting and exporting." },
  { role: "Delivery Executive", can: "Plan deliveries, make delivery notes and goods issues, confirm deliveries, post tracking updates and keep the fleet set-up. Not delete or export." },
];

// Delivery: getting goods to customers with your own vehicles or a transporter (menu: Delivery).
export const DELIVERY_TOPICS: HelpTopic[] = [
  {
    id: "delivery-orders",
    route: "/deliveryOrder",
    module: "Delivery",
    title: "Delivery Orders",
    summary: "Plan a delivery: what goes to which customer, when, from which warehouse, to which address, on which vehicle and with which transporter. Made from a sales order, it holds those quantities as a draft sales dispatch until its delivery note is confirmed.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Plan a delivery for a sales order",
        steps: [
          "Click Add Delivery Order.",
          "Choose the Customer and the Sales Order, then click Load lines: the lines fill with what is still left to dispatch on the order.",
          "Change the quantities or remove the lines that are not going on this trip.",
          "Set the Delivery Date & Time, Ship From Warehouse, Delivery Address (the customer's default delivery address is filled in), Vehicle and Transporter.",
          "Save. A draft sales dispatch now holds these quantities, so no other delivery order can take them.",
        ],
      },
      {
        title: "Deliver something without a sales order",
        steps: ["Leave Sales Order empty and add the products with Add Product.", "Save. Nothing changes in Sales or in stock: the order only plans the trip."],
      },
      {
        title: "Move it along",
        steps: ["Click Change status on the row.", "Choose the new status and add remarks if useful. The update shows on Delivery Status."],
      },
      {
        title: "Change or cancel it",
        steps: [
          "Pending and confirmed orders can still change: click Edit. Changing lines, quantities, the sales order, vehicle or transporter replaces the draft dispatch.",
          "To call it off, Change status to Cancelled: the goods stay in the warehouse and the quantities are free to dispatch again.",
          "Delete is for pending or cancelled orders (Delivery Manager).",
        ],
      },
    ],
    fields: [
      { name: "Sales Dispatch", meaning: "The dispatch holding the quantities: a draft until the delivery note is confirmed, then confirmed (stock out, ready to invoice)." },
      { name: "Delivery Address", meaning: "One of the customer's addresses from Customer Addresses." },
    ],
    statuses: [
      { name: "Pending", meaning: "Planned; can still change." },
      { name: "Confirmed", meaning: "Agreed with the customer; can still change." },
      { name: "In Transit", meaning: "On its way." },
      { name: "Partially Delivered", meaning: "Part of it was delivered; the rest can go on another delivery order." },
      { name: "Delivered", meaning: "Handed over. It can only be marked Returned after this." },
      { name: "Returned", meaning: "Came back undelivered. Final." },
      { name: "Cancelled", meaning: "Called off; its draft dispatch is cancelled. Final." },
    ],
    rules: [
      "Marking an order Delivered here does not take the goods out of stock. Confirm its delivery note: that confirms the sales dispatch at the delivered quantities.",
      "Once the dispatch is confirmed the order can't be cancelled: the goods have left. Record a return in Sales instead (Return Requests).",
      "Inactive vehicles and transporters can't be put on a new order.",
    ],
    related: [
      { route: "/delivery-note", label: "Delivery Notes", why: "Record what the customer received" },
      { route: "/deliveryStatus", label: "Delivery Status" },
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/customerAddress", label: "Customer Addresses" },
    ],
    flows: ["delivery-run", "order-to-cash"],
  },
  {
    id: "goods-issue",
    route: "/goodsIssue",
    module: "Delivery",
    title: "Goods Issue",
    summary: "A record of what left the warehouse against a delivery note: saved as a draft, then posted. It does not change stock: the goods go out of stock when the delivery note is confirmed.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Record goods leaving",
        steps: [
          "Click Add Goods Issue (or Issue goods on a delivery note).",
          "Choose the Delivery Note and the Issue Date: its lines load.",
          "Trim the lines to what is actually leaving (Add Line, Remove line). With no lines, everything still open on the note is issued.",
          "Save: the goods issue is a draft.",
        ],
      },
      { title: "Post it", steps: ["Click Post on the draft and confirm."] },
      {
        title: "Undo it",
        steps: ["Click Cancel on a draft or posted goods issue.", "Delete is for drafts and cancelled ones (Delivery Manager); a posted one is cancelled instead."],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Saved; can still be edited, posted, cancelled or deleted." },
      { name: "Posted", meaning: "Recorded as issued. Can only be cancelled." },
      { name: "Cancelled", meaning: "No longer counts; its quantities can be issued again." },
    ],
    rules: [
      "Quantities can never exceed what is still open on the delivery note (the delivered quantity once it is recorded, otherwise the ordered one), counting the note's other goods issues that are not cancelled.",
      "Only drafts can be edited.",
      "While a goods issue is open against a delivery note, the note's lines can't change and the note can't be deleted.",
    ],
    related: [
      { route: "/delivery-note", label: "Delivery Notes" },
      { route: "/stock-movement", label: "Stock Movements", why: "Where stock changes are recorded" },
    ],
    flows: ["delivery-run"],
  },
  {
    id: "delivery-notes",
    route: "/delivery-note",
    module: "Delivery",
    title: "Delivery Notes",
    summary: "What was handed over to the customer, line by line: ordered and delivered quantities. Confirming the note is what takes the goods out of stock and makes the dispatch ready to invoice.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Make the note",
        steps: [
          "Click Add Delivery Note.",
          "Choose the Delivery Order: the customer, sales order and lines are filled in, delivered in full.",
          "Set the Delivery Date and save (Status Pending).",
        ],
      },
      {
        title: "Print the challan",
        steps: ["Click Print delivery challan: the driver hands it over and the customer signs it. Vehicle, transporter and address come from the delivery order.", "India: it also has the HSN codes, the value at the order's prices, the place of supply and CGST and SGST, or IGST. Without access to the sales order it prints without the values."],
      },
      {
        title: "Record what the customer received",
        steps: [
          "Click Edit and enter the Delivered quantity of each line (0 up to the ordered quantity).",
          "Click Confirm delivery (stock out) and confirm.",
          "Everything delivered: the note and its delivery order become Delivered. Less: Partially Delivered, and the rest can go on another delivery order.",
          "The sales dispatch is confirmed at the delivered quantities: the stock goes out and the dispatch can be invoiced.",
        ],
      },
      {
        title: "Raise a goods issue",
        steps: ["Click Issue goods: a draft goods issue for everything still open on the note.", "Post it on the Goods Issue page."],
      },
      {
        title: "Let the driver's proof confirm the note",
        steps: [
          "Click Confirm on proof. Choose Try and Save (you need the right to approve in delivery).",
          "For a week or two look at the list: Would confirm shows the notes it would have confirmed, Waiting shows deliveries that have no note yet, Left to a person shows the others and why.",
          "When you agree with it, choose On. From then on a note is confirmed by itself when the driver marks its order delivered in full, with the receiver's signature or code.",
          "Open To look at now and then, compare the notes picked there with their proof, and click Looked at. Those notes are marked Confirmed by the rule.",
        ],
      },
    ],
    fields: [
      { name: "Ordered quantity", meaning: "What the delivery order sent." },
      { name: "Delivered quantity", meaning: "What the customer accepted; this is what leaves stock." },
    ],
    statuses: [
      { name: "Pending", meaning: "Made; not confirmed yet." },
      { name: "Confirmed", meaning: "Set by hand (for example agreed with the customer); not delivered yet." },
      { name: "Partially Delivered", meaning: "Confirmed with less than ordered (the Partial card)." },
      { name: "Delivered", meaning: "Confirmed in full." },
      { name: "Cancelled", meaning: "Not going ahead; can't be confirmed." },
    ],
    rules: [
      "Delivered and Partially Delivered are set only by Confirm delivery, never by editing the note.",
      "A confirmed note can't be edited or deleted: the goods have left the warehouse.",
      "Confirm on proof takes deliveries made after it was switched on. A part delivery, a second visit, several notes for one order and a note whose quantities aren't the order's are left to a person. Without a note it looks again every half hour, for 7 days.",
      "The rule uses the right of the person who switched it on. When they may no longer approve in delivery it switches itself off and tells the people who may.",
      "A note whose delivery order has no sales order is only marked delivered when confirmed; no stock moves.",
      "To change the lines or delete the note after goods were issued against it, cancel the goods issue first.",
    ],
    related: [
      { route: "/deliveryOrder", label: "Delivery Orders" },
      { route: "/goodsIssue", label: "Goods Issue" },
      { route: "/invoices", label: "Invoices", why: "Invoice the confirmed dispatch" },
    ],
    flows: ["delivery-run", "order-to-cash"],
  },
  {
    id: "delivery-shipments",
    route: "/shipment",
    module: "Delivery",
    title: "Shipments",
    summary: "Parcels sent with a carrier or courier: tracking number, carrier, the warehouse they leave from and what is in them, from picking to delivery.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Add a shipment",
        steps: [
          "Click Add Shipment.",
          "Enter the Tracking Number, Carrier and Shipment Date and choose the Warehouse; add the Sales Order ID or Reservation ID if it belongs to one.",
          "Click Add Item for each product and quantity, then save. The shipment number is given on saving; it starts as Draft.",
        ],
      },
      {
        title: "Follow it",
        steps: ["Click Change Status: Picked, Packed, Shipped, Delivered. Steps can be skipped; a shipment never moves back."],
      },
    ],
    statuses: [
      { name: "Draft", meaning: "Recorded; counted under Preparing." },
      { name: "Picked", meaning: "Picked from the shelves (Preparing)." },
      { name: "Packed", meaning: "Packed and ready (Preparing)." },
      { name: "Shipped", meaning: "Handed to the carrier; can no longer be edited." },
      { name: "Delivered", meaning: "Arrived. Final." },
      { name: "Cancelled", meaning: "Called off (possible until delivered). Final." },
    ],
    rules: [
      "Details and items can change until the shipment is shipped.",
      "Delete is for draft or cancelled shipments (Delivery Manager).",
      "A shipment is a record only: it does not take stock out or confirm a sales dispatch. Dispatch the sales order as usual.",
    ],
    related: [
      { route: "/sales-orders", label: "Sales Orders" },
      { route: "/inventory-reservation", label: "Reservations" },
    ],
  },
  {
    id: "delivery-status",
    route: "/deliveryStatus",
    module: "Delivery",
    title: "Delivery Status",
    summary: "The tracking board: every delivery still on its way and its latest update (who, when, remarks). Post an update to move a delivery along.",
    who: DELIVERY_WHO,
    tasks: [
      { title: "See what is on the road", steps: ["The list opens on Active deliveries (not delivered, returned or cancelled); Due Today counts the ones due today.", "Use Filters for other statuses or a date."] },
      {
        title: "Post an update",
        steps: [
          "Click Post an update on the delivery.",
          "Choose the New Status and add Remarks.",
          "For Returned or Cancelled, give the Reason (customer not available, damaged in transit…).",
        ],
      },
      { title: "See the latest update", steps: ["Click Tracking details: status, who updated it, when, remarks and any reason."] },
    ],
    rules: [
      "The same status rules as Delivery Orders: Returned and Cancelled are final, and a delivered order can only be marked Returned.",
      "Drivers' updates from Driver Mode show here too.",
      "An update doesn't take stock out; confirming the delivery note does.",
    ],
    related: [
      { route: "/deliveryOrder", label: "Delivery Orders" },
      { route: "/vehicle-tracking", label: "Live Tracking" },
    ],
    flows: ["delivery-run"],
  },
  {
    id: "live-tracking",
    route: "/vehicle-tracking",
    module: "Delivery",
    title: "Live Tracking",
    summary: "A live map of the vehicles whose drivers are on a trip in Driver Mode, and the routes of past trips.",
    who: [
      { role: "Delivery Manager / Executive", can: "Watch the map and trip history, and end a trip a driver forgot to end." },
      { role: "Anyone with Delivery view", can: "Watch the map and trip history." },
    ],
    tasks: [
      {
        title: "Get drivers started",
        steps: ["Drivers open Driver Mode on their phone, choose a vehicle and tap Start Trip.", "When no vehicle is on a trip the page shows the Driver Mode link: click Copy and send it to the drivers."],
      },
      {
        title: "Follow a vehicle",
        steps: [
          "On Live, click the vehicle in the list or on the map: its route so far, speed, GPS accuracy and open deliveries.",
          "The map refreshes every 15 seconds; click the Updated … button beside the counts to refresh it now.",
        ],
      },
      { title: "See where a vehicle went", steps: ["Click Trip history and choose the date and vehicle.", "Click a trip: its route from start (green) to end (red), duration and distance."] },
      { title: "End a forgotten trip", steps: ["Select the trip and click End trip: the driver's phone stops sharing its location."], who: "Delivery Manager / Executive" },
    ],
    statuses: [
      { name: "Moving", meaning: "Going at 3 km/h or more." },
      { name: "Stopped", meaning: "Standing still." },
      { name: "Signal lost", meaning: "No location for 5 minutes or more (phone off, page closed, no signal)." },
      { name: "Waiting for GPS", meaning: "Trip started, no position yet." },
      { name: "Ended", meaning: "A past trip (in Trip history)." },
    ],
    rules: [
      "A trip that sends nothing for 6 hours is ended by the system, where it was last heard from.",
      "Distance counts only precise GPS fixes, so it can be a little under the real distance.",
      "Map: OpenStreetMap.",
    ],
    related: [
      { route: "/driver", label: "Driver Mode" },
      { route: "/vehicle", label: "Vehicles" },
    ],
    flows: ["delivery-run"],
  },
  {
    id: "driver-mode",
    route: "/driver",
    module: "Delivery",
    title: "Driver Mode",
    summary: "For drivers, on their phone: share the vehicle's location during a trip and update the deliveries on that vehicle.",
    who: [
      { role: "Driver", can: "Driver Mode only: start a trip and update the deliveries on their vehicle. Needs just the Delivery update right." },
      { role: "Delivery Manager / Executive", can: "Driver Mode too, when they drive." },
    ],
    tasks: [
      {
        title: "Start the trip",
        steps: ["Open Driver Mode on the phone (Back to myTrading returns to the menu).", "Choose a vehicle and tap Start Trip.", "Keep the page open while driving."],
      },
      {
        title: "Deliver",
        steps: [
          "Deliveries lists what is on the vehicle: open ones first, then today's finished ones. Navigate opens directions to the address.",
          "Tap Start delivery when you set off for it.",
          "At the customer tap Delivered, Partly or Not delivered. Not delivered needs the reason; a note is optional.",
          "Your current location is saved with the update.",
        ],
      },
      {
        title: "Capture proof of delivery",
        steps: [
          "Delivered and Partly open the proof of delivery: type the receiver's name (and mobile).",
          "Ask the receiver to sign on the screen with a finger, or tap Send code: a one-time code goes to that mobile by SMS / WhatsApp and the receiver reads it out to you.",
          "Add photos of the goods at the door, and of the signed paper if there is one, with Take photo or Choose photo (up to 5).",
          "Tap Check the photos with AI, if it is there, before you leave: it says whether the paper can be read and has a signature or stamp. Take a bad photo again.",
          "Tap Confirm. The receiver, signature, photos, time and place are saved and the office sees them on the delivery order, delivery note, sales order and invoice; the customer sees them in the customer portal.",
        ],
      },
      {
        title: "Add fuel",
        steps: [
          "Tap Add fuel (choose the vehicle first if no trip is running).",
          "Enter how much, the amount and the odometer; untick Filled to the top if the tank was not filled up.",
          "Take a photo of the receipt and tap Send. With no connection it is not sent: tap Send again later, it is never saved twice.",
        ],
      },
      { title: "End the trip", steps: ["Tap End Trip and confirm. Your location stops being shared."] },
    ],
    rules: [
      "Location sharing needs a secure (HTTPS) connection. Without it you can still update deliveries.",
      "Location is not shared while you use other apps or the screen is off: keep this page open.",
      "Without a connection, positions are kept on the phone and sent once it is back.",
      "One trip per driver and per vehicle. Opening Driver Mode again on the same vehicle carries on the same trip.",
      "Delivered here updates the delivery only; the office confirms the delivery note with the delivered quantities, which takes the goods out of stock.",
      "When the vehicle has a delivery run today, deliveries show in stop order with the stop number and planned arrival, and Navigate goes to the map pin.",
      "Proof of delivery needs the receiver's name and a signature or the one-time code. Signature and name work without HTTPS; camera and location need HTTPS (photos can still be chosen from the gallery).",
      "Check the photos with AI is one AI use for all photos of the delivery. It only tells: you can confirm with any photo. The office finds it too, under Proof of delivery on the delivery order and delivery note. It doesn't check whose signature it is.",
      "The one-time code needs the company's SMS or WhatsApp channel switched on (Settings → Alert channels). It is valid for 15 minutes, 5 tries.",
    ],
    related: [
      { route: "/vehicle-tracking", label: "Live Tracking" },
      { route: "/deliveryStatus", label: "Delivery Status" },
    ],
    flows: ["delivery-run"],
  },
  {
    id: "delivery-runs",
    route: "/delivery-runs",
    module: "Delivery",
    title: "Delivery Runs",
    summary: "Put a vehicle's delivery orders for a day in order, with a planned arrival time at each stop, on a map.",
    who: DELIVERY_WHO,
    tasks: [
      { title: "See which deliveries may be late, and tell the customer", steps: ["Switch on Late delivery risk under Company → Smart checks.", "At the top of Delivery Runs click Show beside Late delivery risk: it lists today's and tomorrow's open stops expected late or close to their promise, latest first.", "A run not started yet gets the usual delay of the last 30 days' runs added to its plan; a started run uses its live arrival time.", "Click the copy button beside a notice and send it to the customer yourself: it is in their language, and nothing is sent for you."] },
      {
        title: "Plan a run",
        steps: [
          "Pick the Day and click Plan a run.",
          "Choose the Vehicle and when it Leaves at, tick the orders, and save. The orders go on that vehicle, so they show in Driver Mode.",
          "Click Optimise to put the stops in the shortest order that keeps to the delivery windows.",
        ],
      },
      {
        title: "Fit the day's orders into the vehicles",
        steps: [
          "Switch on Load plan under Company → Smart checks (a company administrator does this).",
          "Enter Weight per unit (kg) on the products, and Capacity (Kg) and, if you like, Load space (m³) on the vehicles.",
          "Pick the Day, when the vehicles leave and the Longest run (hours), and click Suggest loads.",
          "Look at how full each vehicle is, the stops in order, and what is Not on a vehicle and why.",
          "Click Make this run, or Make all runs. They can still be changed like any other run.",
        ],
      },
      {
        title: "Let a rule build the runs at the daily cut-off",
        steps: [
          "Set where runs start on the map (How runs are planned), and enter Weight per unit (kg) on the products and Capacity (Kg) on the vehicles.",
          "Click Trips at cut-off. Enter the Daily cut-off, whether the runs are for the next or the same day, when the vehicles leave, the Longest run (hours) and the days they go out. Choose Try and Save (you need the right to approve in delivery).",
          "For a week or two look at the list: Would plan shows what would have gone on which vehicle, and which orders would have been left and why.",
          "When you agree with it, choose On. From then on the runs are made once the cut-off has passed, and marked Made by the rule. Change or delete them like any other run until the vehicle leaves.",
          "Plan what was left by hand: the bell says how many orders there are, and the list says why each was left.",
        ],
      },
      {
        title: "Compare the drivers",
        steps: [
          "Switch on Driver scores under Company → Smart checks.",
          "Below Planned against actual, click Show beside Driver scores (needs the delivery approval right).",
        ],
      },
      {
        title: "See why deliveries fail",
        steps: [
          "Switch on Failed delivery patterns under Company → Smart checks.",
          "At the bottom of the page, click Show beside Failed delivery patterns: the reasons of the last 180 days in groups, and the addresses where it keeps happening.",
          "Where nobody was there to receive, a delivery window is suggested once enough drops show one. Agree it with the customer, then click Use this window: it becomes that address's usual window.",
        ],
      },
      { title: "Change the order", steps: ["Use the up and down arrows on a stop; arrival times are worked out again."] },
      { title: "Pin an address", steps: ["Click Set pin on a stop without one, then click the map where the customer is."] },
      { title: "Set a delivery window", steps: ["Click the clock on a stop and enter From and To."] },
      {
        title: "Set how runs are planned",
        steps: [
          "Click the settings button under the runs.",
          "Enter the average km/h and minutes a stop, name the start point and click Set the start on the map.",
          "Tick or untick Text customers when the van is on the way, and save.",
        ],
      },
      {
        title: "Follow a run on the road",
        steps: [
          "The run starts when the driver starts the trip on its vehicle in Driver Mode: it shows On the road.",
          "Arrives (live) shows each stop's arrival worked out from the van's last position, and On time, Cutting it close or Late against the window. The page looks again every minute.",
          "Copy tracking link gives you the customer's link, to send or read out.",
        ],
      },
      {
        title: "See how runs went against the plan",
        steps: [
          "Scroll down to Planned against actual and pick Last 7 days or Last 30 days.",
          "Read the on-time share, deliveries, km driven against planned and how far the arrival times were off.",
          "Click a run in the table to open it on its day.",
        ],
      },
      {
        title: "See a run's fuel and CO2",
        steps: [
          "Under the stops, Fuel and CO2 of the run shows the fuel and CO2 worked out from the planned km, and from the GPS km once the run is driven.",
          "Each delivery's share is shown below it, by the km to its stop.",
        ],
      },
    ],
    fields: [
      { name: "Arrives", meaning: "Planned arrival at the stop. Red when it is after the window." },
      { name: "Window", meaning: "When the customer takes deliveries. (usual) means it comes from the customer's address." },
      { name: "km", meaning: "Distance from the stop before." },
      { name: "Arrives (live)", meaning: "Once the run is on the road: the arrival worked out from the van's last position, or when the stop was done. Planned shows the time first planned." },
      { name: "Cutting it close", meaning: "Arriving within 15 minutes of the window's end." },
      { name: "On time", meaning: "In Planned against actual: the delivery was done inside its window, or within 30 minutes of the planned arrival when it has none." },
    ],
    rules: [
      "Distances are straight lines plus 30% for roads, at the average speed; traffic is not known, so arrival times are a guide.",
      "Arrival times on the road are worked out again every 2 minutes while the driver's phone shares its location.",
      "Customers are texted by the company's SMS / WhatsApp channels: when the run starts (on the way, about when), when they are next, and again if the arrival slips by more than 30 minutes. Each text goes once; the stop shows what happened. Customers who opted out get none.",
      "The text has a tracking link the customer opens without signing in. It shows about when the van comes and how many stops are before theirs (no map, no van position) and works until 2 days after the run.",
      "A run that is on the road can't be changed.",
      "A run is done when every stop is delivered or returned; it then keeps the km its trip drove. One still open 2 days after its day is closed as it stands.",
      "Each night the company's real speed and minutes a stop are learnt from finished runs of the last 30 days (at least 10 deliveries one after another). New runs plan with them unless you untick Use the speed and minutes a stop learnt from finished runs; the km/h you enter is then used again.",
      "Ask MyTrade can answer when an order will arrive (by delivery order or dispatch number) and how runs went, for people who can view deliveries. On Mondays the morning summary gives last week's on-time share.",
      "Optimise tries a few orders and keeps the shortest one; each minute late counts as 2 km.",
      "A stop without a map pin goes last and has no arrival time. The pin is also set from the first proof of delivery at that address.",
      "Without a start point a run starts at its first stop.",
      "Deleting a run keeps its orders on the vehicle.",
      "Trips at cut-off plans each day once. Orders that come after the cut-off, and runs you delete, are not planned again by the rule for that day. It leaves an order without a map pin, with a weight that isn't known, with a vehicle already chosen, on its way, part delivered or more than 7 days overdue, and skips orders a transporter takes.",
      "Trips at cut-off knows the weekdays you ticked, not public holidays: delete the runs of a holiday.",
    ],
    related: [
      { route: "/driver", label: "Driver Mode" },
      { route: "/customerAddress", label: "Customer Addresses" },
    ],
  },
  {
    id: "delivery-schedule",
    route: "/schedule",
    module: "Delivery",
    title: "Schedule",
    summary: "Plan which vehicle drives which route on which day, between which times.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Schedule a run",
        steps: ["Click Add Schedule.", "Choose the Route and Vehicle, the Scheduled Date, Start Time and End Time.", "Save: it starts as Scheduled."],
      },
      { title: "Close it", steps: ["Click Edit Schedule and set the Status to Completed or Cancelled."] },
      { title: "Find a day's runs", steps: ["Click the Today, Upcoming or Past card, or Filter by Date."] },
    ],
    statuses: [
      { name: "Scheduled", meaning: "Planned." },
      { name: "Completed", meaning: "Done." },
      { name: "Cancelled", meaning: "Not driven." },
    ],
    rules: ["End time must be after start time.", "A schedule is a plan for the vehicle; deliveries are put on a vehicle on the delivery order."],
    related: [
      { route: "/route", label: "Routes" },
      { route: "/vehicle", label: "Vehicles" },
    ],
  },
  {
    id: "delivery-routes",
    route: "/route",
    module: "Delivery",
    title: "Routes",
    summary: "The regular routes your vehicles drive, with where they start and end and how far they are.",
    who: DELIVERY_WHO,
    tasks: [{ title: "Add a route", steps: ["Click Add Route.", "Enter the Route Name, Start Location, End Location and Distance (Km), and save."] }],
    rules: ["Deleting a route keeps it on the schedules that already use it (Delivery Manager)."],
    related: [{ route: "/schedule", label: "Schedule" }],
  },
  {
    id: "customer-addresses",
    route: "/customerAddress",
    module: "Delivery",
    title: "Customer Addresses",
    summary: "Where each customer takes deliveries and gets bills. A new delivery order starts at the customer's default delivery address.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Add an address",
        steps: [
          "Click Add Address and choose the customer.",
          "Choose the Address Type and fill Address Line 1, City, State and Postal Code (Address Line 2, Country and Landmark if useful).",
          "Tick Default Delivery and/or Default Billing, and save.",
        ],
      },
      { title: "See one customer's addresses", steps: ["Use Filter by customer."] },
      {
        title: "Write addresses in one way",
        steps: [
          "Switch on Address clean-up under Company → Smart checks (a company administrator does this).",
          "Click Show in the Addresses to tidy up line above the list. Suggested changes shows for each address what would change and why.",
          "Tick the right ones and click Change ticked addresses. Tick every sure one leaves out those marked check this one: read these before you tick them.",
          "Under To look at, click a customer to open the address, correct it and save.",
          "Without a map pin counts the addresses that routes and arrival times leave out: set the pin on the stop in Delivery Runs.",
        ],
      },
    ],
    fields: [
      { name: "Address Type", meaning: "Shipping, delivery, billing, office, home or other." },
      { name: "Default Delivery", meaning: "The address a new delivery order for this customer starts with." },
    ],
    rules: ["A customer has one default delivery and one default billing address: ticking it on a new address clears it on the old one."],
    related: [
      { route: "/deliveryOrder", label: "Delivery Orders" },
      { route: "/customer-management", label: "Customers" },
    ],
  },
  {
    id: "delivery-vehicles",
    route: "/vehicle",
    module: "Delivery",
    title: "Vehicles",
    summary: "Your delivery fleet: the vehicles put on delivery orders and schedules, and the ones drivers choose in Driver Mode.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Add a vehicle",
        steps: ["Click Add Vehicle.", "Enter the License Plate, Model, Vehicle Type, Capacity (Kg), Load space (m³) if you know it, and Owner; Status Active.", "Choose the Fuel type and enter the tank size and the expected use per 100 km.", "Save."],
      },
      {
        title: "Know when a vehicle needs a service",
        steps: [
          "Switch on Vehicle service forecast under Company → Smart checks.",
          "Under the list, click Show beside Vehicle service forecast, then Note a service: the vehicle, what was done, the day and the odometer.",
          "Enter Due again after in km, in months, or both: whichever comes first counts. Leave both empty next time to keep the same interval.",
          "Read the list: what is overdue comes first, then what is due soon, with the kilometres left and the day expected.",
          "Note repairs too: a vehicle with many repairs lately is pointed out. Enter the cost as an expense in finance.",
        ],
      },
      { title: "Take it off the road", steps: ["Edit it and set the Status to Maintenance or Inactive."] },
    ],
    statuses: [
      { name: "Active", meaning: "In use." },
      { name: "Maintenance", meaning: "In the workshop." },
      { name: "Inactive", meaning: "Not in use." },
    ],
    rules: ["Deleting a vehicle keeps it on old delivery orders and schedules, but it can't be put on new ones or chosen in Driver Mode (Delivery Manager)."],
    related: [
      { route: "/transporter", label: "Transporters" },
      { route: "/vehicle-tracking", label: "Live Tracking" },
      { route: "/fuel", label: "Fuel" },
    ],
  },
  {
    id: "delivery-fuel",
    route: "/fuel",
    module: "Delivery",
    title: "Fuel",
    summary: "What each vehicle was filled with, what it really uses per 100 km, and the entries that look wrong.",
    who: [
      { role: "Delivery Manager / Executive", can: "See, add, change and check fuel entries; deleting needs the delete right." },
      { role: "Driver", can: "Adds fuel in Driver Mode, at the pump." },
    ],
    tasks: [
      {
        title: "Add fuel",
        steps: [
          "Click Add fuel and choose the vehicle.",
          "Enter when it was filled, how much, the amount paid and the odometer.",
          "Leave Filled to the top ticked only if the tank was filled up.",
          "Add the receipt number and a photo of the receipt if you have them, and Save.",
        ],
      },
      {
        title: "Read the real use",
        steps: [
          "What each vehicle uses shows the fuel per 100 km from one full tank to the next, beside the expected use set on the vehicle.",
          "It needs three full tanks with an odometer reading before it can be relied on.",
        ],
      },
      {
        title: "Find a vehicle that uses more than usual",
        steps: [
          "A vehicle whose last two full tanks took at least 20% more per 100 km than the ones before is marked under What each vehicle uses, with how much more it took.",
          "People who can change deliveries also get a bell alert the next morning. It is sent once and closes when the vehicle is back to its usual.",
          "Look at the load, the tyres, the entries and the engine: the page says that it uses more, not why.",
        ],
      },
      {
        title: "Check the doubtful entries",        steps: [
          "Click the To check card to see only those; each says what looks wrong.",
          "Correct the entry with Edit, or click It is right and say why.",
        ],
      },
      {
        title: "Set the CO2 factors",
        steps: [
          "Under CO2 factors, each fuel shows the kg of CO2 one litre, kg or kWh gives, and where the figure comes from.",
          "Click the pencil to enter your own figure with its source and year, for example your country's or your auditor's.",
          "Electric has no built-in figure: enter your grid's. The arrow goes back to the built-in figure.",
          "The Fuel and CO2 report, Delivery Cost and Delivery Runs use these figures.",
        ],
      },
    ],
    rules: [
      "A doubtful entry is always saved: the odometer is lower than before or jumped too far, more than the tank holds, the same receipt twice, or far from the GPS kilometres. It is left out of the real use until it is corrected or marked right.",
      "Fuel added between two full tanks counts in the next full tank.",
      "More than usual needs five full tanks in the last year (three to know the usual, two to compare), the last one at most 45 days old.",
      "Litres for diesel, petrol and hybrid, kg for CNG, kWh for electric.",
      "Amounts are for information and are not posted to finance: book the fuel bill there as usual.",
    ],
    related: [
      { route: "/vehicle", label: "Vehicles" },
      { route: "/driver", label: "Driver Mode" },
    ],
  },
  {
    id: "delivery-transporters",
    route: "/transporter",
    module: "Delivery",
    title: "Transporters",
    summary: "The transport companies you hand deliveries to, with their contact details.",
    who: DELIVERY_WHO,
    tasks: [
      {
        title: "Add a transporter",
        steps: ["Click Add Transporter.", "Enter the Transporter Name, Contact Person, Contact Number, Email and Address; Status Active.", "Save."],
      },
    ],
    statuses: [
      { name: "Active", meaning: "Can be put on delivery orders." },
      { name: "Inactive", meaning: "Kept on old orders; can't be put on new ones." },
    ],
    rules: ["A transporter used by delivery orders or vehicles can't be deleted: mark it Inactive instead."],
    related: [
      { route: "/deliveryOrder", label: "Delivery Orders" },
      { route: "/vehicle", label: "Vehicles" },
    ],
  },
];
