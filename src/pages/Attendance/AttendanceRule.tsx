// Short paths H2 and H3: a forgotten check-in or check-out, and work from home or on duty asked for in time, are approved as
// they are asked for. Two rules, each with its own switch (Off, Try, On) and list of what it did.
import { useCallback, useContext, useState } from "react";
import { ScaleIcon } from "@heroicons/react/24/outline";
import { hasPermission } from "../../access/access";
import { formatDate } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { ActionButton } from "../Invoice/invoiceUi";
import { ATTENDANCE_API, formatDays } from "./attendanceApi";

/** away: work from home and on duty (H3); correction: missed check-ins and check-outs (H2). */
type RuleKind = "away" | "correction";

/** Who approved a correction of the rule (actionBy), and what it writes on a work-from-home / on-duty request (approverRemarks). */
const RULE_NAME = "Attendance rule";
const RULE_REMARK = "Approved by the company's attendance rule";

interface Settings extends ShortPathSettings { maxPerMonth: number | null; days: number; kinds: string[] }
interface Run extends ShortPathRun { kind: string | null; fromDate: string | null; toDate: string | null; days: number | null }

// These dialogs' Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Attendance rule": "قاعدة الحضور",
  "Work from home and on duty approved by a rule": "عمل من المنزل ومهام خارجية تعتمدها قاعدة",
  "Corrections approved by a rule": "تصحيحات تعتمدها قاعدة",
  "Work from home or on duty, asked for in time and within the days a person may have in a month, is approved as it is asked for. The manager is told, and has nothing to decide. Anything else waits for the manager, as today.":
    "العمل من المنزل أو المهمة الخارجية، إذا طُلبا في الوقت المناسب وضمن الأيام المسموحة للشخص في الشهر، يُعتمدان عند الطلب. ويُبلَّغ المدير دون أن يقرر شيئًا. وكل ما عدا ذلك ينتظر المدير، كما هو الحال اليوم.",
  "A forgotten check-in or check-out, on a day the person's own punch shows them at work, is filled in as they ask for it. The manager is told, and has nothing to decide. Anything else waits for the manager, as today.":
    "تسجيل الدخول أو الخروج المنسي، في يوم تُظهر فيه بصمة الشخص نفسه أنه كان في العمل، يُستكمل عند طلبه. ويُبلَّغ المدير دون أن يقرر شيئًا. وكل ما عدا ذلك ينتظر المدير، كما هو الحال اليوم.",
  "Every request waits for the manager.": "ينتظر كل طلب المدير.",
  "No request is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي طلب. تعرض القائمة الطلبات التي كانت ستعتمدها.",
  "Requests are approved as they are asked for, without a manager looking at them.": "تُعتمد الطلبات عند تقديمها دون أن يراجعها مدير.",
  "Every correction waits for the manager.": "ينتظر كل تصحيح المدير.",
  "No correction is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي تصحيح. تعرض القائمة التصحيحات التي كانت ستعتمدها.",
  "Corrections are approved as they are asked for, without a manager looking at them.": "تُعتمد التصحيحات عند طلبها دون أن يراجعها مدير.",
  "Most requests a day": "أقصى عدد طلبات في اليوم",
  "Most days a person may have in a month": "أقصى أيام للشخص في الشهر",
  "Most corrections a person may have in a month": "أقصى عدد تصحيحات للشخص في الشهر",
  "Asked for at least … days ahead": "مطلوبة قبل … أيام على الأقل",
  "For a day at most … days ago": "ليوم مضى عليه … أيام على الأكثر",
  "Requests the rule may approve": "الطلبات التي يجوز للقاعدة اعتمادها",
  "Work from home": "العمل من المنزل",
  "On duty": "مهمة خارجية",
  "Request": "طلب",
  "Correction": "تصحيح",
  "Always left to a person: days that have begun, days the manager rejected before, a request someone else raised, and a request of the person whose right the rule uses. Only working days count, and every request of the month counts, waiting or approved by anyone. Who may ask at all is set in the attendance policy.":
    "يُترك دائمًا لشخص: الأيام التي بدأت، والأيام التي رفضها المدير من قبل، والطلب الذي رفعه شخص آخر، وطلب صاحب الصلاحية التي تستخدمها القاعدة. وتُحتسب أيام العمل فقط، وتُحتسب كل طلبات الشهر، المنتظرة منها والتي اعتمدها أي شخص. أما من يجوز له الطلب أصلًا فتحدده سياسة الحضور.",
  "Always left to a person: a day without any punch of their own, a change to a time that was punched, a time outside the shift, weekly offs, holidays and leave, a day whose correction was rejected before, a correction someone else raised, and a correction of the person whose right the rule uses. A check-out the system filled in at the end of the day counts as forgotten. Every correction of the month counts, waiting or approved by anyone.":
    "يُترك دائمًا لشخص: اليوم الذي لا بصمة فيه للشخص نفسه، وتغيير وقت مسجَّل بالبصمة، والوقت خارج الوردية، والراحة الأسبوعية والعطل والإجازات، واليوم الذي رُفض تصحيحه من قبل، والتصحيح الذي رفعه شخص آخر، وتصحيح صاحب الصلاحية التي تستخدمها القاعدة. وتسجيل الخروج الذي أكمله النظام في نهاية اليوم يُعد منسيًا. وتُحتسب كل تصحيحات الشهر، المنتظرة منها والتي اعتمدها أي شخص.",
  "Only attendance administrators can change this.": "لا يغيّر هذا إلا مسؤولو الحضور.",
  "Nothing yet. Requests from now on appear here.": "لا شيء بعد. تظهر هنا الطلبات من الآن فصاعدًا.",
  "From now on, requests that keep to these limits are approved as soon as they are asked for, without a manager looking at them. Switch it on?":
    "من الآن فصاعدًا تُعتمد الطلبات التي تلتزم بهذه الحدود فور تقديمها، دون أن يراجعها مدير. هل تريد التشغيل؟",
  "From now on, corrections that keep to these limits change the day's times as soon as they are asked for, without a manager looking at them. Switch it on?":
    "من الآن فصاعدًا تغيّر التصحيحات الملتزمة بهذه الحدود أوقات اليوم فور طلبها، دون أن يراجعها مدير. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Waiting": "بالانتظار",
  "{days} working day(s)": "{days} يوم عمل",
  "Approved by the rule": "اعتمدتها القاعدة",
  "Your request is approved": "اعتُمد طلبك",
  "Your manager has been told.": "وقد أُبلغ مديرك.",
  "{count} correction(s) approved": "اعتُمد {count} تصحيح",
  "The day's times are updated.": "حُدّثت أوقات اليوم.",
  // The reasons the service gives; more follows one of them after a colon
  "Someone else asked for the employee": "طلبها شخص آخر للموظف",
  "The rule uses this person's own right": "تستخدم القاعدة صلاحية هذا الشخص نفسه",
  "Not a kind of request the rule may approve": "نوع طلب لا يجوز للقاعدة اعتماده",
  "Asked for too late": "طُلبت متأخرة",
  "None of its days is a working day": "لا يوم عمل بين أيامها",
  "A request for these days was rejected before": "رُفض طلب لهذه الأيام من قبل",
  "More days in the month than the rule may approve": "أيام في الشهر أكثر مما يجوز للقاعدة اعتماده",
  "The day isn't over": "لم ينتهِ اليوم بعد",
  "The day is too long ago": "مضى على اليوم وقت طويل",
  "A correction of this day was rejected before": "رُفض تصحيح لهذا اليوم من قبل",
  "More corrections in the month than the rule may approve": "تصحيحات في الشهر أكثر مما يجوز للقاعدة اعتماده",
  "No punch of their own shows them at work that day": "لا بصمة للشخص نفسه تُظهر أنه كان في العمل ذلك اليوم",
  "A holiday, a weekly off or leave that day": "عطلة أو راحة أسبوعية أو إجازة في ذلك اليوم",
  "It changes where they worked": "يغيّر مكان العمل",
  "No shift that day to compare with": "لا وردية في ذلك اليوم للمقارنة بها",
  "It changes a time that was punched": "يغيّر وقتًا مسجَّلًا بالبصمة",
  "The time is outside the shift": "الوقت خارج الوردية",
  "The rule has approved its most requests for the day": "اعتمدت القاعدة أقصى عدد لها في اليوم",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
};
const words = pathWords(AR);
/** A reason with a detail after a colon keeps the detail and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

const SHARED = {
  perDay: "Most requests a day",
  noRight: "Only attendance administrators can change this.",
  empty: "Nothing yet. Requests from now on appear here.",
  outcomes: { WOULD: "Would approve", DONE: "Approved", WAITING: "Waiting" },
};
interface RuleForm { api: string; most: string; days: string; min: number; max: number; usual: { most: string; days: string }; texts: PathTexts }
const RULES: Record<RuleKind, RuleForm> = {
  away: {
    api: `${ATTENDANCE_API}/attendance-approvals/rule`,
    most: "Most days a person may have in a month", days: "Asked for at least … days ahead", min: 0, max: 365, usual: { most: "4", days: "1" },
    texts: {
      ...SHARED,
      title: "Work from home and on duty approved by a rule",
      intro: "Work from home or on duty, asked for in time and within the days a person may have in a month, is approved as it is asked for. The manager is told, and has nothing to decide. Anything else waits for the manager, as today.",
      modes: {
        OFF: "Every request waits for the manager.",
        TRY: "No request is approved by the rule. The list shows which ones it would have approved.",
        ON: "Requests are approved as they are asked for, without a manager looking at them.",
      },
      always: "Always left to a person: days that have begun, days the manager rejected before, a request someone else raised, and a request of the person whose right the rule uses. Only working days count, and every request of the month counts, waiting or approved by anyone. Who may ask at all is set in the attendance policy.",
      confirm: "From now on, requests that keep to these limits are approved as soon as they are asked for, without a manager looking at them. Switch it on?",
    },
  },
  correction: {
    api: `${ATTENDANCE_API}/regularization/rule`,
    most: "Most corrections a person may have in a month", days: "For a day at most … days ago", min: 1, max: 62, usual: { most: "2", days: "7" },
    texts: {
      ...SHARED,
      title: "Corrections approved by a rule",
      intro: "A forgotten check-in or check-out, on a day the person's own punch shows them at work, is filled in as they ask for it. The manager is told, and has nothing to decide. Anything else waits for the manager, as today.",
      modes: {
        OFF: "Every correction waits for the manager.",
        TRY: "No correction is approved by the rule. The list shows which ones it would have approved.",
        ON: "Corrections are approved as they are asked for, without a manager looking at them.",
      },
      always: "Always left to a person: a day without any punch of their own, a change to a time that was punched, a time outside the shift, weekly offs, holidays and leave, a day whose correction was rejected before, a correction someone else raised, and a correction of the person whose right the rule uses. A check-out the system filled in at the end of the day counts as forgotten. Every correction of the month counts, waiting or approved by anyone.",
      confirm: "From now on, corrections that keep to these limits change the day's times as soon as they are asked for, without a manager looking at them. Switch it on?",
    },
  },
};
const KINDS = [{ code: "WORK_FROM_HOME", label: "Work from home" }, { code: "ON_DUTY", label: "On duty" }];

/** The mark on a request no manager looked at. */
export const ApprovedByAttendanceRule = ({ decidedBy, remarks }: { decidedBy?: string; remarks?: string }) =>
  decidedBy === RULE_NAME || remarks === RULE_REMARK ? <RuleMark label={td("Approved by the rule")} /> : null;

/** What to tell someone whose request was approved as they asked for it; null when it waits for the manager. */
export const requestApprovedAtOnce = (request?: { overallStatus?: string } | null): { title: string; text: string } | null =>
  request?.overallStatus === "APPROVED" ? { title: td("Your request is approved"), text: td("Your manager has been told.") } : null;

/** The same for corrections, which are sent several at a time. */
export const correctionsApprovedAtOnce = (count: number): { title: string; text: string } => ({
  title: td("{count} correction(s) approved", { count }), text: `${td("The day's times are updated.")} ${td("Your manager has been told.")}`,
});

/** The button on the approval page with the rule behind it: it decides for every team, so only attendance administrators see it. */
export function AttendanceRuleButton({ kind }: { kind: RuleKind }) {
  const { access } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  if (!hasPermission(access, "ATTENDANCE:ADMIN")) return null;
  return (
    <>
      <ActionButton icon={ScaleIcon} label={td("Attendance rule")} onClick={() => setOpen(true)} />
      {open && <AttendanceRule kind={kind} onClose={() => setOpen(false)} />}
    </>
  );
}

function AttendanceRule({ kind, onClose }: { kind: RuleKind; onClose: () => void }) {
  const rule = RULES[kind];
  const [form, setForm] = useState(rule.usual);
  const [kinds, setKinds] = useState<string[]>([]);

  const onSettings = useCallback((s: Settings) => {
    setForm({ most: String(s.maxPerMonth ?? RULES[kind].usual.most), days: String(s.days) });
    setKinds(s.kinds ?? []);
  }, [kind]);

  const number = (key: "most" | "days", label: string, min: number, max: number, editable: boolean) => (
    <label className="text-xs text-slate-600">{td(label)}
      <input type="number" min={min} max={max} step={1} className={PATH_INPUT} value={form[key]} disabled={!editable} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );
  const value = (text: string) => (text === "" ? null : Number(text));
  const kindName = (code: string | null) => td(KINDS.find((k) => k.code === code)?.label ?? "Request");

  return (
    <ShortPathDialog<Settings, Run> open canChange onClose={onClose} api={rule.api} texts={rule.texts} td={td}
      onSettings={onSettings}
      extraBody={() => ({ maxPerMonth: value(form.most), days: value(form.days), ...(kind === "away" ? { kinds } : {}) })}
      extra={(editable) => (
        <div className="w-full space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {number("most", rule.most, 1, 31, editable)}
            {number("days", rule.days, rule.min, rule.max, editable)}
          </div>
          {kind === "away" && (
            <fieldset>
              <legend className="text-xs text-slate-600">{td("Requests the rule may approve")}</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {KINDS.map((k) => (
                  <label key={k.code} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-slate-800 ${editable ? "cursor-pointer" : ""} ${kinds.includes(k.code) ? "border-cyan-500 bg-cyan-50" : "border-slate-200 bg-white"}`}>
                    <input type="checkbox" checked={kinds.includes(k.code)} disabled={!editable}
                      onChange={(e) => setKinds(e.target.checked ? [...kinds, k.code] : kinds.filter((c) => c !== k.code))} />
                    {td(k.label)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
      describe={(r) => ({
        source: [kind === "away" ? kindName(r.kind) : td("Correction"),
          r.fromDate && (r.toDate && r.toDate !== r.fromDate ? `${formatDate(r.fromDate)} – ${formatDate(r.toDate)}` : formatDate(r.fromDate))].filter(Boolean).join(", "),
        document: null,
        notes: r.days == null ? [] : [td("{days} working day(s)", { days: formatDays(r.days) })],
      })}
      onOpenDocument={() => undefined}
    />
  );
}
