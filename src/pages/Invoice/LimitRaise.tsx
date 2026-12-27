// Short path R3: credit limits of customers who always pay on time are raised by rule. The switch (Off, Try, On) and what it did.
import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { TrendingUp } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { INVOICE_API, dateLabel, money } from "./invoiceShared";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

const API = `${INVOICE_API}/credit-score/limit-rule`;

interface Settings extends ShortPathSettings { stepPercent: number }
interface Run extends ShortPathRun { customerId: number; customerCode: string | null; limitBefore: number | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Raise limits by rule": "رفع الحدود بقاعدة",
  "A customer with grade A who paid on time for 12 months gets their credit limit raised by a step, up to the suggested limit.":
    "العميل ذو التصنيف A الذي دفع في موعده طوال 12 شهرًا يُرفع حد ائتمانه بخطوة، حتى الحد المقترح.",
  "Limits change only when a person changes them.": "لا تتغير الحدود إلا عندما يغيّرها شخص.",
  "No limit is raised. The list shows whose limit the rule would have raised.": "لا يُرفع أي حد. تعرض القائمة من كانت القاعدة سترفع حدّهم.",
  "Limits are raised without anyone looking at them first.": "تُرفع الحدود دون أن يراجعها أحد أولًا.",
  "Highest limit the rule may set ({currency})": "أعلى حد يمكن للقاعدة تعيينه ({currency})",
  "Most raises a day": "أقصى عدد مرات رفع في اليوم",
  "Raise by (%)": "نسبة الرفع (%)",
  "On time means: a customer for 12 months, at least 6 invoices paid in them and none more than 7 days late, nothing overdue now, no bounced cheque in two years and no payment plan.":
    "«في موعده» تعني: عميل منذ 12 شهرًا، دُفعت له فيها 6 فواتير على الأقل ولم تتأخر أي منها أكثر من 7 أيام، ولا مبلغ متأخر الآن، ولا شيك مرتد خلال سنتين، ولا خطة سداد.",
  "Never raised: a customer without a limit, with a limit of zero, on credit hold, or whose limit changed in the last 6 months, whoever changed it. The rule runs every morning and decides once a month for each customer.":
    "لا يُرفع أبدًا: حد عميل بلا حد، أو حدّه صفر، أو موقوف ائتمانيًا، أو تغيّر حدّه خلال آخر 6 أشهر أيًّا كان من غيّره. تعمل القاعدة كل صباح وتقرر مرة واحدة في الشهر لكل عميل.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. The rule looks every morning.": "لا شيء بعد. تنظر القاعدة كل صباح.",
  "From now on, credit limits up to {amount} are raised without anyone looking first. Switch it on?": "من الآن فصاعدًا تُرفع حدود الائتمان حتى {amount} دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Would raise": "كانت سترفع",
  "Raised": "رُفعت",
  "Was {amount}": "كان {amount}",
  "Limit now {amount}": "الحد الحالي {amount}",
  "Raised by the rule": "رفعته القاعدة",
  "Raised by the rule on {date}": "رفعته القاعدة في {date}",
  // The reasons the service gives
  "Their limit is in another currency": "حدّهم بعملة أخرى",
  "Their limit is at the rule's highest already": "بلغ حدّهم أعلى ما تسمح به القاعدة",
  "They buy more than twice as much as three months ago": "يشترون أكثر من ضعف ما كانوا يشترونه قبل ثلاثة أشهر",
  "The limit was changed meanwhile": "تغيّر الحد في هذه الأثناء",
  "They no longer qualify": "لم يعودوا مستوفين للشروط",
  "The limit couldn't be saved": "تعذّر حفظ الحد",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Raise limits by rule",
  intro: "A customer with grade A who paid on time for 12 months gets their credit limit raised by a step, up to the suggested limit.",
  modes: {
    OFF: "Limits change only when a person changes them.",
    TRY: "No limit is raised. The list shows whose limit the rule would have raised.",
    ON: "Limits are raised without anyone looking at them first.",
  },
  max: "Highest limit the rule may set ({currency})",
  perDay: "Most raises a day",
  always: "Never raised: a customer without a limit, with a limit of zero, on credit hold, or whose limit changed in the last 6 months, whoever changed it. The rule runs every morning and decides once a month for each customer.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. The rule looks every morning.",
  outcomes: { WOULD: "Would raise", DONE: "Raised" },
  confirm: "From now on, credit limits up to {amount} are raised without anyone looking first. Switch it on?",
};

export type Raised = Map<number, { amount: number; on: string }>;

/** The latest raise by the rule per customer, of the last six months; empty while it can't be read. */
export function useRaised(): Raised {
  const [raised, setRaised] = useState<Raised>(new Map());
  useEffect(() => {
    let shown = true;
    axios.get<Run[]>(`${API}/raised`).then(({ data }) => {
      const latest: Raised = new Map();
      // Newest first
      for (const r of Array.isArray(data) ? data : []) if (r.amount != null && !latest.has(r.customerId)) latest.set(r.customerId, { amount: Number(r.amount), on: r.decidedAt });
      if (shown) setRaised(latest);
    }).catch(() => undefined); // Only the marks are missing
    return () => { shown = false; };
  }, []);
  return raised;
}

/** The mark on a limit that is still the one the rule set. */
export const RaisedByRule = ({ raised, limit }: { raised?: { amount: number; on: string }; limit?: number | null }) =>
  raised && limit != null && Number(limit) === raised.amount
    ? <span title={td("Raised by the rule on {date}", { date: dateLabel(raised.on) })}><RuleMark label={td("Raised by the rule")} /></span> : null;

/** The button on Customer Credit; onOpenCustomer shows one customer there. */
export default function LimitRaiseButton({ onOpenCustomer }: { onOpenCustomer: (id: number) => void }) {
  const { access } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState("10");
  const onSettings = useCallback((s: Settings) => setStep(String(s.stepPercent)), []);
  return (
    <>
      <button type="button" className={SECONDARY_BUTTON} onClick={() => setOpen(true)}><TrendingUp className="h-4 w-4" /> {td("Raise limits by rule")}</button>
      {open && (
        <ShortPathDialog<Settings, Run> open canChange={hasPermission(access, "INVOICE:APPROVE")} onClose={() => setOpen(false)} api={API} texts={TEXTS} td={td} onSettings={onSettings}
          extraBody={() => ({ stepPercent: step === "" ? null : Number(step) })}
          extra={(editable) => (
            <div className="min-w-0 flex-1 space-y-2">
              <label className="block text-xs text-slate-600 sm:w-1/3">{td("Raise by (%)")}
                <input type="number" min={1} max={50} step="any" className={PATH_INPUT} value={step} disabled={!editable} onChange={(e) => setStep(e.target.value)} />
              </label>
              <p className="text-xs text-slate-500">{td("On time means: a customer for 12 months, at least 6 invoices paid in them and none more than 7 days late, nothing overdue now, no bounced cheque in two years and no payment plan.")}</p>
            </div>
          )}
          describe={(r) => ({ source: r.customerCode, who: null, document: r.customerName ?? r.customerCode, notes: [r.limitBefore != null && td(r.outcome === "DONE" ? "Was {amount}" : "Limit now {amount}", { amount: money(r.limitBefore, r.currency ?? null) })] })}
          onOpenDocument={(r) => { setOpen(false); onOpenCustomer(r.customerId); }}
        />
      )}
    </>
  );
}
