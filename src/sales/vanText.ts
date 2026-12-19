import { t } from "../i18n/i18n";

// Van sales (8.7.2): the server's messages that carry amounts, put into the reader's language with the figures kept.
// Anything else goes through t() as it is.
const OWES = /^The customer owes ([\d.,]+)(?: ([A-Z]{3}))? on open invoices; collect at most that$/;
const OVER = /^That would take the customer ([\d.,]+) over their credit limit of ([\d.,]+) \(they owe ([\d.,]+)\); take more in cash or card$/;
// Step 3: settling a van
const CHANGED = /^The van's stock changed since the count \((.+): (\d+) then, (\d+) now\); take the figures again and check the count$/;
const NOT_POSTED = /^(\d+) count difference\(s\) couldn't be posted: see each line$/;
const NOT_HOME = /^Some goods couldn't go home on (\S+): see the unload sheet, then settle again$/;
const NO_CLOSE = /^The van's shift couldn't be closed: (.+)$/;
const POSTED = /^(.+): its difference is already posted; it can't be changed$/;
const SETTLED = /^Settlement (\S+) is (settled|cancelled)$/;
const IN_BATCHES = /^Only (\d+) of product #(\d+) in (\S+) are in batches free to take; name the batch$/;

export function vanMessage(text: string): string {
  const owes = OWES.exec(text);
  if (owes) return t("The customer owes {amount} on open invoices; collect at most that", { amount: `${owes[2] ?? ""} ${owes[1]}`.trim() });
  const over = OVER.exec(text);
  if (over) {
    return t("That would take the customer {over} over their credit limit of {limit} (they owe {owed}); take more in cash or card",
      { over: over[1], limit: over[2], owed: over[3] });
  }
  const changed = CHANGED.exec(text);
  if (changed) {
    return t("The van's stock changed since the count ({product}: {then} then, {now} now); take the figures again and check the count",
      { product: changed[1], then: changed[2], now: changed[3] });
  }
  const notPosted = NOT_POSTED.exec(text);
  if (notPosted) return t("{count} count difference(s) couldn't be posted: see each line", { count: notPosted[1] });
  const notHome = NOT_HOME.exec(text);
  if (notHome) return t("Some goods couldn't go home on {sheet}: see the unload sheet, then settle again", { sheet: notHome[1] });
  const noClose = NO_CLOSE.exec(text);
  if (noClose) return t("The van's shift couldn't be closed: {reason}", { reason: vanMessage(noClose[1]) });
  const posted = POSTED.exec(text);
  if (posted) return t("{product}: its difference is already posted; it can't be changed", { product: posted[1] });
  const settled = SETTLED.exec(text);
  if (settled) return t(settled[2] === "settled" ? "Settlement {number} is settled" : "Settlement {number} is cancelled", { number: settled[1] });
  const inBatches = IN_BATCHES.exec(text);
  if (inBatches) return t("Only {count} of product #{product} in {warehouse} are in batches free to take; name the batch", { count: inBatches[1], product: inBatches[2], warehouse: inBatches[3] });
  const shift = /^(\d+) (sale\(s\)|return\(s\)|card payment\(s\)) of this shift (.+)$/.exec(text);
  if (shift) return t(`{count} ${shift[2]} of this shift ${shift[3]}`, { count: shift[1] });
  return t(text);
}
