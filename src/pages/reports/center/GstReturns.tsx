// India's GST returns (TAX-5, backlog 9.2.3): GSTR-1 and GSTR-3B with the portal's JSON, and the books against GSTR-2B.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { saveAs } from "file-saver";
import { ArrowDownTrayIcon, ArrowUpTrayIcon, ReceiptPercentIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { usePermissions } from "../../../access/usePermissions";
import { useCompany } from "../../../company/companyApi";
import { INVOICE_API, apiError, dateLabel, money } from "../../Invoice/invoiceShared";
import { ExportButtons, Field, ReportColumn, TotalCard, num, useCanExport, useSyncedParams } from "./reportKit";
import { GstReviewPanel, useGstReview } from "./gstReview";
import { language, t } from "../../../i18n/i18n";

interface TaxParts { taxable: number; igst: number; cgst: number; sgst: number }
interface Problem { number: string; message: string; leftOut: boolean }
interface CodeRow extends TaxParts { code: string; documents?: number }
interface Returns {
  gstin: string;
  from: string;
  to: string;
  gstr1: { sections: CodeRow[]; problems: Problem[]; json: object };
  gstr3b: { sales: CodeRow[]; places: { place: string; placeName?: string | null; taxable: number; igst: number }[]; credit: CodeRow[]; nilPurchases: CodeRow[]; json: object };
  gstr3bNotes: Problem[];
}
interface Side extends TaxParts { gstin?: string | null; vendor?: string | null; credit: boolean; number: string; date?: string | null; available?: boolean }
interface MatchRow { status: Status; reported?: Side | null; booked?: Side | null; taxableDifference?: number | null; taxDifference?: number | null }
interface MatchReport {
  gstin: string;
  period: string;
  rows: MatchRow[];
  totals: { status: Status; documents: number; reportedTax: number; bookedTax: number }[];
  claimable: number;
  notClaimable: number;
  notRead: number;
}
type Status = "MATCHED" | "DIFFERENT" | "PROBABLE" | "ONLY_2B" | "ONLY_BOOKS";
type View = "gstr1" | "gstr3b" | "gstr2b";

const AR: Record<string, string> = {
  "GST Returns": "إقرارات GST",
  "Return month": "شهر الإقرار",
  "Whole quarter (QRMP)": "الربع كاملًا (QRMP)",
  "Download JSON": "تنزيل JSON",
  "Choose GSTR-2B file": "اختر ملف GSTR-2B",
  "Failed to load the GST return": "تعذّر تحميل إقرار GST",
  "This isn't a JSON file": "هذا ليس ملف JSON",
  "The file could not be compared": "تعذّرت مقارنة الملف",
  "Table": "الجدول",
  "Documents": "المستندات",
  "Taxable value": "القيمة الخاضعة للضريبة",
  "Total tax": "إجمالي الضريبة",
  "B2B": "4 – عملاء مسجلون (B2B)",
  "B2CL": "5 – مبيعات كبيرة لعملاء غير مسجلين في ولاية أخرى (B2CL)",
  "B2CS": "7 – مبيعات أخرى لعملاء غير مسجلين (B2CS)، بعد الإشعارات الدائنة",
  "EXP": "6 – الصادرات",
  "CDNR": "9B – إشعارات دائنة لعملاء مسجلين",
  "CDNUR": "9B – إشعارات دائنة لعملاء غير مسجلين",
  "NIL": "8 – نسبة صفرية ومعفاة وخارج GST",
  "TAXED": "3.1(a) مبيعات خاضعة للضريبة",
  "ZERO_RATED": "3.1(b) الصادرات والمناطق الاقتصادية الخاصة",
  "NIL_SALES": "3.1(c) نسبة صفرية ومعفاة",
  "REVERSE_CHARGE": "3.1(d) مشتريات بالاحتساب العكسي",
  "NON_GST": "3.1(e) مبيعات خارج GST",
  "IMPG": "استيراد بضائع",
  "IMPS": "استيراد خدمات",
  "ISRC": "الاحتساب العكسي",
  "ISD": "موزع خدمات الإدخال (ISD)",
  "OTH": "كل ما عدا ذلك",
  "NET": "صافي ضريبة المدخلات",
  "INTER": "من ولاية أخرى",
  "INTRA": "من الولاية نفسها",
  "3.1 Sales, and purchases under reverse charge": "3.1 المبيعات، والمشتريات بالاحتساب العكسي",
  "3.2 Sales to customers without a GSTIN in other states": "3.2 مبيعات لعملاء بلا GSTIN في ولايات أخرى",
  "4 Input tax": "4 ضريبة المدخلات",
  "5 Purchases without tax": "5 مشتريات بلا ضريبة",
  "Nothing": "لا شيء",
  "Check before you file": "تحقق قبل التقديم",
  "left out of the return": "خارج الإقرار",
  "Purchases left out": "مشتريات خارج الإقرار",
  "The portal fills in e-invoiced documents by itself. Amendments of earlier months, advances and the list of shipping bills are entered on the portal.":
    "تملأ البوابة مستندات الفاتورة الإلكترونية بنفسها. أما تعديلات الأشهر السابقة والدفعات المقدمة وبوليصات الشحن فتُدخل في البوابة.",
  "Input tax is what your bills say. Compare it with GSTR-2B, and take off on the portal what you may not claim. Interest, late fees and how credit pays the tax are settled there too.":
    "ضريبة المدخلات كما في فواتيرك. قارنها مع GSTR-2B واستبعد في البوابة ما لا يحق لك. وتُسوّى هناك أيضًا الفوائد ورسوم التأخير وكيفية سداد الضريبة من الرصيد.",
  "Download GSTR-2B as JSON from the GST portal and choose it here. It is compared with your bills and debit notes and not kept.":
    "نزّل GSTR-2B بصيغة JSON من بوابة GST واختره هنا. يُقارن بفواتير الموردين والإشعارات المدينة ولا يُحفظ.",
  "MATCHED": "متطابقة",
  "DIFFERENT": "مبالغ مختلفة",
  "PROBABLE": "تطابق محتمل",
  "ONLY_2B": "في GSTR-2B فقط",
  "ONLY_BOOKS": "في دفاترك فقط",
  "Claimable": "قابلة للاسترداد",
  "Not claimable": "غير قابلة للاسترداد",
  "By GSTR-2B": "حسب GSTR-2B",
  "All": "الكل",
  "Vendor": "المورد",
  "In GSTR-2B": "في GSTR-2B",
  "In your books": "في دفاترك",
  "Tax in GSTR-2B": "الضريبة في GSTR-2B",
  "Tax in your books": "الضريبة في دفاترك",
  "Difference": "الفرق",
  "Result": "النتيجة",
  "Credit note": "إشعار دائن",
  "Search vendors or numbers": "ابحث في الموردين أو الأرقام",
  "GSTR-2B check": "مطابقة GSTR-2B",
  "documents in the file (amendments, imports and credit from distributors) are not compared. Look at them on the portal.":
    "مستندات في الملف (تعديلات وواردات ورصيد من الموزعين) لا تُقارن. راجعها في البوابة.",
  "Your company is not set as GST registered. Set the tax registration and GSTIN in": "شركتك غير مسجلة في GST. اضبط التسجيل الضريبي ورقم GSTIN في",
  "A GST return is for the whole company: view every branch": "إقرار GST للشركة كلها: اعرض كل الفروع",
  "A quarter ends in March, June, September or December": "ينتهي الربع في مارس أو يونيو أو سبتمبر أو ديسمبر",
  "Your company has no valid GSTIN. Set the tax registration in Company Settings": "ليس لشركتك رقم GSTIN صالح. اضبط التسجيل الضريبي في إعدادات الشركة",
  "This isn't a GSTR-2B file: download the JSON from the GST portal and choose it unchanged": "هذا ليس ملف GSTR-2B: نزّل ملف JSON من بوابة GST واختره كما هو",
  // What the service says of a document
  "The document number must have at most 16 letters, digits, / or -": "يجب ألا يزيد رقم المستند على 16 من الحروف والأرقام و/ و-",
  "A supply to a special economic zone needs the customer's GSTIN": "التوريد إلى منطقة اقتصادية خاصة يحتاج إلى GSTIN العميل",
  "The customer's GSTIN isn't valid, so it counts as a sale to a customer without one": "رقم GSTIN للعميل غير صالح، فيُحتسب بيعًا لعميل بلا رقم",
  "Reverse charge needs the customer's GSTIN and the rate the customer pays: check it on the portal": "يحتاج الاحتساب العكسي إلى GSTIN العميل والنسبة التي يدفعها: تحقق منه في البوابة",
  "A line has no HSN / SAC code of at least 4 digits": "سطر بلا رمز HSN / SAC من 4 أرقام على الأقل",
  "The note couldn't be spread over its invoice's lines, so it has no rate or HSN": "تعذّر توزيع الإشعار على سطور فاتورته، فلا نسبة له ولا رمز HSN",
  "The tax isn't divided because the state isn't known": "الضريبة غير مقسّمة لأن الولاية غير معروفة",
  "The tax isn't divided because the vendor's state isn't known": "الضريبة غير مقسّمة لأن ولاية المورد غير معروفة",
  "It was issued with another GSTIN, so it belongs in that one's return": "صدر برقم GSTIN آخر، فمكانه إقرار ذلك الرقم",
};
const tg = (text: string) => (language() === "ar" && AR[text]) || t(text);

const EN: Record<string, string> = {
  B2B: "4 – Registered customers (B2B)",
  B2CL: "5 – Large sales to unregistered customers in another state (B2CL)",
  B2CS: "7 – Other sales to unregistered customers (B2CS), after credit notes",
  EXP: "6 – Exports",
  CDNR: "9B – Credit notes to registered customers",
  CDNUR: "9B – Credit notes to unregistered customers",
  NIL: "8 – Nil rated, exempt and outside GST",
  TAXED: "3.1(a) Taxed sales",
  ZERO_RATED: "3.1(b) Exports and special economic zones",
  NIL_SALES: "3.1(c) Nil rated and exempt",
  REVERSE_CHARGE: "3.1(d) Purchases under reverse charge",
  NON_GST: "3.1(e) Sales outside GST",
  IMPG: "Import of goods",
  IMPS: "Import of services",
  ISRC: "Reverse charge",
  ISD: "Input service distributor (ISD)",
  OTH: "All other",
  NET: "Net input tax",
  INTER: "From another state",
  INTRA: "From the same state",
  MATCHED: "Matched",
  DIFFERENT: "Amounts differ",
  PROBABLE: "Probably the same",
  ONLY_2B: "Only in GSTR-2B",
  ONLY_BOOKS: "Only in your books",
};
const label = (code: string) => (language() === "ar" ? AR[code] : EN[code]) ?? code;

const STATUSES: Status[] = ["MATCHED", "DIFFERENT", "PROBABLE", "ONLY_2B", "ONLY_BOOKS"];
const TONE: Record<Status, string> = {
  MATCHED: "bg-emerald-50 text-emerald-700",
  DIFFERENT: "bg-red-50 text-red-700",
  PROBABLE: "bg-amber-50 text-amber-800",
  ONLY_2B: "bg-cyan-50 text-cyan-700",
  ONLY_BOOKS: "bg-slate-100 text-slate-700",
};
const MODULES = ["INVOICE"];
const right = { headerClassName: "text-right", className: "text-right" };
const total = (r: TaxParts) => num(r.igst) + num(r.cgst) + num(r.sgst);
const signed = (s?: Side | null) => (s ? total(s) * (s.credit ? -1 : 1) : null);
const lastMonth = () => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const isMonth = (text?: string | null) => /^\d{4}-(0[1-9]|1[0-2])$/.test(text ?? "");
// The service's messages name their field first
const said = (err: unknown, fallback: string) => tg(apiError(err, fallback).replace(/^(period|file): /, ""));
const taxName = (key: "cgst" | "sgst" | "igst") => (key === "sgst" ? "SGST / UTGST" : key.toUpperCase());

const PartsTable: React.FC<{ title?: string; rows: CodeRow[]; documents?: boolean; hideTaxable?: boolean; name?: (code: string) => string }> = ({
  title, rows, documents, hideTaxable, name = label,
}) => (
  <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4">
    {title && <h2 className="mb-2 text-sm font-semibold text-slate-800">{title}</h2>}
    <table className="w-full min-w-[36rem] text-sm">
      <thead>
        <tr className="text-xs text-slate-500">
          <th className="py-1 text-start font-medium">{documents ? tg("Table") : ""}</th>
          {documents && <th className="py-1 text-end font-medium">{tg("Documents")}</th>}
          {!hideTaxable && <th className="py-1 text-end font-medium">{tg("Taxable value")}</th>}
          {(["cgst", "sgst", "igst"] as const).map((key) => <th key={key} className="py-1 text-end font-medium">{taxName(key)}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.code} className={`border-t border-slate-100 ${r.code === "NET" ? "font-semibold text-slate-900" : "text-slate-700"}`}>
            <td className="py-1.5">{name(r.code)}</td>
            {documents && <td className="py-1.5 text-end">{r.documents ?? 0}</td>}
            {!hideTaxable && <td className="py-1.5 text-end">{money(r.taxable)}</td>}
            {(["cgst", "sgst", "igst"] as const).map((key) => <td key={key} className="py-1.5 text-end">{money(r[key])}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </section>
);

const Problems: React.FC<{ title: string; rows: Problem[] }> = ({ title, rows }) =>
  rows.length === 0 ? null : (
    <details className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" open={rows.length <= 5}>
      <summary className="cursor-pointer font-medium">{tg(title)} ({rows.length})</summary>
      <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
        {rows.map((p, i) => (
          <li key={i}>
            <span className="font-semibold">{p.number}</span> · {tg(p.message)}
            {p.leftOut && <span className="ms-1 text-xs">({tg("left out of the return")})</span>}
          </li>
        ))}
      </ul>
    </details>
  );

const GstReturns: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { company } = useCompany();
  const { canCreate } = usePermissions("INVOICE");
  const canExport = useCanExport(MODULES);
  const [month, setMonth] = useState(() => (isMonth(params.get("month")) ? (params.get("month") as string) : lastMonth()));
  const [quarter, setQuarter] = useState(params.get("quarter") === "1");
  const [view, setView] = useState<View>(() => (["gstr3b", "gstr2b"].includes(params.get("view") ?? "") ? (params.get("view") as View) : "gstr1"));
  const [returns, setReturns] = useState<Returns | null>(null);
  const [problem, setProblem] = useState("");
  const [match, setMatch] = useState<MatchReport | null>(null);
  const [shown, setShown] = useState<Status | "">("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const quarterEnd = Number(month.slice(5)) % 3 === 0;
  const asQuarter = quarter && quarterEnd;

  const review = useGstReview(month, asQuarter, view !== "gstr2b" && company?.taxRegime === "GST");

  const load = useCallback(async () => {
    try {
      setBusy(true);
      setReturns(null);
      const res = await axios.get<Returns>(`${INVOICE_API}/reports/gst-returns`, {
        params: { period: month, quarter: asQuarter }, skipSessionExpiredHandling: true,
      } as object);
      setReturns(res.data?.gstr1 ? res.data : null);
      setProblem("");
    } catch (err) {
      setProblem(said(err, tg("Failed to load the GST return")));
    } finally {
      setBusy(false);
    }
  }, [month, asQuarter]);

  useEffect(() => {
    if (view !== "gstr2b") load();
  }, [load, view]);

  useSyncedParams(setParams, { month, quarter: asQuarter ? "1" : "", view: view === "gstr1" ? "" : view });

  const compare = async (file?: File) => {
    if (!file) return;
    let content: unknown;
    try {
      content = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
    } catch {
      ToasterService.error(tg("This isn't a JSON file"));
      return;
    }
    try {
      setBusy(true);
      const res = await axios.post<MatchReport>(`${INVOICE_API}/reports/gst-2b`, content, { skipSessionExpiredHandling: true } as object);
      setMatch(res.data);
      setShown("");
    } catch (err) {
      ToasterService.error(said(err, tg("The file could not be compared")));
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    if (!returns) return;
    const of = view === "gstr1" ? returns.gstr1.json : returns.gstr3b.json;
    saveAs(new Blob([JSON.stringify(of)], { type: "application/json" }), `${view.toUpperCase()}_${returns.gstin}_${month.slice(5)}${month.slice(0, 4)}.json`);
  };

  const rows = useMemo(() => (match?.rows ?? []).filter((r) => !shown || r.status === shown).map((r, i) => ({
    ...r, id: String(i), vendor: r.reported?.vendor || r.booked?.vendor || "—", gstin: r.reported?.gstin ?? r.booked?.gstin ?? "",
    theirs: r.reported?.number ?? "", ours: r.booked?.number ?? "", credit: !!(r.reported ?? r.booked)?.credit,
  })), [match, shown]);
  type R = (typeof rows)[number];

  const side = (s: Side | null | undefined) => (s
    ? <span className="text-sm text-slate-700">{s.number}<span className="block text-xs text-slate-500">{s.date ? dateLabel(s.date) : ""}</span></span>
    : <span className="text-sm text-slate-400">—</span>);
  const columns: ColumnDef<R>[] = [
    { key: "status", label: tg("Result"), sortable: true, render: (r) => <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[r.status]}`}>{label(r.status)}</span> },
    {
      key: "vendor", label: tg("Vendor"), sortable: true,
      render: (r) => (
        <span className="text-sm font-medium text-slate-900">
          {r.vendor}
          <span className="block text-xs font-normal text-slate-500">{r.gstin}</span>
        </span>
      ),
    },
    {
      key: "theirs", label: tg("In GSTR-2B"),
      render: (r) => (
        <>
          {side(r.reported)}
          {r.reported && r.credit && <span className="block text-xs text-red-600">{tg("Credit note")}</span>}
          {r.reported?.available === false && <span className="block text-xs text-amber-700">{tg("Not claimable")}</span>}
        </>
      ),
    },
    { key: "ours", label: tg("In your books"), render: (r) => side(r.booked) },
    { key: "reportedTax", label: tg("Tax in GSTR-2B"), ...right, sortable: true, sortValueGetter: (r) => signed(r.reported) ?? 0, render: (r) => <span className="text-sm text-slate-700">{r.reported ? money(signed(r.reported)) : "—"}</span> },
    { key: "bookedTax", label: tg("Tax in your books"), ...right, sortable: true, sortValueGetter: (r) => signed(r.booked) ?? 0, render: (r) => <span className="text-sm text-slate-700">{r.booked ? money(signed(r.booked)) : "—"}</span> },
    {
      key: "taxDifference", label: tg("Difference"), ...right, sortable: true, sortValueGetter: (r) => Math.abs(num(r.taxDifference)),
      render: (r) => <span className={`text-sm ${r.status === "DIFFERENT" ? "font-semibold text-red-600" : "text-slate-500"}`}>{r.taxDifference == null ? "—" : money(r.taxDifference)}</span>,
    },
  ];
  const exported: ReportColumn<R>[] = [
    { label: tg("Result"), value: (r) => label(r.status) },
    { label: tg("Vendor"), value: (r) => r.vendor },
    { label: "GSTIN", value: (r) => r.gstin },
    { label: tg("In GSTR-2B"), value: (r) => r.theirs },
    { label: tg("In your books"), value: (r) => r.ours },
    { label: tg("Tax in GSTR-2B"), value: (r) => signed(r.reported), format: "money" },
    { label: tg("Tax in your books"), value: (r) => signed(r.booked), format: "money" },
    { label: tg("Difference"), value: (r) => r.taxDifference, format: "money" },
  ];
  const matchPeriod = () => {
    const [y, m] = (match?.period ?? month).split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    const head = `${y}-${String(m).padStart(2, "0")}`;
    return { preset: "custom" as const, from: `${head}-01`, to: `${head}-${last}` };
  };
  const button = "inline-flex h-10 items-center gap-2 rounded-lg border border-cyan-600 bg-cyan-600 px-4 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50";

  return (
    <>
      <PageMeta title={tg("GST Returns")} description="India's GSTR-1, GSTR-3B and GSTR-2B check" />
      <PageBreadcrumb pageTitle={tg("GST Returns")} />
      <div className="w-full max-w-none space-y-4 py-4">
        {/* No branch picker: a return is the whole company's */}
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end gap-3">
            {view !== "gstr2b" && (
              <>
                <Field label={tg("Return month")}>
                  <input type="month" value={month} onChange={(e) => isMonth(e.target.value) && setMonth(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20" />
                </Field>
                <label className={`flex h-10 items-center gap-2 text-sm ${quarterEnd ? "text-slate-700" : "text-slate-400"}`}>
                  <input type="checkbox" checked={asQuarter} disabled={!quarterEnd} onChange={(e) => setQuarter(e.target.checked)} />
                  {tg("Whole quarter (QRMP)")}
                </label>
              </>
            )}
            {view === "gstr2b" && <p className="max-w-2xl text-sm text-slate-600">{tg("Download GSTR-2B as JSON from the GST portal and choose it here. It is compared with your bills and debit notes and not kept.")}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {view === "gstr2b" ? (
              <>
                {match && <ExportButtons modules={MODULES} disabled={rows.length === 0} report={{ title: tg("GSTR-2B check"), period: matchPeriod(), columns: exported, rows }} />}
                {canCreate && (
                  <>
                    <input ref={picker} type="file" accept=".json,application/json" className="hidden" aria-label={tg("Choose GSTR-2B file")}
                      onChange={(e) => { compare(e.target.files?.[0]); e.target.value = ""; }} />
                    <button type="button" className={button} disabled={busy} onClick={() => picker.current?.click()}>
                      <ArrowUpTrayIcon className="h-4 w-4" /> {tg("Choose GSTR-2B file")}
                    </button>
                  </>
                )}
              </>
            ) : canExport && (
              <button type="button" className={button} disabled={busy || !returns} onClick={download}>
                <ArrowDownTrayIcon className="h-4 w-4" /> {tg("Download JSON")}
              </button>
            )}
          </div>
        </div>

        {company && company.taxRegime !== "GST" ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {tg("Your company is not set as GST registered. Set the tax registration and GSTIN in")}{" "}
            <Link to="/company-settings" className="font-semibold underline">{t("Company Settings")}</Link>.
          </p>
        ) : problem && view !== "gstr2b" && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{problem}</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {([["gstr1", "GSTR-1"], ["gstr3b", "GSTR-3B"], ["gstr2b", "GSTR-2B"]] as const).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
              className={`filter-button h-9 rounded-lg border px-3 text-sm font-medium ${view === key ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
              {text}
            </button>
          ))}
        </div>

        {view !== "gstr2b" && busy && <p className="text-sm text-slate-500">{t("Loading...")}</p>}

        {view !== "gstr2b" && returns && <GstReviewPanel review={review} period={month} quarter={asQuarter} />}

        {view === "gstr1" && returns && (
          <>
            <Problems title="Check before you file" rows={returns.gstr1.problems} />
            <PartsTable rows={returns.gstr1.sections} documents />
            <p className="text-xs text-slate-500">{tg("The portal fills in e-invoiced documents by itself. Amendments of earlier months, advances and the list of shipping bills are entered on the portal.")}</p>
          </>
        )}

        {view === "gstr3b" && returns && (
          <>
            <Problems title="Check before you file" rows={returns.gstr1.problems.filter((p) => p.leftOut)} />
            <Problems title="Purchases left out" rows={returns.gstr3bNotes} />
            <PartsTable title={tg("3.1 Sales, and purchases under reverse charge")} rows={returns.gstr3b.sales} name={(code) => label(code === "NIL" ? "NIL_SALES" : code)} />
            <PartsTable title={tg("4 Input tax")} rows={returns.gstr3b.credit} hideTaxable />
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="mb-2 text-sm font-semibold text-slate-800">{tg("3.2 Sales to customers without a GSTIN in other states")}</h2>
                {returns.gstr3b.places.length === 0 && <p className="text-sm text-slate-400">{tg("Nothing")}</p>}
                {returns.gstr3b.places.map((p) => (
                  <p key={p.place} className="flex justify-between gap-4 border-t border-slate-100 py-1.5 text-sm text-slate-700">
                    <span>{p.placeName ?? "—"} ({p.place})</span>
                    <span>{money(p.taxable)} · IGST {money(p.igst)}</span>
                  </p>
                ))}
              </section>
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="mb-2 text-sm font-semibold text-slate-800">{tg("5 Purchases without tax")}</h2>
                {returns.gstr3b.nilPurchases.map((p) => (
                  <p key={p.code} className="flex justify-between gap-4 border-t border-slate-100 py-1.5 text-sm text-slate-700">
                    <span>{label(p.code)}</span>
                    <span>{money(p.taxable)}</span>
                  </p>
                ))}
              </section>
            </div>
            <p className="text-xs text-slate-500">{tg("Input tax is what your bills say. Compare it with GSTR-2B, and take off on the portal what you may not claim. Interest, late fees and how credit pays the tax are settled there too.")}</p>
          </>
        )}

        {view === "gstr2b" && match && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {STATUSES.map((s) => {
                const of = match.totals.find((x) => x.status === s);
                return (
                  <TotalCard key={s} label={label(s)} tone={s === "MATCHED" ? "green" : s === "DIFFERENT" ? "red" : "slate"} value={String(of?.documents ?? 0)}
                    hint={`${t("Tax")} ${money(s === "ONLY_BOOKS" ? of?.bookedTax : of?.reportedTax)}`} />
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(["", ...STATUSES] as const).map((s) => (
                  <button key={s || "all"} type="button" aria-pressed={shown === s} onClick={() => setShown(s)}
                    className={`filter-button h-8 rounded-lg border px-3 text-xs font-medium ${shown === s ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
                    {s ? label(s) : tg("All")}
                  </button>
                ))}
              </div>
              <p className="text-sm text-slate-600">
                {tg("By GSTR-2B")} {match.period}: {tg("Claimable")} <b>{money(match.claimable)}</b> · {tg("Not claimable")} <b>{money(match.notClaimable)}</b>
              </p>
            </div>
            {match.notRead > 0 && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                {match.notRead} {tg("documents in the file (amendments, imports and credit from distributors) are not compared. Look at them on the portal.")}
              </p>
            )}
            <ReusableTable key={shown} data={rows} columns={columns} pageSize={25} loading={busy} searchable searchFields={["vendor", "gstin", "theirs", "ours"]}
              searchPlaceholder={tg("Search vendors or numbers")}
              emptyState={(
                <div className="flex flex-col items-center justify-center py-8">
                  <ReceiptPercentIcon className="mb-3 h-12 w-12 text-gray-400" />
                  <p className="text-sm text-gray-500">{tg("Nothing")}</p>
                </div>
              )} />
          </>
        )}
      </div>
    </>
  );
};

export default GstReturns;
