// Short path H5: a payroll run like last month's is approved by rule. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Settings extends ShortPathSettings { maxTotalChange: number }
interface Run extends ShortPathRun { reference: string; employees: number }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Steady payroll": "رواتب مستقرة",
  "Steady payroll released by a rule": "اعتماد الرواتب المستقرة بقاعدة",
  "A payroll run like last month's is approved without waiting for a second person: its payslips, bank file and books follow at once.": "يُعتمد تشغيل الرواتب المشابه للشهر الماضي دون انتظار شخص ثانٍ: وتتبعه القسائم والملف البنكي والدفاتر فورًا.",
  "Every run waits for someone other than who ran it.": "ينتظر كل تشغيل شخصًا غير من شغّله.",
  "Every run still waits. The list shows which runs the rule would have released.": "يبقى كل تشغيل منتظرًا. تعرض القائمة التشغيلات التي كانت القاعدة ستعتمدها.",
  "A run like last month's is released with nobody looking at it first. Approvers are told.": "يُعتمد التشغيل المشابه للشهر الماضي دون أن يراجعه أحد أولًا، ويُبلَّغ المعتمدون.",
  "Largest run (total net pay)": "أكبر تشغيل (إجمالي صافي الرواتب)",
  "Most the total may differ from last month (%)": "أقصى فرق للإجمالي عن الشهر الماضي (%)",
  "Always left to a person: someone new, leaving, missing or with unpaid days; a net pay that moved by your flag, or by 10%; an unusual part of someone's pay; bank details changed since last month's pay; a month sent back before; full and final settlements; and a run made by the person who switched the rule on.": "يُترك دائمًا لشخص: موظف جديد أو مغادر أو غائب عن التشغيل أو لديه أيام غير مدفوعة؛ وصافي راتب تغيّر بنسبة التنبيه لديك أو بنسبة 10%؛ وجزء غير معتاد من راتب أحدهم؛ وبيانات بنكية تغيّرت منذ راتب الشهر الماضي؛ وشهر أُعيد من قبل؛ والتسويات النهائية؛ وتشغيل أجراه من شغّل القاعدة.",
  "Only people who may approve payroll can change this.": "لا يغيّر هذا إلا من يحق له اعتماد الرواتب.",
  "Nothing yet. The rule looks at each new run once, right after it is made.": "لا شيء بعد. تنظر القاعدة في كل تشغيل جديد مرة واحدة، فور إنشائه.",
  "From now on a payroll run like last month's is released without a second person looking at it. Switch it on?": "من الآن فصاعدًا يُعتمد تشغيل الرواتب المشابه للشهر الماضي دون أن يراجعه شخص ثانٍ. هل تريد التشغيل؟",
  "Would release": "كانت ستُعتمد",
  "Released": "اعتُمدت",
  "{n} employees": "الموظفون: {n}",
  "Someone's net pay changed too much": "تغيّر صافي راتب أحدهم كثيرًا",
  "Someone has unpaid days": "لدى أحدهم أيام غير مدفوعة",
  "Someone is new, or wasn't paid last month": "يوجد موظف جديد أو لم يُصرف له الشهر الماضي",
  "Someone paid last month isn't paid this month": "موظف صُرف له الشهر الماضي لا يُصرف له هذا الشهر",
  "Someone is leaving": "يوجد موظف مغادر",
  "Someone's bank details changed since last month's pay": "تغيّرت البيانات البنكية لأحدهم منذ راتب الشهر الماضي",
  "It isn't known when someone's bank details last changed": "لا يُعرف متى تغيّرت البيانات البنكية لأحدهم آخر مرة",
  "The total differs too much from last month's": "يختلف الإجمالي كثيرًا عن الشهر الماضي",
  "A part of someone's pay is unusual": "جزء من راتب أحدهم غير معتاد",
  "Above the rule's largest run": "أكبر من الحد الأقصى للقاعدة",
  "The person who switched the rule on made this run": "أجرى هذا التشغيل من شغّل القاعدة",
  "Salaries in more than one currency": "رواتب بأكثر من عملة",
  "A run of this month was sent back or rolled back before": "أُعيد تشغيل لهذا الشهر أو عُكس من قبل",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
  "The run changed while the rule looked at it": "تغيّر التشغيل أثناء نظر القاعدة فيه",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Steady payroll released by a rule",
  intro: "A payroll run like last month's is approved without waiting for a second person: its payslips, bank file and books follow at once.",
  modes: {
    OFF: "Every run waits for someone other than who ran it.",
    TRY: "Every run still waits. The list shows which runs the rule would have released.",
    ON: "A run like last month's is released with nobody looking at it first. Approvers are told.",
  },
  max: "Largest run (total net pay)",
  always: "Always left to a person: someone new, leaving, missing or with unpaid days; a net pay that moved by your flag, or by 10%; an unusual part of someone's pay; bank details changed since last month's pay; a month sent back before; full and final settlements; and a run made by the person who switched the rule on.",
  noRight: "Only people who may approve payroll can change this.",
  empty: "Nothing yet. The rule looks at each new run once, right after it is made.",
  outcomes: { WOULD: "Would release", DONE: "Released" },
  confirm: "From now on a payroll run like last month's is released without a second person looking at it. Switch it on?",
};

export const steadyPayrollLabel = () => td("Steady payroll");

/** onOpenRun: the run's review, by its reference. */
export default function SteadyPayroll({ open, canChange, onClose, onOpenRun }: { open: boolean; canChange: boolean; onClose: () => void; onOpenRun: (reference: string) => void }) {
  const [change, setChange] = useState("3");
  const onSettings = useCallback((s: Settings) => setChange(String(s.maxTotalChange)), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/payroll/batches/rule" texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ maxTotalChange: Number(change) })}
      extra={(editable) => (
        <label className="text-xs text-slate-600">{td("Most the total may differ from last month (%)")}
          <input type="number" min={0} max={10} step="any" className={PATH_INPUT} value={change} disabled={!editable} onChange={(e) => setChange(e.target.value)} />
        </label>
      )}
      describe={(r) => ({ source: null, document: r.reference, notes: [td("{n} employees", { n: r.employees })] })}
      onOpenDocument={(r) => { onClose(); onOpenRun(r.reference); }}
    />
  );
}
