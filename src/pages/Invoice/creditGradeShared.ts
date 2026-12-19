import { t } from "../../i18n/i18n";

/** LEAD-26: what Customer Credit and the sales warning share (kept apart so sales pages don't load the whole page). */

export type CreditGrade = "A" | "B" | "C" | "D" | "E";

export type CreditReason = { code: string; value: number };

export const GRADE_TONES: Record<CreditGrade, string> = {
  A: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  B: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
  C: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  D: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  E: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
};

/** The server gives a code and a number; the words are here so they can be translated. */
export const reasonText = (r: CreditReason): string => {
  switch (r.code) {
    case "PAYS_LATE":
      return t("Pays {n} days late on average", { n: r.value });
    case "OFTEN_LATE":
      return t("{n}% of payments came late", { n: r.value });
    case "OVERDUE_NOW":
      return t("Overdue now, oldest {n} days", { n: r.value });
    case "CHEQUES_BOUNCED":
      return t("{n} cheques bounced", { n: r.value });
    case "CHASED":
      return t("{n} invoices needed reminders", { n: r.value });
    case "LITTLE_HISTORY":
      return t("Little history: {n} invoices paid", { n: r.value });
    case "PAYS_ON_TIME":
      return t("Pays on time");
    default:
      return r.code;
  }
};
