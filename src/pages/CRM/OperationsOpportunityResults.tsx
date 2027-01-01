import { useEffect, useState } from "react";
import axios from "axios";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, formatMoney } from "../../company/format";
import { TotalCard } from "../reports/center/reportKit";
import { apiError, CRM_API } from "./crmShared";
import { tx } from "./operationsOpportunitiesText";

/** What came of the opportunities from operations, by reason (8.7.4 step 3): how many became deals and were won. */
interface Row {
  reason: string | null; listed: number; waiting: number; noLongerApply: number; dismissed: number; tasks: number; deals: number; dealsOpen: number;
  won: number; lost: number; wonValue: number | null; notConverted: number;
}
interface Results { from: string; to: string; canSeeValue: boolean; currency: string | null; reasons: Row[]; total: Row }

const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");

export default function OperationsOpportunityResults({ days, labels }: { days: number; labels: Record<string, string> }) {
  const [listError, setListError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<Results | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setListError(null);
    let current = true;
    setLoading(true);
    axios.get<Results>(`${CRM_API}/operation-signals/results`, { params: { days }, quiet: true } as object)
      .then((r) => { if (current) setData(Array.isArray(r.data?.reasons) ? r.data : null); })
      .catch((e) => { if (current) { setListError(e); setData(null); ToasterService.error(apiError(e, tx("The results could not be loaded"))); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [days, retry]);

  const total = data?.total;
  const count = (key: keyof Row, label: string, minWidth = 80): ColumnDef<Row & { id: string }> => ({
    key, label: tx(label), minWidth, headerClassName: "text-right", className: "text-right",
    render: (r) => <span className="text-sm">{r[key]}</span>,
  });
  const columns: ColumnDef<Row & { id: string }>[] = [
    { key: "reason", label: tx("Reason"), minWidth: 170, render: (r) => <span className="text-sm font-medium">{tx(labels[r.id] ?? r.id)}</span> },
    count("listed", "Listed"), count("waiting", "Waiting"), count("dismissed", "Dismissed", 95), count("noLongerApply", "Lapsed"),
    count("tasks", "Tasks made"), count("deals", "Deals made"), count("won", "Won"), count("lost", "Lost"),
    ...(data?.canSeeValue ? [{
      key: "wonValue", label: tx("Won value"), minWidth: 100, headerClassName: "text-right", className: "text-right",
      render: (r: Row) => <span className="text-sm">{r.won === 0 ? "—" : formatMoney(r.wonValue ?? 0)}</span>,
    } as ColumnDef<Row & { id: string }>] : []),
  ];

  return (
    <div className="space-y-4">
      {total && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tx("Listed")} value={String(total.listed)} hint={tx("Since {date}", { date: formatDate(data.from) })} />
          <TotalCard label={tx("Deals made")} value={String(total.deals)} hint={tx("{share} of what was listed", { share: share(total.deals, total.listed) })} />
          <TotalCard label={tx("Won")} value={String(total.won)} hint={tx("{share} of the deals made; {n} still open", { share: share(total.won, total.deals), n: total.dealsOpen })} />
          {data.canSeeValue && (
            <TotalCard label={tx("Won value")} value={formatMoney(total.wonValue ?? 0)}
              hint={total.notConverted > 0 ? tx("Left out for want of an exchange rate: {n}", { n: total.notConverted }) : undefined} />
          )}
        </div>
      )}
      <ReusableTable data={(data?.reasons ?? []).map((r) => ({ ...r, id: r.reason ?? "" }))} loadError={listError} onRetry={() => setRetry((n) => n + 1)} columns={columns} pageSize={10} loading={loading} searchable={false}
        emptyState={<div className="py-10 text-center text-sm text-gray-500">{tx("The results could not be loaded")}</div>} />
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {tx("Counts what was listed in the period and what has become of it by today. Lapsed: it no longer applied before anyone decided. Only deals made from this page count, not those made later from a task.")}
      </p>
    </div>
  );
}
