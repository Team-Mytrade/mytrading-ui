import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router";
import { PackageX, RefreshCw } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { canAccessPath } from "../../access/access";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { PAGE_BODY, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { ExportButtons, ReportColumn, ReportWarnings, TotalCard } from "../reports/center/reportKit";
import { language, t, useLanguage } from "../../i18n/i18n";

/**
 * Stock-out Forecast (LEAD-27 step 1, backlog 10.24): the day each product runs out in the next 13 weeks, from free
 * stock, the demand forecast and open purchase orders, with the gap until the next delivery and the sales at risk.
 */
type Status = "OUT_NOW" | "RUNS_OUT" | "AT_RISK";
interface Line {
  productId: number; productCode: string | null; productName: string | null; status: Status; free: number; weeklyDemand: number;
  method: "SEASONAL" | "AVERAGE"; runOut: string | null; daysLeft: number | null; earliest: string | null; latest: string | null;
  backOn: string | null; gapDays: number; lost: number | null; lostValue: number | null; incoming: number; nextDelivery: string | null;
  nextReference: string | null; lateIncoming: number; undatedIncoming: number; accuracy: number | null; expiring: number;
}
interface StockOut { asOf: string; until: string; incomingKnown: boolean; namesKnown: boolean; covered: number; products: Line[] }
type Row = Line & { id: string; name: string };

const MODULES = ["INVENTORY"];
const WITHIN = [7, 14, 30, 60, 91];
const RISK = "RISK";

// This page's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Stock-out Forecast": "توقع نفاد المخزون",
  "Could not load the stock-out forecast": "تعذّر تحميل توقع نفاد المخزون",
  "Runs out within": "ينفد خلال",
  "{n} days": "{n} يومًا",
  "13 weeks": "13 أسبوعًا",
  "Only if sales run higher": "فقط إذا زادت المبيعات",
  "Out of stock now": "نفد المخزون الآن",
  "Runs out before a delivery": "ينفد قبل وصول توريد",
  "Sales at risk": "مبيعات معرّضة للفقد",
  "Covered for 13 weeks": "يكفي لمدة 13 أسبوعًا",
  "products": "منتجات",
  "at selling prices, until the next delivery": "بأسعار البيع، حتى التوريد التالي",
  "Runs out": "ينفد في",
  "Out now": "نافد الآن",
  "in {n} days": "بعد {n} يومًا",
  "tomorrow": "غدًا",
  "not as forecast": "ليس حسب التوقع",
  "could be {date}": "قد يكون {date}",
  "between {from} and {to}": "بين {from} و{to}",
  "from {from}, or not at all": "من {from}، أو لا ينفد",
  "Free stock": "المخزون المتاح",
  "{n} a week": "{n} في الأسبوع",
  "{n} go out of date first": "{n} تنتهي صلاحيتها قبل ذلك",
  "Next delivery": "التوريد التالي",
  "nothing with a date": "لا شيء بتاريخ محدد",
  "{n} late, not counted": "{n} متأخرة، غير محتسبة",
  "{n} without a date, not counted": "{n} بلا تاريخ، غير محتسبة",
  "Days without stock": "أيام بلا مخزون",
  "or more": "أو أكثر",
  "{n} units": "{n} وحدة",
  "How sure": "مدى التأكد",
  "Sure": "مؤكد",
  "Fairly sure": "مؤكد إلى حد ما",
  "Rough": "تقريبي",
  "Not known yet": "غير معروف بعد",
  "forecast {n}% accurate": "دقة التوقع {n}%",
  "Reorder Suggestions": "اقتراحات إعادة الطلب",
  "Search products": "ابحث في المنتجات",
  "No product runs out in this time.": "لا ينفد أي منتج خلال هذه المدة.",
  "Purchase orders could not be read, so these days count the stock on hand alone.": "تعذّرت قراءة أوامر الشراء، لذا تُحتسب هذه الأيام من المخزون الحالي وحده.",
  "Product names and prices could not be read, so products are shown by their number.": "تعذّرت قراءة أسماء المنتجات وأسعارها، لذا تُعرض المنتجات بأرقامها.",
  "Free stock in your own warehouses, sold at the pace of the demand forecast, with open purchase orders arriving on their expected dates. Late orders and orders without a date aren't counted. The range is how far the forecast has been out for the product before.":
    "المخزون المتاح في مستودعاتك، يُباع بوتيرة توقع الطلب، مع وصول أوامر الشراء المفتوحة في تواريخها المتوقعة. لا تُحتسب الأوامر المتأخرة أو التي بلا تاريخ. والمدى هو مقدار خطأ التوقع السابق لهذا المنتج.",
  "Earliest": "أبكر موعد",
  "Latest": "أبعد موعد",
  "A week": "في الأسبوع",
  "Units at risk": "وحدات معرّضة للفقد",
  "Late orders": "أوامر متأخرة",
};
const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const sure = (accuracy: number | null) =>
  accuracy == null ? tx("Not known yet") : accuracy >= 80 ? tx("Sure") : accuracy >= 60 ? tx("Fairly sure") : tx("Rough");

const when = (r: Line) => {
  if (r.status === "OUT_NOW") return tx("Out now");
  if (r.status === "AT_RISK") return tx("not as forecast");
  return r.daysLeft === 1 ? tx("tomorrow") : tx("in {n} days", { n: r.daysLeft ?? 0 });
};

const range = (r: Line) => {
  if (r.status === "OUT_NOW" || !r.earliest) return "";
  if (r.status === "AT_RISK") return tx("could be {date}", { date: formatDate(r.earliest) });
  if (!r.latest) return tx("from {from}, or not at all", { from: formatDate(r.earliest) });
  return r.earliest === r.latest ? "" : tx("between {from} and {to}", { from: formatDate(r.earliest), to: formatDate(r.latest) });
};

export default function StockOutForecast() {
  useLanguage();
  const { access } = useContext(AuthContext);
  const canReorder = canAccessPath(access, "/purchase-service/reorder");
  const [listError, setListError] = useState<unknown>(null);
  const [report, setReport] = useState<StockOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [within, setWithin] = useState("30");

  const load = useCallback(() => {
    setListError(null);
    setLoading(true);
    axios.get<StockOut>("/v1/api/inventory/stock-out", { quiet: true } as object)
      .then((r) => setReport(r.data && Array.isArray(r.data.products) ? r.data : null))
      .catch((e) => { setListError(e); setReport(null); ToasterService.error(apiError(e, tx("Could not load the stock-out forecast"))); })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const all: Row[] = useMemo(() => (report?.products ?? []).map((p) => ({
    ...p, id: String(p.productId), name: p.productName ?? p.productCode ?? t("Product #{id}", { id: p.productId }),
  })), [report]);
  const rows = useMemo(() => (within === RISK ? all.filter((r) => r.status === "AT_RISK")
    : all.filter((r) => r.status !== "AT_RISK" && (r.daysLeft ?? 0) <= Number(within))), [all, within]);

  const out = all.filter((r) => r.status === "OUT_NOW").length;
  const running = rows.filter((r) => r.status === "RUNS_OUT").length;
  const atRisk = rows.reduce((sum, r) => sum + (r.lostValue ?? 0), 0);
  const withinLabel = within === RISK ? tx("Only if sales run higher") : within === "91" ? tx("13 weeks") : tx("{n} days", { n: within });
  const warnings = [
    ...(report && !report.incomingKnown ? [tx("Purchase orders could not be read, so these days count the stock on hand alone.")] : []),
    ...(report && !report.namesKnown ? [tx("Product names and prices could not be read, so products are shown by their number.")] : []),
  ];

  const right = { sortable: true, headerClassName: "text-right", className: "text-right" };
  const small = "block text-xs text-slate-500 dark:text-gray-400";
  const columns: ColumnDef<Row>[] = [
    {
      key: "name", label: t("Product"), sortable: true,
      render: (r) => (
        <span className="text-sm">
          <span className="font-semibold text-slate-900 dark:text-white">{r.name}</span>
          {r.productCode && r.productName && <span className={small}><bdi dir="ltr">{r.productCode}</bdi></span>}
        </span>
      ),
    },
    {
      key: "runOut", label: tx("Runs out"), sortable: true, sortValueGetter: (r) => r.runOut ?? `9${r.earliest ?? ""}`,
      render: (r) => (
        <span className="text-sm">
          <span className={(r.daysLeft ?? 99) <= 7 ? "font-semibold text-red-600" : (r.daysLeft ?? 99) <= 30 ? "font-medium text-amber-600" : "text-slate-700 dark:text-gray-200"}>
            {r.status === "RUNS_OUT" ? `${formatDate(r.runOut)} · ${when(r)}` : when(r)}
          </span>
          {range(r) && <span className={small}>{range(r)}</span>}
        </span>
      ),
    },
    {
      key: "free", label: tx("Free stock"), ...right, sortValueGetter: (r) => r.free,
      render: (r) => (
        <span className="text-sm">
          {formatNumber(r.free, 0)}
          <span className={small}>{tx("{n} a week", { n: formatNumber(r.weeklyDemand, 1) })}</span>
          {r.expiring > 0 && <span className="block text-xs text-amber-600">{tx("{n} go out of date first", { n: formatNumber(r.expiring, 0) })}</span>}
        </span>
      ),
    },
    {
      key: "nextDelivery", label: tx("Next delivery"), sortable: true, sortValueGetter: (r) => r.nextDelivery ?? "9",
      render: (r) => (
        <span className="text-sm">
          {r.nextDelivery ? `${formatDate(r.nextDelivery)} · ${tx("{n} units", { n: formatNumber(r.incoming, 0) })}` : tx("nothing with a date")}
          {r.nextReference && <span className={small}><bdi dir="ltr">{r.nextReference}</bdi></span>}
          {r.lateIncoming > 0 && <span className="block text-xs text-amber-600">{tx("{n} late, not counted", { n: formatNumber(r.lateIncoming, 0) })}</span>}
          {r.undatedIncoming > 0 && <span className="block text-xs text-amber-600">{tx("{n} without a date, not counted", { n: formatNumber(r.undatedIncoming, 0) })}</span>}
        </span>
      ),
    },
    {
      key: "gapDays", label: tx("Days without stock"), ...right, sortValueGetter: (r) => r.gapDays,
      render: (r) => <span className="text-sm">{r.gapDays ? `${r.gapDays}${r.backOn ? "" : ` ${tx("or more")}`}` : "—"}</span>,
    },
    {
      key: "lostValue", label: tx("Sales at risk"), ...right, sortValueGetter: (r) => r.lostValue ?? 0,
      render: (r) => (
        <span className="text-sm font-semibold">
          {r.lostValue == null ? "—" : formatMoney(r.lostValue)}
          {r.lost != null && <span className={`${small} font-normal`}>{tx("{n} units", { n: formatNumber(r.lost, 0) })}</span>}
        </span>
      ),
    },
    {
      key: "accuracy", label: tx("How sure"), sortable: true, sortValueGetter: (r) => r.accuracy ?? -1,
      render: (r) => (
        <span className="text-sm">
          {sure(r.accuracy)}
          {r.accuracy != null && <span className={small}>{tx("forecast {n}% accurate", { n: r.accuracy })}</span>}
        </span>
      ),
    },
  ];

  const exportColumns: ReportColumn<Row>[] = [
    { label: "Product", value: (r) => r.name },
    { label: "Code", value: (r) => r.productCode ?? "" },
    { label: tx("Runs out"), value: (r) => (r.status === "RUNS_OUT" ? formatDate(r.runOut) : when(r)) },
    { label: tx("Earliest"), value: (r) => (r.earliest ? formatDate(r.earliest) : "") },
    { label: tx("Latest"), value: (r) => (r.latest ? formatDate(r.latest) : "") },
    { label: tx("Free stock"), value: (r) => r.free, format: "number" },
    { label: tx("A week"), value: (r) => r.weeklyDemand, format: "number" },
    { label: tx("Next delivery"), value: (r) => (r.nextDelivery ? formatDate(r.nextDelivery) : "") },
    { label: tx("Late orders"), value: (r) => r.lateIncoming, format: "number" },
    { label: tx("Days without stock"), value: (r) => r.gapDays, format: "number" },
    { label: tx("Units at risk"), value: (r) => r.lost, format: "number" },
    { label: tx("Sales at risk"), value: (r) => r.lostValue, format: "money" },
  ];

  return (
    <div className={PAGE_BODY}>
      <PageMeta title={tx("Stock-out Forecast")} description="The day each product runs out, from stock, the demand forecast and purchase orders" />
      <PageBreadcrumb pageTitle={tx("Stock-out Forecast")} />

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-60">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300" htmlFor="so-within">{tx("Runs out within")}</label>
            <select id="so-within" value={within} onChange={(e) => setWithin(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white">
              {WITHIN.map((d) => <option key={d} value={String(d)}>{d === 91 ? tx("13 weeks") : tx("{n} days", { n: d })}</option>)}
              <option value={RISK}>{tx("Only if sales run higher")}</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canReorder && <Link to="/purchase-service/reorder" className={SECONDARY_BUTTON}>{tx("Reorder Suggestions")}</Link>}
            <button type="button" className={SECONDARY_BUTTON} onClick={load} disabled={loading}>
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> {t("Refresh")}
            </button>
            <ExportButtons modules={MODULES} disabled={loading || rows.length === 0}
              report={{ title: tx("Stock-out Forecast"), period: { preset: "custom", from: report?.asOf ?? "", to: report?.until ?? "" },
                columns: exportColumns, rows, details: [{ label: tx("Runs out within"), value: withinLabel }], compact: true }} />
          </div>
        </div>

        <ReportWarnings warnings={warnings} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Out of stock now")} tone="red" value={formatNumber(out, 0)} hint={tx("products")} />
          <TotalCard label={tx("Runs out before a delivery")} tone="red" value={formatNumber(running, 0)} hint={withinLabel} />
          <TotalCard label={tx("Sales at risk")} tone="cyan" value={formatMoney(atRisk)} hint={tx("at selling prices, until the next delivery")} />
          <TotalCard label={tx("Covered for 13 weeks")} tone="green" value={formatNumber(report?.covered ?? 0, 0)} hint={tx("products")} />
        </div>

        <p className="text-xs text-slate-500 dark:text-gray-400">
          {tx("Free stock in your own warehouses, sold at the pace of the demand forecast, with open purchase orders arriving on their expected dates. Late orders and orders without a date aren't counted. The range is how far the forecast has been out for the product before.")}
        </p>

        <ReusableTable
          data={rows}
          loadError={listError}
          onRetry={load}
          columns={columns}
          pageSize={25}
          loading={loading}
          searchable
          searchFields={["name", "productCode"]}
          searchPlaceholder={tx("Search products")}
          defaultSortKey="runOut"
          defaultSortOrder="asc"
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <PackageX className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{tx("No product runs out in this time.")}</p>
            </div>
          }
        />
      </div>
    </div>
  );
}
