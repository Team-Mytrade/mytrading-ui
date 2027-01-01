import { numberText } from "../pages/Purchase/lineNumbers";

const AMOUNT = /^\d{0,10}(\.\d{0,3})?$/;

/** What was typed as an amount, Arabic digits too; null when it isn't one. */
export const amountText = (text: string) => {
  const next = numberText(text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٫/g, "."));
  return next !== null && AMOUNT.test(next) ? next : null;
};
