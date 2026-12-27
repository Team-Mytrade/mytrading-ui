// Short path H6: an employee document whose scan says what was entered is verified without HR comparing the two.
// One switch (Off, Try, On), the kinds of document, and the list of what it did.
import { useCallback, useState } from "react";
import { ScaleIcon } from "@heroicons/react/24/outline";
import { formatDate } from "../../company/format";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import { documentTypeLabel } from "./documentTypes";
import { TOOL_BUTTON } from "./hrmsUi";

/** Who a document verified by the rule is verified by (verifiedBy). */
const RULE_NAME = "Document rule";

interface Settings extends ShortPathSettings { kinds: string[]; aiMessage: string | null }
interface Run extends ShortPathRun { documentId: number; kind: string; expiryDate: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Verify by rule": "التوثيق بقاعدة",
  "Documents verified by a rule": "مستندات توثّقها قاعدة",
  "When an employee document is uploaded with its scan, number and expiry date, AI reads the scan and the rule compares it with what was entered. If the kind, the number, the dates and the name all agree and it is still valid, it is verified. Anything else waits for HR, as today.":
    "عند رفع مستند موظف مع نسخته الممسوحة ورقمه وتاريخ انتهائه، يقرأ الذكاء الاصطناعي النسخة وتقارنها القاعدة بما أُدخل. إذا تطابق النوع والرقم والتواريخ والاسم وكان المستند ساريًا، يُوثَّق. وما عدا ذلك ينتظر الموارد البشرية، كما هو الحال اليوم.",
  "HR checks every document.": "تراجع الموارد البشرية كل مستند.",
  "Scans are read, but nothing is verified. The list shows which documents it would have verified.": "تُقرأ النسخ الممسوحة، لكن لا يُوثَّق شيء. تعرض القائمة المستندات التي كانت ستوثّقها.",
  "A document that agrees with its scan is verified without anyone looking at it.": "يُوثَّق المستند المطابق لنسخته الممسوحة دون أن يراجعه أحد.",
  "Most scans read a day": "أقصى عدد نسخ تُقرأ في اليوم",
  "Scans are sent to Anthropic's Claude to be read, in Try too, and each counts as one of your plan's AI uses. What was entered isn't sent, and what was read isn't kept. The rule shows that a scan agrees with what was typed, not that the document is genuine. Always left to HR: a scan that isn't clear, a number another employee has, and the documents of the person whose right the rule uses. Only documents uploaded after you switch it on or to Try are looked at.":
    "تُرسل النسخ الممسوحة إلى Claude من Anthropic لقراءتها، في وضع التجربة أيضًا، وتُحسب كل منها استخدامًا من استخدامات الذكاء الاصطناعي في خطتك. لا يُرسل ما أُدخل، ولا يُحفظ ما قُرئ. تُظهر القاعدة أن النسخة تطابق ما كُتب، لا أن المستند أصلي. ويُترك دائمًا للموارد البشرية: النسخة غير الواضحة، والرقم الموجود لدى موظف آخر، ومستندات صاحب الصلاحية التي تستخدمها القاعدة. ولا يُنظر إلا في المستندات التي تُرفع بعد التشغيل أو التحويل إلى تجربة.",
  "Only those who may verify documents can change this.": "لا يغيّر هذا إلا من يجوز لهم توثيق المستندات.",
  "Nothing yet. Documents uploaded from now on appear here a few minutes later.": "لا شيء بعد. تظهر هنا المستندات التي تُرفع من الآن فصاعدًا بعد بضع دقائق.",
  "From now on, scans of the chosen documents are sent to Anthropic's Claude, and those that agree with what was entered are verified without HR looking at them. Switch it on?":
    "من الآن فصاعدًا تُرسل نسخ المستندات المختارة إلى Claude من Anthropic، ويُوثَّق ما يطابق منها ما أُدخل دون أن تراجعه الموارد البشرية. هل تريد التشغيل؟",
  "Would verify": "كانت ستُوثَّق",
  "Verified": "وُثّقت",
  "Documents the rule may verify": "المستندات التي يجوز للقاعدة توثيقها",
  "Nothing can be read right now: {reason}.": "لا يمكن قراءة شيء الآن: {reason}.",
  "An administrator allows it in Company Settings, under AI features.": "يسمح بذلك مسؤول من إعدادات الشركة، ضمن ميزات الذكاء الاصطناعي.",
  "expires {date}": "ينتهي في {date}",
  "View the scan": "عرض النسخة",
  "Verified by the rule": "وثّقتها القاعدة",
  // Why nothing can be read
  "AI isn't set up on this server yet": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد",
  "Your company's AI settings can't be read right now": "تعذّرت قراءة إعدادات الذكاء الاصطناعي لشركتك الآن",
  "AI features are off for your company": "ميزات الذكاء الاصطناعي متوقفة لشركتك",
  "An administrator hasn't allowed AI to read employee documents": "لم يسمح مسؤول للذكاء الاصطناعي بقراءة مستندات الموظفين",
  "This month's AI uses are all used": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر",
  // The reasons the service gives
  "The scan isn't clear, or not one whole document": "النسخة غير واضحة، أو ليست مستندًا واحدًا كاملًا",
  "The scan is another kind of document": "النسخة لنوع آخر من المستندات",
  "The number couldn't be read": "تعذّرت قراءة الرقم",
  "The number on the scan isn't the one entered": "الرقم في النسخة ليس الرقم المُدخل",
  "The expiry date couldn't be read": "تعذّرت قراءة تاريخ الانتهاء",
  "The expiry date on the scan isn't the one entered": "تاريخ الانتهاء في النسخة ليس التاريخ المُدخل",
  "The issue date couldn't be read": "تعذّرت قراءة تاريخ الإصدار",
  "The issue date on the scan isn't the one entered": "تاريخ الإصدار في النسخة ليس التاريخ المُدخل",
  "The name couldn't be read": "تعذّرت قراءة الاسم",
  "The name on the scan isn't the employee's": "الاسم في النسخة ليس اسم الموظف",
  "The scan couldn't be read": "تعذّرت قراءة النسخة",
  "The stored scan is missing": "النسخة المحفوظة مفقودة",
  "Someone decided on it first": "بتّ فيه شخص أولًا",
  "The rule was switched off meanwhile": "أُوقفت القاعدة في هذه الأثناء",
  "Not a kind of document the rule may verify": "نوع مستند لا يجوز للقاعدة توثيقه",
  "The employee has left": "ترك الموظف العمل",
  "The rule uses this person's own right": "تستخدم القاعدة صلاحية هذا الشخص نفسه",
  "The number, the expiry date or the scan is missing": "الرقم أو تاريخ الانتهاء أو النسخة غير موجود",
  "It has expired": "انتهت صلاحيته",
  "The employee's record has no full name to compare": "لا يوجد اسم كامل في سجل الموظف للمقارنة",
  "Another employee has a document with this number": "لدى موظف آخر مستند بهذا الرقم",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Documents verified by a rule",
  intro: "When an employee document is uploaded with its scan, number and expiry date, AI reads the scan and the rule compares it with what was entered. If the kind, the number, the dates and the name all agree and it is still valid, it is verified. Anything else waits for HR, as today.",
  modes: {
    OFF: "HR checks every document.",
    TRY: "Scans are read, but nothing is verified. The list shows which documents it would have verified.",
    ON: "A document that agrees with its scan is verified without anyone looking at it.",
  },
  perDay: "Most scans read a day",
  always: "Scans are sent to Anthropic's Claude to be read, in Try too, and each counts as one of your plan's AI uses. What was entered isn't sent, and what was read isn't kept. The rule shows that a scan agrees with what was typed, not that the document is genuine. Always left to HR: a scan that isn't clear, a number another employee has, and the documents of the person whose right the rule uses. Only documents uploaded after you switch it on or to Try are looked at.",
  noRight: "Only those who may verify documents can change this.",
  empty: "Nothing yet. Documents uploaded from now on appear here a few minutes later.",
  outcomes: { WOULD: "Would verify", DONE: "Verified" },
  confirm: "From now on, scans of the chosen documents are sent to Anthropic's Claude, and those that agree with what was entered are verified without HR looking at them. Switch it on?",
};
// Those with a number and an expiry date (DocumentRuleService.KINDS)
const KINDS = ["PASSPORT", "VISA", "EMIRATES_ID", "IQAMA", "RESIDENCE_ID", "LABOUR_CARD", "WORK_PERMIT", "HEALTH_CARD", "DRIVER_LICENSE", "NATIONAL_ID"];
const API = "/v1/api/payroll/empdocuments/rule";

/** The mark on a document nobody in HR looked at. */
export const VerifiedByDocumentRule = ({ verifiedBy }: { verifiedBy?: string | null }) =>
  verifiedBy === RULE_NAME ? <RuleMark label={td("Verified by the rule")} /> : null;

/** The button on the Documents page, for those who may verify. onView: shows a document's scan. */
export function DocumentRuleButton({ onView }: { onView: (documentId: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={TOOL_BUTTON} onClick={() => setOpen(true)}><ScaleIcon className="h-3.5 w-3.5" />{td("Verify by rule")}</button>
      {open && <DocumentRule onClose={() => setOpen(false)} onView={onView} />}
    </>
  );
}

function DocumentRule({ onClose, onView }: { onClose: () => void; onView: (documentId: number) => void }) {
  const [kinds, setKinds] = useState<string[]>([]);
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  const onSettings = useCallback((s: Settings) => {
    // Never set up yet: the two every employee from abroad has
    setKinds(s.kinds?.length ? s.kinds : ["PASSPORT", "EMIRATES_ID"]);
    setAiMessage(s.aiMessage);
  }, []);

  return (
    <ShortPathDialog<Settings, Run> open canChange onClose={onClose} api={API} texts={TEXTS} td={td}
      onSettings={onSettings}
      extraBody={() => ({ kinds })}
      extra={(editable) => (
        <div className="w-full space-y-3">
          {aiMessage && (
            <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {td("Nothing can be read right now: {reason}.", { reason: td(aiMessage) })} {td("An administrator allows it in Company Settings, under AI features.")}
            </p>
          )}
          <fieldset>
            <legend className="text-xs text-slate-600">{td("Documents the rule may verify")}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <label key={k} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-slate-800 ${editable ? "cursor-pointer" : ""} ${kinds.includes(k) ? "border-cyan-500 bg-cyan-50" : "border-slate-200 bg-white"}`}>
                  <input type="checkbox" checked={kinds.includes(k)} disabled={!editable}
                    onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((c) => c !== k))} />
                  {documentTypeLabel(k)}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}
      describe={(r) => ({
        source: documentTypeLabel(r.kind),
        document: td("View the scan"),
        notes: [r.expiryDate && td("expires {date}", { date: formatDate(r.expiryDate) })],
      })}
      onOpenDocument={(r) => { onClose(); onView(r.documentId); }}
    />
  );
}
