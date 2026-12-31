import type { HelpRole, HelpTopic } from "../types";

// Who can do what on the Attendance pages (attendance-service SecurityConfig): punching, own leave, regularization and
// on-duty requests and the calendars are self-service, open to every employee whose login is linked to their employee
// record. ATTENDANCE:APPROVE decides requests (never one's own: ApproverCheck) and adjusts leave balances. Shift Master,
// Shift Roster, Attendance Policy and Leave Policy Master need ATTENDANCE:ADMIN (menu). The demo Attendance Manager has
// every right; the Executive has view, create and update.
const SELF_WHO: HelpRole[] = [
  { role: "Every employee", can: "Their own attendance, leave and requests. Their login must be linked to their employee record (Users page)." },
];

const APPROVER_WHO: HelpRole[] = [
  { role: "Attendance Manager", can: "Approve or reject everyone's requests except their own (needs the Attendance approve right)." },
];

const ADMIN_WHO = (what: string): HelpRole[] => [
  { role: "Attendance Manager", can: `${what} (needs the Attendance admin right).` },
];

const TEAM_WHO: HelpRole[] = [
  { role: "Attendance Manager", can: "See everyone's attendance (needs the Attendance approve right); exporting needs the export right." },
];

const MONTH_LOCK_RULE = "Not in a month closed on Month Close: its days refuse punches, regularizations, on-duty and leave until it is unlocked.";

// The three approval pages share one desk
const approvalTasks = (what: string) => [
  {
    title: "Decide a request",
    steps: [
      `Pending lists the ${what} waiting for a decision; View shows one in full.`,
      "Click Approve on the row (a remark is optional), or Reject with the reason.",
      "Approved and Rejected list what was decided.",
    ],
  },
  {
    title: "Decide from the email",
    steps: [
      "When a request arrives you get an email with Approve, Reject and View request buttons (if your company emails approvals: Notification settings).",
      "Approve is done as soon as the page opens; you sign in first if you aren't already. Reject asks for the reason first.",
      "A request already decided shows who decided it and when; one that isn't yours to decide says why.",
    ],
  },
];

const APPROVAL_STATUSES = [
  { name: "Pending", meaning: "Waiting for a decision." },
  { name: "Approved", meaning: "Accepted; the attendance calendar shows it." },
  { name: "Rejected", meaning: "Not accepted; the reason shows to the employee." },
];

const APPROVAL_RULES = ["Nobody can approve or reject their own request: it shows as Your own request.", "A rejection needs the reason."];

// Attendance (menu: Attendance)
export const ATTENDANCE_TOPICS: HelpTopic[] = [
  /* ================= My attendance ================= */
  {
    id: "my-attendance",
    route: "/att_selfService",
    module: "Attendance",
    title: "My Attendance",
    summary: "Your day at a glance: clock in and out, apply for leave, raise requests and see your attendance calendar.",
    who: SELF_WHO,
    tasks: [
      { title: "Start and end your day", steps: ["Click Clock In when you start and Clock Out when you finish."] },
      {
        title: "Apply for leave",
        steps: ["Click Apply Leave (or + Apply on a leave type).", "Choose the Leave Type, the From Date and To Date and add a reason, then Submit Request."],
      },
      { title: "Raise a request", steps: ["Under Raise Request For, choose On duty (client and site visits), Attendance regularization (missed check-ins / outs), Apply leave or Comp off (a weekly off or holiday you worked)."] },
      {
        title: "Request comp off",
        steps: [
          "Under Raise Request For choose Comp off, click Request on My comp offs, or click a worked weekly off or holiday on the calendar and Request comp off for this day.",
          "Pick the Day worked, Full day or Half day, and the reason, then Send request. Your reporting manager decides; My comp offs shows it, and you can Withdraw it while it waits.",
        ],
      },
      { title: "See a day", steps: ["In the Attendance Calendar, click a day (or Pick a date) for its punches and status."] },
    ],
    rules: [
      "On a day of approved full-day leave you can't clock in (On leave today).",
      "No leave policy assigned? Ask HR to assign one before applying.",
      "Comp off is for a weekly off or holiday you worked (with a check-in that day), within the leave policy's request window (30 days unless HR set another). Forgot to punch that day? Regularize it first. Some companies credit it by themselves some days later: you then get a message, and don't need to ask.",
    ],
    related: [
      { route: "/att_punch", label: "Attendance Punch" },
      { route: "/att_leaveRequest", label: "Leave Requests" },
      { route: "/att_holidayCalendar", label: "Holiday Calendar" },
    ],
  },
  {
    id: "attendance-punch",
    route: "/att_punch",
    module: "Attendance",
    title: "Attendance Punch",
    summary: "Record your check-in and check-out with where you are working from; every punch is listed below.",
    who: SELF_WHO,
    tasks: [
      { title: "Punch", steps: ["Choose the Attendance Mode: Office, Work from home, Hybrid or On duty.", "Click CHECK-IN when you start and CHECK-OUT when you finish."] },
      { title: "See your punches", steps: ["Attendance History lists them; filter All, Check-Ins or Check-Outs."] },
      {
        title: "Punch without a connection",
        steps: [
          "On site with no signal, click Take a photo and take one of yourself.",
          "Click CHECK-IN or CHECK-OUT as usual: the punch is kept on the phone with the time, your location and the photo.",
          "When the phone has a connection again, open MyTrade: kept punches are sent by themselves. Punches taken offline shows how each went.",
        ],
      },
    ],
    rules: [
      "Your location is read from this device when you punch; the server records the IP address and device.",
      "A punch taken without a connection counts from the time it was taken, not when it reaches the server. It is never lost.",
      "It is kept for your manager to check, instead of counting at once, when: the phone's clock was ahead, it was sent more than 3 days later, the day was already closed or locked, you were outside the office area or had no location where the office needs one, you were on leave, or it doesn't fit your other punches (two check-ins in a row).",
      "Kept punches are sent in the order they were taken; while one waits, a new punch waits behind it. The Sync page lists them with the other things this phone keeps.",
      "Your manager decides a punch kept to check on Offline Punches; a refusal shows here with its note.",
      "Photos are kept 90 days.",
      "Punching needs an attendance policy (yours, or the company default).",
      "On a night shift, the check-out after midnight closes the day before.",
      "You can't check in on a day of approved full-day leave; a half-day leave is fine.",
      MONTH_LOCK_RULE,
    ],
    related: [{ route: "/att_selfService", label: "My Attendance" }],
  },
  {
    id: "leave-requests",
    route: "/att_leaveRequest",
    module: "Attendance",
    title: "Leave Requests",
    summary: "Apply for leave and follow your requests. Leave costs working days only.",
    who: SELF_WHO,
    tasks: [
      {
        title: "Apply",
        steps: [
          "Pick the dates on the calendar (double click a date for a single day), or enter the From Date and To Date.",
          "Choose the Leave Type and the Day Portion: Full Day, First half or Second half.",
          "Add your reason and submit.",
        ],
      },
      { title: "Withdraw", steps: ["Open Request History and click Withdraw on a pending request, or an approved one that hasn't started yet."] },
      {
        title: "Cancel an approved leave that needs approval",
        steps: [
          "When your leave policy says so, an approved leave shows Request cancellation instead of Withdraw (also once it has started).",
          "Give the reason and Send to approver. The leave stays approved, with its days, until your approver agrees.",
          "While it waits it shows Cancellation pending; Withdraw cancellation takes the request back.",
        ],
      },
    ],
    statuses: [
      { name: "Pending", meaning: "Waiting for approval." },
      { name: "Approved", meaning: "Granted; the days come off your balance." },
      { name: "Rejected", meaning: "Not granted; the approver's reason shows." },
      { name: "Cancelled", meaning: "Withdrawn." },
    ],
    rules: [
      "Working days only: weekly offs and holidays are not counted. A half day counts 0.5.",
      "Your leave policy must cover the dates; no leave before your joining date.",
      "Your company may let a rule approve short leave: then your request is approved as soon as you submit it.",
      MONTH_LOCK_RULE,
      "A cancellation that is approved gives the days back; a rejected one keeps the leave, with the approver's reason.",
    ],
    related: [
      { route: "/att_attendanceApproval", label: "Leave Approvals" },
      { route: "/att_leavePolicy", label: "Leave Policy Master" },
    ],
  },
  {
    id: "attendance-regularization",
    route: "/att_timesheetManagement",
    module: "Attendance",
    title: "Attendance Regularization",
    summary: "Correct a day you forgot to punch, or punched wrongly: give the right check-in and check-out times and the reason.",
    who: SELF_WHO,
    tasks: [
      {
        title: "Correct a day",
        steps: [
          "Pick the day to correct (days with a missing punch are marked in red; double click a date for just that day). View Punches shows what was recorded.",
          "Enter the Check in and Check out times and the reason (e.g. Biometric was down, punched in the register). Submit.",
        ],
      },
      { title: "Withdraw", steps: ["In the history, click Withdraw on a pending request."] },
    ],
    statuses: [
      { name: "Pending", meaning: "Waiting for approval." },
      { name: "Approved", meaning: "The day now uses the corrected times." },
      { name: "Rejected", meaning: "Not accepted." },
      { name: "Cancelled", meaning: "Withdrawn." },
    ],
    rules: ["Past days only. Weekly offs and holidays (in grey) are picked one at a time, e.g. to claim comp off for a day you worked without punching.", "Your attendance policy must allow regularization.", MONTH_LOCK_RULE],
    related: [{ route: "/att_regularizationApproval", label: "Regularization Approvals" }],
  },
  {
    id: "on-duty-requests",
    route: "/att_requests",
    module: "Attendance",
    title: "On-Duty Requests",
    summary: "Ask to be marked present while working away from the office: an on-duty visit (client or site) or work from home.",
    who: SELF_WHO,
    tasks: [
      {
        title: "Request",
        steps: [
          "Choose the Request Type: On duty visit or Work from home, and the From Date and To Date.",
          "On duty: the Client Name, Visit Location and Visit Purpose. Work from home: what you will work on (Task ID optional).",
          "Enter the reason (and remarks), then click Review days & times: check each day's shift and working times. Weekly offs and holidays are left out unless you tick them.",
          "Submit.",
        ],
      },
      { title: "Follow or withdraw", steps: ["My Requests lists them; Withdraw request takes back a pending one."] },
    ],
    statuses: [
      { name: "Pending", meaning: "Waiting for approval." },
      { name: "Approved", meaning: "The days are marked on duty or work from home." },
      { name: "Rejected", meaning: "Not accepted." },
      { name: "Cancelled", meaning: "Withdrawn." },
    ],
    rules: [
      "Forgot to punch? Use Attendance Regularization instead.",
      "Your attendance policy must allow on duty / work from home.",
      "Not on days of approved or pending full-day leave.",
      MONTH_LOCK_RULE,
    ],
    related: [{ route: "/att_onDutyApproval", label: "On-Duty Approvals" }],
  },
  {
    id: "holiday-calendar",
    route: "/att_holidayCalendar",
    module: "Attendance",
    title: "Holiday Calendar",
    summary: "The company's holidays per year. Holidays on an active calendar don't count as leave days or absences.",
    who: [
      { role: "Every employee", can: "See the holidays." },
      { role: "Attendance Manager", can: "Create calendars and manage their holidays (needs the Attendance admin right)." },
    ],
    tasks: [
      { title: "See the holidays", steps: ["Choose the Year and the calendar; click a date to inspect it."] },
      {
        title: "Set up a year",
        steps: [
          "Click Create Calendar: the Calendar Code, Calendar Name, Calendar Year, Status and Description.",
          "Click Manage Holidays and Add Holiday Row for each holiday: its name, date and type (National, State or Festival). Validate Duplicates checks for repeats.",
          "Next year: Duplicate Calendar for Next Year, then adjust the dates.",
        ],
      },
    ],
    rules: [
      "Calendar codes are unique within your company.",
      "Only active calendars count.",
      "Like the other My attendance pages, it opens only for logins linked to an employee record.",
    ],
    related: [
      { route: "/att_leaveRequest", label: "Leave Requests" },
      { route: "/att_attendanceTracking", label: "Attendance Tracking" },
    ],
  },

  /* ================= Approvals ================= */
  {
    id: "manager-leave-dashboard",
    route: "/att_leaveManagerDashboard",
    module: "Attendance",
    title: "Manager Leave Dashboard",
    summary: "Your team's leave at a glance, the queues waiting for a decision, and manual changes to leave balances.",
    who: APPROVER_WHO,
    tasks: [
      { title: "See the team", steps: ["The cards show Team Members, Pending Approvals, Team On Leave Today and Team Leaves Starting This Week."] },
      { title: "Work the queues", steps: ["Under Pending Approval Queues, click Open queue for leave, regularization or on-duty requests."] },
      {
        title: "Adjust a balance",
        steps: ["Click Adjust Leave Balance: choose the Employee and Leave type, enter the days (e.g. 2 or -1) and the reason (e.g. Compensatory off for working on 12 Oct).", "The Leave Adjustments Log keeps every change."],
      },
    ],
    rules: ["Team figures need your login linked to your employee record; the approval queues cover the whole company."],
    related: [
      { route: "/att_attendanceApproval", label: "Leave Approvals" },
      { route: "/att_regularizationApproval", label: "Regularization Approvals" },
      { route: "/att_onDutyApproval", label: "On-Duty Approvals" },
    ],
  },
  {
    id: "leave-approvals",
    route: "/att_attendanceApproval",
    module: "Attendance",
    title: "Leave Approvals",
    summary: "Leave requests waiting for a decision, and the ones already decided.",
    who: APPROVER_WHO,
    tasks: [
      ...approvalTasks("leave requests"),
      {
        title: "Decide a cancellation",
        steps: [
          "Cancellation requests lists employees asking to cancel an approved leave (when their leave policy wants that approved).",
          "Approve cancels the leave and gives the days back; Reject keeps the leave and tells the employee why.",
        ],
      },
      {
        title: "See whether enough people stay",
        steps: [
          "Switch on Leave cover under Company → Smart checks (a company administrator does this).",
          "Open a pending request. A green box means enough people stay; an amber one names the group that is short, and the days.",
          "Others who asked for the same days and still wait are named too, so you can decide them together.",
          "If other dates are offered, reject with a reason that names them, and the employee can ask again. Or approve as it is: the check stops nothing.",
        ],
      },
      {
        title: "Let a rule approve short leave",
        steps: [
          "Click Leave rule (attendance administrators only). It is off until someone switches it on.",
          "Choose the leave types, the most working days of one leave, how many days ahead it must be asked for, and how much of the team may be away on one day.",
          "Start with Try: nothing is approved by the rule, and the list shows which leave it would have approved. Then switch it to On.",
          "With On, leave that keeps to the limits is approved as it is asked for. The manager is told, and Approved shows it as Approved by the rule. Other leave waits, and the list says why.",
          "Now and then the rule picks an approved leave To look at: check it and click Looked at.",
        ],
      },
    ],
    statuses: APPROVAL_STATUSES,
    rules: [...APPROVAL_RULES, "The leave rule never approves unpaid leave, leave with a document, days that were rejected before, or more days than the employee has left. It switches itself off when the person who switched it on is no longer an attendance administrator.", "Approved leave comes off the employee's balance.", "The approver of the leave also decides its cancellation."],
    related: [
      { route: "/att_leaveManagerDashboard", label: "Manager Leave Dashboard" },
      { route: "/att_leaveRequest", label: "Leave Requests" },
    ],
  },
  {
    id: "regularization-approvals",
    route: "/att_regularizationApproval",
    module: "Attendance",
    title: "Regularization Approvals",
    summary: "Corrections to missed or wrong punches waiting for a decision.",
    who: APPROVER_WHO,
    tasks: [
      ...approvalTasks("regularization requests"),
      {
        title: "Let a rule approve forgotten punches",
        steps: [
          "Click Attendance rule (attendance administrators only). It is off until someone switches it on.",
          "Set the most corrections a person may have in a month, and how many days ago the day may be.",
          "Start with Try: nothing is approved by the rule, and the list shows which corrections it would have approved. Then switch it to On.",
          "With On, a missing check-in or check-out on a day the person punched themselves is filled in as they ask for it. The manager is told, and Approved shows it as Approved by the rule. Other corrections wait, and the list says why.",
          "Now and then the rule picks an approved correction To look at: check it and click Looked at.",
        ],
      },
      {
        title: "Correct forgotten check-outs",
        steps: [
          "Switch on Forgotten check-outs under Company → Smart checks.",
          "Click Show at the top: each day the system closed, with the time the person usually leaves.",
          "Ask the person. An attendance administrator can click Raise this correction; it then waits here for approval.",
        ],
      },
    ],
    statuses: APPROVAL_STATUSES,
    rules: [...APPROVAL_RULES, "The attendance rule never changes a time that was punched, and never sets a time outside the shift, so nobody gains overtime by it. It switches itself off when the person who switched it on is no longer an attendance administrator.", "Approving replaces the day's first check-in and last check-out with the requested times."],
    related: [{ route: "/att_timesheetManagement", label: "Attendance Regularization" }],
  },
  {
    id: "on-duty-approvals",
    route: "/att_onDutyApproval",
    module: "Attendance",
    title: "On-Duty Approvals",
    summary: "On-duty visits and work-from-home requests waiting for a decision.",
    who: APPROVER_WHO,
    tasks: [
      ...approvalTasks("on-duty and work-from-home requests"),
      {
        title: "Let a rule approve work from home and on duty",
        steps: [
          "Click Attendance rule (attendance administrators only). It is off until someone switches it on.",
          "Choose work from home, on duty or both, the most days a person may have in a month, and how many days ahead they must ask.",
          "Start with Try: nothing is approved by the rule, and the list shows which requests it would have approved. Then switch it to On.",
          "With On, a request that keeps to the limits is approved as it is asked for. The manager is told, and Approved shows it as Approved by the rule. Other requests wait, and the list says why.",
          "Now and then the rule picks an approved request To look at: check it and click Looked at.",
        ],
      },
    ],
    statuses: APPROVAL_STATUSES,
    rules: [...APPROVAL_RULES, "The attendance rule never approves days that have begun or days that were rejected before. It switches itself off when the person who switched it on is no longer an attendance administrator.", "Approving a request here approves every day in it.",
      "From the approval email you can decide some days: the page lists each day; untick any to leave for later, then Approve selected, or Reject selected with the reason. The rest still wait.",
      "When the attendance policy allows it, employees can ask to cancel approved days still to come: Cancellation requests lists them; approving puts those days back to normal attendance."],
    related: [{ route: "/att_requests", label: "On-Duty Requests" }],
  },
  {
    id: "comp-off-approvals",
    route: "/att_compOffApproval",
    module: "Attendance",
    title: "Comp-Off Approvals",
    summary: "Comp-off requests for weekly offs and holidays worked, waiting for a decision, and the ones already decided.",
    who: APPROVER_WHO,
    tasks: [
      ...approvalTasks("comp-off requests"),
      { title: "Grant less than asked", steps: ["When approving a full-day request, choose Half day (0.5) under Grant."] },
      {
        title: "Let a rule credit comp off",
        steps: [
          "Click Comp-off rule (attendance administrators only). It is off until someone switches it on.",
          "Set the most comp-off days a person may have for a month, how many days after the day worked it is credited (time to correct a punch), and whether it covers weekly offs, holidays or both.",
          "A day with overtime is left alone, because a day that earns comp off pays no overtime. Tick Also credit days with overtime if your company gives the day off instead of the pay.",
          "Start with Try: nothing is credited, and the list shows which days would have been. Then switch it to On.",
          "With On, a weekly off or holiday the employee worked by their own check-in and check-out is credited early in the morning, without a request. The employee and the manager are told, and Approved shows it as Credited by the rule. For the other days the list says why, and the employee can still ask.",
          "Now and then the rule picks a credited day To look at: check it and click Looked at.",
        ],
      },
    ],
    statuses: APPROVAL_STATUSES,
    rules: [
      ...APPROVAL_RULES,
      "The comp-off rule never credits less than half a day's work, a time that isn't the employee's own punch, or a day that was asked for and rejected before. It switches itself off when the person who switched it on is no longer an attendance administrator.",
      "Each request shows the hours worked against the attendance policy's full-day and half-day minimums; less than half a day is flagged.",
      "Approving credits the employee's Comp off balance; it lapses after the leave policy's days if not taken.",
      "While a request is pending or approved, that day's overtime is not paid. A day whose overtime has already gone to payroll can't earn comp off.",
      "A request HR raised for an employee goes to their reporting manager; whoever raised it can't decide it.",
      "When the leave policy allows it, employees can ask to cancel an approved comp off while none of it is used: Cancellation requests lists them; approving takes the days back off the balance, rejecting keeps them.",
    ],
    related: [
      { route: "/att_leaveYear", label: "Leave Year & Comp Off" },
      { route: "/att_leaveManagerDashboard", label: "Manager Leave Dashboard" },
    ],
  },
  {
    id: "offline-punches",
    route: "/att_offlinePunches",
    module: "Attendance",
    title: "Offline Punches",
    summary: "Punch your crew in and out on site, with or without a connection, and decide offline punches kept to check.",
    who: APPROVER_WHO,
    tasks: [
      {
        title: "Punch for the crew on site",
        steps: [
          "Before going to site, open Punch for my crew and click Download the crew while there is a connection.",
          "Pick a person, click Take their photo, then Check in or Check out.",
          "Without a connection the punch waits on this phone and is sent by itself later; Waiting on this phone lists what hasn't gone yet.",
        ],
      },
      {
        title: "Decide a punch kept to check",
        steps: [
          "Open Punches to check: each punch shows the person, the time taken, the photo and why it was kept.",
          "Click Accept to count it, or write a note and click Refuse.",
        ],
      },
      {
        title: "Look into unusual punches",
        steps: [
          "Switch on Unusual punches under Company → Smart checks (a company administrator does this).",
          "Open Punches to check and look under Unusual punches: places too far apart, very long stretches, and one device for several people.",
          "Ask the person first. If the day is wrong, correct it with a regularization.",
        ],
      },
    ],
    rules: [
      "You can punch for the people who report to you; an attendance admin for everyone. Not for yourself: use Attendance Punch.",
      "A crew punch needs the person's photo, and is checked like any offline punch: one that looks wrong is kept to check instead of counting.",
      "Accepting counts the punch at the time it was taken. If the day was closed with an automatic check-out, that check-out gives way to the punch.",
      "A punch that doesn't fit the day's other punches, or falls in a locked month or a day gone to payroll, can't be accepted: refuse it, or correct the day with a regularization.",
      "Refusing needs a note; the employee sees it on their punch page. Nobody decides their own punch.",
    ],
    related: [
      { route: "/att_punch", label: "Attendance Punch" },
      { route: "/att_regularizationApproval", label: "Regularization Approvals" },
    ],
  },

  /* ================= Team ================= */
  {
    id: "attendance-tracking",
    route: "/att_attendanceTracking",
    module: "Attendance",
    title: "Attendance Tracking",
    summary: "One employee's month on a calendar: each day's status, hours worked and overtime.",
    who: TEAM_WHO,
    tasks: [
      { title: "Read a month", steps: ["Choose the Employee; move with Previous Month / Next Month, or Today.", "Click a card (Present days, Absent, Late arrivals, Leave, Holidays & offs) to show only those days; Clear filter shows all."] },
      { title: "See a day", steps: ["Click the day: Attendance Details with its punches and status."] },
      { title: "Share it", steps: ["Export Excel or Export PDF (needs the export right)."] },
    ],
    statuses: [
      { name: "P / LT / HD", meaning: "Present, Late, Half day." },
      { name: "A / L", meaning: "Absent, Leave." },
      { name: "H / WO", meaning: "Holiday, Week off." },
      { name: "OD / WFH", meaning: "On duty, Work from home." },
      { name: "IN / REG", meaning: "Checked in (day still open), Regularized." },
    ],
    rules: [
      "Half day or absent is decided when the day closes; until then a checked-out day counts as present.",
      "Days are marked absent only from the joining date and the company's first attendance record.",
    ],
    related: [
      { route: "/att_reports", label: "Attendance Reports" },
      { route: "/att_holidayCalendar", label: "Holiday Calendar" },
    ],
  },
  {
    id: "shift-roster",
    route: "/att_shiftSchedule",
    module: "Attendance",
    title: "Shift Roster & Schedule",
    summary: "Which shift each employee works from when. The shift decides late marks, weekly offs and working hours.",
    who: ADMIN_WHO("Assign and change shifts"),
    tasks: [
      { title: "Assign a shift", steps: ["Click Assign Shift: the Employee, the shift (Select Shift) and Effective From. Save."] },
      { title: "Change it", steps: ["Click Edit Assignment on the employee; Refresh Roster reloads the list."] },
      {
        title: "Plan a shift's week",
        steps: [
          "With the Week roster smart check on, open Week roster (people who approve attendance see it). Pick the Shift and the First day (the coming Sunday to start with).",
          "Each day shows how many are Needed and who is ticked to work. Change a day's number or tick and untick people; Leave marks approved leave, and a dot marks leave still waiting for approval.",
          "Click Save the roster. Use the suggestion puts the suggested picks back after a roster was saved.",
        ],
      },
    ],
    rules: [
      "An employee without a shift can still punch, but isn't marked late.",
      "Week roster: the number needed is the three-quarter mark of how many of the shift's people worked on that weekday in the last 8 weeks (holidays and weekly days off left out); with fewer than 3 such days everyone available is put on. Nobody gets more than 6 days, and days go first to whoever has the fewest. Saving keeps the roster only: punches and pay still follow the shift assignment.",
    ],
    related: [{ route: "/att_shift", label: "Shift Master" }],
  },
  {
    id: "attendance-reports",
    route: "/att_reports",
    module: "Attendance",
    title: "Attendance Reports",
    summary: "Attendance across the company: today's summary, daily and monthly reports, late arrivals and missing punches.",
    who: TEAM_WHO,
    tasks: [
      {
        title: "Choose a report",
        steps: [
          "Day Summary: a day's counts at a glance.",
          "Daily Report: each employee's check-in, check-out, worked hours and status for a date.",
          "Monthly Report: present, half, absent, leave, on-duty and WFH days, late count, hours and overtime per employee.",
          "Late Arrivals and Missing Punches: who was late, and who has a day without a check-out.",
        ],
      },
      {
        title: "See where lateness or absence rises",
        steps: [
          "Switch on Rising lateness or absence under Company → Smart checks.",
          "On Day Summary, click Show in its box: departments and people, now and in the 8 weeks before.",
        ],
      },
    ],
    related: [
      { route: "/att_attendanceTracking", label: "Attendance Tracking" },
      { route: "/att_timesheetManagement", label: "Attendance Regularization", why: "Fix a missing punch" },
    ],
  },

  /* ================= Set-up ================= */
  {
    id: "shift-master",
    route: "/att_shift",
    module: "Attendance",
    title: "Shift Master",
    summary: "The shifts people work: start and end times, break, grace period, weekly offs and overtime.",
    who: ADMIN_WHO("Create and change shifts"),
    tasks: [
      {
        title: "Create a shift",
        steps: [
          "Click Create Shift: the Shift Code (e.g. GEN, A, N), Shift Name, Start Time and End Time.",
          "Set the Break Minutes, Grace Period Mins and Finalize Buffer Mins; tick the Weekly Offs (Saturday and Sunday by default) and Overtime Permitted. Save.",
        ],
      },
      { title: "Weekly offs like the 2nd and 4th Saturday", steps: ["After saving, click the shift's Weekly Offs column (Manage Weekly Off Rules): the Day of Week and the Week Occurrence."] },
    ],
    fields: [
      { name: "Grace Period Mins", meaning: "How late after the start someone can check in without a late mark." },
      { name: "Finalize Buffer Mins", meaning: "Minutes after the shift ends before a missed check-out is closed automatically (time for overtime)." },
    ],
    rules: ["A shift that ends before it starts is a night shift.", "Weekly offs are free days: they don't count as leave or absence."],
    related: [
      { route: "/att_shiftSchedule", label: "Shift Roster & Schedule" },
      { route: "/att_attendancePolicy", label: "Attendance Policy" },
    ],
  },
  {
    id: "attendance-policy",
    route: "/att_attendancePolicy",
    module: "Attendance",
    title: "Attendance Policy",
    summary: "The rules a day is judged by: minutes for a full and a half day, grace, breaks, overtime, and whether work from home, regularization and on duty are allowed.",
    who: ADMIN_WHO("Create, assign and change policies"),
    tasks: [
      {
        title: "Create a policy",
        steps: [
          "Click Create Policy: the Policy Name, then the Time Thresholds (Minutes): Full Day Min, Half Day Min, Grace Period, Max Break, Overtime After and Permission (Hrs/Mo).",
          "Tick what it allows: Allow WFH, Allow Regularization, Allow On Duty, Allow Comp Off (weekly offs and holidays worked). Save.",
        ],
      },
      { title: "Use it for everyone", steps: ["Click Make default on the policy: it applies to everyone without an assigned policy."] },
      { title: "Give someone their own", steps: ["Click Assign Policy to Employee: the Employee, the policy and Effective From.", "Look up an employee's Current Active policy or All History."] },
    ],
    rules: [
      "Each day uses the employee's policy assigned for that date, else the company default.",
      "With no policy at all, punches are refused.",
      "Allow cancelling approved on-duty / WFH days (off by default): employees ask with a reason to cancel approved days still to come, and their approver decides; approved, those days go back to normal attendance. Days already past stay as they are.",
    ],
    related: [
      { route: "/att_shift", label: "Shift Master" },
      { route: "/att_leavePolicy", label: "Leave Policy Master" },
    ],
  },
  {
    id: "leave-policy",
    route: "/att_leavePolicy",
    module: "Attendance",
    title: "Leave Policy Master",
    summary: "Leave entitlements: which leave types, how many days a year, and carry forward. Assigning a policy gives employees their leave balances.",
    who: ADMIN_WHO("Create, assign and change leave policies"),
    tasks: [
      {
        title: "Create a policy",
        steps: [
          "Click Create Leave Policy and choose what to Start from: Standard (casual, sick, earned), UAE labour law, Saudi labour law or Qatar labour law.",
          "Enter the Policy Code, Policy Name, Financial Year, Effective From and Effective To.",
          "Add each leave type (+ Add leave type; the types come from Leave Types): the Days per year, Carry forward and Max carry forward.",
          "Per type, choose its Credit timing (At the year start, Monthly or Quarterly) and tick what applies: Pro-rata for joiners, Encashable, Negative balance, Sandwich rule (weekly offs and holidays between leave days count as leave), Document required. Comp off lapses after its days (0 = never) and is requested within its days of working (0 = any time).",
          "To give more days after long service, fill in From … years of service: … days per year, such as 5 and 28. Save.",
        ],
      },
      { title: "Give it to employees", steps: ["Click Assign Policy to Employees, Select Employees and assign: they get its leave balances."] },
    ],
    rules: [
      "With a UAE, Saudi or Qatar template, payroll pays sick leave in the law's tiers and unused annual leave at the exit.",
      "Days after long service come by themselves, from the joining date: in the year an employee gets there, each month counts at the old or the new days (a month counts as new when the anniversary is on or before its 15th). The Qatar template gives 21 days, then 28 from five years; the Saudi one 21, then 30.",
      "Qatar: sick leave isn't paid in the first three months of service.",
      "Policy codes are unique within your company.",
      "Editing a policy doesn't change balances already given to employees: adjust them on Manager Leave Dashboard if needed.",
      "Monthly and quarterly leave is credited by the nightly accrual (Leave Year & Comp Off).",
      "Cancelling an approved leave needs approval (off by default): employees then ask with a reason and their approver decides; off, they cancel it themselves before it starts. HR can always cancel.",
      "Allow cancelling an approved comp off (off by default): while none of it is used, employees ask with a reason and their approver decides; approved, the days leave the balance.",
    ],
    related: [
      { route: "/att_leaveType", label: "Leave Types" },
      { route: "/att_leaveYear", label: "Leave Year & Comp Off" },
      { route: "/att_leaveManagerDashboard", label: "Manager Leave Dashboard", why: "Adjust a balance" },
    ],
  },
  {
    id: "leave-types",
    route: "/att_leaveType",
    module: "Attendance",
    title: "Leave Types",
    summary: "The kinds of leave your company gives (casual, sick, earned and your own, such as birthday leave), which leave policies are built from.",
    who: ADMIN_WHO("Add and change leave types"),
    tasks: [
      {
        title: "Add a leave type",
        steps: [
          "Click Add Leave Type: the Code, Name (e.g. Birthday leave), Category, Calendar colour and Description.",
          "Tick Paid leave (unpaid leave needs no balance and counts as loss of pay) and Can be taken as a half day. Save.",
        ],
      },
      { title: "Stop offering one", steps: ["Click Switch off on a built-in type (Delete on one you added): it stops being offered in new policies."] },
    ],
    rules: ["Built-in types can be renamed or switched off, not deleted.", "Add the type to a leave policy to give employees days of it."],
    related: [{ route: "/att_leavePolicy", label: "Leave Policy Master" }],
  },
  {
    id: "leave-year",
    route: "/att_leaveYear",
    module: "Attendance",
    title: "Leave Year & Comp Off",
    summary: "The leave jobs: grant compensatory off for a weekly off or holiday worked, run the accrual, and close the leave year.",
    who: APPROVER_WHO,
    tasks: [
      {
        title: "Grant compensatory off",
        steps: [
          "Choose the Employee, Full day or Half day, the day they Worked on and the reason (e.g. release support), then Grant now: it is credited at once.",
          "Or click Raise request (attendance admins): pick a day the employee can claim and send it to their reporting manager to approve, as if the employee had asked.",
          "There must be attendance that day. It lapses after the policy's days if not taken; the list shows when.",
        ],
      },
      { title: "Credit leave now", steps: ["Click Run accrual now after changing policies. It also runs every night: it credits the leave of months that have started and lapses expired comp offs."] },
      {
        title: "Close the leave year",
        steps: [
          "Assign next year's leave policy first.",
          "Click Close year: days left over are carried forward up to each policy's limit, the rest is marked for encashment where allowed, or lapses.",
          "Employees with pending requests or no next-year policy are left open; close again once they are sorted.",
        ],
      },
    ],
    statuses: [
      { name: "Granted", meaning: "The comp off is in the employee's balance." },
      { name: "Taken", meaning: "Used up by leave (comp off leave uses the oldest grants first); Left shows what remains of each." },
      { name: "Lapsed", meaning: "Not taken in time." },
    ],
    related: [
      { route: "/att_leavePolicy", label: "Leave Policy Master" },
      { route: "/att_leaveManagerDashboard", label: "Manager Leave Dashboard" },
      { route: "/att_compOffApproval", label: "Comp-Off Approvals" },
    ],
  },
  {
    id: "month-close",
    route: "/att_monthLock",
    module: "Attendance",
    title: "Month Close",
    summary: "Lock an attendance month once it is reviewed, so the attendance payroll uses can't change any more.",
    who: APPROVER_WHO,
    tasks: [
      {
        title: "Lock a month",
        steps: [
          "Choose the month. The counts show Open days and the leave, regularizations, on-duty / WFH and comp-off requests still waiting (a pending comp-off holds that day's overtime back from payroll).",
          "Sort out what is listed, until it says Ready to lock: every day is closed and nothing waits for approval.",
          "Click Lock and confirm.",
        ],
      },
      { title: "Open it again", steps: ["Under Closed months, click Unlock and say why."] },
    ],
    rules: [
      "While a month is locked, punches, regularizations, on-duty and leave for its days are refused.",
      "A month paid in payroll can't be unlocked until payroll rolls it back; once a Super Admin has closed its payroll it shows Payroll closed (Super Admin), and only a Super Admin can reopen it, under Payroll Engine → Month close.",
    ],
    related: [
      { route: "/att_reports", label: "Attendance Reports" },
      { route: "/payrollEngine", label: "Payroll Engine" },
    ],
  },
];
