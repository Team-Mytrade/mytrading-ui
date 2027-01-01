<<<<<<< Updated upstream
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
=======
import { EyeIcon, ClipboardDocumentCheckIcon } from "@heroicons/react/24/outline";
import { RowAction } from "../../components/common/RowAction";
import { useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
>>>>>>> Stashed changes
import { Link } from "react-router-dom";
import {
  AlertCircle, ArrowUpRight, BadgePercent, CalendarCheck2, CalendarX2, CheckCircle2, ChevronRight, ClipboardCheck, ClipboardList,
  Clock, CreditCard, Home, Inbox, PackageSearch, ReceiptText, RefreshCw, ShoppingCart, type LucideIcon,
} from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { Notice } from "../../components/phone/PhoneUi";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant } from "../../access/access";
import { t } from "../../i18n/i18n";
import { DASH_CARD, FilterChip } from "../Dashboard/dashboardKit";
import Decision from "./Decision";
import { ApprovalCard, ApprovalQueue, approvalQueues } from "./approvalQueues";

interface Loaded { cards: ApprovalCard[]; failed: boolean; loading: boolean }

const ICONS: Record<string, LucideIcon> = {
  credit: CreditCard, prices: BadgePercent, orders: ShoppingCart, requisitions: ClipboardList, payments: CreditCard, claims: ReceiptText,
  counts: PackageSearch, leave: CalendarCheck2, corrections: Clock, requests: Home, compoff: CalendarCheck2,
  leavecancel: CalendarX2, requestcancel: CalendarX2, compoffcancel: CalendarX2,
};
<<<<<<< Updated upstream
const ICON_CHIP = "grid shrink-0 place-items-center bg-cyan-50 text-cyan-700 ring-1 ring-cyan-100 dark:bg-cyan-400/15 dark:text-cyan-300 dark:ring-cyan-400/25";
const LINE = "border-[var(--page-line)] dark:border-[#363636]";
=======
const CARD = { gradient: "from-cyan-50 to-blue-50", borderColor: "border-cyan-100", labelColor: "text-cyan-700" };
// Names and notes may be in either language: each reads its own way and still lines up with its column
const LINE = "block truncate [text-align:left] rtl:[text-align:right]";
const MUTED = `${LINE} text-xs text-slate-500 dark:text-gray-400`;
>>>>>>> Stashed changes
/** What this person can decide; their own wait for someone else. */
const toDecide = (cards: ApprovalCard[] = []) => cards.filter((c) => !c.mine).length;

function CardRow({ card, onOpen }: { card: ApprovalCard; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen}
      className="group flex w-full items-center gap-4 px-4 py-3 text-start transition-colors hover:bg-cyan-50/60 dark:hover:bg-white/5">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="max-w-full truncate text-sm font-bold text-slate-900 dark:text-white">{card.title}</span>
          {card.mine && (
            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
              {t("Yours: someone else decides it")}
            </span>
          )}
        </span>
        {card.who && <span className="mt-0.5 block truncate text-[13px] text-slate-600 dark:text-gray-300">{card.who}</span>}
        {card.details[0] && <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-gray-400 md:hidden">{card.details[0]}</span>}
      </span>
      {/* On a wide screen what it is about has a column of its own */}
      <span className="hidden min-w-0 flex-1 md:block">
        {card.details.slice(0, 2).map((line, i) => (
          <span key={i} className={`block truncate ${i === 0 ? "text-[13px] text-slate-700 dark:text-gray-200" : "mt-0.5 text-xs text-slate-500 dark:text-gray-400"}`}>{line}</span>
        ))}
      </span>
      <span className="shrink-0 text-end text-[15px] font-bold tabular-nums text-slate-900 empty:hidden dark:text-white md:w-40 md:empty:block">{card.amount}</span>
      {!card.mine && (
        <span className="hidden w-20 shrink-0 rounded-lg border border-cyan-200 py-1.5 text-center text-xs font-semibold text-cyan-700 transition-colors group-hover:border-cyan-700 group-hover:bg-cyan-700 group-hover:text-white dark:border-cyan-400/30 dark:text-cyan-300 sm:inline-block">
          {t("Review")}
        </span>
      )}
      <span className={`shrink-0 text-slate-400 ${card.mine ? "sm:w-20" : "sm:hidden"}`}>
        <ChevronRight className="mx-auto h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </span>
    </button>
  );
}

/**
 * Everything waiting for this person's decision, on one page that fits a phone (backlog 9.1.3 step 3). Decisions go
 * through the same calls as on each thing's own page; what needs more than yes or no is opened there.
 */
export default function Approvals() {
  const { access, user } = useContext(AuthContext);
  const userId = String(user?.userId || user?.id || "");
  const queues = useMemo(
    () => (access.superAdmin && !getSelectedTenant() ? [] : approvalQueues(access, userId)),
    [access, userId],
  );
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const [open, setOpen] = useState<{ queue: ApprovalQueue; card: ApprovalCard } | null>(null);

  const load = useCallback(async (queue: ApprovalQueue) => {
    setLoaded((all) => ({ ...all, [queue.key]: { cards: all[queue.key]?.cards ?? [], failed: false, loading: true } }));
    try {
      // One's own last: they wait for someone else
      const cards = (await queue.load()).sort((a, b) => Number(!!a.mine) - Number(!!b.mine));
      setLoaded((all) => ({ ...all, [queue.key]: { cards, failed: false, loading: false } }));
    } catch {
      // What was there before isn't kept: it may have been decided since
      setLoaded((all) => ({ ...all, [queue.key]: { cards: [], failed: true, loading: false } }));
    }
  }, []);
  const loadAll = useCallback(() => { queues.forEach((queue) => void load(queue)); }, [queues, load]);
  useEffect(loadAll, [loadAll]);

  const [only, setOnly] = useState<string | null>(null);
  const loading = queues.some((q) => loaded[q.key]?.loading ?? true);
  const failed = queues.filter((q) => loaded[q.key]?.failed);
  const waiting = queues.filter((q) => (loaded[q.key]?.cards.length ?? 0) > 0);
  const total = waiting.reduce((n, q) => n + toDecide(loaded[q.key].cards), 0);
  // Once its last one is decided, everything is shown again
  const chosen = waiting.find((q) => q.key === only);
<<<<<<< Updated upstream
=======
  // The list gathers from several modules: it is exported only with the right to export each of them
  const exportAllowed = waiting.every((q) => hasPermission(access, `${q.module}:EXPORT`) && !pageDenied(access, q.page, "EXPORT"));

  const rows: Row[] = (chosen ? [chosen] : waiting).flatMap((queue) => loaded[queue.key].cards.map((card) => ({
    id: `${queue.key}-${card.id}`, title: card.title, who: card.who, type: t(queue.label), about: card.details.join(" · "), amount: card.amount ?? "", queue, card,
  })));

  const request: ColumnDef<Row> = {
    key: "title", label: "Request", sortable: true, minWidth: phone ? 190 : 230,
    exportValueGetter: (row) => (phone ? [row.title, row.who, row.type, row.about, row.amount] : [row.title, row.who]).filter(Boolean).join(" · "),
    render: (row) => (
      <>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span dir="auto" className="max-w-full truncate font-medium text-slate-800 dark:text-gray-100">{row.title}</span>
          {row.card.mine && (
            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
              {t("Yours: someone else decides it")}
            </span>
          )}
        </span>
        {row.who && <span dir="auto" className={MUTED}>{row.who}</span>}
        {phone && <span className={MUTED}>{row.type}</span>}
        {phone && row.card.details[0] && <span dir="auto" className={MUTED}>{row.card.details[0]}</span>}
        {phone && row.amount && <span className="block font-semibold text-slate-900 dark:text-white">{row.amount}</span>}
      </>
    ),
  };
  const actions: ColumnDef<Row> = {
    key: "actions", label: "Actions", headerClassName: "text-right", className: "text-right", minWidth: phone ? 90 : 110,
    render: (row) => (
      <div className="flex items-center justify-end gap-1">
        <RowAction icon={row.card.mine ? EyeIcon : ClipboardDocumentCheckIcon} tone={row.card.mine ? "plain" : "next"}
          label={`${t(row.card.mine ? "View" : "Review")}: ${row.title}`} onClick={() => setOpen(row)} />
        <Link to={row.queue.page} className={ROW_ICON_BUTTON} title={t("Open the page")} aria-label={`${t("Open the page")}: ${row.type}`}>
          <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </div>
    ),
  };
  const columns: ColumnDef<Row>[] = phone ? [request, actions] : [
    request,
    { key: "type", label: "Type", sortable: true, minWidth: 160 },
    {
      key: "amount", label: "Amount", minWidth: 150, headerClassName: "text-right", className: "text-right",
      render: (row) => <span className="whitespace-nowrap font-semibold text-slate-900 dark:text-white">{row.amount || "—"}</span>,
    },
    {
      key: "about", label: "Details", minWidth: 300, tooltipContent: (row) => row.about,
      render: (row) => row.card.details.slice(0, 2).map((line, i) => <span key={i} dir="auto" className={i === 0 ? LINE : MUTED}>{line}</span>),
    },
    actions,
  ];
>>>>>>> Stashed changes

  return (
    <>
      <PageMeta title={t("Approvals")} description="Everything waiting for your decision" />
      <PageBreadcrumb pageTitle="Approvals" />
      <div className="space-y-3 pb-16">
        {queues.length === 0 ? (
          <Notice tone="slate">
            {access.superAdmin ? t("Choose a company first.") : t("Your role doesn't approve anything. Ask your administrator if it should.")}
          </Notice>
        ) : (
          <div className={`${DASH_CARD} px-4 py-3`}>
            <div className="flex items-center gap-3">
              <span className={`${ICON_CHIP} h-10 w-10 rounded-xl`}><ClipboardCheck className="h-5 w-5" /></span>
              <p className="min-w-0 flex-1 text-base font-bold text-slate-900 dark:text-white" role="status">
                {loading ? t("Checking…") : t("{count} waiting for your decision", { count: total })}
              </p>
              <button type="button" onClick={loadAll} disabled={loading} title={t("Check again")} aria-label={t("Check again")}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-cyan-300 hover:text-cyan-700 disabled:opacity-50 dark:border-[#3a3a3a] dark:text-gray-300">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
            {waiting.length > 1 && (
              <div className={`mt-3 flex gap-2 overflow-x-auto border-t pt-3 sm:flex-wrap ${LINE}`}>
                <FilterChip label={t("All")} count={total} active={!chosen} onClick={() => setOnly(null)} />
                {waiting.map((q) => (
                  <FilterChip key={q.key} label={t(q.label)} count={toDecide(loaded[q.key].cards)} active={chosen === q} onClick={() => setOnly(q.key)} />
                ))}
              </div>
            )}
          </div>
        )}

        {failed.length > 0 && (
          <Notice tone="red">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                {t("These couldn't be read, so something may be waiting there:")} <strong>{failed.map((q) => t(q.label)).join(", ")}</strong>
              </span>
              <button type="button" onClick={() => failed.forEach((q) => void load(q))} className="shrink-0 text-xs font-bold underline-offset-2 hover:underline">
                {t("Try again")}
              </button>
            </div>
          </Notice>
        )}
        {loading && waiting.length === 0 && (
          <div className={`${DASH_CARD} animate-pulse px-4`} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`flex items-center gap-4 py-4 ${i ? `border-t ${LINE}` : ""}`}>
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-[#3a3a3a]" />
                  <div className="h-3 w-52 max-w-full rounded bg-slate-100 dark:bg-[#333333]" />
                </div>
                <div className="h-4 w-24 rounded bg-slate-200 dark:bg-[#3a3a3a]" />
              </div>
            ))}
          </div>
        )}
        {queues.length > 0 && !loading && failed.length === 0 && waiting.length === 0 && (
          <div className={`${DASH_CARD} flex flex-col items-center gap-3 px-4 py-16 text-center`}>
            <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300">
              <CheckCircle2 className="h-7 w-7" />
            </span>
            <p className="text-sm font-semibold text-slate-700 dark:text-gray-200">{t("Nothing is waiting for you.")}</p>
          </div>
        )}

        {(chosen ? [chosen] : waiting).map((queue) => {
          const Icon = ICONS[queue.key] ?? Inbox;
          return (
            <section key={queue.key} aria-label={t(queue.label)} className={`overflow-hidden ${DASH_CARD}`}>
              <div className={`flex items-center gap-2.5 border-b px-4 py-2.5 ${LINE}`}>
                <span className={`${ICON_CHIP} h-8 w-8 rounded-lg`}><Icon className="h-4 w-4" /></span>
                <h2 className="min-w-0 truncate text-sm font-bold text-slate-800 dark:text-gray-50">{t(queue.label)}</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 dark:bg-[#3a3a3a] dark:text-gray-200">
                  {toDecide(loaded[queue.key].cards)}
                </span>
                <Link to={queue.page} className="ms-auto inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400">
                  {t("Open the page")} <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
                </Link>
              </div>
              <ul>
                {loaded[queue.key].cards.map((card, i) => (
                  <li key={card.id} className={i ? `border-t ${LINE}` : ""}>
                    <CardRow card={card} onOpen={() => setOpen({ queue, card })} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {open && (
        <Decision key={`${open.queue.key}-${open.card.id}`} queue={open.queue} card={open.card}
          onClose={() => setOpen(null)} onDone={() => { setOpen(null); void load(open.queue); }} />
      )}
    </>
  );
}
