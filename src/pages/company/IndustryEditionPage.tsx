import { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Factory, Loader2, MinusCircle, PackagePlus, XCircle } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import {
  addedForAudit, apply, EDITIONS, et, RECORD_NAMES, INDUSTRY_NAMES, industryApi, plan, readExisting,
  type ApplyResult, type Existing, type Industry, type PlanItem,
} from "../../company/editions/editions";
import { setIndustryView, useIndustry } from "../../company/editions/useIndustry";

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Industry edition": "إصدار القطاع",
  "Your industry": "قطاعك",
  "General (no edition)": "عام (بدون إصدار)",
  "Building materials": "مواد البناء",
  "Electrical and cable": "الكهرباء والكابلات",
  "FMCG and food": "السلع الاستهلاكية والأغذية",
  "Coming next": "قريبًا",
  "Help, unit suggestions and the ready dashboard follow the industry. Choosing it changes nothing else.":
    "تتبع المساعدة واقتراحات الوحدات واللوحة الجاهزة القطاع. اختياره لا يغير أي شيء آخر.",
  "What the edition adds": "ما يضيفه الإصدار",
  "Nothing is changed or removed. What is already there (same code or name) is left as it is, so the edition can be applied again.":
    "لا يُغيَّر أو يُحذف شيء. ما هو موجود مسبقًا (بنفس الرمز أو الاسم) يبقى كما هو، لذا يمكن تطبيق الإصدار مرة أخرى.",
  "Product categories": "فئات المنتجات",
  "Product attributes": "خصائص المنتجات",
  "Attributes": "الخصائص",
  "Price lists": "قوائم الأسعار",
  "Charge items": "بنود الرسوم",
  "Saved reports": "التقارير المحفوظة",
  "Dashboard": "لوحة المعلومات",
  "Units offered on each product": "الوحدات المقترحة على كل منتج",
  "New": "جديد",
  "Already there": "موجود",
  "Can't check": "تعذر التحقق",
  "Apply the edition": "تطبيق الإصدار",
  "Applying… {done} of {total}": "جارٍ التطبيق… {done} من {total}",
  "Nothing new to add": "لا جديد لإضافته",
  "Added": "تمت الإضافة",
  "Not added": "لم تتم الإضافة",
  "Set these yourself": "اضبط هذه بنفسك",
  "Open the dashboard": "فتح اللوحة",
  "Only a Tenant Administrator can choose the industry and apply an edition.": "فقط مسؤول الشركة يمكنه اختيار القطاع وتطبيق الإصدار.",
  "The industry is saved": "تم حفظ القطاع",
  "Applied editions: {list}": "الإصدارات المطبقة: {list}",
  "Checking what is already there…": "جارٍ التحقق مما هو موجود…",
  "This edition is planned and not built yet.": "هذا الإصدار مخطط له ولم يُبنَ بعد.",
  "Shared with everyone in the company who may read its data.": "مشتركة مع كل من في الشركة يحق له قراءة بياناتها.",
  "The edition is applied": "تم تطبيق الإصدار",
};
const te = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return et(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const GROUPS: { kind: PlanItem["kind"]; title: string }[] = [
  { kind: "category", title: "Product categories" },
  { kind: "field", title: "Attributes" },
  { kind: "priceList", title: "Price lists" },
  { kind: "charge", title: "Charge items" },
  { kind: "report", title: "Saved reports" },
  { kind: "dashboard", title: "Dashboard" },
];

const INDUSTRIES: Industry[] = ["BUILDING_MATERIALS", "ELECTRICAL", "FMCG"];

/**
 * Industry edition (LEAD-16): the administrator chooses the company's industry, sees what its edition adds and
 * applies it. Everything is added through the pages' own APIs as them; nothing is changed or removed.
 */
export default function IndustryEditionPage() {
  const navigate = useNavigate();
  const { access } = useContext(AuthContext);
  const allowed = hasPermission(access, "USERS:ADMIN");
  const view = useIndustry();
  const [chosen, setChosen] = useState<Industry | null | undefined>(undefined);
  const [existing, setExisting] = useState<{ existing: Existing; blocked: Set<PlanItem["kind"]> } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [saving, setSaving] = useState(false);

  const industry = chosen === undefined ? view?.industry ?? null : chosen;
  const edition = industry ? EDITIONS[industry] : undefined;

  useEffect(() => {
    if (!allowed || !edition) return;
    let live = true;
    setExisting(null);
    readExisting().then((e) => live && setExisting(e));
    return () => { live = false; };
  }, [allowed, edition, result]);

  const items = useMemo(() => (edition && existing ? plan(edition, existing.existing, existing.blocked) : []), [edition, existing]);
  const newCount = items.filter((i) => !i.exists && !i.blocked).length;

  const choose = async (next: Industry | null) => {
    setChosen(next);
    setResult(null);
    setSaving(true);
    try {
      setIndustryView(await industryApi.choose(next));
      ToasterService.success(te("The industry is saved"));
    } catch (e) {
      ToasterService.error(t(errorText(e, "Could not save")));
    } finally {
      setSaving(false);
    }
  };

  const run = async () => {
    if (!edition || !existing) return;
    setProgress({ done: 0, total: 1 });
    try {
      const outcome = await apply(edition, existing.existing, (done, total) => setProgress({ done, total }));
      try {
        setIndustryView(await industryApi.applied(edition.industry, addedForAudit(outcome.added)));
      } catch { /* the audit line is lost; what was added stays */ }
      setResult(outcome);
      ToasterService.success(te("The edition is applied"));
    } finally {
      setProgress(null);
    }
  };

  if (!allowed) {
    return (
      <>
        <PageMeta title={te("Industry edition")} description="Industry edition" />
        <PageBreadcrumb pageTitle={te("Industry edition")} />
        <div className={PAGE_BODY}><div className={`${CARD} p-6 text-sm text-slate-500`}>{te("Only a Tenant Administrator can choose the industry and apply an edition.")}</div></div>
      </>
    );
  }

  const badge = (item: PlanItem) => item.blocked
    ? <span className="inline-flex items-center gap-1 text-[11px] text-slate-400"><MinusCircle className="h-3.5 w-3.5" />{te("Can't check")}</span>
    : item.exists
      ? <span className="inline-flex items-center gap-1 text-[11px] text-slate-500"><CheckCircle2 className="h-3.5 w-3.5" />{te("Already there")}</span>
      : <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">{te("New")}</span>;

  return (
    <>
      <PageMeta title={te("Industry edition")} description="Industry edition" />
      <PageBreadcrumb pageTitle={te("Industry edition")} />
      <div className={PAGE_BODY}>
        <div className="space-y-4">
          <section className={`${CARD} p-4`}>
            <div className="flex items-center gap-2">
              <Factory className="h-4 w-4 text-[rgb(var(--brand-600,0_151_167))]" />
              <h2 className={CARD_TITLE}>{te("Your industry")}</h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{te("Help, unit suggestions and the ready dashboard follow the industry. Choosing it changes nothing else.")}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {[null, ...INDUSTRIES].map((key) => {
                const built = key === null || !!EDITIONS[key];
                const active = industry === key;
                return (
                  <button key={key ?? "GENERAL"} type="button" disabled={saving || !built || progress !== null}
                    onClick={() => choose(key)}
                    className={`rounded-lg border px-3 py-2 text-start text-sm transition ${active
                      ? "border-cyan-500 bg-cyan-50 font-semibold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200"
                      : "border-slate-200 hover:border-cyan-300 dark:border-gray-700"} ${built ? "" : "cursor-not-allowed opacity-50"}`}>
                    {te(key ? INDUSTRY_NAMES[key] : "General (no edition)")}
                    {!built && <span className="ms-2 text-[11px] font-normal text-slate-400">{te("Coming next")}</span>}
                  </button>
                );
              })}
            </div>
            {!!view?.editions?.length && (
              <p className="mt-3 text-xs text-slate-500">{te("Applied editions: {list}", { list: view.editions.map((e) => te(INDUSTRY_NAMES[e])).join(", ") })}</p>
            )}
          </section>

          {industry && !edition && <div className={`${CARD} p-4 text-sm text-slate-500`}>{te("This edition is planned and not built yet.")}</div>}

          {edition && (
            <section className={`${CARD} p-4`}>
              <div className="flex items-center gap-2">
                <PackagePlus className="h-4 w-4 text-[rgb(var(--brand-600,0_151_167))]" />
                <h2 className={CARD_TITLE}>{te("What the edition adds")}: {te(edition.title)}</h2>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{et(edition.summary)}</p>
              <p className="mt-1 text-xs text-slate-500">{te("Nothing is changed or removed. What is already there (same code or name) is left as it is, so the edition can be applied again.")}</p>

              {!existing ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{te("Checking what is already there…")}</p>
              ) : (
                <div className="mt-4 grid gap-x-8 gap-y-4 xl:grid-cols-2">
                  {GROUPS.map((g) => {
                    const list = items.filter((i) => i.kind === g.kind);
                    return list.length === 0 ? null : (
                      <div key={g.kind}>
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{te(g.title)}</h3>
                        {(g.kind === "report" || g.kind === "dashboard") && <p className="text-[11px] text-slate-400">{te("Shared with everyone in the company who may read its data.")}</p>}
                        <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
                          {list.map((i) => (
                            <li key={i.kind + i.name + (i.record ?? "")} className="flex items-start justify-between gap-3 py-1.5 text-sm">
                              <span className="min-w-0"><span className="text-slate-800 dark:text-gray-100">{et(i.name)}</span>{i.record && i.record !== "PRODUCT" && <span className="ms-2 text-xs text-slate-500">· {et(RECORD_NAMES[i.record])}</span>}
                                {i.detail && <span className="block truncate text-xs text-slate-500">{et(i.detail)}</span>}</span>
                              {badge(i)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{te("Units offered on each product")}</h3>
                    <ul className="mt-1 grid gap-1 text-sm sm:grid-cols-2">
                      {edition.units.map((u) => <li key={u.unit + u.base} className="text-slate-700 dark:text-gray-200"><b>{u.unit}</b> <span className="text-xs text-slate-500">{et(u.note)}</span></li>)}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 xl:col-span-2">
                    <button type="button" className={PRIMARY_BUTTON} disabled={progress !== null || newCount === 0} onClick={run}>
                      {progress ? <><Loader2 className="h-4 w-4 animate-spin" />{te("Applying… {done} of {total}", progress)}</>
                        : newCount === 0 ? te("Nothing new to add") : <>{te("Apply the edition")} ({newCount})</>}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {edition && result && (
            <section className={`${CARD} space-y-3 p-4`}>
              <h2 className={CARD_TITLE}>{te("Added")}</h2>
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {GROUPS.map((g) => <li key={g.kind}>{te(g.title)}: <b>{result.added[g.kind]}</b></li>)}
              </ul>
              {result.failed.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-rose-600">{te("Not added")}</h3>
                  <ul className="mt-1 space-y-1 text-sm">
                    {result.failed.map((f) => <li key={f.name} className="flex gap-2"><XCircle className="mt-0.5 h-4 w-4 flex-none text-rose-500" />{et(f.name)}: <span className="text-slate-500">{et(f.reason)}</span></li>)}
                  </ul>
                </div>
              )}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{te("Set these yourself")}</h3>
                <ul className="mt-1 space-y-2">
                  {edition.suggestions.map((s) => (
                    <li key={s.route} className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700 dark:text-gray-200">
                      <span className="min-w-0 flex-1">{et(s.text)}</span>
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => navigate(s.route)}>{et(s.action)} <ArrowRight className="h-4 w-4 rtl:rotate-180" /></button>
                    </li>
                  ))}
                </ul>
              </div>
              <button type="button" className={PRIMARY_BUTTON} onClick={() => navigate("/custom-dashboards")}>{te("Open the dashboard")} <ArrowRight className="h-4 w-4 rtl:rotate-180" /></button>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
