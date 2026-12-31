// Smart check assistant.document-questions: a question about one stored document, answered by AI from that file alone. Each
// sentence the answer rests on is shown with its page and whether the server found it in the file (crm-service
// DocumentQuestionService). Nothing is kept: the answers go when the box is closed.
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Loader2, Sparkles } from "lucide-react";
import { formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, fieldErrorOf } from "./crmShared";
import type { CrmDocument } from "./crmDocuments";

export interface QuestionStatus { on: boolean; message: string | null }
interface Quote { text: string; page: number | null; place: "FOUND" | "MISSING" | "UNCHECKED" }
interface Answer { answer: string | null; quotes: Quote[]; check: string[]; usedThisMonth: number; monthlyLimit: number | null }
interface Asked { id: number; question: string; answer: Answer }

const AR: Record<string, string> = {
  "Ask a question": "اطرح سؤالًا",
  "Close the questions": "إغلاق الأسئلة",
  "Your question about this document": "سؤالك عن هذا المستند",
  "e.g. When can we end this contract, and with how much notice?": "مثال: متى يمكننا إنهاء هذا العقد، وبأي مهلة إشعار؟",
  "The whole file is sent to Anthropic's AI. Your question and the answer aren't saved. Each question uses one AI use and stands on its own.":
    "يُرسل الملف كاملًا إلى الذكاء الاصطناعي من Anthropic ولا يُحفظ سؤالك ولا الإجابة. كل سؤال يُحسب استخدامًا واحدًا ويُقرأ وحده.",
  "Ask": "اسأل",
  "Reading the document…": "جارٍ قراءة المستند…",
  "No answer was found in this document. If it matters, look in the document yourself.": "لم يُعثر على إجابة في هذا المستند. إن كان الأمر مهمًا فابحث في المستند بنفسك.",
  "Written by AI. Read the sentences below before you rely on it.": "كتبه الذكاء الاصطناعي. اقرأ الجمل أدناه قبل الاعتماد عليه.",
  "From the document": "من المستند",
  "Page {n}": "صفحة {n}",
  "Found in the document": "موجودة في المستند",
  "Not found word for word: check it in the document": "لم تُوجد بنصها: تحقق منها في المستند",
  "Scanned page or photo: check it yourself": "صفحة ممسوحة أو صورة: تحقق منها بنفسك",
  "These numbers aren't in the document: {list}": "هذه الأرقام ليست في المستند: {list}",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "AI uses this month: {used}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used}",
  "The question couldn't be answered; try again": "تعذّرت الإجابة عن السؤال؛ حاول مرة أخرى",
  "The page could not be opened": "تعذّر فتح الصفحة",
  "Write your question": "اكتب سؤالك",
  "The file is protected; upload a copy without a password or protection": "الملف محمي؛ ارفع نسخة بلا كلمة مرور أو حماية",
  "The file couldn't be opened; it may be damaged": "تعذّر فتح الملف؛ قد يكون تالفًا",
  "The file couldn't be opened; it may be damaged or protected": "تعذّر فتح الملف؛ قد يكون تالفًا أو محميًا",
  "There is no text in this Word file; save it as PDF if it holds pictures": "لا نص في ملف Word هذا؛ احفظه بصيغة PDF إن كان يحتوي على صور",
  "The Word file is too long; upload the part you need as its own document": "ملف Word طويل جدًا؛ ارفع الجزء الذي تحتاجه كمستند مستقل",
  "This month's AI uses are used up.": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "Your plan doesn't include AI features.": "لا تشمل باقتك ميزات الذكاء الاصطناعي.",
  "AI features are off for your company. An administrator can turn them on in Company Settings.": "ميزات الذكاء الاصطناعي متوقفة لشركتك. يمكن لمسؤول تشغيلها من إعدادات الشركة.",
  "Your company's AI settings can't be read right now; try again shortly.": "تتعذّر قراءة إعدادات الذكاء الاصطناعي لشركتك الآن؛ حاول بعد قليل.",
  "AI isn't set up on this server yet: an administrator adds an Anthropic API key": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد: يضيف المسؤول مفتاح Anthropic API",
};
const TOO_LONG = /^The file has (\d+) pages; questions can be asked about files of up to (\d+) pages/;

const qt = (text: string, vars?: Record<string, string | number>) => {
  const long = language() === "ar" ? TOO_LONG.exec(text) : null;
  if (long) return `عدد صفحات الملف ${long[1]}؛ يمكن السؤال عن ملفات لا تتجاوز ${long[2]} صفحة. ارفع الجزء الذي تحتاجه كمستند مستقل.`;
  const own = (language() === "ar" ? AR[text] : undefined) ?? t(text);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** PDFs, photos and Word files (.docx); never the ID of a person. The server checks the same. */
export const canBeAsked = (doc: CrmDocument) =>
  doc.hasFile && doc.documentType !== "ID_DOCUMENT" && /\.(pdf|png|jpe?g|webp|docx)$/i.test(doc.fileName ?? "");

const PLACE: Record<Quote["place"], { text: string; tone: string }> = {
  FOUND: { text: "Found in the document", tone: "text-emerald-700 dark:text-emerald-300" },
  MISSING: { text: "Not found word for word: check it in the document", tone: "text-amber-800 dark:text-amber-200" },
  UNCHECKED: { text: "Scanned page or photo: check it yourself", tone: "text-amber-800 dark:text-amber-200" },
};
const SMALL = "text-xs text-slate-600 dark:text-gray-300";
const MAX = 500;

export function AskDocumentButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} className="inline-flex items-center gap-1 font-medium text-cyan-700 hover:underline dark:text-cyan-300">
      <Sparkles className="h-3.5 w-3.5" aria-hidden /> {qt(open ? "Close the questions" : "Ask a question")}
    </button>
  );
}

// The PDF in its own tab at the page; the tab is opened in the click, before the file is fetched, or browsers block it
async function openPage(doc: CrmDocument, page: number) {
  const tab = window.open("", "_blank");
  try {
    const res = await axios.get(`/v1/api/crm/documents/${doc.id}/file`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data as Blob], { type: "application/pdf" }));
    if (tab) {
      tab.opener = null;
      tab.location.href = `${url}#page=${page}`;
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (!tab) ToasterService.error(qt("The page could not be opened"));
  } catch (err) {
    tab?.close();
    ToasterService.error(apiError(err, qt("The page could not be opened")));
  }
}

export function DocumentQuestion({ doc, message }: { doc: CrmDocument; message: string | null }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked[]>([]);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const ask = async () => {
    const text = question.trim();
    if (busy) return;
    if (!text) {
      setError("Write your question");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // quiet: nothing is saved, so the app's own "Saved successfully" would be wrong
      const res = await axios.post<Answer>(`/v1/api/crm/documents/${doc.id}/question`, { question: text, language: language() }, { quiet: true } as object);
      if (!open.current) return;
      setAsked((before) => [{ id: before.length, question: text, answer: res.data }, ...before]);
      setQuestion("");
    } catch (err) {
      if (!open.current) return;
      const said = apiError(err, "The question couldn't be answered; try again");
      setError(Object.values(fieldErrorOf(said))[0] || said);
    } finally {
      if (open.current) setBusy(false);
    }
  };

  const field = `document-question-${doc.id}`;
  const last = asked[0]?.answer;
  return (
    <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-[#333]" data-smart-check="assistant.document-questions">
      {message ? (
        <p className={SMALL}>{qt(message)}</p>
      ) : (
        <div className="space-y-1.5">
          <label htmlFor={field} className="block text-xs font-semibold text-slate-600 dark:text-gray-300">{qt("Your question about this document")}</label>
          <textarea id={field} rows={2} dir="auto" maxLength={MAX} value={question} disabled={busy} onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                ask();
              }
            }}
            placeholder={qt("e.g. When can we end this contract, and with how much notice?")}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
          <p className="text-[11px] text-slate-500 dark:text-gray-400">
            {qt("The whole file is sent to Anthropic's AI. Your question and the answer aren't saved. Each question uses one AI use and stands on its own.")}
          </p>
          <button type="button" onClick={ask} disabled={busy}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-60">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} {qt(busy ? "Reading the document…" : "Ask")}
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{qt(error)}</p>}
      <div aria-live="polite" className="space-y-3">
        {asked.map(({ id, question: q, answer: a }) => (
          <article key={id} className="space-y-2 rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-[#222222]">
            <p dir="auto" className="text-xs font-semibold text-slate-800 dark:text-gray-100">{q}</p>
            {a.answer === null ? (
              <p className={SMALL}>{qt("No answer was found in this document. If it matters, look in the document yourself.")}</p>
            ) : (
              <>
                <p dir="auto" className="whitespace-pre-line text-sm text-slate-800 dark:text-gray-100">{a.answer}</p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400">{qt("Written by AI. Read the sentences below before you rely on it.")}</p>
                {a.check.length > 0 && (
                  <p role="alert" className="text-xs font-medium text-amber-800 dark:text-amber-200">{qt("These numbers aren't in the document: {list}", { list: a.check.join(" · ") })}</p>
                )}
                <p className="text-xs font-semibold text-slate-600 dark:text-gray-300">{qt("From the document")}</p>
                <ul className="space-y-2">
                  {a.quotes.map((quote) => (
                    <li key={quote.text} className="border-s-2 border-slate-300 ps-2.5 dark:border-[#444]">
                      <blockquote dir="auto" className="text-xs text-slate-700 dark:text-gray-200">{quote.text}</blockquote>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
                        {quote.page !== null && (
                          <button type="button" onClick={() => openPage(doc, quote.page as number)} className="font-medium text-cyan-700 hover:underline dark:text-cyan-300">
                            {qt("Page {n}", { n: formatNumber(quote.page) })}
                          </button>
                        )}
                        <span className={PLACE[quote.place].tone}>{qt(PLACE[quote.place].text)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </article>
        ))}
      </div>
      {last && (
        <p className="text-[11px] text-slate-500 dark:text-gray-400">
          {last.monthlyLimit === null ? qt("AI uses this month: {used}", { used: formatNumber(last.usedThisMonth) })
            : qt("AI uses this month: {used} of {limit}", { used: formatNumber(last.usedThisMonth), limit: formatNumber(last.monthlyLimit) })}
        </p>
      )}
    </div>
  );
}
