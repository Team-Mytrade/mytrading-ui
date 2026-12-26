// Short path H1: a short leave nobody would refuse is approved as it is asked for. The switch (Off, Try, On) and what the rule did.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { formatDate } from "../../company/format";
import { language } from "../../i18n/i18n";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { ATTENDANCE_API, formatDays, leaveTypeLabel } from "./attendanceApi";

/** Who approved a leave of the rule (LeaveRequest.actionBy). */
const RULE_NAME = "Leave rule";

interface Settings extends ShortPathSettings { maxDays: number | null; noticeDays: number; teamPercent: number; leaveTypes: string[] }
interface Run extends ShortPathRun { leaveType: string | null; fromDate: string | null; toDate: string | null; days: number | null }
interface LeaveType { code: string; name: string; paid?: boolean; active?: boolean }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Leave rule": "قاعدة الإجازات",
  "Leave approved by a rule": "إجازات تعتمدها قاعدة",
  "A short leave, asked for in time, with days left and enough of the team at work, is approved as it is asked for. The manager is told, and has nothing to decide. Anything else waits for the manager, as today.":
    "الإجازة القصيرة المطلوبة في وقتها، مع رصيد كافٍ وبقاء ما يكفي من الفريق في العمل، تُعتمد عند طلبها. ويُبلَّغ المدير دون أن يقرر شيئًا. وكل ما عدا ذلك ينتظر المدير، كما هو الحال اليوم.",
  "Every leave request waits for the manager.": "ينتظر كل طلب إجازة المدير.",
  "No leave is approved by the rule. The list shows which ones it would have approved.": "لا تعتمد القاعدة أي إجازة. تعرض القائمة الإجازات التي كانت ستعتمدها.",
  "Leave is approved as it is asked for, without a manager looking at it.": "تُعتمد الإجازة عند طلبها دون أن يراجعها مدير.",
  "Most requests a day": "أقصى عدد طلبات في اليوم",
  "Most working days of one leave": "أقصى أيام عمل للإجازة الواحدة",
  "Asked for at least … days ahead": "مطلوبة قبل … أيام على الأقل",
  "Most of the team away on one day (%)": "أقصى نسبة غياب من الفريق في اليوم (%)",
  "Leave types the rule may approve": "أنواع الإجازات التي يجوز للقاعدة اعتمادها",
  "The leave types could not be read. Close this and open it again.": "تعذّرت قراءة أنواع الإجازات. أغلق هذه النافذة وافتحها من جديد.",
  "Always left to a person: unpaid leave, leave that comes with a document, days the manager rejected before, leave someone else asked for, leave of the person whose right the rule uses, and leave of someone without a reporting manager or team. Leave within 7 days before or after counts toward the most days. The team is everyone with the same reporting manager, the person asking included.":
    "يُترك دائمًا لشخص: الإجازة غير المدفوعة، والإجازة المرفقة بمستند، والأيام التي رفضها المدير من قبل، والإجازة التي طلبها شخص آخر، وإجازة صاحب الصلاحية التي تستخدمها القاعدة، وإجازة من ليس له مدير مباشر أو فريق. وتُحتسب الإجازات خلال 7 أيام قبلها أو بعدها ضمن أقصى الأيام. والفريق هو كل من لهم المدير المباشر نفسه، بمن فيهم مقدم الطلب.",
  "Only attendance administrators can change this.": "لا يغيّر هذا إلا مسؤولو الحضور.",
  "Nothing yet. Leave asked for from now on appears here.": "لا شيء بعد. تظهر هنا الإجازات المطلوبة من الآن.",
  "From now on, leave that keeps to these limits is approved as soon as it is asked for, without a manager looking at it. Switch it on?":
    "من الآن فصاعدًا تُعتمد الإجازة التي تلتزم بهذه الحدود فور طلبها، دون أن يراجعها مدير. هل تريد التشغيل؟",
  "Would approve": "كانت ستُعتمد",
  "Approved": "اعتُمدت",
  "Waiting": "بالانتظار",
  "{days} day(s)": "{days} يوم",
  "Approved by the rule": "اعتمدتها القاعدة",
  "Your leave is approved": "اعتُمدت إجازتك",
  "{days} working day(s). Your manager has been told.": "{days} يوم عمل. وقد أُبلغ مديرك.",
  // The built-in leave types
  "Casual leave": "إجازة عارضة",
  "Sick leave": "إجازة مرضية",
  "Earned / annual leave": "إجازة سنوية",
  "Maternity leave": "إجازة أمومة",
  "Paternity leave": "إجازة أبوة",
  "Bereavement leave": "إجازة عزاء",
  "Marriage leave": "إجازة زواج",
  "Compensatory off": "إجازة تعويضية",
  // The reasons the service gives; more follows one of them after a colon
  "Someone else asked for the employee": "طلبها شخص آخر للموظف",
  "The rule uses this person's own right": "تستخدم القاعدة صلاحية هذا الشخص نفسه",
  "Not a leave type the rule may approve": "نوع إجازة لا يجوز للقاعدة اعتماده",
  "Not enough days left": "الرصيد المتبقي غير كافٍ",
  "It comes with a document to read": "مرفق بها مستند يجب الاطلاع عليه",
  "Asked for too late": "طُلبت متأخرة",
  "More days than the rule may approve": "أيام أكثر مما يجوز للقاعدة اعتماده",
  "More days than the rule may approve, with the leave close to it": "أيام أكثر مما يجوز للقاعدة اعتماده، مع الإجازة القريبة منها",
  "Leave on these days was rejected before": "رُفضت إجازة في هذه الأيام من قبل",
  "No reporting manager, so there is no team to check": "لا يوجد مدير مباشر، فلا فريق للتحقق منه",
  "Nobody else in the team": "لا أحد غيره في الفريق",
  "Too many of the team away": "عدد كبير من الفريق غائب",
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

const TEXTS: PathTexts = {
  title: "Leave approved by a rule",
  intro: "A short leave, asked for in time, with days left and enough of the team at work, is approved as it is asked for. The manager is told, and has nothing to decide. Anything else waits for the manager, as today.",
  modes: {
    OFF: "Every leave request waits for the manager.",
    TRY: "No leave is approved by the rule. The list shows which ones it would have approved.",
    ON: "Leave is approved as it is asked for, without a manager looking at it.",
  },
  perDay: "Most requests a day",
  always: "Always left to a person: unpaid leave, leave that comes with a document, days the manager rejected before, leave someone else asked for, leave of the person whose right the rule uses, and leave of someone without a reporting manager or team. Leave within 7 days before or after counts toward the most days. The team is everyone with the same reporting manager, the person asking included.",
  noRight: "Only attendance administrators can change this.",
  empty: "Nothing yet. Leave asked for from now on appears here.",
  outcomes: { WOULD: "Would approve", DONE: "Approved", WAITING: "Waiting" },
  confirm: "From now on, leave that keeps to these limits is approved as soon as it is asked for, without a manager looking at it. Switch it on?",
};

export const leaveRuleLabel = () => td("Leave rule");

/** The mark on a leave no manager looked at. */
export const ApprovedByLeaveRule = ({ decidedBy }: { decidedBy?: string }) => (decidedBy === RULE_NAME ? <RuleMark label={td("Approved by the rule")} /> : null);

/** What to tell someone whose leave was approved as they asked for it; null when it waits for the manager. */
export const approvedAtOnce = (leave?: { approvalStatus?: string; totalDays?: number } | null): { title: string; text: string } | null =>
  leave?.approvalStatus === "APPROVED"
    ? { title: td("Your leave is approved"), text: td("{days} working day(s). Your manager has been told.", { days: formatDays(leave.totalDays) }) }
    : null;

export default function LeaveRule({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [form, setForm] = useState({ maxDays: "2", noticeDays: "3", teamPercent: "35" });
  const [chosen, setChosen] = useState<string[]>([]);
  const [types, setTypes] = useState<LeaveType[] | null>(null);

  useEffect(() => {
    if (!open) return;
    axios.get<LeaveType[]>(`${ATTENDANCE_API}/leave-types`)
      .then((r) => setTypes((Array.isArray(r.data) ? r.data : []).filter((x) => x.active !== false && x.paid !== false)))
      .catch(() => setTypes(null));
  }, [open]);

  const onSettings = useCallback((s: Settings) => {
    setForm({ maxDays: String(s.maxDays ?? 2), noticeDays: String(s.noticeDays), teamPercent: String(s.teamPercent) });
    setChosen(s.leaveTypes ?? []);
  }, []);

  const typeName = (code: string | null) => {
    const own = types?.find((x) => x.code === code)?.name;
    return own && language() !== "ar" ? own : words(own ?? leaveTypeLabel(code));
  };
  const number = (key: keyof typeof form, label: string, min: number, max: number, step: number, editable: boolean) => (
    <label className="text-xs text-slate-600">{td(label)}
      <input type="number" min={min} max={max} step={step} className={PATH_INPUT} value={form[key]} disabled={!editable} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );
  const value = (text: string) => (text === "" ? null : Number(text));

  return (
    <ShortPathDialog<Settings, Run> open={open} canChange onClose={onClose} api={`${ATTENDANCE_API}/leave-approvals/rule`} texts={TEXTS} td={td}
      onSettings={onSettings}
      extraBody={() => ({ maxDays: value(form.maxDays), noticeDays: value(form.noticeDays), teamPercent: value(form.teamPercent), leaveTypes: chosen })}
      extra={(editable) => (
        <div className="w-full space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {number("maxDays", "Most working days of one leave", 0.5, 30, 0.5, editable)}
            {number("noticeDays", "Asked for at least … days ahead", 0, 365, 1, editable)}
            {number("teamPercent", "Most of the team away on one day (%)", 1, 100, 1, editable)}
          </div>
          <fieldset>
            <legend className="text-xs text-slate-600">{td("Leave types the rule may approve")}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {types?.map((x) => (
                <label key={x.code} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-slate-800 ${editable ? "cursor-pointer" : ""} ${chosen.includes(x.code) ? "border-cyan-500 bg-cyan-50" : "border-slate-200 bg-white"}`}>
                  <input type="checkbox" checked={chosen.includes(x.code)} disabled={!editable}
                    onChange={(e) => setChosen(e.target.checked ? [...chosen, x.code] : chosen.filter((c) => c !== x.code))} />
                  {typeName(x.code)}
                </label>
              ))}
              {types === null && <p className="text-xs text-amber-700">{td("The leave types could not be read. Close this and open it again.")}</p>}
            </div>
          </fieldset>
        </div>
      )}
      describe={(r) => ({
        source: [typeName(r.leaveType), r.fromDate && (r.toDate && r.toDate !== r.fromDate ? `${formatDate(r.fromDate)} – ${formatDate(r.toDate)}` : formatDate(r.fromDate))].filter(Boolean).join(", "),
        document: null,
        notes: [td("{days} day(s)", { days: formatDays(r.days) })],
      })}
      onOpenDocument={() => undefined}
    />
  );
}
