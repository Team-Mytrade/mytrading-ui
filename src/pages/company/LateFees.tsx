// FIN-4 step 3 (backlog 9.1.6): late payment fees on overdue invoices, charged once a month as fee invoices.
import { useEffect, useState } from "react";
import axios from "axios";
import { Percent, Save, Zap } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatMoney } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

const API = "/v1/api/invoice/late-fees";
type Mode = "PERCENT" | "FIXED";
interface Settings {
  enabled: boolean; mode: Mode; percentPerMonth: number | null; fixedAmount: number | null; minimumFee: number | null;
  graceDays: number; dayOfMonth: number; autoIssue: boolean; lastRunMonth: string | null;
}
interface Charge { invoiceId: number; invoiceNumber: string; customerName: string | null; currencyCode: string; overdue: number; daysOverdue: number; fee: number }
interface RunResult { month: string; charges: Charge[]; feeInvoices: string[]; issued: boolean }
type Form = { enabled: boolean; mode: Mode; percent: string; fixed: string; minimum: string; grace: string; day: string; autoIssue: boolean };

const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 disabled:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

// This card's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Late payment fees": "رسوم التأخر في السداد",
  "Once a month, on the chosen day, each invoice overdue by more than the grace days is charged a fee: a percent of what is still owed, or a fixed amount. One customer's fees in one currency become one fee invoice, posted to Other income and never charged a fee itself. Drafts wait for you to check, issue or delete (waive) them unless they are issued automatically; cancel an issued one to waive it.":
    "مرة في الشهر، في اليوم المختار، تُفرض رسوم على كل فاتورة متأخرة أكثر من أيام السماح: نسبة مما لا يزال مستحقًا، أو مبلغ ثابت. وتصبح رسوم العميل الواحد بعملة واحدة فاتورة رسوم واحدة، تُرحَّل إلى «إيرادات أخرى» ولا تُفرض عليها رسوم. وتنتظر المسودات أن تراجعها وتصدرها أو تحذفها (إعفاء) ما لم تُصدر تلقائيًا؛ وألغِ الصادرة للإعفاء منها.",
  "Charge late payment fees": "فرض رسوم التأخر في السداد",
  "Fee": "الرسوم",
  "% of the overdue amount a month": "% من المبلغ المتأخر شهريًا",
  "Fixed amount per invoice a month": "مبلغ ثابت لكل فاتورة شهريًا",
  "Percent a month": "النسبة شهريًا",
  "Amount": "المبلغ",
  "Smallest fee": "أصغر رسوم",
  "Grace days": "أيام السماح",
  "Day of the month": "يوم من الشهر",
  "Issue fee invoices automatically": "إصدار فواتير الرسوم تلقائيًا",
  "Save": "حفظ",
  "Preview this month": "معاينة هذا الشهر",
  "Charge now": "فرض الرسوم الآن",
  "Charge this month's late fees now?": "فرض رسوم تأخر هذا الشهر الآن؟",
  "No invoice is due a fee this month.": "لا توجد فاتورة مستحقة للرسوم هذا الشهر.",
  "{count} fee(s) this month:": "{count} رسوم هذا الشهر:",
  "{days} days overdue": "متأخرة {days} يومًا",
  "Fee invoices made: {list}": "فواتير الرسوم المنشأة: {list}",
  "Late fee settings saved.": "حُفظت إعدادات رسوم التأخر.",
  "The settings could not be saved": "تعذّر حفظ الإعدادات",
  "Late fees could not be charged": "تعذّر فرض رسوم التأخر",
  "Last charged for {month}": "آخر فرض عن {month}",
};
const tl = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const toForm = (s: Settings): Form => ({
  enabled: s.enabled, mode: s.mode ?? "PERCENT", percent: s.percentPerMonth == null ? "" : String(s.percentPerMonth),
  fixed: s.fixedAmount == null ? "" : String(s.fixedAmount), minimum: s.minimumFee == null ? "" : String(s.minimumFee),
  grace: String(s.graceDays ?? 7), day: String(s.dayOfMonth ?? 1), autoIssue: !!s.autoIssue,
});

export default function LateFees({ editable }: { editable: boolean }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form>(toForm({ enabled: false, mode: "PERCENT", percentPerMonth: null, fixedAmount: null, minimumFee: null, graceDays: 7, dayOfMonth: 1, autoIssue: false, lastRunMonth: null }));
  const [preview, setPreview] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get<Settings>(`${API}/settings`).then((r) => { setSaved(r.data); setForm(toForm(r.data)); }).catch(() => setSaved(null));
  }, []);

  const dirty = saved !== null && JSON.stringify(toForm(saved)) !== JSON.stringify(form);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(`${API}/settings`, {
        enabled: form.enabled, mode: form.mode, percentPerMonth: num(form.percent), fixedAmount: num(form.fixed), minimumFee: num(form.minimum),
        graceDays: num(form.grace), dayOfMonth: num(form.day), autoIssue: form.autoIssue,
      });
      setSaved(data);
      setForm(toForm(data));
      ToasterService.success(tl("Late fee settings saved."));
    } catch (err) {
      ToasterService.error(tl("The settings could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const loadPreview = async () => {
    try {
      setPreview((await axios.get<RunResult>(`${API}/preview`)).data);
    } catch (err) {
      ToasterService.error(tl("Late fees could not be charged"), errorText(err, "Please try again."));
    }
  };

  const chargeNow = async () => {
    if (!await askConfirm(tl("Charge this month's late fees now?"))) return;
    setBusy(true);
    try {
      const { data } = await axios.post<RunResult>(`${API}/charge`);
      ToasterService.success(data.feeInvoices.length ? tl("Fee invoices made: {list}", { list: data.feeInvoices.join(", ") }) : tl("No invoice is due a fee this month."));
      setPreview(null);
      const fresh = await axios.get<Settings>(`${API}/settings`);
      setSaved(fresh.data);
      setForm(toForm(fresh.data));
    } catch (err) {
      ToasterService.error(tl("Late fees could not be charged"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const off = !editable || !form.enabled;
  return (
    <section className={`${CARD} mt-4 p-5`}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><Percent className="h-4 w-4" /> {tl("Late payment fees")}</h2>
      <p className="mb-3 mt-1 text-xs text-slate-600 dark:text-gray-300">
        {tl("Once a month, on the chosen day, each invoice overdue by more than the grace days is charged a fee: a percent of what is still owed, or a fixed amount. One customer's fees in one currency become one fee invoice, posted to Other income and never charged a fee itself. Drafts wait for you to check, issue or delete (waive) them unless they are issued automatically; cancel an issued one to waive it.")}
      </p>
      <label className="mb-3 inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" checked={form.enabled} disabled={!editable} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        {tl("Charge late payment fees")}
      </label>
      <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
        <label className="block text-xs text-slate-600 dark:text-gray-300 lg:col-span-2">
          {tl("Fee")}
          <select className={INPUT} value={form.mode} disabled={off} onChange={(e) => setForm({ ...form, mode: e.target.value as Mode })}>
            <option value="PERCENT">{tl("% of the overdue amount a month")}</option>
            <option value="FIXED">{tl("Fixed amount per invoice a month")}</option>
          </select>
        </label>
        {form.mode === "PERCENT" ? (
          <label className="block text-xs text-slate-600 dark:text-gray-300">
            {tl("Percent a month")}
            <input type="number" min={0} max={10} step="0.01" className={INPUT} value={form.percent} disabled={off} onChange={(e) => setForm({ ...form, percent: e.target.value })} />
          </label>
        ) : (
          <label className="block text-xs text-slate-600 dark:text-gray-300">
            {tl("Amount")}
            <input type="number" min={0} step="any" className={INPUT} value={form.fixed} disabled={off} onChange={(e) => setForm({ ...form, fixed: e.target.value })} />
          </label>
        )}
        <label className="block text-xs text-slate-600 dark:text-gray-300">
          {tl("Smallest fee")}
          <input type="number" min={0} step="any" className={INPUT} value={form.minimum} disabled={off} onChange={(e) => setForm({ ...form, minimum: e.target.value })} />
        </label>
        <label className="block text-xs text-slate-600 dark:text-gray-300">
          {tl("Grace days")}
          <input type="number" min={0} max={90} className={INPUT} value={form.grace} disabled={off} onChange={(e) => setForm({ ...form, grace: e.target.value })} />
        </label>
        <label className="block text-xs text-slate-600 dark:text-gray-300">
          {tl("Day of the month")}
          <input type="number" min={1} max={28} className={INPUT} value={form.day} disabled={off} onChange={(e) => setForm({ ...form, day: e.target.value })} />
        </label>
      </div>
      <label className="mt-3 inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" checked={form.autoIssue} disabled={off} onChange={(e) => setForm({ ...form, autoIssue: e.target.checked })} />
        {tl("Issue fee invoices automatically")}
      </label>
      {saved?.lastRunMonth && <p className="mt-1 text-xs text-slate-500">{tl("Last charged for {month}", { month: saved.lastRunMonth })}</p>}
      {editable && (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} disabled={busy || !saved?.enabled} onClick={() => void loadPreview()}>{tl("Preview this month")}</button>
          <button type="button" className={SECONDARY_BUTTON} disabled={busy || !saved?.enabled || dirty} onClick={() => void chargeNow()}>
            <Zap className="h-4 w-4" /> {tl("Charge now")}
          </button>
          <button type="button" className={PRIMARY_BUTTON} disabled={busy || !dirty} onClick={() => void save()}>
            <Save className="h-4 w-4" /> {tl("Save")}
          </button>
        </div>
      )}
      {preview && (
        <div className="mt-3 rounded-lg border border-slate-100 p-3 text-sm dark:border-gray-800">
          {preview.charges.length === 0 ? tl("No invoice is due a fee this month.") : (
            <>
              <p className="mb-1 font-medium">{tl("{count} fee(s) this month:", { count: preview.charges.length })}</p>
              <ul className="space-y-0.5 text-xs text-slate-600 dark:text-gray-300">
                {preview.charges.map((c) => (
                  <li key={c.invoiceId}>
                    {c.customerName} · {c.invoiceNumber} · {formatMoney(c.overdue, { currency: c.currencyCode })} · {tl("{days} days overdue", { days: c.daysOverdue })} → <span className="font-semibold">{formatMoney(c.fee, { currency: c.currencyCode })}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
