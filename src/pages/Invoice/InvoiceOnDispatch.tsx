// Short path S5: invoices made, issued and emailed by rule when a dispatch is confirmed. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import { INVOICE_API } from "./invoiceShared";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

const API = `${INVOICE_API}/invoice-on-dispatch`;
/** Who issued an invoice made by the rule (Invoice.issuedBy). */
export const RULE_USER = "RULE-invoice-on-dispatch";

interface Settings extends ShortPathSettings { sendEmail: boolean }
interface Run extends ShortPathRun {
  dispatchNumber: string | null; invoiceId: number | null; invoiceNumber: string | null;
  emailState: "OFF" | "PENDING" | "SENT" | "NOT_SENT" | null; emailNote: string | null;
}

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Invoice on dispatch": "الفوترة عند الإرسال",
  "When a dispatch is confirmed, its invoice is made, issued and emailed by itself. Anything unusual is left to a person, as today.":
    "عند تأكيد الإرسالية تُنشأ فاتورتها وتُصدر وتُرسل بالبريد تلقائيًا. وكل ما هو غير معتاد يُترك لشخص، كما هو الحال اليوم.",
  "Every invoice is made by hand.": "تُنشأ كل فاتورة يدويًا.",
  "Nothing is made. The list shows which invoices the rule would have made.": "لا يُنشأ شيء. تعرض القائمة الفواتير التي كانت القاعدة ستنشئها.",
  "Invoices are issued without anyone looking at them first.": "تُصدر الفواتير دون أن يراجعها أحد أولًا.",
  "Largest invoice, with tax ({currency})": "أكبر فاتورة، شاملة الضريبة ({currency})",
  "Most invoices a day": "أقصى عدد فواتير في اليوم",
  "Email the invoice to the customer": "إرسال الفاتورة إلى العميل بالبريد",
  "Only people who may issue invoices can change this.": "لا يغيّر هذا إلا من يحق له إصدار الفواتير.",
  "Always left to a person: a customer's first invoice, a customer without a tax number or full billing address, a line without a tax rate, and counter sales (the till makes those).":
    "يُترك دائمًا لشخص: أول فاتورة للعميل، والعميل بلا رقم ضريبي أو بعنوان فوترة غير مكتمل، والبند بلا نسبة ضريبة، ومبيعات الكاونتر (تنشئ نقطة البيع فواتيرها).",
  "Nothing yet. Dispatches confirmed from now on appear here within a minute or two.": "لا شيء بعد. تظهر هنا الإرساليات المؤكدة من الآن خلال دقيقة أو دقيقتين.",
  "Emailed": "أُرسلت بالبريد",
  "Email waiting": "البريد في الانتظار",
  "Not emailed": "لم تُرسل بالبريد",
  "Made by the rule": "أنشأتها القاعدة",
  "From now on, invoices up to {amount} are issued as soon as the goods go out, without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تُصدر الفواتير حتى {amount} فور خروج البضاعة، دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  // The reasons the service gives
  "The customer's first invoice": "أول فاتورة للعميل",
  "The customer has no tax number": "ليس للعميل رقم ضريبي",
  "The customer's billing address isn't complete": "عنوان فوترة العميل غير مكتمل",
  "The customer's billing address has no state": "لا توجد ولاية في عنوان فوترة العميل",
  "Above the rule's largest invoice": "أكبر من الحد الأقصى للقاعدة",
  "The invoice would be for nothing": "ستكون قيمة الفاتورة صفرًا",
  "The dispatch is no longer confirmed": "لم تعد الإرسالية مؤكدة",
  "The customer has no email address": "ليس للعميل بريد إلكتروني",
  "Waits until ZATCA has cleared the invoice": "تنتظر اعتماد هيئة الزكاة والضريبة والجمارك للفاتورة",
  "ZATCA rejected the invoice": "رفضت هيئة الزكاة والضريبة والجمارك الفاتورة",
  "Waits until the invoice has its IRN": "تنتظر حصول الفاتورة على رقم IRN",
  "The invoice was cancelled": "أُلغيت الفاتورة",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Invoice on dispatch",
  intro: "When a dispatch is confirmed, its invoice is made, issued and emailed by itself. Anything unusual is left to a person, as today.",
  modes: {
    OFF: "Every invoice is made by hand.",
    TRY: "Nothing is made. The list shows which invoices the rule would have made.",
    ON: "Invoices are issued without anyone looking at them first.",
  },
  max: "Largest invoice, with tax ({currency})",
  perDay: "Most invoices a day",
  always: "Always left to a person: a customer's first invoice, a customer without a tax number or full billing address, a line without a tax rate, and counter sales (the till makes those).",
  noRight: "Only people who may issue invoices can change this.",
  empty: "Nothing yet. Dispatches confirmed from now on appear here within a minute or two.",
  confirm: "From now on, invoices up to {amount} are issued as soon as the goods go out, without anyone looking first. Switch it on?",
};
const EMAILS: Partial<Record<NonNullable<Run["emailState"]>, string>> = { SENT: "Emailed", PENDING: "Email waiting", NOT_SENT: "Not emailed" };

/** The mark on an invoice nobody looked at before it was issued. */
export const MadeByRule = ({ issuedBy }: { issuedBy?: string }) => (issuedBy === RULE_USER ? <RuleMark label={td("Made by the rule")} /> : null);

export const invoiceOnDispatchLabel = () => td("Invoice on dispatch");

export default function InvoiceOnDispatch({ open, canChange, onClose, onOpenInvoice }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenInvoice: (id: number) => void;
}) {
  const [sendEmail, setSendEmail] = useState(true);
  const onSettings = useCallback((s: Settings) => setSendEmail(s.sendEmail), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ sendEmail })}
      extra={(editable) => (
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={sendEmail} disabled={!editable} onChange={(e) => setSendEmail(e.target.checked)} />
          {td("Email the invoice to the customer")}
        </label>
      )}
      describe={(r) => {
        const email = r.emailState && EMAILS[r.emailState];
        return { source: r.dispatchNumber, document: r.invoiceId ? r.invoiceNumber : null, notes: [email && `${td(email)}${r.emailNote ? `: ${td(r.emailNote)}` : ""}`] };
      }}
      onOpenDocument={(r) => r.invoiceId && onOpenInvoice(r.invoiceId)}
    />
  );
}
