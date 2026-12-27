import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Check as CheckIcon, CheckCircle2, CircleDashed, ExternalLink, Lock, MinusCircle, RefreshCw, Undo2, UserCheck, Zap } from "lucide-react";
import { formatDateTime } from "../../company/format";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { INVOICE_API, apiError, dateLabel } from "./invoiceShared";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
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

const STATUS: Record<Status, { label: string; icon: typeof CheckCircle2; tone: string }> = {
  DONE: { label: "Done", icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" },
  TO_DO: { label: "To do", icon: CircleDashed, tone: "text-rose-600 bg-rose-50 dark:bg-rose-900/20" },
  WARN: { label: "Look at it", icon: AlertTriangle, tone: "text-amber-600 bg-amber-50 dark:bg-amber-900/20" },
  CHECK: { label: "You confirm", icon: UserCheck, tone: "text-cyan-700 bg-cyan-50 dark:bg-cyan-900/20" },
  NOT_NEEDED: { label: "Not needed", icon: MinusCircle, tone: "text-slate-500 bg-slate-100 dark:bg-gray-800" },
};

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
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
};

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

  const show = (data: MonthClose) => {
    setClose(data);
    setMonth(data.month);
  };

  const load = useCallback(async (wanted: string) => {
    setLoading(true);
    setConfirming(false);
    setTicking(null);
    try {
      const { data } = await axios.get<MonthClose>(API, { params: wanted ? { month: wanted } : {} });
      setClose(data);
      setMonth(data.month);
      setChecked((n) => n + 1);
      // What is left opens by itself
      setOpen(Object.fromEntries(data.checks.map((c) => [c.key, c.status === "TO_DO" && c.items.length > 0])));
    } catch (err) {
      ToasterService.error(apiError(err, "Could not check the month"));
    } finally {
      setLoading(false);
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
      show(data);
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
      const { data } = await axios.put<MonthClose>(`${API}/${close.month}/ticks/${key}`, { note: tickNote.trim() || null });
      show(data);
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
      const { data } = await axios.delete<MonthClose>(`${API}/${close.month}/ticks/${key}`);
      show(data);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const steps = close?.checks ?? [];
  const done = steps.filter((c) => c.status === "DONE" || c.status === "NOT_NEEDED").length;
  const closed = !!close?.signOff && close.locked;
  const ticked = new Set((close?.ticks ?? []).map((k) => k.key));
  // Signed off already, or locked by hand on Posting Accounts: either way it can be signed off while not closed
  const canSignOff = !!close && close.ended && !closed;

  return (
    <>
      <PageMeta title={t("Month Close")} description="Close the month: every step checked against the books, then lock it" />
      <PageBreadcrumb pageTitle="Month Close" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex flex-wrap items-end justify-between gap-3 p-4`}>
          <div>
            <h2 className={CARD_TITLE}>{close ? t("Closing {month}", { month: monthLabel(close.month) }) : t("Close the month")}</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t("Each step is checked against the books. Fix what is left on its page, tick what only you can confirm, then sign the month off.")}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setRuleOpen(true)}><Zap className="h-4 w-4" /> {monthEndAccrualsLabel()}</button>
            <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("Month")}
              <input type="month" className={`${INPUT} mt-1 block`} value={month}
                onChange={(e) => { setMonth(e.target.value); if (e.target.value) void load(e.target.value); }} />
            </label>
            <button type="button" className={SECONDARY_BUTTON} disabled={loading} onClick={() => void load(month)}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {t("Check again")}
            </button>
          </div>
        </div>

        {close && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{t("Steps done")}</div>
              <div className="mt-1 text-lg font-semibold text-slate-800 dark:text-white">{done} / {steps.length}</div>
            </div>
            <div className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{t("Still to do")}</div>
              <div className={`mt-1 text-lg font-semibold ${close.toDo > 0 ? "text-rose-600" : "text-emerald-600"}`}>{close.toDo}</div>
            </div>
            <div className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{t("Books locked up to")}</div>
              <div className="mt-1 text-lg font-semibold text-slate-800 dark:text-white">{close.lockDate ? dateLabel(close.lockDate) : t("Nothing locked")}</div>
            </div>
          </div>
        )}

        {close?.signOff && (
          <div className={`${CARD} flex items-start gap-3 p-4 ${closed ? "" : "border-amber-300"}`} data-signoff>
            {closed ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />}
            <div className="text-sm text-slate-700 dark:text-gray-200">
              <div className="font-semibold">
                {t("Closed by {name} on {date}", { name: close.signOff.by, date: formatDateTime(close.signOff.at) })}
              </div>
              {!closed && <div className="text-xs text-amber-700">{t("The books were opened again since. Sign it off again once it is done.")}</div>}
              {close.signOff.openSteps.length > 0 && (
                <div className="text-xs text-slate-500">{t("Still to do then")}: {close.signOff.openSteps.map((s) => t(s)).join(", ")}</div>
              )}
              {close.signOff.note && <div className="text-xs text-slate-500">{t("Note")}: {close.signOff.note}</div>}
            </div>
          </div>
        )}

        {close && (
          <ol className={`${CARD} divide-y divide-slate-100 dark:divide-gray-800`}>
            {steps.map((check, index) => {
              const s = STATUS[check.status] ?? STATUS.WARN;
              const Icon = s.icon;
              const isLock = check.key === "LOCK";
              return (
                <li key={check.key} className="flex flex-wrap items-start gap-3 p-4" data-check={check.key}>
                  <span className="mt-0.5 w-6 text-sm font-semibold text-slate-400">{index + 1}.</span>
                  <div className="min-w-[220px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800 dark:text-white">{t(check.title)}</span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${s.tone}`}>
                        <Icon className="h-3.5 w-3.5" /> {t(s.label)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-gray-300">{check.detail}</p>
                    {check.items.length > 0 && (
                      <>
                        <button type="button" className="mt-1 text-xs text-cyan-700 hover:underline"
                          onClick={() => setOpen((o) => ({ ...o, [check.key]: !o[check.key] }))}>
                          {open[check.key] ? t("Hide") : `${t("Show")} ${check.items.length}`}
                        </button>
                        {open[check.key] && (
                          <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs text-slate-600 dark:text-gray-300">
                            {check.items.map((item, i) => <li key={i}>{item}</li>)}
                          </ul>
                        )}
                      </>
                    )}
                    {ticking === check.key && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <input className={`${INPUT} min-w-[220px] flex-1`} maxLength={300} value={tickNote} autoFocus
                          placeholder={t("Note (optional), e.g. filed on 20 Dec")} onChange={(e) => setTickNote(e.target.value)} />
                        <button type="button" className={SECONDARY_BUTTON} onClick={() => setTicking(null)}>{t("Cancel")}</button>
                        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void tick(check.key)}>
                          <CheckIcon className="h-4 w-4" /> {t("Confirm")}
                        </button>
                      </div>
                    )}
                    {isLock && confirming && (
                      <div className="mt-2 space-y-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                        <p>
                          {close.toDo > 0
                            ? t("{count} steps are still to do. Nothing dated up to the month's end can be changed once it is locked. Close anyway?", { count: close.toDo })
                            : t("Nothing dated up to the month's end can be changed once it is locked.")}
                        </p>
                        {notesUnsaved && <p className="font-semibold" data-notes-unsaved>{t("Your notes on the figures aren't saved yet: save them first. They can't be changed once the month is closed.")}</p>}
                        <input className={`${INPUT} w-full`} maxLength={500} value={note}
                          placeholder={t("Note (optional)")} onChange={(e) => setNote(e.target.value)} />
                      </div>
                    )}
                  </div>
                  {isLock && canSignOff && admin ? (
                    <div className="flex gap-2">
                      {confirming && (
                        <button type="button" className={SECONDARY_BUTTON} onClick={() => setConfirming(false)}>{t("Cancel")}</button>
                      )}
                      <button type="button" className={PRIMARY_BUTTON} disabled={locking || (confirming && notesUnsaved)} onClick={() => void signOff()}>
                        <Lock className="h-4 w-4" />{" "}
                        {confirming ? (close.toDo > 0 ? t("Close anyway") : t("Close the month"))
                          : close.locked ? t("Sign off") : `${t("Sign off and lock up to")} ${dateLabel(close.to)}`}
                      </button>
                    </div>
                  ) : !isLock && !closed && ticked.has(check.key) && check.status === "DONE" ? (
                    <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:underline"
                      disabled={busy} onClick={() => void untick(check.key)}>
                      <Undo2 className="h-3.5 w-3.5" /> {t("Undo")}
                    </button>
                  ) : !isLock && !closed && (check.status === "CHECK" || check.status === "WARN") && ticking !== check.key ? (
                    <div className="flex flex-col items-end gap-1">
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => { setTicking(check.key); setTickNote(""); }}>
                        <CheckIcon className="h-4 w-4" /> {t("Mark as done")}
                      </button>
                      {check.route && (
                        <Link to={check.route} className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline">
                          {t("Go to")} {t(PAGE_NAME[check.route] ?? "the page")} <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  ) : (
                    check.status !== "DONE" && check.status !== "NOT_NEEDED" && check.route && !(isLock && !close.ended) && (
                      <Link to={check.route} className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline">
                        {t("Go to")} {t(PAGE_NAME[check.route] ?? "the page")} <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    )
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {close && <MonthCloseNotes key={close.month} month={close.month} ended={close.ended} closed={closed} onUnsaved={setNotesUnsaved} />}
        {close && (
          <PostedAccruals month={close.month} version={checked} canTakeBack={!close.locked && hasPermission(access, "INVOICE:APPROVE") && hasPermission(access, "INVOICE:CREATE")}
            onTakenBack={() => void load(close.month)} onOpenEntry={(id) => navigate(`/journalEntries?entry=${id}`)} />
        )}
        {close && !closed && <AccrualSuggestions month={close.month} version={checked} canCreate={hasPermission(access, "INVOICE:CREATE")} />}
        <MonthEndAccruals open={ruleOpen} canChange={hasPermission(access, "INVOICE:APPROVE") && hasPermission(access, "INVOICE:CREATE")} onClose={() => setRuleOpen(false)}
          onOpenEntry={(id) => navigate(`/journalEntries?entry=${id}`)} />
        {close && !admin && canSignOff && (
          <p className="text-xs text-slate-500">{t("Only a finance administrator can sign off the month and lock the books.")}</p>
        )}

        {close && close.history.length > 0 && (
          <div className={`${CARD} p-4`}>
            <h3 className={CARD_TITLE}>{t("Months closed")}</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="py-1 pe-3 text-start font-semibold">{t("Month")}</th>
                    <th className="py-1 pe-3 text-start font-semibold">{t("Closed by")}</th>
                    <th className="py-1 pe-3 text-start font-semibold">{t("On")}</th>
                    <th className="py-1 text-start font-semibold">{t("Still to do then")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-gray-800 dark:text-gray-200">
                  {close.history.map((h) => (
                    <tr key={h.month}>
                      <td className="py-1.5 pe-3">
                        <button type="button" className="text-cyan-700 hover:underline" onClick={() => void load(h.month)}>{monthLabel(h.month)}</button>
                      </td>
                      <td className="py-1.5 pe-3">{h.by}</td>
                      <td className="py-1.5 pe-3">{formatDateTime(h.at)}</td>
                      <td className="py-1.5">{h.openSteps.length === 0 ? t("Nothing") : h.openSteps.map((s) => t(s)).join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
