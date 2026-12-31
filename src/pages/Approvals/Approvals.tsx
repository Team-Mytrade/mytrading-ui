import { useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
<<<<<<< Updated upstream
import { ArrowPathIcon, CheckCircleIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { Notice, PHONE_CARD } from "../../components/phone/PhoneUi";
=======
import {
  AlertCircle, ArrowUpRight, BadgePercent, CalendarCheck2, CalendarX2, ClipboardCheck, ClipboardList,
  Clock, CreditCard, Home, Inbox, PackageSearch, ReceiptText, ShoppingCart, type LucideIcon,
} from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { Notice } from "../../components/phone/PhoneUi";
>>>>>>> Stashed changes
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant, hasPermission, pageDenied } from "../../access/access";
import { t } from "../../i18n/i18n";
<<<<<<< Updated upstream
=======
import { ROW_ICON_BUTTON } from "../Payroll/hrmsUi";
>>>>>>> Stashed changes
import Decision from "./Decision";
import { ApprovalCard, ApprovalQueue, approvalQueues } from "./approvalQueues";

interface Loaded { cards: ApprovalCard[]; failed: boolean; loading: boolean }
/** One line of the list; ids are only unique within their queue. */
interface Row { id: string; title: string; who: string; type: string; about: string; amount: string; queue: ApprovalQueue; card: ApprovalCard }

<<<<<<< Updated upstream
=======
const ICONS: Record<string, LucideIcon> = {
  credit: CreditCard, prices: BadgePercent, orders: ShoppingCart, requisitions: ClipboardList, payments: CreditCard, claims: ReceiptText,
  counts: PackageSearch, leave: CalendarCheck2, corrections: Clock, requests: Home, compoff: CalendarCheck2,
  leavecancel: CalendarX2, requestcancel: CalendarX2, compoffcancel: CalendarX2,
};
const CARD = { gradient: "from-cyan-50 to-blue-50", borderColor: "border-cyan-100", labelColor: "text-cyan-700" };
// Names and notes may be in either language: each reads its own way and still lines up with its column
const LINE = "block truncate [text-align:left] rtl:[text-align:right]";
const MUTED = `${LINE} text-xs text-slate-500 dark:text-gray-400`;
const PILL = "whitespace-nowrap rounded-full border px-3 py-0.5 text-[11px] font-medium leading-5 transition";
const REVIEW = `${PILL} border-transparent bg-cyan-600 text-white hover:bg-cyan-700`;
const VIEW = `${PILL} border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800`;
/** What this person can decide; their own wait for someone else. */
const toDecide = (cards: ApprovalCard[] = []) => cards.filter((c) => !c.mine).length;

// On a phone each line is one column, so nothing has to be scrolled sideways to decide
const PHONE = "(max-width: 767px)";
const watchPhone = (changed: () => void) => {
  const screen = window.matchMedia(PHONE);
  screen.addEventListener("change", changed);
  return () => screen.removeEventListener("change", changed);
};
const isPhone = () => window.matchMedia(PHONE).matches;

>>>>>>> Stashed changes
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

<<<<<<< Updated upstream
  const loading = queues.some((q) => loaded[q.key]?.loading ?? true);
  const failed = queues.filter((q) => loaded[q.key]?.failed);
  const waiting = queues.filter((q) => (loaded[q.key]?.cards.length ?? 0) > 0);
=======
  const [only, setOnly] = useState<string | null>(null);
  const phone = useSyncExternalStore(watchPhone, isPhone);
  const loading = queues.some((q) => loaded[q.key]?.loading ?? true);
  const failed = queues.filter((q) => loaded[q.key]?.failed);
  const waiting = queues.filter((q) => (loaded[q.key]?.cards.length ?? 0) > 0);
  const total = waiting.reduce((n, q) => n + toDecide(loaded[q.key].cards), 0);
  // Once its last one is decided, everything is shown again
  const chosen = waiting.find((q) => q.key === only);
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
    key: "actions", label: "Actions", headerClassName: "text-right", className: "text-right", minWidth: phone ? 130 : 150,
    render: (row) => (
      <div className="flex items-center justify-end gap-1">
        <button type="button" className={row.card.mine ? VIEW : REVIEW} aria-label={`${t(row.card.mine ? "View" : "Review")}: ${row.title}`} onClick={() => setOpen(row)}>
          {t(row.card.mine ? "View" : "Review")}
        </button>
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
<<<<<<< Updated upstream
      <div className="mx-auto max-w-3xl space-y-4 pb-16">
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-sm text-slate-600 dark:text-gray-300">
            {loading ? t("Checking…") : t("{count} waiting for your decision", { count: waiting.reduce((n, q) => n + loaded[q.key].cards.filter((c) => !c.mine).length, 0) })}
          </p>
          <button type="button" onClick={loadAll} disabled={loading} title={t("Check again")} aria-label={t("Check again")}
            className="rounded-lg p-2 text-slate-500 hover:bg-white disabled:opacity-50 dark:hover:bg-gray-800">
            <ArrowPathIcon className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {queues.length === 0 && (
          <Notice tone="slate">
            {access.superAdmin ? t("Choose a company first.") : t("Your role doesn't approve anything. Ask your administrator if it should.")}
          </Notice>
=======
      <div className="w-full max-w-none space-y-4 py-4">
        {queues.length === 0 ? (
          <Notice tone="slate">
            {access.superAdmin ? t("Choose a company first.") : t("Your role doesn't approve anything. Ask your administrator if it should.")}
          </Notice>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatsCard {...CARD} label="Waiting for your decision" value={total} icon={<ClipboardCheck />} loading={loading && waiting.length === 0}
              onClick={() => setOnly(null)} onRefresh={loadAll} exportAllowed={exportAllowed} />
            {waiting.map((q) => {
              const Icon = ICONS[q.key] ?? Inbox;
              const selected = chosen === q;
              return (
                <StatsCard key={q.key} {...CARD} label={q.label} value={toDecide(loaded[q.key].cards)} icon={<Icon />} selected={selected}
                  title={selected ? t("Show all records") : t("Show only: {label}", { label: t(q.label) })}
                  onClick={() => setOnly(selected ? null : q.key)} onRefresh={loadAll} exportAllowed={exportAllowed} />
              );
            })}
          </div>
>>>>>>> Stashed changes
        )}
        {failed.length > 0 && (
          <Notice tone="red">
            {t("These couldn't be read, so something may be waiting there:")} {failed.map((q) => t(q.label)).join(", ")}
          </Notice>
        )}
<<<<<<< Updated upstream
        {queues.length > 0 && !loading && failed.length === 0 && waiting.length === 0 && (
          <div className={`${PHONE_CARD} flex flex-col items-center gap-2 py-10 text-center`}>
            <CheckCircleIcon className="h-10 w-10 text-emerald-500" />
            <p className="text-sm text-slate-600 dark:text-gray-300">{t("Nothing is waiting for you.")}</p>
          </div>
        )}

        {waiting.map((queue) => (
          <section key={queue.key} aria-label={t(queue.label)}>
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-gray-100">
                {t(queue.label)} <span className="font-normal text-slate-500">· {loaded[queue.key].cards.length}</span>
              </h2>
              <Link to={queue.page} className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400">{t("Open the page")}</Link>
            </div>
            <ul className="space-y-2">
              {loaded[queue.key].cards.map((card) => (
                <li key={card.id}>
                  <button type="button" onClick={() => setOpen({ queue, card })} className={`${PHONE_CARD} flex w-full items-center gap-3 text-start`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-800 dark:text-gray-100">{card.title}</span>
                      {card.who && <span className="block truncate text-sm text-slate-600 dark:text-gray-300">{card.who}</span>}
                      {card.mine && <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">{t("Yours: someone else decides it")}</span>}
                      {card.details[0] && <span className="block truncate text-xs text-slate-500">{card.details[0]}</span>}
                    </span>
                    {card.amount && <span className="shrink-0 text-sm font-semibold text-slate-800 dark:text-gray-100">{card.amount}</span>}
                    <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400 rtl:rotate-180" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
=======

        {/* Nothing listed while something couldn't be read isn't the same as nothing waiting */}
        {queues.length > 0 && (rows.length > 0 || loading || failed.length === 0) && (
          <ReusableTable data={rows} columns={columns} pageSize={20} loading={loading && rows.length === 0} enableRowDetails={false}
            searchFields={["title", "who", "type", "about", "amount"]} onRowClick={setOpen}
            emptyState={<p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">{t("Nothing is waiting for you.")}</p>} />
        )}
        {queues.length > 0 && (
          <p className="sr-only" role="status">{loading ? t("Checking…") : t("{count} waiting for your decision", { count: total })}</p>
        )}
>>>>>>> Stashed changes
      </div>

      {open && (
        <Decision key={`${open.queue.key}-${open.card.id}`} queue={open.queue} card={open.card}
          onClose={() => setOpen(null)} onDone={() => { setOpen(null); void load(open.queue); }} />
      )}
    </>
  );
}
