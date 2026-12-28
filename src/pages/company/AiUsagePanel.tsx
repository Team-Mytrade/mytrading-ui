// Company Settings → AI features, while AI is on: this month's uses against the plan's allowance, and calls and tokens by service.
import { useEffect, useState } from "react";
import axios from "axios";
import { formatDate, formatNumber } from "../../company/format";
import { pathWords } from "../../shortpaths/ShortPathDialog";

// Its own Arabic (the shared dictionary is edited by other work at the same time)
const tu = pathWords({
  "AI uses this month": "استخدامات الذكاء الاصطناعي هذا الشهر",
  "{used} of {limit} ({percent}%)": "{used} من {limit} ({percent}%)",
  "{used} · no limit": "{used} · بلا حد",
  "Your plan doesn't include AI features.": "لا تتضمن خطتك ميزات الذكاء الاصطناعي.",
  "{percent}% of this month's AI uses are used.": "استُخدم {percent}% من استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "All of this month's AI uses are used. AI features work again after the reset, or ask your provider for a larger allowance.":
    "استُنفدت كل استخدامات الذكاء الاصطناعي لهذا الشهر. تعود الميزات للعمل بعد التجديد، أو اطلب من مزوّدك حدًا أكبر.",
  "Resets on {date}": "يتجدد في {date}",
  "Tokens by service this month": "الرموز حسب الخدمة هذا الشهر",
  "Service": "الخدمة",
  "Uses": "الاستخدامات",
  "Failed": "فشلت",
  "Input tokens": "رموز الإدخال",
  "Output tokens": "رموز الإخراج",
  "Total": "الإجمالي",
  "Finance": "المالية",
  "Sales": "المبيعات",
  "Purchase": "المشتريات",
  "CRM": "إدارة علاقات العملاء",
  "Payroll": "الرواتب",
  "Products and names": "المنتجات والأسماء",
  "Other": "أخرى",
  "No AI uses yet this month.": "لا استخدامات للذكاء الاصطناعي هذا الشهر بعد.",
  "Could not load the tokens by service.": "تعذّر تحميل الرموز حسب الخدمة.",
  "The limit counts uses, not tokens. Failed calls don't count, and their tokens may be missing here.":
    "يُحسب الحد بالاستخدامات لا بالرموز. لا تُحسب المحاولات الفاشلة، وقد لا تظهر رموزها هنا.",
});

interface ServiceTotal { service: string; uses: number; failed: number; inputTokens: number; outputTokens: number }

const SERVICE_NAMES: Record<string, string> = {
  INVOICE: "Finance", SALES: "Sales", PURCHASE: "Purchase", CRM: "CRM", PAYROLL: "Payroll", COMMON: "Products and names",
};
const WARN_AT = 80;
const NUMBER_CELL = "whitespace-nowrap py-1.5 ps-2 text-end tabular-nums";

export default function AiUsagePanel({ used, limit, resetsOn }: { used: number; limit: number | null; resetsOn: string | null }) {
  const [rows, setRows] = useState<ServiceTotal[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    axios.get<ServiceTotal[]>("/v1/api/user/company/ai/usage/month").then((r) => setRows(r.data)).catch(() => setFailed(true));
  }, []);

  // Rounded down, so 100% only when none are left
  const percent = limit ? Math.min(100, Math.floor((used * 100) / limit)) : 0;
  const tone = percent >= 100 ? "bg-red-500" : percent >= WARN_AT ? "bg-amber-500" : "bg-[rgb(var(--brand-500,0_188_212))]";
  const sum = (key: "uses" | "failed" | "inputTokens" | "outputTokens") => (rows ?? []).reduce((total, r) => total + r[key], 0);
  const cells = (r: Omit<ServiceTotal, "service">) => [r.uses, r.failed, r.inputTokens, r.outputTokens]
    .map((n, i) => <td key={i} className={NUMBER_CELL}>{formatNumber(n, 0)}</td>);

  return (
    <div className="mt-3 text-xs text-slate-600 dark:text-gray-300">
      {limit === 0 ? <p>{tu("Your plan doesn't include AI features.")}</p> : (
        <>
          <div className="flex justify-between gap-3">
            <span>{tu("AI uses this month")}</span>
            <span>
              {limit == null ? tu("{used} · no limit", { used: formatNumber(used, 0) })
                : tu("{used} of {limit} ({percent}%)", { used: formatNumber(used, 0), limit: formatNumber(limit, 0), percent })}
            </span>
          </div>
          {limit != null && (
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800" role="progressbar" aria-valuenow={percent}
              aria-valuemin={0} aria-valuemax={100} aria-label={tu("AI uses this month")}>
              <div className={`h-full ${tone}`} style={{ width: `${percent}%` }} />
            </div>
          )}
          {percent >= WARN_AT && (
            <p role="status" className={`mt-1 font-semibold ${percent >= 100 ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`}>
              {percent >= 100
                ? tu("All of this month's AI uses are used. AI features work again after the reset, or ask your provider for a larger allowance.")
                : tu("{percent}% of this month's AI uses are used.", { percent })}
            </p>
          )}
          {limit != null && resetsOn && <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{tu("Resets on {date}", { date: formatDate(resetsOn) })}</p>}
        </>
      )}

      <h4 className="mt-4 font-semibold text-slate-900 dark:text-white">{tu("Tokens by service this month")}</h4>
      {failed && <p className="mt-1">{tu("Could not load the tokens by service.")}</p>}
      {rows?.length === 0 && <p className="mt-1">{tu("No AI uses yet this month.")}</p>}
      {rows && rows.length > 0 && (
        <div className="mt-1 overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-gray-700 dark:text-gray-400">
                <th scope="col" className="py-1.5 text-start align-bottom font-semibold">{tu("Service")}</th>
                {["Uses", "Failed", "Input tokens", "Output tokens"].map((h) => (
                  <th key={h} scope="col" className="py-1.5 ps-2 text-end align-bottom font-semibold">{tu(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.service} className="border-b border-slate-100 dark:border-gray-800">
                  <th scope="row" className="py-1.5 text-start font-normal">{tu(SERVICE_NAMES[r.service] ?? "Other")}</th>
                  {cells(r)}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold text-slate-900 dark:text-white">
                <th scope="row" className="py-1.5 text-start">{tu("Total")}</th>
                {cells({ uses: sum("uses"), failed: sum("failed"), inputTokens: sum("inputTokens"), outputTokens: sum("outputTokens") })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
        {tu("The limit counts uses, not tokens. Failed calls don't count, and their tokens may be missing here.")}
      </p>
    </div>
  );
}
