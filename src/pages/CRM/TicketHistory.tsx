import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import {
  ArrowDownWideNarrow, ArrowUpNarrowWide, Check, CheckCircle2, CircleDot, History, Hourglass, Lock, type LucideIcon, Mail, MessageCircle,
  MessageSquareText, Pencil, Reply, ShieldCheck, TicketPlus, UserRoundCheck, Wrench,
} from "lucide-react";
import { formatDate, formatDateTime, formatTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
import { apiError } from "./crmShared";
import { ToneWords } from "./ToneStrip";
import type { ToneMark } from "./toneText";
import { claimEventWords } from "./WarrantyRule";

// A service ticket's history: the levels it went through, and every step on a timeline. Opened from the history icon in the
// ticket list; the ticket itself shows the same timeline when its history is unfolded.

const API = "/v1/api/crm/tickets";

export interface TicketEvent { id: number; kind: string; newStatus?: string | null; text?: string | null; byName?: string | null; at?: string | null; channel?: string | null }
export interface TicketWithHistory { id: number; ticketNumber: string; subject: string; status: string; createdDate?: string | null; events?: TicketEvent[] }

const STATUS_LABELS: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", WAITING: "Waiting on customer", RESOLVED: "Resolved", CLOSED: "Closed" };
const LEVELS = Object.keys(STATUS_LABELS);
const DONE = new Set(["RESOLVED", "CLOSED"]);
const CHANNEL_LABELS: Record<string, string> = { PHONE: "Phone", EMAIL: "Email", WHATSAPP: "WhatsApp", WALK_IN: "In person", PORTAL: "Portal", OTHER: "Other" };
const EVENT_TEXT: Record<string, string> = { OPENED: "Opened the ticket", COMMENT: "Comment", STATUS: "Moved to", ASSIGNED: "Assigned", CHANGED: "Changed", MESSAGE: "Wrote", REPLY: "Answered" };
// The customer's messages and the answers to them, by how they came and went
const WROTE_BY: Record<string, string> = { EMAIL: "Wrote by email", WHATSAPP: "Wrote on WhatsApp", PORTAL: "Wrote on the portal" };
const ANSWERED_BY: Record<string, string> = { EMAIL: "Answered by email", WHATSAPP: "Answered on WhatsApp", PORTAL: "Answered on the portal" };

const statusName = (status: string) => t(STATUS_LABELS[status] ?? status);
const eventWords = (e: TicketEvent) =>
  e.kind === "MESSAGE" ? t(WROTE_BY[e.channel ?? ""] ?? "Wrote")
    : e.kind === "REPLY" ? t(ANSWERED_BY[e.channel ?? ""] ?? "Answered")
      : e.kind === "OPENED" && e.channel ? `${t("Opened the ticket")} · ${t(CHANNEL_LABELS[e.channel] ?? e.channel)}`
        : e.kind === "CLAIM" ? claimEventWords(e.newStatus)
          : t(EVENT_TEXT[e.kind] ?? e.kind);

const CYAN = "bg-cyan-100 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300";
const AMBER = "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300";
const VIOLET = "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300";
const GREEN = "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300";
const GREY = "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-gray-300";
const BLUE = "bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300";
const ROSE = "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300";

const STATUS_LOOK: Record<string, [LucideIcon, string]> = {
  OPEN: [CircleDot, CYAN], IN_PROGRESS: [Wrench, AMBER], WAITING: [Hourglass, VIOLET], RESOLVED: [CheckCircle2, GREEN], CLOSED: [Lock, GREY],
};
const EVENT_LOOK: Record<string, [LucideIcon, string]> = {
  OPENED: [TicketPlus, CYAN], COMMENT: [MessageSquareText, GREY], ASSIGNED: [UserRoundCheck, BLUE], CHANGED: [Pencil, GREY],
  MESSAGE: [MessageCircle, ROSE], REPLY: [Reply, CYAN], CLAIM: [ShieldCheck, VIOLET],
};
const lookOf = (e: TicketEvent): [LucideIcon, string] =>
  e.kind === "STATUS" ? STATUS_LOOK[e.newStatus ?? ""] ?? STATUS_LOOK.OPEN
    : e.kind === "MESSAGE" && e.channel === "EMAIL" ? [Mail, ROSE]
      : EVENT_LOOK[e.kind] ?? [CircleDot, GREY];

const stepsText = (count: number) => (count === 1 ? t("1 step") : t("{count} steps", { count: String(count) }));

/** Open → In progress → … : where the ticket stands, and when it last came to each level. */
function Levels({ ticket }: { ticket: TicketWithHistory }) {
  const events = ticket.events ?? [];
  const reached = new Map<string, string | null | undefined>([["OPEN", events.find((e) => e.kind === "OPENED")?.at ?? ticket.createdDate]]);
  events.forEach((e) => { if (e.kind === "STATUS" && e.newStatus) reached.set(e.newStatus, e.at); });
  // Waiting on the customer isn't a level every ticket goes through
  const levels = LEVELS.filter((s) => s !== "WAITING" || ticket.status === s || reached.has(s));
  const now = levels.indexOf(ticket.status);
  return (
    <ol className="flex" data-ticket-levels>
      {levels.map((level, i) => {
        const current = i === now;
        const passed = i < now && reached.has(level);
        const [Icon, colors] = STATUS_LOOK[level];
        return (
          <li key={level} data-level={level} aria-current={current ? "step" : undefined} className="relative flex min-w-0 flex-1 flex-col items-center px-1 text-center">
            {i > 0 && <span aria-hidden="true" className={`absolute end-1/2 top-[18px] h-0.5 w-full ${i <= now ? "bg-cyan-500" : "bg-slate-200 dark:bg-gray-700"}`} />}
            <span className={`relative z-10 grid h-9 w-9 place-items-center rounded-full ring-4 ${current ? `${colors} ring-cyan-500/30`
              : passed ? "bg-cyan-600 text-white ring-white dark:ring-gray-900" : "bg-slate-100 text-slate-400 ring-white dark:bg-gray-800 dark:text-gray-500 dark:ring-gray-900"}`}>
              {passed ? <Check className="h-4 w-4" aria-hidden="true" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
            </span>
            <span className={`mt-2 text-xs ${current ? "font-semibold text-slate-900 dark:text-white" : passed ? "font-medium text-slate-700 dark:text-gray-200" : "text-slate-400 dark:text-gray-500"}`}>{statusName(level)}</span>
            {(current || passed) && reached.get(level) && <span className="mt-0.5 hidden text-[11px] text-slate-500 sm:block dark:text-gray-400">{formatDateTime(reached.get(level))}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Every step under its day, each with the icon of what happened. */
export function TicketTimeline({ events, tone, newestFirst = false }: { events: TicketEvent[]; tone?: ToneMark; newestFirst?: boolean }) {
  const days = useMemo(() => {
    const found: { day: string; events: TicketEvent[] }[] = [];
    (newestFirst ? [...events].reverse() : events).forEach((e) => {
      const day = formatDate(e.at);
      const last = found[found.length - 1];
      if (last?.day === day) last.events.push(e);
      else found.push({ day, events: [e] });
    });
    return found;
  }, [events, newestFirst]);
  if (!events.length) return <p className="py-6 text-center text-sm text-slate-500">{t("No history yet.")}</p>;
  return (
    <div className="space-y-4" data-ticket-timeline>
      {days.map(({ day, events: steps }, d) => (
        <section key={`${day}-${d}`}>
          <h3 className="mb-3 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-gray-300">{day}</h3>
          <ol>
            {steps.map((e, i) => {
              const [Icon, colors] = lookOf(e);
              return (
                <li key={e.id} data-event={e.kind} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 start-[17px] top-9 w-0.5 bg-slate-200 dark:bg-gray-700" />}
                  <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full ${colors}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-gray-100">
                        {eventWords(e)}
                        {e.kind === "STATUS" && e.newStatus && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors}`}>{statusName(e.newStatus)}</span>}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-gray-400">{formatTime(e.at)}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-gray-400"><bdi>{e.byName || "—"}</bdi></div>
                    {e.text && (
                      <div dir="auto" className={`mt-1.5 whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-gray-200 ${
                        e.kind === "MESSAGE" ? "bg-rose-50 dark:bg-rose-400/10" : e.kind === "REPLY" ? "bg-cyan-50 dark:bg-cyan-400/10" : "bg-slate-50 dark:bg-white/5"}`}>
                        {e.kind === "MESSAGE" ? <ToneWords text={e.text} mark={tone} /> : e.text}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** In the ticket: one line with the last step; a click unfolds the timeline. */
export function TicketHistoryFold({ events, tone, open, onToggle }: { events: TicketEvent[]; tone?: ToneMark; open: boolean; onToggle: () => void }) {
  const last = events[events.length - 1];
  return (
    <section className="rounded-xl border border-gray-200 dark:border-gray-700">
      <button type="button" onClick={onToggle} aria-expanded={open} title={t(open ? "Hide the history" : "Show the history")} data-history-toggle
        className="flex w-full items-center gap-3 rounded-xl p-3 text-start transition hover:bg-cyan-50/60 dark:hover:bg-white/5">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${CYAN}`}><History className="h-4 w-4" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-800 dark:text-gray-100">{t("History")}</span>
          {last && !open && (
            <span className="block truncate text-xs text-slate-500 dark:text-gray-400">
              {eventWords(last)}{last.kind === "STATUS" && last.newStatus ? ` ${statusName(last.newStatus)}` : ""} · <bdi>{last.byName || "—"}</bdi> · {formatDateTime(last.at)}
            </span>
          )}
        </span>
        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-gray-300">{stepsText(events.length)}</span>
      </button>
      {open && <div className="border-t border-gray-100 p-4 dark:border-gray-800"><TicketTimeline events={events} tone={tone} /></div>}
    </section>
  );
}

const BUTTON = "inline-flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";

/** The window behind the history icon in the ticket list. */
export default function TicketHistory({ ticket: row, tone, onClose, onOpenTicket }: { ticket: TicketWithHistory; tone?: ToneMark; onClose: () => void; onOpenTicket: () => void }) {
  const [ticket, setTicket] = useState<TicketWithHistory | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [newestFirst, setNewestFirst] = useState(true);
  const load = useCallback(async () => {
    try {
      const { data } = await axios.get<TicketWithHistory>(`${API}/${row.id}`);
      setTicket(data);
      setProblem(null);
    } catch (err) {
      setProblem(apiError(err, "The history could not be loaded"));
    }
  }, [row.id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const events = ticket?.events ?? [];
  const reopened = events.filter((e, i) => e.kind === "STATUS" && e.newStatus && !DONE.has(e.newStatus)
    && DONE.has(events.slice(0, i).reverse().find((x) => x.kind === "STATUS")?.newStatus ?? "")).length;
  const Order = newestFirst ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="ticket-history-title" data-ticket-history
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <DrawerHeader id="ticket-history-title" icon={<History />} title={t("Ticket history")} subtitle={<bdi>{`${row.ticketNumber} · ${row.subject}`}</bdi>} onClose={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {problem ? <LoadProblem message={problem} onRetry={load} />
            : !ticket ? (
              <div className="space-y-4" role="status" aria-label={t("Loading...")}>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex animate-pulse gap-3">
                    <span className="h-9 w-9 rounded-full bg-slate-200 dark:bg-gray-700" />
                    <span className="h-14 flex-1 rounded-lg bg-slate-100 dark:bg-gray-800" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700"><Levels ticket={ticket} /></div>
                <div className="my-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                    {stepsText(events.length)}
                    {reopened > 0 && <> · <span className="text-amber-700 dark:text-amber-300">{reopened === 1 ? t("Reopened once") : t("Reopened {count} times", { count: String(reopened) })}</span></>}
                  </span>
                  <button type="button" onClick={() => setNewestFirst(!newestFirst)} title={t("Turn the order round")}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-white/5">
                    <Order className="h-4 w-4" aria-hidden="true" />{t(newestFirst ? "Newest first" : "Oldest first")}
                  </button>
                </div>
                <TicketTimeline events={events} tone={tone} newestFirst={newestFirst} />
              </>
            )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <button type="button" onClick={onOpenTicket} className={BUTTON}>{t("Open the ticket")}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
