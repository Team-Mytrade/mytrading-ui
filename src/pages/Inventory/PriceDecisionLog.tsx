// LEAD-27 step 3: the price suggestions people accepted or dismissed, and what sold after each accepted price.
import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { History, RefreshCw, Undo2 } from "lucide-react";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { ExportButtons, ReportColumn } from "../reports/center/reportKit";
import { t } from "../../i18n/i18n";
import { PRICE_SUGGESTIONS_API } from "./PriceSuggestionSettingsDialog";
import { EXPIRY_RULE, ExpiryRuleMark } from "./ExpiryMarkdown";
import { kindLabel, tx } from "./priceSuggestionText";

interface Decision {
  id: number; productId: number; productCode: string | null; productName: string | null; kind: string; decision: "ACCEPTED" | "DISMISSED";
  priceBefore: number; suggestedPrice: number; acceptedPrice: number | null; decidedOn: string; untilDate: string; decidedBy: string | null;
  priceListId: number | null; priceListName: string | null; state: "DRAFT" | "ON" | "ENDED" | "DELETED" | "UNKNOWN" | null;
  days: number; sold: number | null; expected: number | null; canUndo: boolean;
}
type Row = Decision & { name: string };

const STATES: Record<string, string> = {
  DRAFT: "Draft: not switched on", ON: "Switched on", ENDED: "Ended", DELETED: "Price list deleted", UNKNOWN: "Price list not readable",
};
const status = (r: Decision) => (r.decision === "DISMISSED" ? tx("Dismissed") : tx(STATES[r.state ?? "UNKNOWN"]));

export default function PriceDecisionLog() {
  const [listError, setListError] = useState<unknown>(null);
  const [log, setLog] = useState<{ asOf: string; rows: Decision[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setListError(null);
    setLoading(true);
    axios.get<{ asOf: string; rows: Decision[] }>(`${PRICE_SUGGESTIONS_API}/log`, { quiet: true } as object)
      .then((r) => setLog(r.data && Array.isArray(r.data.rows) ? r.data : null))
      .catch((e) => { setListError(e); setLog(null); ToasterService.error(apiError(e, tx("Could not load the decisions"))); })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const rows: Row[] = useMemo(() => (log?.rows ?? []).map((r) => ({
    ...r, name: r.productName ?? r.productCode ?? t("Product #{id}", { id: r.productId }),
  })), [log]);

  const undo = async (r: Row) => {
    try {
      await axios.post(`${PRICE_SUGGESTIONS_API}/log/${r.id}/undo`, null, { quiet: true } as object);
      ToasterService.success(tx("{name} can be suggested again", { name: r.name }));
      load();
    } catch (e) {
      ToasterService.error(apiError(e, tx("The decision could not be taken back")));
    }
  };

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
    { key: "kind", label: tx("Suggestion"), sortable: true, minWidth: 170, render: (r) => <span className="text-sm">{kindLabel(r.kind)}</span> },
    {
      key: "acceptedPrice", label: tx("Price"), ...right, sortValueGetter: (r) => r.acceptedPrice ?? r.suggestedPrice,
      render: (r) => (
        <span className="text-sm">
          {r.acceptedPrice == null ? "—" : formatMoney(r.acceptedPrice)}
          <span className={small}>{tx("was {price}", { price: formatMoney(r.priceBefore) })}</span>
          {r.acceptedPrice !== r.suggestedPrice && <span className={small}>{tx("suggested {price}", { price: formatMoney(r.suggestedPrice) })}</span>}
        </span>
      ),
    },
    {
      key: "state", label: t("Status"), sortable: true, minWidth: 220, sortValueGetter: status,
      render: (r) => (
        <span className="text-sm">
          <span className={r.state === "ON" ? "font-medium text-emerald-700 dark:text-emerald-400" : ""}>{status(r)}</span>
          {r.priceListName && <span className={small}>{r.priceListName}</span>}
        </span>
      ),
    },
    {
      key: "decidedOn", label: tx("Decided"), sortable: true,
      render: (r) => (
        <span className="text-sm">
          {formatDate(r.decidedOn)}
          <span className={small}>{tx("until {date}", { date: formatDate(r.untilDate) })}</span>
          {r.decidedBy === EXPIRY_RULE ? <span className="mt-1 block"><ExpiryRuleMark /></span> : r.decidedBy && <span className={small}>{r.decidedBy}</span>}
        </span>
      ),
    },
    {
      key: "sold", label: tx("Sold since"), ...right, sortValueGetter: (r) => r.sold ?? -1,
      render: (r) => (
        <span className="text-sm">
          {r.sold == null ? "—" : formatNumber(r.sold, 0)}
          {r.expected != null && <span className={small}>{tx("{n} expected in {d} days", { n: formatNumber(r.expected, 0), d: r.days })}</span>}
        </span>
      ),
    },
    {
      key: "actions", label: t("Actions"),
      render: (r) => r.canUndo ? (
        <button type="button" className={ROW_ICON_BUTTON} title={tx("Suggest again")} aria-label={tx("Suggest again")} onClick={() => undo(r)}>
          <Undo2 size={16} />
        </button>
      ) : null,
    },
  ];
  const exportColumns: ReportColumn<Row>[] = [
    { label: "Product", value: (r) => r.name },
    { label: "Code", value: (r) => r.productCode ?? "" },
    { label: tx("Suggestion"), value: (r) => kindLabel(r.kind) },
    { label: t("Status"), value: status },
    { label: tx("Price before"), value: (r) => r.priceBefore, format: "money" },
    { label: tx("Suggested price"), value: (r) => r.suggestedPrice, format: "money" },
    { label: tx("Accepted price"), value: (r) => r.acceptedPrice, format: "money" },
    { label: tx("Decided"), value: (r) => formatDate(r.decidedOn) },
    { label: tx("Until"), value: (r) => formatDate(r.untilDate) },
    { label: tx("Days"), value: (r) => r.days, format: "number" },
    { label: tx("Sold since"), value: (r) => r.sold, format: "number" },
    { label: tx("Expected"), value: (r) => r.expected, format: "number" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={load} disabled={loading}>
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> {t("Refresh")}
        </button>
        <ExportButtons modules={["INVENTORY"]} disabled={loading || rows.length === 0}
          report={{ title: tx("Price decisions"), period: { preset: "custom", from: log?.asOf ?? "", to: log?.asOf ?? "" }, columns: exportColumns, rows, compact: true }} />
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {tx("Sold since: units sold less returns after the day it was accepted, at any price. Expected: the forecast at the old price. A difference can have other causes too, and a draft that isn't switched on changes nothing. The last 200 decisions.")}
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
        emptyState={
          <div className="flex flex-col items-center justify-center py-8">
            <History className="mb-3 h-12 w-12 text-gray-400" />
            <p className="text-sm text-gray-500">{tx("Nothing accepted or dismissed yet.")}</p>
          </div>
        }
      />
    </div>
  );
}
