import { useState } from "react";
import axios from "axios";
import { formatDate } from "../company/format";
import { language, t } from "../i18n/i18n";
import { apiError } from "../pages/CRM/crmShared";
import { useCheck } from "./SmartCheckPanels";

/**
 * Smart check crm.campaign-audience, on Campaigns: whom to write to for each goal, and how many of such customers bought
 * within 30 days before, after a campaign and without one. The person makes the segment and the campaign; this sends nothing.
 */

type Params = Record<string, string | number>;
interface Share { cases: number; bought: number; low: number | null; high: number | null }
interface Suggestion {
  goal: string; rules: { field: string; test: string; value: string | null }[]; customers: number; sample: string[]; recent: number;
  segmentId: number | null; segmentName: string | null;
  past: { after: Share; without: Share; compared: "TOO_FEW" | "HIGHER" | "NOT_CLEAR" | "LOWER" } | null;
}
interface View { on: boolean; windowDays: number; enough: number; pastRead: boolean; goals: Suggestion[] }

const API = "/v1/api/crm/campaigns/audience";
const SMALL = "text-xs text-slate-600 dark:text-gray-300";

const GOAL: Record<string, { name: string; who: string }> = {
  WIN_BACK: { name: "Win back customers who stopped", who: "Nothing bought for three of their usual gaps (at least 90 days), or for 180 days" },
  KEEP: { name: "Keep customers who are slipping", who: "Buying less than half of before, or the next order is well overdue" },
  REORDER: { name: "Remind customers due to reorder", who: "Their next order is due now, by how often they usually buy" },
  SECOND_ORDER: { name: "Bring new customers back", who: "First bought in the last 90 days, and only once" },
  CROSS_SELL: { name: "Offer regular customers something new", who: "Buying as usual, more than 3 times in 12 months, with no open deal" },
};

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Who to write to": "إلى من تكتب",
  "Five goals for a campaign, the customers each one means now, and what such customers did before.": "خمسة أهداف للحملة، والعملاء الذين يعنيهم كل هدف الآن، وما فعله أمثالهم من قبل.",
  "Suggest customers": "اقترح عملاء",
  "Working it out…": "جارٍ الحساب…",
  "Hide": "إخفاء",
  "The suggestions could not be read.": "تعذرت قراءة الاقتراحات.",
  "Try again": "حاول مرة أخرى",
  "This check is switched off for your company.": "هذا الفحص مطفأ لشركتك.",
  "Win back customers who stopped": "استعادة العملاء الذين توقفوا",
  "Nothing bought for three of their usual gaps (at least 90 days), or for 180 days": "لم يشتروا طوال ثلاث من فتراتهم المعتادة (90 يومًا على الأقل) أو طوال 180 يومًا",
  "Keep customers who are slipping": "الحفاظ على العملاء المتراجعين",
  "Buying less than half of before, or the next order is well overdue": "يشترون أقل من نصف ما كانوا يشترونه، أو تأخر طلبهم التالي كثيرًا",
  "Remind customers due to reorder": "تذكير من حان موعد طلبهم",
  "Their next order is due now, by how often they usually buy": "حان موعد طلبهم التالي حسب وتيرة شرائهم المعتادة",
  "Bring new customers back": "دعوة العملاء الجدد للشراء ثانية",
  "First bought in the last 90 days, and only once": "اشتروا أول مرة خلال آخر 90 يومًا، ومرة واحدة فقط",
  "Offer regular customers something new": "عرض جديد على العملاء المنتظمين",
  "Buying as usual, more than 3 times in 12 months, with no open deal": "يشترون كالمعتاد، أكثر من 3 مرات في 12 شهرًا، وبلا صفقة مفتوحة",
  "1 customer now": "عميل واحد الآن",
  "{count} customers now": "العملاء الآن: {count}",
  "Nobody now": "لا أحد الآن",
  "and {count} more": "و{count} غيرهم",
  "Had a campaign in the last {days} days: {count}": "وصلتهم حملة خلال آخر {days} يومًا: {count}",
  "Without a message": "بلا رسالة",
  "After a campaign": "بعد حملة",
  "{low} to {high} in 100 bought within {days} days": "اشترى من {low} إلى {high} من كل 100 خلال {days} يومًا",
  "too few cases to say ({count}; needs {enough})": "الحالات أقل من أن تكفي ({count}، والمطلوب {enough})",
  "counted {count} times": "من {count} حالة",
  "Of these {count}, that is about {low} to {high} buying anyway.": "أي أن نحو {low} إلى {high} من هؤلاء ({count}) سيشترون على أي حال.",
  "Of these {count}, that is about {low} to {high} if all of them get it.": "أي نحو {low} إلى {high} من هؤلاء ({count}) إن وصلت الرسالة إليهم جميعًا.",
  "More bought after a campaign than without one.": "اشترى بعد الحملات أكثر ممن اشتروا بلا حملة.",
  "Fewer bought after a campaign than without one.": "اشترى بعد الحملات أقل ممن اشتروا بلا حملة.",
  "No clear difference between the two so far.": "لا فرق واضح بين الاثنين حتى الآن.",
  "The invoices could not be read just now, so there is no forecast.": "تعذرت قراءة الفواتير الآن، لذلك لا يوجد توقع.",
  "Segment name": "اسم الشريحة",
  "Make the segment and start a campaign": "أنشئ الشريحة وابدأ حملة",
  "Start a campaign with {name}": "ابدأ حملة للشريحة {name}",
  "Making it…": "جارٍ الإنشاء…",
  "The segment could not be made": "تعذر إنشاء الشريحة",
  "Counted from your own invoices and campaigns of the last 12 months. The customers written to were chosen, so a difference isn't proof that the message did it. Only people who said yes to news and offers get a campaign; New campaign shows how many.": "محسوب من فواتيركم وحملاتكم خلال آخر 12 شهرًا. مَن كُتب إليهم اختيروا اختيارًا، فالفرق ليس دليلًا على أن الرسالة هي السبب. ولا تصل الحملة إلا إلى من وافق على الأخبار والعروض؛ وتبيّن «حملة جديدة» عددهم.",
};

const tr = (text: string, vars?: Params) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  // Each value on its own (U+2068…U+2069), or an English name in the line turns it round
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? `\u2068${vars[k]}\u2069` : m)) : own;
};

function ShareLine({ label, share, view, customers, after }: { label: string; share: Share; view: View; customers: number; after?: boolean }) {
  const known = share.low != null && share.high != null;
  return (
    <p className={SMALL} data-share={after ? "after" : "without"}>
      <b className="font-semibold text-slate-800 dark:text-white">{label}</b>{": "}
      {known
        ? <>{tr("{low} to {high} in 100 bought within {days} days", { low: share.low!, high: share.high!, days: view.windowDays })} <span className="text-slate-500 dark:text-gray-400">({tr("counted {count} times", { count: share.cases })})</span>.</>
        : tr("too few cases to say ({count}; needs {enough})", { count: share.cases, enough: view.enough })}
      {known && customers >= 10 && (
        <> {tr(after ? "Of these {count}, that is about {low} to {high} if all of them get it." : "Of these {count}, that is about {low} to {high} buying anyway.",
          { count: customers, low: Math.floor((customers * share.low!) / 100), high: Math.ceil((customers * share.high!) / 100) })}</>
      )}
    </p>
  );
}

const COMPARED: Record<string, string> = {
  HIGHER: "More bought after a campaign than without one.",
  LOWER: "Fewer bought after a campaign than without one.",
  NOT_CLEAR: "No clear difference between the two so far.",
};

function GoalRow({ s, view, onUse }: { s: Suggestion; view: View; onUse: (segmentId: number) => void }) {
  const goal = GOAL[s.goal];
  const [name, setName] = useState(() => `${tr(goal?.name ?? s.goal)} ${formatDate(new Date())}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Once made here, it is used again when the campaign was closed without sending
  const [segment, setSegment] = useState(s.segmentId != null ? { id: s.segmentId, name: s.segmentName ?? "" } : null);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const made = await axios.post<{ id: number }>("/v1/api/crm/segments", { name: name.trim(), description: tr(goal.who), kind: "RULES", audience: "CUSTOMERS", matchAll: true, rules: JSON.stringify(s.rules) });
      setSegment({ id: made.data.id, name: name.trim() });
      setBusy(false);
      onUse(made.data.id);
    } catch (err) {
      setError(apiError(err, tr("The segment could not be made")));
      setBusy(false);
    }
  };

  if (!goal) return null;
  const button = "min-h-9 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-50";
  return (
    <li className="space-y-1 py-3" data-goal={s.goal}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-white">{tr(goal.name)}</h3>
        <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">{s.customers === 0 ? tr("Nobody now") : s.customers === 1 ? tr("1 customer now") : tr("{count} customers now", { count: s.customers })}</span>
      </div>
      <p className={SMALL}>{tr(goal.who)}</p>
      {s.sample.length > 0 && (
        <p className={`${SMALL} break-words`}>
          {s.sample.map((n, i) => <span key={i}>{i > 0 && (language() === "ar" ? "، " : ", ")}<bdi>{n}</bdi></span>)}
          {s.customers > s.sample.length && <> {tr("and {count} more", { count: s.customers - s.sample.length })}</>}
        </p>
      )}
      {s.recent > 0 && <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{tr("Had a campaign in the last {days} days: {count}", { days: view.windowDays, count: s.recent })}</p>}
      {s.past && (
        <>
          <ShareLine label={tr("Without a message")} share={s.past.without} view={view} customers={s.customers} />
          <ShareLine label={tr("After a campaign")} share={s.past.after} view={view} customers={s.customers} after />
          {COMPARED[s.past.compared] && <p className={SMALL}>{tr(COMPARED[s.past.compared])}</p>}
        </>
      )}
      {s.customers > 0 && (segment ? (
        <button type="button" className={button} onClick={() => onUse(segment.id)}>{tr("Start a campaign with {name}", { name: segment.name })}</button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input aria-label={tr("Segment name")} dir="auto" maxLength={150} value={name} onChange={(e) => setName(e.target.value)}
            className="h-9 w-full min-w-0 rounded-lg border border-gray-200 bg-white px-3 text-xs sm:w-80 dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
          <button type="button" className={button} disabled={busy || !name.trim()} onClick={make}>{busy ? tr("Making it…") : tr("Make the segment and start a campaign")}</button>
        </div>
      ))}
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
    </li>
  );
}

/** onUse: the segment to start the new campaign with. */
export function CampaignAudience({ onUse }: { onUse: (segmentId: number) => void }) {
  const check = useCheck<{ on: boolean }>(API);
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<"closed" | "loading" | "open" | "failed">("closed");
  if (!check?.on) return null;

  const load = () => {
    setState("loading");
    axios.get<View>(`${API}/suggestions`).then((r) => { setView(r.data); setState("open"); }).catch(() => setState("failed"));
  };
  const link = "ms-auto text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="campaign-audience" aria-label={tr("Who to write to")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{tr("Who to write to")}</h2>
        <p className="text-xs text-slate-500 dark:text-gray-400">{tr("Five goals for a campaign, the customers each one means now, and what such customers did before.")}</p>
        <button type="button" className={link} disabled={state === "loading"} aria-expanded={state === "open"} onClick={() => (state === "open" ? setState("closed") : load())}>
          {state === "loading" ? tr("Working it out…") : state === "open" ? tr("Hide") : state === "failed" ? tr("Try again") : tr("Suggest customers")}
        </button>
      </div>
      {state === "failed" && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{tr("The suggestions could not be read.")}</p>}
      {state === "open" && view && (!view.on ? <p className={`${SMALL} mt-2`}>{tr("This check is switched off for your company.")}</p> : (
        <>
          {!view.pastRead && <p className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-300">{tr("The invoices could not be read just now, so there is no forecast.")}</p>}
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
            {view.goals.map((s) => <GoalRow key={s.goal} s={s} view={view} onUse={onUse} />)}
          </ul>
          {view.pastRead && <p className="text-[11px] text-slate-500 dark:text-gray-400">{tr("Counted from your own invoices and campaigns of the last 12 months. The customers written to were chosen, so a difference isn't proof that the message did it. Only people who said yes to news and offers get a campaign; New campaign shows how many.")}</p>}
        </>
      ))}
    </section>
  );
}