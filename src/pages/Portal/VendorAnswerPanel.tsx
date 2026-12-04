// PUR-1: the vendor's answer to a purchase order in the vendor portal, shown in the order's details.
import { formatDate, formatDateTime } from "../../company/format";
import { tv } from "./portalShared";

interface Row {
  sentToVendorAt?: string | null;
  vendorAnswer?: string | null;
  vendorAnswerNote?: string | null;
  vendorAnsweredBy?: string | null;
  vendorAnsweredAt?: string | null;
  items?: { promisedDate?: string | null }[];
}

export default function VendorAnswerPanel({ row: record }: { row: object }) {
  const row = record as Row;
  if (!row.sentToVendorAt && !row.vendorAnswer) return null;
  const latest = (row.items ?? []).map((i) => i.promisedDate).filter((d): d is string => !!d).sort().pop();
  return (
    <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-gray-700">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{tv("Vendor's answer")}</div>
      {!row.vendorAnswer && <p className="mt-1 text-slate-500">{tv("The vendor hasn't answered in the vendor portal yet.")}</p>}
      {row.vendorAnswer && (
        <div className="mt-1 space-y-1">
          <div className={row.vendorAnswer === "DECLINED" ? "font-semibold text-rose-600" : "font-semibold text-emerald-700"}>
            {tv(row.vendorAnswer === "DECLINED" ? "Declined by the vendor" : "Accepted by the vendor")}
            {row.vendorAnswer === "ACCEPTED" && latest ? ` · ${tv("All lines by {date}", { date: formatDate(latest) })}` : ""}
          </div>
          {row.vendorAnswerNote && <p className="whitespace-pre-line text-slate-700 dark:text-gray-200">{row.vendorAnswerNote}</p>}
          {row.vendorAnsweredAt && (
            <p className="text-xs text-slate-500">{tv("Answered by {who} on {when}", { who: row.vendorAnsweredBy ?? "", when: formatDateTime(row.vendorAnsweredAt) })}</p>
          )}
        </div>
      )}
    </div>
  );
}
