import { LayoutDashboard } from "lucide-react";
import { formatNumber } from "../../company/format";
import { branchLabel, useMyBranches } from "../../company/branchesApi";
import { t } from "../../i18n/i18n";
import { pathWords } from "../../shortpaths/ShortPathDialog";
import type { CardList } from "./cardViews";

const AR: Record<string, string> = {
  "From the dashboard:": "من لوحة المعلومات:",
  "1 record": "سجل واحد",
  "{count} records": "{count} من السجلات",
  "{count} units": "{count} وحدة",
  "Show everything": "عرض الكل",
  "These records couldn't be picked out, so everything is listed.": "تعذّر تحديد هذه السجلات، لذلك تُعرض كلها.",
  "Orders that count as sales": "الأوامر المحتسبة كمبيعات",
  "Customers with sales orders": "عملاء لديهم أوامر بيع",
  "Purchase orders that are not cancelled": "أوامر الشراء غير الملغاة",
  "Awaiting approval": "بانتظار الموافقة",
  "Invoices with money collected": "فواتير حُصّلت منها مبالغ",
  "Open deals": "الصفقات المفتوحة",
  "Deals won": "الصفقات المكسوبة",
  "Your deals closing within 7 days": "صفقاتك التي تُغلق خلال 7 أيام",
  "Your new leads": "عملاؤك المحتملون الجدد",
  "Partially paid": "مدفوعة جزئيًا",
  Void: "لاغية",
};
const w = pathWords(AR);

/** Above a list opened from a dashboard card: what it lists, how many and how much, and the way back to everything. */
export default function CardNotice({ card, rows, loading = false, className = "" }: { card: CardList; rows: object[]; loading?: boolean; className?: string }) {
  // Nothing narrowed or added up: the page is as it always is
  if (!card.narrows && !card.adds && !card.branch) return null;
  return <Notice card={card} rows={rows} loading={loading} className={className} />;
}

function Notice({ card, rows, loading, className }: { card: CardList; rows: object[]; loading: boolean; className: string }) {
  const { branches } = useMyBranches();
  const amount = card.amountOf(rows);
  const busy = loading || card.waiting;
  const facts = [
    rows.length === 1 ? w("1 record") : w("{count} records", { count: formatNumber(rows.length) }),
    amount === null ? null : typeof amount === "string" ? amount : w("{count} units", { count: formatNumber(amount.units) }),
  ].filter(Boolean);
  return (
    <div role="status" data-card-notice
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-2 text-sm text-cyan-900 dark:border-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-100 ${className}`}>
      <p className="flex min-w-0 flex-wrap items-center gap-x-2">
        <LayoutDashboard className="h-4 w-4 flex-none text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
        <span>{w("From the dashboard:")} <strong className="font-semibold">{w(card.label)}</strong></span>
        {!busy && !card.failed && facts.map((fact) => <bdi key={fact} className="tabular-nums">· {fact}</bdi>)}
        {card.branch && <bdi>· {t("Branch")}: {branchLabel(branches, Number(card.branch))}</bdi>}
        {card.failed && <span className="text-amber-800 dark:text-amber-300">{w("These records couldn't be picked out, so everything is listed.")}</span>}
      </p>
      <button type="button" onClick={card.clear} className="rounded py-1 font-semibold text-cyan-700 hover:text-cyan-900 hover:underline dark:text-cyan-300 dark:hover:text-cyan-200">
        {w("Show everything")}
      </button>
    </div>
  );
}
