// India's GST (TAX-3, backlog 9.2.1): sales by kind of supply, state and rate and by HSN / SAC code; purchases, and the tax left to pay.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ReceiptPercentIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { ToasterService } from "../../../Services/ToasterService";
import { useCompany } from "../../../company/companyApi";
import { INVOICE_API, apiError, dateLabel, money } from "../../Invoice/invoiceShared";
import { ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { language, t } from "../../../i18n/i18n";

interface TaxParts { taxable: number; igst: number; cgst: number; sgst: number }
interface SupplyRow extends TaxParts { section: string; creditNote: boolean; place: string; placeName?: string | null; rate: number; documents: number }
interface HsnRow extends TaxParts { registered: boolean; hsnCode: string; description?: string | null; uom: string; quantity?: number | null; rate: number }
interface GstReport {
  rows: SupplyRow[];
  hsn: HsnRow[];
  totals: TaxParts & { invoices: number; creditNotes: number; creditedTaxable: number; creditedTax: number };
  undivided: { number: string; date: string; creditNote: boolean; customerName?: string | null; taxable: number; tax: number }[];
  linesWithoutHsn: number;
  purchases?: PurchaseRow[];
  undividedPurchases?: GstReport["undivided"];
  positions?: { igst: Position; cgst: Position; sgst: Position };
}
interface PurchaseRow extends TaxParts { section: string; debitNote: boolean; interState: boolean; documents: number }
interface Position { onSales: number; reverseCharge: number; onPurchases: number; net: number }

const AR: Record<string, string> = {
  "GST Summary": "ملخص GST",
  "HSN summary": "ملخص HSN",
  "By supply and state": "حسب التوريد والولاية",
  "By HSN / SAC": "حسب رمز HSN / SAC",
  "Registered customers (B2B)": "عملاء مسجلون (B2B)",
  "Other customers (B2C)": "عملاء آخرون (B2C)",
  "Exports": "الصادرات",
  "Special economic zones": "المناطق الاقتصادية الخاصة",
  "Reverse charge": "الاحتساب العكسي",
  "Nil rated and exempt": "نسبة صفرية ومعفاة",
  "Credit note": "إشعار دائن",
  "Supply": "التوريد",
  "Place of supply": "مكان التوريد",
  "Rate": "النسبة",
  "Documents": "المستندات",
  "Taxable value": "القيمة الخاضعة للضريبة",
  "Total tax": "إجمالي الضريبة",
  "Description": "الوصف",
  "Unit": "الوحدة",
  "Quantity": "الكمية",
  "Customers": "العملاء",
  "Registered": "مسجلون",
  "Not registered": "غير مسجلين",
  "invoices": "فواتير",
  "credit notes": "إشعارات دائنة",
  "After credit notes": "بعد الإشعارات الدائنة",
  "Credited": "المقيد دائنًا",
  "Search supplies or states": "ابحث في التوريدات أو الولايات",
  "Search codes or descriptions": "ابحث في الرموز أو الأوصاف",
  "Failed to load the GST summary": "تعذّر تحميل ملخص GST",
  "Issued invoices and credit notes by their own date, in the company currency; drafts, cancelled and opening invoices are left out.":
    "الفواتير والإشعارات الدائنة الصادرة حسب تاريخها، بعملة الشركة؛ دون المسودات والملغاة والافتتاحية.",
  "Values are after credit notes; quantities are as invoiced, as a credit note has none.": "القيم بعد الإشعارات الدائنة، والكميات كما في الفواتير لأن الإشعار الدائن بلا كمية.",
  "Not in these figures: the tax isn't divided because the state isn't known": "خارج هذه الأرقام: الضريبة غير مقسّمة لأن الولاية غير معروفة",
  "lines have no HSN / SAC code. Add it to the product before its next invoice.": "سطور بلا رمز HSN / SAC. أضفه إلى المنتج قبل فاتورته التالية.",
  "Purchases": "المشتريات",
  "Purchase": "الشراء",
  "Registered vendors": "موردون مسجلون",
  "Other vendors": "موردون آخرون",
  "Imports": "الواردات",
  "Same state": "الولاية نفسها",
  "Another state or abroad": "ولاية أخرى أو من الخارج",
  "Debit note": "إشعار مدين",
  "GST on purchases": "GST على المشتريات",
  "Search purchases": "ابحث في المشتريات",
  "Tax on sales": "الضريبة على المبيعات",
  "Tax on purchases": "الضريبة على المشتريات",
  "Tax left to pay": "الضريبة المتبقية للدفع",
  "A minus is credit carried over. Which credit pays which tax is settled in the return.": "السالب رصيد مرحّل. ويُحدَّد في الإقرار أي رصيد يسدد أي ضريبة.",
  "Vendor bills and debit notes by their own date, in the company currency; cancelled and opening bills are left out. All tax on bills counts as claimable.":
    "فواتير الموردين والإشعارات المدينة حسب تاريخها، بعملة الشركة؛ دون الملغاة والافتتاحية. تُعد كل الضريبة على الفواتير قابلة للاسترداد.",
  "Purchases not in these figures: the vendor's state isn't known": "مشتريات خارج هذه الأرقام: ولاية المورد غير معروفة",
  "Your company is not set as GST registered. Set the tax registration and GSTIN in": "شركتك غير مسجلة في GST. اضبط التسجيل الضريبي ورقم GSTIN في",
};
const tg = (text: string) => (language() === "ar" && AR[text]) || t(text);

const SECTION: Record<string, string> = {
  B2B: "Registered customers (B2B)", B2C: "Other customers (B2C)", EXPORT: "Exports", SEZ: "Special economic zones", REVERSE_CHARGE: "Reverse charge",
  NIL: "Nil rated and exempt",
};
const BOUGHT: Record<string, string> = { REGISTERED: "Registered vendors", UNREGISTERED: "Other vendors", IMPORT: "Imports", REVERSE_CHARGE: "Reverse charge" };
const TAXES = ["cgst", "sgst", "igst"] as const;
type View = "supply" | "hsn" | "purchases";
const MODULES = ["INVOICE"];
const right = { headerClassName: "text-right", className: "text-right" };
const total = (r: TaxParts) => num(r.igst) + num(r.cgst) + num(r.sgst);
const sectionLabel = (r: SupplyRow) => tg(SECTION[r.section] ?? r.section);
const placeLabel = (r: SupplyRow) => (r.placeName ? `${r.placeName} (${r.place})` : r.place ?? "—");

const GstSummary: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { company } = useCompany();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params, "last-month"));
  const [view, setView] = useState<View>(() => (["hsn", "purchases"].includes(params.get("view") ?? "") ? (params.get("view") as View) : "supply"));
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<GstReport | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setListError(null);
    try {
      setLoading(true);
      const res = await axios.get<GstReport>(`${INVOICE_API}/reports/gst`, { params: { from: period.from, to: period.to }, skipSessionExpiredHandling: true } as object);
      setReport(res.data && Array.isArray(res.data.rows) ? res.data : null);
    } catch (err) {
      setListError(err);
      setReport(null);
      ToasterService.error(apiError(err, tg("Failed to load the GST summary")));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to]);

  useEffect(() => {
    load();
  }, [load]);

  useSyncedParams(setParams, { from: period.from, to: period.to, view: view === "supply" ? "" : view });

  const supplies = useMemo(() => (report?.rows ?? []).map((r) => ({ ...r, id: `${r.section}-${r.creditNote}-${r.place}-${r.rate}`, label: sectionLabel(r), state: placeLabel(r) })), [report]);
  const codes = useMemo(() => (report?.hsn ?? []).map((r) => ({ ...r, id: `${r.registered}-${r.hsnCode}-${r.uom}-${r.rate}` })), [report]);
  const purchases = useMemo(() => (report?.purchases ?? []).map((r) => ({
    ...r, id: `${r.section}-${r.debitNote}-${r.interState}`, label: tg(BOUGHT[r.section] ?? r.section), state: tg(r.interState ? "Another state or abroad" : "Same state"),
  })), [report]);
  type P = (typeof purchases)[number];
  type S = (typeof supplies)[number];
  type H = (typeof codes)[number];
  const totals = report?.totals;

  const amounts = <T extends TaxParts>(): ColumnDef<T>[] => [
    ...(["taxable", "cgst", "sgst", "igst"] as const).map((key): ColumnDef<T> => ({
      key, label: key === "taxable" ? tg("Taxable value") : key === "sgst" ? "SGST / UTGST" : key.toUpperCase(), sortable: true, ...right,
      sortValueGetter: (r) => num(r[key]),
      render: (r) => <span className={`text-sm ${num(r[key]) < 0 ? "text-red-600" : "text-slate-700"}`}>{money(r[key])}</span>,
    })),
    { key: "tax", label: tg("Total tax"), sortable: true, ...right, sortValueGetter: total, render: (r) => <span className={`text-sm font-semibold ${total(r) < 0 ? "text-red-600" : "text-slate-900"}`}>{money(total(r))}</span> },
  ];
  const rate = <T extends { rate: number }>(): ColumnDef<T> => ({
    key: "rate", label: tg("Rate"), sortable: true, ...right, sortValueGetter: (r) => num(r.rate), render: (r) => <span className="text-sm text-slate-700">{num(r.rate)}%</span>,
  });

  const supplyColumns: ColumnDef<S>[] = [
    {
      key: "label", label: tg("Supply"),
      render: (r) => (
        <span className="text-sm font-medium text-slate-900">
          {r.label}
          {r.creditNote && <span className="block text-xs font-normal text-red-600">{tg("Credit note")}</span>}
        </span>
      ),
    },
    { key: "state", label: tg("Place of supply"), sortable: true, render: (r) => <span className="text-sm text-slate-700">{r.state}</span> },
    rate<S>(),
    { key: "documents", label: tg("Documents"), sortable: true, ...right, render: (r) => <span className="text-sm text-slate-700">{r.documents}</span> },
    ...amounts<S>(),
  ];
  const hsnColumns: ColumnDef<H>[] = [
    {
      key: "hsnCode", label: "HSN / SAC", sortable: true,
      render: (r) => (
        <span className="text-sm">
          <span className={`font-semibold ${r.hsnCode ? "text-slate-900" : "text-amber-700"}`}>{r.hsnCode || "—"}</span>
          <span className="block text-xs text-slate-500">{r.description ?? ""}</span>
        </span>
      ),
    },
    { key: "registered", label: tg("Customers"), render: (r) => <span className="text-sm text-slate-700">{r.registered ? "B2B" : "B2C"}</span> },
    {
      key: "quantity", label: tg("Quantity"), ...right, sortable: true, sortValueGetter: (r) => num(r.quantity),
      render: (r) => <span className="text-sm text-slate-700">{r.quantity == null ? "—" : `${num(r.quantity).toLocaleString(undefined, { maximumFractionDigits: 3 })} ${r.uom}`}</span>,
    },
    rate<H>(),
    ...amounts<H>(),
  ];

  const purchaseColumns: ColumnDef<P>[] = [
    {
      key: "label", label: tg("Purchase"),
      render: (r) => (
        <span className="text-sm font-medium text-slate-900">
          {r.label}
          {r.debitNote && <span className="block text-xs font-normal text-red-600">{tg("Debit note")}</span>}
        </span>
      ),
    },
    { key: "state", label: t("State"), sortable: true, render: (r) => <span className="text-sm text-slate-700">{r.state}</span> },
    { key: "documents", label: tg("Documents"), sortable: true, ...right, render: (r) => <span className="text-sm text-slate-700">{r.documents}</span> },
    ...amounts<P>(),
  ];

  const taxColumns = <T extends TaxParts>(): ReportColumn<T>[] => [
    { label: tg("Taxable value"), value: (r) => num(r.taxable), format: "money" },
    { label: "CGST", value: (r) => num(r.cgst), format: "money" },
    { label: "SGST / UTGST", value: (r) => num(r.sgst), format: "money" },
    { label: "IGST", value: (r) => num(r.igst), format: "money" },
    { label: tg("Total tax"), value: total, format: "money" },
  ];
  const isTotal = (r: { id: string }) => r.id === "totals";
  const supplyExport: ReportColumn<S>[] = [
    { label: tg("Supply"), value: (r) => (isTotal(r) ? t("Total") : `${r.label}${r.creditNote ? ` · ${tg("Credit note")}` : ""}`) },
    { label: tg("Place of supply"), value: (r) => (isTotal(r) ? "" : r.state) },
    { label: tg("Rate"), value: (r) => (isTotal(r) ? "" : `${num(r.rate)}%`), align: "right" },
    { label: tg("Documents"), value: (r) => (isTotal(r) ? "" : r.documents), align: "right" },
    ...taxColumns<S>(),
  ];
  const hsnExport: ReportColumn<H>[] = [
    { label: "HSN / SAC", value: (r) => (isTotal(r) ? t("Total") : r.hsnCode) },
    { label: tg("Description"), value: (r) => r.description ?? "" },
    { label: tg("Customers"), value: (r) => (isTotal(r) ? "" : r.registered ? "B2B" : "B2C") },
    { label: tg("Unit"), value: (r) => r.uom },
    { label: tg("Quantity"), value: (r) => (r.quantity == null ? "" : num(r.quantity)), format: "number" },
    { label: tg("Rate"), value: (r) => (isTotal(r) ? "" : `${num(r.rate)}%`), align: "right" },
    ...taxColumns<H>(),
  ];
  const purchaseExport: ReportColumn<P>[] = [
    { label: tg("Purchase"), value: (r) => (isTotal(r) ? t("Total") : `${r.label}${r.debitNote ? ` · ${tg("Debit note")}` : ""}`) },
    { label: t("State"), value: (r) => (isTotal(r) ? "" : r.state) },
    { label: tg("Documents"), value: (r) => (isTotal(r) ? "" : r.documents), align: "right" },
    ...taxColumns<P>(),
  ];
  const sumOf = (key: keyof TaxParts) => purchases.reduce((s, r) => s + num(r[key]), 0);
  const purchaseTotal = {
    id: "totals", section: "", debitNote: false, interState: false, documents: 0, label: "", state: "", taxable: sumOf("taxable"), cgst: sumOf("cgst"),
    sgst: sumOf("sgst"), igst: sumOf("igst"),
  } as P;
  const undivided = view === "purchases" ? report?.undividedPurchases ?? [] : report?.undivided ?? [];
  const sums = { id: "totals", taxable: num(totals?.taxable), cgst: num(totals?.cgst), sgst: num(totals?.sgst), igst: num(totals?.igst) };
  const supplyTotal = { ...sums, section: "", creditNote: false, place: "", rate: 0, documents: 0, label: "", state: "" } as S;
  const hsnTotal = { ...sums, registered: false, hsnCode: "", uom: "", rate: 0 } as H;
  const empty = (
    <div className="flex flex-col items-center justify-center py-8">
      <ReceiptPercentIcon className="mb-3 h-12 w-12 text-gray-400" />
      <p className="text-sm text-gray-500">{t("Nothing in this period")}</p>
    </div>
  );

  return (
    <>
      <PageMeta title={tg("GST Summary")} description="India's GST on sales by supply, state, rate and HSN" />
      <PageBreadcrumb pageTitle={tg("GST Summary")} />
      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={view === "purchases"
            ? <ExportButtons modules={MODULES} disabled={loading || purchases.length === 0} report={{ title: tg("GST on purchases"), period, columns: purchaseExport, rows: purchases, totals: purchaseTotal }} />
            : view === "supply"
            ? <ExportButtons modules={MODULES} disabled={loading || supplies.length === 0} report={{ title: tg("GST Summary"), period, columns: supplyExport, rows: supplies, totals: supplyTotal }} />
            : <ExportButtons modules={MODULES} disabled={loading || codes.length === 0} report={{ title: tg("HSN summary"), period, columns: hsnExport, rows: codes, totals: hsnTotal, compact: true }} />}
        >
          <PeriodPicker value={period} onChange={setPeriod} />
        </FilterBar>

        {company && company.taxRegime !== "GST" && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {tg("Your company is not set as GST registered. Set the tax registration and GSTIN in")}{" "}
            <Link to="/company-settings" className="font-semibold underline">{t("Company Settings")}</Link>.
          </p>
        )}

        {view === "purchases" ? (
          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-3">
            <table className="w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="text-xs text-slate-500">
                  <th className="py-1 text-start font-medium" />
                  {TAXES.map((key) => <th key={key} className="py-1 text-end font-medium">{key === "sgst" ? "SGST / UTGST" : key.toUpperCase()}</th>)}
                </tr>
              </thead>
              <tbody>
                {([["onSales", "Tax on sales"], ["reverseCharge", "Reverse charge"], ["onPurchases", "Tax on purchases"], ["net", "Tax left to pay"]] as const).map(([row, label]) => (
                  <tr key={row} className={row === "net" ? "border-t border-slate-200 font-semibold text-slate-900" : "text-slate-700"}>
                    <td className="py-1">{tg(label)}</td>
                    {TAXES.map((key) => {
                      const value = num(report?.positions?.[key]?.[row]) * (row === "onPurchases" ? -1 : 1);
                      return <td key={key} className={`py-1 text-end ${row === "net" && value < 0 ? "text-emerald-700" : ""}`}>{money(value)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">{tg("A minus is credit carried over. Which credit pays which tax is settled in the return.")}</p>
          </section>
        ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <TotalCard label={tg("Taxable value")} tone="cyan" value={money(totals?.taxable)}
            hint={`${totals?.invoices ?? 0} ${tg("invoices")} · ${totals?.creditNotes ?? 0} ${tg("credit notes")}`} />
          <TotalCard label="CGST" value={money(totals?.cgst)} hint={tg("After credit notes")} />
          <TotalCard label="SGST / UTGST" value={money(totals?.sgst)} hint={tg("After credit notes")} />
          <TotalCard label="IGST" value={money(totals?.igst)} hint={tg("After credit notes")} />
          <TotalCard label={tg("Credited")} tone="red" value={money(totals?.creditedTaxable)} hint={`${t("Tax")} ${money(totals?.creditedTax)}`} />
        </div>

        )}

        {undivided.length > 0 && (
          <details className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <summary className="cursor-pointer font-medium">
              {tg(view === "purchases" ? "Purchases not in these figures: the vendor's state isn't known" : "Not in these figures: the tax isn't divided because the state isn't known")}{" "}
              ({undivided.length} · {t("Tax")} {money(undivided.reduce((sum, u) => sum + num(u.tax), 0))})
            </summary>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {undivided.map((u) => (
                <li key={`${u.creditNote}-${u.number}`} className="flex flex-wrap justify-between gap-x-4">
                  <span>{u.number} · {dateLabel(u.date)} · {u.customerName ?? "—"}</span>
                  <span>{money(u.taxable)} + {money(u.tax)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {view === "hsn" && num(report?.linesWithoutHsn) > 0 && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {report?.linesWithoutHsn} {tg("lines have no HSN / SAC code. Add it to the product before its next invoice.")}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {([["supply", "By supply and state"], ["hsn", "By HSN / SAC"], ["purchases", "Purchases"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
              className={`filter-button h-9 rounded-lg border px-3 text-sm font-medium ${view === key ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
              {tg(label)}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {view === "purchases"
            ? tg("Vendor bills and debit notes by their own date, in the company currency; cancelled and opening bills are left out. All tax on bills counts as claimable.")
            : tg("Issued invoices and credit notes by their own date, in the company currency; drafts, cancelled and opening invoices are left out.")}
          {view === "hsn" && ` ${tg("Values are after credit notes; quantities are as invoiced, as a credit note has none.")}`}
        </p>

        {view === "purchases" ? (
          <ReusableTable key="purchases" data={purchases} loadError={listError} onRetry={load} columns={purchaseColumns} pageSize={25} loading={loading} searchable searchFields={["label", "state"]}
            searchPlaceholder={tg("Search purchases")} emptyState={empty} />
        ) : view === "supply" ? (
          <ReusableTable key="supply" data={supplies} loadError={listError} onRetry={load} columns={supplyColumns} pageSize={25} loading={loading} searchable searchFields={["label", "state"]}
            searchPlaceholder={tg("Search supplies or states")} emptyState={empty} />
        ) : (
          <ReusableTable key="hsn" data={codes} loadError={listError} onRetry={load} columns={hsnColumns} pageSize={25} loading={loading} searchable searchFields={["hsnCode", "description"]}
            searchPlaceholder={tg("Search codes or descriptions")} emptyState={empty} />
        )}
      </div>
    </>
  );
};

export default GstSummary;
