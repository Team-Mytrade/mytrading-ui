import { Fragment, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ChevronDown, ChevronRight, RefreshCw, ShieldAlert } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatAmountsInText, formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON, STATS_ROW, TOOL_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";

// Risk & fraud (LEAD-7): what the risk rules found in the audit log. Same right as the audit log (USERS:ADMIN).
const API = "/v1/api/user/audit/risk-findings";

type Severity = "HIGH" | "MEDIUM" | "LOW";
type Status = "OPEN" | "REVIEWED" | "DISMISSED";

interface Finding {
  id: number;
  rule: string;
  severity: Severity;
  title: string;
  detail: string | null;
  personUserId: string | null;
  personName: string | null;
  occurredAt: string;
  status: Status;
  foundAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  note: string | null;
  eventIds: number[];
}

interface EventRow {
  id: number;
  occurredAt: string;
  username: string | null;
  module: string;
  action: string;
  reference: string | null;
  summary: string | null;
}

interface Settings {
  rules: { rule: string; on: boolean }[];
  startHour: number;
  endHour: number;
  duplicateDays: number;
  tillLimit: number;
  shortTimes: number;
  shrinkagePercent: number;
  shrinkageMinValue: number;
  overtimeTimes: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

interface Page {
  summary: { open: number; high: number; medium: number; low: number; reviewed: number; dismissed: number };
  findings: Finding[];
  rules: string[];
}

const RISK_AR: Record<string, string> = {
  "Risk & fraud": "المخاطر والاحتيال",
  "Check now": "افحص الآن",
  "Checking...": "جارٍ الفحص...",
  "Open findings": "ملاحظات مفتوحة",
  High: "عالية",
  Medium: "متوسطة",
  Low: "منخفضة",
  "Reviewed or dismissed": "روجعت أو استُبعدت",
  Status: "الحالة",
  Severity: "الخطورة",
  Rule: "القاعدة",
  All: "الكل",
  Open: "مفتوحة",
  Reviewed: "روجعت",
  Dismissed: "استُبعدت",
  When: "متى",
  Finding: "الملاحظة",
  Person: "الشخص",
  "No findings here. The rules check the audit log every night; Check now runs them at once.":
    "لا توجد ملاحظات هنا. تفحص القواعد سجل التدقيق كل ليلة، وزر افحص الآن يشغّلها فوراً.",
  "What the audit log shows": "ما يظهره سجل التدقيق",
  "Open the audit log": "افتح سجل التدقيق",
  "Your note": "ملاحظتك",
  "What you checked, or why it is fine": "ما الذي تحققت منه، أو لماذا لا مشكلة",
  "Mark reviewed": "اعتبرها مراجَعة",
  Dismiss: "استبعد",
  "Open again": "أعد فتحها",
  "{who} on {when}": "{who} في {when}",
  "Write a note first.": "اكتب ملاحظة أولاً.",
  "No new findings.": "لا ملاحظات جديدة.",
  "{n} new findings.": "{n} ملاحظات جديدة.",
  "Findings never block or change anything; they point at what is worth a look.":
    "الملاحظات لا تمنع أي شيء ولا تغيّره؛ إنها تشير إلى ما يستحق النظر.",
  BANK_CHANGE_THEN_PAID: "تغيّر الحساب البنكي ثم الدفع",
  BANK_CHANGE_UNUSUAL: "تغيير بنكي غير معتاد",
  OUT_OF_HOURS: "خارج ساعات العمل",
  SELF_APPROVAL: "اعتماد ذاتي",
  BURST: "كثير في يوم واحد",
  DUPLICATE_PAYMENT: "دفعة مكررة",
  MANUAL_JOURNAL_CASH: "قيد يدوي على النقد أو البنك",
  TILL_DIFFERENCE: "فرق في الصندوق",
  TILL_SHORT_OFTEN: "عجز متكرر في الصندوق",
  TILL_QUICK_REFUNDS: "رد نقدي سريع لمبيعاته",
  TILL_REFUNDS_HIGH: "مرتجعات أكثر من الآخرين",
  TILL_DISCOUNTS_HIGH: "خصومات أكثر من الآخرين",
  "Open the till report": "افتح تقرير الصناديق",
  SHRINKAGE: "فاقد المخزون",
  OVERTIME_OUTLIER: "عمل إضافي غير معتاد",
  "Rules and limits": "القواعد والحدود",
  "Working hours from": "ساعات العمل من",
  "Working hours to": "ساعات العمل إلى",
  "Same amount to a vendor within (days)": "نفس المبلغ لمورد خلال (أيام)",
  "Till difference over": "فرق الصندوق أكثر من",
  "Short shifts in 30 days": "ورديات بعجز خلال 30 يومًا",
  "Stock lost, % of what went out": "المخزون المفقود، % مما خرج",
  "Least value lost": "أقل قيمة مفقودة",
  "Overtime, times the usual": "العمل الإضافي، أضعاف المعتاد",
  "Amounts are in the company currency.": "المبالغ بعملة الشركة.",
  Save: "حفظ",
  "Saved.": "تم الحفظ.",
  "Last changed by {who} on {when}.": "آخر تغيير بواسطة {who} في {when}.",
  "From the module records, not the audit log.": "من سجلات الوحدة، وليس من سجل التدقيق.",
};

const rt = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? RISK_AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const RULE_NAME: Record<string, string> = {
  BANK_CHANGE_THEN_PAID: "Bank details changed, then paid",
  BANK_CHANGE_UNUSUAL: "Unusual bank detail change",
  OUT_OF_HOURS: "Out of working hours",
  SELF_APPROVAL: "Approved own request",
  BURST: "Many in one day",
  DUPLICATE_PAYMENT: "Duplicate vendor payment",
  MANUAL_JOURNAL_CASH: "Manual journal to cash or bank",
  TILL_DIFFERENCE: "Till difference",
  TILL_SHORT_OFTEN: "Till often short",
  TILL_QUICK_REFUNDS: "Quick cash refunds of own sales",
  TILL_REFUNDS_HIGH: "More refunds than other cashiers",
  TILL_DISCOUNTS_HIGH: "More discounts than other cashiers",
  SHRINKAGE: "Stock shrinkage",
  OVERTIME_OUTLIER: "Unusual overtime",
};
const ruleName = (rule: string) => (language() === "ar" ? RISK_AR[rule] ?? rule : RULE_NAME[rule] ?? rule);

const SEVERITY: Record<Severity, { label: string; tone: string }> = {
  HIGH: { label: "High", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  MEDIUM: { label: "Medium", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  LOW: { label: "Low", tone: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300" },
};
const STATUS: Record<Status, string> = { OPEN: "Open", REVIEWED: "Reviewed", DISMISSED: "Dismissed" };

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

// The log keeps UTC; shown in the company's time zone
const when = (utc: string | null) => (utc ? formatDateTime(`${utc}Z`) : "");

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className={`${CARD} p-4`}>
      <div className="text-xs font-semibold text-slate-500 dark:text-gray-400">{rt(label)}</div>
      <div className={`mt-1 text-2xl font-semibold ${tone ?? "text-slate-900 dark:text-white"}`}>{value}</div>
    </div>
  );
}

function FindingDetail({ finding, onChanged }: { finding: Finding; onChanged: (f: Finding) => void }) {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [note, setNote] = useState(finding.note ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get<{ events: EventRow[] }>(`${API}/${finding.id}`)
      .then((r) => setEvents(r.data.events))
      .catch(() => setEvents([]));
  }, [finding.id]);

  const review = (status: Status) => {
    if (status !== "OPEN" && note.trim().length < 3) {
      ToasterService.error(rt("Write a note first."));
      return;
    }
    setSaving(true);
    axios.put<Finding>(`${API}/${finding.id}/review`, { status, note })
      .then((r) => onChanged(r.data))
      .catch((err) => ToasterService.error(t("Could not save"), errorText(err, t("Please try again."))))
      .finally(() => setSaving(false));
  };

  return (
    <div className="space-y-3 bg-slate-50 p-4 dark:bg-[#202020]">
      {finding.detail && <p className="text-sm text-slate-700 dark:text-gray-200">{formatAmountsInText(finding.detail)}</p>}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 dark:text-gray-300">{rt("What the audit log shows")}</span>
          {finding.rule.startsWith("TILL_")
            ? <Link to="/reports/till-report" className="text-xs text-cyan-700 hover:underline dark:text-cyan-400">{rt("Open the till report")}</Link>
            : <Link to="/audit-log" className="text-xs text-cyan-700 hover:underline dark:text-cyan-400">{rt("Open the audit log")}</Link>}
        </div>
        {events !== null && events.length === 0 ? (
          <p className="text-xs text-slate-500">{rt("From the module records, not the audit log.")}</p>
        ) : events === null ? (
          <p className="text-xs text-slate-500">{t("Loading...")}</p>
        ) : (
          <ul className="space-y-1 text-xs text-slate-600 dark:text-gray-300">
            {events.map((e) => (
              <li key={e.id}>
                <span className="font-medium">{when(e.occurredAt)}</span> · {e.username ?? t("System")} · {formatAmountsInText(e.summary ?? e.action)}
              </li>
            ))}
          </ul>
        )}
      </div>
      {finding.status !== "OPEN" && finding.reviewedBy && (
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {rt(STATUS[finding.status])}: {rt("{who} on {when}", { who: finding.reviewedBy, when: when(finding.reviewedAt) })}
        </p>
      )}
      <div>
        <label className={LABEL} htmlFor={`risk-note-${finding.id}`}>{rt("Your note")}</label>
        <textarea id={`risk-note-${finding.id}`} className={INPUT} rows={2} maxLength={1000} value={note}
          placeholder={rt("What you checked, or why it is fine")} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {finding.status === "OPEN" ? (
          <>
            <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={() => review("REVIEWED")}>{rt("Mark reviewed")}</button>
            <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => review("DISMISSED")}>{rt("Dismiss")}</button>
          </>
        ) : (
          <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => review("OPEN")}>{rt("Open again")}</button>
        )}
      </div>
    </div>
  );
}

type Limit = "startHour" | "endHour" | "duplicateDays" | "tillLimit" | "shortTimes" | "shrinkagePercent" | "shrinkageMinValue" | "overtimeTimes";
const LIMITS: { key: Limit; label: string; step: string }[] = [
  { key: "startHour", label: "Working hours from", step: "1" },
  { key: "endHour", label: "Working hours to", step: "1" },
  { key: "duplicateDays", label: "Same amount to a vendor within (days)", step: "1" },
  { key: "tillLimit", label: "Till difference over", step: "0.01" },
  { key: "shortTimes", label: "Short shifts in 30 days", step: "1" },
  { key: "shrinkagePercent", label: "Stock lost, % of what went out", step: "0.1" },
  { key: "shrinkageMinValue", label: "Least value lost", step: "0.01" },
  { key: "overtimeTimes", label: "Overtime, times the usual", step: "0.1" },
];

/** Which rules run and their limits; saved for the company, used from the next check. */
function SettingsCard() {
  const [s, setS] = useState<Settings | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get<Settings>("/v1/api/user/audit/risk-settings").then((r) => setS(r.data)).catch(() => undefined);
  }, []);

  if (!s) return null;

  const save = () => {
    setSaving(true);
    axios.put<Settings>("/v1/api/user/audit/risk-settings", {
      disabledRules: s.rules.filter((r) => !r.on).map((r) => r.rule),
      startHour: s.startHour, endHour: s.endHour, duplicateDays: s.duplicateDays, tillLimit: s.tillLimit, shortTimes: s.shortTimes,
      shrinkagePercent: s.shrinkagePercent, shrinkageMinValue: s.shrinkageMinValue, overtimeTimes: s.overtimeTimes,
    })
      .then((r) => {
        setS(r.data);
        ToasterService.success(rt("Saved."));
      })
      .catch((err) => ToasterService.error(t("Could not save"), errorText(err, t("Please try again."))))
      .finally(() => setSaving(false));
  };

  return (
    <div className={CARD}>
      <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-start" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}
        <span className={CARD_TITLE}>{rt("Rules and limits")}</span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-slate-100 p-4 dark:border-gray-800">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {s.rules.map((r) => (
              <label key={r.rule} className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                <input type="checkbox" checked={r.on}
                  onChange={(e) => setS({ ...s, rules: s.rules.map((x) => (x.rule === r.rule ? { ...x, on: e.target.checked } : x)) })} />
                {ruleName(r.rule)}
              </label>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            {LIMITS.map((l) => (
              <div key={l.key}>
                <label className={LABEL} htmlFor={`risk-${l.key}`}>{rt(l.label)}</label>
                <input id={`risk-${l.key}`} type="number" min="0" step={l.step} className={INPUT} value={s[l.key]}
                  onChange={(e) => setS({ ...s, [l.key]: Number(e.target.value) })} />
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {rt("Amounts are in the company currency.")}
            {s.updatedBy ? ` ${rt("Last changed by {who} on {when}.", { who: s.updatedBy, when: when(s.updatedAt) })}` : ""}
          </p>
          <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={save}>{rt("Save")}</button>
        </div>
      )}
    </div>
  );
}

/** What the risk rules found in the audit log; review or dismiss each with a note. Never blocks or changes anything. */
export default function RiskFindingsPage() {
  const [status, setStatus] = useState<string>("OPEN");
  const [severity, setSeverity] = useState("");
  const [rule, setRule] = useState("");
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    axios.get<Page>(API, { params: { status: status || undefined, severity: severity || undefined, rule: rule || undefined } })
      .then((r) => setPage(r.data))
      .catch((err) => ToasterService.error(t("Could not load"), errorText(err, "Is the user service running?")))
      .finally(() => setLoading(false));
  }, [status, severity, rule]);

  useEffect(load, [load]);

  const check = () => {
    setChecking(true);
    axios.post<{ newFindings: number }>(`${API}/check`)
      .then((r) => {
        ToasterService.success(r.data.newFindings === 0 ? rt("No new findings.") : rt("{n} new findings.", { n: r.data.newFindings }));
        load();
      })
      .catch((err) => ToasterService.error(t("Could not save"), errorText(err, t("Please try again."))))
      .finally(() => setChecking(false));
  };

  const changed = (f: Finding) => {
    setOpen(null);
    load();
    ToasterService.success(rt(STATUS[f.status]));
  };

  const s = page?.summary;
  return (
    <>
      <PageMeta title={rt("Risk & fraud")} description="What the risk rules found in the audit log" />
      <PageBreadcrumb
        pageTitle={rt("Risk & fraud")}
        actions={(
          <div className="flex items-center gap-2">
            <button type="button" className={TOOL_BUTTON} onClick={load} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" /> {t("Refresh")}
            </button>
            <button type="button" className={TOOL_BUTTON} onClick={check} disabled={checking}>
              <ShieldAlert className="h-3.5 w-3.5" /> {rt(checking ? "Checking..." : "Check now")}
            </button>
          </div>
        )}
      />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={STATS_ROW}>
          <Stat label="Open findings" value={s?.open ?? 0} />
          <Stat label="High" value={s?.high ?? 0} tone="text-red-600 dark:text-red-400" />
          <Stat label="Medium" value={s?.medium ?? 0} tone="text-amber-600 dark:text-amber-400" />
          <Stat label="Reviewed or dismissed" value={(s?.reviewed ?? 0) + (s?.dismissed ?? 0)} />
        </div>
        <SettingsCard />
        <div className={`${CARD} grid gap-3 p-4 md:grid-cols-3`}>
          <div>
            <label className={LABEL} htmlFor="risk-status">{rt("Status")}</label>
            <select id="risk-status" className={INPUT} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{rt("All")}</option>
              {(Object.keys(STATUS) as Status[]).map((k) => <option key={k} value={k}>{rt(STATUS[k])}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="risk-severity">{rt("Severity")}</label>
            <select id="risk-severity" className={INPUT} value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="">{rt("All")}</option>
              {(Object.keys(SEVERITY) as Severity[]).map((k) => <option key={k} value={k}>{rt(SEVERITY[k].label)}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="risk-rule">{rt("Rule")}</label>
            <select id="risk-rule" className={INPUT} value={rule} onChange={(e) => setRule(e.target.value)}>
              <option value="">{rt("All")}</option>
              {(page?.rules ?? []).map((r) => <option key={r} value={r}>{ruleName(r)}</option>)}
            </select>
          </div>
        </div>
        <div className={CARD}>
          <div className="border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <div className={CARD_TITLE}>{rt("Risk & fraud")}</div>
            <p className="text-xs text-slate-500 dark:text-gray-400">{rt("Findings never block or change anything; they point at what is worth a look.")}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead>
                <tr>
                  <th className={TH} aria-label="open" />
                  <th className={TH}>{rt("Severity")}</th>
                  <th className={TH}>{rt("Finding")}</th>
                  <th className={TH}>{rt("Rule")}</th>
                  <th className={TH}>{rt("Person")}</th>
                  <th className={TH}>{rt("When")}</th>
                  <th className={TH}>{rt("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {!loading && (page?.findings ?? []).length === 0 && (
                  <tr>
                    <td className={`${TD} text-center text-slate-500`} colSpan={7}>
                      {rt("No findings here. The rules check the audit log every night; Check now runs them at once.")}
                    </td>
                  </tr>
                )}
                {(page?.findings ?? []).map((f) => (
                  <Fragment key={f.id}>
                    <tr className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#202020]" onClick={() => setOpen(open === f.id ? null : f.id)}>
                      <td className={TD}>{open === f.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}</td>
                      <td className={TD}>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SEVERITY[f.severity].tone}`}>{rt(SEVERITY[f.severity].label)}</span>
                      </td>
                      <td className={TD}>{formatAmountsInText(f.title)}</td>
                      <td className={TD}>{ruleName(f.rule)}</td>
                      <td className={TD}>{f.personName ?? t("System")}</td>
                      <td className={`${TD} whitespace-nowrap`}>{when(f.occurredAt)}</td>
                      <td className={TD}>{rt(STATUS[f.status])}</td>
                    </tr>
                    {open === f.id && (
                      <tr>
                        <td colSpan={7} className="p-0">
                          <FindingDetail finding={f} onChanged={changed} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
