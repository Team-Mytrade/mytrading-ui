import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Copy, Sparkles } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatMoney } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { RFQ_BASE } from "../../purchase/rfqApi";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";

// Why the chosen vendors win an RFQ, written by AI from the quotes (purchase.rfq-explained). The figures beside it are
// worked out by the purchase service. Nothing is saved: the person corrects the words and copies them.

interface Explanation {
  text: string;
  // Numbers in it that aren't in the quotes
  check: string[];
  figures: {
    currency: string | null; items: number; notCompared: number; atCheapest: number;
    chosenTotal: number | null; cheapestTotal: number | null; extra: number | null;
  };
}

const MAX_NOTE = 300;

const AR: Record<string, string> = {
  "Explain the choice": "شرح الاختيار",
  "What else decided it (optional)": "ما الذي حسم الاختيار أيضًا (اختياري)",
  "Write with AI": "اكتب بالذكاء الاصطناعي",
  "Writing…": "جارٍ الكتابة…",
  "The quotes, the vendors' notes and their payment terms are sent to the AI; the vendors' names are not.": "تُرسل العروض وملاحظات الموردين وشروط الدفع إلى الذكاء الاصطناعي؛ ولا تُرسل أسماء الموردين.",
  "Choose the vendor for each item first.": "اختر أولًا المورد لكل صنف.",
  "The choice could not be explained": "تعذّر شرح الاختيار",
  "The explanation": "الشرح",
  "Written by AI from the quotes. Read and correct it, then copy it: it isn't saved here.": "كتبه الذكاء الاصطناعي من العروض. اقرأه وصحّحه ثم انسخه: لا يُحفظ هنا.",
  "Check these numbers: they aren't in the quotes:": "تحقّق من هذه الأرقام: ليست في العروض:",
  "Chosen: {chosen}. Cheapest quotes: {cheapest}.": "المختار: {chosen}. أرخص العروض: {cheapest}.",
  "Costs {extra} more.": "يزيد بمقدار {extra}.",
  "No cheaper choice.": "لا يوجد اختيار أرخص.",
  "Not compared, no exchange rate: {count} item(s).": "لم تُقارن لعدم وجود سعر صرف: {count} من الأصناف.",
  "Copy": "نسخ",
  "It could not be copied. Select the text and copy it.": "تعذّر النسخ. حدّد النص وانسخه.",
};

const tw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** lines: the vendor chosen per item so far; an awarded request is explained as it was awarded. Key it by both. */
export default function RfqAwardWhy({ rfqId, lines, awarded }: {
  rfqId: number; lines: { rfqLineId: number; rfqVendorId: number }[]; awarded: boolean;
}) {
  const [note, setNote] = useState("");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Explanation | null>(null);
  const [text, setText] = useState("");
  // An answer for a choice that has changed since is dropped
  const choice = JSON.stringify(lines);
  const current = useRef(choice);
  useEffect(() => {
    current.current = choice;
    setMade(null);
    setError(null);
    setWriting(false);
    return () => {
      current.current = "";
    };
  }, [choice]);

  const nothingChosen = !awarded && lines.length === 0;
  const write = async () => {
    setWriting(true);
    setError(null);
    try {
      const { data } = await axios.post<Explanation>(`${RFQ_BASE}/${rfqId}/explain`,
        { lines, note: note.trim() || null, language: language() === "ar" ? "AR" : "EN" }, { quiet: true } as object);
      if (current.current !== choice) return;
      setMade({ ...data, check: data.check ?? [] });
      setText(data.text);
    } catch (err) {
      if (current.current === choice) setError(errorText(err, tw("The choice could not be explained")));
    } finally {
      if (current.current === choice) setWriting(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      ToasterService.success(t("Copied."));
    } catch {
      ToasterService.error(tw("It could not be copied. Select the text and copy it."));
    }
  };

  const f = made?.figures;
  const money = (value: number) => formatMoney(value, f?.currency ? { currency: f.currency } : undefined);
  // Numbers the person has since taken out aren't asked about any more
  const check = made?.check.filter((n) => text.includes(n)) ?? [];
  const FIELD = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
  const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
  return (
    <div className="space-y-2 border-t border-slate-100 px-4 py-3 dark:border-gray-800" data-rfq-why>
      <h4 className="text-sm font-semibold text-slate-800 dark:text-white">{tw("Explain the choice")}</h4>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-60 flex-1">
          <label className={LABEL} htmlFor="rfq-why-note">{tw("What else decided it (optional)")}</label>
          <input id="rfq-why-note" className={FIELD} value={note} maxLength={MAX_NOTE} onChange={(e) => setNote(e.target.value)} />
        </div>
        <button type="button" className={SECONDARY_BUTTON} disabled={writing || nothingChosen} onClick={() => void write()}>
          <Sparkles className="h-4 w-4" /> {tw(writing ? "Writing…" : "Write with AI")}
        </button>
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {tw(nothingChosen ? "Choose the vendor for each item first."
          : "The quotes, the vendors' notes and their payment terms are sent to the AI; the vendors' names are not.")}
      </p>
      {error && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      {made && f && (
        <div className="space-y-1.5" role="status">
          <label className={LABEL} htmlFor="rfq-why-text">{tw("The explanation")}</label>
          <textarea id="rfq-why-text" rows={4} dir="auto" className={FIELD} value={text} onChange={(e) => setText(e.target.value)} />
          {check.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{tw("Check these numbers: they aren't in the quotes:")} <bdi>{check.join(" · ")}</bdi></p>
          )}
          <p className="text-xs text-slate-600 dark:text-gray-300">
            {f.chosenTotal != null && f.cheapestTotal != null && (
              <>
                {tw("Chosen: {chosen}. Cheapest quotes: {cheapest}.", { chosen: money(f.chosenTotal), cheapest: money(f.cheapestTotal) })}{" "}
                {f.extra ? tw("Costs {extra} more.", { extra: money(f.extra) }) : tw("No cheaper choice.")}{" "}
              </>
            )}
            {f.notCompared > 0 && tw("Not compared, no exchange rate: {count} item(s).", { count: f.notCompared })}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-gray-400">{tw("Written by AI from the quotes. Read and correct it, then copy it: it isn't saved here.")}</p>
            <button type="button" className={SECONDARY_BUTTON} disabled={!text.trim()} onClick={() => void copy()}><Copy className="h-4 w-4" /> {tw("Copy")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
