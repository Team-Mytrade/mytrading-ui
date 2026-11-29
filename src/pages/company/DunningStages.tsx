// FIN-4 (backlog 9.1.6): overdue payment reminder stages (friendly → firm → final), saved on their own.
import { useEffect, useState } from "react";
import axios from "axios";
import { Plus, Save, Trash2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON, PRIMARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";

const API = "/v1/api/invoice/dunning-levels";
type Tone = "FRIENDLY" | "FIRM" | "FINAL";
interface Level { level: number; daysAfterDue: number; tone: Tone }
type Row = { key: string; days: string; tone: Tone };

const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

// This card's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Reminder stages": "مراحل التذكير",
  "Instead of one overdue reminder repeated, send up to four stages, each once, in a firmer tone each time. Each tone has its own email template below. A customer who promised to pay (logged on a CRM conversation) gets no automatic reminder until the promised day and three days after it.":
    "بدلًا من تذكير واحد متكرر بعد الاستحقاق، أرسل حتى أربع مراحل، كل منها مرة واحدة وبنبرة أشد في كل مرة. ولكل نبرة قالب بريد خاص بها أدناه. والعميل الذي وعد بالدفع (مسجّل في محادثة CRM) لا يتلقى تذكيرًا تلقائيًا حتى اليوم الموعود وثلاثة أيام بعده.",
  "No stages: the overdue reminder repeats as set above.": "لا مراحل: يتكرر تذكير التأخير كما هو مضبوط أعلاه.",
  "Stage {n}": "المرحلة {n}",
  "Days after the due date": "أيام بعد تاريخ الاستحقاق",
  "Tone": "النبرة",
  "Friendly": "ودّية",
  "Firm": "حازمة",
  "Final notice": "إشعار نهائي",
  "Add stage": "إضافة مرحلة",
  "Remove stage": "إزالة المرحلة",
  "Save stages": "حفظ المراحل",
  "Reminder stages saved.": "حُفظت مراحل التذكير.",
  "The reminder stages could not be saved": "تعذّر حفظ مراحل التذكير",
};
const td = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const TONES: { id: Tone; label: string }[] = [{ id: "FRIENDLY", label: "Friendly" }, { id: "FIRM", label: "Firm" }, { id: "FINAL", label: "Final notice" }];
let seq = 0;
const toRows = (levels: Level[]): Row[] => levels.map((l) => ({ key: `s${seq++}`, days: String(l.daysAfterDue), tone: l.tone }));

export default function DunningStages({ editable }: { editable: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState<string>("[]");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get<Level[]>(API).then((r) => {
      const list = Array.isArray(r.data) ? r.data : [];
      setRows(toRows(list));
      setLoaded(JSON.stringify(list.map((l) => [l.daysAfterDue, l.tone])));
    }).catch(() => setRows([]));
  }, []);

  const dirty = JSON.stringify(rows.map((r) => [Number(r.days), r.tone])) !== loaded;
  const setRow = (key: string, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => {
    const last = rows.length ? Number(rows[rows.length - 1].days) || 0 : 0;
    const tone: Tone = rows.length === 0 ? "FRIENDLY" : rows.length === 1 ? "FIRM" : "FINAL";
    setRows((list) => [...list, { key: `s${seq++}`, days: String(last ? last + 15 : 3), tone }]);
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await axios.put<Level[]>(API, rows.map((r) => ({ daysAfterDue: Number(r.days), tone: r.tone })));
      setRows(toRows(data));
      setLoaded(JSON.stringify(data.map((l) => [l.daysAfterDue, l.tone])));
      ToasterService.success(td("Reminder stages saved."));
    } catch (err) {
      ToasterService.error(td("The reminder stages could not be saved"), errorText(err, "Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`${CARD} mt-4 p-5`}>
      <h2 className={CARD_TITLE}>{td("Reminder stages")}</h2>
      <p className="mb-3 mt-1 text-xs text-slate-600 dark:text-gray-300">
        {td("Instead of one overdue reminder repeated, send up to four stages, each once, in a firmer tone each time. Each tone has its own email template below. A customer who promised to pay (logged on a CRM conversation) gets no automatic reminder until the promised day and three days after it.")}
      </p>
      {rows.length === 0 && <p className="mb-3 text-sm text-slate-500">{td("No stages: the overdue reminder repeats as set above.")}</p>}
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.key} className="grid items-end gap-3 sm:grid-cols-[6rem_1fr_1fr_auto]">
            <span className="pb-2 text-sm font-semibold text-slate-700 dark:text-gray-200">{td("Stage {n}", { n: i + 1 })}</span>
            <label className="block text-xs text-slate-600 dark:text-gray-300">
              {td("Days after the due date")}
              <input type="number" min={1} max={365} className={INPUT} value={r.days} disabled={!editable}
                onChange={(e) => setRow(r.key, { days: e.target.value })} />
            </label>
            <label className="block text-xs text-slate-600 dark:text-gray-300">
              {td("Tone")}
              <select className={INPUT} value={r.tone} disabled={!editable} onChange={(e) => setRow(r.key, { tone: e.target.value as Tone })}>
                {TONES.map((tone) => <option key={tone.id} value={tone.id}>{td(tone.label)}</option>)}
              </select>
            </label>
            {editable && (
              <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={td("Remove stage")} title={td("Remove stage")}
                onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}>
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      {editable && (
        <div className="mt-3 flex flex-wrap justify-between gap-2">
          <button type="button" className={SECONDARY_BUTTON} disabled={rows.length >= 4} onClick={add}>
            <Plus className="h-4 w-4" /> {td("Add stage")}
          </button>
          <button type="button" className={PRIMARY_BUTTON} disabled={saving || !dirty} onClick={() => void save()}>
            <Save className="h-4 w-4" /> {td("Save stages")}
          </button>
        </div>
      )}
    </section>
  );
}
