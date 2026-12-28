import axios, { AxiosRequestConfig } from "axios";
import { language, t } from "../../i18n/i18n";

// What a saved note of a call or visit says to do next (smart check crm.call-notes): the read, and the wording of it.

export interface NoteTask { kind: string; type: string; at: string; about: boolean; noDay: boolean; planned: boolean; sentence: string }
export interface NotePromise { day: string; about: boolean; amount: number | null; otherCurrency: boolean; sentence: string }
/** newCloses, newAmount: what the note says; none when the deal has it already or can't take it. currency: none = the company's. */
export interface NoteDeal {
  id: number; name: string; closes: string | null; amount: number | null; currency: string | null; newCloses: string | null; newAmount: number | null;
}
export interface NoteDealChange { about: boolean; closesSentence: string | null; valueSentence: string | null; lostSentence: string | null; deals: NoteDeal[] }
export interface NoteView {
  on: boolean;
  partyType: "LEAD" | "CUSTOMER";
  partyId: number;
  partyName: string | null;
  contactId: number | null;
  contactName: string | null;
  saidAt: string;
  saidIn: string;
  tasks: NoteTask[];
  promise: NotePromise | null;
  // Their open tasks this call or visit was probably for
  finished: number[];
  deal?: NoteDealChange | null;
}

/** Null while the check is off, or when it can't be read: the note itself is saved either way. */
export const readNote = async (kind: "visits" | "interactions", id: number): Promise<NoteView | null> => {
  try {
    const res = await axios.get<NoteView>(`/v1/api/crm/call-notes/${kind}/${id}`, { quiet: true } as AxiosRequestConfig);
    return res.data?.on ? res.data : null;
  } catch {
    return null;
  }
};

/** Whether the company uses the check; false when it can't be read. */
export const notesOn = async (): Promise<boolean> => {
  try {
    return !!(await axios.get<{ on: boolean }>("/v1/api/crm/call-notes", { quiet: true } as AxiosRequestConfig)).data?.on;
  } catch {
    return false;
  }
};

const TITLES: Record<string, string> = {
  CALL: "Call {name}",
  MEET: "Meet {name}",
  EMAIL: "Email {name}",
  THEY_CALL: "Check if {name} called",
  THEY_ANSWER: "Check back with {name}",
  QUOTE: "Send a quotation",
  CATALOGUE: "Send the catalogue",
  SAMPLE: "Send a sample",
  PRICE_LIST: "Send the price list",
  DATASHEET: "Send the data sheet",
  INVOICE_COPY: "Send the invoice copy",
  STATEMENT: "Send the statement of account",
  PHOTOS: "Send the photos",
  CERTIFICATE: "Send the certificate",
  DRAWING: "Send the drawings",
  CONTRACT: "Send the contract",
};

const NOTE_AR: Record<string, string> = {
  "Next steps": "الخطوات التالية",
  "From your note": "من ملاحظتك",
  "Nothing to plan was found in the note.": "لم يُعثر في الملاحظة على ما يُخطَّط له.",
  "Call {name}": "الاتصال بـ {name}",
  "Meet {name}": "مقابلة {name}",
  "Email {name}": "مراسلة {name} بالبريد الإلكتروني",
  "Check if {name} called": "التأكد من أن {name} اتصل",
  "Check back with {name}": "مراجعة {name}",
  "Send a quotation": "إرسال عرض سعر",
  "Send the catalogue": "إرسال الكتالوج",
  "Send a sample": "إرسال عينة",
  "Send the price list": "إرسال قائمة الأسعار",
  "Send the data sheet": "إرسال المواصفات",
  "Send the invoice copy": "إرسال نسخة الفاتورة",
  "Send the statement of account": "إرسال كشف الحساب",
  "Send the photos": "إرسال الصور",
  "Send the certificate": "إرسال الشهادة",
  "Send the drawings": "إرسال المخططات",
  "Send the contract": "إرسال العقد",
  "the customer": "العميل",
  "Promise to pay": "وعد بالدفع",
  "by {date}": "بحلول {date}",
  "About this day": "حوالي هذا اليوم",
  "No day in the note": "لا يوم في الملاحظة",
  "Already planned": "مخطط له بالفعل",
  "No amount written": "لم يُكتب مبلغ",
  "In another currency": "بعملة أخرى",
  "Open tasks: done now?": "المهام المفتوحة: هل أُنجزت؟",
  "Another task": "مهمة أخرى",
  "Their deal": "صفقتهم",
  "Which deal is it about?": "عن أي صفقة؟",
  "Choose…": "اختر…",
  "Expected close date": "تاريخ الإغلاق المتوقع",
  "Deal value": "قيمة الصفقة",
  "none": "لا يوجد",
  "Someone changed the deal's close date meanwhile. Open the deal to check it": "غيّر شخص آخر موعد إغلاق الصفقة في هذه الأثناء. افتح الصفقة للتحقق",
  "Someone changed the deal's value meanwhile. Open the deal to check it": "غيّر شخص آخر قيمة الصفقة في هذه الأثناء. افتح الصفقة للتحقق",
  "The deal's products make its value; change them on the deal": "منتجات الصفقة تحدد قيمتها؛ غيّرها في الصفقة",
  "The deal is no longer open": "لم تعد الصفقة مفتوحة",
  "Did you lose this deal?": "هل خسرتم هذه الصفقة؟",
  "Open the deal": "افتح الصفقة",
  "Add a note": "أضف ملاحظة",
  "Note added": "أُضيفت الملاحظة",
  "How did it go?": "كيف سارت الأمور؟",
  "Note": "الملاحظة",
  "What was agreed, what to do next": "ما اتُّفق عليه وما التالي",
  "Save note": "حفظ الملاحظة",
  "The note couldn't be saved. Try again.": "تعذّر حفظ الملاحظة. حاول مجددًا.",
  "Change": "تعديل",
  "Remove": "إزالة",
  "Title": "العنوان",
  "Type": "النوع",
  "When": "الموعد",
  "Amount": "المبلغ",
  "Will pay by": "سيدفع بحلول",
  "Save {n}": "حفظ {n}",
  "Skip": "تخطٍّ",
  "Next steps saved": "حُفظت الخطوات التالية",
  "Enter a title and a time for each task.": "أدخل عنوانًا وموعدًا لكل مهمة.",
  "Enter the amount and the day of the promise.": "أدخل مبلغ الوعد ويومه.",
  "Saved {n} of {m}. {reason}": "حُفظ {n} من {m}. {reason}",
  "It couldn't be saved. Try again.": "تعذّر الحفظ. حاول مجددًا.",
};

/** This window's words, with its own Arabic. */
export const nt = (text: string, values: Record<string, string | number> = {}): string => {
  const words = (language() === "ar" ? NOTE_AR[text] : undefined) ?? t(text);
  return Object.entries(values).reduce((said, [key, value]) => said.replace(`{${key}}`, String(value)), words);
};

const MAX_TITLE = 120;

export const titleOf = (task: NoteTask, view: NoteView): string => {
  const words = TITLES[task.kind];
  if (words) return nt(words, { name: view.contactName || view.partyName || nt("the customer") });
  // Checking something: the sentence says it best
  const sentence = task.sentence.replace(/[.;]$/, "");
  return sentence.length > MAX_TITLE ? `${sentence.slice(0, MAX_TITLE - 1)}…` : sentence;
};
