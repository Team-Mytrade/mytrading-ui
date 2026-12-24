// The text an email to a customer starts with, in their language, else the company's (8.5.11): Arabic, else English.
// Whoever sends it can still change every word.

export interface DocumentText {
  subject: string;
  message: string;
}

export const writtenToInArabic = (language?: string | null) => String(language || "").trim().toLowerCase().startsWith("ar");

/** One quotation, or several in one email. */
export const quotationText = (numbers: string[], customer: string | undefined, companyName: string, language?: string | null): DocumentText => {
  const list = numbers.join(", ");
  const one = numbers.length === 1;
  if (writtenToInArabic(language)) {
    return {
      subject: `${one ? "عرض السعر" : "عروض الأسعار"} ${list} من ${companyName}`.slice(0, 300),
      message:
        `السادة ${customer || "الكرام"}،\n\nنرفق لكم ${one ? "عرض السعر" : "عروض الأسعار"} ${list}. ` +
        "يسعدنا الرد على أي استفسار.\n\nمع التحية،\n" + companyName,
    };
  }
  return {
    subject: `${one ? "Quotation" : "Quotations"} ${list} from ${companyName}`.slice(0, 300),
    message:
      `Dear ${customer || "Sir/Madam"},\n\nPlease find attached our ${one ? "quotation" : "quotations"} ${list}. ` +
      "Let us know if you have any questions.\n\nRegards,\n" + companyName,
  };
};

export const proformaText = (number: string | undefined, orderNumber: string, customer: string, companyName: string, language?: string | null): DocumentText =>
  writtenToInArabic(language)
    ? {
        subject: `الفاتورة المبدئية ${number} من ${companyName}`.trim(),
        message: `السادة ${customer}،\n\nنرفق لكم الفاتورة المبدئية ${number} الخاصة بأمر البيع ${orderNumber}.\n\nمع التحية،\n${companyName}`,
      }
    : {
        subject: `Proforma invoice ${number} from ${companyName}`.trim(),
        message: `Dear ${customer},\n\nPlease find attached our proforma invoice ${number} for sales order ${orderNumber}.\n\nRegards,\n${companyName}`,
      };
