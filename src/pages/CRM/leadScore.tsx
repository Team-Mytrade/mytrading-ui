import { useEffect, useState } from "react";
import axios from "axios";
import { Gauge } from "lucide-react";
import { language, t } from "../../i18n/i18n";

// Lead scoring (smart check crm.lead-scoring): the CRM sends codes and figures, the wording is here so it reads in Arabic.

export interface ScoreReason { code: string; points: number; value: string | null; rate: number | null; samples: number | null }
export interface LeadScore { leadId: number; score: number; grade: "A" | "B" | "C"; reasons: ScoreReason[] }
export interface ScoreModel {
  learned: boolean; closed: number; won: number; wonPct: number; since: string;
  check: { tested: number; higherWonPct: number; lowerWonPct: number } | null;
}
export interface LeadScores { on: boolean; model: ScoreModel | null; scores: Record<number, LeadScore> }

const OFF: LeadScores = { on: false, model: null, scores: {} };

const AR: Record<string, string> = {
  Score: "التقييم",
  "Lead score": "تقييم العميل المحتمل",
  "Lead scoring": "تقييم العملاء المحتملين",
  "{n} of 100": "{n} من 100",
  "Source {value}: {rate}% of such leads became customers ({n})": "المصدر {value}: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "Country {value}: {rate}% of such leads became customers ({n})": "الدولة {value}: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "Expected value at or above your usual: {rate}% of such leads became customers ({n})": "القيمة المتوقعة عند المعتاد لديك أو أعلى: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "Expected value below your usual: {rate}% of such leads became customers ({n})": "القيمة المتوقعة أقل من المعتاد لديك: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "No expected value: {rate}% of such leads became customers ({n})": "بلا قيمة متوقعة: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "Company name given: {rate}% of such leads became customers ({n})": "اسم الشركة موجود: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "No company name: {rate}% of such leads became customers ({n})": "بلا اسم شركة: ‏{rate}% من أمثاله أصبحوا عملاء ({n})",
  "Source {value}": "المصدر {value}",
  "Expected value at or above your usual": "القيمة المتوقعة عند المعتاد لديك أو أعلى",
  "Expected value given": "القيمة المتوقعة موجودة",
  "Company name given": "اسم الشركة موجود",
  "no source": "بلا مصدر",
  "no country": "بلا دولة",
  "Has an email and a phone": "له بريد وهاتف",
  "No email or phone": "بلا بريد ولا هاتف",
  Qualified: "مؤهل",
  Contacted: "تم التواصل",
  "{n} tasks done or messages in the last 30 days": "مهام منجزة أو رسائل في آخر 30 يومًا: {n}",
  "Has an open deal": "له صفقة مفتوحة",
  "Not contacted in the {n} days since it came in": "لم يُتواصل معه منذ وصوله (الأيام: {n})",
  "Quiet for {n} days": "بلا تواصل (الأيام: {n})",
  "Learned from {n} leads won or lost in the last two years ({pct}% became customers).":
    "مستفاد من العملاء المحتملين المكسوبين أو الخاسرين في آخر سنتين: {n} (‏{pct}% أصبحوا عملاء).",
  "Starter points: fewer than 20 leads won or lost in the last two years ({n} so far).":
    "نقاط بداية: العملاء المحتملون المكسوبون أو الخاسرون في آخر سنتين أقل من 20 ({n} حتى الآن).",
  "Tried on the newest {n} closed leads: the better-scored half became customers {a}% of the time, the rest {b}%.":
    "جُرّب على أحدث العملاء المحتملين المغلقين ({n}): النصف الأعلى تقييمًا أصبح عملاء بنسبة {a}%، والباقي {b}%.",
  "Starts at 50. Fixed rules; nothing is sent to an AI.": "يبدأ من 50. قواعد ثابتة؛ لا يُرسل شيء إلى ذكاء اصطناعي.",
  "No score: the lead is won or lost.": "لا تقييم: العميل المحتمل مكسوب أو خاسر.",
};

/** Like t(), with lead scoring's own Arabic first. */
export const ls = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** Scores for every open lead the person may see; OFF while loading, when switched off or when they can't be read. */
export function useLeadScores(reloadKey?: unknown): LeadScores {
  const [data, setData] = useState<LeadScores>(OFF);
  useEffect(() => {
    let live = true;
    axios.get<LeadScores>("/v1/api/crm/leads/scores").then((r) => live && setData(r.data ?? OFF)).catch(() => live && setData(OFF));
    return () => { live = false; };
  }, [reloadKey]);
  return data;
}

const learnedText: Record<string, string> = {
  USUAL_OR_MORE: "Expected value at or above your usual: {rate}% of such leads became customers ({n})",
  BELOW_USUAL: "Expected value below your usual: {rate}% of such leads became customers ({n})",
  NONE: "No expected value: {rate}% of such leads became customers ({n})",
  yes: "Company name given: {rate}% of such leads became customers ({n})",
  no: "No company name: {rate}% of such leads became customers ({n})",
};

/** One reason in words. source / country: the lead's own text (the server sends it lower-cased). */
export function reasonText(r: ScoreReason, lead?: { source?: string | null; country?: string | null }): string {
  const n = r.value ?? "";
  const learned = r.rate != null;
  switch (r.code) {
    case "SOURCE": {
      const value = lead?.source?.trim() || n || ls("no source");
      return learned ? ls("Source {value}: {rate}% of such leads became customers ({n})", { value, rate: r.rate ?? 0, n: r.samples ?? 0 }) : ls("Source {value}", { value });
    }
    case "COUNTRY": {
      const value = lead?.country?.trim() || n || ls("no country");
      return ls("Country {value}: {rate}% of such leads became customers ({n})", { value, rate: r.rate ?? 0, n: r.samples ?? 0 });
    }
    case "VALUE":
      return learned ? ls(learnedText[n] ?? learnedText.NONE, { rate: r.rate ?? 0, n: r.samples ?? 0 })
        : ls(n === "USUAL_OR_MORE" ? "Expected value at or above your usual" : "Expected value given");
    case "COMPANY":
      return learned ? ls(learnedText[n] ?? learnedText.no, { rate: r.rate ?? 0, n: r.samples ?? 0 }) : ls("Company name given");
    case "CONTACT_BOTH": return ls("Has an email and a phone");
    case "CONTACT_NONE": return ls("No email or phone");
    case "QUALIFIED": return ls("Qualified");
    case "CONTACTED": return ls("Contacted");
    case "TOUCHES": return ls("{n} tasks done or messages in the last 30 days", { n });
    case "OPEN_DEAL": return ls("Has an open deal");
    case "NEVER_CONTACTED": return ls("Not contacted in the {n} days since it came in", { n });
    case "QUIET": return ls("Quiet for {n} days", { n });
    default: return r.code;
  }
}

const GRADE: Record<LeadScore["grade"], string> = {
  A: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  B: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  C: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300",
};

/** A list cell: grade and score; the biggest reasons on hover. */
export function LeadGradeCell({ s, lead }: { s?: LeadScore; lead?: { source?: string | null; country?: string | null } }) {
  if (!s) return <span className="text-slate-400">—</span>;
  const why = s.reasons.slice(0, 4).map((r) => `${r.points > 0 ? "+" : ""}${r.points} ${reasonText(r, lead)}`).join("\n");
  return (
    <span data-lead-grade={s.grade} title={why} className="inline-flex items-center gap-1.5 text-xs">
      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-bold ${GRADE[s.grade]}`}>{s.grade}</span>
      <span className="tabular-nums text-slate-600 dark:text-gray-300">{s.score}</span>
    </span>
  );
}

/** One lead's score with every reason, and how the points were made. Nothing when lead scoring is off. */
export function LeadScorePanel({ data, lead }: { data: LeadScores; lead: { id: number; source?: string | null; country?: string | null; status?: string } }) {
  if (!data.on || !data.model) return null;
  const s = data.scores[lead.id];
  const m = data.model;
  return (
    <section data-lead-score className="mt-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-[#272727]">
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-white">
        <Gauge className="h-4 w-4 text-cyan-600" aria-hidden="true" />{ls("Lead score")}
        {s && <span className={`ms-auto rounded-full px-2 py-0.5 text-xs font-bold ${GRADE[s.grade]}`}>{s.grade} · {ls("{n} of 100", { n: s.score })}</span>}
      </h4>
      {!s ? (
        <p className="text-xs text-slate-500">{ls("No score: the lead is won or lost.")}</p>
      ) : (
        <ul className="space-y-1">
          {s.reasons.map((r, i) => (
            <li key={`${r.code}-${i}`} className="flex items-start gap-2 text-xs text-slate-700 dark:text-gray-200">
              <span dir="ltr" className={`w-8 shrink-0 text-end font-semibold tabular-nums ${r.points > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                {r.points > 0 ? "+" : ""}{r.points}
              </span>
              <span>{reasonText(r, lead)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">
        {ls("Starts at 50. Fixed rules; nothing is sent to an AI.")}{" "}
        {m.learned
          ? ls("Learned from {n} leads won or lost in the last two years ({pct}% became customers).", { n: m.closed, pct: m.wonPct })
          : ls("Starter points: fewer than 20 leads won or lost in the last two years ({n} so far).", { n: m.closed })}
        {m.check && <>{" "}{ls("Tried on the newest {n} closed leads: the better-scored half became customers {a}% of the time, the rest {b}%.", { n: m.check.tested, a: m.check.higherWonPct, b: m.check.lowerWonPct })}</>}
      </p>
    </section>
  );
}
