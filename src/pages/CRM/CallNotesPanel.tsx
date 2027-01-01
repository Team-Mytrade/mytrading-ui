// crm.call-notes: typed or dictated notes of a call or visit read with AI into the interaction, follow-up tasks, a
// promise to pay and changes to the deal. Reading and checking save nothing; the person ticks what to keep and only
// that is saved, through the same rules as the Interactions, Tasks and Deals screens (crm-service CallNotesReader).
import { useEffect, useState } from "react";
import axios from "axios";
import { ExclamationTriangleIcon, InformationCircleIcon, NoSymbolIcon, PlusIcon, SparklesIcon, TrashIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { askConfirm } from "../../Services/dialogs";
import { apiError } from "../../utils/apiError";
import { formatDate, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import { useUserDirectory } from "../../access/useUserDirectory";
import { useMyUsername } from "./crmOwnership";
import {
  ACTIVITY_TYPE_OPTIONS, COMMUNICATION_TYPE_OPTIONS, DEAL_STAGE_LABELS, DEAL_STAGE_OPTIONS, PRIORITY_OPTIONS, nowDateTimeInput, toDateTimeInput, withZoneOffset,
} from "./crmShared";

const AR: Record<string, string> = {
  "Notes to follow-ups": "من الملاحظات إلى المتابعات",
  "Follow-ups from my notes": "متابعات من ملاحظاتي",
  "Write or dictate what was said. Claude (Anthropic's AI) turns it into the interaction, the follow-up tasks and the deal changes; each part is checked. Nothing is saved until you tick what to keep and save it.":
    "اكتب ما قيل أو أمْلِه. يحوّله Claude (الذكاء الاصطناعي من Anthropic) إلى التواصل ومهام المتابعة وتغييرات الصفقة، ويُفحص كل جزء. لا يُحفظ شيء حتى تختار ما تبقيه وتحفظه.",
  "Write or dictate what was agreed on the visit. Claude (Anthropic's AI) turns it into follow-up tasks and deal changes; nothing is saved until you tick what to keep.":
    "اكتب ما اتُّفق عليه في الزيارة أو أمْلِه. يحوّله Claude (الذكاء الاصطناعي من Anthropic) إلى مهام متابعة وتغييرات في الصفقة، ولا يُحفظ شيء حتى تختار ما تبقيه.",
  "The notes are sent to Anthropic to be read; only what you save is kept in MyTrade.": "تُرسل الملاحظات إلى Anthropic لقراءتها؛ ولا يُحفظ في MyTrade إلا ما تحفظه.",
  "Customer": "العميل",
  "Lead": "العميل المحتمل",
  "Choose…": "اختر…",
  "Your notes": "ملاحظاتك",
  "e.g. Called Ahmed at 3pm, wants the revised price for 2.5 mm cable by Thursday, will pay 5,000 next week. Ravi to send samples.":
    "مثال: اتصلت بأحمد الساعة 3، يريد السعر المعدّل لكابل 2.5 مم قبل الخميس، وسيدفع 5,000 الأسبوع القادم. رافي يرسل العينات.",
  "Read my notes": "اقرأ ملاحظاتي",
  "Reading…": "جارٍ القراءة…",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "About": "بخصوص",
  "Log the interaction": "تسجيل التواصل",
  "How": "الطريقة",
  "When it happened": "متى حدث",
  "Planned for": "موعدها",
  "Add a follow-up": "إضافة متابعة",
  "None found in your notes. Add one for a next meeting or call.": "لم يُعثر على متابعة في ملاحظاتك. أضف واحدة لاجتماع أو مكالمة قادمة.",
  "Meet {name}": "اجتماع مع {name}",
  "Remove {title}": "إزالة {title}",
  "Subject": "الموضوع",
  "Contact": "جهة الاتصال",
  "No contact": "بلا جهة اتصال",
  "Notes kept": "الملاحظات المحفوظة",
  "Tidy summary": "ملخص مرتب",
  "My own words": "كلماتي",
  "Keep the promise to pay": "حفظ الوعد بالدفع",
  "Amount": "المبلغ",
  "By": "بحلول",
  "Follow-up tasks": "مهام المتابعة",
  "Task": "المهمة",
  "Type": "النوع",
  "Priority": "الأولوية",
  "For": "لـ",
  "Deal": "الصفقة",
  "Not about a deal": "لا تخص صفقة",
  "Now": "الآن",
  "New": "الجديد",
  "Stage": "المرحلة",
  "Value": "القيمة",
  "Expected close": "الإغلاق المتوقع",
  "Probability %": "الاحتمال %",
  "Why it was lost": "سبب الخسارة",
  "Note on the loss (optional)": "ملاحظة عن الخسارة (اختياري)",
  "Back to my notes": "العودة إلى ملاحظاتي",
  "Go back to your notes? What was read from them and your changes here are dropped; the notes stay.": "هل تريد العودة إلى ملاحظاتك؟ يُلغى ما قُرئ منها وتغييراتك هنا، وتبقى الملاحظات.",
  "Clear your notes and start over?": "هل تريد مسح ملاحظاتك والبدء من جديد؟",
  "Clear the notes and everything read from them? Nothing was saved, and reading again uses one AI use.": "هل تريد مسح الملاحظات وكل ما قُرئ منها؟ لم يُحفظ شيء، والقراءة مجددًا تستهلك استخدامًا واحدًا للذكاء الاصطناعي.",
  "Save interaction": "حفظ التواصل",
  "Save interaction and 1 task": "حفظ التواصل ومهمة واحدة",
  "Save interaction and {n} tasks": "حفظ التواصل و{n} مهام",
  "Save 1 task": "حفظ مهمة واحدة",
  "Save {n} tasks": "حفظ {n} مهام",
  "Enter when it happened: now or earlier.": "أدخل متى حدث: الآن أو قبل ذلك.",
  "A follow-up you add needs a time still to come.": "المتابعة التي تضيفها تحتاج وقتًا لم يحن بعد.",
  "Save what is ticked": "حفظ ما تم اختياره",
  "Saving…": "جارٍ الحفظ…",
  "Tick at least one thing to save.": "اختر شيئًا واحدًا على الأقل للحفظ.",
  "Give the interaction a subject.": "أعطِ التواصل موضوعًا.",
  "Give every ticked task a title and a time.": "أعطِ كل مهمة مختارة عنوانًا ووقتًا.",
  "Choose why the deal was lost.": "اختر سبب خسارة الصفقة.",
  "The probability is a number from 0 to 100.": "الاحتمال رقم من 0 إلى 100.",
  "Enter the amount and the day of the promise.": "أدخل مبلغ الوعد ويومه.",
  "Your notes couldn't be read": "تعذّرت قراءة ملاحظاتك",
  "The deal couldn't be checked": "تعذّر فحص الصفقة",
  "Nothing was saved": "لم يُحفظ شيء",
  "Saved from your notes": "حُفظ من ملاحظاتك",
  "Interaction logged.": "سُجّل التواصل.",
  "{n} tasks planned.": "خُطّطت {n} مهام.",
  "{deal} updated.": "حُدّثت {deal}.",
  "Choose the customer or lead first.": "اختر العميل أو العميل المحتمل أولًا.",
};
const qt = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The button's label on the Interactions page. */
export const callNotesLabel = () => qt("Notes to follow-ups");
/** The link's label on a finished visit. */
export const visitNotesLabel = () => qt("Follow-ups from my notes");

const API = "/v1/api/crm/communications/from-notes";
// Reading and checking save nothing: no "Saved successfully"
const QUIET = { quiet: true } as object;
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-cyan-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "block text-xs font-semibold text-slate-600 dark:text-gray-300";

type Level = "BLOCK" | "WARN" | "INFO";
interface Check { code: string; level: Level; message: string; params: Record<string, string> }
interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null; canPlanTasks: boolean; canUpdateDeals: boolean }
interface DealOption { id: number; name: string; stage: string; amount: number | null; currency: string | null; expectedCloseDate: string | null; probability: number | null; pricedLines: boolean }
interface InteractionProposal {
  type: string; subject: string; notes: string | null; when: string; contactId: number | null; contactName: string | null;
  promisedAmount: number | null; promisedDate: string | null; promised: boolean; checks: Check[];
}
interface TaskProposal { title: string; type: string; when: string; priority: string; assignedTo: string; assigneeName: string | null; ticked: boolean; checks: Check[] }
interface DealProposal {
  dealId: number | null; dealName: string | null; matchedBy: string | null; stageNow: string | null; stage: string | null; stageTicked: boolean;
  amountNow: number | null; amount: number | null; currency: string | null; amountTicked: boolean; closeNow: string | null; expectedCloseDate: string | null;
  closeTicked: boolean; probabilityNow: number | null; probability: number | null; probabilityTicked: boolean; lostReason: string | null; lostNote: string | null;
  lostReasons: string[]; checks: Check[];
}
interface Checked {
  party: { kind: "LEAD" | "CUSTOMER"; leadId: number | null; customerId: number | null; name: string } | null;
  contacts: { id: number; name: string }[]; deals: DealOption[]; interaction: InteractionProposal | null; tasks: TaskProposal[];
  deal: DealProposal | null; checks: Check[]; canApply: boolean; canPlanTasks: boolean; canUpdateDeals: boolean;
}
interface Reading { noted: unknown; checked: Checked; usedThisMonth: number; monthlyLimit: number | null }
interface Applied { interactionId: number | null; taskIds: number[]; dealId: number | null; dealName: string | null }

interface TaskRow { on: boolean; title: string; type: string; when: string; priority: string; assignedTo: string; /** Added by hand, after the ones read from the notes. */ mine?: boolean }
// The server saves no more at a time (CallNotesReader)
const MAX_TASKS = 10;
interface DealRow {
  stageOn: boolean; stage: string; lostReason: string; lostNote: string; amountOn: boolean; amount: string;
  closeOn: boolean; close: string; probabilityOn: boolean; probability: string;
}

export interface NotesParty { kind: "CUSTOMER" | "LEAD"; id: number; name?: string; contactId?: number | null }

const stageName = (s: string | null | undefined) => t(DEAL_STAGE_LABELS[s ?? ""] ?? s ?? "");

/** A check in Arabic, from its own values (the server's English otherwise). */
function arabic(c: Check, log: boolean): string | null {
  const p = c.params ?? {};
  const d = (v?: string) => formatDate(v ?? "");
  const n = (v?: string) => (v && !Number.isNaN(Number(v)) ? formatNumber(Number(v)) : v ?? "");
  switch (c.code) {
    case "NO_PARTY": return "اختر العميل أو العميل المحتمل الذي تخصه الملاحظات.";
    case "NO_TASK_RIGHT": return "لا يمكنك إضافة مهام، لذا تُعرض المتابعات فقط.";
    case "NO_DEAL_RIGHT": return "لا يمكنك تعديل الصفقات، لذا تُعرض تغييرات الصفقة فقط.";
    case "NOTHING": return log ? "لم يُعثر في الملاحظات على متابعة أو وعد بالدفع أو تغيير في صفقة: يُسجّل التواصل فقط." : "لم يُعثر في الملاحظات على متابعة أو تغيير في صفقة.";
    case "NO_OPEN_DEAL": return `تذكر الملاحظات صفقة، لكن ليس لدى ${p.name ?? ""} صفقة مفتوحة. أضفها في الصفقات إن كانت جديدة.`;
    case "FUTURE_TIME": return `تضع الملاحظات الموعد في ${d(p.day)} ولم يحن بعد: سُجّل الآن. إن كان سيحدث لاحقًا فخطّط له كمهمة.`;
    case "NO_TIME": return "لا وقت في الملاحظات: سُجّل عند 12:00.";
    case "BEFORE_LEAD": return `أُضيف ${p.name ?? ""} في ${d(p.day)}: سُجّل الآن بدلًا من ذلك.`;
    case "OLD": return `تضع الملاحظات الموعد في ${d(p.day)}، قبل ${n(p.days)} يومًا: تحقق من التاريخ.`;
    case "CONTACT_NOT_FOUND": return `${p.contact ?? ""} ليس من جهات اتصال ${p.name ?? ""}؛ أضفه على العميل إن كان جديدًا.`;
    case "PROMISE_LEAD": return `يُحفظ الوعد بالدفع على عميل؛ ${p.name ?? ""} ما زال عميلًا محتملًا.`;
    case "PROMISE_NO_AMOUNT": return `تقول الملاحظات إن العميل سيدفع بحلول ${d(p.day)} دون ذكر المبلغ: أضف المبلغ لحفظ الوعد.`;
    case "PROMISE_NO_DATE": return `تذكر الملاحظات مبلغ ${n(p.amount)} سيدفعه العميل دون يوم: أضف اليوم لحفظ الوعد.`;
    case "PROMISE_CURRENCY": return `الوعد بعملة ${p.currency ?? ""}؛ تُحفظ الوعود بعملة ${p.base || "الشركة"}. أدخله بتلك العملة إن حفظته.`;
    case "PROMISE_BEFORE": return `يوم الوعد ${d(p.day)} قبل المحادثة.`;
    case "PROMISE": return `وعد بدفع ${n(p.amount)} بحلول ${d(p.day)}: يراه قسم المالية على العميل.`;
    case "NO_DAY": return "لا يوم في الملاحظات: حُدّدت للغد.";
    case "PAST": return `${d(p.day)} مضى.`;
    case "TOO_FAR": return `${d(p.day)} بعد أكثر من سنة: تحقق منه.`;
    case "ASSIGNEE": return `لـ ${p.person ?? ""}.`;
    case "ASSIGNEE_UNCHECKED": return "تعذّرت قراءة المستخدمين الآن، فهي لك.";
    case "ASSIGNEE_NOT_FOUND": return `${p.person ?? ""} ليس مستخدمًا هنا: هي لك حتى تختار شخصًا.`;
    case "ALREADY_PLANNED": return `«${p.title ?? ""}» مخطط لها في ذلك اليوم.`;
    case "DEAL_GUESSED": return `${p.deal ?? ""} هي الصفقة المفتوحة الوحيدة لـ ${p.name ?? ""}.`;
    case "SEVERAL_DEALS": return `لدى ${p.name ?? ""} ${n(p.count)} صفقات مفتوحة: اختر الصفقة التي تخصها الملاحظات.`;
    case "STAGE_WON": return `اعتبارها رابحة: يحدث ذلك عادةً عندما يقبل العميل عرض السعر${p.quotation ? ` ${p.quotation}` : ""} في المبيعات.`;
    case "STAGE_LOST": return "اعتبارها خاسرة يغلق الصفقة: تحقق قبل اختيارها.";
    case "LOST_REASON": return "اختر سبب الخسارة.";
    case "STAGE_BACK": return `تعيد الملاحظات الصفقة من ${stageName(p.from)} إلى ${stageName(p.to)}.`;
    case "PRICED_LINES": return `قيمتها تأتي من أصنافها وأسعارها، لذا لا يوضع ${n(p.amount)} عليها: عدّل الأسطر في الصفقات.`;
    case "AMOUNT_CURRENCY": return `تذكر الملاحظات ${p.currency ?? ""} ${n(p.amount)}؛ والصفقة بعملة ${p.dealCurrency || "الشركة"}.`;
    case "BIG_CHANGE": return `تتغير القيمة من ${n(p.from)} إلى ${n(p.to)}: تحقق منها.`;
    case "CLOSE_PAST": return `تاريخ الإغلاق ${d(p.day)} مضى.`;
    case "CLOSE_FAR": return `تاريخ الإغلاق ${d(p.day)} بعد أكثر من 3 سنوات.`;
    default: return null;
  }
}

const LEVEL = {
  BLOCK: { box: "text-rose-700", icon: NoSymbolIcon },
  WARN: { box: "text-amber-700", icon: ExclamationTriangleIcon },
  INFO: { box: "text-slate-500", icon: InformationCircleIcon },
} as const;

const taskRows = (list: TaskProposal[]): TaskRow[] => list.map((p) => ({
  on: p.ticked, title: p.title ?? "", type: p.type ?? "TASK", when: toDateTimeInput(p.when), priority: p.priority ?? "MEDIUM", assignedTo: p.assignedTo ?? "",
}));
const dealRow = (p: DealProposal | null): DealRow | null => (p ? {
  stageOn: p.stageTicked, stage: p.stage ?? p.stageNow ?? "", lostReason: p.lostReason ?? "", lostNote: p.lostNote ?? "",
  amountOn: p.amountTicked, amount: p.amount != null ? String(p.amount) : p.amountNow != null ? String(p.amountNow) : "",
  closeOn: p.closeTicked, close: p.expectedCloseDate ?? p.closeNow ?? "",
  probabilityOn: p.probabilityTicked, probability: p.probability != null ? String(p.probability) : p.probabilityNow != null ? String(p.probabilityNow) : "",
} : null);

export default function CallNotesPanel({ isOpen, onClose, party, log = true, initialNotes = "", customers = [], leads = [], onSaved }: {
  isOpen: boolean;
  onClose: () => void;
  /** Who the notes are about, when the page already knows (a customer's interactions, a visit). */
  party?: NotesParty | null;
  /** false on a visit: the visit is the record, so only tasks and deal changes are proposed. */
  log?: boolean;
  initialNotes?: string;
  customers?: { id: number; name: string }[];
  leads?: { id: number; name: string }[];
  onSaved?: (applied: Applied) => void;
}) {
  const { users } = useUserDirectory();
  const me = useMyUsername();
  const [status, setStatus] = useState<Status | null>(null);
  const [kind, setKind] = useState<"CUSTOMER" | "LEAD">(party?.kind ?? "CUSTOMER");
  const [partyId, setPartyId] = useState(party ? String(party.id) : "");
  const [notes, setNotes] = useState(initialNotes);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  // The interaction
  const [logOn, setLogOn] = useState(true);
  const [type, setType] = useState("CALL");
  const [when, setWhen] = useState("");
  const [subject, setSubject] = useState("");
  const [kept, setKept] = useState("");
  const [words, setWords] = useState<"tidy" | "mine">("tidy");
  const [contactId, setContactId] = useState("");
  const [promiseOn, setPromiseOn] = useState(false);
  const [promisedAmount, setPromisedAmount] = useState("");
  const [promisedDate, setPromisedDate] = useState("");
  // Tasks and the deal
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [deal, setDeal] = useState<DealRow | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setKind(party?.kind ?? "CUSTOMER");
    setPartyId(party ? String(party.id) : "");
    setNotes(initialNotes);
    if (!status) axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, party?.kind, party?.id, initialNotes]);

  const ids = () => ({
    leadId: kind === "LEAD" && partyId ? Number(partyId) : null,
    customerId: kind === "CUSTOMER" && partyId ? Number(partyId) : null,
  });

  const showChecked = (c: Checked) => {
    setChecked(c);
    const i = c.interaction;
    setLogOn(i != null);
    setType(i?.type ?? "CALL");
    setWhen(i ? toDateTimeInput(i.when) : "");
    setSubject(i?.subject ?? "");
    setWords(i?.notes ? "tidy" : "mine");
    setKept(i?.notes ?? notes.trim());
    setContactId(i?.contactId != null ? String(i.contactId) : party?.contactId != null ? String(party.contactId) : "");
    setPromiseOn(!!i?.promised);
    setPromisedAmount(i?.promisedAmount != null ? String(i.promisedAmount) : "");
    setPromisedDate(i?.promisedDate ?? "");
    setTasks(taskRows(c.tasks));
    setDeal(dealRow(c.deal));
  };

  const read = async () => {
    if (!partyId) {
      ToasterService.error(qt("Choose the customer or lead first."));
      return;
    }
    if (notes.trim().length < 10) return;
    setBusy(true);
    try {
      const { data } = await axios.post<Reading>(`${API}/read`, {
        ...ids(), contactId: party?.contactId ?? null, dealId: null, log, notes: notes.trim(),
      }, QUIET);
      setReading(data);
      showChecked(data.checked);
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      ToasterService.error(qt("Your notes couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // Another deal: only the deal part is checked again, no AI; what was changed on the rest stays
  const chooseDeal = async (dealId: string) => {
    if (!reading || !checked) return;
    try {
      const { data } = await axios.post<Checked>(`${API}/check`, {
        ...ids(), contactId: contactId ? Number(contactId) : null, dealId: dealId ? Number(dealId) : null, log, noted: reading.noted,
      }, QUIET);
      setChecked({ ...checked, deal: data.deal, checks: data.checks, canApply: data.canApply });
      setDeal(dealRow(data.deal));
    } catch (err) {
      ToasterService.error(qt("The deal couldn't be checked"), apiError(err, t("Please try again.")));
    }
  };

  const reset = () => {
    setReading(null);
    setChecked(null);
    setTasks([]);
    setDeal(null);
  };
  // As the window opened
  const resetAll = () => {
    reset();
    setNotes(initialNotes);
    if (!party) {
      setKind("CUSTOMER");
      setPartyId("");
    }
  };
  const askReset = async () => {
    if (await askConfirm(qt("Clear the notes and everything read from them? Nothing was saved, and reading again uses one AI use."), "Reset")) resetAll();
  };
  const backToNotes = async () => {
    if (await askConfirm(qt("Go back to your notes? What was read from them and your changes here are dropped; the notes stay."))) reset();
  };
  const close = () => {
    reset();
    setNotes("");
    onClose();
  };

  const save = async () => {
    if (!checked) return;
    const interaction = log && logOn && checked.interaction ? {
      type, subject: subject.trim(), notes: kept.trim() || null, when: withZoneOffset(when),
      promisedAmount: promiseOn ? Number(promisedAmount) : null, promisedDate: promiseOn ? promisedDate : null,
    } : null;
    if (interaction && !interaction.subject) return ToasterService.error(qt("Give the interaction a subject."));
    if (interaction && (!when || when.slice(0, 16) > nowDateTimeInput())) return ToasterService.error(qt("Enter when it happened: now or earlier."));
    if (promiseOn && (!(Number(promisedAmount) > 0) || !promisedDate)) return ToasterService.error(qt("Enter the amount and the day of the promise."));
    const ticked = checked.canPlanTasks ? tasks.filter((r) => r.on) : [];
    if (ticked.some((r) => !r.title.trim() || !r.when)) return ToasterService.error(qt("Give every ticked task a title and a time."));
    if (ticked.some((r) => r.mine && r.when.slice(0, 16) < nowDateTimeInput())) return ToasterService.error(qt("A follow-up you add needs a time still to come."));
    const p = checked.deal;
    let dealChange = null;
    if (deal && p?.dealId && checked.canUpdateDeals) {
      const stage = deal.stageOn && deal.stage !== p.stageNow ? deal.stage : null;
      const closing = stage === "WON" || stage === "LOST";
      const probability = deal.probabilityOn && !closing && deal.probability !== "" ? Number(deal.probability) : null;
      if (probability != null && (!Number.isInteger(probability) || probability < 0 || probability > 100)) return ToasterService.error(qt("The probability is a number from 0 to 100."));
      if (stage === "LOST" && !deal.lostReason) return ToasterService.error(qt("Choose why the deal was lost."));
      const change = {
        dealId: p.dealId, stage,
        amount: deal.amountOn && Number(deal.amount) > 0 ? Number(deal.amount) : null,
        expectedCloseDate: deal.closeOn && !closing && deal.close ? deal.close : null,
        probability, lostReason: stage === "LOST" ? deal.lostReason : null, lostNote: stage === "LOST" ? deal.lostNote.trim() || null : null,
      };
      if (change.stage || change.amount != null || change.expectedCloseDate || change.probability != null) dealChange = change;
    }
    if (!interaction && ticked.length === 0 && !dealChange) return ToasterService.error(qt("Tick at least one thing to save."));
    setSaving(true);
    try {
      const { data } = await axios.post<Applied>(`${API}/apply`, {
        ...ids(), contactId: contactId ? Number(contactId) : null, interaction,
        tasks: ticked.map((r) => ({ title: r.title.trim(), type: r.type, when: withZoneOffset(r.when), priority: r.priority, assignedTo: r.assignedTo || null, description: null })),
        deal: dealChange,
      }, QUIET);
      const lines: string[] = [];
      if (data.interactionId != null) lines.push(qt("Interaction logged."));
      if (data.taskIds.length > 0) lines.push(qt("{n} tasks planned.", { n: data.taskIds.length }));
      if (data.dealName) lines.push(qt("{deal} updated.", { deal: data.dealName }));
      ToasterService.success(qt("Saved from your notes"), lines.join(" "));
      window.dispatchEvent(new Event("reusable-table:refresh"));
      onSaved?.(data);
      close();
    } catch (err) {
      ToasterService.error(qt("Nothing was saved"), apiError(err, t("Please try again.")));
    } finally {
      setSaving(false);
    }
  };

  const ready = status?.configured && status.enabled && !status.message;
  const checkText = (c: Check) => (language() === "ar" ? arabic(c, log) ?? c.message : c.message);
  const checkList = (list: Check[] | undefined) => (list && list.length > 0 ? (
    <ul className="mt-1 space-y-0.5 text-xs">
      {list.map((c) => {
        const Icon = LEVEL[c.level].icon;
        return <li key={`${c.code}-${c.message}`} data-check={c.code} className={`flex gap-1.5 ${LEVEL[c.level].box}`}><Icon className="mt-0.5 h-3.5 w-3.5 flex-none" />{checkText(c)}</li>;
      })}
    </ul>
  ) : null);
  const blocked = (checked?.checks ?? []).some((c) => c.level === "BLOCK");
  const people = users.map((u) => ({ id: u.username, name: u.fullName ? `${u.fullName} (${u.username})` : u.username }));
  const choices = kind === "LEAD" ? leads : customers;
  const partyName = checked?.party?.name ?? party?.name ?? choices.find((o) => String(o.id) === partyId)?.name ?? "";
  const money = (v: number | null | undefined, currency?: string | null) => (v == null ? "—" : `${currency ? `${currency} ` : ""}${formatNumber(v)}`);
  const p = checked?.deal ?? null;
  const setTask = (index: number, change: Partial<TaskRow>) => setTasks((list) => list.map((r, i) => (i === index ? { ...r, ...change } : r)));
  const addTask = () => setTasks((list) => [...list, {
    on: true, mine: true, title: qt("Meet {name}", { name: partyName }).slice(0, 200), type: "MEETING", when: "", priority: "MEDIUM", assignedTo: me,
  }]);
  const removeTask = (index: number) => setTasks((list) => list.filter((_, i) => i !== index));
  const setDealField = (change: Partial<DealRow>) => setDeal((d) => (d ? { ...d, ...change } : d));
  const closingStage = deal?.stageOn && (deal.stage === "WON" || deal.stage === "LOST");

  const logging = log && logOn && !!checked?.interaction;
  const planned = checked?.canPlanTasks ? tasks.filter((r) => r.on).length : 0;
  const dealTicked = !!deal && (deal.stageOn || deal.amountOn || deal.closeOn || deal.probabilityOn);
  const saveLabel = dealTicked || (!logging && planned === 0) ? qt("Save what is ticked")
    : planned === 0 ? qt("Save interaction")
      : logging ? (planned === 1 ? qt("Save interaction and 1 task") : qt("Save interaction and {n} tasks", { n: planned }))
        : planned === 1 ? qt("Save 1 task") : qt("Save {n} tasks", { n: planned });

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={log ? callNotesLabel() : visitNotesLabel()}
      onClose={close}
      maxWidthClassName="max-w-5xl"
      content={
        <div className="flex flex-col" data-call-notes>
          <div className="max-h-[70dvh] space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
            {status && (
              <div className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${ready ? "border-cyan-200 bg-cyan-50 text-cyan-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                {ready ? <SparklesIcon className="h-4 w-4" /> : <ExclamationTriangleIcon className="h-4 w-4" />}
                {ready
                  ? status.monthlyLimit != null
                    ? qt("{used} of {limit} AI uses this month.", { used: status.usedThisMonth, limit: status.monthlyLimit })
                    : qt("{used} AI uses this month.", { used: status.usedThisMonth })
                  : t(status.message ?? "AI reading isn't available.")}
              </div>
            )}

            {!reading && (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">
                  {log
                    ? qt("Write or dictate what was said. Claude (Anthropic's AI) turns it into the interaction, the follow-up tasks and the deal changes; each part is checked. Nothing is saved until you tick what to keep and save it.")
                    : qt("Write or dictate what was agreed on the visit. Claude (Anthropic's AI) turns it into follow-up tasks and deal changes; nothing is saved until you tick what to keep.")}
                </p>
                {party ? (
                  <p className="text-sm"><span className="text-slate-500">{qt("About")}: </span><strong dir="auto">{partyName}</strong></p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
                    <div className="flex gap-1" role="group" aria-label={qt("About")}>
                      {(["CUSTOMER", "LEAD"] as const).map((k) => (
                        <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setPartyId(""); }}
                          className={`rounded-lg border px-3 py-1.5 text-sm ${kind === k ? "border-cyan-500 bg-cyan-50 font-semibold text-cyan-800" : "border-slate-300 text-slate-600"}`}>
                          {qt(k === "LEAD" ? "Lead" : "Customer")}
                        </button>
                      ))}
                    </div>
                    <select className={INPUT} value={partyId} aria-label={qt(kind === "LEAD" ? "Lead" : "Customer")} onChange={(e) => setPartyId(e.target.value)} data-party>
                      <option value="">{qt("Choose…")}</option>
                      {choices.map((o) => <option key={o.id} value={String(o.id)}>{o.name}</option>)}
                    </select>
                  </div>
                )}
                <label className={LABEL}>
                  {qt("Your notes")}
                  <textarea className={`${INPUT} mt-1 min-h-[9rem]`} dir="auto" maxLength={8000} value={notes} data-notes
                    placeholder={qt("e.g. Called Ahmed at 3pm, wants the revised price for 2.5 mm cable by Thursday, will pay 5,000 next week. Ravi to send samples.")}
                    onChange={(e) => setNotes(e.target.value)} />
                </label>
                <DictateButton value={notes} maxLength={8000} disabled={busy} onChange={setNotes} canReset={notes !== initialNotes || (!party && !!partyId)}
                  resetQuestion={qt("Clear your notes and start over?")} onReset={resetAll} />
                <p className="text-xs text-slate-400">{qt("The notes are sent to Anthropic to be read; only what you save is kept in MyTrade.")}</p>
              </>
            )}

            {reading && checked && (
              <>
                <p className="text-sm"><span className="text-slate-500">{qt("About")}: </span><strong dir="auto">{partyName}</strong></p>
                {checked.checks.length > 0 && <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">{checkList(checked.checks)}</div>}

                {checked.interaction && (
                  <section className="space-y-2 rounded-lg border border-slate-200 px-3 py-2.5" data-interaction>
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" checked={logOn} onChange={(e) => setLogOn(e.target.checked)} disabled={blocked} />{qt("Log the interaction")}
                    </label>
                    <div className="grid gap-2 sm:grid-cols-4">
                      <label className={LABEL}>{qt("How")}
                        <select className={`${INPUT} mt-1`} value={type} disabled={!logOn} onChange={(e) => setType(e.target.value)}>
                          {COMMUNICATION_TYPE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                        </select>
                      </label>
                      <label className={LABEL}>{qt("When it happened")}
                        <input type="datetime-local" className={`${INPUT} mt-1`} value={when} max={nowDateTimeInput()} disabled={!logOn} onChange={(e) => setWhen(e.target.value)} />
                      </label>
                      <label className={`${LABEL} sm:col-span-2`}>{qt("Subject")}
                        <input className={`${INPUT} mt-1`} dir="auto" maxLength={150} value={subject} disabled={!logOn} onChange={(e) => setSubject(e.target.value)} />
                      </label>
                    </div>
                    {checked.party?.kind === "CUSTOMER" && checked.contacts.length > 0 && (
                      <label className={LABEL}>{qt("Contact")}
                        <select className={`${INPUT} mt-1 block sm:w-1/2`} value={contactId} disabled={!logOn} onChange={(e) => setContactId(e.target.value)}>
                          <option value="">{qt("No contact")}</option>
                          {checked.contacts.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                        </select>
                      </label>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={LABEL}>{qt("Notes kept")}</span>
                        <div className="flex gap-1 text-xs" role="group" aria-label={qt("Notes kept")}>
                          {(["tidy", "mine"] as const).map((w) => (
                            <button key={w} type="button" aria-pressed={words === w} disabled={!logOn || (w === "tidy" && !checked.interaction?.notes)}
                              onClick={() => { setWords(w); setKept(w === "tidy" ? checked.interaction?.notes ?? "" : notes.trim()); }}
                              className={`rounded-md border px-2 py-0.5 disabled:opacity-40 ${words === w ? "border-cyan-500 bg-cyan-50 font-semibold text-cyan-800" : "border-slate-300 text-slate-600"}`}>
                              {qt(w === "tidy" ? "Tidy summary" : "My own words")}
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea className={`${INPUT} mt-1 min-h-[4.5rem]`} dir="auto" value={kept} disabled={!logOn} onChange={(e) => setKept(e.target.value)} data-kept />
                    </div>
                    {checkList(checked.interaction.checks)}
                    {checked.interaction.promisedAmount != null && checked.party?.kind === "CUSTOMER" && (
                      <div className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 px-2.5 py-2">
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <input type="checkbox" checked={promiseOn} disabled={!logOn} onChange={(e) => setPromiseOn(e.target.checked)} data-promise />{qt("Keep the promise to pay")}
                        </label>
                        <label className={LABEL}>{qt("Amount")}
                          <input type="number" min="0" step="0.01" className={`${INPUT} mt-1 w-32`} value={promisedAmount} disabled={!logOn || !promiseOn} onChange={(e) => setPromisedAmount(e.target.value)} />
                        </label>
                        <label className={LABEL}>{qt("By")}
                          <input type="date" className={`${INPUT} mt-1`} value={promisedDate} disabled={!logOn || !promiseOn} onChange={(e) => setPromisedDate(e.target.value)} />
                        </label>
                      </div>
                    )}
                  </section>
                )}

                {(tasks.length > 0 || (checked.canPlanTasks && !blocked)) && (
                  <section className="rounded-lg border border-slate-200 px-3 py-2.5" data-tasks>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{qt("Follow-up tasks")}</span>
                      {checked.canPlanTasks && !blocked && tasks.length < MAX_TASKS && (
                        <button type="button" onClick={addTask} data-add-task
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-200">
                          <PlusIcon className="h-4 w-4" />{qt("Add a follow-up")}
                        </button>
                      )}
                    </div>
                    {tasks.length === 0 && <p className="text-xs text-slate-500">{qt("None found in your notes. Add one for a next meeting or call.")}</p>}
                    <div className="divide-y divide-slate-100">
                      {tasks.map((r, i) => (
                        <div key={i} className="py-2" data-task={i}>
                          <div className="grid items-end gap-2 sm:grid-cols-[auto_2fr_1fr_1.4fr_1fr_1.4fr]">
                            {r.mine ? (
                              <button type="button" onClick={() => removeTask(i)} aria-label={qt("Remove {title}", { title: r.title })} title={qt("Remove {title}", { title: r.title })} data-remove-task
                                className="mb-1.5 justify-self-start text-slate-400 hover:text-rose-600">
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            ) : (
                              <input type="checkbox" className="mb-2" checked={r.on} disabled={!checked.canPlanTasks || blocked}
                                aria-label={`${qt("Task")} ${r.title}`} onChange={(e) => setTask(i, { on: e.target.checked })} />
                            )}
                            <label className={LABEL}>{qt("Task")}
                              <input className={`${INPUT} mt-1`} dir="auto" maxLength={200} value={r.title} disabled={!r.on} onChange={(e) => setTask(i, { title: e.target.value })} />
                            </label>
                            <label className={LABEL}>{qt("Type")}
                              <select className={`${INPUT} mt-1`} value={r.type} disabled={!r.on} onChange={(e) => setTask(i, { type: e.target.value })}>
                                {ACTIVITY_TYPE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                              </select>
                            </label>
                            <label className={LABEL}>{qt("Planned for")}
                              <input type="datetime-local" className={`${INPUT} mt-1`} value={r.when} min={nowDateTimeInput()} disabled={!r.on} onChange={(e) => setTask(i, { when: e.target.value })} />
                            </label>
                            <label className={LABEL}>{qt("Priority")}
                              <select className={`${INPUT} mt-1`} value={r.priority} disabled={!r.on} onChange={(e) => setTask(i, { priority: e.target.value })}>
                                {PRIORITY_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                              </select>
                            </label>
                            <label className={LABEL}>{qt("For")}
                              <select className={`${INPUT} mt-1`} value={r.assignedTo} disabled={!r.on} onChange={(e) => setTask(i, { assignedTo: e.target.value })}>
                                {r.assignedTo && !people.some((o) => o.id === r.assignedTo) && <option value={r.assignedTo}>{r.assignedTo}</option>}
                                {people.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                              </select>
                            </label>
                          </div>
                          {!r.mine && checkList(checked.tasks[i]?.checks)}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {checked.deals.length > 0 && (
                  <section className="space-y-2 rounded-lg border border-slate-200 px-3 py-2.5" data-deal>
                    <label className={LABEL}>{qt("Deal")}
                      <select className={`${INPUT} mt-1 block sm:w-1/2`} value={p?.dealId != null ? String(p.dealId) : ""} onChange={(e) => void chooseDeal(e.target.value)} data-deal-pick>
                        <option value="">{qt("Not about a deal")}</option>
                        {checked.deals.map((o) => <option key={o.id} value={String(o.id)}>{o.name} · {stageName(o.stage)}</option>)}
                      </select>
                    </label>
                    {p && checkList(p.checks)}
                    {p?.dealId != null && deal && (
                      <table className="w-full text-sm">
                        <thead className="text-xs uppercase tracking-wide text-slate-500">
                          <tr><th className="w-8" /><th className="px-2 py-1 text-start" /><th className="px-2 py-1 text-start">{qt("Now")}</th><th className="px-2 py-1 text-start">{qt("New")}</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          <tr data-field="stage">
                            <td><input type="checkbox" checked={deal.stageOn} disabled={!checked.canUpdateDeals} aria-label={qt("Stage")} onChange={(e) => setDealField({ stageOn: e.target.checked })} /></td>
                            <td className="px-2 py-1.5 text-slate-600">{qt("Stage")}</td>
                            <td className="px-2 py-1.5">{stageName(p.stageNow)}</td>
                            <td className="px-2 py-1.5">
                              <select className={INPUT} value={deal.stage} disabled={!deal.stageOn} onChange={(e) => setDealField({ stage: e.target.value })}>
                                {DEAL_STAGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                              </select>
                              {deal.stageOn && deal.stage === "LOST" && (
                                <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                                  <select className={INPUT} value={deal.lostReason} aria-label={qt("Why it was lost")} onChange={(e) => setDealField({ lostReason: e.target.value })} data-lost-reason>
                                    <option value="">{qt("Why it was lost")}</option>
                                    {p.lostReasons.map((r) => <option key={r} value={r}>{r}</option>)}
                                  </select>
                                  <input className={INPUT} dir="auto" maxLength={500} value={deal.lostNote} placeholder={qt("Note on the loss (optional)")} onChange={(e) => setDealField({ lostNote: e.target.value })} />
                                </div>
                              )}
                            </td>
                          </tr>
                          {!checked.deals.find((o) => o.id === p.dealId)?.pricedLines && (
                            <tr data-field="amount">
                              <td><input type="checkbox" checked={deal.amountOn} disabled={!checked.canUpdateDeals} aria-label={qt("Value")} onChange={(e) => setDealField({ amountOn: e.target.checked })} /></td>
                              <td className="px-2 py-1.5 text-slate-600">{qt("Value")}</td>
                              <td className="px-2 py-1.5">{money(p.amountNow, p.currency)}</td>
                              <td className="px-2 py-1.5"><input type="number" min="0" step="0.01" className={INPUT} value={deal.amount} disabled={!deal.amountOn} onChange={(e) => setDealField({ amount: e.target.value })} /></td>
                            </tr>
                          )}
                          {!closingStage && (
                            <>
                              <tr data-field="close">
                                <td><input type="checkbox" checked={deal.closeOn} disabled={!checked.canUpdateDeals} aria-label={qt("Expected close")} onChange={(e) => setDealField({ closeOn: e.target.checked })} /></td>
                                <td className="px-2 py-1.5 text-slate-600">{qt("Expected close")}</td>
                                <td className="px-2 py-1.5">{p.closeNow ? formatDate(p.closeNow) : "—"}</td>
                                <td className="px-2 py-1.5"><input type="date" className={INPUT} value={deal.close} disabled={!deal.closeOn} onChange={(e) => setDealField({ close: e.target.value })} /></td>
                              </tr>
                              <tr data-field="probability">
                                <td><input type="checkbox" checked={deal.probabilityOn} disabled={!checked.canUpdateDeals} aria-label={qt("Probability %")} onChange={(e) => setDealField({ probabilityOn: e.target.checked })} /></td>
                                <td className="px-2 py-1.5 text-slate-600">{qt("Probability %")}</td>
                                <td className="px-2 py-1.5">{p.probabilityNow != null ? `${p.probabilityNow}%` : "—"}</td>
                                <td className="px-2 py-1.5"><input type="number" min="0" max="100" step="1" className={`${INPUT} w-24`} value={deal.probability} disabled={!deal.probabilityOn} onChange={(e) => setDealField({ probability: e.target.value })} /></td>
                              </tr>
                            </>
                          )}
                        </tbody>
                      </table>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            {reading ? (
              <>
                <button type="button" onClick={() => void askReset()} disabled={saving} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50" data-reset>{t("Reset")}</button>
                <button type="button" onClick={() => void backToNotes()} disabled={saving} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50" data-back>{qt("Back to my notes")}</button>
                {checked?.canApply && !blocked && (
                  <button type="button" onClick={() => void save()} disabled={saving} data-save
                    className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    {saving ? qt("Saving…") : saveLabel}
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={() => void read()} disabled={busy || !ready || notes.trim().length < 10 || !partyId} data-read
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                <SparklesIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} /> {busy ? qt("Reading…") : qt("Read my notes")}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}
