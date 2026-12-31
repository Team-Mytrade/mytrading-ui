import type { HelpRole, HelpTopic } from "../types";

// Who can do what on the HR & Payroll pages (payroll-service SecurityConfig): HRM:APPROVE reads everyone's pay and HR
// records and changes them (payroll runs, rollbacks, payslips, salaries, documents, IT declarations, exits, Gulf files,
// reports); HRM:EXPORT downloads bank files, payslip ZIPs, WPS / Mudad files and IT proofs; HRM:VIEW alone reads only the
// caller's own records. Self-service (own payslips, IT declaration, resignation, documents) is open to every employee.
// The demo HR & Payroll Manager has every right; the Executive has view, create and update.
const HR_ONLY: HelpRole[] = [
  { role: "HR & Payroll Manager", can: "Everything on the page (it needs the HR approve right; downloads need the export right)." },
];

const HR_REPORT_WHO: HelpRole[] = [
  { role: "HR & Payroll Manager", can: "Read and export the report (everyone's pay needs the HR approve right)." },
];

// HRMS (payroll part of the menu) and Payroll Reports
export const HR_TOPICS: HelpTopic[] = [
  {
    id: "employee-documents",
    route: "/employeeDocuments",
    module: "HRMS",
    title: "Documents",
    summary: "Every employee's documents (passport, national ID, work permit, tax ID and more), to verify or reject, preview and download.",
    who: HR_ONLY,
    tasks: [
      {
        title: "Where documents come from",
        steps: ["Employees upload theirs from their own Documents page (the Documents link on their profile): the Document Type and a PDF, JPG or PNG up to 5 MB."],
      },
      { title: "Check one", steps: ["Click Preview (or Download).", "Click Verify, or Reject with the reason."] },
      {
        title: "Fill in the details from the scan",
        steps: [
          "An administrator first ticks Also let AI read employee documents in Company Settings, under AI features.",
          "Open the employee's documents, click Upload Document, and choose the type (a passport, visa or ID card) and the file. Then click Read from the scan.",
          "The document number, issue date and expiry date are filled in. Compare them with the scan, correct them if needed, and click Upload.",
          "Read the notes under the button: they say what couldn't be read, or that the name on the scan isn't the employee's.",
          "For a scan uploaded without its number or expiry date, open the actions in its row (the three dots) and click Read from the scan (sparkles icon). Read it, check the details and click Save.",
        ],
      },
      {
        title: "Let a rule verify those that agree with their scan",
        steps: [
          "An administrator first ticks Also let AI read employee documents in Company Settings, under AI features. Scans are then sent to Anthropic's Claude to be read.",
          "On Documents, click Verify by rule and choose Try: nothing is verified, and the list shows what the rule would have done.",
          "Tick the documents the rule may verify and click Save. Choose On when the list looks right.",
          "A document whose kind, number, dates and name all agree with its scan is verified within a few minutes and marked Verified by the rule. The others stay Pending, with the reason in the list.",
          "Under To look at, open the scans the rule picked and click Looked at.",
        ],
      },
      {
        title: "Expiry dates",
        steps: [
          "When uploading a passport, residence visa, residence ID (Emirates ID, iqama), work permit or licence, enter its Expiry date and Document number.",
          "For one uploaded without a date, click Set expiry date (calendar icon) and enter it as YYYY-MM-DD.",
          "The Expires column shows days left: amber within 30 days, red once expired.",
        ],
      },
    ],
    statuses: [
      { name: "Pending", meaning: "Uploaded, waiting for HR." },
      { name: "Verified", meaning: "Checked by HR, or by the rule when it is marked so." },
      { name: "Rejected", meaning: "Not accepted; upload a new one." },
    ],
    rules: [
      "Exporting the list (PDF, Excel, print) needs the export right; deleting needs the delete right.",
      "A document can be recorded without its file (the number, issue and expiry dates only); add the scan later as a new upload.",
      "The rule shows that a scan agrees with what was entered, not that the document is genuine. It never reads Aadhaar, PAN or certificates.",
      "Read from the scan needs the approve right. Each reading counts as one of your plan's AI uses, and nothing is saved until you click Upload or Save. Aadhaar, PAN and certificates are never read.",
      "A document filled in from its scan is marked Details from the scan while it is Pending. Verify by rule leaves it to HR, because nobody typed the details.",
      "HR (update right), the employee's manager and the employee get a reminder under the bell (and the company's alert channels) at the company's lead times, 60, 30 and 7 days before by default, and when it has expired. Uploading the renewed document with its new date, changing the date, or deleting the document clears it.",
    ],
    related: [{ route: "/employeeRecords", label: "Employees" }, { route: "/expiring-documents", label: "Expiring Documents" }],
  },
  {
    id: "expiring-documents",
    route: "/expiring-documents",
    module: "HRMS",
    title: "Expiring Documents",
    summary: "Employee visas, Emirates IDs, iqamas, labour cards, passports and other documents that have expired or expire soon, with a renewal task for each.",
    who: HR_ONLY,
    tasks: [
      {
        title: "See what needs renewing",
        steps: [
          "Pick a Document Type, a Department or a Days left window (Expired, within 7, 30, 60 or 90 days).",
          "Expired documents show their date in red; the cards count expired, within 7 days, within 30 days and open renewal tasks.",
          "Export Excel downloads the filtered list.",
        ],
      },
      {
        title: "Work a renewal",
        steps: [
          "The daily reminder opens a renewal task with the first reminder.",
          "Click Start renewal (play icon) when it is in hand, and the pencil to note who handles it (PRO, typing centre) and where it stands.",
          "Upload the renewed document with its new expiry date on the employee's documents (folder icon): the task is done and the old copy leaves the list. Mark renewed closes it by hand.",
        ],
      },
      {
        title: "Set the reminders",
        steps: [
          "Click Reminder settings.",
          "Enter the days before expiry, e.g. 90, 60, 30, 7 (up to 6; one more goes on the day it expires).",
          "Choose whether the employee's manager and the employee are reminded too, and whether a renewal task is opened.",
        ],
      },
    ],
    statuses: [
      { name: "Open", meaning: "Reminder sent; renewal not started." },
      { name: "In progress", meaning: "Renewal under way." },
      { name: "Done", meaning: "Renewed (a new copy was uploaded, the date moved later, or marked by hand)." },
      { name: "Cancelled", meaning: "The document was deleted." },
    ],
    rules: [
      "Filter by Department, Location or both. Location is matched ignoring capitals and extra spaces, so “bengaluru ” and “Bengaluru” are one location; different spellings stay apart.",
      "Only documents with an expiry date show here; add the date on HRMS → Documents.",
      "Each reminder goes once; reminders follow the company's own calendar.",
      "An older copy of a document that has a later renewed copy is not reminded again.",
    ],
    related: [{ route: "/employeeDocuments", label: "Documents" }, { route: "/employeeRecords", label: "Employees" }],
  },
  {
    id: "employee-compensation",
    route: "/employeeCompensation",
    module: "HRMS",
    title: "Compensation",
    summary: "How each designation's yearly CTC is split into salary components. The split is used when an employee with that designation is added.",
    who: HR_ONLY,
    tasks: [
      {
        title: "Set a designation's split",
        steps: [
          "Click Add Role Compensation and enter the Designation (e.g. Senior Software Engineer).",
          "Add the components with Add Component: the Component Name (Basic, HRA, Special Allowances…) and its Percentage (%). Save.",
        ],
      },
    ],
    rules: [
      "Basic is a % of the yearly CTC and HRA a % of basic. Other components are kept for reference only.",
      "A change affects employees added from now on; existing employees keep their salary structure.",
      "Provident Fund (India), under the cards, holds the company's PF rules: whether the employer's share is part of the CTC or on top of it, the monthly PF wage limit and the charges to EPFO. It shows for a company in India, and in a Gulf country when some of the staff are on India payroll.",
    ],
    related: [
      { route: "/salaryStructure", label: "Salary Structure" },
      { route: "/employeeRecords", label: "Employees" },
    ],
  },
  {
    id: "salary-structure",
    route: "/salaryStructure",
    module: "HRMS",
    title: "Salary Structure",
    summary: "Each employee's pay in yearly amounts: basic, HRA and other allowances, and the CTC they add up to. Payroll pays one twelfth each month.",
    who: HR_ONLY,
    tasks: [
      {
        title: "Set an employee's pay",
        steps: ["Click Add Structure.", "Choose the Employee and the Effective From date; enter the Basic (yearly), HRA (yearly) and Other Allowances (yearly). Save."],
      },
      { title: "See the totals", steps: ["The cards show the Total CTC Value, Avg Basic (yearly) and Avg Gross / Month; each row shows its gross per year and per month."] },
    ],
    rules: ["Filter by Department, Location or both. Location is matched ignoring capitals and extra spaces, so “bengaluru ” and “Bengaluru” are one location; different spellings stay apart.", "Amounts are yearly; each month's payroll pays one twelfth."],
    related: [
      { route: "/employeeSalary", label: "Salary" },
      { route: "/payrollEngine", label: "Payroll Engine" },
    ],
    flows: ["hire-to-pay"],
  },
  {
    id: "employee-salary",
    route: "/employeeSalary",
    module: "HRMS",
    title: "Salary",
    summary: "Everyone's current salary at a glance: basic and gross, yearly and monthly, from the salary structures.",
    who: HR_ONLY,
    tasks: [{ title: "Read the payroll cost", steps: ["The cards show Employees, Yearly Gross Payroll, Monthly Gross Payroll and Average Monthly Gross.", "Click Refresh after changing a salary structure."] }],
    rules: [
      "This is what each employee is set to earn; Payslips show what was actually paid.",
      "Each salary is shown in its own currency. When salaries are in more than one, the cards have a figure for each; they are never added together.",
    ],
    related: [
      { route: "/salaryStructure", label: "Salary Structure" },
      { route: "/employeePayslips", label: "Payslips" },
    ],
  },
  {
    id: "it-declaration",
    route: "/it-declaration",
    module: "HRMS",
    title: "IT Declaration",
    summary: "India: each employee chooses their income-tax regime and declares their deductions with proofs; HR approves them, and only approved amounts reduce the tax payroll deducts.",
    who: [
      { role: "Every employee", can: "Fill in and submit their own declaration for the financial year." },
      { role: "HR & Payroll Manager", can: "Review everyone's declarations: approve or reject items, verify proofs, lock for payroll, download proofs." },
    ],
    tasks: [
      {
        title: "Declare (employee)",
        steps: [
          "Choose the Financial Year and the Tax Regime: Old Regime (claim HRA, LTA, 80C, 80D) or New Regime (lower rates, standard deduction applied by itself). Compare Regimes helps you choose.",
          "Click Add Item for each deduction: the Type, the amount (up to its maximum limit), a description and the proof.",
          "Save as Draft while you collect proofs, then click Submit Declaration and Yes, Submit.",
        ],
      },
      {
        title: "Review (HR)",
        who: "HR & Payroll Manager",
        steps: [
          "Under Declarations to review (tick Only those waiting for HR), open a declaration.",
          "For each item: Verify proof, set the Amount to approve and a Note for the employee, then Approve or Reject.",
          "Click Lock for Payroll when it is final; Unlock lets the employee change it again.",
        ],
      },
    ],
    rules: [
      "HR approves each item; only approved amounts reduce the tax. A changed amount goes back to HR for approval.",
      "A locked declaration can't change: ask HR to unlock it.",
      "It is for people on India payroll, also when their company is in a Gulf country. There, IT Declaration is in the menu only for them, and for HR when some of the staff are on India payroll. On Gulf payroll there is no income tax and nothing to declare.",
      "The tax comparison is indicative; consult a tax advisor for your full situation.",
    ],
    related: [{ route: "/payrollEngine", label: "Payroll Engine" }],
  },
  {
    id: "payroll-engine",
    route: "/payrollEngine",
    module: "HRMS",
    title: "Payroll Engine",
    summary: "Run the month's payroll: add one-off earnings and deductions and the month's attendance, run it (bank transfer file and payslips), post it to the ledger and record the salary payment.",
    who: HR_ONLY,
    tasks: [
      {
        title: "Prepare the month",
        steps: [
          "On Process Payroll, choose the Payroll Month.",
          "Download Templates: the Earnings / Deductions Template and the Attendance Template list the employees still to be paid. Fill them in.",
          "Click Continue to Upload.",
        ],
      },
      {
        title: "Upload the files",
        steps: [
          "Choose One-off earning, One-off deduction or Attendance; for earnings and deductions enter the Name on payslips (e.g. Bonus).",
          "Choose the File and upload it. Remove takes a wrong file out. Click Review.",
        ],
      },
      {
        title: "Run it",
        steps: [
          "Check Employees to pay, Already paid this month and the one-off totals; fix anything under Fix before running payroll.",
          "With no attendance uploaded, tick the box to pay everyone for the full month.",
          "Click Run Payroll for the month: the bank transfer file and payslips are made.",
        ],
      },
      {
        title: "Approve a run (when approval is required)",
        steps: [
          "On Batch History, tick Require approval (and the flag ± change to look at): each run then waits for someone other than who ran it.",
          "Click Review & approve on a run Awaiting approval. Only what needs a look shows employees whose net pay moved by the flag or more, or who were paid last month but not this month.",
          "Click Approve run: the payslips, bank file and books follow. Or Send back, with a note: its salaries are rolled back so it can be run again.",
          "Reopen unlocks an approved run that isn't paid yet, to correct it; it needs approving again.",
        ],
      },
      {
        title: "Let runs like last month's through by themselves",
        steps: [
          "On Batch History, with Require approval ticked, click Steady payroll.",
          "Choose Try, the Largest run and how much the total may differ from last month (3% to start with). Save: every run still waits, and the list shows which ones the rule would have released.",
          "For example, December pays the same 42 people as November and the total is 0.4% higher: Would release. With one new joiner it says Left to a person, and why.",
          "Once you agree with the list, choose On. Released runs show Approved by Payroll rule; approvers hear of each one, and some are put up To look at.",
        ],
      },
      {
        title: "Books and payment",
        steps: [
          "On Batch History, a run shows Waiting for the books until it is posted: click Post to the ledger.",
          "Download Bank Report for the bank transfer file. Its last column, Currency, says what each Net Salary is in; someone paid in two currencies has a row for each.",
          "When the salaries are paid, click Record Payment: Paid on and Paid from. It clears the run's salaries payable.",
        ],
      },
      {
        title: "Close a paid month (Super Admin)",
        steps: [
          "On Batch History, Month close lists each month with a payroll run and whether it is Open or Closed.",
          "A Super Admin clicks Close month once no run of the month waits for approval.",
          "To correct a closed month, a Super Admin clicks Reopen… and says why, makes the change, then closes it again.",
        ],
      },
    ],
    rules: [
      "While a month is closed, nobody can run payroll for it, roll back or reopen its runs, or upload or remove its files; viewing, payslips, the books and recording the payment still work.",
      "The attendance file needs 'working days' and 'lop days' columns, the earnings / deductions file an 'amount' column: start from the downloaded template.",
      "An employee is paid once a month; those already paid are left out of a new run.",
      "Employees serving notice are held out of the regular payroll from the month before their last working day; Full & Final pays them.",
      "Sales commission sent to payroll shows on the payslip as Sales commission.",
      "Steady payroll never releases a run made by the person who switched it on, nor one with anyone new, leaving, missing or with unpaid days, an unusual part of pay, or bank details changed since last month's pay. A month sent back once is approved by a person.",
      "Instalments of loans and salary advances (Loans & Advances) are taken by themselves, within the country's limit; Review shows their total.",
      "A run that pays in more than one currency has a total for each, on Batch History, in the review and in the messages to approvers. For example QAR 15,500.50 · ₹104,500.00, never one sum. A salary paid in another currency last month isn't compared with this month's: the review marks it Paid in … last month.",
    ],
    related: [
      { route: "/employeePayslips", label: "Payslips" },
      { route: "/gulfPayFiles", label: "Gulf Pay Files" },
      { route: "/journalEntries", label: "Journal Entries" },
    ],
    flows: ["hire-to-pay"],
  },
  {
    id: "payslips",
    route: "/employeePayslips",
    module: "HRMS",
    title: "Payslips",
    summary: "Each month's payslips: gross, deductions and net pay per employee, to view and download.",
    who: [
      { role: "HR & Payroll Manager", can: "Everyone's payslips: generate them again, roll back an employee's month, download ZIPs." },
      { role: "Every employee", can: "Only their own payslip." },
    ],
    tasks: [
      { title: "Find a month", steps: ["Choose the Payroll month; View Details shows the salary breakdown."] },
      { title: "Download", steps: ["Click Download Payslip on the row.", "Download Range (ZIP): choose From Month and To Month for one ZIP of payslips (needs the export right)."] },
      { title: "Make them again", who: "HR & Payroll Manager", steps: ["Click Generate Payslips and choose the month: the month's payslips are made again."] },
      {
        title: "Have payslips in English and Arabic",
        who: "HR & Payroll Manager",
        steps: [
          "Click Generate Payslips, choose the month and set Payslip language to English and Arabic: the month's payslips are made again with the Arabic next to the English, and every later run's come out the same way.",
          "For the company's Arabic name and address, fill in Registered name in Arabic and the address in Arabic in the company settings. For an employee's, open the employee and fill in Name in Arabic under Gulf payroll details.",
          "Emails with these payslips are in both languages too.",
        ],
      },
      {
        title: "Email them",
        who: "HR & Payroll Manager",
        steps: [
          "Click Email Payslips: they go to each employee's official email (else personal). Only payslips of approved runs are sent.",
          "Tick Password-protect emailed payslips if wanted (the email says how the password is formed, never the password), and Email each run's payslips automatically to send them as they are made.",
          "Choose employees and click Email selected; Resend failed retries the ones that didn't go.",
        ],
      },
      {
        title: "Undo an employee's month",
        who: "HR & Payroll Manager",
        steps: ["Click Rollback on the row: the payslip is removed and the run's bank transfer file no longer lists them. Run payroll again to pay them."],
      },
    ],
    statuses: [
      { name: "Processed", meaning: "Paid in a payroll run." },
      { name: "Draft", meaning: "Not run yet." },
    ],
    rules: [
      "Each salary is shown in the currency it is paid in. When a month has salaries in several currencies, Total Disbursement gives one figure for each, never added together, and the Excel file has a Currency column.",
      "India payslips show the employee's UAN and PF number, all but the last 4 characters hidden, when they are filled in on the employee; Gulf payslips have neither.",
      "Amounts are in the currency the salary is paid in, which can differ from the company's for staff in another country.",
      "In Arabic, the usual pay lines (basic, housing, transport, overtime, gratuity, pension, loan instalment and so on) are translated; a line your company named itself is shown as typed.",
    ],
    related: [{ route: "/payrollEngine", label: "Payroll Engine" }],
    flows: ["hire-to-pay"],
  },
  {
    id: "payroll-statements",
    route: "/payrollStatements",
    module: "HRMS",
    title: "Payroll statements",
    summary: "The company's pay for the financial year: every earning, deduction and employer contribution by month, with the employees behind each figure. For India also the company's provident fund and income tax.",
    who: [{ role: "HR & Payroll Manager", can: "Everything on the page (it needs the HR approve right). Finance approvers can read the provident fund and TDS figures. Others see only their own statement." }],
    tasks: [
      {
        title: "Read the year",
        steps: [
          "Choose the Financial year at the top, and a Department or Location to narrow it.",
          "The cards show Gross paid, Deductions, Net paid, Employer contributions and Employer cost.",
          "The table lists each pay line with its total and one column per month. Click a group's name (Earnings, Deductions, Employer) to open or close it.",
        ],
      },
      { title: "See who is behind a figure", steps: ["Click any figure: the employees and their amounts open beside the table.", "Click an employee to open their own statement."] },
      { title: "Open one employee", steps: ["Choose them under All employees at the top."] },
      { title: "Get a copy", steps: ["Click Download Excel: the year as filtered on screen."] },
      {
        title: "PF (India)",
        steps: [
          "The PF tab shows each wage month's employee, employer and pension shares, what is due to EPFO and by when.",
          "Open a month to get its ECR file, then click Record challan with the TRRN, the amount and the day it was paid.",
        ],
      },
      { title: "Income tax (India)", steps: ["The Income tax tab shows the year's tax: deducted, paid to the department and still to pay, employees without a valid PAN, and the forecast per employee."] },
    ],
    fields: [
      { name: "Employer cost", meaning: "Gross pay plus the employer's contributions (PF, ESI, pension and benefits)." },
      { name: "Awaiting", meaning: "Salaries in a run that still waits for approval; they are counted once it is approved." },
      { name: "Old system", meaning: "Months brought in from your earlier payroll system." },
    ],
    rules: [
      "Figures come from processed payslips. Each salary counts in the department and location it was paid under.",
      "Months not paid yet show a dash.",
      "The PF and Income tax tabs can be narrowed by department only, not by location.",
      "The PF and Income tax tabs, and their PDFs, are always in rupees, also when your company's currency is another one.",
      "When people are paid in more than one currency, the statement shows one at a time: choose the Currency at the top (the company's own comes first). Amounts in different currencies are never added up. A line below the cards says what was paid in each, and Download Excel has a sheet for each currency.",
    ],
    related: [
      { route: "/employeePayslips", label: "Payslips" },
      { route: "/taxTracker", label: "Tax Tracker" },
      { route: "/payrollSummary", label: "Payroll Summary" },
    ],
  },
  {
    id: "statutory-compliances",
    route: "/statutoryCompliances",
    module: "HRMS",
    title: "Statutory Compliances",
    summary: "India: what a month's payroll owes for provident fund (PF), Employees' State Insurance (ESI), professional tax and income tax, the files for the PF and ESI portals, and which employees still miss a number.",
    who: HR_ONLY,
    tasks: [
      {
        title: "See what a month owes",
        steps: [
          "Choose the month at the top; the page opens on last month.",
          "The cards show the employees paid and the PF, ESI, professional tax and income tax. PF and ESI are the employees' and the company's shares together.",
        ],
      },
      {
        title: "Complete the employees",
        steps: [
          "Tick Only employees with a number missing or not valid.",
          "Click an employee to open them, then enter the UAN (12 digits) or the ESI number (10 digits) on their form.",
        ],
      },
      { title: "Switch PF or professional tax off for someone", steps: ["Clear the box in the PF or Professional tax column. It counts from the next payroll run."] },
      {
        title: "Make the PF return (ECR)",
        steps: ["Click PF return (ECR).", "Fix what is listed under To fix first, or tick the box to make the file without those employees.", "Click Download the ECR file and upload it on EPFO's employer portal."],
      },
      {
        title: "Make the ESI contributions",
        steps: [
          "Click ESI contributions.",
          "Fix what is listed under To fix first, or tick the box to make the sheet without those employees.",
          "Click Download the ESI sheet and upload it under Monthly Contribution on ESIC's employer portal.",
        ],
      },
      {
        title: "Report professional tax by state",
        steps: [
          "Click Professional tax: it shows how many employees paid each amount in each state.",
          "Look at To check: it names employees whose tax isn't what the state's rates give, with the amount taken and the amount due. Correct the difference as a one-off in the next payroll.",
          "Click Download the register and fill in the return on the state's own portal.",
        ],
      },
    ],
    fields: [
      { name: "ESI number", meaning: "The employee's insurance (IP) number from ESIC, 10 digits." },
      { name: "Without wages", meaning: "Employees insured before and without ESI this month: on leave, left, or out of coverage. They are reported once more, with the reason." },
    ],
    rules: [
      "ESI is due while the monthly gross is ₹21,000 or less, or ₹25,000 for a person with a disability (tick it on the employee's form). After a rise above it, ESI goes on, on the whole wage, until the contribution period ends: September or March.",
      "PF and ESI are due by the 15th of the next month.",
      "Professional tax follows the state in the employee's address. MyTrade has rates for Andhra Pradesh, Gujarat, Karnataka, Maharashtra, Telangana and West Bengal (new slabs from October 2026). In Maharashtra women pay nothing up to ₹25,000 a month.",
      "Salaries that still wait for approval are not counted and stop a complete file.",
      "It covers people on India payroll, also when their company is in a Gulf country: there it is in the menu when some of the staff are. People on Gulf payroll are never counted here; their files are under Gulf Pay Files.",
    ],
    related: [
      { route: "/payrollStatements", label: "Payroll statements" },
      { route: "/payrollEngine", label: "Payroll Engine" },
    ],
  },
  {
    id: "company-policies",
    route: "/company-policies",
    module: "HRMS",
    title: "Company Policies",
    summary: "Your company's HR policies in one place, and answers to questions about them: how much leave can be carried over, who approves travel, what happens to unused days.",
    who: [
      { role: "Every employee", can: "Read the published policies and ask about them. Their login must be linked to their employee record (Users page)." },
      { role: "HR & Payroll Manager", can: "Write, publish and delete policies too (it needs the HR approve right)." },
    ],
    tasks: [
      {
        title: "Ask a question",
        steps: [
          "Type it under Ask about the policies, in English or Arabic, and click Ask.",
          "The answer comes with the sentences of the policy it rests on, under From the policies. Click a policy's title to read all of it.",
          "When your own records help, your leave, your last two months' pay or your loans show below the answer.",
        ],
      },
      {
        title: "Add a policy",
        who: "HR & Payroll Manager",
        steps: [
          "Click Add a policy, give it a Policy title and paste the Policy text from your handbook.",
          "Leave Published unticked to keep it as a draft only HR sees, or tick it, and click Save.",
          "Edit changes it later; Delete takes it away for good.",
        ],
      },
    ],
    rules: [
      "An answer is only given with a sentence that is really in a policy. When the policies don't clearly say, the page says so: ask HR.",
      "The AI gets your question and the published policies. It doesn't get your name, leave, pay or loans: those cards come straight from your records, and only you see them. Don't write private details in the question.",
      "Numbers in an answer that aren't in the policies are pointed out. The policy itself counts, and HR decides.",
      "On Your last pay, shaded lines differ between the last two paid months: they show why the pay changed.",
      "Each question is one AI use of the company's monthly allowance; a person can ask 20 a day. AI must be on in Company Settings. Without it the policies can still be read.",
      "A policy can have 50,000 characters, all published ones together 150,000. Questions aren't kept, and HR doesn't see them.",
    ],
    related: [
      { route: "/att_selfService", label: "My Attendance", why: "Your leave and requests" },
      { route: "/mySalary", label: "My Salary" },
    ],
  },
  {
    id: "my-expenses",
    route: "/myExpenses",
    module: "HRMS",
    title: "My Expenses",
    summary: "Claim back what you paid for the company yourself: photograph the receipts, send the claim to finance and follow it until it is paid.",
    who: [{ role: "Every employee", can: "Their own claims. Their login must be linked to their employee record (Users page)." }],
    tasks: [
      {
        title: "Claim an expense",
        steps: [
          "Click New claim and say what the claim is for.",
          "Click Add receipts: take a photo of each receipt, or choose photos and PDFs. Each file becomes an expense.",
          "Click Fill in from the receipts to have AI read the date, amount and shop (shown when AI is set up; each file is one AI use). Then check every expense: date, kind, what it was for, amount and currency.",
          "Click Send to finance. Save draft keeps it for later; so does Back.",
        ],
      },
      {
        title: "Claim something paid in another currency",
        steps: ["Choose the receipt's Currency. If you know what your card was charged, enter it under Charged to you; otherwise the company's rate of that day is used."],
      },
      {
        title: "Change or send a claim again",
        steps: [
          "While it is With finance, open it and click Take it back.",
          "When it is Not approved, open it, read finance's reason, correct it and send it again. It keeps its number.",
        ],
      },
    ],
    rules: [
      "Only you and finance see your claims. Finance doesn't see a draft.",
      "When the company has an expense policy, What the company pays back shows its limits. If an expense doesn't fit, an amber note says why when you send. Correct it, or click Send anyway; finance sees the same note and decides.",
      "Finance may approve less than you claimed; the reason shows on the claim.",
      "You get a notification when it is approved, refused or paid.",
    ],
    related: [{ route: "/mySalary", label: "My Salary" }],
  },
  {
    id: "my-salary",
    route: "/mySalary",
    module: "HRMS",
    title: "My Salary",
    summary: "Your own salary for the year: what your package is made of, each month's pay with its payslip and, on India payroll, the income tax deducted so far and forecast for the months left.",
    who: [{ role: "Every employee", can: "Their own salary, payslips and tax. Their login must be linked to their employee record (Users page)." }],
    tasks: [
      {
        title: "Read your salary",
        steps: [
          "Choose the Financial year at the top (April to March).",
          "The cards show your Yearly CTC, Monthly gross (a full month), Monthly take-home (for the month shown) and Tax for the year.",
          "CTC breakdown lists your fixed pay, the employer PF (inside the CTC or on top of it) and benefits the employer pays, up to the Total CTC. A variable pay target is on top and paid separately.",
        ],
      },
      {
        title: "Look at a month",
        steps: [
          "Under Income tax by month, click a month: A month's pay shows its gross pay, each deduction (provident fund, ESI, professional tax, other deductions, income tax) and the take-home.",
          "When the month has a payslip, View payslip or Download payslip with the icons on that card.",
        ],
      },
      {
        title: "Download several payslips",
        steps: ["Click Payslips (ZIP) and choose Last 3 months, Last 6 months, This financial year or a Custom range (From month, To month). Click Download ZIP."],
      },
    ],
    fields: [
      { name: "Take-home", meaning: "Gross pay less your deductions and income tax: what is paid into your bank." },
      { name: "Forecast", meaning: "A month not paid yet (dashed tile): a full month at today's salary, with the tax left for the year spread evenly over the months left." },
      { name: "Tax for the year", meaning: "Tax deducted so far plus the forecast. The tiles' chips show how each month's tax and take-home changed from the month before." },
    ],
    rules: [
      "The page opens on the latest paid month; click another month to see it.",
      "Amounts are in the currency your salary is paid in, which can differ from your company's. PF and income tax are always in rupees.",
      "If your pay moves to another currency, each month still shows in the one it was paid in, and the first month after the change is marked New currency. On Gulf payroll the year then has a total for each currency.",
      "Paid in two currencies in one year? The YTD statement tab shows one at a time, the latest month's first: choose the other with Currency. A month paid in the other currency carries its code and has no amounts there. They are never added up; Excel has a sheet and the PDF a page for each.",
      "The forecast follows salary revisions, approved IT declarations and the tax regime, as the payroll runs will.",
      "The page follows your own payroll, not your company's country. The steps here are for India payroll. On Gulf payroll it shows the calendar year instead: your annual package, each month's take-home with its payslip, your pension share and the gratuity built up. There is no income tax.",
      "It needs a salary set up by HR. A ZIP skips months without a payslip.",
      "With a loan or salary advance, My loans and advances shows what you still owe and the next instalment.",
      "Where your company allows it, Ask for a loan or advance on that card sends a request to HR. HR's answer shows there and on the bell; Take back withdraws it while it waits.",
    ],
    related: [
      { route: "/employeePayslips", label: "Payslips" },
      { route: "/it-declaration", label: "IT Declaration", why: "Approved deductions lower the tax" },
    ],
  },
  {
    id: "tax-tracker",
    route: "/taxTracker",
    module: "HRMS",
    title: "Tax Tracker",
    summary: "India payroll: the company's income tax (TDS) for the financial year, deducted so far and forecast for the months left, with each employee's salary and tax.",
    who: [{ role: "HR & Payroll Manager", can: "Everyone's tax and salary (it needs the HR approve right). Others see only their own, on My Salary." }],
    tasks: [
      {
        title: "Read the year",
        steps: [
          "Choose the Financial year at the top.",
          "The cards show Tax deducted (up to the last month paid), Forecast, rest of year, Projected tax for the year (with the number of employees) and Take-home paid.",
          "Income tax by month charts April to March, deducted and forecast; Show table gives the figures.",
        ],
      },
      {
        title: "Look at an employee",
        steps: [
          "Under Employees, search by name, code or designation. Each card shows Deducted, Forecast and the Year's tax, the share already deducted and the take-home per month.",
          "Click a card: the employee's salary, months, payslips and tax open as on their My Salary. All employees goes back.",
        ],
      },
    ],
    fields: [
      { name: "Forecast", meaning: "Each month not paid yet: a full month at today's salary, with no one-off amounts, and the tax left for the year spread evenly over the months left." },
      { name: "Projected tax for the year", meaning: "Tax deducted plus the forecast." },
    ],
    rules: [
      "Covers employees on India payroll with a salary structure, highest yearly tax first.",
      "In a Gulf company the page is called Pay Tracker and shows net pay, pension and gratuity for the calendar year. When the staff are on both payrolls, choose Gulf payroll or India payroll at the top; their amounts are never added together.",
      "If Gulf salaries are paid in more than one currency, the Pay Tracker shows one at a time: choose Currency at the top (your company's comes first). Amounts in different currencies are never added together; the line under the cards says what was paid in each. Someone paid in two currencies during the year is listed in both, each time with the months paid in that currency.",
      "The forecast follows salary revisions, approved IT declarations, regime changes and exits, as the payroll runs will.",
    ],
    related: [
      { route: "/mySalary", label: "My Salary" },
      { route: "/it-declaration", label: "IT Declaration" },
      { route: "/payrollEngine", label: "Payroll Engine" },
    ],
  },
  {
    id: "employee-loans",
    route: "/employeeLoans",
    module: "HRMS",
    title: "Loans & Advances",
    summary: "Money lent to employees or paid to them ahead of their salary. Each payroll run takes the instalment from the net pay until nothing is owed, within what the law allows. No interest is charged.",
    who: [
      { role: "HR & Payroll Manager", can: "Record and change everyone's loans (it needs the HR approve right), but not their own." },
      { role: "Every employee", can: "Their own loans, on My Salary; and asking for one there, where the company allows it." },
    ],
    tasks: [
      {
        title: "Give a loan or an advance",
        steps: [
          "Click New loan or advance and choose the Employee. The box shows a full month's pay and how much may be held back in a month.",
          "Choose the Type and Where the money comes from: Paid out from the bank, or Given earlier, before MyTrade (enter what is still owed).",
          "Enter the Amount, the day it was Given on, the Instalment each month and the salary the first instalment comes from. The line below says how many instalments it takes.",
          "Enter the day the Employee agreed in writing (required in the UAE) and click Save.",
        ],
      },
      {
        title: "Let employees ask themselves",
        steps: [
          "Click Employee requests and tick what they may ask for: a salary advance, a loan or both. Both are off until you do.",
          "They ask on My Salary, within the same limits. HR approvers hear of it on the bell, and it waits under Requests from employees.",
          "Approve opens the request: leave it as asked or give less, choose where it is Paid from, and click Approve. The loan is recorded and the employee is told.",
          "Refuse asks why; the employee sees your answer.",
        ],
      },
      {
        title: "Let payroll take the instalments",
        steps: [
          "Run payroll as usual: the review step shows the total under Loans & advances, and the payslip shows Loan instalment or Salary advance recovered.",
          "Rolling a salary back gives its instalment back: it is owed again.",
        ],
      },
      {
        title: "Change or skip an instalment",
        steps: [
          "Click a loan. Change instalment sets another amount or another month for the next one.",
          "Skip a month takes nothing from one salary; the loan lasts a month longer. The arrow beside a skipped month takes it up again.",
        ],
      },
      {
        title: "Record a repayment outside payroll",
        steps: ["Click the loan, then Record a repayment: the Amount, Paid back on and Received in. The arrow beside an entry takes back one recorded by mistake."],
      },
      {
        title: "Write off or cancel",
        steps: [
          "Write off lets go of what is still owed: it becomes a cost of staff.",
          "Cancel the loan is only for one recorded by mistake, while nothing is paid back. Its payout is taken out of the books.",
        ],
      },
    ],
    fields: [
      { name: "Loan / Salary advance", meaning: "Some countries limit loans more tightly (see the rules); an advance only counts towards the limit on everything held back." },
      { name: "Employee agreed in writing on", meaning: "The day the employee signed that the money may be taken from the salary. Keep the paper in their documents." },
      { name: "Not in the books yet", meaning: "Finance could not post the payout, repayment or write-off; the reason is on the loan, and it is tried again by itself." },
    ],
    statuses: [
      { name: "Being paid back", meaning: "Something is still owed." },
      { name: "Closed", meaning: "Paid back, or written off." },
      { name: "Cancelled", meaning: "Recorded by mistake." },
    ],
    rules: [
      "In all, at most half of a month's pay is held back. What doesn't fit stays owed, with a note on the loan.",
      "Saudi Arabia, Qatar and Kuwait: at most 10% of the pay for loans. In Saudi Arabia it can be more with the employee's written agreement.",
      "A leaving employee's full and final settlement takes all that is still owed, as far as the pay goes. Write off or record a repayment for the rest.",
      "An employee has one request waiting at a time, and nobody decides their own.",
      "When asking, the employee agrees to the instalments. For a larger amount or instalment than they asked for, enter the day they agreed to it in writing.",
      "A loan in another currency than the salary is not taken; the payroll review says so.",
      "In the books, loans are on 1540 Loans and advances to employees.",
      "The limits are MyTrade's reading of each country's rules: have your adviser confirm them.",
    ],
    related: [
      { route: "/payrollEngine", label: "Payroll Engine" },
      { route: "/fullAndFinal", label: "Full & Final" },
      { route: "/mySalary", label: "My Salary" },
    ],
  },
  {
    id: "gulf-pay-files",
    route: "/gulfPayFiles",
    module: "HRMS",
    title: "Gulf Pay Files",
    summary: "UAE, Saudi and Qatar payroll files: the UAE's WPS salary file (SIF), sent to the WPS agent from here if you like, with its answer; the Mudad file; Qatar's WPS salary file; and the month's pension and social insurance contributions.",
    who: HR_ONLY,
    tasks: [
      { title: "Choose the company", steps: ["Gulf pay files belong to one company: choose it in Working in at the top."] },
      {
        title: "Register the company",
        steps: [
          "Under Company registrations, enter the UAE MOHRE establishment ID and WPS agent routing code, or the KSA labour office and GOSI establishment numbers, and Save (needs the update right).",
          "For Qatar, enter the establishment ID on the computer card, the bank's short name and the IBAN the salaries are paid from, exactly as registered with the bank for WPS. Fill in a payer only when another company or a person pays the salaries.",
        ],
      },
      {
        title: "Make the files",
        steps: [
          "Choose the Payroll month.",
          "Under Salary files by payroll run, download the WPS file (SIF) for the UAE, the Mudad file for Saudi Arabia or the WPS file (CSV) for Qatar.",
          "Under Pension and social insurance, check each employee's contribution (Saudi Arabia: GOSI; UAE: GPSSA / ADPF; Qatar: GRSIA) and Export Excel.",
        ],
      },
      {
        title: "Pay salaries in Qatar",
        steps: [
          "On each employee, enter the Qatar ID (or the visa number until there is one), the IBAN and the bank's short name, such as QNB.",
          "On this page, look at the run under Salary files by payroll run. What is still missing is listed; the file can be made once nothing is.",
          "Click WPS file (CSV) and upload it on your bank's website. If the bank refuses it, correct what it names and download the file again.",
          "Pay by the 7th: a month's wages fall due on the 1st of the next month, and must be paid through WPS within seven days.",
        ],
      },
      {
        title: "Connect the WPS agent's server",
        who: "HR administrator",
        steps: [
          "Ask your WPS agent (the bank or exchange house) for SFTP, also called host-to-host: the server, a user name, a password or room for your key, the two folders, and the fingerprint of the server's key.",
          "Under UAE: WPS agent's server, click Connect and enter them. To sign in with a key, click Make a key and give the agent the public key shown.",
          "Click Read the server's key and pick the one that matches the agent's fingerprint. If none matches, stop and ask the agent.",
          "Click Test and save. It is saved only if signing in works and both folders open.",
        ],
      },
      {
        title: "Send the salaries to the agent",
        steps: [
          "In the run under Salary files by payroll run, click Send to the agent. Check how many salaries, the total and the agent, then click Send.",
          "The agent's answer is looked for every 10 minutes: Accepted, or Refused with what is wrong and for whom. Correct it and click Send again.",
          "Salaries that come back later (a wrong or closed account, say) are listed on the run, with why. Pay those again outside the file.",
          "An answer that came by email or phone: click Record the answer. A file that can't be read waits under Files from the agent that need you: open it, act on it, then click Dealt with.",
        ],
      },
    ],
    statuses: [
      { name: "Sent, waiting for the answer", meaning: "The agent has the file. The run can't be reopened, rolled back or sent again." },
      { name: "Ask the agent", meaning: "The connection broke while the file was going out. Ask whether it arrived, then record the answer; the run isn't sent again before that." },
      { name: "Accepted by the agent", meaning: "The agent took the file. It pays once your account with it holds the total; record the salary payment then." },
      { name: "Refused by the agent", meaning: "Nothing in it is paid. The reasons are listed; correct them and send the run again." },
      { name: "Not sent", meaning: "The file never reached the agent; send it again." },
      { name: "Cancelled at the agent", meaning: "The agent cancelled it at your request." },
    ],
    rules: [
      "Run the month's payroll first: files are made per payroll run.",
      "Send a run from here or upload its file on the agent's website, never both: the salaries could be paid twice.",
      "Once the agent has accepted every run of the month, Government filings shows Salaries through WPS as filed.",
      "The Mudad workbook follows the usual payroll upload columns; check them against your Mudad template.",
      "Don't save Qatar's file in Excel: the account numbers change. Look at it in Notepad.",
      "Qatar's file explains money held back with a reason code and a note, read from the deductions' names: unpaid days, loans and advances, damage, penalties. Different reasons together go as \"other\", with each of them in the note.",
      "Qatar's file pays into bank accounts only. Pay staff who have a pay card with your bank's own tool.",
      "Basic pay under QAR 1,000, Qatar's minimum wage, is pointed out but doesn't stop the file.",
      "A Qatari who lives in housing the company provides: on the employee, enter Company housing, worth a month (the allowance you would pay instead). It counts for the GRSIA pension with any housing allowance, together up to QAR 6,000; nothing is paid out.",
      "Downloads need the export right.",
    ],
    related: [
      { route: "/payrollEngine", label: "Payroll Engine" },
      { route: "/gratuityProvision", label: "Gratuity Provision" },
    ],
  },

  /* ================= Payroll Reports ================= */
  {
    id: "payroll-summary",
    route: "/payrollSummary",
    module: "Payroll Reports",
    title: "Payroll Summary",
    summary: "A month's payroll in totals: gross, deductions and net, the deductions by kind, and each employee's breakdown.",
    who: HR_REPORT_WHO,
    tasks: [{ title: "Read a month", steps: ["Choose the Payroll month.", "Read the totals and charts, then the Detailed Breakdown (working days and loss of pay days per employee). Export Excel for a copy."] }],
    fields: [
      { name: "Loss of Pay Days", meaning: "Days not paid, from the attendance uploaded for the run." },
    ],
    rules: ["When a month pays in more than one currency, the cards have a total for each and the charts and the breakdown show one at a time: choose it at Charts and breakdown in."],
    related: [
      { route: "/departmentSummary", label: "Department Summary" },
      { route: "/employeePayslips", label: "Payslips" },
    ],
  },
  {
    id: "department-summary",
    route: "/departmentSummary",
    module: "Payroll Reports",
    title: "Department Summary",
    summary: "A month's payroll cost per department: employees, gross cost, deductions and net paid.",
    who: HR_REPORT_WHO,
    tasks: [{ title: "Compare departments", steps: ["Choose the Payroll month.", "Read the Salary Breakdown by Department and the Employee Distribution."] }],
    rules: ["Filter by Location and Group by Department, Location or Department and location. Each salary counts in the location it was paid in (recorded with the salary, like the department); salaries paid before locations were recorded use the employee's current location.", "A department paid in more than one currency has a row for each, and the cards a total for each; choose the chart's currency above it."],
    related: [
      { route: "/payrollSummary", label: "Payroll Summary" },
      { route: "/employeeDepartments", label: "Departments" },
    ],
  },
  {
    id: "department-salary",
    route: "/departmentSalary",
    module: "Payroll Reports",
    title: "Department Salary",
    summary: "Salary cost by department or by employee from the payroll runs, for a month, quarter, year, the year to date or a custom range of months: gross, income tax, net paid and cost to company, with totals.",
    who: HR_REPORT_WHO,
    tasks: [
      {
        title: "Choose the period",
        steps: [
          "Choose the Month, then Month, Quarter or Year (the company's financial quarter or year holding the month, up to it), or Year to date (from April of that financial year up to the month).",
          "Or choose Custom and pick the first and last month (up to 24 months).",
          "Keep All departments, or choose one department to see only it, with its people open.",
        ],
      },
      {
        title: "Read it",
        steps: [
          "The cards show Employees paid, Gross pay, Net paid (with the income tax) and Cost to company.",
          "Cost to company by department shows each department's share; click a slice or a name to open that department in the table.",
          "By department: click a department to show or hide its employees, each with their yearly CTC; the last row is the grand total.",
          "By employee: one list of everyone paid, with their department and the grand total; click a column heading to sort by it.",
          "For more than one month, tick Show months and choose the Amount: one column per month, then the total, in either view; a month without a salary shows –.",
          "Click Export for an Excel workbook of the view on screen, with its totals.",
        ],
      },
    ],
    fields: [
      { name: "Cost to company", meaning: "Gross pay plus the employer's PF and ESI." },
      { name: "Avg yearly CTC", meaning: "The average yearly CTC of the department's employees whose CTC is in the currency shown." },
    ],
    rules: [
      "Filter by Location as well as Department, and Group by Department, Location or Department and location. Each salary counts in the location it was paid in (recorded with the salary, like the department); salaries paid before locations were recorded use the employee's current location.",
      "Each salary counts in the department it was paid under, so someone who moved department in the period has a row in each.",
      "Periods are whole months, as salaries are paid by month.",
      "Only months with a payroll run count; a month without one shows nothing.",
      "With more than seven departments, the smallest are put together as Other in the chart.",
      "When people are paid in more than one currency, the page shows one at a time: choose the Currency at the top (the company's own comes first). Amounts in different currencies are never added up. A line below the cards says what was paid in each, and the export has a sheet for each currency.",
    ],
    related: [
      { route: "/departmentSummary", label: "Department Summary" },
      { route: "/payrollSummary", label: "Payroll Summary" },
    ],
  },
  {
    id: "gratuity-provision",
    route: "/gratuityProvision",
    module: "Payroll Reports",
    title: "Gratuity Provision",
    summary: "What each Gulf employee would get as end-of-service gratuity if the company ended their employment on a date: the provision to hold in the books.",
    who: HR_REPORT_WHO,
    tasks: [{ title: "Work it out", steps: ["Choose As of (the date).", "Read each employee's service, wage and gratuity owed. Export Excel for the accounts."] }],
    rules: [
      "Counted from the first day, with no resignation cut. UAE and Qatar: on basic pay; Saudi Arabia: on the actual wage.",
      "Qatar: three weeks' basic pay for every year of service, part years too. Unpaid leave isn't taken off the service.",
      "National employees in a pension fund are left out.",
      "An amount marked Approximate has a note saying why (point at it).",
    ],
    related: [
      { route: "/exitApprovals", label: "Exit Approvals", why: "The actual settlement at exit" },
      { route: "/gulfPayFiles", label: "Gulf Pay Files" },
    ],
  },
  {
    id: "exit-management",
    route: "/exit-management",
    module: "Payroll Reports",
    title: "Exit Management",
    summary: "Your own resignation: submit it, follow its steps and withdraw it if you change your mind.",
    who: [{ role: "Every employee", can: "Their own resignation. HR reviews it on Exit Approvals." }],
    tasks: [
      {
        title: "Resign",
        steps: [
          "Click Start Resignation and enter the Resignation Date. The Notice Period (days) comes from your company's rules, and the Last Working Date (LWD) from them.",
          "To leave earlier, enter the Proposed LWD: the Notice recovery days show what isn't served (recovery may apply, subject to HR approval).",
          "Add the reason and the Comment / handover details, then Submit Resignation: it goes to HR for approval.",
        ],
      },
      { title: "Follow it", steps: ["Exit Steps shows where it is; Request History lists your earlier resignations."] },
      { title: "Change your mind", steps: ["Click Withdraw Resignation, say why (optional) and Confirm Withdrawal. It waits for HR."] },
    ],
    related: [{ route: "/exitApprovals", label: "Exit Approvals" }],
  },
  {
    id: "exit-approvals",
    route: "/exitApprovals",
    module: "Payroll Reports",
    title: "Exit Approvals",
    summary: "Employees' resignations from request to relieving: approve or reject, notice period, clearance, final settlement and completing the exit.",
    who: HR_ONLY,
    tasks: [
      {
        title: "Decide",
        steps: [
          "Click Details / Edit to check the request and change the Last working day, Reason, How the employment ended, Unused annual leave (days) or Exit interview notes.",
          "Click Approve, or Reject with the reason.",
        ],
      },
      { title: "Notice period", steps: ["Click Start notice on an approved resignation."] },
      { title: "A withdrawal request", steps: ["Click Accept withdrawal or Decline."] },
      {
        title: "Set the full and final terms",
        steps: [
          "In Details / Edit, under Full & final settlement: decide the Unserved notice (Recover from the employee, Pay in lieu to the employee, or Waive), with the Days and a Remark. The suggestion follows how the employment ended.",
          "Add a Severance if due: months of gross or basic pay, or a fixed amount, paid With the F&F or Monthly after exit (in instalments).",
          "Add any Other earnings / deductions (e.g. pending bonus, asset not returned): Name, Earning or Deduction, Amount, Taxable. Click Save settlement terms.",
        ],
      },
      {
        title: "Finish the exit",
        steps: [
          "Click Clearance done once assets are handed back.",
          "Pay the settlement on Full & Final (it marks the settlement done); or click Settlement done once the last month's pay is processed. For Gulf employees, Statement shows the end-of-service gratuity and the final pay.",
          "From the last working day, click Complete exit: the employee is relieved and their login is switched off.",
        ],
      },
    ],
    fields: [
      { name: "How the employment ended", meaning: "Gulf: decides the end-of-service gratuity (Saudi Arabia: a resignation earns part of it; Saudi Arabia and Qatar: a dismissal for misconduct earns nothing). Elsewhere: decides what is suggested for unserved notice and when the full and final settlement falls due." },
      { name: "Unused annual leave (days)", meaning: "Gulf: paid with the final pay, a day being the monthly wage / 30. Elsewhere: encashed with the full and final settlement. Use the Attendance balance fills it in." },
    ],
    statuses: [
      { name: "Submitted / Under review", meaning: "Waiting for a decision." },
      { name: "Approved", meaning: "Accepted; start the notice period." },
      { name: "Notice period", meaning: "Serving notice until the last working day." },
      { name: "Rejected", meaning: "Not accepted." },
      { name: "Withdrawn", meaning: "The employee withdrew and HR accepted." },
      { name: "Completed", meaning: "Relieved; the login is off." },
    ],
    rules: [
      "Complete exit needs clearance and settlement done, and the last working day reached.",
      "What the employee still owes on Loans & Advances is taken with the settlement by itself: add no line for it.",
    ],
    related: [
      { route: "/exit-management", label: "Exit Management" },
      { route: "/fullAndFinal", label: "Full & Final" },
      { route: "/gratuityProvision", label: "Gratuity Provision" },
    ],
  },
  {
    id: "full-and-final",
    route: "/fullAndFinal",
    module: "Payroll Reports",
    title: "Full & Final",
    summary: "Pay leaving employees: the months held back while they serve notice, plus their settlement lines (notice, severance, leave encashment, other earnings and deductions), once due.",
    who: HR_ONLY,
    tasks: [
      {
        title: "Pay what is due",
        steps: [
          "Under Leaving employees, check who is Due now (Not due yet and Action needed show the others). Decide anything missing on Exit Approvals first.",
          "Tick the employees (Select all due) and click Run F&F: a payroll batch and its bank sheet are made.",
          "Click Download bank sheet for the transfer. When runs need approval, it waits for approval on Payroll Engine and the bank sheet is released once approved.",
        ],
      },
      { title: "See what was paid", steps: ["Paid settlements lists each run with its employees, net and payslips."] },
    ],
    rules: [
      "Employees serving notice are held out of the regular payroll from the month before their last working day; their held months are paid here.",
      "Paying here records the exit's settlement as done.",
      "Loans and advances still owed (Loans & Advances) are taken from the pay by themselves, as far as it goes; the rest stays owed.",
    ],
    related: [
      { route: "/exitApprovals", label: "Exit Approvals" },
      { route: "/payrollEngine", label: "Payroll Engine" },
    ],
  },
];
