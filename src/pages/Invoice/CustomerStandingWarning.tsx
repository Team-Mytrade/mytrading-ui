import React, { useEffect, useState } from "react";
import axios from "axios";
import { AlertTriangle } from "lucide-react";
import { formatDate } from "../../company/format";
import { INVOICE_API } from "./invoiceShared";
import { tc } from "./collectionsShared";

interface Standing {
  customerId: number;
  late: boolean;
  lateInvoices: number;
  daysLate: number;
  owed: string | null;
  figures: boolean;
  promiseState: "RUNNING" | "BROKEN" | null;
  promiseDate: string | null;
  planStatus: "ACTIVE" | "BROKEN" | null;
  lastStage: boolean;
  warnings: string[];
}

/**
 * LEAD-2 step 3: on a quotation or sales order, the customer's late money, broken promise or payment plan, shown before
 * saving. It never blocks (credit hold stays the only block); amounts only for those who may see them. Silent when the
 * reader may not ask (no Invoice or Sales view right) or the customer is in good standing.
 */
const CustomerStandingWarning: React.FC<{ customerId: string | number | null | undefined; className?: string }> = ({ customerId, className }) => {
  const [standing, setStanding] = useState<Standing | null>(null);
  const id = Number(customerId);

  useEffect(() => {
    setStanding(null);
    if (!Number.isFinite(id) || id <= 0) return;
    let live = true;
    axios.get<Standing>(`${INVOICE_API}/customer-standing/${id}`)
      .then((r) => { if (live) setStanding(r.data && Array.isArray(r.data.warnings) ? r.data : null); })
      .catch(() => { if (live) setStanding(null); });
    return () => { live = false; };
  }, [id]);

  if (!standing || standing.warnings.length === 0) return null;
  const lines: string[] = [];
  if (standing.late) {
    lines.push(standing.owed
      ? tc("{owed} overdue on {n} invoices, the oldest {days} days late.", { owed: standing.owed, n: standing.lateInvoices, days: standing.daysLate })
      : tc("{n} overdue invoices, the oldest {days} days late.", { n: standing.lateInvoices, days: standing.daysLate }));
  }
  if (standing.promiseState === "BROKEN" && standing.promiseDate) {
    lines.push(tc("Promised to pay by {date} and did not.", { date: formatDate(standing.promiseDate) }));
  }
  if (standing.planStatus === "ACTIVE") lines.push(tc("Paying overdue money in instalments (payment plan)."));
  if (standing.planStatus === "BROKEN") lines.push(tc("Did not keep a payment plan."));
  if (standing.lastStage) lines.push(tc("Has had the last payment reminder."));

  return (
    <div role="status" className={`flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 ${className ?? ""}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">{tc("This customer has late money")}</p>
        {lines.map((l) => <p key={l}>{l}</p>)}
        <p className="text-xs opacity-80">{tc("You can still save; talk to finance before promising more credit.")}</p>
      </div>
    </div>
  );
};

export default CustomerStandingWarning;
