// Smart check tax.return-review on GST Returns: the server sends kinds, boxes and figures, the wording is here so it reads in Arabic.
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { SearchCheck } from "lucide-react";
import { INVOICE_API, dateLabel, money } from "../../Invoice/invoiceShared";
import { rr } from "../returnReview";
import ReturnNote from "../ReturnNote";
import { language } from "../../../i18n/i18n";

type Box = "REGISTERED_SALES" | "UNREGISTERED_SALES" | "ZERO_RATED_SALES" | "NIL_SALES" | "REVERSE_CHARGE_SALES" | "CREDIT_NOTES" | "INPUT_TAX" | "REVERSE_CHARGE_PURCHASES" | "NET_TAX";
interface Driver { type: "INVOICE" | "CREDIT_NOTE" | "BILL"; id: number | null; number: string | null; date: string | null; party: string | null; taxable: number; tax: number }
interface Finding { kind: "UP" | "DOWN" | "NEW" | "CREDIT" | "RATE"; box: Box | null; name: string | null; value: number; usual: number; drivers: Driver[] }
export interface GstReview { on: boolean; running: boolean; past: string[]; minimum: number | null; findings: Finding[] }

const AR: Record<string, string> = {
  "Against your past returns": "مقارنة بإقراراتك السابقة",
  "Taxed sales to registered customers": "المبيعات الخاضعة للضريبة لعملاء مسجلين",
  "Taxed sales to customers without a GSTIN": "المبيعات الخاضعة للضريبة لعملاء بلا GSTIN",
  "Exports and special economic zones": "الصادرات والمناطق الاقتصادية الخاصة",
  "Nil rated, exempt and outside GST": "نسبة صفرية ومعفاة وخارج GST",
  "Sales where the customer pays the tax": "مبيعات يدفع العميل ضريبتها",
  "Credit notes": "الإشعارات الدائنة",
  "Input tax": "ضريبة المدخلات",
  "Purchases under reverse charge": "مشتريات بالاحتساب العكسي",
  "Tax to pay after input tax": "الضريبة المستحقة بعد ضريبة المدخلات",
  "Input tax is {value} more than the tax on sales. Usually you pay {usual}.": "ضريبة المدخلات تزيد {value} على ضريبة المبيعات، والمعتاد أن تدفع {usual}.",
  "{name} is billed at {value}%, usually {usual}%: check the tax code on these invoices.": "«{name}» مفوتر بنسبة {value}%، والمعتاد {usual}%: راجع رمز الضريبة في هذه الفواتير.",
  "The period isn't over yet, so low figures and the tax to pay are not judged.": "لم تنتهِ الفترة بعد، فلا يُحكم على الأرقام المنخفضة ولا على الضريبة المستحقة.",
  "Compared with {count} past returns (the four periods before and the same period last year, those with documents), the middle figure of each. Changes under {min} are left out. Fixed rules, without AI.":
    "مقارنة بـ {count} من الإقرارات السابقة (الفترات الأربع السابقة ونفس الفترة من العام الماضي، التي فيها مستندات)، بالرقم الأوسط لكل منها. يُستبعد التغيّر الأقل من {min}. قواعد ثابتة، بلا ذكاء اصطناعي.",
};
// This panel's own Arabic first, then the VAT review's, which shares the other sentences
const tr = (text: string, vars: Record<string, string | number> = {}): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  return own ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : rr(text, vars);
};

const BOX: Record<Box, string> = {
  REGISTERED_SALES: "Taxed sales to registered customers", UNREGISTERED_SALES: "Taxed sales to customers without a GSTIN",
  ZERO_RATED_SALES: "Exports and special economic zones", NIL_SALES: "Nil rated, exempt and outside GST",
  REVERSE_CHARGE_SALES: "Sales where the customer pays the tax", CREDIT_NOTES: "Credit notes", INPUT_TAX: "Input tax",
  REVERSE_CHARGE_PURCHASES: "Purchases under reverse charge", NET_TAX: "Tax to pay after input tax",
};

const sentence = (f: Finding): string => {
  if (f.kind === "RATE") return tr("{name} is billed at {value}%, usually {usual}%: check the tax code on these invoices.", { name: f.name ?? "—", value: Number(f.value), usual: Number(f.usual) });
  if (f.kind === "CREDIT") return tr("Input tax is {value} more than the tax on sales. Usually you pay {usual}.", { value: money(Math.abs(f.value)), usual: money(f.usual) });
  const box = f.box ? tr(BOX[f.box]) : "";
  if (f.kind === "NEW") return tr("{box}: {value}, usually nothing.", { box, value: money(f.value) });
  return tr(f.kind === "UP" ? "{box}: {value}, usually {usual}: up by more than half." : "{box}: {value}, usually {usual}: down by more than half.",
    { box, value: money(f.value), usual: money(f.usual) });
};

/** The review of the return on the page; null while loading, or when it couldn't be read (nothing of it is shown then). */
export const useGstReview = (period: string, quarter: boolean, wanted: boolean): GstReview | null => {
  const [review, setReview] = useState<GstReview | null>(null);
  useEffect(() => {
    setReview(null);
    if (!wanted) return;
    let live = true;
    axios.get<GstReview>(`${INVOICE_API}/reports/gst-returns/review`, { params: { period, quarter }, skipSessionExpiredHandling: true } as object)
      .then((r) => live && setReview(Array.isArray(r.data?.findings) ? r.data : null)).catch(() => live && setReview(null));
    return () => { live = false; };
  }, [period, quarter, wanted]);
  return review;
};

export const GstReviewPanel: React.FC<{ review: GstReview | null; period: string; quarter: boolean }> = ({ review, period, quarter }) => {
  if (!review?.on) return null;
  const short = review.minimum == null;
  return (
    <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm dark:border-amber-900 dark:bg-amber-950/20" data-testid="gst-review" role={review.findings.length ? "alert" : undefined}>
      <h2 className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200"><SearchCheck className="h-4 w-4" /> {tr("Against your past returns")}</h2>
      {short ? (
        <p className="text-slate-600 dark:text-gray-300">{tr("Fewer than two past returns with documents: nothing to compare with yet.")}</p>
      ) : review.findings.length === 0 ? (
        <p className="text-emerald-700">{tr("Nothing unusual against your past returns.")}</p>
      ) : (
        <ul className="space-y-1.5">
          {review.findings.map((f, i) => (
            <li key={i} className="text-slate-800 dark:text-gray-100">
              {f.drivers.length === 0 ? <p>{sentence(f)}</p> : (
                <details>
                  <summary className="cursor-pointer">{sentence(f)}</summary>
                  <p className="mt-1 ps-4 text-xs font-semibold text-slate-500">{tr("Largest documents")}</p>
                  <ul className="space-y-0.5 ps-4 text-xs">
                    {f.drivers.map((d, at) => (
                      <li key={at} className="flex flex-wrap gap-2">
                        {d.type === "INVOICE" && d.id != null
                          ? <Link className="font-medium text-cyan-700 hover:underline" to={`/invoices?invoiceId=${d.id}`}>{d.number ?? `#${d.id}`}</Link>
                          : <span className="font-medium">{d.number ?? "—"}</span>}
                        <span className="text-slate-500">{d.date ? dateLabel(d.date) : ""}</span>
                        <span>{d.party ?? ""}</span>
                        <span>{money(d.taxable)}</span>
                        <span className="font-semibold">GST {money(d.tax)}</span>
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
          {review.running && `${tr("The period isn't over yet, so low figures and the tax to pay are not judged.")} `}
          {tr("Compared with {count} past returns (the four periods before and the same period last year, those with documents), the middle figure of each. Changes under {min} are left out. Fixed rules, without AI.",
            { count: review.past.length, min: money(review.minimum) })}
        </p>
      )}
      {review.findings.length > 0 && <ReturnNote key={JSON.stringify(review)} asked={{ kind: "GST", period, quarter }} />}
    </section>
  );
};
