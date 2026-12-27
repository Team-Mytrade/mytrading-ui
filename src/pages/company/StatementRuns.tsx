// FIN-4 step 2 (backlog 9.1.6): monthly statements of account to customers who owe, and sending them now.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { FileText, Save, Send } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

const API = "/v1/api/invoice/statement-runs";
interface Settings { enabled: boolean; dayOfMonth: number; lastRunMonth: string | null }
interface Run { id: number; runAt: string; trigger: "AUTO" | "MANUAL"; runBy: string | null; customers: number; sent: number; skipped: number; failed: number; problems: string | null }

const INPUT = "w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 disabled:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

// This card's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Monthly statements": "كشوف الحساب الشهرية",
  "A statement of account (open invoices, what is overdue and the total) is emailed to every customer who owes you, on the chosen day each month, in the morning. The email uses the Statement of account template below.":
    "يُرسل كشف حساب (الفواتير المفتوحة والمتأخر والإجمالي) بالبريد إلى كل عميل عليه مستحقات لك، في اليوم المختار من كل شهر صباحًا. ويستخدم البريد قالب «كشف الحساب» أدناه.",
  "Send monthly statements": "إرسال كشوف الحساب الشهرية",
  "Day of the month": "يوم من الشهر",
  "Last sent for {month}": "آخر إرسال عن {month}",
  "Save": "حفظ",
  "Send statements now": "إرسال الكشوف الآن",
  "Send a statement now to every customer who owes you?": "إرسال كشف حساب الآن إلى كل عميل عليه مستحقات لك؟",
  "Statements: {sent} sent, {skipped} without email, {failed} failed.": "الكشوف: أُرسل {sent}، و{skipped} بلا بريد، وفشل {failed}.",
  "Recent runs": "آخر عمليات الإرسال",
  "Automatic": "تلقائي",
  "By hand": "يدوي",
  "{sent} of {customers} sent": "أُرسل {sent} من {customers}",
  "Monthly statements saved.": "حُفظت كشوف الحساب الشهرية.",
  "Statements could not be sent": "تعذّر إرسال الكشوف",
  "The settings could not be saved": "تعذّر حفظ الإعدادات",
};
const ts = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

export default function StatementRuns({ editable }: { editable: boolean }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Settings>({ enabled: false, dayOfMonth: 1, lastRunMonth: null });
  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);

  const loadRuns = useCallback(() => {
    axios.get<Run[]>(API).then((r) => setRuns(Array.isArray(r.data) ? r.data : [])).catch(() => setRuns([]));
  }, []);

  useEffect(() => {
    axios.get<Settings>(`${API}/settings`).then((r) => { setSaved(r.data); setForm(r.data); }).catch(() => setSaved(null));
    loadRuns();
  }, [loadRuns]);

  const dirty = saved !== null && (saved.enabled !== form.enabled || saved.dayOfMonth !== form.dayOfMonth);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(`${API}/settings`, { enabled: form.enabled, dayOfMonth: form.dayOfMonth });
      setSaved(data);
      setForm(data);
      ToasterService.success(ts("Monthly statements saved."));
    } catch (err) {
      ToasterService.error(ts("The settings could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const sendNow = async () => {
    if (!await askConfirm(ts("Send a statement now to every customer who owes you?"))) return;
    setBusy(true);
    try {
      const { data } = await axios.post<Run>(API, {});
      ToasterService.success(ts("Statements: {sent} sent, {skipped} without email, {failed} failed.", { sent: data.sent, skipped: data.skipped, failed: data.failed }),
        data.problems ?? undefined);
      loadRuns();
    } catch (err) {
      ToasterService.error(ts("Statements could not be sent"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${CARD} mt-4 p-5`}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><FileText className="h-4 w-4" /> {ts("Monthly statements")}</h2>
      <p className="mb-3 mt-1 text-xs text-slate-600 dark:text-gray-300">
        {ts("A statement of account (open invoices, what is overdue and the total) is emailed to every customer who owes you, on the chosen day each month, in the morning. The email uses the Statement of account template below.")}
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" checked={form.enabled} disabled={!editable} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
          {ts("Send monthly statements")}
        </label>
        <label className="block text-xs text-slate-600 dark:text-gray-300">
          {ts("Day of the month")}
          <input type="number" min={1} max={28} className={`${INPUT} block`} value={form.dayOfMonth} disabled={!editable || !form.enabled}
            onChange={(e) => setForm({ ...form, dayOfMonth: Math.max(1, Math.min(28, Math.round(Number(e.target.value) || 1))) })} />
        </label>
        {form.lastRunMonth && <span className="pb-2 text-xs text-slate-500">{ts("Last sent for {month}", { month: form.lastRunMonth })}</span>}
        {editable && (
          <div className="ms-auto flex gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void sendNow()}>
              <Send className="h-4 w-4" /> {ts("Send statements now")}
            </button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !dirty} onClick={() => void save()}>
              <Save className="h-4 w-4" /> {ts("Save")}
            </button>
          </div>
        )}
      </div>
      {runs.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{ts("Recent runs")}</h3>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-gray-800">
            {runs.slice(0, 6).map((r) => (
              <li key={r.id} className="py-1.5">
                <span className="text-slate-700 dark:text-gray-200">{formatDateTime(r.runAt)}</span>
                <span className="ms-2 text-xs text-slate-500">{ts(r.trigger === "AUTO" ? "Automatic" : "By hand")}{r.runBy && r.trigger === "MANUAL" ? ` · ${r.runBy}` : ""}</span>
                <span className="ms-2 font-medium">{ts("{sent} of {customers} sent", { sent: r.sent, customers: r.customers })}</span>
                {r.problems && <span className="block text-xs text-amber-700 dark:text-amber-400">{r.problems}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
