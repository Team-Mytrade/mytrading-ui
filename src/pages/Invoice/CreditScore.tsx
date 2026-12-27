import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { Gauge, RefreshCw } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { INVOICE_API, apiError, dateLabel, money } from "./invoiceShared";
import { CARD, CARD_TITLE, PAGE_BODY, SECONDARY_BUTTON, STATS_ROW, TOOL_INPUT } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { CreditGrade, CreditReason, GRADE_TONES, reasonText } from "./creditGradeShared";
import { useTextMatch } from "../../names/arabicNames";
import LimitRaiseButton, { RaisedByRule, useRaised } from "./LimitRaise";

type Row = {
  customerId: number;
  customerCode?: string | null;
  customerName: string;
  score: number;
  grade: CreditGrade;
  creditLimit?: number | null;
  suggestedLimit: number;
  change: "RAISE" | "LOWER" | "SET" | "KEEP";
  termDays: number;
  monthlyBuying: number;
  open: number;
  overdue: number;
  oldestOverdueDays: number;
  averageDaysLate: number;
  paidInvoices: number;
  bounced: number;
  reasons: CreditReason[];
  previousGrade?: CreditGrade | null;
  gradeChangedAt?: string | null;
  buying: Buying;
  buyingChangePct?: number | null;
  lastInvoice?: string | null;
  focus?: Focus | null;
};

type Buying = "NEW" | "STEADY" | "SLIPPING" | "STOPPED";
type Focus = "WIN_BACK" | "WATCH_CREDIT" | "COLLECT_FIRST";

/** Step 3: buying as in CRM → Customer Health; the same words as there. */
const BUYING_LABELS: Record<Buying, { label: string; tone: string }> = {
  NEW: { label: "New", tone: "text-cyan-700" },
  STEADY: { label: "Steady", tone: "text-slate-600 dark:text-gray-300" },
  SLIPPING: { label: "Slipping", tone: "text-amber-700" },
  STOPPED: { label: "Stopped buying", tone: "text-rose-700" },
};

/** Paying × buying: who to act on first. */
const FOCUS: { key: Focus; label: string; hint: string; tone: string }[] = [
  { key: "WIN_BACK", label: "Good payer, buying less", hint: "Call them before they go elsewhere.", tone: "border-emerald-300 dark:border-emerald-800" },
  { key: "WATCH_CREDIT", label: "Risky payer, still buying", hint: "Keep the limit tight or ask for an advance.", tone: "border-orange-300 dark:border-orange-800" },
  { key: "COLLECT_FIRST", label: "Risky payer, leaving", hint: "Collect what is owed before more goes out.", tone: "border-rose-300 dark:border-rose-800" },
];

const CHANGE_LABELS: Record<Row["change"], { label: string; tone: string }> = {
  RAISE: { label: "Can raise", tone: "text-emerald-700" },
  LOWER: { label: "Lower it", tone: "text-rose-700" },
  SET: { label: "No limit set", tone: "text-amber-700" },
  KEEP: { label: "About right", tone: "text-slate-500" },
};

const GRADES: CreditGrade[] = ["A", "B", "C", "D", "E"];
const PAGE_SIZE = 10;

/**
 * Customer credit (LEAD-26 step 1): a score and grade for how each customer has paid over two years, with the reasons,
 * and the credit limit that fits what they buy, their terms and the grade. Step 2: apply a suggested limit to the
 * customer; a grade that changed shows what it was; ?customer= (from the bell alert) opens on that customer. Step 3: buying
 * next to paying, and three groups to act on first.
 */
export default function CreditScore() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [grade, setGrade] = useState<string>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [params] = useSearchParams();
  const [focus, setFocus] = useState<number | null>(Number(params.get("customer")) || null);
  const [group, setGroup] = useState<Focus | "">("");
  const [confirming, setConfirming] = useState<number | null>(null);
  const [applying, setApplying] = useState<number | null>(null);
  const raised = useRaised();

  const applyLimit = async (r: Row) => {
    setApplying(r.customerId);
    try {
      const res = await axios.put<Row>(`${INVOICE_API}/credit-score/${r.customerId}/limit`, { limit: r.suggestedLimit });
      setRows((all) => all.map((x) => (x.customerId === r.customerId ? res.data : x)));
      ToasterService.success(t("Credit limit of {name} set to {amount}", { name: r.customerName, amount: money(r.suggestedLimit) }));
    } catch (err) {
      ToasterService.error(apiError(err, "Could not set the credit limit"));
    } finally {
      setApplying(null);
      setConfirming(null);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get<Row[]>(`${INVOICE_API}/credit-score`);
      setRows(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not load the credit scores"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const matches = useTextMatch(search);
  const shown = useMemo(() => {
    return rows.filter(
      (r) =>
        (focus == null || r.customerId === focus) &&
        (!group || r.focus === group) &&
        (!grade || r.grade === grade) &&
        matches(r.customerName, r.customerCode),
    );
  }, [rows, grade, matches, focus, group]);

  useEffect(() => setPage(0), [grade, search, group]);

  const count = (g: CreditGrade[]) => rows.filter((r) => g.includes(r.grade)).length;
  const toLower = rows.filter((r) => r.change === "LOWER").length;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const pageRows = shown.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  return (
    <>
      <PageMeta title={t("Customer Credit")} description="Credit score, grade and suggested credit limit per customer" />
      <PageBreadcrumb pageTitle="Customer Credit" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={STATS_ROW}>
          {[
            { label: "Customers scored", value: rows.length },
            { label: "Grade A or B", value: count(["A", "B"]) },
            { label: "Grade D or E", value: count(["D", "E"]) },
            { label: "Limits to lower", value: toLower },
          ].map((s) => (
            <div key={s.label} className={`${CARD} p-4`}>
              <div className="text-xs text-slate-500 dark:text-gray-400">{t(s.label)}</div>
              <div className="mt-1 text-2xl font-semibold text-slate-800 dark:text-white">{s.value}</div>
            </div>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-3" data-focus-cards>
          {FOCUS.map((f) => {
            const n = rows.filter((r) => r.focus === f.key).length;
            const on = group === f.key;
            return (
              <button key={f.key} type="button" data-focus={f.key} aria-pressed={on}
                onClick={() => setGroup(on ? "" : f.key)}
                className={`${CARD} border-l-4 ${f.tone} p-4 text-left ${on ? "ring-2 ring-cyan-500" : ""}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800 dark:text-white">{t(f.label)}</span>
                  <span className="text-2xl font-semibold text-slate-800 dark:text-white">{n}</span>
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-gray-400">{t(f.hint)}</div>
              </button>
            );
          })}
        </div>

        <div className={`${CARD} p-4`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`${CARD_TITLE} mr-auto flex items-center gap-2`}>
              <Gauge className="h-4 w-4 text-cyan-700" /> {t("How customers pay")}
            </h2>
            <input className={`${TOOL_INPUT} w-48`} placeholder={t("Search customer")} value={search}
              onChange={(e) => setSearch(e.target.value)} />
            <select className={TOOL_INPUT} value={grade} onChange={(e) => setGrade(e.target.value)} aria-label={t("Grade")}>
              <option value="">{t("All grades")}</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>{t("Grade {g}", { g })}</option>
              ))}
            </select>
            {group && (
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setGroup("")}>{t("Show all")}</button>
            )}
            {focus != null && (
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setFocus(null)}>{t("Show all customers")}</button>
            )}
            <LimitRaiseButton onOpenCustomer={(id) => { setGroup(""); setGrade(""); setSearch(""); setFocus(id); }} />
            <button type="button" className={SECONDARY_BUTTON} onClick={() => void load()} disabled={loading}>
              <RefreshCw className="h-4 w-4" /> {t("Refresh")}
            </button>
          </div>

          <div className="mt-3 overflow-x-auto" data-credit-table>
            <table className="min-w-full text-left text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="px-2 py-1.5">{t("Customer")}</th>
                  <th className="px-2 py-1.5">{t("Grade")}</th>
                  <th className="px-2 py-1.5">{t("Why")}</th>
                  <th className="px-2 py-1.5">{t("Buying")}</th>
                  <th className="px-2 py-1.5 text-right">{t("Buys a month")}</th>
                  <th className="px-2 py-1.5 text-right">{t("Overdue")}</th>
                  <th className="px-2 py-1.5 text-right">{t("Credit limit")}</th>
                  <th className="px-2 py-1.5 text-right">{t("Suggested limit")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {loading && (
                  <tr><td colSpan={8} className="px-2 py-4 text-center text-slate-500">{t("Loading…")}</td></tr>
                )}
                {!loading && pageRows.length === 0 && (
                  <tr><td colSpan={8} className="px-2 py-4 text-center text-slate-500">{t("No customers with invoices in the last two years.")}</td></tr>
                )}
                {!loading && pageRows.map((r) => (
                  <tr key={r.customerId} className="align-top text-slate-700 dark:text-gray-200">
                    <td className="px-2 py-2">
                      <div className="font-semibold">{r.customerName}</div>
                      <div className="text-slate-500">{r.customerCode ?? ""}{r.termDays > 0 ? ` · ${t("{n} days terms", { n: r.termDays })}` : ` · ${t("Cash terms")}`}</div>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${GRADE_TONES[r.grade]}`}>{r.grade}</span>
                      <span className="ml-1 text-slate-500">{r.score}</span>
                      {r.previousGrade && r.previousGrade !== r.grade && (
                        <div className={`mt-1 ${r.previousGrade < r.grade ? "text-rose-700" : "text-emerald-700"}`}>
                          {t("Was {g}", { g: r.previousGrade })}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <ul className="space-y-0.5">
                        {r.reasons.map((reason) => <li key={reason.code}>{reasonText(reason)}</li>)}
                      </ul>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap" data-buying={r.buying}>
                      <div className={`font-semibold ${BUYING_LABELS[r.buying]?.tone ?? ""}`}>{t(BUYING_LABELS[r.buying]?.label ?? r.buying)}</div>
                      {r.buyingChangePct != null && (
                        <div className="text-slate-500">{t("{n}% vs the 90 days before", { n: r.buyingChangePct > 0 ? `+${r.buyingChangePct}` : r.buyingChangePct })}</div>
                      )}
                      {r.lastInvoice && <div className="text-slate-500">{t("Last bought {date}", { date: dateLabel(r.lastInvoice) })}</div>}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">{money(r.monthlyBuying)}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {r.overdue > 0 ? <span className="text-rose-700">{money(r.overdue)}</span> : "—"}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      <div>{r.creditLimit == null ? t("None") : money(r.creditLimit)}</div>
                      <RaisedByRule raised={raised.get(r.customerId)} limit={r.creditLimit} />
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      <div className="font-semibold">{r.suggestedLimit > 0 ? money(r.suggestedLimit) : t("Cash or advance")}</div>
                      <div className={CHANGE_LABELS[r.change].tone}>{t(CHANGE_LABELS[r.change].label)}</div>
                      {r.change !== "KEEP" && confirming !== r.customerId && (
                        <button type="button" className="mt-1 text-cyan-700 hover:underline" data-apply-limit={r.customerId}
                          onClick={() => setConfirming(r.customerId)}>{t("Apply")}</button>
                      )}
                      {confirming === r.customerId && (
                        <div className="mt-1 flex items-center justify-end gap-2" data-confirm-limit={r.customerId}>
                          <span>{r.suggestedLimit > 0 ? t("Set limit to {amount}?", { amount: money(r.suggestedLimit) }) : t("Set limit to zero (cash or advance)?")}</span>
                          <button type="button" className="font-semibold text-cyan-700 hover:underline" disabled={applying === r.customerId}
                            onClick={() => void applyLimit(r)}>{t("Yes")}</button>
                          <button type="button" className="text-slate-500 hover:underline" onClick={() => setConfirming(null)}>{t("No")}</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="mt-2 flex items-center justify-end gap-2 text-xs text-slate-500">
              <button type="button" className={SECONDARY_BUTTON} disabled={page === 0} onClick={() => setPage(page - 1)}>{t("Previous")}</button>
              <span>{t("Page {p} of {n}", { p: page + 1, n: pages })}</span>
              <button type="button" className={SECONDARY_BUTTON} disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t("Next")}</button>
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            {t("The score starts at 100 and drops for late payments, money overdue now, bounced cheques and reminders over the last two years. The suggested limit is a month's buying × (terms in months + 1), more for A and B, less for D, nothing for E. Each day the grades are worked out again; a customer who drops to C, D or E raises a bell alert. Buying is worked out as on Customer Health in the CRM: the last 90 days against the 90 before, and how long since their usual gap.")}
          </p>
        </div>
      </div>
    </>
  );
}
