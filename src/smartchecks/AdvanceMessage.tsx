import { useState } from "react";
import { useCompany } from "../company/companyApi";
import { st } from "./smartCheckWords";

interface Props { order: string; customer: string | null; total: string; advance: string; arabic: boolean }

/** The words for the customer, in the language chosen here and not the screen's. Says nothing of overdue invoices or the limit itself. */
const words = ({ order, customer, total, advance }: Props, company: string, arabic: boolean) => (arabic
  ? [customer ? `السادة ${customer}،` : "تحية طيبة،", "",
    `شكرًا لكم على طلبكم ${order} بقيمة ${total}. مع هذا الطلب يتجاوز حسابكم الائتمان المتفق عليه بمبلغ ${advance}.`,
    `نرجو سداد ${advance} مقدمًا حتى نتمكن من المضي في الطلب، مع ذكر الرقم ${order} مرجعًا للدفع.`, "", "مع الشكر،", company]
  : [customer ? `Dear ${customer},` : "Hello,", "",
    `Thank you for your order ${order} of ${total}. With this order your account is ${advance} over the agreed credit.`,
    `Please pay ${advance} in advance so that we can go ahead with it, and give ${order} as the payment reference.`, "", "Thank you,", company]
).join("\n").trim();

/** Credit hold advice: a message asking the customer for the advance, to change and copy. Nothing is sent from here. */
export default function AdvanceMessage(props: Props) {
  const { company } = useCompany();
  const [open, setOpen] = useState(false);
  const [arabic, setArabic] = useState(props.arabic);
  // What the person typed; null: the words as drafted
  const [typed, setTyped] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const text = typed ?? words(props, company?.companyName ?? "", arabic);
  const small = "rounded-md border border-cyan-600 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 dark:text-cyan-200 dark:hover:bg-cyan-900/40";
  if (!open) {
    return <button type="button" className={`mt-2 ${small}`} onClick={() => setOpen(true)}>{st("Write the message to the customer")}</button>;
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid(st("Copied"));
    } catch {
      setSaid(st("The text could not be copied. Select it and copy it yourself."));
    }
  };
  const choose = (next: boolean) => { setArabic(next); setTyped(null); setSaid(null); };
  return (
    <div className="mt-2 space-y-2 font-normal" data-advance-message>
      <div className="flex flex-wrap gap-2">
        {([[false, "English"], [true, "العربية"]] as const).map(([is, name]) => (
          <button key={name} type="button" aria-pressed={arabic === is} disabled={arabic === is} onClick={() => choose(is)}
            className={`rounded-md border px-2 py-1 text-xs ${arabic === is ? "border-cyan-600 bg-cyan-100 font-semibold dark:bg-cyan-900/40" : "border-slate-300 dark:border-gray-700"}`}>{name}</button>
        ))}
      </div>
      <textarea aria-label={st("Message to the customer")} dir={arabic ? "rtl" : "ltr"} rows={11} maxLength={2000} value={text}
        onChange={(e) => { setTyped(e.target.value); setSaid(null); }}
        // The message's own side: the text-left / text-right classes are mirrored on an Arabic screen
        style={{ textAlign: arabic ? "right" : "left" }}
        className="w-full rounded-md border border-slate-300 bg-white p-2 text-sm text-slate-900 dark:border-gray-700 dark:bg-[#1b1b1b] dark:text-gray-100" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={copy} className={small}>{st("Copy")}</button>
        <span className="opacity-80" role="status">{said ?? st("Nothing is sent from here: copy it into an email or WhatsApp. Changing the language starts it again.")}</span>
      </div>
    </div>
  );
}
