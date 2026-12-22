import { t } from "../../i18n/i18n";

export type WpsState = "SENDING" | "SENT" | "UNSURE" | "ACCEPTED" | "REJECTED" | "FAILED" | "CANCELLED";

const STATES: Record<WpsState, { label: string; tone: string }> = {
  SENDING: { label: "Being sent", tone: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300" },
  SENT: { label: "Sent, waiting for the answer", tone: "bg-cyan-50 text-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300" },
  UNSURE: { label: "Ask the agent", tone: "bg-amber-100 text-amber-800 dark:bg-amber-900/20 dark:text-amber-300" },
  ACCEPTED: { label: "Accepted by the agent", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" },
  REJECTED: { label: "Refused by the agent", tone: "bg-rose-50 text-rose-700 dark:bg-rose-900/20 dark:text-rose-300" },
  FAILED: { label: "Not sent", tone: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300" },
  CANCELLED: { label: "Cancelled at the agent", tone: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300" },
};

/** How a run's salary file stands at the WPS agent. */
export function WpsStateChip({ state }: { state: WpsState }) {
  const s = STATES[state];
  return s ? <span className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.tone}`}>{t(s.label)}</span> : null;
}