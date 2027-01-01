import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { SearchCheck } from "lucide-react";
import { language, t } from "../../i18n/i18n";
import { formatMoney } from "../../company/format";
import { INVOICE_API } from "../Invoice/invoiceShared";
import ReturnNote from "./ReturnNote";

// Return review (smart check tax.return-review): the server sends kinds, boxes and figures, the wording is here so it reads in Arabic.

type Box = "STANDARD_SALES" | "ZERO_RATED_SALES" | "EXEMPT_SALES" | "REVERSE_CHARGE_SALES" | "CREDIT_NOTES" | "PURCHASES" | "REVERSE_CHARGE_PURCHASES" | "NET_VAT";
export interface ReviewDriver { type: "INVOICE" | "CREDIT_NOTE" | "BILL"; id: number; number: string | null; date: string; party: string | null; taxable: number; vat: number }
export interface ReviewFinding { kind: "UP" | "DOWN" | "NEW" | "REFUND" | "RATE"; box: Box; value: number; usual: number; drivers: ReviewDriver[] }
export interface ReturnReview { on: boolean; from: string; to: string; past: { from: string; to: string }[]; minimum: number | null; findings: ReviewFinding[] }

const AR: Record<string, string> = {
  "Before you file": "قبل تقديم الإقرار",
  "Nothing unusual against your past returns.": "لا شيء غير معتاد مقارنة بإقراراتك السابقة.",
  "Fewer than two past returns with documents: nothing to compare with yet.": "أقل من إقرارين سابقين فيهما مستندات: لا شيء للمقارنة بعد.",
  "Standard-rated supplies": "التوريدات الخاضعة للنسبة الأساسية",
  "Zero-rated supplies": "التوريدات الخاضعة للنسبة الصفرية",
  "Exempt supplies": "التوريدات المعفاة",
  "Supplies under reverse charge": "التوريدات الخاضعة للاحتساب العكسي",
  "Credit notes issued": "الإشعارات الدائنة الصادرة",
  "Input VAT on expenses": "ضريبة المدخلات على المصروفات",
  "Imports and services under reverse charge": "الواردات والخدمات الخاضعة للاحتساب العكسي",
  "Net VAT": "صافي الضريبة",
  "{box}: {value}, usually {usual}: up by more than half.": "{box}: {value}، والمعتاد {usual}: ارتفاع بأكثر من النصف.",
  "{box}: {value}, usually {usual}: down by more than half.": "{box}: {value}، والمعتاد {usual}: انخفاض بأكثر من النصف.",
  "{box}: {value}, usually nothing.": "{box}: {value}، والمعتاد لا شيء.",
  "Net VAT is refundable ({value}), usually payable ({usual}).": "صافي الضريبة مستردّ ({value})، والمعتاد مستحق الدفع ({usual}).",
  "VAT on standard-rated supplies is {value}% of their value, usually {usual}%: check the tax codes on these invoices.":
    "الضريبة على التوريدات الخاضعة للنسبة الأساسية {value}% من قيمتها، والمعتاد {usual}%: راجع رموز الضريبة في هذه الفواتير.",
  "Largest documents": "أكبر المستندات",
  "Compared with {count} past returns (the four periods before and the same period last year, those with documents), the middle figure of each box. Changes under {min} are left out. Fixed rules, without AI.":
    "مقارنة بـ {count} من الإقرارات السابقة (الفترات الأربع السابقة ونفس الفترة من العام الماضي، التي فيها مستندات)، بالرقم الأوسط لكل خانة. يُستبعد التغيّر الأقل من {min}. قواعد ثابتة، بلا ذكاء اصطناعي.",
};

/** Like t(), with the return review's own Arabic first. */
export const rr = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const BOX: Record<Box, string> = {
  STANDARD_SALES: "Standard-rated supplies", ZERO_RATED_SALES: "Zero-rated supplies", EXEMPT_SALES: "Exempt supplies",
  REVERSE_CHARGE_SALES: "Supplies under reverse charge", CREDIT_NOTES: "Credit notes issued", PURCHASES: "Input VAT on expenses",
  REVERSE_CHARGE_PURCHASES: "Imports and services under reverse charge", NET_VAT: "Net VAT",
};
const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0));
// Only invoices open by id; bills and credit notes show their number
const LINK: Partial<Record<ReviewDriver["type"], (id: number) => string>> = { INVOICE: (id) => `/invoices?invoiceId=${id}` };

export const findingText = (f: ReviewFinding): string => {
  const box = rr(BOX[f.box]);
  if (f.kind === "RATE") return rr("VAT on standard-rated supplies is {value}% of their value, usually {usual}%: check the tax codes on these invoices.", { value: f.value, usual: f.usual });
  if (f.kind === "REFUND") return rr("Net VAT is refundable ({value}), usually payable ({usual}).", { value: money(Math.abs(f.value)), usual: money(f.usual) });
  if (f.kind === "NEW") return rr("{box}: {value}, usually nothing.", { box, value: money(f.value) });
  return rr(f.kind === "UP" ? "{box}: {value}, usually {usual}: up by more than half." : "{box}: {value}, usually {usual}: down by more than half.",
    { box, value: money(f.value), usual: money(f.usual) });
};

/** The review for the period; null while loading or when it couldn't be read (the page then shows nothing of it). */
export const useReturnReview = (from: string, to: string): ReturnReview | null => {
  const [review, setReview] = useState<ReturnReview | null>(null);
  useEffect(() => {
    setReview(null);
    if (!from || !to || to < from) return;
    let live = true;
    axios.get<ReturnReview>(`${INVOICE_API}/vat-return/review`, { params: { from, to } })
      .then((r) => live && setReview(r.data)).catch(() => live && setReview(null));
    return () => { live = false; };
  }, [from, to]);
  return review;
};

export const ReturnReviewPanel: React.FC<{ review: ReturnReview | null }> = ({ review }) => {
  if (!review?.on) return null;
  const short = review.minimum == null;
  return (
    <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm dark:border-amber-900 dark:bg-amber-950/20" data-testid="return-review" role={review.findings.length ? "alert" : undefined}>
      <h2 className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200"><SearchCheck className="h-4 w-4" /> {rr("Before you file")}</h2>
      {short ? (
        <p className="text-slate-600 dark:text-gray-300">{rr("Fewer than two past returns with documents: nothing to compare with yet.")}</p>
      ) : review.findings.length === 0 ? (
        <p className="text-emerald-700">{rr("Nothing unusual against your past returns.")}</p>
      ) : (
        <ul className="space-y-1.5">
          {review.findings.map((f) => (
            <li key={f.kind + f.box} className="text-slate-800 dark:text-gray-100">
              {f.drivers.length === 0 ? <p>{findingText(f)}</p> : (
                <details>
                  <summary className="cursor-pointer">{findingText(f)}</summary>
                  <p className="mt-1 ps-4 text-xs font-semibold text-slate-500">{rr("Largest documents")}</p>
                  <ul className="space-y-0.5 ps-4 text-xs">
                    {f.drivers.map((d) => (
                      <li key={d.type + d.id} className="flex flex-wrap gap-2">
                        {LINK[d.type]
                          ? <Link className="font-medium text-cyan-700 hover:underline" to={LINK[d.type]!(d.id)}>{d.number ?? `#${d.id}`}</Link>
                          : <span className="font-medium">{d.number ?? `#${d.id}`}</span>}
                        <span className="text-slate-500">{d.date}</span>
                        <span>{d.party ?? ""}</span>
                        <span>{money(d.taxable)}</span>
                        <span className="font-semibold">{t("VAT")} {money(d.vat)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {!short && (
        <p className="text-xs text-slate-500">
          {rr("Compared with {count} past returns (the four periods before and the same period last year, those with documents), the middle figure of each box. Changes under {min} are left out. Fixed rules, without AI.",
            { count: review.past.length, min: money(review.minimum) })}
        </p>
      )}
      {review.findings.length > 0 && <ReturnNote key={JSON.stringify(review)} asked={{ kind: "VAT", from: review.from, to: review.to }} />}
    </section>
  );
};
