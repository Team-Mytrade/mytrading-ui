// Short path R2: the little a customer paid short on an invoice is written off by rule. The switch (Off, Try, On) and what it did.
import { useCallback, useState } from "react";
import { INVOICE_API } from "./invoiceShared";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

/** Who received a receipt made by the rule (PaymentReceipt.receivedBy). */
const RULE_USER = "RULE-auto-writeoff";

interface Settings extends ShortPathSettings { waitDays: number; maxPercent: number }
interface Run extends ShortPathRun { sourceNumber: string | null; receiptId: number | null; receiptNumber: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Small differences": "الفروق الصغيرة",
  "When a customer pays an invoice a little short, the rest is written off some days later and the invoice is paid. Bigger amounts stay open, as today.":
    "عندما يدفع العميل فاتورة ناقصة بمبلغ صغير، يُشطب الباقي بعد أيام وتصبح الفاتورة مدفوعة. أما المبالغ الأكبر فتبقى مفتوحة كما هو الحال اليوم.",
  "What is left on an invoice stays open until a person deals with it.": "يبقى المتبقي على الفاتورة مفتوحًا حتى يعالجه شخص.",
  "Nothing is written off. The list shows what the rule would have written off.": "لا يُشطب شيء. تعرض القائمة ما كانت القاعدة ستشطبه.",
  "Small differences are written off without anyone looking at them first.": "تُشطب الفروق الصغيرة دون أن يراجعها أحد أولًا.",
  "Largest write-off ({currency})": "أكبر مبلغ يُشطب ({currency})",
  "Most write-offs a day": "أقصى عدد عمليات شطب في اليوم",
  "At most this much of the invoice (%)": "بحد أقصى من قيمة الفاتورة (%)",
  "Days to wait after the payment": "أيام الانتظار بعد الدفع",
  "The amount goes to the account Small payment differences. VAT or GST on the invoice doesn't change.": "يُقيَّد المبلغ في حساب «Small payment differences». ولا تتغير الضريبة على الفاتورة.",
  "Always left to a person: a customer with unused credit, or written off 3 times in 12 months already; an invoice with a finance partner; and, in rupees, what may be tax the customer kept back (TDS). A cheque has to clear first. What a customer paid too much stays their credit.":
    "يُترك دائمًا لشخص: عميل لديه رصيد غير مستخدم، أو شُطب له 3 مرات خلال 12 شهرًا؛ وفاتورة لدى شريك تمويل؛ وبالروبية ما قد يكون ضريبة اقتطعها العميل (TDS). ويجب أن يُصرف الشيك أولًا. وما دفعه العميل زيادةً يبقى رصيدًا له.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. Payments from now on that leave a little open appear here once the days to wait have passed.": "لا شيء بعد. تظهر هنا الدفعات التي تترك مبلغًا صغيرًا مفتوحًا من الآن، بعد انقضاء أيام الانتظار.",
  "From now on, up to {amount} that a customer pays short on an invoice is written off without anyone looking first. Switch it on?":
    "من الآن فصاعدًا يُشطب ما ينقص من دفعة العميل على الفاتورة حتى {amount} دون أن يراجعه أحد أولًا. هل تريد التشغيل؟",
  "Would write off": "كانت ستُشطب",
  "Written off": "شُطبت",
  "Written off by the rule": "شطبته القاعدة",
  // The reasons the service gives
  "The invoice is with a finance partner": "الفاتورة لدى شريك تمويل",
  "The customer has unused credit that can pay it": "لدى العميل رصيد غير مستخدم يمكن أن يسدده",
  "It may be tax the customer kept back (TDS)": "قد يكون ضريبة اقتطعها العميل (TDS)",
  "Written off for this customer 3 times in 12 months already": "شُطب لهذا العميل 3 مرات خلال 12 شهرًا",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Small differences",
  intro: "When a customer pays an invoice a little short, the rest is written off some days later and the invoice is paid. Bigger amounts stay open, as today.",
  modes: {
    OFF: "What is left on an invoice stays open until a person deals with it.",
    TRY: "Nothing is written off. The list shows what the rule would have written off.",
    ON: "Small differences are written off without anyone looking at them first.",
  },
  max: "Largest write-off ({currency})",
  perDay: "Most write-offs a day",
  always: "Always left to a person: a customer with unused credit, or written off 3 times in 12 months already; an invoice with a finance partner; and, in rupees, what may be tax the customer kept back (TDS). A cheque has to clear first. What a customer paid too much stays their credit.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. Payments from now on that leave a little open appear here once the days to wait have passed.",
  outcomes: { WOULD: "Would write off", DONE: "Written off" },
  confirm: "From now on, up to {amount} that a customer pays short on an invoice is written off without anyone looking first. Switch it on?",
};

/** The mark on a write-off nobody looked at first. */
export const WrittenOffByRule = ({ receivedBy }: { receivedBy?: string }) => (receivedBy === RULE_USER ? <RuleMark label={td("Written off by the rule")} /> : null);

export const smallDifferencesLabel = () => td("Small differences");

export default function SmallDifferences({ open, canChange, onClose, onOpenReceipt }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenReceipt: (id: number) => void;
}) {
  const [own, setOwn] = useState({ waitDays: "3", maxPercent: "1" });
  const onSettings = useCallback((s: Settings) => setOwn({ waitDays: String(s.waitDays), maxPercent: String(s.maxPercent) }), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={`${INVOICE_API}/receipts/small-differences`} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ waitDays: Number(own.waitDays), maxPercent: Number(own.maxPercent) })}
      extra={(editable) => (
        <div className="min-w-0 flex-1 space-y-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-600">{td("At most this much of the invoice (%)")}
              <input type="number" min={0.01} max={5} step="any" className={PATH_INPUT} value={own.maxPercent} disabled={!editable} onChange={(e) => setOwn({ ...own, maxPercent: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("Days to wait after the payment")}
              <input type="number" min={1} max={30} className={PATH_INPUT} value={own.waitDays} disabled={!editable} onChange={(e) => setOwn({ ...own, waitDays: e.target.value })} />
            </label>
          </div>
          <p className="text-xs text-slate-500">{td("The amount goes to the account Small payment differences. VAT or GST on the invoice doesn't change.")}</p>
        </div>
      )}
      describe={(r) => ({ source: r.sourceNumber, document: r.receiptId ? r.receiptNumber : null, notes: [] })}
      onOpenDocument={(r) => r.receiptId && onOpenReceipt(r.receiptId)}
    />
  );
}
