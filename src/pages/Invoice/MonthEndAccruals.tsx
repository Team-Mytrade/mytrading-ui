// Short path L1: steady monthly costs whose bill is late, accrued by rule. The switch (Off, Try, On) and what the rule did.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Undo2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, apiError, dateLabel, money } from "./invoiceShared";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import { askConfirm } from "../../Services/dialogs";

interface Run extends ShortPathRun { month: string; entryId: number | null; entryNumber: string | null; months: number | null; takenBackAt: string | null; takenBackBy: string | null; takenBackFor: string | null }
/** The real bill or expense: those dated in the month accrued for (inMonth), else the first one after it. */
interface Real { number: string; date: string; amount: number; inMonth: boolean }
interface Posted { run: Run; real: Real | null; deleted: boolean; twice: boolean }
interface Settings extends ShortPathSettings {
  waitDays: number; tolerancePercent: number; accountId: number | null; suggestedAccountId: number | null; accounts: { id: number; name: string }[];
}

const API = `${INVOICE_API}/month-close/auto-accruals`;
/** Who took it back when the rule did (MonthEndAccrualService.RULE_USER). */
const RULE_USER = "RULE-auto-accruals";

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Month-end accruals": "استحقاقات نهاية الشهر",
  "A cost that comes every month at about the same amount (rent, phone, a service) and has no bill or expense a few days after the month ends is posted as an accrual on the month's last day. It reverses itself on the first of the next month.":
    "التكلفة التي تأتي كل شهر بالمبلغ نفسه تقريبًا (الإيجار، الهاتف، خدمة) وليس لها فاتورة أو مصروف بعد أيام من نهاية الشهر تُرحَّل كاستحقاق في آخر يوم من الشهر، وينعكس القيد تلقائيًا في أول الشهر التالي.",
  "Every accrual is posted by a person.": "يرحّل شخص كل استحقاق.",
  "Nothing is posted. The list shows which accruals the rule would have posted.": "لا يُرحَّل شيء. تعرض القائمة الاستحقاقات التي كانت القاعدة سترحّلها.",
  "Accruals are posted without anyone looking at them first.": "تُرحَّل الاستحقاقات دون أن يراجعها أحد أولًا.",
  "Largest accrual ({currency})": "أكبر استحقاق ({currency})",
  "Most accruals a day": "أقصى عدد استحقاقات في اليوم",
  "Always left to a person: a cost missing in more than one of the last six months, or in the last one; amounts that differ more than you allow; anything a bill, an expense or a journal entry of the month may already hold; a vendor who isn't active; and a locked month. Goods received and not billed are never accrued: their cost is in the books already.":
    "يُترك دائمًا لشخص: التكلفة الغائبة في أكثر من شهر من الأشهر الستة الأخيرة أو في آخرها؛ والمبالغ التي تختلف أكثر مما تسمح به؛ وكل ما قد تحمله بالفعل فاتورة أو مصروف أو قيد يومية في الشهر؛ والمورد غير النشط؛ والشهر المقفل. أما البضائع المستلمة غير المفوترة فلا تُستحق أبدًا: تكلفتها في الدفاتر بالفعل.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. The rule looks at a month some days after it ends, starting with the month it was switched on in.": "لا شيء بعد. تنظر القاعدة في الشهر بعد أيام من نهايته، بدءًا بالشهر الذي شُغّلت فيه.",
  "From now on, monthly costs of up to {amount} whose bill is late are accrued without anyone looking first. Switch it on?":
    "من الآن فصاعدًا تُستحق التكاليف الشهرية حتى {amount} التي تأخرت فاتورتها دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "When a bill or expense dated in the accrued month comes in later, the rule takes the accrual back within a few minutes.": "عندما تصل لاحقًا فاتورة أو مصروف بتاريخ في الشهر المستحق، تسترجع القاعدة الاستحقاق خلال دقائق.",
  "Accruals by the rule": "الاستحقاقات التي رحّلتها القاعدة",
  "Posted on the month's last day, and reversed on the first of the next month. A bill or expense that comes in dated in this month takes its accrual back.":
    "رُحّلت في آخر يوم من الشهر وتنعكس في أول الشهر التالي. والفاتورة أو المصروف الذي يصل بتاريخ في هذا الشهر يسترجع استحقاقه.",
  "Accrued": "المستحق",
  "Real": "الفعلي",
  "Difference": "الفرق",
  "Its bill isn't in yet": "لم تصل فاتورتها بعد",
  "Came in: {number}, {date}": "وصلت: {number}، {date}",
  "Next one: {number}, {date}": "التالية: {number}، {date}",
  "Taken back by the rule on {date}, as {number} came in": "استرجعته القاعدة في {date} لوصول {number}",
  "Taken back by {name} on {date}": "استرجعه {name} في {date}",
  "Its entry was deleted": "حُذف قيده",
  "The cost is in the month twice: its bill is in and the accrual still stands. The rule takes it back within a few minutes if the month isn't locked.":
    "التكلفة في الشهر مرتين: وصلت فاتورتها والاستحقاق ما زال قائمًا. تسترجعه القاعدة خلال دقائق إن لم يكن الشهر مقفلًا.",
  "Take back": "استرجاع",
  "Take back the accrual of {amount} for {name}? The month then has no cost for it until its bill comes in. The rule doesn't accrue it again for this month.":
    "هل تريد استرجاع استحقاق {amount} لـ {name}؟ لن تكون في الشهر تكلفة له حتى تصل فاتورته، ولن تستحقه القاعدة مرة أخرى لهذا الشهر.",
  "The accrual is taken back": "استُرجع الاستحقاق",
  "It could not be taken back": "تعذّر الاسترجاع",
  "Would post": "كانت ستُرحَّل",
  "Posted": "رُحّلت",
  "Days to wait after the month ends": "أيام الانتظار بعد نهاية الشهر",
  "Most a month may differ from the usual (%)": "أقصى فرق لأي شهر عن المعتاد (%)",
  "Account credited": "الحساب الدائن",
  "Choose an account": "اختر حسابًا",
  "Came in {n} of the 6 months before": "جاءت في {n} من الأشهر الستة السابقة",
  // The reasons the service gives
  "The month is locked": "الشهر مقفل",
  "Its expense account isn't known": "حساب مصروفها غير معروف",
  "It doesn't come every month": "لا تأتي كل شهر",
  "Its amount differs too much from month to month": "يختلف مبلغها كثيرًا من شهر إلى شهر",
  "There is a bill of this vendor in the month": "توجد فاتورة لهذا المورد في الشهر",
  "There is an expense on the same account in the month": "يوجد مصروف على الحساب نفسه في الشهر",
  "A journal entry of the month may hold it already": "قد يحملها قيد يومية في الشهر بالفعل",
  "Above the rule's largest accrual": "أكبر من الحد الأقصى للقاعدة",
  "Its bill or expense came in meanwhile": "وصلت فاتورتها أو مصروفها في هذه الأثناء",
  "The vendor isn't active any more": "لم يعد المورد نشطًا",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Month-end accruals",
  intro: "A cost that comes every month at about the same amount (rent, phone, a service) and has no bill or expense a few days after the month ends is posted as an accrual on the month's last day. It reverses itself on the first of the next month.",
  modes: {
    OFF: "Every accrual is posted by a person.",
    TRY: "Nothing is posted. The list shows which accruals the rule would have posted.",
    ON: "Accruals are posted without anyone looking at them first.",
  },
  max: "Largest accrual ({currency})",
  perDay: "Most accruals a day",
  always: "Always left to a person: a cost missing in more than one of the last six months, or in the last one; amounts that differ more than you allow; anything a bill, an expense or a journal entry of the month may already hold; a vendor who isn't active; and a locked month. Goods received and not billed are never accrued: their cost is in the books already.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. The rule looks at a month some days after it ends, starting with the month it was switched on in.",
  outcomes: { WOULD: "Would post", DONE: "Posted" },
  confirm: "From now on, monthly costs of up to {amount} whose bill is late are accrued without anyone looking first. Switch it on?",
};

const takenBack = (r: Run) => {
  if (!r.takenBackAt) return null;
  if (!r.takenBackBy) return td("Its entry was deleted");
  return r.takenBackBy === RULE_USER ? td("Taken back by the rule on {date}, as {number} came in", { date: formatDateTime(r.takenBackAt), number: r.takenBackFor ?? "" })
    : td("Taken back by {name} on {date}", { name: r.takenBackBy, date: formatDateTime(r.takenBackAt) });
};

export const monthEndAccrualsLabel = () => td("Month-end accruals");

export default function MonthEndAccruals({ open, canChange, onClose, onOpenEntry }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenEntry: (id: number) => void;
}) {
  const [own, setOwn] = useState({ waitDays: "3", tolerancePercent: "10", accountId: "" });
  const [accounts, setAccounts] = useState<Settings["accounts"]>([]);
  const onSettings = useCallback((s: Settings) => {
    // The account named for accrued expenses is filled in until one is chosen
    setOwn({ waitDays: String(s.waitDays), tolerancePercent: String(s.tolerancePercent), accountId: String(s.accountId ?? s.suggestedAccountId ?? "") });
    setAccounts(s.accounts ?? []);
  }, []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ waitDays: Number(own.waitDays), tolerancePercent: Number(own.tolerancePercent), accountId: own.accountId ? Number(own.accountId) : null })}
      extra={(editable) => (
        <div className="min-w-0 flex-1 space-y-2">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-slate-600">{td("Days to wait after the month ends")}
              <input type="number" min={1} max={15} className={PATH_INPUT} value={own.waitDays} disabled={!editable} onChange={(e) => setOwn({ ...own, waitDays: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("Most a month may differ from the usual (%)")}
              <input type="number" min={0} max={25} step="any" className={PATH_INPUT} value={own.tolerancePercent} disabled={!editable} onChange={(e) => setOwn({ ...own, tolerancePercent: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("Account credited")}
              <select className={PATH_INPUT} value={own.accountId} disabled={!editable} onChange={(e) => setOwn({ ...own, accountId: e.target.value })}>
                <option value="">{td("Choose an account")}</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          </div>
          <p className="text-xs text-slate-500">{td("When a bill or expense dated in the accrued month comes in later, the rule takes the accrual back within a few minutes.")}</p>
        </div>
      )}
      describe={(r) => ({ source: r.month, document: r.entryId ? r.entryNumber : null, notes: [r.months != null && td("Came in {n} of the 6 months before", { n: r.months }), takenBack(r)] })}
      onOpenDocument={(r) => r.entryId && onOpenEntry(r.entryId)}
    />
  );
}

/** What the rule posted for a month, with the real bill beside it. version: changes when the month is checked again. */
export function PostedAccruals({ month, version, canTakeBack, onTakenBack, onOpenEntry }: {
  month: string; version: number; canTakeBack: boolean; onTakenBack: () => void; onOpenEntry: (id: number) => void;
}) {
  const [rows, setRows] = useState<Posted[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    axios.get<Posted[]>(`${API}/posted`, { params: { month } }).then((r) => { if (current) setRows(Array.isArray(r.data) ? r.data : []); })
      .catch(() => { if (current) setRows([]); });
    return () => { current = false; };
  }, [month, version]);

  const takeBack = async ({ run }: Posted) => {
    const amount = money(run.amount ?? 0, run.currency ?? null);
    if (!await askConfirm(td("Take back the accrual of {amount} for {name}? The month then has no cost for it until its bill comes in. The rule doesn't accrue it again for this month.", { amount, name: run.customerName ?? "" }))) return;
    setBusy(true);
    try {
      await axios.post(`${API}/runs/${run.id}/take-back`, {});
      ToasterService.success(td("The accrual is taken back"));
      onTakenBack();
    } catch (err) {
      ToasterService.error(td("It could not be taken back"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  if (rows.length === 0) return null;
  return (
    <div className={`${CARD} p-4`} data-month-end-accruals>
      <h3 className={CARD_TITLE}>{td("Accruals by the rule")}</h3>
      <p className="text-xs text-slate-500 dark:text-gray-400">{td("Posted on the month's last day, and reversed on the first of the next month. A bill or expense that comes in dated in this month takes its accrual back.")}</p>
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
        {rows.map((row) => {
          const { run, real } = row;
          const back = takenBack(run) ?? (row.deleted ? td("Its entry was deleted") : null);
          const amounts: [string, number | null][] = [["Accrued", run.amount ?? 0], ["Real", real ? real.amount : null], ["Difference", real ? real.amount - (run.amount ?? 0) : null]];
          return (
            <li key={run.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div className="min-w-[220px] flex-1 text-xs text-slate-600 dark:text-gray-300">
                <div className="text-sm font-semibold text-slate-800 dark:text-white">
                  {run.customerName}
                  {run.entryId && !row.deleted && (
                    <> · <button type="button" className="text-xs font-medium text-cyan-700 hover:underline" onClick={() => onOpenEntry(run.entryId!)}>{run.entryNumber}</button></>
                  )}
                </div>
                {[run.months != null && td("Came in {n} of the 6 months before", { n: run.months }),
                  real ? td(real.inMonth ? "Came in: {number}, {date}" : "Next one: {number}, {date}", { number: real.number, date: dateLabel(real.date) }) : td("Its bill isn't in yet")].filter(Boolean).join(" · ")}
                {back && <span className="block font-medium text-slate-500">{back}</span>}
                {row.twice && <span role="alert" className="block font-medium text-amber-700">{td("The cost is in the month twice: its bill is in and the accrual still stands. The rule takes it back within a few minutes if the month isn't locked.")}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {amounts.map(([label, amount]) => (
                  <div key={label} className="text-end">
                    <div className="text-[11px] text-slate-500">{td(label)}</div>
                    <div className={`text-sm font-semibold ${label === "Accrued" && back ? "text-slate-400 line-through" : "text-slate-800 dark:text-white"}`}>{amount == null ? "—" : money(amount, run.currency ?? null)}</div>
                  </div>
                ))}
                {canTakeBack && !back && (
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void takeBack(row)}><Undo2 className="h-4 w-4" /> {td("Take back")}</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
