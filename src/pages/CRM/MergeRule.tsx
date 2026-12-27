// Short path C3: leads entered twice, with the same tax number and the same phone or email, become one. The switch (Off, Try,
// On), its limits, and what the rule did. CRM admins only.
import { useNavigate } from "react-router-dom";
import ShortPathDialog, { PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Run extends ShortPathRun { sourceId: number; leadName: string | null; companyName: string | null; leads: number }

// This file's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Merge rule": "قاعدة الدمج",
  "Duplicate leads merged by rule": "دمج العملاء المحتملين المكررين بالقاعدة",
  "Leads with the same tax number, and the same phone or email, become one. The rule looks every hour and leaves alone a lead changed in the last 30 minutes.":
    "يصبح العملاء المحتملون الذين لهم الرقم الضريبي نفسه والهاتف أو البريد نفسه عميلًا محتملًا واحدًا. تبحث القاعدة كل ساعة وتترك ما تغيّر خلال آخر 30 دقيقة.",
  "People compare and merge duplicates themselves.": "يقارن الأشخاص المكررات ويدمجونها بأنفسهم.",
  "Nothing is merged. The list shows which leads the rule would have merged.": "لا يُدمج شيء. تعرض القائمة ما كانت القاعدة ستدمجه.",
  "They are merged without anyone looking first. A merge can't be undone.": "يُدمجون دون أن يراجعهم أحد أولًا. ولا يمكن التراجع عن الدمج.",
  "Most merges a day": "أقصى عدد عمليات دمج في اليوم",
  "Always left to a person: leads with different names, companies, countries or sales people; one that is a customer or was lost; ones somebody said aren't the same; more than five at once; and ones whose values in your own fields differ. The lead worked on furthest is kept, else the first entered. A note on it lists what the removed one had that it hasn't. Contacts and customers are never merged by the rule.":
    "يُترك دائمًا لشخص: من تختلف أسماؤهم أو شركاتهم أو دولهم أو مندوبو مبيعاتهم؛ ومن صار عميلًا أو فُقد؛ ومن قال أحد إنهم ليسوا الشخص نفسه؛ وأكثر من خمسة دفعة واحدة؛ ومن تختلف قيم حقولكم الخاصة لديهم. يبقى العميل المحتمل الأكثر تقدمًا، وإلا فالمُدخل أولًا. وتذكر ملاحظة عليه ما كان لدى المحذوف وليس لديه. ولا تدمج القاعدة جهات الاتصال ولا العملاء أبدًا.",
  "Only CRM admins can change this.": "لا يغيّر هذا إلا مسؤولو علاقات العملاء.",
  "Nothing yet. Duplicate leads appear here within the hour.": "لا شيء بعد. يظهر العملاء المحتملون المكررون هنا خلال ساعة.",
  "Would merge": "كانت ستُدمج",
  "Merged": "دُمجت",
  "Waiting": "قيد الانتظار",
  "From now on, leads with the same tax number and the same phone or email are merged without anyone looking first, also those already there. A merge can't be undone. Switch it on?":
    "من الآن فصاعدًا، يُدمج العملاء المحتملون الذين لهم الرقم الضريبي نفسه والهاتف أو البريد نفسه دون أن يراجعهم أحد أولًا، بمن فيهم الموجودون الآن. ولا يمكن التراجع عن الدمج. هل تريد التشغيل؟",
  "Open the lead": "فتح العميل المحتمل",
  "{count} leads": "{count} من العملاء المحتملين",
  // The reasons the service gives
  "More than five leads look the same": "يتشابه أكثر من خمسة عملاء محتملين",
  "Someone said that some of them aren't the same": "قال أحد إن بعضهم ليسوا الشخص نفسه",
  "One of them is a customer already": "أحدهم عميل بالفعل",
  "One of them was lost": "أحدهم مفقود",
  "The names are different": "الأسماء مختلفة",
  "The companies' names are different": "أسماء الشركات مختلفة",
  "The countries are different": "الدول مختلفة",
  "They belong to different people": "هم لدى أشخاص مختلفين",
  "The company's own fields couldn't be read": "تعذّرت قراءة حقول الشركة الخاصة",
  "The company's own fields are filled in differently": "حقول الشركة الخاصة معبأة بقيم مختلفة",
  "The rule already did its merges for the day": "أجرت القاعدة عمليات الدمج لهذا اليوم بالفعل",
  "The merge didn't work; try it by hand": "لم ينجح الدمج؛ جرّبه يدويًا",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Duplicate leads merged by rule",
  intro: "Leads with the same tax number, and the same phone or email, become one. The rule looks every hour and leaves alone a lead changed in the last 30 minutes.",
  modes: {
    OFF: "People compare and merge duplicates themselves.",
    TRY: "Nothing is merged. The list shows which leads the rule would have merged.",
    ON: "They are merged without anyone looking first. A merge can't be undone.",
  },
  perDay: "Most merges a day",
  always: "Always left to a person: leads with different names, companies, countries or sales people; one that is a customer or was lost; ones somebody said aren't the same; more than five at once; and ones whose values in your own fields differ. The lead worked on furthest is kept, else the first entered. A note on it lists what the removed one had that it hasn't. Contacts and customers are never merged by the rule.",
  noRight: "Only CRM admins can change this.",
  empty: "Nothing yet. Duplicate leads appear here within the hour.",
  outcomes: { WOULD: "Would merge", DONE: "Merged", WAITING: "Waiting" },
  confirm: "From now on, leads with the same tax number and the same phone or email are merged without anyone looking first, also those already there. A merge can't be undone. Switch it on?",
};
const NOTHING = () => undefined;

export const mergeRuleLabel = () => td("Merge rule");

export default function MergeRule({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <ShortPathDialog<ShortPathSettings, Run> open canChange onClose={onClose} api="/v1/api/crm/merge-rules" texts={TEXTS} td={td} onSettings={NOTHING}
      extraBody={() => ({})} extra={() => <span />}
      describe={(r) => ({ source: r.leadName, who: r.companyName, document: r.leadName ? td("Open the lead") : null, notes: [td("{count} leads", { count: r.leads })] })}
      onOpenDocument={(r) => navigate(`/leads?show=${r.sourceId}&tab=notes`)}
    />
  );
}
