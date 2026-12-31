import type { HelpExample } from "../types";

// Worked examples for src/help/topics/dashboards.ts
export const DASHBOARD_EXAMPLES: Record<string, HelpExample> = {
  "common-dashboard": {
    story: "Fatima checks customer records before month end.",
    data: [{ label: "Active customers", value: "128" }, { label: "Incomplete records", value: "6" }],
    result: "She opens the 6 incomplete records and adds the missing phone numbers.",
  },
  "purchase-dashboard": {
    story: "Omar starts the day on the purchase dashboard.",
    data: [{ label: "Open purchase orders", value: "9" }, { label: "Receipts in draft", value: "2" }],
    result: "He posts the 2 draft receipts so the stock is right.",
  },
  "inventory-dashboard": {
    story: "Bilal looks for products to reorder.",
    data: [{ label: "Low stock", value: "5" }, { label: "Out of stock", value: "1" }],
    result: "He reorders the product that ran out first.",
  },
  "delivery-dashboard": {
    story: "Sara plans the afternoon vans.",
    data: [{ label: "Pending deliveries", value: "7" }, { label: "Vehicles active", value: "3" }],
    result: "She shares the 7 deliveries between the 3 vans.",
  },
  "invoice-dashboard": {
    story: "Priya reviews money owed on Monday.",
    data: [{ label: "Receivable outstanding", value: "AED 96,400" }, { label: "Overdue invoices", value: "4" }],
    result: "She calls the customer with the largest overdue balance.",
  },
  "hrms-dashboard": {
    story: "Noor checks payroll before running December.",
    data: [{ label: "Active employees", value: "42" }, { label: "Records to fix", value: "3" }],
    result: "She fixes the 3 records first, then runs payroll.",
  },
  "attendance-dashboard": {
    story: "Khalid checks the team at 9:30.",
    data: [{ label: "Present today", value: "38" }, { label: "Pending leave requests", value: "2" }],
    result: "He decides on the 2 requests from the list.",
  },
  "reports-dashboard": {
    story: "The owner wants the month in one look.",
    data: [{ label: "Sales", value: "AED 412,580" }, { label: "Purchases", value: "AED 268,300" }],
    result: "Sales are ahead of purchases; the detail is in the reports.",
  },
  "settings-dashboard": {
    story: "The administrator checks the system on Sunday.",
    data: [{ label: "Active users", value: "18" }, { label: "Needs a look", value: "1" }],
    result: "One webhook is stuck; the administrator opens System health to fix it.",
  },
};
