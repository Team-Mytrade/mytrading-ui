// REP-13 (backlog 9.1.22): alerts naming what is eating the profit, with the company's own limits.
import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router";
import { Save, Search, TrendingDown } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";

const API = "/v1/api/invoice/profit-alerts";
type Audience = "ADMINS" | "FINANCE";
type Cause = "MARGIN" | "RETURNS" | "TILL" | "LANDED_COST" | "WRITE_OFFS" | "FAILED_DELIVERIES" | "EXPENSES" | "OVERTIME" | "FINES";
interface Rule { cause: Cause; watched: boolean; threshold: number; percent: boolean; alerted: boolean }
interface Settings { enabled: boolean; audience: Audience[]; minAmount: number; checkedOn: string | null; rules: Rule[] }
interface Finding { cause: Cause; item: string; title: string; message: string; link: string }
interface Check { from: string; to: string; currency: string; findings: Finding[]; unreadable: Cause[] }
// Limits as typed, so a field can be emptied while typing
interface Form { enabled: boolean; audience: Audience[]; minAmount: string; rules: Partial<Record<Cause, { watched: boolean; threshold: string }>> }

const AUDIENCES: { id: Audience; label: string }[] = [{ id: "ADMINS", label: "Company admins" }, { id: "FINANCE", label: "Finance managers" }];

const CAUSES: Record<Cause, { label: string; hint: string }> = {
  MARGIN: { label: "Gross margin below", hint: "Of the last 7 days' sales with a known cost." },
  RETURNS: { label: "Sales returns above", hint: "Of what was invoiced in the last 7 days." },
  TILL: { label: "Till cash differences above", hint: "Over and short together, in the last 7 days." },
  LANDED_COST: { label: "Landed cost up by", hint: "For the goods received in 4 weeks, against the 12 weeks before." },
  WRITE_OFFS: { label: "Stock written off above", hint: "Adjustments and write-offs of the last 7 days, less stock found." },
  FAILED_DELIVERIES: { label: "Failed deliveries above", hint: "Of the last 7 days' deliveries, three failed or more." },
  EXPENSES: { label: "An expense category up by", hint: "The last month against an average month of the three before, without one-off items." },
  OVERTIME: { label: "Overtime pay up by", hint: "The last approved payroll month against the three before; or over a department's overtime budget." },
  FINES: { label: "Fines and penalties of", hint: "Booked in the last 7 days; each day with a fine is told by itself." },
};

// This card's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Profit alerts": "تنبيهات الربح",
  "Once a day, from 6:00 company time, the causes ticked are checked against your limits, so you hear what is eating the profit the week it starts. Each is told once, on the alert channels above that carry System alerts, and closes by itself when it is back within its limit.":
    "مرة يوميًا، ابتداءً من 6:00 بتوقيت الشركة، تُفحص الأسباب المحددة مقابل حدودك، لتعرف ما يأكل الربح في أسبوع بدايته. ويُبلَّغ عن كل منها مرة واحدة عبر قنوات التنبيه أعلاه التي تحمل تنبيهات «النظام»، ويُغلق تلقائيًا حين يعود ضمن حدّه.",
  "Send profit alerts": "إرسال تنبيهات الربح",
  "To": "إلى",
  "Company admins": "مسؤولو الشركة",
  "Finance managers": "مديرو المالية",
  "Gross margin below": "هامش إجمالي أقل من",
  "Of the last 7 days' sales with a known cost.": "من مبيعات آخر 7 أيام المعروفة التكلفة.",
  "Sales returns above": "مرتجعات المبيعات فوق",
  "Of what was invoiced in the last 7 days.": "من المفوتر في آخر 7 أيام.",
  "Till cash differences above": "فروقات نقد الصندوق فوق",
  "Over and short together, in the last 7 days.": "الزيادة والعجز معًا، في آخر 7 أيام.",
  "Landed cost up by": "ارتفاع تكلفة الوصول بنسبة",
  "For the goods received in 4 weeks, against the 12 weeks before.": "للبضاعة المستلمة في 4 أسابيع، مقارنةً بالأسابيع الاثني عشر قبلها.",
  "Stock written off above": "المخزون المشطوب فوق",
  "Adjustments and write-offs of the last 7 days, less stock found.": "تسويات وشطب آخر 7 أيام، مطروحًا منها المخزون الذي عُثر عليه.",
  "Failed deliveries above": "التوصيلات المتعثرة فوق",
  "Of the last 7 days' deliveries, three failed or more.": "من توصيلات آخر 7 أيام، إذا تعثرت ثلاث أو أكثر.",
  "An expense category up by": "ارتفاع فئة مصروفات بنسبة",
  "The last month against an average month of the three before, without one-off items.": "آخر شهر مقارنةً بمتوسط الأشهر الثلاثة قبله، دون البنود غير المتكررة.",
  "Overtime pay up by": "ارتفاع أجر العمل الإضافي بنسبة",
  "The last approved payroll month against the three before; or over a department's overtime budget.": "آخر شهر رواتب معتمد مقارنةً بالثلاثة قبله؛ أو تجاوز ميزانية العمل الإضافي لقسم.",
  "Fines and penalties of": "غرامات وجزاءات بقيمة",
  "Booked in the last 7 days; each day with a fine is told by itself.": "المقيّدة في آخر 7 أيام؛ ويُبلَّغ عن كل يوم فيه غرامة على حدة.",
  "or more": "أو أكثر",
  "Alerted": "مُنبَّه عنه",
  "Ignore rises smaller than": "تجاهل الارتفاعات الأصغر من",
  "For landed cost, expenses and overtime, in the company's currency.": "لتكلفة الوصول والمصروفات والعمل الإضافي، بعملة الشركة.",
  "Last checked on {day}": "آخر فحص في {day}",
  "Check now": "افحص الآن",
  "Uses the saved limits and alerts nobody.": "يستخدم الحدود المحفوظة ولا ينبّه أحدًا.",
  "Save": "حفظ",
  "Profit alerts saved.": "حُفظت تنبيهات الربح.",
  "The settings could not be saved": "تعذّر حفظ الإعدادات",
  "The check could not be made": "تعذّر إجراء الفحص",
  "Nothing is past its limit.": "لا شيء تجاوز حدّه.",
  "Could not be read now: {list}": "تعذّرت قراءته الآن: {list}",
  "Open": "فتح",
  "Enter a limit of zero or more.": "أدخل حدًّا صفرًا أو أكثر.",
};
const tp = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const toForm = (s: Settings): Form => ({
  enabled: s.enabled, audience: s.audience, minAmount: String(s.minAmount),
  rules: Object.fromEntries(s.rules.map((r) => [r.cause, { watched: r.watched, threshold: String(r.threshold) }])),
});
const valid = (value: string) => value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
const NUMBER = "w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-end text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white";

export default function ProfitAlerts({ editable }: { editable: boolean }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);

  // Refused (it needs finance approval rights) or an older server: no card
  useEffect(() => {
    axios.get<Settings>(`${API}/settings`).then((r) => {
      if (!Array.isArray(r.data?.rules)) return;
      setSaved(r.data);
      setForm(toForm(r.data));
    }).catch(() => setSaved(null));
  }, []);

  if (!saved || !form) return null;

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(saved));
  const ok = valid(form.minAmount) && saved.rules.every((r) => valid(form.rules[r.cause]?.threshold ?? ""));
  const locked = !editable || !form.enabled;
  const change = (cause: Cause, part: Partial<{ watched: boolean; threshold: string }>) =>
    setForm({ ...form, rules: { ...form.rules, [cause]: { ...form.rules[cause]!, ...part } } });

  const save = async () => {
    if (!ok) {
      ToasterService.error(tp("Enter a limit of zero or more."));
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(`${API}/settings`, {
        enabled: form.enabled, audience: form.audience, minAmount: Number(form.minAmount),
        rules: saved.rules.map((r) => ({ cause: r.cause, watched: form.rules[r.cause]!.watched, threshold: Number(form.rules[r.cause]!.threshold) })),
      });
      setSaved(data);
      setForm(toForm(data));
      ToasterService.success(tp("Profit alerts saved."));
    } catch (err) {
      ToasterService.error(tp("The settings could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      setCheck((await axios.get<Check>(`${API}/check`)).data);
    } catch (err) {
      ToasterService.error(tp("The check could not be made"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${CARD} mt-4 p-5`}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><TrendingDown className="h-4 w-4" /> {tp("Profit alerts")}</h2>
      <p className="mb-3 mt-1 text-xs text-slate-600 dark:text-gray-300">
        {tp("Once a day, from 6:00 company time, the causes ticked are checked against your limits, so you hear what is eating the profit the week it starts. Each is told once, on the alert channels above that carry System alerts, and closes by itself when it is back within its limit.")}
      </p>
      <div className="flex flex-wrap items-center gap-4 text-sm text-slate-700 dark:text-gray-200">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={form.enabled} disabled={!editable} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
          {tp("Send profit alerts")}
        </label>
        <span>{tp("To")}:</span>
        {AUDIENCES.map((a) => (
          <label key={a.id} className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={form.audience.includes(a.id)} disabled={locked}
              onChange={(e) => setForm({ ...form, audience: AUDIENCES.map((x) => x.id).filter((id) => (id === a.id ? e.target.checked : form.audience.includes(id))) })} />
            {tp(a.label)}
          </label>
        ))}
      </div>

      <div className="mt-3 grid gap-x-6 gap-y-2 lg:grid-cols-2">
        {saved.rules.filter((r) => CAUSES[r.cause]).map((r) => {
          const f = form.rules[r.cause]!;
          return (
            <div key={r.cause} className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-2.5 dark:border-gray-800">
              <label className="flex items-start gap-2 text-sm text-slate-800 dark:text-gray-100">
                <input type="checkbox" className="mt-0.5" checked={f.watched} disabled={locked} onChange={(e) => change(r.cause, { watched: e.target.checked })} />
                <span>
                  {tp(CAUSES[r.cause].label)}
                  {r.alerted && <span className="ms-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{tp("Alerted")}</span>}
                  <span className="block text-[11px] text-slate-500 dark:text-gray-400">{tp(CAUSES[r.cause].hint)}</span>
                </span>
              </label>
              <span className="flex shrink-0 items-center gap-1 text-sm text-slate-600 dark:text-gray-300">
                <input type="number" min={0} step="any" className={NUMBER} aria-label={tp(CAUSES[r.cause].label)} value={f.threshold}
                  disabled={locked || !f.watched} onChange={(e) => change(r.cause, { threshold: e.target.value })} />
                {r.percent && "%"}
                {r.cause === "FINES" && tp("or more")}
              </span>
            </div>
          );
        })}
      </div>

      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
        {tp("Ignore rises smaller than")}
        <input type="number" min={0} step="any" className={NUMBER} value={form.minAmount} disabled={locked}
          onChange={(e) => setForm({ ...form, minAmount: e.target.value })} />
        <span className="text-[11px] text-slate-500 dark:text-gray-400">{tp("For landed cost, expenses and overtime, in the company's currency.")}</span>
      </label>
      {saved.checkedOn && <p className="mt-1 text-xs text-slate-500">{tp("Last checked on {day}", { day: saved.checkedOn })}</p>}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <span className="text-[11px] text-slate-500 dark:text-gray-400">{tp("Uses the saved limits and alerts nobody.")}</span>
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void run()}><Search className="h-4 w-4" /> {tp("Check now")}</button>
        {editable && (
          <button type="button" className={PRIMARY_BUTTON} disabled={busy || !dirty} onClick={() => void save()}>
            <Save className="h-4 w-4" /> {tp("Save")}
          </button>
        )}
      </div>

      {check && (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm dark:border-gray-800 dark:bg-[#1d1d1d]">
          {check.findings.length === 0 && <p className="text-slate-700 dark:text-gray-200">{tp("Nothing is past its limit.")}</p>}
          {check.findings.map((f) => (
            <div key={`${f.cause}:${f.item}`}>
              <p className="font-semibold">{f.title} <Link to={f.link} className="ms-2 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-300">{tp("Open")}</Link></p>
              <p className="text-slate-700 dark:text-gray-200">{f.message}</p>
            </div>
          ))}
          {check.unreadable.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {tp("Could not be read now: {list}", { list: check.unreadable.map((c) => tp(CAUSES[c]?.label ?? c)).join(language() === "ar" ? "، " : ", ") })}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
