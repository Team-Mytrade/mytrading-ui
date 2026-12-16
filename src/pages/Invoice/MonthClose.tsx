import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, CircleDashed, ExternalLink, Lock, MinusCircle, RefreshCw, UserCheck } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { INVOICE_API, apiError, dateLabel } from "./invoiceShared";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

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
};

const monthLabel = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
};

/**
 * Month-end close assistant (LEAD-5): the closing steps for one month, each checked against the books, with what is
 * left and a link to the page that fixes it; then the books are locked up to the month's end.
 */
export default function MonthClose() {
  const { access } = useContext(AuthContext);
  const admin = hasPermission(access, "INVOICE:ADMIN");
  const [month, setMonth] = useState("");
  const [close, setClose] = useState<MonthClose | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const [locking, setLocking] = useState(false);

  const load = useCallback(async (wanted: string) => {
    setLoading(true);
    setConfirming(false);
    try {
      const { data } = await axios.get<MonthClose>(API, { params: wanted ? { month: wanted } : {} });
      setClose(data);
      setMonth(data.month);
      // What is left opens by itself
      setOpen(Object.fromEntries(data.checks.map((c) => [c.key, c.status === "TO_DO" && c.items.length > 0])));
    } catch (err) {
      ToasterService.error(apiError(err, "Could not check the month"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load("");
  }, [load]);

  const lock = async () => {
    if (!close) return;
    if (close.toDo > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    setLocking(true);
    try {
      await axios.put(`${INVOICE_API}/accounting/period-lock`, { lockDate: close.to, reason: null });
      ToasterService.success(`${t("Books locked up to")} ${dateLabel(close.to)}`);
      await load(close.month);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not lock the books"));
    } finally {
      setLocking(false);
    }
  };

  const steps = close?.checks ?? [];
  const done = steps.filter((c) => c.status === "DONE" || c.status === "NOT_NEEDED").length;

  return (
    <>
      <PageMeta title={t("Month Close")} description="Close the month: every step checked against the books, then lock it" />
      <PageBreadcrumb pageTitle="Month Close" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex flex-wrap items-end justify-between gap-3 p-4`}>
          <div>
            <h2 className={CARD_TITLE}>{close ? t("Closing {month}", { month: monthLabel(close.month) }) : t("Close the month")}</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t("Each step is checked against the books. Fix what is left on its page, then lock the month.")}
            </p>
          </div>
          <div className="flex items-end gap-2">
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
                    {isLock && confirming && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                        {t("{count} steps are still to do. Nothing dated up to the month's end can be changed once it is locked. Lock anyway?", { count: close.toDo })}
                      </p>
                    )}
                  </div>
                  {isLock && close.canLock && admin ? (
                    <div className="flex gap-2">
                      {confirming && (
                        <button type="button" className={SECONDARY_BUTTON} onClick={() => setConfirming(false)}>{t("Cancel")}</button>
                      )}
                      <button type="button" className={PRIMARY_BUTTON} disabled={locking} onClick={() => void lock()}>
                        <Lock className="h-4 w-4" /> {confirming ? t("Lock anyway") : `${t("Lock up to")} ${dateLabel(close.to)}`}
                      </button>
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
        {close && !admin && close.canLock && (
          <p className="text-xs text-slate-500">{t("Only a finance administrator can lock the books.")}</p>
        )}
      </div>
    </>
  );
}
