import React, { useEffect, useState } from "react";
import axios from "axios";
import { Gauge } from "lucide-react";
import { t } from "../../i18n/i18n";
import { INVOICE_API } from "./invoiceShared";
import { CreditGrade, CreditReason, GRADE_TONES, reasonText } from "./creditGradeShared";

interface Grade {
  customerId: number;
  score: number;
  grade: CreditGrade;
  reasons: CreditReason[];
}

/**
 * LEAD-26 step 2: on a quotation or sales order, the customer's credit grade when it is C, D or E, with the reasons. No
 * amounts, and it never blocks (credit hold stays the only block). Silent for A and B, for customers with no invoices
 * in two years, and for readers without Invoice or Sales view rights.
 */
const CreditGradeWarning: React.FC<{ customerId: string | number | null | undefined; className?: string }> = ({ customerId, className }) => {
  const [grade, setGrade] = useState<Grade | null>(null);
  const id = Number(customerId);

  useEffect(() => {
    setGrade(null);
    if (!Number.isFinite(id) || id <= 0) return;
    let live = true;
    axios.get<Grade>(`${INVOICE_API}/credit-grade/${id}`)
      .then((r) => { if (live) setGrade(r.status === 200 && r.data && r.data.grade ? r.data : null); })
      .catch(() => { if (live) setGrade(null); });
    return () => { live = false; };
  }, [id]);

  if (!grade || grade.grade === "A" || grade.grade === "B") return null;
  const reasons = grade.reasons.filter((r) => r.code !== "PAYS_ON_TIME").map(reasonText);
  const strong = grade.grade !== "C";
  return (
    <div role="status" data-credit-grade={grade.grade}
      className={`flex gap-2 rounded-lg border px-3 py-2 text-sm ${strong
        ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200"
        : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"} ${className ?? ""}`}>
      <Gauge className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">
          {t("Credit grade")} <span className={`ml-1 rounded-full px-2 py-0.5 text-xs ${GRADE_TONES[grade.grade]}`}>{grade.grade}</span>
        </p>
        {reasons.length > 0 && <p>{reasons.join(" · ")}</p>}
        <p className="text-xs opacity-80">
          {strong ? t("A risky payer: ask for an advance or shorter terms, or check with finance.") : t("Pays slower than most: keep an eye on the credit limit.")}
        </p>
      </div>
    </div>
  );
};

export default CreditGradeWarning;
