import { useState } from "react";
import axios from "axios";
import { formatMoney } from "../company/format";
import { PHONE_CARD } from "../components/phone/PhoneUi";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Reason = "PLANNED" | "NOT_VISITED" | "QUOTES" | "OVERDUE";
interface Stop {
  order: number; partyType: string; partyId: number; name: string | null; plannedVisitId: number | null; score: number; reasons: Reason[];
  daysSinceVisit: number | null; openQuotes: number; quotesValue: number | null; quotesCurrency: string | null; overdueInvoices: number;
  overdueAmount: number | null; kmFromPrevious: number | null; placeKnown: boolean;
}
interface View { on: boolean; day: string | null; amountsShown: boolean; plan: { stops: Stop[]; startKnown: boolean; totalKm: number | null; candidates: number } | null }

const km = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });

/**
 * Smart check field.visit-plan on My day: today's visits chosen from visits planned, customers not seen for a month,
 * quotations waiting and overdue invoices, in route order from the last check-in. Plan puts one on today's visits.
 */
export default function VisitDayPlan({ canPlan, onPlanned, className = PHONE_CARD }: { canPlan: boolean; onPlanned: () => void; className?: string }) {
  const [version, setVersion] = useState(0);
  const view = useCheck<View>(`/v1/api/crm/visits/day-plan?v=${version}`);
  const [busy, setBusy] = useState<number | null>(null);
  const plan = view?.plan;
  if (!view?.on || !plan || !plan.stops.length) return null;

  const why = (s: Stop) => s.reasons.map((r) => {
    if (r === "PLANNED") return st("planned for today");
    if (r === "NOT_VISITED") return s.daysSinceVisit == null ? st("not visited yet") : st("not visited for {days} days", { days: s.daysSinceVisit });
    if (r === "QUOTES") return s.quotesValue != null
      ? st("{count} quotations waiting ({value})", { count: s.openQuotes, value: formatMoney(Number(s.quotesValue), s.quotesCurrency ?? undefined) })
      : st("{count} quotations waiting", { count: s.openQuotes });
    return s.overdueAmount != null
      ? st("{count} invoices overdue ({value})", { count: s.overdueInvoices, value: formatMoney(Number(s.overdueAmount)) })
      : st("{count} invoices overdue", { count: s.overdueInvoices });
  }).join(" · ");

  const add = async (s: Stop) => {
    setBusy(s.partyId);
    try {
      await axios.post("/v1/api/crm/visits", { partyType: s.partyType, partyId: s.partyId, plannedDate: view.day, purpose: why(s) });
      ToasterService.success(st("Added to today's visits"));
      setVersion((v) => v + 1);
      onPlanned();
    } catch (e) {
      ToasterService.error(apiError(e, st("The visit couldn't be planned")));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={className} data-smart-check="visit-plan">
      <h2 className="text-base font-semibold">{st("Suggested route for today")}</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
        {plan.totalKm != null
          ? st("{count} stops, about {km} km in straight lines{from}.", { count: plan.stops.length, km: km(plan.totalKm), from: plan.startKnown ? st(" from your last check-in") : "" })
          : st("{count} stops. Places are known once someone checks in there.", { count: plan.stops.length })}
      </p>
      <ol className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
        {plan.stops.map((s) => (
          <li key={`${s.partyType}-${s.partyId}`} className="flex items-start gap-3 py-2.5" data-stop={s.partyId}>
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-xs font-semibold text-white">{s.order}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{s.name}</span>
              <span className="block text-xs text-slate-500 dark:text-gray-400">{why(s)}</span>
              {s.kmFromPrevious != null && <span className="block text-xs text-slate-400">{st("{km} km from the stop before", { km: km(s.kmFromPrevious) })}</span>}
              {!s.placeKnown && <span className="block text-xs text-slate-400">{st("Place not known yet")}</span>}
            </span>
            {s.plannedVisitId == null && canPlan && (
              <button type="button" disabled={busy === s.partyId} onClick={() => void add(s)}
                className="shrink-0 rounded-lg border border-cyan-300 px-2.5 py-1 text-xs font-semibold text-cyan-700 disabled:opacity-50 dark:border-cyan-800 dark:text-cyan-300">
                {st("Plan")}
              </button>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-1 text-xs text-slate-400">{st("From your visits, quotations waiting for an answer and overdue invoices. Distances are straight lines, not roads.")}</p>
    </section>
  );
}
