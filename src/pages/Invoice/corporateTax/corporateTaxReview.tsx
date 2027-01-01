// Smart check tax.return-review on a Corporate Tax return: the server sends kinds and figures, the wording is here so it reads in Arabic.
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { SearchCheck } from "lucide-react";
import { formatAmount, formatDate } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";
import { rr } from "../../reports/returnReview";
import ReturnNote from "../../reports/ReturnNote";
import { CT_API, CtReturn, KIND_LABELS, QUIET } from "./corporateTaxShared";

type Kind = "TWICE" | "BACKWARDS" | "INSIDE" | "TREATMENT" | "ADJUSTMENT_GONE" | "RELIEF" | "UP" | "DOWN" | "NEW" | "GONE" | "MARGIN";
interface Posting { entryId: number; number: string | null; date: string; text: string | null; amount: number }
interface Finding {
  kind: Kind; taxKind: string | null; was: string | null; accountId: number | null; account: string | null; value: number | null; usual: number | null; postings: Posting[];
}
interface Review { on: boolean; running: boolean; beforeFrom: string | null; beforeTo: string | null; minimum: number | null; left: number; findings: Finding[] }

const AR: Record<string, string> = {
  "Nothing looks wrong by these checks.": "لا يظهر خطأ في هذه الفحوص.",
  "“{was}” ({value}) seems to be counted twice: “{account}” is already treated as “{kind}” for the same amount.":
    "يبدو أن «{was}» ({value}) محسوبة مرتين: «{account}» معاملة أصلًا كـ«{kind}» بالمبلغ نفسه.",
  "{account} is an income account, but ends at {value}: check whether something was posted to the wrong side.":
    "{account} حساب دخل، لكن رصيده في الفترة {value}: تحقق هل رُحّل شيء إلى الجانب الخطأ.",
  "{account} is a cost account, but ends at {value}: check whether something was posted to the wrong side.":
    "{account} حساب تكلفة، لكن رصيده في الفترة {value}: تحقق هل رُحّل شيء إلى الجانب الخطأ.",
  "{account} is deducted in full, but {value} of it looks like “{kind}”. If so, add an adjustment for that part.":
    "يُخصم {account} بالكامل، لكن {value} منه يبدو «{kind}». إن كان كذلك فأضف تسوية لهذا الجزء.",
  "{account} ({value}) was “{was}” in the last filed return and is “{kind}” now.": "كان {account} ({value}) «{was}» في آخر إقرار مُقدَّم، وهو الآن «{kind}».",
  "The last return adjusted {usual} for “{kind}” ({account}); this one has nothing for it.": "عدّل الإقرار السابق {usual} لـ«{kind}» ({account})، ولا شيء له في هذا الإقرار.",
  "Small Business Relief is possible for this period but not chosen; the tax is {value} without it. With it, a loss of the period isn't carried forward.":
    "تسهيلات الأعمال الصغيرة ممكنة لهذه الفترة ولم تُختر؛ والضريبة من دونها {value}. ومعها لا تُرحَّل خسارة الفترة.",
  "{account}: {value}, {usual} the period before: up by more than half.": "{account}: {value}، وكان {usual} في المدة السابقة: ارتفاع بأكثر من النصف.",
  "{account}: {value}, {usual} the period before: down by more than half.": "{account}: {value}، وكان {usual} في المدة السابقة: انخفاض بأكثر من النصف.",
  "{account}: {value}, nothing the period before.": "{account}: {value}، ولا شيء في المدة السابقة.",
  "{account}: nothing, {usual} the period before. Check that everything is booked.": "{account}: لا شيء، وكان {usual} في المدة السابقة. تحقق أن كل شيء مُرحَّل.",
  "Profit is {value}% of the sales, {usual}% the period before.": "الربح {value}% من المبيعات، وكان {usual}% في المدة السابقة.",
  "Largest entries": "أكبر القيود",
  "One more account changed as much.": "وتغيّر حساب آخر بهذا القدر.",
  "{count} more accounts changed as much.": "وتغيّرت حسابات أخرى بهذا القدر: {count}.",
  "The period isn't over, so nothing is said to be low yet.": "لم تنتهِ الفترة بعد، فلا يُقال عن شيء إنه منخفض.",
  "Accounts are compared with {from} – {to}. Changes under {min}, and costs that only moved with the sales, are left out.":
    "تُقارن الحسابات بالمدة {from} – {to}. ويُستبعد التغيّر الأقل من {min}، والتكاليف التي تحركت مع المبيعات فقط.",
  "The books don't cover the time before this period, so the accounts aren't compared.": "لا تغطي الدفاتر المدة السابقة لهذه الفترة، فلا تُقارن الحسابات.",
  "Fixed rules, without AI. It changes nothing.": "قواعد ثابتة، بلا ذكاء اصطناعي. ولا يغيّر شيئًا.",
};
const tr = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return rr(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

// Figures keep their own direction inside an Arabic sentence
const money = (v: number | null) => `\u2066${formatAmount(Number(v ?? 0))}\u2069`;
const kindName = (kind: string | null) => (kind ? t(KIND_LABELS[kind] ?? kind) : "");

const SENTENCES: Record<Exclude<Kind, "BACKWARDS">, string> = {
  TWICE: "“{was}” ({value}) seems to be counted twice: “{account}” is already treated as “{kind}” for the same amount.",
  INSIDE: "{account} is deducted in full, but {value} of it looks like “{kind}”. If so, add an adjustment for that part.",
  TREATMENT: "{account} ({value}) was “{was}” in the last filed return and is “{kind}” now.",
  ADJUSTMENT_GONE: "The last return adjusted {usual} for “{kind}” ({account}); this one has nothing for it.",
  RELIEF: "Small Business Relief is possible for this period but not chosen; the tax is {value} without it. With it, a loss of the period isn't carried forward.",
  UP: "{account}: {value}, {usual} the period before: up by more than half.",
  DOWN: "{account}: {value}, {usual} the period before: down by more than half.",
  NEW: "{account}: {value}, nothing the period before.",
  GONE: "{account}: nothing, {usual} the period before. Check that everything is booked.",
  MARGIN: "Profit is {value}% of the sales, {usual}% the period before.",
};

const sentence = (f: Finding): string => {
  if (f.kind === "MARGIN") return tr(SENTENCES.MARGIN, { value: Number(f.value), usual: Number(f.usual) });
  const vars = {
    account: `\u2068${f.account ?? ""}\u2069`, value: money(f.value), usual: money(f.usual), kind: kindName(f.taxKind),
    // The adjustment's own words, or a treatment
    was: f.kind === "TREATMENT" ? kindName(f.was) : f.was ?? "",
  };
  if (f.kind === "BACKWARDS") {
    return tr(f.taxKind === "INCOME" ? "{account} is an income account, but ends at {value}: check whether something was posted to the wrong side."
      : "{account} is a cost account, but ends at {value}: check whether something was posted to the wrong side.", vars);
  }
  return tr(SENTENCES[f.kind], vars);
};

/** "Before you file" on a draft return; reads again when the return changes. Shows nothing when the check is off or couldn't be read. */
const CorporateTaxReview: React.FC<{ view: CtReturn }> = ({ view }) => {
  const [review, setReview] = useState<Review | null>(null);
  useEffect(() => {
    if (view.status !== "DRAFT") {
      setReview(null);
      return;
    }
    let live = true;
    axios.get<Review>(`${CT_API}/returns/${view.id}/review`, QUIET)
      .then(({ data }) => live && setReview(Array.isArray(data?.findings) ? data : null)).catch(() => live && setReview(null));
    return () => { live = false; };
  }, [view]);

  if (!review?.on) return null;
  return (
    <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm dark:border-amber-900 dark:bg-amber-950/20" data-testid="corporate-tax-review">
      <h3 className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200"><SearchCheck className="h-4 w-4" /> {tr("Before you file")}</h3>
      {review.findings.length === 0 ? (
        <p className="text-emerald-700 dark:text-emerald-400">{tr("Nothing looks wrong by these checks.")}</p>
      ) : (
        <ul className="space-y-1.5">
          {review.findings.map((f, i) => (
            <li key={`${f.kind}-${f.taxKind}-${f.accountId}-${i}`} className="text-slate-800 dark:text-gray-100">
              {f.postings.length === 0 ? <p>{sentence(f)} <LedgerLink finding={f} /></p> : (
                <details>
                  <summary className="cursor-pointer">{sentence(f)}</summary>
                  <p className="mt-1 ps-4 text-xs font-semibold text-slate-500 dark:text-gray-400">{tr("Largest entries")}</p>
                  <ul className="space-y-0.5 ps-4 text-xs">
                    {f.postings.map((p) => (
                      <li key={p.entryId} className="flex flex-wrap gap-2">
                        <span className="font-medium">{p.number ?? `#${p.entryId}`}</span>
                        <span className="text-slate-500 dark:text-gray-400">{formatDate(p.date)}</span>
                        <bdi>{p.text ?? ""}</bdi>
                        <bdi dir="ltr" className="font-semibold">{formatAmount(p.amount)}</bdi>
                      </li>
                    ))}
                    <li><LedgerLink finding={f} /></li>
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {[
          review.left === 1 && tr("One more account changed as much."),
          review.left > 1 && tr("{count} more accounts changed as much.", { count: review.left }),
          review.running && tr("The period isn't over, so nothing is said to be low yet."),
          review.beforeFrom && review.beforeTo
            ? tr("Accounts are compared with {from} – {to}. Changes under {min}, and costs that only moved with the sales, are left out.",
              { from: formatDate(review.beforeFrom), to: formatDate(review.beforeTo), min: money(review.minimum) })
            : tr("The books don't cover the time before this period, so the accounts aren't compared."),
          tr("Fixed rules, without AI. It changes nothing."),
        ].filter(Boolean).join(" ")}
      </p>
      {review.findings.length > 0 && <ReturnNote key={`${view.id} ${JSON.stringify(review)}`} asked={{ kind: "CORPORATE_TAX", id: view.id }} />}
    </section>
  );
};

const LedgerLink: React.FC<{ finding: Finding }> = ({ finding }) =>
  finding.accountId ? (
    <Link to="/generalLedger" state={{ accountId: finding.accountId }} className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400">{t("General Ledger")}</Link>
  ) : null;

export default CorporateTaxReview;
