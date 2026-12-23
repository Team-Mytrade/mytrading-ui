import { useEffect, useState } from "react";
import axios from "axios";
import { HandCoins } from "lucide-react";
import { FINANCE_API } from "./invoiceFinanceShared";
import { apart, tx } from "./invoiceFinanceText";

interface Financed { requestNumber: string; status: string; partnerName: string; partnerCollects: boolean }

/** Says on an invoice that a finance partner has it (LEAD-15); nothing otherwise, or while that can't be read. */
export default function FinancedNotice({ invoiceId, creditNote = false }: { invoiceId: number; creditNote?: boolean }) {
  const [financed, setFinanced] = useState<Financed | null>(null);

  useEffect(() => {
    let current = true;
    setFinanced(null);
    axios.get<{ financed?: Financed }>(`${FINANCE_API}/invoices/${invoiceId}`, { quiet: true } as object)
      .then((r) => { if (current) setFinanced(r.data?.financed ?? null); })
      .catch(() => { /* a hint only */ });
    return () => { current = false; };
  }, [invoiceId]);

  if (!financed) return null;
  const partner = apart(financed.partnerName);
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200" data-financed>
      <HandCoins className="mt-0.5 h-4 w-4 flex-none" />
      <span>
        {tx("This invoice is in finance request {number} with {partner}.", { number: apart(financed.requestNumber), partner })}{" "}
        {creditNote ? tx("Tell the partner before you issue a credit note: it changes what it can collect.")
          : financed.status === "FUNDED" && financed.partnerCollects
            ? tx("The customer pays {partner}, so no reminders, late fees or payment links are sent.", { partner }) : null}
      </span>
    </div>
  );
}
