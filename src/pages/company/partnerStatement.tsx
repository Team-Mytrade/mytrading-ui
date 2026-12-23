import { formatAmount, formatDate, formatMonth } from "../../company/format";
import { BADGE, CommissionLine, CommissionStatement, STATEMENT_STATUS, px } from "../../platform/partnersApi";
import { CARD_TITLE } from "../Payroll/hrmsUi";
import { ExportButtons, ReportExport } from "../reports/center/reportKit";
import { TD, TH } from "../Invoice/consolidation/consolidation";

const cycle = (l: CommissionLine) => px(l.billingCycle === "YEARLY" ? "Yearly" : "Monthly");
const kind = (l: CommissionLine) => px(l.kind === "RENEWAL" ? "Renewal period" : "First year");
const amount = (value: number | null, currency: string | null) => (value == null ? "—" : `${currency ?? ""} ${formatAmount(value, currency)}`.trim());
const FLAGS: Record<string, string> = {
  REPLACED: "Another period was set in its place", OVERLAPS: "A settled period covers these days", NO_PRICE: "No price agreed",
};
export const monthName = (month: string) => formatMonth(`${month}-01`);
export const totalsText = (s: CommissionStatement) => (s.totals.length ? s.totals.map((x) => amount(x.amount, x.currency)).join(" + ") : "0");

const report = (s: CommissionStatement): ReportExport<CommissionLine> => {
  const [year, month] = s.month.split("-").map(Number);
  const last = String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0");
  return {
    title: px("Partner commission"),
    period: { preset: "custom", from: `${s.month}-01`, to: `${s.month}-${last}` },
    columns: [
      { label: px("Customer"), value: (l) => l.customerName },
      { label: px("Plan"), value: (l) => l.planName },
      { label: px("Billing"), value: cycle },
      { label: px("From"), value: (l) => formatDate(l.periodStart) },
      { label: px("To"), value: (l) => formatDate(l.periodEnd) },
      { label: px("Kind"), value: kind },
      { label: px("Currency"), value: (l) => l.currency },
      { label: px("Plan price"), value: (l) => l.price, format: "number" },
      { label: "%", value: (l) => l.rate, format: "number" },
      { label: px("Commission"), value: (l) => l.amount, format: "number" },
    ],
    rows: s.lines.filter((l) => l.include),
    details: [
      { label: px("Partner"), value: s.partnerName },
      { label: px("Status"), value: px(STATEMENT_STATUS[s.status].label) + (s.paidOn ? ` · ${formatDate(s.paidOn)}${s.paidReference ? ` · ${s.paidReference}` : ""}` : "") },
      { label: px("Total"), value: totalsText(s) },
    ],
  };
};

/** One month's commission (7.3.1 step 2). onChoice: the platform ticks the periods it settles. */
export function StatementView({ statement: s, onChoice, modules }: {
  statement: CommissionStatement; onChoice?: (periodId: number, include: boolean) => void; modules: string[];
}) {
  return (
    <div className="overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h3 className={CARD_TITLE}>
          {monthName(s.month)} <span className={`${BADGE} ms-1 ${STATEMENT_STATUS[s.status].tone}`}>{px(STATEMENT_STATUS[s.status].label)}</span>
          <span className="ms-2">{totalsText(s)}</span>
          {s.paidOn && <span className="ms-2 text-xs font-normal text-slate-500">{px("Paid on {date}", { date: formatDate(s.paidOn) })}{s.paidReference && ` · ${s.paidReference}`}</span>}
        </h3>
        <span className="flex gap-2"><ExportButtons report={report(s)} modules={modules} disabled={!s.lines.some((l) => l.include)} /></span>
      </div>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]">
          <tr>
            {onChoice && <th className={TH}>{px("Settle")}</th>}
            {["Customer", "Plan", "Period", "Kind", "Plan price", "%", "Commission"].map((h) => <th key={h} className={TH}>{px(h)}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {s.lines.length === 0 ? <tr><td colSpan={8} className="px-3 py-6 text-center text-sm text-slate-400">{px("No paid periods started")}</td></tr> : s.lines.map((l) => (
            <tr key={l.periodId} className={l.include ? "" : "opacity-60"}>
              {onChoice && <td className={TD}><input type="checkbox" checked={l.include} disabled={l.price == null} aria-label={`${px("Settle")} ${l.customerName} ${l.periodStart}`} onChange={(e) => onChoice(l.periodId, e.target.checked)} /></td>}
              <td className={`${TD} font-semibold`}>{l.customerName}{l.flag && <span className="block text-xs font-normal text-amber-700 dark:text-amber-300">{px(FLAGS[l.flag])}</span>}</td>
              <td className={TD}>{l.planName ?? "—"} · {cycle(l)}</td>
              <td className={TD}>{formatDate(l.periodStart)} – {formatDate(l.periodEnd)}</td>
              <td className={TD}>{kind(l)}</td>
              <td className={TD}><bdi dir="ltr">{amount(l.price, l.currency)}</bdi></td>
              <td className={TD}>{l.rate ?? "—"}</td>
              <td className={`${TD} font-semibold`}><bdi dir="ltr">{amount(l.amount, l.currency)}</bdi></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}