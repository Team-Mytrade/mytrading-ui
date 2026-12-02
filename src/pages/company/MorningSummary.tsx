// REP-2 (backlog 9.1.7): the morning summary of yesterday's figures to the people the company chooses.
import { useEffect, useState } from "react";
import axios from "axios";
import { Save, Send, Sunrise } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";

const API = "/v1/api/invoice/morning-summary";
type Audience = "ADMINS" | "FINANCE" | "SALES";
type Profit = "NONE" | "GROSS" | "NET";
interface Settings { enabled: boolean; sendHour: number; audience: Audience[]; lastSentOn: string | null; profit?: Profit }
interface Summary { title: string; message: string }

const AUDIENCES: { id: Audience; label: string }[] = [
  { id: "ADMINS", label: "Company admins" }, { id: "FINANCE", label: "Finance managers" }, { id: "SALES", label: "Sales managers" },
];

// This card's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Morning summary": "الملخص الصباحي",
  "Each morning, at the hour chosen, the people chosen get yesterday's sales and money received, cash and bank, what customers owe overdue and the bills due within a week, in the company's currency. It goes on the alert channels above that carry System alerts (the bell, email, SMS, WhatsApp, Slack, Teams).":
    "كل صباح، في الساعة المختارة، يتلقى الأشخاص المختارون مبيعات الأمس والمبالغ المستلمة، والنقد والبنك، والمتأخر على العملاء، والفواتير المستحقة خلال أسبوع، بعملة الشركة. ويُرسل عبر قنوات التنبيه أعلاه التي تحمل تنبيهات «النظام» (الجرس والبريد والرسائل النصية وواتساب وSlack وTeams).",
  "Profit in it": "الربح فيه",
  "No profit": "بلا ربح",
  "Gross profit": "إجمالي الربح",
  "Gross and net profit": "إجمالي الربح وصافيه",
  "With the profit chosen: gross profit and margin of yesterday, the last seven days and the month so far, against the same days before; the net profit of the month is an estimate with rent, salaries and other monthly costs spread by day.":
    "ومع الربح المختار: إجمالي الربح والهامش لأمس ولآخر سبعة أيام وللشهر حتى الآن، مقارنةً بالأيام نفسها قبلها؛ أما صافي ربح الشهر فتقدير توزَّع فيه الإيجارات والرواتب والتكاليف الشهرية الأخرى على الأيام.",
  "Sales managers get the net profit too.": "سيتلقى مديرو المبيعات صافي الربح أيضًا.",
  "Send the morning summary": "إرسال الملخص الصباحي",
  "At": "الساعة",
  "To": "إلى",
  "Company admins": "مسؤولو الشركة",
  "Finance managers": "مديرو المالية",
  "Sales managers": "مديرو المبيعات",
  "Save": "حفظ",
  "Show today's": "عرض ملخص اليوم",
  "Send now": "إرسال الآن",
  "Morning summary saved.": "حُفظ الملخص الصباحي.",
  "Morning summary sent.": "أُرسل الملخص الصباحي.",
  "The summary could not be made": "تعذّر إعداد الملخص",
  "The settings could not be saved": "تعذّر حفظ الإعدادات",
  "Last sent on {day}": "آخر إرسال في {day}",
};
const tm = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const HOURS = [5, 6, 7, 8, 9, 10, 11];
// REP-9: how much of the profit the summary tells
const PROFITS: { id: Profit; label: string }[] = [
  { id: "NONE", label: "No profit" }, { id: "GROSS", label: "Gross profit" }, { id: "NET", label: "Gross and net profit" },
];

export default function MorningSummary({ editable }: { editable: boolean }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Settings>({ enabled: false, sendHour: 8, audience: ["ADMINS"], lastSentOn: null });
  const [shown, setShown] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get<Settings>(`${API}/settings`).then((r) => { setSaved(r.data); setForm(r.data); }).catch(() => setSaved(null));
  }, []);

  const dirty = saved !== null && (saved.enabled !== form.enabled || saved.sendHour !== form.sendHour
    || [...saved.audience].sort().join() !== [...form.audience].sort().join() || saved.profit !== form.profit);
  const toggle = (id: Audience, on: boolean) =>
    setForm((f) => ({ ...f, audience: on ? [...f.audience.filter((a) => a !== id), id] : f.audience.filter((a) => a !== id) }));

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(`${API}/settings`, { enabled: form.enabled, sendHour: form.sendHour, audience: form.audience, profit: form.profit });
      setSaved(data);
      setForm(data);
      ToasterService.success(tm("Morning summary saved."));
    } catch (err) {
      ToasterService.error(tm("The settings could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const run = async (send: boolean) => {
    setBusy(true);
    try {
      const { data } = send ? await axios.post<Summary>(`${API}/send`) : await axios.get<Summary>(`${API}/preview`);
      setShown(data);
      if (send) ToasterService.success(tm("Morning summary sent."));
    } catch (err) {
      ToasterService.error(tm("The summary could not be made"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${CARD} mt-4 p-5`}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><Sunrise className="h-4 w-4" /> {tm("Morning summary")}</h2>
      <p className="mb-3 mt-1 text-xs text-slate-600 dark:text-gray-300">
        {tm("Each morning, at the hour chosen, the people chosen get yesterday's sales and money received, cash and bank, what customers owe overdue and the bills due within a week, in the company's currency. It goes on the alert channels above that carry System alerts (the bell, email, SMS, WhatsApp, Slack, Teams).")}
      </p>
      <div className="flex flex-wrap items-center gap-4 text-sm text-slate-700 dark:text-gray-200">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={form.enabled} disabled={!editable} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
          {tm("Send the morning summary")}
        </label>
        <label className="inline-flex items-center gap-2">
          {tm("At")}
          <select className="rounded-lg border border-slate-200 bg-white py-1 pe-8 ps-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white"
            value={form.sendHour} disabled={!editable || !form.enabled} onChange={(e) => setForm({ ...form, sendHour: Number(e.target.value) })}>
            {HOURS.map((h) => <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>)}
          </select>
        </label>
        <span>{tm("To")}:</span>
        {AUDIENCES.map((a) => (
          <label key={a.id} className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={form.audience.includes(a.id)} disabled={!editable || !form.enabled} onChange={(e) => toggle(a.id, e.target.checked)} />
            {tm(a.label)}
          </label>
        ))}
      </div>
      {/* A server without REP-9 doesn't send a profit: nothing to choose then */}
      {saved?.profit && (
        <div className="mt-3">
          <label className="inline-flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
            {tm("Profit in it")}
            <select className="rounded-lg border border-slate-200 bg-white py-1 pe-8 ps-2 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white"
              value={form.profit} disabled={!editable || !form.enabled} onChange={(e) => setForm({ ...form, profit: e.target.value as Profit })}>
              {PROFITS.map((p) => <option key={p.id} value={p.id}>{tm(p.label)}</option>)}
            </select>
          </label>
          <p className="mt-1 text-xs text-slate-600 dark:text-gray-300">
            {tm("With the profit chosen: gross profit and margin of yesterday, the last seven days and the month so far, against the same days before; the net profit of the month is an estimate with rent, salaries and other monthly costs spread by day.")}
          </p>
          {form.enabled && form.profit === "NET" && form.audience.includes("SALES") && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{tm("Sales managers get the net profit too.")}</p>
          )}
        </div>
      )}
      {saved?.lastSentOn && <p className="mt-1 text-xs text-slate-500">{tm("Last sent on {day}", { day: saved.lastSentOn })}</p>}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void run(false)}>{tm("Show today's")}</button>
        {editable && (
          <>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy || !saved?.enabled || dirty} onClick={() => void run(true)}>
              <Send className="h-4 w-4" /> {tm("Send now")}
            </button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !dirty} onClick={() => void save()}>
              <Save className="h-4 w-4" /> {tm("Save")}
            </button>
          </>
        )}
      </div>
      {shown && (
        <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm dark:border-gray-800 dark:bg-[#1d1d1d]">
          <p className="mb-1 font-semibold">{shown.title}</p>
          <p className="whitespace-pre-line text-slate-700 dark:text-gray-200">{shown.message}</p>
        </div>
      )}
    </section>
  );
}
