import { Fragment, useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { Bot, ChevronDown, ChevronRight, Play } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatMoney, formatNumber } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import ReorderAutoApprove, { agentReason, reorderRuleLabel } from "./ReorderAutoApprove";

/**
 * The auto-reorder agent (LEAD-1 step 2) on the Reorder Suggestions page: its settings (changed by approvers), Run now
 * (buyers) and its last runs with what was raised and held, and why. The page's own Arabic is kept here.
 */
const BASE = "/v1/api/purchase/reorder/agent";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "text-xs font-semibold text-slate-600 dark:text-gray-300";

type Mode = "OFF" | "SUGGEST" | "DRAFTS";
interface Settings {
  mode: Mode; runDays: string[]; runHour: number; includeSoon: boolean; coverDays: number | null; serviceLevel: number | null;
  minOrderValue: number | null; maxRunValue: number | null; maxOrders: number | null; lastRunDate: string | null;
  updatedBy: string | null; updatedOn: string | null; excludedProductIds: number[]; emailVendor: boolean;
}
interface Week { from: string; to: string; raised: number; approved: number; rejected: number; waiting: number; cancelled: number; value: number; currency: string | null }
interface RunLine {
  productId: number; productName: string; vendorId: number | null; vendorName: string | null; quantity: number; unit: string | null;
  unitPrice: number | null; currency: string | null; value: number | null; outcome: "RAISED" | "WOULD_RAISE" | "HELD"; reason: string | null;
  poNumber: string | null;
}
interface Run {
  id: number; ranAt: string; trigger: "SCHEDULE" | "MANUAL"; mode: Mode; ranBy: string | null; status: "DONE" | "NOTHING" | "FAILED";
  message: string | null; dueProducts: number; raisedLines: number; heldLines: number; ordersRaised: number; approvedOrders?: number | null; totalValue: number | null;
  currency: string | null; poNumbers: string[]; lines: RunLine[];
}
interface Form {
  mode: Mode; runDays: string[]; runHour: string; includeSoon: boolean; coverDays: string; serviceLevel: string;
  minOrderValue: string; maxRunValue: string; maxOrders: string; emailVendor: boolean;
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

const AGENT_AR: Record<string, string> = {
  "Reorder agent": "وكيل إعادة الطلب",
  "Works out the reorder suggestions on its own on the days you choose and either tells the buyers or raises draft purchase orders. Drafts wait for approval as any other order, unless you switch on the rule that approves ordinary ones.":
    "يحسب اقتراحات إعادة الطلب بنفسه في الأيام التي تختارها، ثم يُبلغ المشترين أو ينشئ مسودات أوامر شراء. تنتظر المسودات الاعتماد مثل أي أمر آخر، ما لم تشغّل القاعدة التي تعتمد المعتاد منها.",
  "Off": "متوقف",
  "Suggest only": "اقتراح فقط",
  "Raise drafts": "إنشاء مسودات",
  "How it works": "طريقة العمل",
  "Days": "الأيام",
  "Every day when none is ticked.": "كل يوم إن لم يُحدَّد شيء.",
  "From (hour, company time)": "من الساعة (بتوقيت الشركة)",
  "Also products to order soon": "والمنتجات المطلوبة قريبًا أيضًا",
  "Order enough for (days)": "اطلب ما يكفي (أيام)",
  "Chance of not running out": "احتمال عدم النفاد",
  "Usual": "المعتاد",
  "Least an order may come to": "أقل قيمة للأمر",
  "Most a run may raise": "أقصى قيمة للتشغيل",
  "Most orders a run": "أقصى عدد أوامر للتشغيل",
  "In the company's currency; empty = no limit.": "بعملة الشركة؛ فارغ = بلا حد.",
  "Save agent settings": "حفظ إعدادات الوكيل",
  "Run now": "شغّل الآن",
  "Only approvers can change these settings.": "يمكن للمعتمدين فقط تغيير هذه الإعدادات.",
  "Agent settings saved": "تم حفظ إعدادات الوكيل",
  "The settings could not be saved": "تعذّر حفظ الإعدادات",
  "The agent could not run": "تعذّر تشغيل الوكيل",
  "Agent run finished": "انتهى تشغيل الوكيل",
  "Last runs": "آخر التشغيلات",
  "No runs yet.": "لا توجد تشغيلات بعد.",
  "Scheduled": "مجدول",
  "Run now by {name}": "تشغيل يدوي بواسطة {name}",
  "Nothing needed ordering.": "لا شيء يحتاج إلى طلب.",
  "Failed: {message}": "فشل: {message}",
  "{n} product(s) in {orders} draft order(s), waiting for approval": "{n} منتج في {orders} مسودة أمر، بانتظار الاعتماد",
  "{n} product(s) in {orders} order(s), {approved} approved by the rule": "{n} منتج في {orders} أمر، اعتمدت القاعدة {approved} منها",
  "{n} product(s) to order in {orders} order(s); nothing raised": "{n} منتج للطلب في {orders} أمر؛ لم يُنشأ شيء",
  "{n} held back": "{n} محجوز",
  "about {value}": "حوالي {value}",
  "Raised": "أُنشئ",
  "Would raise": "سيُنشأ",
  "Held": "محجوز",
  "Product": "المنتج",
  "Vendor": "المورّد",
  "Quantity": "الكمية",
  "Value": "القيمة",
  "Outcome": "النتيجة",
  "Last ran {date}.": "آخر تشغيل {date}.",
  "{n} product(s) left out of the agent.": "{n} منتج مستبعد من الوكيل.",
  "Leave a product out with Set preference on its row.": "استبعد منتجًا عبر «تعيين التفضيل» في صفه.",
  "Email each order to its vendor once it is approved": "أرسل كل أمر إلى مورّده بالبريد بعد اعتماده",
  "The order goes to the vendor's contact email with its lines (no PDF) and is marked sent. Without an address the buyers are told to send it themselves.":
    "يُرسل الأمر إلى بريد جهة اتصال المورّد مع بنوده (بدون PDF) ويُعلَّم كمُرسَل. وإن لم يوجد عنوان يُبلَّغ المشترون بإرساله بأنفسهم.",
  "Last 7 days": "آخر 7 أيام",
  "{n} order(s) raised": "{n} أمر أُنشئ",
  "{n} approved": "{n} معتمد",
  "{n} rejected": "{n} مرفوض",
  "{n} waiting": "{n} بانتظار الاعتماد",
  "{n} cancelled": "{n} ملغى",
  "Drafts go to the approvers like any order, in the bell and on WhatsApp for those who turned it on. On Mondays the morning summary carries this line.":
    "تذهب المسودات إلى المعتمدين مثل أي أمر، في الجرس وعلى واتساب لمن فعّله. وفي أيام الإثنين يحمل الملخص الصباحي هذا السطر.",
  "Day MON": "الإثنين",
  "Day TUE": "الثلاثاء",
  "Day WED": "الأربعاء",
  "Day THU": "الخميس",
  "Day FRI": "الجمعة",
  "Day SAT": "السبت",
  "Day SUN": "الأحد",
};
const at = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AGENT_AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const dayName = (d: string) => (language() === "ar" ? AGENT_AR[`Day ${d}`] ?? d : d.charAt(0) + d.slice(1).toLowerCase());
const MODES: { value: Mode; label: string }[] = [{ value: "OFF", label: "Off" }, { value: "SUGGEST", label: "Suggest only" }, { value: "DRAFTS", label: "Raise drafts" }];
const OUTCOME: Record<RunLine["outcome"], { label: string; tone: string }> = {
  RAISED: { label: "Raised", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  WOULD_RAISE: { label: "Would raise", tone: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300" },
  HELD: { label: "Held", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
};

const toForm = (s: Settings): Form => ({
  mode: s.mode, runDays: s.runDays ?? [], runHour: String(s.runHour ?? 7), includeSoon: !!s.includeSoon,
  coverDays: s.coverDays != null ? String(s.coverDays) : "", serviceLevel: s.serviceLevel != null ? String(s.serviceLevel) : "",
  minOrderValue: s.minOrderValue != null ? String(s.minOrderValue) : "", maxRunValue: s.maxRunValue != null ? String(s.maxRunValue) : "",
  maxOrders: s.maxOrders != null ? String(s.maxOrders) : "", emailVendor: !!s.emailVendor,
});

function runSummary(r: Run): string {
  if (r.status === "FAILED") return at("Failed: {message}", { message: r.message ?? "" });
  if (r.status === "NOTHING") return at("Nothing needed ordering.");
  const parts = [r.mode === "DRAFTS" && r.approvedOrders
    ? at("{n} product(s) in {orders} order(s), {approved} approved by the rule", { n: r.raisedLines, orders: r.ordersRaised, approved: r.approvedOrders })
    : r.mode === "DRAFTS" ? at("{n} product(s) in {orders} draft order(s), waiting for approval", { n: r.raisedLines, orders: r.ordersRaised })
    : at("{n} product(s) to order in {orders} order(s); nothing raised", { n: r.raisedLines, orders: r.ordersRaised })];
  if (r.totalValue != null) parts.push(at("about {value}", { value: formatMoney(r.totalValue, r.currency ?? undefined) }));
  if (r.heldLines > 0) parts.push(at("{n} held back", { n: r.heldLines }));
  return parts.join(" · ");
}

export default function ReorderAgentPanel({ canApprove, canCreate, openRuns, onRan }: {
  canApprove: boolean; canCreate: boolean; openRuns?: boolean; onRan?: () => void;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [open, setOpen] = useState(!!openRuns);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [ruleOpen, setRuleOpen] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(() => {
    axios.get<Settings>(`${BASE}/settings`).then((r) => { setSettings(r.data); setForm(toForm(r.data)); }).catch(() => setSettings(null));
    axios.get<Run[]>(`${BASE}/runs`).then((r) => {
      setRuns(Array.isArray(r.data) ? r.data : []);
      if (openRuns && Array.isArray(r.data) && r.data.length > 0) setShown(r.data[0].id);
    }).catch(() => setRuns([]));
    axios.get<Week>(`${BASE}/week`).then((r) => setWeek(r.data)).catch(() => setWeek(null));
  }, [openRuns]);
  useEffect(() => { load(); }, [load]);

  if (!settings || !form) return null;
  const set = (change: Partial<Form>) => setForm({ ...form, ...change });
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.put<Settings>(`${BASE}/settings`, {
        mode: form.mode, runDays: form.runDays, runHour: Number(form.runHour), includeSoon: form.includeSoon,
        coverDays: num(form.coverDays), serviceLevel: num(form.serviceLevel), minOrderValue: num(form.minOrderValue),
        maxRunValue: num(form.maxRunValue), maxOrders: num(form.maxOrders), emailVendor: form.emailVendor,
      });
      setSettings(data);
      setForm(toForm(data));
      ToasterService.success(at("Agent settings saved"), "");
    } catch (err) {
      ToasterService.error(at("The settings could not be saved"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<Run>(`${BASE}/run`);
      ToasterService.success(at("Agent run finished"), runSummary(data));
      setShown(data.id);
      load();
      onRan?.();
    } catch (err) {
      ToasterService.error(at("The agent could not run"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const tone = settings.mode === "DRAFTS" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
    : settings.mode === "SUGGEST" ? "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300"
      : "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300";

  return (
    <section className={`${CARD} p-4`}>
      <button type="button" className="flex w-full items-center gap-2 text-start" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}
        <Bot className="h-4 w-4 text-cyan-600" />
        <h2 className={CARD_TITLE}>{at("Reorder agent")}</h2>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{at(MODES.find((m) => m.value === settings.mode)?.label ?? "Off")}</span>
        {runs[0] && <span className="ms-auto truncate text-xs text-slate-400">{runSummary(runs[0])}</span>}
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-slate-600 dark:text-gray-300">
            {at("Works out the reorder suggestions on its own on the days you choose and either tells the buyers or raises draft purchase orders. Drafts wait for approval as any other order, unless you switch on the rule that approves ordinary ones.")}
          </p>
          <fieldset disabled={!canApprove || busy} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={LABEL}>{at("How it works")}
              <select className={`${INPUT} mt-1`} value={form.mode} onChange={(e) => set({ mode: e.target.value as Mode })}>
                {MODES.map((m) => <option key={m.value} value={m.value}>{at(m.label)}</option>)}
              </select>
            </label>
            <div className={`${LABEL} sm:col-span-2`}>{at("Days")}
              <div className="mt-1 flex flex-wrap gap-1.5">
                {DAYS.map((d) => {
                  const on = form.runDays.includes(d);
                  return (
                    <button key={d} type="button" aria-pressed={on}
                      onClick={() => set({ runDays: on ? form.runDays.filter((x) => x !== d) : [...form.runDays, d] })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${on ? "border-cyan-600 bg-cyan-600 text-white" : "border-slate-200 bg-white text-slate-600 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-300"}`}>
                      {dayName(d)}
                    </button>
                  );
                })}
              </div>
              <span className="mt-1 block font-normal text-slate-400">{at("Every day when none is ticked.")}</span>
            </div>
            <label className={LABEL}>{at("From (hour, company time)")}
              <select className={`${INPUT} mt-1`} value={form.runHour} onChange={(e) => set({ runHour: e.target.value })}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
              </select>
            </label>
            <label className={LABEL}>{at("Order enough for (days)")}
              <input className={`${INPUT} mt-1`} type="number" min={1} max={365} placeholder={at("Usual")} value={form.coverDays}
                onChange={(e) => set({ coverDays: e.target.value })} />
            </label>
            <label className={LABEL}>{at("Chance of not running out")}
              <select className={`${INPUT} mt-1`} value={form.serviceLevel} onChange={(e) => set({ serviceLevel: e.target.value })}>
                <option value="">{at("Usual")}</option>
                {[90, 95, 98, 99].map((s) => <option key={s} value={s}>{s}%</option>)}
              </select>
            </label>
            <label className={`${LABEL} flex items-center gap-2 sm:col-span-2`}>
              <input type="checkbox" checked={form.includeSoon} onChange={(e) => set({ includeSoon: e.target.checked })} />
              {at("Also products to order soon")}
            </label>
            <label className={LABEL}>{at("Least an order may come to")}
              <input className={`${INPUT} mt-1`} type="number" min={0} step="0.01" value={form.minOrderValue} onChange={(e) => set({ minOrderValue: e.target.value })} />
            </label>
            <label className={LABEL}>{at("Most a run may raise")}
              <input className={`${INPUT} mt-1`} type="number" min={0} step="0.01" value={form.maxRunValue} onChange={(e) => set({ maxRunValue: e.target.value })} />
            </label>
            <label className={LABEL}>{at("Most orders a run")}
              <input className={`${INPUT} mt-1`} type="number" min={1} value={form.maxOrders} onChange={(e) => set({ maxOrders: e.target.value })} />
            </label>
            <p className="self-end text-xs text-slate-400">{at("In the company's currency; empty = no limit.")}</p>
            <label className={`${LABEL} sm:col-span-4`}>
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={form.emailVendor} onChange={(e) => set({ emailVendor: e.target.checked })} />
                {at("Email each order to its vendor once it is approved")}
              </span>
              <span className="mt-0.5 block font-normal text-slate-400">
                {at("The order goes to the vendor's contact email with its lines (no PDF) and is marked sent. Without an address the buyers are told to send it themselves.")}
              </span>
            </label>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            {canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{at("Save agent settings")}</button>}
            {canCreate && (
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={runNow}>
                <Play className="h-4 w-4" /> {at("Run now")}
              </button>
            )}
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setRuleOpen(true)}>{reorderRuleLabel()}</button>
            {!canApprove && <span className="text-xs text-slate-400">{at("Only approvers can change these settings.")}</span>}
            <span className="text-xs text-slate-400">
              {settings.lastRunDate ? at("Last ran {date}.", { date: settings.lastRunDate }) + " " : ""}
              {settings.excludedProductIds.length > 0 ? at("{n} product(s) left out of the agent.", { n: settings.excludedProductIds.length }) + " " : ""}
              {at("Leave a product out with Set preference on its row.")}
            </span>
          </div>

          {week && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-gray-900/40">
              <span className="font-semibold text-slate-700 dark:text-gray-200">{at("Last 7 days")}: </span>
              {[at("{n} order(s) raised", { n: week.raised }) + (week.raised > 0 ? ` (${formatMoney(week.value, week.currency ?? undefined)})` : ""),
                at("{n} approved", { n: week.approved }), at("{n} rejected", { n: week.rejected }), at("{n} waiting", { n: week.waiting }),
                week.cancelled > 0 ? at("{n} cancelled", { n: week.cancelled }) : ""].filter(Boolean).join(" · ")}
              <span className="mt-1 block text-xs text-slate-400">
                {at("Drafts go to the approvers like any order, in the bell and on WhatsApp for those who turned it on. On Mondays the morning summary carries this line.")}
              </span>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-gray-200">{at("Last runs")}</h3>
            {runs.length === 0 ? <p className="text-sm text-slate-400">{at("No runs yet.")}</p> : (
              <ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-gray-800">
                {runs.map((r) => (
                  <Fragment key={r.id}>
                    <li>
                      <button type="button" className="flex w-full flex-wrap items-center gap-2 py-2 text-start" onClick={() => setShown(shown === r.id ? null : r.id)}>
                        {shown === r.id ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />}
                        <span className="font-mono text-xs text-slate-500" dir="ltr">{r.ranAt.replace("T", " ").slice(0, 16)}</span>
                        <span className="text-xs text-slate-400">{r.trigger === "SCHEDULE" ? at("Scheduled") : at("Run now by {name}", { name: r.ranBy ?? "" })}</span>
                        <span className={r.status === "FAILED" ? "text-rose-600" : "text-slate-700 dark:text-gray-200"}>{runSummary(r)}</span>
                        {r.poNumbers.map((po) => (
                          <Link key={po} to={`/purchase-service/orders?poNumber=${encodeURIComponent(po)}`} onClick={(e) => e.stopPropagation()}
                            className="font-mono text-xs text-cyan-700 hover:underline dark:text-cyan-300" dir="ltr">{po}</Link>
                        ))}
                      </button>
                      {shown === r.id && r.lines.length > 0 && (
                        <div className="overflow-x-auto pb-2">
                          <table className="w-full min-w-[40rem] text-xs">
                            <thead>
                              <tr className="text-slate-400">
                                <th className="py-1 text-start font-medium">{at("Product")}</th>
                                <th className="py-1 text-start font-medium">{at("Vendor")}</th>
                                <th className="py-1 text-end font-medium">{at("Quantity")}</th>
                                <th className="py-1 text-end font-medium">{at("Value")}</th>
                                <th className="py-1 text-start font-medium">{at("Outcome")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {r.lines.map((l) => (
                                <tr key={`${r.id}-${l.productId}`} className="align-top">
                                  <td className="py-1">{l.productName}</td>
                                  <td className="py-1">{l.vendorName ?? "—"}</td>
                                  <td className="py-1 text-end">{formatNumber(l.quantity, 0)} {l.unit ?? ""}</td>
                                  <td className="py-1 text-end" dir="ltr">{l.value != null ? formatMoney(l.value, l.currency ?? undefined) : "—"}</td>
                                  <td className="py-1">
                                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${OUTCOME[l.outcome].tone}`}>{at(OUTCOME[l.outcome].label)}</span>
                                    {l.poNumber && <span className="ms-1 font-mono" dir="ltr">{l.poNumber}</span>}
                                    {l.reason && <span className="mt-0.5 block text-slate-500">{agentReason(l.reason)}</span>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </li>
                  </Fragment>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      <ReorderAutoApprove open={ruleOpen} canChange={canApprove} emailed={settings.emailVendor} onClose={() => setRuleOpen(false)}
        onOpenOrder={(number) => navigate(`/purchase-service/orders?poNumber=${encodeURIComponent(number)}`)} />
    </section>
  );
}
