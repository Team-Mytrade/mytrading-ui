// Short path D2: at the daily cut-off the day's delivery orders go on the free vehicles. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import { formatDate, formatNumber, isCompanyWeekend, weekdayName } from "../../company/format";
import { language } from "../../i18n/i18n";
import { DELIVERY_API } from "./deliveryShared";

interface Settings extends ShortPathSettings { cutOff: string; nextDay: boolean; leavesAt: string; longestHours: number; runDays: number[]; switchedAt: string | null; startKnown: boolean }
interface Trip { runId: number | null; plate: string; orders: number; kg: number; km: number; late: number }
interface Run extends ShortPathRun {
  runDate: string;
  details: { vehicles: number; orders: number; trips: Trip[]; left: { reason: string; count: number; numbers: string[] }[] };
}

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Trips at cut-off": "الجولات عند موعد الإغلاق",
  "Trips built at cut-off": "بناء الجولات عند موعد الإغلاق",
  "Once the daily cut-off has passed, the open delivery orders are put on the free vehicles by weight, volume and distance, each with its stops in order. The runs can be changed until the vehicle leaves.":
    "بعد موعد الإغلاق اليومي توزَّع أوامر التوصيل المفتوحة على المركبات المتاحة حسب الوزن والحجم والمسافة، ومحطات كل مركبة مرتبة. ويمكن تغيير الجولات حتى تنطلق المركبة.",
  "A person plans every run.": "يخطط شخص كل جولة.",
  "No run is made. The list shows what would have gone on which vehicle.": "لا تُنشأ أي جولة. تعرض القائمة ما كان سيوضع على كل مركبة.",
  "The day's runs are made without anyone looking at them first.": "تُنشأ جولات اليوم دون أن يراجعها أحد أولًا.",
  "Most vehicles a day": "أقصى عدد مركبات في اليوم",
  "Always left to a person: an order without a map pin or with a weight that isn't known, one that already has a vehicle, is on its way or is more than 7 days overdue, and what fits no free vehicle. Orders a transporter takes are not planned.":
    "يُترك دائمًا لشخص: الأمر الذي ليس لعنوانه دبوس على الخريطة أو وزنه غير معروف، والأمر الذي له مركبة بالفعل أو في الطريق أو متأخر أكثر من 7 أيام، وما لا تتسع له أي مركبة متاحة. ولا تُخطَّط الأوامر التي تتولاها شركة نقل.",
  "Only people who may approve in delivery can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في التسليم.",
  "Nothing yet. Each day appears here once its cut-off has passed.": "لا شيء بعد. يظهر كل يوم هنا بعد موعد إغلاقه.",
  "From now on, the day's delivery orders go on the vehicles at the cut-off without anyone looking first. Switch it on?":
    "من الآن فصاعدًا توضع أوامر توصيل اليوم على المركبات عند موعد الإغلاق دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Would plan": "كانت ستُخطَّط",
  "Planned": "خُطّطت",
  "Daily cut-off": "موعد الإغلاق اليومي",
  "The runs are for": "الجولات لأجل",
  "The next day": "اليوم التالي",
  "The same day": "اليوم نفسه",
  "Vehicles leave at": "تنطلق المركبات في",
  "Longest run (hours)": "أطول جولة (ساعات)",
  "Days the vehicles go out": "أيام خروج المركبات",
  "Set where runs start on the map first: How runs are planned, on this page.": "حدّد أولًا نقطة انطلاق الجولات على الخريطة: «كيف تُخطَّط الجولات» في هذه الصفحة.",
  "Vehicles: {vehicles}, orders: {orders}": "المركبات: {vehicles}، الأوامر: {orders}",
  "Orders {n}": "الأوامر {n}",
  "late stops {n}": "محطات متأخرة {n}",
  "and {n} more": "و{n} أخرى",
  "Open the day": "افتح اليوم",
  "Made by the rule": "أنشأتها القاعدة",
  // What was left, and why
  NO_PIN: "بلا دبوس على الخريطة",
  NO_WEIGHT: "الوزن غير معروف",
  HAS_VEHICLE: "لها مركبة بالفعل",
  ON_ITS_WAY: "في الطريق أو سُلّم جزء منها",
  LONG_OVERDUE: "متأخرة أكثر من 7 أيام",
  TOO_BIG: "أكبر مما تتسع له أي مركبة متاحة",
  NO_ROOM: "لا مكان أو لا وقت متبقٍ",
  LATER: "أكثر من 200 أمر مستحق",
  LIMIT: "تجاوزت حد القاعدة للمركبات في اليوم",
  // The reasons the service gives
  "No delivery orders were due": "لا توجد أوامر توصيل مستحقة",
  "No vehicle was free": "لا توجد مركبة متاحة",
  "None of the orders due could be planned": "تعذّر تخطيط أي من الأوامر المستحقة",
  "The time the vehicles leave had already passed": "كان وقت انطلاق المركبات قد مضى",
  "No start point is set for runs": "لم تُحدَّد نقطة انطلاق للجولات",
  "The rule was changed before it could finish": "غُيّرت القاعدة قبل أن تنتهي",
  "The rule switched itself off before it could finish": "أوقفت القاعدة نفسها قبل أن تنتهي",
  "The product weights couldn't be read": "تعذّرت قراءة أوزان المنتجات",
  "A delivery order changed while the runs were planned": "تغيّر أمر توصيل أثناء تخطيط الجولات",
  "Someone planned a run while the rule did": "خطّط شخص جولة أثناء تخطيط القاعدة",
};
const td = pathWords(AR);

const LEFT: Record<string, string> = {
  NO_PIN: "no map pin", NO_WEIGHT: "weight not known", HAS_VEHICLE: "already have a vehicle", ON_ITS_WAY: "on their way or part delivered",
  LONG_OVERDUE: "more than 7 days overdue", TOO_BIG: "more than any free vehicle holds", NO_ROOM: "no room or time left", LATER: "more than 200 orders due",
  LIMIT: "over the rule's vehicles for the day",
};
const leftWhy = (reason: string) => (language() === "ar" ? AR[reason] : LEFT[reason]) ?? reason;

const TEXTS: PathTexts = {
  title: "Trips built at cut-off",
  intro: "Once the daily cut-off has passed, the open delivery orders are put on the free vehicles by weight, volume and distance, each with its stops in order. The runs can be changed until the vehicle leaves.",
  modes: {
    OFF: "A person plans every run.",
    TRY: "No run is made. The list shows what would have gone on which vehicle.",
    ON: "The day's runs are made without anyone looking at them first.",
  },
  perDay: "Most vehicles a day",
  always: "Always left to a person: an order without a map pin or with a weight that isn't known, one that already has a vehicle, is on its way or is more than 7 days overdue, and what fits no free vehicle. Orders a transporter takes are not planned.",
  noRight: "Only people who may approve in delivery can change this.",
  empty: "Nothing yet. Each day appears here once its cut-off has passed.",
  outcomes: { WOULD: "Would plan", DONE: "Planned" },
  confirm: "From now on, the day's delivery orders go on the vehicles at the cut-off without anyone looking first. Switch it on?",
};

// The rule counts Monday as 1
const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
// Never switched yet: the company's working days
const daysOf = (s: Settings) => (s.switchedAt ? s.runDays : s.runDays.filter((day) => !isCompanyWeekend(DAYS[day - 1])));
const hhmm = (time: string) => time.slice(0, 5);
// Numbers and plates keep together left to right in Arabic text
const ltr = (text: string) => `\u2066${text}\u2069`;

/** The mark on a run nobody looked at before it was made. */
export const MadeByRule = ({ byRule }: { byRule?: boolean }) => (byRule ? <RuleMark label={td("Made by the rule")} /> : null);

export const autoTripsLabel = () => td("Trips at cut-off");

/** onOpenDay: the runs of that day. */
export default function AutoTrips({ open, canChange, onClose, onOpenDay }: { open: boolean; canChange: boolean; onClose: () => void; onOpenDay: (date: string) => void }) {
  const [form, setForm] = useState({ cutOff: "18:00", nextDay: true, leavesAt: "08:00", longestHours: "9", runDays: [1, 2, 3, 4, 5, 6, 7], startKnown: true });
  const onSettings = useCallback((s: Settings) => setForm({
    cutOff: hhmm(s.cutOff), nextDay: s.nextDay, leavesAt: hhmm(s.leavesAt), longestHours: String(s.longestHours), runDays: daysOf(s), startKnown: s.startKnown,
  }), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={`${DELIVERY_API}/runs/auto`} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ cutOff: form.cutOff || null, nextDay: form.nextDay, leavesAt: form.leavesAt || null, longestHours: Number(form.longestHours), runDays: form.runDays })}
      extra={(editable) => (
        <div className="w-full min-w-0 space-y-3 sm:w-auto sm:flex-1">
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="text-xs text-slate-600">{td("Daily cut-off")}
              <input type="time" className={PATH_INPUT} value={form.cutOff} disabled={!editable} onChange={(e) => setForm({ ...form, cutOff: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("The runs are for")}
              <select className={PATH_INPUT} value={form.nextDay ? "next" : "same"} disabled={!editable} onChange={(e) => setForm({ ...form, nextDay: e.target.value === "next" })}>
                <option value="next">{td("The next day")}</option>
                <option value="same">{td("The same day")}</option>
              </select>
            </label>
            <label className="text-xs text-slate-600">{td("Vehicles leave at")}
              <input type="time" className={PATH_INPUT} value={form.leavesAt} disabled={!editable} onChange={(e) => setForm({ ...form, leavesAt: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("Longest run (hours)")}
              <input type="number" min={1} max={16} className={PATH_INPUT} value={form.longestHours} disabled={!editable} onChange={(e) => setForm({ ...form, longestHours: e.target.value })} />
            </label>
          </div>
          <fieldset className="text-xs text-slate-600">
            <legend>{td("Days the vehicles go out")}</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                <label key={day} className="inline-flex items-center gap-1.5 text-sm text-slate-700">
                  <input type="checkbox" checked={form.runDays.includes(day)} disabled={!editable}
                    onChange={(e) => setForm({ ...form, runDays: e.target.checked ? [...form.runDays, day].sort() : form.runDays.filter((d) => d !== day) })} />
                  {weekdayName(DAYS[day - 1])}
                </label>
              ))}
            </div>
          </fieldset>
          {!form.startKnown && <p className="text-xs text-amber-700">{td("Set where runs start on the map first: How runs are planned, on this page.")}</p>}
        </div>
      )}
      describe={(r) => ({
        source: formatDate(r.runDate), who: r.details.vehicles > 0 ? td("Vehicles: {vehicles}, orders: {orders}", { vehicles: r.details.vehicles, orders: r.details.orders }) : null,
        document: r.outcome === "WAITING" ? null : td("Open the day"),
        notes: [
          ...r.details.trips.map((trip) => [`${ltr(trip.plate)}: ${td("Orders {n}", { n: trip.orders })}`, ltr(`${formatNumber(trip.kg, 0)} kg`), ltr(`${formatNumber(trip.km, 1)} km`),
            trip.late > 0 ? td("late stops {n}", { n: trip.late }) : ""].filter(Boolean).join(", ")),
          ...r.details.left.map((l) => `${leftWhy(l.reason)} (${l.count})${l.numbers.length ? `: ${l.numbers.map(ltr).join(", ")}` : ""}${l.numbers.length && l.count > l.numbers.length ? ` ${td("and {n} more", { n: l.count - l.numbers.length })}` : ""}`),
        ],
      })}
      onOpenDocument={(r) => { onClose(); onOpenDay(r.runDate); }}
    />
  );
}
