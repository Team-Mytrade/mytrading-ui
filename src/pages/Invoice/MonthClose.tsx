import { Fragment, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, ArrowUpRight, CalendarCheck, Check as CheckIcon, CheckCircle2, CircleDashed, ClipboardCheck, History, ListChecks, Lock, LockOpen, Minus,
  RefreshCw, Undo2, UserCheck, Zap, type LucideIcon,
} from "lucide-react";
import { dateLocale, formatDateTime } from "../../company/format";
import LoadProblem from "../../components/common/LoadProblem";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { INVOICE_API, apiError, dateLabel } from "./invoiceShared";
import { DASH_CARD, EmptyState, FilterChip, KpiCard, Panel } from "../Dashboard/dashboardKit";
import { PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON, TOOL_BUTTON, TOOL_INPUT } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { pathWords } from "../../shortpaths/ShortPathDialog";
import { AccrualSuggestions } from "../../smartchecks/SmartCheckPanels";
import MonthCloseNotes from "./MonthCloseNotes";
import MonthEndAccruals, { PostedAccruals, monthEndAccrualsLabel } from "./MonthEndAccruals";

type Status = "DONE" | "TO_DO" | "WARN" | "CHECK" | "NOT_NEEDED";

interface Check {
  key: string;
  title: string;
  status: Status;
  detail: string;
  count: number;
  route: string;
  items: string[];
}

interface MonthClose {
  month: string;
  from: string;
  to: string;
  ended: boolean;
  lockDate: string | null;
  locked: boolean;
  toDo: number;
  canLock: boolean;
  checks: Check[];
  // LEAD-5 step 3: steps a person confirmed, who closed the month, and the months closed before
  ticks: Tick[];
  signOff: SignOff | null;
  history: SignOff[];
}

interface Tick {
  key: string;
  by: string;
  at: string;
  note: string | null;
}

interface SignOff {
  month: string;
  by: string;
  at: string;
  openSteps: string[];
  note: string | null;
}

const API = `${INVOICE_API}/month-close`;
const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

// mark: the round sign before the step; bar: its piece of the progress bar
const STATUS: Record<Status, { label: string; icon: LucideIcon; mark: string; badge: string; bar: string }> = {
  DONE: {
    label: "Done", icon: CheckIcon, bar: "bg-emerald-500",
    mark: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300", badge: "text-emerald-700 dark:text-emerald-300",
  },
  TO_DO: {
    label: "To do", icon: CircleDashed, bar: "bg-rose-400",
    mark: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300", badge: "rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  },
  WARN: {
    label: "Look at it", icon: AlertTriangle, bar: "bg-amber-400",
    mark: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300", badge: "rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  },
  CHECK: {
    label: "You confirm", icon: UserCheck, bar: "bg-cyan-400",
    mark: "bg-cyan-100 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300", badge: "rounded-full bg-cyan-50 px-2.5 py-0.5 text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-300",
  },
  NOT_NEEDED: {
    label: "Not needed", icon: Minus, bar: "bg-slate-300 dark:bg-gray-600",
    mark: "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-gray-400", badge: "text-slate-500 dark:text-gray-400",
  },
};

// Locking is the sign-off itself: what comes last, not something left undone
const SIGN_OFF = { ...STATUS.CHECK, label: "Last step", icon: Lock };
const lookOf = (c: Check) => (c.key === "LOCK" && c.status === "TO_DO" ? SIGN_OFF : STATUS[c.status] ?? STATUS.WARN);

// The step itself shows its tick or that it is gone: no general "Saved" or "Deleted successfully" (AuthContext)
const QUIET = { quiet: true } as object;

type Show = "ALL" | "TO_DO" | "CONFIRM" | "DONE";
const SHOWS: { key: Show; label: string; has: (c: Check) => boolean }[] = [
  { key: "ALL", label: "All", has: () => true },
  { key: "TO_DO", label: "To do", has: (c) => c.status === "TO_DO" && c.key !== "LOCK" },
  { key: "CONFIRM", label: "To confirm", has: (c) => c.status === "CHECK" || c.status === "WARN" },
  { key: "DONE", label: "Done", has: (c) => c.status === "DONE" || c.status === "NOT_NEEDED" },
];

// This page's newer words (the shared dictionary is edited by other work at the same time)
const tm = pathWords({
  "To confirm": "للتأكيد",
  "Last step": "الخطوة الأخيرة",
  "{done} of {all} steps are done": "أُنجزت {done} من {all} خطوات",
  "{n} not needed": "{n} غير مطلوبة",
  "Every step was needed": "كل الخطوات مطلوبة",
  "Each is fixed on its own page": "تُصلَح كل خطوة في صفحتها",
  "Only the sign-off is left": "لم يتبقَّ سوى اعتماد الإقفال",
  "The month is closed": "الشهر مقفل",
  "Nothing is left to fix": "لا شيء بحاجة إلى إصلاح",
  "Look, then mark them as done": "راجعها ثم حدّدها كمنجزة",
  "Nothing to confirm": "لا شيء للتأكيد",
  "This month is locked": "هذا الشهر مقفل",
  "This month is still open": "هذا الشهر ما زال مفتوحًا",
  "Sign off the month": "اعتماد إقفال الشهر",
  "You can sign it off once the month has ended, after {date}.": "يمكنك اعتماده بعد انتهاء الشهر، بعد {date}.",
  "Every step is done. Signing off locks the books up to {date} and keeps who closed the month.": "أُنجزت كل الخطوات. اعتماد الإقفال يقفل الدفاتر حتى {date} ويحفظ من أقفل الشهر.",
  "Signing off locks the books up to {date} and keeps who closed the month.": "اعتماد الإقفال يقفل الدفاتر حتى {date} ويحفظ من أقفل الشهر.",
  "The books are locked already. Signing off keeps who closed the month.": "الدفاتر مقفلة بالفعل. اعتماد الإقفال يحفظ من أقفل الشهر.",
  "Steps still to do: {n}. Steps to confirm: {c}.": "خطوات ما زالت مطلوبة: {n}. خطوات للتأكيد: {c}.",
  "Go to the sign-off": "انتقل إلى اعتماد الإقفال",
  "The steps couldn't be checked": "تعذّر التحقق من الخطوات",
});

/** Where each step is fixed: the page's name for the link. */
const PAGE_NAME: Record<string, string> = {
  "/bankAccounts": "Bank & Cash",
  "/cheques": "Cheques",
  "/fixedAssets": "Fixed Assets",
  "/salesCommission": "Sales Commission",
  "/postingAccounts": "Posting Accounts",
  "/journalEntries": "Journal Entries",
  "/financialStatements": "Financial Statements",
  "/vatReturn": "VAT Return",
  // The other modules' steps (LEAD-5 step 2)
  "/sales-pos": "Point of Sale",
  "/reports/received-not-billed": "Goods Received Not Billed",
  "/purchase-service/goods-receipt-notes": "Goods Receipts (GRN)",
  "/reports/dispatched-not-invoiced": "Dispatched Not Invoiced",
  "/payrollRuns": "Payroll Runs",
  "/invoices": "Invoices",
};

const monthLabel = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), { month: "long", year: "numeric" });
};
const SMALL = "text-xs text-slate-500 dark:text-gray-400";

/**
 * Month-end close assistant (LEAD-5): the closing steps for one month, each checked against the books, with what is
 * left and a link to the page that fixes it. Steps only a person can say are ticked here; signing off locks the books up
 * to the month's end and keeps who closed it.
 */
export default function MonthClose() {
  const { access } = useContext(AuthContext);
  const admin = hasPermission(access, "INVOICE:ADMIN");
  const [params] = useSearchParams();
  const [month, setMonth] = useState("");
  const [close, setClose] = useState<MonthClose | null>(null);
  const [loading, setLoading] = useState(false);
  // Why the month couldn't be checked, until one is
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<Show>("ALL");
  const latest = useRef(0);
  const signOffBox = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const [locking, setLocking] = useState(false);
  const [note, setNote] = useState("");
  const [ticking, setTicking] = useState<string | null>(null);
  const [tickNote, setTickNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Counts the checks, so the accrual suggestions are read again with them
  const [checked, setChecked] = useState(0);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [notesUnsaved, setNotesUnsaved] = useState(false);
  const navigate = useNavigate();

  const take = (data: MonthClose) => {
    setClose(data);
    setMonth(data.month);
  };

  const load = useCallback(async (wanted: string) => {
    // Another month may be chosen before this one answers
    const mine = ++latest.current;
    setLoading(true);
    setConfirming(false);
    setTicking(null);
    try {
      const { data } = await axios.get<MonthClose>(API, { params: wanted ? { month: wanted } : {} });
      if (mine !== latest.current) return;
      setClose(data);
      setMonth(data.month);
      setFailed(null);
      setChecked((n) => n + 1);
      // What is left opens by itself
      setOpen(Object.fromEntries(data.checks.map((c) => [c.key, c.status === "TO_DO" && c.items.length > 0])));
    } catch (err) {
      if (mine !== latest.current) return;
      const why = apiError(err, "Could not check the month");
      setFailed(why);
      ToasterService.error(t(why));
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, []);

  // The bell reminder links to the month it is about
  const asked = params.get("month") ?? "";
  useEffect(() => {
    void load(asked);
  }, [load, asked]);

  /** Locks the books up to the month's end (unless they already are) and keeps who closed it. */
  const signOff = async () => {
    if (!close) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setLocking(true);
    try {
      const { data } = await axios.post<MonthClose>(`${API}/${close.month}/sign-off`, { note: note.trim() || null });
      ToasterService.success(t("{month} is closed", { month: monthLabel(close.month) }));
      take(data);
      setConfirming(false);
      setNote("");
    } catch (err) {
      ToasterService.error(apiError(err, "Could not close the month"));
    } finally {
      setLocking(false);
    }
  };

  const tick = async (key: string) => {
    if (!close) return;
    setBusy(true);
    try {
      const { data } = await axios.put<MonthClose>(`${API}/${close.month}/ticks/${key}`, { note: tickNote.trim() || null }, QUIET);
      take(data);
      setTicking(null);
      setTickNote("");
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const untick = async (key: string) => {
    if (!close) return;
    setBusy(true);
    try {
      const { data } = await axios.delete<MonthClose>(`${API}/${close.month}/ticks/${key}`, QUIET);
      take(data);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const steps = close?.checks ?? [];
  const count = (key: Show) => steps.filter(SHOWS.find((s) => s.key === key)!.has).length;
  const done = count("DONE");
  const toConfirm = count("CONFIRM");
  const notNeeded = steps.filter((c) => c.status === "NOT_NEEDED").length;
  // Nothing of that kind left: all of them again
  const show = count(shown) > 0 ? shown : "ALL";
  const has = SHOWS.find((s) => s.key === show)!.has;
  const closed = !!close?.signOff && close.locked;
  const ticked = new Set((close?.ticks ?? []).map((k) => k.key));
  // Signed off already, or locked by hand on Posting Accounts: either way it can be signed off while not closed
  const canSignOff = !!close && close.ended && !closed;
  const allDone = !!close && close.toDo === 0 && toConfirm === 0;

  /** What can be done about a step, at the end of its row. */
  const actions = (check: Check): ReactNode => {
    const goTo = check.route && (
      <Link to={check.route} className={`${SECONDARY_BUTTON} !gap-1.5 !px-3 !py-1.5 !text-xs`}>
        {t("Go to")} {t(PAGE_NAME[check.route] ?? "the page")} <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
      </Link>
    );
    if (check.key === "LOCK") {
      return canSignOff && admin ? (
        <button type="button" className={`${SECONDARY_BUTTON} !gap-1.5 !px-3 !py-1.5 !text-xs lg:!hidden`}
          onClick={() => signOffBox.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          <Lock className="h-3.5 w-3.5" aria-hidden="true" /> {tm("Go to the sign-off")}
        </button>
      ) : null;
    }
    if (closed) return check.status === "DONE" || check.status === "NOT_NEEDED" ? null : goTo;
    if (check.status === "DONE") {
      return ticked.has(check.key) ? (
        <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:underline dark:text-gray-400" disabled={busy} onClick={() => void untick(check.key)}>
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> {t("Undo")}
        </button>
      ) : null;
    }
    if (check.status === "CHECK" || check.status === "WARN") {
      return (
        <>
          {goTo}
          {ticking !== check.key && (
            <button type="button" className={`${PRIMARY_BUTTON} !gap-1.5 !px-3 !py-1.5 !text-xs`} onClick={() => { setTicking(check.key); setTickNote(""); }}>
              <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" /> {t("Mark as done")}
            </button>
          )}
        </>
      );
    }
    return check.status === "TO_DO" ? goTo : null;
  };

  const step = (check: Check, number: number) => {
    const s = lookOf(check);
    const buttons = actions(check);
    return (
      <li key={check.key} className="group relative flex gap-3 px-4 py-2" data-check={check.key} data-status={check.status}>
        {/* The line that joins the steps */}
        <span className="absolute bottom-0 start-[29px] top-0 w-px bg-[var(--page-line)] group-first:top-4 group-last:bottom-auto group-last:h-4" aria-hidden="true" />
        <span className={`relative z-[1] grid h-7 w-7 flex-none place-items-center rounded-full ring-4 ring-[var(--page-paper)] ${s.mark}`}><s.icon className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm font-semibold text-slate-800 dark:text-white"><span className="font-medium tabular-nums text-slate-400 dark:text-gray-500">{number}.</span> {t(check.title)}</p>
              <p className={SMALL}><bdi>{check.detail}</bdi></p>
            </div>
            <div className="flex flex-none flex-wrap items-center gap-2 max-sm:w-full">
              <span className={`whitespace-nowrap text-xs font-semibold ${s.badge}`}>{tm(s.label)}</span>
              {buttons}
            </div>
          </div>
          {check.items.length > 0 && (
            <>
              <button type="button" className="mt-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300" aria-expanded={!!open[check.key]}
                onClick={() => setOpen((o) => ({ ...o, [check.key]: !o[check.key] }))}>
                {open[check.key] ? t("Hide") : `${t("Show")} ${check.items.length}`}
              </button>
              {open[check.key] && (
                <ul className="mt-1.5 space-y-1 rounded-lg bg-[var(--page-wash)] px-3 py-2 text-xs text-slate-700 dark:text-gray-200">
                  {check.items.map((item, i) => <li key={i} className="break-words">{item.split(" · ").map((part, at) => <Fragment key={at}>{at > 0 && " · "}<bdi>{part}</bdi></Fragment>)}</li>)}
                </ul>
              )}
            </>
          )}
          {ticking === check.key && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input className={`${INPUT} min-w-[200px] flex-1`} maxLength={300} value={tickNote} autoFocus aria-label={t("Note (optional)")}
                placeholder={t("Note (optional), e.g. filed on 20 Dec")} onChange={(e) => setTickNote(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !busy) void tick(check.key); }} />
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setTicking(null)}>{t("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void tick(check.key)}>
                <CheckIcon className="h-4 w-4" aria-hidden="true" /> {t("Confirm")}
              </button>
            </div>
          )}
        </div>
      </li>
    );
  };

  const signedBy = close?.signOff && (
    <div className="flex items-start gap-3" data-signoff>
      <span className={`grid h-9 w-9 flex-none place-items-center rounded-full ${closed ? STATUS.DONE.mark : STATUS.WARN.mark}`}>
        {closed ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <LockOpen className="h-5 w-5" aria-hidden="true" />}
      </span>
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold text-slate-800 dark:text-white">{t("Closed by {name} on {date}", { name: close.signOff.by, date: formatDateTime(close.signOff.at) })}</p>
        {!closed && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{t("The books were opened again since. Sign it off again once it is done.")}</p>}
        {close.signOff.openSteps.length > 0 && <p className={SMALL}>{t("Still to do then")}: {close.signOff.openSteps.map((s) => t(s)).join(", ")}</p>}
        {close.signOff.note && <p className={SMALL}>{t("Note")}: <bdi>{close.signOff.note}</bdi></p>}
      </div>
    </div>
  );

  const signOffPanel = close && (
    <div ref={signOffBox} className="scroll-mt-2">
      <Panel title={closed ? tm("The month is closed") : tm("Sign off the month")} icon={closed ? Lock : ClipboardCheck} bodyClass="space-y-3 p-4">
        {signedBy}
        {!close.ended ? (
          <p className="text-sm text-slate-600 dark:text-gray-300">{tm("You can sign it off once the month has ended, after {date}.", { date: dateLabel(close.to) })}</p>
        ) : canSignOff && (
          <>
            <p className="text-sm text-slate-600 dark:text-gray-300">
              {close.locked ? tm("The books are locked already. Signing off keeps who closed the month.")
                : tm(allDone ? "Every step is done. Signing off locks the books up to {date} and keeps who closed the month." : "Signing off locks the books up to {date} and keeps who closed the month.", { date: dateLabel(close.to) })}
            </p>
            {!allDone && !confirming && <p className={SMALL}>{tm("Steps still to do: {n}. Steps to confirm: {c}.", { n: close.toDo, c: toConfirm })}</p>}
            {!admin ? (
              <p className={SMALL}>{t("Only a finance administrator can sign off the month and lock the books.")}</p>
            ) : (
              <>
                {confirming && (
                  <div className="space-y-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:bg-amber-400/10 dark:text-amber-200" role="alert">
                    <p>
                      {close.toDo > 0
                        ? t("{count} steps are still to do. Nothing dated up to the month's end can be changed once it is locked. Close anyway?", { count: close.toDo })
                        : t("Nothing dated up to the month's end can be changed once it is locked.")}
                    </p>
                    {notesUnsaved && <p className="font-semibold" data-notes-unsaved>{t("Your notes on the figures aren't saved yet: save them first. They can't be changed once the month is closed.")}</p>}
                    <input className={`${INPUT} w-full`} maxLength={500} value={note} aria-label={t("Note (optional)")}
                      placeholder={t("Note (optional)")} onChange={(e) => setNote(e.target.value)} />
                  </div>
                )}
                <div className="flex gap-2">
                  {confirming && <button type="button" className={SECONDARY_BUTTON} onClick={() => setConfirming(false)}>{t("Cancel")}</button>}
                  <button type="button" className={`${allDone || confirming ? PRIMARY_BUTTON : SECONDARY_BUTTON} flex-1`} disabled={locking || (confirming && notesUnsaved)} onClick={() => void signOff()} data-sign-off>
                    <Lock className="h-4 w-4 flex-none" aria-hidden="true" />{" "}
                    {confirming ? (close.toDo > 0 ? t("Close anyway") : t("Close the month"))
                      : close.locked ? t("Sign off") : `${t("Sign off and lock up to")} ${dateLabel(close.to)}`}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </Panel>
    </div>
  );

  return (
    <>
      <PageMeta title={t("Month Close")} description="Close the month: every step checked against the books, then lock it" />
      <PageBreadcrumb
        pageTitle="Month Close"
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <input type="month" className={TOOL_INPUT} value={month} aria-label={t("Month")} title={t("Month")}
              onChange={(e) => { setMonth(e.target.value); if (e.target.value) void load(e.target.value); }} />
            <button type="button" className={`${TOOL_BUTTON} !h-8`} onClick={() => setRuleOpen(true)}><Zap className="h-3.5 w-3.5" aria-hidden="true" /> {monthEndAccrualsLabel()}</button>
            <button type="button" className={`${TOOL_BUTTON} !h-8`} disabled={loading} onClick={() => void load(month)}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> {t("Check again")}
            </button>
          </div>
        )}
      />
      <div className={PAGE_BODY}>
        {!close && (failed
          ? <LoadProblem message={failed} onRetry={() => load(month)} card />
          : <div className={DASH_CARD}><EmptyState loading height={320}>{null}</EmptyState></div>)}

        {close && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard label="Steps done" value={<bdi>{done} / {steps.length}</bdi>} icon={ListChecks} tone={done === steps.length ? "emerald" : "cyan"} loading={false}
                hint={<>{notNeeded ? tm("{n} not needed", { n: notNeeded }) : tm("Every step was needed")}</>} />
              <KpiCard label="Still to do" value={close.toDo} icon={CircleDashed} tone={close.toDo ? "red" : "emerald"} loading={false}
                hint={<>{tm(closed ? "The month is closed" : close.toDo ? "Each is fixed on its own page" : toConfirm || !close.ended ? "Nothing is left to fix" : "Only the sign-off is left")}</>} />
              <KpiCard label={tm("To confirm")} value={toConfirm} icon={UserCheck} tone={toConfirm ? "amber" : "emerald"} loading={false}
                hint={<>{tm(closed ? "The month is closed" : toConfirm ? "Look, then mark them as done" : "Nothing to confirm")}</>} />
              <KpiCard label="Books locked up to" value={close.lockDate ? dateLabel(close.lockDate) : "—"} icon={close.locked ? Lock : LockOpen} tone={close.locked ? "emerald" : "cyan"} loading={false}
                hint={<>{close.lockDate ? tm(close.locked ? "This month is locked" : "This month is still open") : t("Nothing locked")}</>} />
            </div>

            <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px]">
              <div className="min-w-0 space-y-3">
                <Panel title={t("Closing {month}", { month: monthLabel(close.month) })} icon={CalendarCheck} bodyClass="pb-2">
                  <div className="space-y-3 border-b border-[var(--page-line)] px-4 py-3">
                    {!closed && <p className={SMALL}>{t("Each step is checked against the books. Fix what is left on its page, tick what only you can confirm, then sign the month off.")}</p>}
                    <div className="flex gap-1" role="img" aria-label={tm("{done} of {all} steps are done", { done, all: steps.length })}>
                      {steps.map((c) => <span key={c.key} className={`h-2 flex-1 rounded-full ${lookOf(c).bar}`} title={`${t(c.title)}: ${tm(lookOf(c).label)}`} />)}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {SHOWS.filter((s) => s.key === "ALL" || count(s.key) > 0).map((s) => (
                        <FilterChip key={s.key} label={tm(s.label)} count={count(s.key)} active={show === s.key} onClick={() => setShown(s.key)} />
                      ))}
                    </div>
                  </div>
                  <ol className={`pt-1.5 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>{steps.map((check, index) => has(check) && step(check, index + 1))}</ol>
                </Panel>
                {failed && <p className="text-xs font-medium text-rose-700 dark:text-rose-300" role="alert">{tm("The steps couldn't be checked")}</p>}
              </div>

              {/* In view while the steps scroll */}
              <aside className="min-w-0 space-y-3 lg:sticky lg:top-0">
                {signOffPanel}
                {close.history.length > 0 && (
                  <Panel title="Months closed" icon={History} bodyClass="px-4 py-1">
                    <ul className="divide-y divide-[var(--page-line)] lg:max-h-[45vh] lg:overflow-y-auto" data-months-closed>
                      {close.history.map((h) => (
                        <li key={h.month} className="py-2.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <button type="button" className="text-sm font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => void load(h.month)}>{monthLabel(h.month)}</button>
                            <span className={`${SMALL} text-end`}>{formatDateTime(h.at)}</span>
                          </div>
                          <p className={SMALL}>{t("Closed by")} <bdi>{h.by}</bdi></p>
                          {h.openSteps.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{t("Still to do then")}: {h.openSteps.map((s) => t(s)).join(", ")}</p>}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </aside>
            </div>

            <MonthCloseNotes key={close.month} month={close.month} ended={close.ended} closed={closed} onUnsaved={setNotesUnsaved} />
            <PostedAccruals month={close.month} version={checked} canTakeBack={!close.locked && hasPermission(access, "INVOICE:APPROVE") && hasPermission(access, "INVOICE:CREATE")}
              onTakenBack={() => void load(close.month)} onOpenEntry={(id) => navigate(`/journalEntries?entry=${id}`)} />
            {!closed && <AccrualSuggestions month={close.month} version={checked} canCreate={hasPermission(access, "INVOICE:CREATE")} />}
          </div>
        )}
        <MonthEndAccruals open={ruleOpen} canChange={hasPermission(access, "INVOICE:APPROVE") && hasPermission(access, "INVOICE:CREATE")} onClose={() => setRuleOpen(false)}
          onOpenEntry={(id) => navigate(`/journalEntries?entry=${id}`)} />
      </div>
    </>
  );
}
