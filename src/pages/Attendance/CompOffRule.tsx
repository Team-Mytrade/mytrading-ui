// Short path H4: a weekly off or holiday an employee worked, by their own punches, earns comp-off without a request.
// One switch (Off, Try, On) and the list of what it did.
import { useCallback, useContext, useState } from "react";
import { ScaleIcon } from "@heroicons/react/24/outline";
import { hasPermission } from "../../access/access";
import { formatDate } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { ActionButton } from "../Invoice/invoiceUi";
import { ATTENDANCE_API, formatDays } from "./attendanceApi";

/** Who a comp-off credited by the rule is approved by (actionBy). */
const RULE_NAME = "Comp-off rule";

interface Settings extends ShortPathSettings { maxPerMonth: number | null; days: number; kinds: string[]; withOvertime: boolean }
interface Run extends ShortPathRun { kind: string | null; fromDate: string | null; days: number | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Comp-off rule": "قاعدة الإجازة التعويضية",
  "Comp-off credited by a rule": "إجازة تعويضية تمنحها قاعدة",
  "A weekly off or holiday an employee worked, by their own check-in and check-out, earns comp-off without anyone asking for it or approving it. The employee and the manager are told. For any other day the employee asks, as today.":
    "يوم الراحة الأسبوعية أو العطلة الذي عمل فيه الموظف، بتسجيل دخوله وخروجه بنفسه، يستحق إجازة تعويضية دون أن يطلبها أحد أو يعتمدها. ويُبلَّغ الموظف والمدير. وفي أي يوم آخر يطلبها الموظف، كما هو الحال اليوم.",
  "Employees ask for comp-off, and the manager decides.": "يطلب الموظفون الإجازة التعويضية ويقرر المدير.",
  "Nothing is credited by the rule. The list shows which days it would have credited.": "لا تمنح القاعدة شيئًا. تعرض القائمة الأيام التي كانت ستمنح عنها.",
  "Comp-off is credited once a day, without a request and without a manager looking at it.": "تُمنح الإجازة التعويضية مرة كل يوم، دون طلب ودون أن يراجعها مدير.",
  "Most credited a day": "أقصى عدد يُمنح في اليوم",
  "Most comp-off days a person may have for a month": "أقصى أيام تعويضية للشخص عن الشهر",
  "Credit … days after the day worked": "المنح بعد … أيام من يوم العمل",
  "Days the rule may credit": "الأيام التي يجوز للقاعدة المنح عنها",
  "Weekly offs": "أيام الراحة الأسبوعية",
  "Holidays": "العطل",
  "Weekly off": "راحة أسبوعية",
  "Holiday": "عطلة",
  "Also credit days with overtime": "المنح أيضًا عن الأيام التي فيها عمل إضافي",
  "A day that earns comp-off pays no overtime: with this ticked, the employee gets the day off instead of the pay.":
    "اليوم الذي يستحق إجازة تعويضية لا يُدفع عمله الإضافي: عند تحديد هذا يحصل الموظف على الإجازة بدل المبلغ.",
  "A full day or half a day, by the hours in the attendance policy. The attendance and leave policies must allow comp-off. Always left to a person: less than half a day, a time that isn't the employee's own punch, a day already asked for or rejected before, and the days of the person whose right the rule uses. Only days from the day you switch it on or to Try are looked at.":
    "يوم كامل أو نصف يوم، بحسب الساعات في سياسة الحضور. ويجب أن تسمح سياستا الحضور والإجازات بالإجازة التعويضية. ويُترك دائمًا لشخص: أقل من نصف يوم، ووقت ليس بصمة الموظف نفسه، واليوم الذي طُلب أو رُفض من قبل، وأيام صاحب الصلاحية التي تستخدمها القاعدة. ولا يُنظر إلا في الأيام ابتداءً من يوم تشغيلها أو تحويلها إلى تجربة.",
  "Only attendance administrators can change this.": "لا يغيّر هذا إلا مسؤولو الحضور.",
  "Nothing yet. Days worked from now on appear here, once they are old enough.": "لا شيء بعد. تظهر هنا أيام العمل من الآن فصاعدًا، بعد مرور المدة المحددة عليها.",
  "From now on, weekly offs and holidays worked within these limits add days to the employee's comp-off balance, without a manager looking at them. Switch it on?":
    "من الآن فصاعدًا تضيف أيام الراحة والعطل التي عُمل فيها ضمن هذه الحدود أيامًا إلى رصيد الموظف التعويضي، دون أن يراجعها مدير. هل تريد التشغيل؟",
  "Would credit": "كانت ستُمنح",
  "Credited": "مُنحت",
  "{days} day(s)": "{days} يوم",
  "Credited by the rule": "منحتها القاعدة",
  // The reasons the service gives; more follows one of them after a colon
  "The rule uses this person's own right": "تستخدم القاعدة صلاحية هذا الشخص نفسه",
  "The employee has left": "ترك الموظف العمل",
  "Not a kind of day the rule may credit": "نوع يوم لا يجوز للقاعدة المنح عنه",
  "The employee already asked for it": "طلبها الموظف بالفعل",
  "A request for this day was rejected or withdrawn before": "رُفض طلب لهذا اليوم أو سُحب من قبل",
  "Leave that day": "إجازة في ذلك اليوم",
  "Not all of the day's times are their own punches": "ليست كل أوقات اليوم بصمات الموظف نفسه",
  "No check-out that day": "لا تسجيل خروج في ذلك اليوم",
  "No attendance policy to measure the hours by": "لا سياسة حضور لقياس الساعات بها",
  "Less than half a day's work": "أقل من نصف يوم عمل",
  "The day's overtime would no longer be paid": "لن يُدفع العمل الإضافي لذلك اليوم",
  "More comp-off in the month than the rule may credit": "إجازات تعويضية في الشهر أكثر مما يجوز للقاعدة منحه",
  "The rule has credited its most for the day": "منحت القاعدة أقصى عدد لها في اليوم",
  "The comp-off rules don't allow it": "لا تسمح به قواعد الإجازة التعويضية",
};
const words = pathWords(AR);
/** A reason with a detail after a colon keeps the detail and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

const TEXTS: PathTexts = {
  title: "Comp-off credited by a rule",
  intro: "A weekly off or holiday an employee worked, by their own check-in and check-out, earns comp-off without anyone asking for it or approving it. The employee and the manager are told. For any other day the employee asks, as today.",
  modes: {
    OFF: "Employees ask for comp-off, and the manager decides.",
    TRY: "Nothing is credited by the rule. The list shows which days it would have credited.",
    ON: "Comp-off is credited once a day, without a request and without a manager looking at it.",
  },
  perDay: "Most credited a day",
  always: "A full day or half a day, by the hours in the attendance policy. The attendance and leave policies must allow comp-off. Always left to a person: less than half a day, a time that isn't the employee's own punch, a day already asked for or rejected before, and the days of the person whose right the rule uses. Only days from the day you switch it on or to Try are looked at.",
  noRight: "Only attendance administrators can change this.",
  empty: "Nothing yet. Days worked from now on appear here, once they are old enough.",
  outcomes: { WOULD: "Would credit", DONE: "Credited" },
  confirm: "From now on, weekly offs and holidays worked within these limits add days to the employee's comp-off balance, without a manager looking at them. Switch it on?",
};
const KINDS = [{ code: "WEEKLY_OFF", label: "Weekly offs", one: "Weekly off" }, { code: "HOLIDAY", label: "Holidays", one: "Holiday" }];
const API = `${ATTENDANCE_API}/comp-off-requests/rule`;

/** The mark on a comp-off nobody asked for and no manager looked at. */
export const CreditedByCompOffRule = ({ decidedBy }: { decidedBy?: string }) =>
  decidedBy === RULE_NAME ? <RuleMark label={td("Credited by the rule")} /> : null;

/** The button on the comp-off approval page: the rule credits for every team, so only attendance administrators see it. */
export function CompOffRuleButton() {
  const { access } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  if (!hasPermission(access, "ATTENDANCE:ADMIN")) return null;
  return (
    <>
      <ActionButton icon={ScaleIcon} label={td("Comp-off rule")} onClick={() => setOpen(true)} />
      {open && <CompOffRule onClose={() => setOpen(false)} />}
    </>
  );
}

const Tick = ({ label, on, editable, onChange }: { label: string; on: boolean; editable: boolean; onChange: (on: boolean) => void }) => (
  <label className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-slate-800 ${editable ? "cursor-pointer" : ""} ${on ? "border-cyan-500 bg-cyan-50" : "border-slate-200 bg-white"}`}>
    <input type="checkbox" checked={on} disabled={!editable} onChange={(e) => onChange(e.target.checked)} />
    {label}
  </label>
);

function CompOffRule({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ most: "2", days: "2" });
  const [kinds, setKinds] = useState<string[]>([]);
  const [withOvertime, setWithOvertime] = useState(false);

  const onSettings = useCallback((s: Settings) => {
    setForm({ most: String(s.maxPerMonth ?? 2), days: String(s.days) });
    // Never set up yet: both kinds are the usual choice
    setKinds(s.kinds?.length ? s.kinds : KINDS.map((k) => k.code));
    setWithOvertime(!!s.withOvertime);
  }, []);

  const number = (key: "most" | "days", label: string, max: number, editable: boolean) => (
    <label className="text-xs text-slate-600">{td(label)}
      <input type="number" min={1} max={max} step={1} className={PATH_INPUT} value={form[key]} disabled={!editable} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );
  const value = (text: string) => (text === "" ? null : Number(text));

  return (
    <ShortPathDialog<Settings, Run> open canChange onClose={onClose} api={API} texts={TEXTS} td={td}
      onSettings={onSettings}
      extraBody={() => ({ maxPerMonth: value(form.most), days: value(form.days), kinds, withOvertime })}
      extra={(editable) => (
        <div className="w-full space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {number("most", "Most comp-off days a person may have for a month", 31, editable)}
            {number("days", "Credit … days after the day worked", 14, editable)}
          </div>
          <fieldset>
            <legend className="text-xs text-slate-600">{td("Days the rule may credit")}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <Tick key={k.code} label={td(k.label)} on={kinds.includes(k.code)} editable={editable}
                  onChange={(on) => setKinds(on ? [...kinds, k.code] : kinds.filter((c) => c !== k.code))} />
              ))}
            </div>
          </fieldset>
          <div>
            <div className="flex"><Tick label={td("Also credit days with overtime")} on={withOvertime} editable={editable} onChange={setWithOvertime} /></div>
            <p className="mt-1 text-xs text-slate-500">{td("A day that earns comp-off pays no overtime: with this ticked, the employee gets the day off instead of the pay.")}</p>
          </div>
        </div>
      )}
      describe={(r) => ({
        source: [td(KINDS.find((k) => k.code === r.kind)?.one ?? "Weekly off"), r.fromDate && formatDate(r.fromDate)].filter(Boolean).join(", "),
        document: null,
        notes: r.days ? [td("{days} day(s)", { days: formatDays(r.days) })] : [],
      })}
      onOpenDocument={() => undefined}
    />
  );
}
