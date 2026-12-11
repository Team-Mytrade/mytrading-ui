import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { Handshake, HeartPulse, PhoneCall } from "lucide-react";
import { formatDate, formatMoney, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "./crmShared";
import { useMyUsername } from "./crmOwnership";

// Customer health (backlog 8.6.5 step 1): how each customer is buying, from their invoices of the last two years.

export const HEALTH_API = "/v1/api/crm/customer-health";

export interface Health {
  customerId: number; customerName?: string | null; customerType?: string | null; status: string; score: number;
  recency: number; frequency: number; monetary: number; firstPurchase?: string | null; lastPurchase?: string | null;
  daysSince?: number | null; purchases12m: number; revenue12m?: number | null; last90?: number | null; prior90?: number | null;
  changePct?: number | null; buyingLess: boolean; usualGapDays?: number | null; nextOrderDue?: string | null; daysLate?: number | null;
  overdue?: number | null; overdueDays: number;
}
export interface HealthBoard { today: string; customers: Health[]; counts: Record<string, number>; amountsShown: boolean }

export const HEALTH_STATUSES: Record<string, { label: string; tone: string; hint: string }> = {
  AT_RISK: { label: "Slipping", tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300", hint: "Buying less, or the next order is well overdue" },
  DUE: { label: "Due to reorder", tone: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200", hint: "The next order is due now" },
  LAPSED: { label: "Stopped buying", tone: "bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-gray-200", hint: "Nothing for three usual gaps, or 180 days" },
  NEW: { label: "New", tone: "bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200", hint: "First bought in the last 90 days" },
  HEALTHY: { label: "Healthy", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300", hint: "Buying as usual" },
  NO_SALES: { label: "No sales", tone: "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400", hint: "Nothing invoiced in two years" },
};

export function HealthPill({ status }: { status: string }) {
  const s = HEALTH_STATUSES[status] ?? HEALTH_STATUSES.HEALTHY;
  return <span data-health={status} title={t(s.hint)} className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}</span>;
}

export function ScoreBar({ score }: { score: number }) {
  const tone = score >= 67 ? "bg-emerald-500" : score >= 34 ? "bg-amber-500" : "bg-rose-500";
  return (
    <span className="inline-flex items-center gap-2" title={t("Health score {score} of 100", { score: String(score) })}>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"><span className={`block h-full ${tone}`} style={{ width: `${score}%` }} /></span>
      <span className="text-xs tabular-nums text-slate-600 dark:text-gray-300">{score}</span>
    </span>
  );
}

/** "Due in 4 days" / "12 days late" / null. */
export const nextOrderText = (h: Health) => {
  if (h.daysLate == null || !h.nextOrderDue) return null;
  if (h.daysLate > 0) return t("{days} days late", { days: String(h.daysLate) });
  if (h.daysLate === 0) return t("Due today");
  return t("Due in {days} days", { days: String(-h.daysLate) });
};

/** What the rep should know in one line. */
export const healthReason = (h: Health) => {
  const parts: string[] = [];
  if (h.buyingLess && h.changePct != null) parts.push(t("Bought {pct}% less in the last 90 days than the 90 before", { pct: String(Math.abs(h.changePct)) }));
  if (h.daysLate != null && h.daysLate > 0) parts.push(t("Usually buys every {gap} days; nothing for {since} days", { gap: String(h.usualGapDays ?? ""), since: String(h.daysSince ?? "") }));
  if (h.status === "LAPSED" && h.daysLate == null && h.daysSince != null) parts.push(t("Nothing bought for {since} days", { since: String(h.daysSince) }));
  if (h.overdueDays > 30) parts.push(t("Has money {days} days overdue", { days: String(h.overdueDays) }));
  return parts.join(" · ");
};

const tomorrowAt10 = () => {
  const d = new Date(`${todayIso()}T10:00:00`);
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00:00`;
};

const ACT_ON = ["DUE", "AT_RISK", "LAPSED"];

/** The customer's health on the customer view (CRM readers; nothing when it can't be read). */
export function CustomerHealthCard({ customerId, customerName }: { customerId: number; customerName?: string | null }) {
  const navigate = useNavigate();
  const me = useMyUsername();
  const [busy, setBusy] = useState(false);
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => {
    let live = true;
    axios.get<Health>(`${HEALTH_API}/${customerId}`).then((res) => live && setH(res.data)).catch(() => live && setH(null));
    return () => { live = false; };
  }, [customerId]);
  if (!h) return null;
  const reason = healthReason(h);
  const next = nextOrderText(h);
  const name = customerName || h.customerName || t("the customer");

  // 8.6.5 step 2: a call for tomorrow 10:00 on the signed-in person's list
  const addCall = async () => {
    setBusy(true);
    try {
      await axios.post(`/v1/api/crm/activities`, {
        title: h.status === "DUE" ? t("Reorder call: {name}", { name }) : t("Win back {name}", { name }),
        description: reason || t("Ask about the next order"),
        activityType: "CALL",
        priority: h.status === "AT_RISK" ? "HIGH" : "MEDIUM",
        scheduledTime: tomorrowAt10(),
        assignedTo: me || null,
      }, { params: { customerId } });
      ToasterService.success(t("Call added"), t("It's in your task list for tomorrow at 10:00."));
    } catch (err) {
      ToasterService.error(apiError(err, "Couldn't add the task"));
    } finally {
      setBusy(false);
    }
  };

  // A deal for the next order: the deal form opens filled in (amount = their usual order, when amounts are shown)
  const newDeal = () => {
    const params = new URLSearchParams({ newCustomerId: String(customerId), dealName: t("Reorder: {name}", { name }) });
    if (h.revenue12m && h.purchases12m > 0) params.set("amount", String(Math.round(h.revenue12m / h.purchases12m)));
    const close = h.nextOrderDue && h.daysLate != null && h.daysLate < 0 ? h.nextOrderDue : todayIso();
    params.set("close", close.slice(0, 10));
    navigate(`/opportunities?${params.toString()}`);
  };
  const row = (label: string, value?: React.ReactNode) => (
    <div><dt className="text-xs text-slate-500">{t(label)}</dt><dd className="text-sm text-gray-800 dark:text-gray-100">{value ?? "—"}</dd></div>
  );
  return (
    <section data-customer-health className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white"><HeartPulse className="h-4 w-4 text-cyan-600" />{t("Customer health")}</h3>
        <span className="flex items-center gap-3"><HealthPill status={h.status} /><ScoreBar score={h.score} /></span>
      </div>
      {reason && <p className="mt-2 text-sm text-slate-700 dark:text-gray-300">{reason}</p>}
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {row("Last bought", h.lastPurchase ? `${formatDate(h.lastPurchase)} · ${t("{days} days ago", { days: String(h.daysSince ?? 0) })}` : null)}
        {row("Usually every", h.usualGapDays ? t("{days} days", { days: String(h.usualGapDays) }) : null)}
        {row("Next order", next)}
        {row("Buying days, 12 months", String(h.purchases12m))}
        {h.revenue12m != null && row("Bought, 12 months", formatMoney(h.revenue12m))}
        {h.changePct != null && row("Last 90 days", `${h.changePct > 0 ? "+" : ""}${h.changePct}%`)}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {ACT_ON.includes(h.status) && (
          <>
            <button type="button" disabled={busy} onClick={addCall} data-health-call
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60">
              <PhoneCall className="h-3.5 w-3.5" />{t("Add a call")}
            </button>
            <button type="button" onClick={newDeal} data-health-deal
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              <Handshake className="h-3.5 w-3.5" />{t("New deal")}
            </button>
          </>
        )}
        <Link to="/crm-customer-health" className="ms-auto text-xs font-semibold text-cyan-700">{t("All customers' health")}</Link>
      </div>
    </section>
  );
}
