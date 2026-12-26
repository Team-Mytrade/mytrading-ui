import React from "react";
import axios from "axios";
import { ShieldAlert } from "lucide-react";
import { language, t } from "../../i18n/i18n";
import { INVOICE_API, money } from "./invoiceShared";

// Journal review (smart check gl.journal-review): the server sends codes and figures, the wording is here so it reads in Arabic.

export interface ReviewFinding { kind: string; account: string | null; value: string | null; usual: string | null }
export interface JournalReview { on: boolean; handMade: number; findings: ReviewFinding[] }

const AR: Record<string, string> = {
  "Before you post": "قبل الترحيل",
  "Compared with your {n} hand-made entries of the last year. Fixed rules; nothing is sent to an AI. You can still post.":
    "مقارنة بقيودك اليدوية في آخر سنة ({n}). قواعد ثابتة؛ لا يُرسل شيء إلى ذكاء اصطناعي. يمكنك الترحيل رغم ذلك.",
  "Post anyway": "رحّل رغم ذلك",
  "Save anyway": "احفظ رغم ذلك",
  "{account} is nearly always posted by documents (invoices, receipts, stock): {usual} times in the last year, by hand {value}. Correct the document instead, if you can.":
    "الحساب {account} يُرحّل تقريبًا دائمًا من المستندات (الفواتير والإيصالات والمخزون): مرات في آخر سنة: {usual}، يدويًا: {value}. صحّح المستند بدلًا من ذلك إن أمكن.",
  "{account} has not been used in a hand-made entry in the last year.": "الحساب {account} لم يُستخدم في قيد يدوي خلال آخر سنة.",
  "{account} is both debited and credited in this entry.": "الحساب {account} مدين ودائن في هذا القيد نفسه.",
  "A round sum ({value}); {usual}% of your hand-made entries are round.": "مبلغ مقرّب ({value})؛ نسبة قيودك اليدوية المقرّبة: {usual}%.",
  "A round sum ({value}).": "مبلغ مقرّب ({value}).",
  "{value} is more than three times your usual large entry ({usual}).": "المبلغ {value} أكثر من ثلاثة أضعاف قيدك الكبير المعتاد ({usual}).",
  "Dated on a {value}, a day your company doesn't usually post on.": "مؤرخ في يوم {value}، وهو يوم لا ترحّل فيه شركتك عادة.",
  "Dated in the future ({value}).": "مؤرخ في المستقبل ({value}).",
  "Dated {value} days ago: more than a week back.": "مؤرخ قبل أكثر من أسبوع (الأيام: {value}).",
  "No description and no narration: say why the entry is made.": "لا وصف ولا شرح: اذكر سبب القيد.",
  "Looks like a copy of {value} ({usual}): the same total and accounts.": "يبدو نسخة من {value} ‏({usual}): المجموع والحسابات نفسها.",
  MONDAY: "الاثنين", TUESDAY: "الثلاثاء", WEDNESDAY: "الأربعاء", THURSDAY: "الخميس", FRIDAY: "الجمعة", SATURDAY: "السبت", SUNDAY: "الأحد",
};

const EN_DAYS: Record<string, string> = {
  MONDAY: "Monday", TUESDAY: "Tuesday", WEDNESDAY: "Wednesday", THURSDAY: "Thursday", FRIDAY: "Friday", SATURDAY: "Saturday", SUNDAY: "Sunday",
};

/** Like t(), with the journal review's own Arabic first. */
export const jr = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const amount = (value: string | null) => (value == null || value === "" ? "" : money(Number(value)));

export const findingText = (f: ReviewFinding): string => {
  const account = f.account ?? "";
  switch (f.kind) {
    case "DOCUMENT_ACCOUNT":
      return jr("{account} is nearly always posted by documents (invoices, receipts, stock): {usual} times in the last year, by hand {value}. Correct the document instead, if you can.",
        { account, usual: f.usual ?? "", value: f.value ?? "0" });
    case "NEW_ACCOUNT":
      return jr("{account} has not been used in a hand-made entry in the last year.", { account });
    case "BOTH_SIDES":
      return jr("{account} is both debited and credited in this entry.", { account });
    case "ROUND_AMOUNT":
      return f.usual != null
        ? jr("A round sum ({value}); {usual}% of your hand-made entries are round.", { value: amount(f.value), usual: f.usual })
        : jr("A round sum ({value}).", { value: amount(f.value) });
    case "LARGE_AMOUNT":
      return jr("{value} is more than three times your usual large entry ({usual}).", { value: amount(f.value), usual: amount(f.usual) });
    case "QUIET_DAY": {
      const day = f.value ?? "";
      return jr("Dated on a {value}, a day your company doesn't usually post on.", { value: language() === "ar" ? AR[day] ?? day : EN_DAYS[day] ?? day });
    }
    case "FUTURE_DATE":
      return jr("Dated in the future ({value}).", { value: f.value ?? "" });
    case "BACKDATED":
      return jr("Dated {value} days ago: more than a week back.", { value: f.value ?? "" });
    case "NO_EXPLANATION":
      return jr("No description and no narration: say why the entry is made.");
    case "REPEAT":
      return jr("Looks like a copy of {value} ({usual}): the same total and accounts.", { value: f.value ?? "", usual: f.usual ?? "" });
    default:
      return f.kind;
  }
};

/** The review of a draft; null when it could not be asked (the entry is then saved as before). */
export const reviewJournal = async (payload: unknown, editing: number | null): Promise<JournalReview | null> => {
  try {
    const { data } = await axios.post<JournalReview>(`${INVOICE_API}/journal-entries/review`, payload, {
      params: editing != null ? { editing } : undefined,
    });
    return data;
  } catch {
    return null;
  }
};

export const JournalReviewPanel: React.FC<{ review: JournalReview }> = ({ review }) => (
  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900" role="alert">
    <p className="flex items-center gap-1.5 font-semibold">
      <ShieldAlert className="h-4 w-4" /> {jr("Before you post")}
    </p>
    <ul className="mt-1.5 list-disc space-y-1 ps-5">
      {review.findings.map((f, i) => <li key={`${f.kind}-${i}`}>{findingText(f)}</li>)}
    </ul>
    <p className="mt-1.5 text-xs text-amber-700">
      {jr("Compared with your {n} hand-made entries of the last year. Fixed rules; nothing is sent to an AI. You can still post.", { n: review.handMade })}
    </p>
  </div>
);
