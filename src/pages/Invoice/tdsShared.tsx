// India's tax deducted from vendor payments (TAX-6, backlog 9.2.4): what a payment would have deducted, and shared texts.
import React, { useEffect, useState } from "react";
import axios from "axios";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { useCompany } from "../../company/companyApi";
import { language, t } from "../../i18n/i18n";
import { INVOICE_API, money, todayInput } from "./invoiceShared";

export const TDS_API = `${INVOICE_API}/tds`;
export const TCS_API = `${INVOICE_API}/tcs`;

const AR: Record<string, string> = {
  "TDS on payments": "الضريبة المقتطعة TDS",
  "Register": "السجل",
  "Vendors": "الموردون",
  "Sections and rates": "البنود والنسب",
  "Section": "البند",
  "Taxed amount": "المبلغ الخاضع",
  "Rate": "النسبة",
  "Tax": "الضريبة",
  "Tax deducted": "الضريبة المقتطعة",
  "Deductions": "الاقتطاعات",
  "Paid for": "عن",
  "Advance": "دفعة مقدمة",
  "Not deducted": "لم تُقتطع",
  "Awaiting approval": "بانتظار الاعتماد",
  "No PAN": "بلا PAN",
  "Nothing was deducted in this period.": "لم يُقتطع شيء في هذه الفترة.",
  "No vendor is set up. Tax is deducted only from the vendors listed here.": "لا مورد معدّ. تُقتطع الضريبة من الموردين المذكورين هنا فقط.",
  "Add vendor": "إضافة مورد",
  "Tax from a vendor": "الضريبة من مورد",
  "Section of income tax": "بند ضريبة الدخل",
  "Lower rate certificate number": "رقم شهادة النسبة المخفضة",
  "Certificate rate %": "نسبة الشهادة %",
  "Certificate from": "الشهادة من",
  "Certificate to": "الشهادة إلى",
  "Certificate amount limit": "حد مبلغ الشهادة",
  "Certificate": "الشهادة",
  "Stop deducting from this vendor": "إيقاف الاقتطاع من هذا المورد",
  "What was deducted stays.": "يبقى ما اقتُطع.",
  "Stop": "إيقاف",
  "Add section": "إضافة بند",
  "Section code": "رمز البند",
  "What for": "الغرض",
  "Individual / HUF %": "فرد / HUF %",
  "Others %": "آخرون %",
  "Without PAN %": "بلا PAN %",
  "Above, one payment": "فوق، دفعة واحدة",
  "Above, a month": "فوق، شهر",
  "Above, a year": "فوق، سنة",
  "Only on what is above the year's limit": "على ما فوق حد السنة فقط",
  "In use": "مستعمل",
  "Not in use": "غير مستعمل",
  "Check these with your accountant: they are the usual rates and limits, and the law changes them. The financial year is April to March.":
    "راجعها مع محاسبك: هي النسب والحدود المعتادة، والقانون يغيّرها. السنة المالية من أبريل إلى مارس.",
  "Tax is deducted when a payment or advance is recorded, without GST shown on the bill. A change here doesn't change earlier deductions.":
    "تُقتطع الضريبة عند تسجيل الدفعة أو الدفعة المقدمة، دون GST المبيّنة في الفاتورة. لا يغيّر التعديل هنا الاقتطاعات السابقة.",
  "Tax deducted (TDS)": "الضريبة المقتطعة (TDS)",
  "The vendor is given": "يُدفع للمورد",
  "Don't deduct tax": "لا تقتطع الضريبة",
  "Why not?": "لماذا؟",
  "Below the limit": "دون الحد",
  "Above the year's limit": "فوق حد السنة",
  "Above the limit for one payment": "فوق حد الدفعة الواحدة",
  "Above the month's limit": "فوق حد الشهر",
  "Saved": "تم الحفظ",
  "Could not load": "تعذّر التحميل",
  "Could not save": "تعذّر الحفظ",
  "Choose the vendor": "اختر المورد",
  "Choose the section": "اختر البند",
  "From": "من",
  "To": "إلى",
  "On": "على",
  "TCS on sales": "الضريبة المحصلة TCS",
  "Collections": "التحصيلات",
  "Tax collected": "الضريبة المحصلة",
  "Nothing was collected in this period.": "لم يُحصَّل شيء في هذه الفترة.",
  "Buyers to Excel": "المشترون إلى Excel",
  "A customer has no PAN.": "عميل بلا PAN.",
  "Products": "المنتجات",
  "Customers": "العملاء",
  "Goods and rates": "البضائع والنسب",
  "Goods": "البضائع",
  "Amount with GST": "المبلغ مع GST",
  "Rate %": "النسبة %",
  "Only when one costs more than": "فقط إذا زاد سعر الواحد على",
  "Declaration (27C)": "الإقرار (27C)",
  "Declaration to": "الإقرار حتى",
  "Collection code": "رمز التحصيل",
  "Add product": "إضافة منتج",
  "Add customer": "إضافة عميل",
  "Add goods": "إضافة بضائع",
  "Tax on a product": "الضريبة على منتج",
  "Choose the product": "اختر المنتج",
  "Choose the customer": "اختر العميل",
  "Choose what the goods are": "اختر نوع البضائع",
  "Tax is collected on no product.": "لا تُحصَّل الضريبة على أي منتج.",
  "No customer is added.": "لم يُضف عميل.",
  "What was collected stays.": "يبقى ما حُصِّل.",
  "When an invoice with one of these products is issued, a second document (TCS debit note) asks the customer for the tax. Sales, GST and e-invoices don't change.":
    "عند إصدار فاتورة فيها أحد هذه المنتجات يُصدر مستند ثانٍ (إشعار TCS) يطلب الضريبة من العميل. لا تتغير المبيعات وGST والفواتير الإلكترونية.",
  "The PAN is read from the GSTIN. Add customers without one, or with a declaration that the goods are used to make things: then no tax is collected.":
    "يُقرأ PAN من GSTIN. أضف العملاء الذين لا GSTIN لهم أو لديهم إقرار بأن البضائع للتصنيع، فلا تُحصَّل الضريبة حينها.",
  "Check these with your accountant: they are the usual rates, and the law changes them.": "راجعها مع محاسبك: هي النسب المعتادة، والقانون يغيّرها.",
  "Deposits": "الإيداعات",
  "To deposit": "للإيداع",
  "Record deposit": "تسجيل إيداع",
  "Deposit": "إيداع",
  "Nothing is waiting to be deposited.": "لا شيء بانتظار الإيداع.",
  "No deposits in this year.": "لا إيداعات في هذه السنة.",
  "Due by": "تستحق في",
  "Paid on": "تاريخ السداد",
  "Paid": "المسدد",
  "of": "من",
  "Challan": "قسيمة الإيداع",
  "No details yet": "بلا تفاصيل بعد",
  "From account": "من حساب",
  "Interest": "فائدة",
  "Interest and fee": "الفائدة والرسم",
  "Fee": "رسم",
  "Late: use the interest of": "متأخر: استخدم فائدة",
  "Unused": "غير مستعمل",
  "Head": "الفئة",
  "BSR code (7 digits)": "رمز BSR (7 أرقام)",
  "Challan number (5 digits)": "رقم القسيمة (5 أرقام)",
  "Choose the deductions it pays": "اختر الاقتطاعات التي يسددها",
  "Take back": "إلغاء",
  "Take back the deposit": "إلغاء الإيداع",
  "Taken back": "أُلغي",
  "The books are put back and its deductions are owed again.": "تُعاد القيود وتصبح اقتطاعاته مستحقة من جديد.",
  "Why?": "لماذا؟",
  "Financial year": "السنة المالية",
  "Deductees to Excel": "المقتطَع منهم إلى Excel",
  "Challans to Excel": "القسائم إلى Excel",
  "Filed on": "قُدّم في",
  "Mark as filed": "وضع علامة «قُدّم»",
  "Not filed": "لم يُقدَّم",
  "Token number": "رقم الإيصال",
  "Deposited": "أُودع",
  "Not deposited": "لم يُودع",
  "Lower rate (A)": "نسبة مخفضة (A)",
  "No PAN (C)": "بلا PAN (C)",
  "It changed after it was filed: file a correction.": "تغيّر بعد تقديمه: قدّم تصحيحًا.",
  "Fee for filing late": "رسم التأخر في التقديم",
  "The company's TAN is missing.": "رقم TAN للشركة غير مدخل.",
  "Some of the tax isn't deposited.": "بعض الضريبة لم يُودع.",
  "A deposit has no BSR code or challan number.": "إيداع بلا رمز BSR أو رقم قسيمة.",
  "A vendor has no PAN.": "مورد بلا PAN.",
  "Enter these in the government's return utility (RPU): it makes the file to upload. Pending and skipped payments aren't in it.":
    "أدخلها في أداة الإقرار الحكومية (RPU) فهي تنشئ الملف المرفوع. لا تشمل الدفعات المعلقة وغير المقتطع منها.",
  "Tax deduction account number (TAN)": "رقم حساب اقتطاع الضريبة (TAN)",
  "The quarter is no longer marked as filed.": "لن يعود الربع موسومًا بأنه قُدّم.",
  // Deducted by customers (step 3)
  "Deducted by customers": "اقتطعها العملاء",
  "A TAN is 4 letters, 5 digits and a letter": "رقم TAN أربعة أحرف وخمسة أرقام وحرف",
  "April to June": "أبريل إلى يونيو",
  "July to September": "يوليو إلى سبتمبر",
  "October to December": "أكتوبر إلى ديسمبر",
  "January to March": "يناير إلى مارس",
  "Not checked": "لم تُطابَق",
  "Matches 26AS": "تطابق 26AS",
  "26AS shows less": "26AS تُظهر أقل",
  "26AS shows more": "26AS تُظهر أكثر",
  "receipts": "سندات قبض",
  "receipt": "سند قبض",
  "quarter not checked against 26AS yet": "ربع لم يُطابَق مع 26AS بعد",
  "quarter differs from 26AS: ask the customer to correct their return, or find the receipt":
    "ربع يختلف عن 26AS: اطلب من العميل تصحيح إقراره، أو ابحث عن سند القبض",
  "Check against 26AS": "المطابقة مع 26AS",
  "Customer missing from the list": "عميل غير موجود في القائمة",
  "quarters not checked against 26AS yet": "أرباع لم تُطابَق مع 26AS بعد",
  "quarters differ from 26AS: ask the customer to correct their return, or find the receipt":
    "أرباع تختلف عن 26AS: اطلب من العميل تصحيح إقراره، أو ابحث عن سند القبض",
  "No customer deducted tax this year.": "لم يقتطع أي عميل ضريبة هذه السنة.",
  "Record the tax on the receipt under Payment Receipts. Download Form 26AS or the AIS from the income tax portal each quarter and enter what it shows for each customer. A receipt counts in the quarter of its date.":
    "سجّل الضريبة على سند القبض في سندات القبض. نزّل نموذج 26AS أو AIS من بوابة ضريبة الدخل كل ربع وأدخل ما يُظهره لكل عميل. يُحتسب سند القبض في ربع تاريخه.",
  "Customer's TAN": "رقم TAN للعميل",
  "Form 16A number": "رقم نموذج 16A",
  "No receipt of this customer in the quarter has tax deducted.": "لا يوجد سند قبض لهذا العميل في الربع اقتُطعت منه ضريبة.",
  "Leave everything empty to take the quarter off the list.": "اترك كل الحقول فارغة لإزالة الربع من القائمة.",
};
export const tt = (text: string) => (language() === "ar" && AR[text]) || t(text);

/** The year India's financial year (April to March) started in. */
export const currentFinancialYear = () => Number(todayInput().slice(0, 4)) - (Number(todayInput().slice(5, 7)) >= 4 ? 0 : 1);

export const FinancialYearSelect: React.FC<{ year: number; onChange: (year: number) => void }> = ({ year, onChange }) => (
  <select aria-label={tt("Financial year")} value={year} onChange={(e) => onChange(Number(e.target.value))}
    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200">
    {Array.from({ length: 6 }, (_, i) => currentFinancialYear() - i).map((y) => <option key={y} value={y}>{`${y}-${String(y + 1).slice(2)}`}</option>)}
  </select>
);

interface Preview {
  applies: boolean;
  section?: string | null;
  pan?: string | null;
  rows: { invoiceId?: number | null; amount: number; taxed: number; rate: number; tax: number; why: string }[];
  tax: number;
}

/** The tax a payment would have deducted; nothing for other companies and vendors. */
export const TdsPreview: React.FC<{
  vendorId: string; date: string; total: number; lines: { invoiceId?: number; amount: number }[]; skip: boolean; reason: string;
  onSkip: (skip: boolean) => void; onReason: (reason: string) => void;
}> = ({ vendorId, date, total, lines, skip, reason, onSkip, onReason }) => {
  const { company } = useCompany();
  const [preview, setPreview] = useState<Preview | null>(null);
  const india = company?.currency === "INR";
  const body = JSON.stringify({ vendorId: Number(vendorId), date: date || null, totalAmount: total, allocations: lines.filter((l) => l.amount > 0) });
  useEffect(() => {
    if (!india || !vendorId || !(total > 0)) {
      setPreview(null);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      axios.post<Preview>(`${TDS_API}/preview`, JSON.parse(body), { skipSessionExpiredHandling: true } as object)
        .then((res) => { if (!stale) setPreview(res.data); })
        .catch(() => { if (!stale) setPreview(null); });
    }, 400);
    return () => { stale = true; clearTimeout(timer); };
  }, [india, vendorId, total, body]);
  if (!preview?.applies) return null;
  const tax = skip ? 0 : Number(preview.tax);
  const taxed = preview.rows.filter((r) => Number(r.taxed) > 0);
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 sm:col-span-2 dark:border-gray-700 dark:text-gray-200">
      <p>
        {tt("Tax deducted (TDS)")} · {preview.section}: <strong>{money(tax, "INR")}</strong> · {tt("The vendor is given")} <strong>{money(total - tax, "INR")}</strong>
      </p>
      <p className="text-xs text-slate-500">
        {taxed.length === 0 ? tt("Below the limit") : taxed.map((r) => `${Number(r.rate)}% ${tt("On")} ${money(r.taxed, "INR")} (${tt(r.why)})`).join(" · ")}
      </p>
      <label className="mt-1 flex items-center gap-2 text-xs">
        <input type="checkbox" checked={skip} onChange={(e) => onSkip(e.target.checked)} />{tt("Don't deduct tax")}
      </label>
      {skip && <FloatingInput label={tt("Why not?")} name="tdsReason" required value={reason} onChange={(e) => onReason(e.target.value)} />}
    </div>
  );
};
