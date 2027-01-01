// Every short path of the company on one page: its state, what it did in the last 30 days and what waits to be looked at
// (docs/SHORT-PATHS-BY-MODULE.md, "Next steps" 1). It only reads: each rule is still switched on its own page, with the right it needs there.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Zap } from "lucide-react";
import PageMeta from "../components/common/PageMeta";
import PageBreadcrumb from "../components/common/PageBreadCrumb";
import { CARD, PAGE_BODY } from "../pages/Payroll/hrmsUi";
import { pathWords, type Mode } from "./ShortPathDialog";
import { RULES, inTurns, readRule, rememberSamples, type Rule, type State } from "./rules";

const td = pathWords({
  "Rules that shorten steps": "قواعد تختصر الخطوات",
  "Each rule takes a step off a flow when its conditions hold, such as approving a small requisition or making the invoice when goods leave. Here you see every rule at once; each is switched, limited and looked at on its own page.":
    "تختصر كل قاعدة خطوة من سير العمل عندما تتحقق شروطها، مثل اعتماد طلب شراء صغير أو إنشاء الفاتورة عند خروج البضاعة. هنا ترى كل القواعد معًا؛ وتُشغَّل كل قاعدة وتُحدَّد وتُراجَع في صفحتها.",
  "Try only lists what a rule would have done. Counts are of the last 30 days; To look at counts every document picked for a second look and not looked at yet.":
    "في التجربة تُعرض فقط الأعمال التي كانت القاعدة ستقوم بها. الأعداد لآخر 30 يومًا؛ و«للمراجعة» تعدّ كل مستند اختير لنظرة ثانية ولم يُراجَع بعد.",
  "All": "الكل",
  "On": "تشغيل",
  "Try": "تجربة",
  "Off": "إيقاف",
  "To look at": "للمراجعة",
  "Switched off by itself": "أوقفت نفسها",
  "Can't be read": "تعذّرت القراءة",
  "Reading…": "جارٍ القراءة…",
  "Would have done": "كانت ستنفّذ",
  "Done": "نُفّذت",
  "Left to a person": "تُركت لشخص",
  "Trying again": "إعادة المحاولة",
  "Uses the rights of {name}": "تستخدم صلاحيات {name}",
  "Open the page": "فتح الصفحة",
  "Not open to you, or the service isn't running": "غير متاحة لك، أو الخدمة لا تعمل",
  "No rule matches.": "لا توجد قاعدة مطابقة.",
  "Switch only, nothing is approved by it": "مفتاح فقط، لا يُعتمد بها شيء",
  "{count} of {total} rules on": "{count} من {total} قاعدة مشغّلة",
  // Modules
  "Sales": "المبيعات",
  "CRM and service": "إدارة العملاء والخدمة",
  "Purchase and payables": "المشتريات والذمم الدائنة",
  "Inventory": "المخزون",
  "Delivery": "التوصيل",
  "Receivables and banking": "الذمم المدينة والبنوك",
  "Ledger and close": "الدفاتر والإقفال",
  "POS": "نقاط البيع",
  "HR, attendance and payroll": "الموارد البشرية والحضور والرواتب",
  "Projects": "المشاريع",
  // Rules
  "Quick order": "أمر سريع",
  "Accept to order": "من القبول إلى الأمر",
  "Discount bands": "نطاقات الخصم",
  "Confirm and dispatch": "التأكيد والشحن",
  "Invoice on dispatch": "الفاتورة عند الشحن",
  "Confirm on payment": "التأكيد عند الدفع",
  "Hold released on payment": "رفع الإيقاف عند الدفع",
  "Portal orders confirmed": "تأكيد طلبات البوابة",
  "Returns approved": "اعتماد المرتجعات",
  "Price requests answered with a quotation": "الرد على طلبات الأسعار بعرض سعر",
  "Order requests become customers": "رسائل الطلب تصبح عملاء",
  "Exact duplicates merged": "دمج المكررات المتطابقة",
  "Tickets given and closed": "إسناد التذاكر وإغلاقها",
  "Warranty claims accepted": "قبول مطالبات الضمان",
  "Small requisitions approved": "اعتماد طلبات الشراء الصغيرة",
  "Orders approved with their requisition": "اعتماد الأوامر مع طلب الشراء",
  "The reorder agent's orders approved": "اعتماد أوامر وكيل إعادة الطلب",
  "Orders on a rate contract": "الأوامر على عقد أسعار",
  "Bills from vendors' invoices": "فواتير الموردين من فواتيرهم",
  "Weekly payment run": "دفعة الأسبوع",
  "Rejected goods returned": "إرجاع البضاعة المرفوضة",
  "Only batch used": "استخدام الدفعة الوحيدة",
  "Prices lowered near expiry": "خفض الأسعار قرب انتهاء الصلاحية",
  "Delivery confirmed on proof": "تأكيد التوصيل بالإثبات",
  "Trips built at cut-off": "بناء الرحلات عند موعد الإغلاق",
  "Receipts from bank lines": "سندات القبض من حركات البنك",
  "Small differences written off": "شطب الفروق الصغيرة",
  "Credit limits raised": "رفع حدود الائتمان",
  "Month-end accruals": "استحقاقات نهاية الشهر",
  "Bills from group companies": "فواتير من شركات المجموعة",
  "Discount band at the till": "نطاق الخصم عند الصندوق",
  "Leave approved": "اعتماد الإجازات",
  "Corrections approved": "اعتماد التصحيحات",
  "Work from home and on duty approved": "اعتماد العمل من المنزل والمهام الخارجية",
  "Comp-off credited": "إضافة الإجازات التعويضية",
  "Steady payroll released": "إصدار الرواتب المستقرة",
  "Documents verified": "التحقق من المستندات",
  "Claim on milestone": "المطالبة عند المرحلة",
});

const MODE_TONE: Record<Mode, string> = {
  ON: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  TRY: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  OFF: "bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400",
};
const MODE_WORD: Record<Mode, string> = { ON: "On", TRY: "Try", OFF: "Off" };
type Filter = "" | Mode | "CHECK";

export default function ShortPathsPage() {
  const [states, setStates] = useState<Record<string, State>>({});
  const [params] = useSearchParams();
  // Home's "Needs your attention" opens it on what waits to be looked at
  const [filter, setFilter] = useState<Filter>(params.get("show") === "CHECK" ? "CHECK" : "");

  useEffect(() => {
    let live = true;
    inTurns(RULES, async (rule) => {
      const state = await readRule(rule);
      if (live) setStates((s) => ({ ...s, [rule.code]: state }));
    });
    return () => { live = false; };
  }, []);

  const read = (code: string) => { const s = states[code]; return s && s !== "failed" ? s : null; };
  const total = (pick: (s: NonNullable<ReturnType<typeof read>>) => boolean) => RULES.filter((r) => { const s = read(r.code); return !!s && pick(s); }).length;
  const toCheck = RULES.reduce((sum, r) => sum + (read(r.code)?.counts?.toCheck ?? 0), 0);
  const allRead = RULES.every((r) => states[r.code] != null);
  // Once every rule is read, Home shows this fresh number too
  useEffect(() => { if (allRead) rememberSamples(toCheck); }, [allRead, toCheck]);
  const chips: [Filter, string, number | null][] = [
    ["", "All", null], ["ON", "On", total((s) => s.mode === "ON")], ["TRY", "Try", total((s) => s.mode === "TRY")],
    ["OFF", "Off", total((s) => s.mode === "OFF")], ["CHECK", "To look at", toCheck],
  ];

  const shown = useMemo(() => RULES.filter((r) => {
    if (!filter) return true;
    const s = states[r.code];
    if (!s || s === "failed") return false;
    return filter === "CHECK" ? (s.counts?.toCheck ?? 0) > 0 : s.mode === filter;
  }), [filter, states]);
  const groups = [...new Set(shown.map((r) => r.group))];

  return (
    <>
      <PageMeta title={td("Rules that shorten steps")} description="Every short path of the company, its state and what it did" />
      <PageBreadcrumb pageTitle={td("Rules that shorten steps")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex items-start gap-3 p-4`}>
          <Zap className="mt-0.5 h-5 w-5 shrink-0 text-cyan-600" aria-hidden="true" />
          <div className="space-y-1 text-sm text-slate-600 dark:text-gray-300">
            <p>{td("Each rule takes a step off a flow when its conditions hold, such as approving a small requisition or making the invoice when goods leave. Here you see every rule at once; each is switched, limited and looked at on its own page.")}</p>
            <p className="text-xs text-slate-500">{td("Try only lists what a rule would have done. Counts are of the last 30 days; To look at counts every document picked for a second look and not looked at yet.")}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={td("Rules that shorten steps")}>
          {chips.map(([id, label, count]) => (
            <button key={id || "all"} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
              className={`filter-button rounded-full border px-3 py-1 text-xs font-medium ${filter === id ? "border-cyan-600 bg-cyan-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-cyan-400 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-300"}`}>
              {td(label)}{count !== null && <span className="ms-1 tabular-nums">{count}</span>}
            </button>
          ))}
          <span className="ms-auto text-xs text-slate-500">{td("{count} of {total} rules on", { count: total((s) => s.mode === "ON"), total: RULES.length })}</span>
        </div>

        {!groups.length && <p className={`${CARD} p-4 text-sm text-slate-500`}>{td("No rule matches.")}</p>}
        {groups.map((group) => (
          <section key={group} className={CARD} aria-labelledby={`sp-${group}`}>
            <h3 id={`sp-${group}`} className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-gray-800 dark:text-white">{td(group)}</h3>
            <ul className="divide-y divide-slate-100 dark:divide-gray-800">
              {shown.filter((r) => r.group === group).map((rule) => <RuleRow key={rule.code} rule={rule} state={states[rule.code] ?? null} />)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function RuleRow({ rule, state }: { rule: Rule; state: State }) {
  const s = state && state !== "failed" ? state : null;
  const c = s?.counts;
  const figures: [string, number, string][] = c ? ([
    ["Would have done", c.would, "text-cyan-700 dark:text-cyan-300"], ["Done", c.done, "text-emerald-700 dark:text-emerald-300"],
    ["Left to a person", c.left, "text-amber-700 dark:text-amber-300"], ["Trying again", c.waiting, "text-slate-600 dark:text-gray-300"],
    ["To look at", c.toCheck, "text-rose-700 dark:text-rose-300"],
  ] as [string, number, string][]).filter(([, n]) => n > 0) : [];
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3">
      <span className="w-10 shrink-0 pt-0.5 text-xs font-semibold text-slate-400 tabular-nums" dir="ltr">{rule.code}</span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-800 dark:text-white">{td(rule.name)}</span>
          {state === null && <span className="text-xs text-slate-400">{td("Reading…")}</span>}
          {state === "failed" && <span className="text-xs text-slate-500" title={td("Not open to you, or the service isn't running")}>{td("Can't be read")}</span>}
          {s && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${MODE_TONE[s.mode]}`}>{td(MODE_WORD[s.mode])}</span>}
          {s?.stopped && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">{td("Switched off by itself")}</span>}
        </div>
        {s?.stopped && <p className="text-xs text-amber-700 dark:text-amber-300">{s.stopped}</p>}
        {s?.plain && <p className="text-xs text-slate-500">{td("Switch only, nothing is approved by it")}</p>}
        {figures.length > 0 && (
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
            {figures.map(([label, n, tone]) => <span key={label} className={tone}>{td(label)} <span className="font-semibold tabular-nums">{n}</span></span>)}
          </p>
        )}
        {s?.owner && s.mode !== "OFF" && <p className="text-xs text-slate-500">{td("Uses the rights of {name}", { name: s.owner })}</p>}
      </div>
      <Link to={rule.page} className="shrink-0 pt-0.5 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-300">{td("Open the page")}</Link>
    </li>
  );
}
