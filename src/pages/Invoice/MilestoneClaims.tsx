// Short path J1: a progress claim is drafted when a project's milestone is signed off. The switch (Off, Try, On) and what it did.
import { useCallback } from "react";
import { INVOICE_API } from "./invoiceShared";
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Run extends ShortPathRun { sourceNumber: string | null; claimId: number | null; claimNumber: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Claim on milestone": "مطالبة عند المرحلة",
  "When the customer has signed off a project's milestone, its progress claim is drafted. A person still checks it and makes the invoice.":
    "عندما يوقّع العميل على إنجاز مرحلة من المشروع، تُعدّ مسودة مطالبة الأعمال الخاصة بها. ويبقى على شخص مراجعتها وإنشاء الفاتورة.",
  "A person makes every claim.": "يُعدّ شخص كل مطالبة.",
  "No claim is made. The list shows which milestones would have been claimed.": "لا تُنشأ أي مطالبة. تعرض القائمة المراحل التي كان سيُطالب بها.",
  "Claims are drafted as soon as a milestone is signed off. No invoice is made.": "تُعدّ مسودة المطالبة فور التوقيع على المرحلة. ولا تُنشأ فاتورة.",
  "Largest claim, before tax ({currency})": "أكبر مطالبة قبل الضريبة ({currency})",
  "Most milestones a day": "أقصى عدد مراحل في اليوم",
  "While a claim of the project isn't issued yet, milestones signed off meanwhile wait for it and are then claimed together. Left to a person: a claim above the largest, work already claimed by hand, and projects on hold or closed.":
    "ما دامت للمشروع مطالبة لم تصدر بعد، تنتظر المراحل الموقّعة في الأثناء ثم يُطالب بها معًا. ويُترك لشخص: المطالبة التي تتجاوز الحد الأكبر، والأعمال التي طولب بها يدويًا، والمشاريع المعلّقة أو المغلقة.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. Milestones signed off from now on appear here.": "لا شيء بعد. تظهر هنا المراحل التي يُوقّع عليها من الآن.",
  "From now on a progress claim of up to {amount} is drafted when a milestone is signed off. Switch it on?":
    "من الآن فصاعدًا تُعدّ مسودة مطالبة أعمال حتى {amount} عند التوقيع على مرحلة. هل تريد التشغيل؟",
  "Would draft": "كانت ستُعدّ",
  "Drafted": "أُعدّت المسودة",
  "Waiting": "بالانتظار",
  "Claim {number}": "المطالبة {number}",
  "Drafted by the rule": "أعدّتها القاعدة",
  // The reasons the service gives
  "Its work has been claimed already": "طولب بأعمالها من قبل",
  "Above the rule's largest claim": "أكبر من الحد الأقصى للقاعدة",
  "The project is on hold or closed": "المشروع معلّق أو مغلق",
  "The sign-off was taken back": "سُحب التوقيع",
  "Nothing would be left to invoice": "لن يبقى شيء للفوترة",
  "Claim {number} isn't issued yet": "المطالبة {number} لم تصدر بعد",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Claim on milestone",
  intro: "When the customer has signed off a project's milestone, its progress claim is drafted. A person still checks it and makes the invoice.",
  modes: {
    OFF: "A person makes every claim.",
    TRY: "No claim is made. The list shows which milestones would have been claimed.",
    ON: "Claims are drafted as soon as a milestone is signed off. No invoice is made.",
  },
  max: "Largest claim, before tax ({currency})",
  perDay: "Most milestones a day",
  always: "While a claim of the project isn't issued yet, milestones signed off meanwhile wait for it and are then claimed together. Left to a person: a claim above the largest, work already claimed by hand, and projects on hold or closed.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. Milestones signed off from now on appear here.",
  outcomes: { WOULD: "Would draft", DONE: "Drafted", WAITING: "Waiting" },
  noSample: true,
  confirm: "From now on a progress claim of up to {amount} is drafted when a milestone is signed off. Switch it on?",
};

// "Claim 3 isn't issued yet": the one reason with a number in it
const OPEN_CLAIM = /^Claim (\d+) isn't issued yet$/;
const words: typeof td = (text, vars) => {
  const open = text.match(OPEN_CLAIM);
  return open ? td("Claim {number} isn't issued yet", { number: open[1] }) : td(text, vars);
};

/** The mark on a claim the rule drafted. */
export const DraftedByRule = () => <RuleMark label={td("Drafted by the rule")} />;

export const milestoneClaimsLabel = () => td("Claim on milestone");

export default function MilestoneClaims({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const onSettings = useCallback(() => undefined, []);
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api={`${INVOICE_API}/projects/milestone-claims`} texts={TEXTS} td={words}
      onSettings={onSettings} extra={() => <span />} extraBody={() => ({})}
      describe={(r) => ({ source: r.sourceNumber, document: null, notes: [r.claimNumber && td("Claim {number}", { number: r.claimNumber })] })}
      onOpenDocument={() => undefined}
    />
  );
}