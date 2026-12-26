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
  { id: "purchase.spend-analysis", name: "Spend analysis", where: "Purchase Orders, the Spend analysis button",
    about: "The last 90 days of purchase orders: orders that look split to stay under an approval limit, the same item bought from several vendors at prices far apart, buying above an approved rate contract, and the largest vendors." },
  { id: "inventory.count-picks", name: "Stock count picks", where: "Stock Count, once a warehouse is chosen",
    about: "Chooses what to count next in a warehouse, with the reasons: the most valuable items, past differences, how much an item moves and when it was last counted." },
  { id: "inventory.abc-xyz", name: "Stock classes", where: "ABC Analysis, above the table",
    about: "Sorts items by value and by how steadily they sell over the last 52 weeks, says how to stock each class, and how long the stock of each item lasts." },
  { id: "platform.sign-in-signals", name: "Unusual sign-ins", where: "Audit Log, at the top",
    about: "Points out 5 or more refused sign-ins within an hour and whether the person then got in, one address trying several people, and sign-ins from a network new to the person and the company. It blocks nobody." },
  { id: "service.warranty-check", name: "Warranty claim check", where: "Service Tickets, on a ticket with a serial number",
    about: "Holds a complaint, repair or return against the serial number, its sale, the warranty dates and earlier claims, and flags repeats. You decide." },
  { id: "edition.cut-plan", name: "Cut plan", where: "Batches, at the top",
    about: "For cables and anything else sold in cut lengths: says which drum to cut each length from, so that few short ends are left and full drums stay whole. Each batch counts as one drum. It changes no stock." },
  { id: "inventory.transfers", name: "Move stock between branches", where: "Demand Forecast, at the top",
    about: "Compares each branch's free stock with its seasonal forecast for your days of cover, and suggests moving stock from branches with more than enough to those that will run short. A sender always keeps its own need plus a quarter. It moves nothing." },
  { id: "inventory.slow-stock", name: "What to do with slow stock", where: "Stock Aging, under the cards",
    about: "For each product with slow stock: move it to a warehouse that sells it, return what was bought lately and not sold since, or discount the rest by about what keeping it would cost (the holding cost rate). It moves, prices and returns nothing." },
  { id: "crm.win-chance", name: "Learned win chance", where: "Deals, at the top (for people who see all deals)",
    about: "Works out each pipeline stage's chance of winning from your own deals won and lost in the last two years, beside the fixed percentage, and weighs the open pipeline both ways. It changes no deal or stage." },
  { id: "project.cost-at-completion", name: "Cost at completion", where: "Projects, on a project's Costs tab",
    about: "Forecasts each cost code's final cost from what it has cost against the work done (the latest progress claim, else the time gone), and the profit that leaves. It changes nothing in the books." },
  { id: "sales.dispatch-priority", name: "Dispatch first", where: "Sales Orders, at the top",
    about: "Lists the confirmed orders still to go out in the order to take them: past their promised date first, then by date, reserved stock and regular customers." },
  { id: "pos.basket", name: "Often bought with these", where: "Point of Sale, under the search box",
    about: "Offers what customers often buy with the items on the sale, from the till's own sales; one click adds it." },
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
  { id: "field.visit-check", name: "Visits to look at", where: "Reports, Visit Report",
    about: "Points out visits under 5 minutes, checked in far from the customer, or too soon after the visit before to have driven there." },
  { id: "delivery.driver-score", name: "Driver scores", where: "Delivery Runs, below planned against actual",
    about: "Per driver over 90 days: drops on time, drops brought back and the vehicle's fuel. Only for whoever manages deliveries." },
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
    about: "Reads a vendor's statement from its Excel or CSV file and lists every difference with your books: missing bills, other amounts, payments they don't have." },
  { id: "ar.pay-date", name: "Expected payment date", where: "Accounts Receivable, as a column; Cash-flow Forecast",
    about: "Works out when each open customer invoice will probably be paid, from the customer's own payments and promises. The cash-flow forecast then uses these dates too." },
  { id: "ar.call-list", name: "Collector call list", where: "Collections, as a list above the table",
    about: "Puts customers with overdue money in the order to call them, with the reasons: how much, broken promises, the credit grade, their habits and calls already made. Shows the phone and the best time to call." },
  { id: "gl.accruals", name: "Accrual suggestions", where: "Month Close",
    about: "At month end, lists bills and expenses that come most months and are not in yet, ready to open as a journal entry that reverses itself." },
  { id: "gl.journal-review", name: "Journal review", where: "Journal Entries, when an entry is posted",
    about: "Before a hand-made journal entry is posted, lists what is unusual against your own entries of the last year: an account documents post, one never used by hand, a round or large sum, a day you don't post on, an old or future date, a copy of a recent entry. You can still post." },
  { id: "budget.overrun-alert", name: "Budget overrun", where: "Budgets, above the list",
    about: "For each budget running this month, lists the expense accounts spending ahead of plan so far, already above this month's plan, or spending with no plan, with the largest postings behind each." },
  { id: "tax.return-review", name: "Return review", where: "VAT Return, above the boxes",
    about: "Before a VAT return is filed, compares each box with your past returns and the VAT rate on standard-rated sales with the usual one, and lists the largest documents behind each change." },
  { id: "tax.code-check", name: "Tax code check", where: "Invoices, on a draft; Purchase Invoices, when a bill is opened",
    about: "Checks an invoice's tax codes against the items, the kind of supply, the parties and the place of supply before it is issued; and vendors' bills against your rates and their registration." },
  { id: "hr.pay-run-check", name: "Pay run check", where: "Payroll approvals, when a run is reviewed",
    about: "Adds flags for each part of an employee's pay (allowances, overtime, tax...) that differs from their last six months, also when the net pay looks the same." },
  { id: "hr.leave-cover", name: "Leave cover", where: "Leave Approvals and Approvals, when a leave request is opened",
    about: "Warns when approving leave would leave the team, department, work location or job with too few people, and offers other dates of the same length when enough stay." },
  { id: "platform.role-review", name: "Role review", where: "Roles & Permissions, above the roles (administrators only)",
    about: "Lists logins nobody uses, modules people may change but don't work in, and rights that are safer with two people, such as entering a payment and approving it. It takes no right away." },
  { id: "assistant.approval-helper", name: "Approval helper", where: "Approvals, and where credit holds, quotation prices, purchase orders and leave are decided",
    about: "Beside each thing you decide, suggests approving it, looking closer or holding it, with the reasons: how the customer pays, the margin, usual prices and sizes, stock, what a bill still owes, leave left and who else is away." },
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
            {st("Checks that point at what is worth a second look before you confirm, award, issue, close or approve. They follow fixed rules, send nothing to an AI, and only warn: none stops, changes or posts anything.")}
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
