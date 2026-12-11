import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { t } from "../../i18n/i18n";
import { formatDateTime } from "../../company/format";

// Service levels on tickets (backlog 8.6.4 step 1): what the ticket list and the ticket show of each SLA clock.

export const SLA_API = "/v1/api/crm/sla";

export interface SlaClock { due: string; doneAt?: string | null; state: string; minutesLeft?: number | null }
export interface TicketSla {
  ticketId: number; policyId: number; responseHours: number; resolveHours: number;
  response: SlaClock; resolve: SlaClock; pausedMinutes: number;
}
export interface SlaBoard { tickets: TicketSla[]; open: number; atRisk: number; breached: number }

const STATES: Record<string, { label: string; tone: string }> = {
  ON_TRACK: { label: "On track", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  AT_RISK: { label: "At risk", tone: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200" },
  PAUSED: { label: "Paused", tone: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-gray-300" },
  BREACHED: { label: "Missed", tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" },
  MET: { label: "Met", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
};

/** The SLA of every ticket the person sees, by ticket id; reload with the list. */
export function useTicketSla() {
  const [board, setBoard] = useState<SlaBoard | null>(null);
  const reload = useCallback(() => {
    axios.get<SlaBoard>(`${SLA_API}/tickets`).then((res) => setBoard(res.data)).catch(() => setBoard(null));
  }, []);
  useEffect(reload, [reload]);
  const byTicket = new Map((board?.tickets ?? []).map((s) => [s.ticketId, s]));
  return { board, byTicket, reload };
}

// "2 h 5 min", "45 min"
export const span = (minutes: number) => {
  const m = Math.abs(minutes);
  const h = Math.floor(m / 60);
  if (h >= 48) return t("{d} d {h} h", { d: String(Math.floor(h / 24)), h: String(h % 24) });
  return h > 0 ? t("{h} h {m} min", { h: String(h), m: String(m % 60) }) : t("{m} min", { m: String(m) });
};

/** The clock that matters now: the first answer until it's given, then resolving. */
export const currentClock = (s: TicketSla) => (s.response.doneAt || s.resolve.doneAt ? s.resolve : s.response);

export function SlaPill({ clock }: { clock: SlaClock }) {
  const s = STATES[clock.state] ?? STATES.ON_TRACK;
  const left = clock.minutesLeft;
  const extra = clock.doneAt || left == null || clock.state === "PAUSED" ? ""
    : left >= 0 ? ` · ${t("{time} left", { time: span(left) })}` : ` · ${t("{time} late", { time: span(left) })}`;
  return <span data-sla={clock.state} className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{t(s.label)}{extra}</span>;
}

/** The two clocks, for the ticket's own view. */
export function SlaDetail({ sla }: { sla: TicketSla }) {
  const line = (title: string, hours: number, clock: SlaClock) => (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm text-gray-700 dark:text-gray-200">
        {t(title)} <span className="text-xs text-slate-500">({t("{count} h", { count: String(hours) })})</span>
      </span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {clock.doneAt ? t("Done {time}", { time: formatDateTime(clock.doneAt) }) : t("Due {time}", { time: formatDateTime(clock.due) })}
        <SlaPill clock={clock} />
      </span>
    </div>
  );
  return (
    <div data-sla-detail className="space-y-1.5 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
      {line("First answer", sla.responseHours, sla.response)}
      {line("Resolved", sla.resolveHours, sla.resolve)}
      {sla.pausedMinutes > 0 && <p className="text-xs text-slate-500">{t("Waiting on the customer: {time}, not counted", { time: span(sla.pausedMinutes) })}</p>}
    </div>
  );
}
