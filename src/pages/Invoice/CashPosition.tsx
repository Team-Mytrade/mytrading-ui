import { ReactNode, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { usePermissions } from "../../access/usePermissions";
import { branchLabel, useBranches } from "../../company/branchesApi";
import { todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PAGE_BODY, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { QUIET, withDates } from "./corporateTax/corporateTaxShared";
import { INVOICE_API, apiError, dateLabel, money } from "./invoiceShared";
import LoadProblem from "../../components/common/LoadProblem";

const INPUT =
  "mt-1 block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 align-top text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const NUMBER = "whitespace-nowrap text-end";
const LINK = "font-medium text-cyan-700 hover:underline dark:text-cyan-400";

// opening + in − out = closing
interface Moved { opening: number; in: number; out: number; closing: number }
interface AccountRow extends Moved {
  bankAccountId: number | null; name: string; kind: string; currency: string | null; active: boolean;
  // The balance in the account's own currency; none for an account in the company's
  closingInCurrency: number | null;
  // Bank statement lines that aren't in the books yet
  openLines: number; openAmount: number;
}
type Kind = "CUSTOMERS" | "VENDORS" | "SALARIES" | "EXPENSES" | "TAXES" | "BANK" | "FINANCE" | "ASSETS" | "GROUP" | "OPENING" | "OTHER";
interface Movement { entryId: number; entryNumber: string | null; date: string; description: string | null; kind: Kind; account: string | null; amount: number }
interface Position {
  on: string; since: string; currency: string | null; limited: boolean; total: Moved; transfers: number; accounts: AccountRow[];
  branches: { branchId: number | null; moved: Moved }[]; kinds: { kind: Kind; in: number; out: number }[];
  largestIn: Movement[]; largestOut: Movement[]; notCounted: { code: string; name: string; amount: number }[];
}
interface GroupPosition {
  groupName: string | null; currency: string | null; total: Moved | null;
  companies: { name: string; parent: boolean; currency: string | null; moved: Moved; rate: number | null; oldRate: boolean; translated: Moved | null }[];
}

// Of the cash-flow forecast: what is expected today
interface Expected { kind: string; id: number | null; reference: string | null; party: string | null; expectedDate: string | null; companyAmount: number; overdue: boolean }
interface Forecast { asOf: string; currency: string | null; items: Expected[] }

const KINDS: Record<Kind, string> = {
  CUSTOMERS: "Customers", VENDORS: "Vendors", SALARIES: "Salaries and commission", EXPENSES: "Expenses and other income", TAXES: "Taxes",
  BANK: "Bank charges and statement lines", FINANCE: "LCs, guarantees and finance partners", ASSETS: "Fixed Assets", GROUP: "Group companies",
  OPENING: "Opening balances", OTHER: "Journals and other",
};

type Compare = "DAY" | "WEEK" | "MONTH" | "OTHER";
const COMPARE: { id: Compare; label: string }[] = [
  { id: "DAY", label: "Previous day" }, { id: "WEEK", label: "A week before" }, { id: "MONTH", label: "A month before" }, { id: "OTHER", label: "Another day" },
];

const iso = (date: Date) => date.toISOString().slice(0, 10);
const daysBefore = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return iso(date);
};
/** The same day a month before, or that month's last day. */
const monthBefore = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - 1, 0));
  return iso(new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(date, last.getUTCDate()))));
};
const change = (moved: Moved) => Number(moved.closing) - Number(moved.opening);
// An amount inside a sentence: the minus stays with it, in Arabic and at the end of a line too
const inText = (value: number, code: string | null | undefined) => `\u2066${money(value, code).replace("-", "-\u2060")}\u2069`;

/**
 * Daily cash position (AI list bank.cash-position): the money in the bank and cash accounts at the end of a day, by
 * account and branch, what moved since an earlier day, and for a group's parent every company's cash. From the books;
 * the note is worked out from the figures on the page, not written by AI.
 */
export default function CashPosition() {
  const { canApprove } = usePermissions("INVOICE");
  const { branches } = useBranches();
  const [on, setOn] = useState(todayIso);
  const [compare, setCompare] = useState<Compare>("DAY");
  const [other, setOther] = useState(() => daysBefore(todayIso(), 2));
  const [position, setPosition] = useState<Position | null>(null);
  const [group, setGroup] = useState<GroupPosition | null>(null);
  const [error, setError] = useState("");
  const [groupError, setGroupError] = useState("");
  const [loading, setLoading] = useState(false);
  const [again, setAgain] = useState(0);
  const [forecast, setForecast] = useState<Forecast | null>(null);

  const since = compare === "DAY" ? daysBefore(on, 1) : compare === "WEEK" ? daysBefore(on, 7) : compare === "MONTH" ? monthBefore(on) : other;

  useEffect(() => {
    if (!on || !since) return;
    let current = true;
    const params = { on, since };
    setLoading(true);
    axios.get<Position>(`${INVOICE_API}/cash-position`, { ...QUIET, params }).then(
      (res) => { if (current) { setPosition(res.data); setError(""); } },
      (err) => { if (current) { setPosition(null); setError(withDates(apiError(err, t("The cash position could not be worked out")))); } },
    ).finally(() => { if (current) setLoading(false); });
    // Empty for anyone but the people of a group's parent
    if (canApprove) {
      axios.get<GroupPosition>(`${INVOICE_API}/group/cash-position`, { ...QUIET, params }).then(
        (res) => { if (current) { setGroup(res.data.groupName ? res.data : null); setGroupError(""); } },
        (err) => {
          if (!current) return;
          setGroup(null);
          const status = err?.response?.status;
          setGroupError(status === 400 || status === 403 || status === 404 ? "" : apiError(err, t("The cash of the group's companies could not be read")));
        },
      );
    }
    return () => { current = false; };
  }, [on, since, canApprove, again]);

  const isToday = on === todayIso();
  useEffect(() => {
    if (!isToday) return;
    let current = true;
    // Without the forecast (no access to it, or it can't be worked out) the box isn't shown
    axios.get<Forecast>(`${INVOICE_API}/cash-flow/forecast`, { ...QUIET, params: { weeks: 4 } })
      .then((res) => { if (current) setForecast(res.data); }, () => { if (current) setForecast(null); });
    return () => { current = false; };
  }, [isToday, again]);

  const currency = position?.currency;
  const amount = useCallback((value: number, plus = false, code: string | null | undefined = currency) => (
    // Left to right in Arabic too, so the minus stays in front
    <span dir="ltr">{plus && Number(value) > 0 ? "+" : ""}{money(value, code)}</span>
  ), [currency]);
  const below = (value: number) => (Number(value) < 0 ? "text-rose-600 dark:text-rose-400" : "");

  const tile = (label: string, value: ReactNode, hint?: string, tone = "text-slate-900 dark:text-white") => (
    <div className={`${CARD} p-4`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{hint}</p>}
    </div>
  );

  // What moved, in words: from the same figures as the tables
  const note = (p: Position): string[] => {
    const lines: string[] = [];
    const moved = change(p.total);
    const day = dateLabel(p.since);
    if (Number(p.total.in) === 0 && Number(p.total.out) === 0) lines.push(t("No money came in or went out since {date}.", { date: day }));
    else if (moved === 0) lines.push(t("Cash is the same as on {date}: as much came in as went out.", { date: day }));
    else lines.push(t(moved > 0 ? "Cash went up by {amount} since {date}." : "Cash went down by {amount} since {date}.", { amount: inText(Math.abs(moved), currency), date: day }));
    const most = (side: "in" | "out") => p.kinds.filter((k) => Number(k[side]) > 0).sort((a, b) => Number(b[side]) - Number(a[side]))[0];
    const from = most("in");
    const to = most("out");
    if (from) lines.push(t("Most came in under {kind}: {amount}.", { kind: t(KINDS[from.kind]), amount: inText(from.in, currency) }));
    if (to) lines.push(t("Most went out under {kind}: {amount}.", { kind: t(KINDS[to.kind]), amount: inText(to.out, currency) }));
    if (Number(p.transfers) > 0) lines.push(t("{amount} moved between your own accounts; that is neither money in nor money out.", { amount: inText(p.transfers, currency) }));
    p.accounts.filter((a) => Number(a.closing) < 0).forEach((a) => lines.push(t("{account} is below zero in the books.", { account: a.name })));
    return lines;
  };

  const movements = (title: string, list: Movement[]) => (
    <div className="min-w-0">
      <h4 className="text-xs font-semibold text-slate-600 dark:text-gray-300">{title}</h4>
      {list.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">{t("Nothing")}</p> : (
        <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
          {list.map((m) => (
            <li key={m.entryId} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <Link className={LINK} to={`/journalEntries?entry=${m.entryId}`}>{m.description || m.entryNumber || `#${m.entryId}`}</Link>
                <span className="block text-xs text-slate-500 dark:text-gray-400">{[dateLabel(m.date), t(KINDS[m.kind]), m.account].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="whitespace-nowrap font-medium text-slate-800 dark:text-gray-100">{amount(Math.abs(Number(m.amount)))}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  // Amounts already late are put on today by the forecast, so they are named apart: nobody promised them for today
  const expected = (f: Forecast) => {
    const items = f.items.filter((i) => i.expectedDate === f.asOf);
    const due = items.filter((i) => !i.overdue);
    const late = items.filter((i) => i.overdue);
    const sum = (list: Expected[], sign: 1 | -1) => list.reduce((s, i) => (Number(i.companyAmount) * sign > 0 ? s + Math.abs(Number(i.companyAmount)) : s), 0);
    const list = (title: string, sign: 1 | -1) => {
      const rows = due.filter((i) => Number(i.companyAmount) * sign > 0).sort((a, b) => Math.abs(Number(b.companyAmount)) - Math.abs(Number(a.companyAmount)));
      return (
        <div className="min-w-0">
          <h4 className="flex justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-gray-300"><span>{title}</span><span>{amount(sum(due, sign), false, f.currency)}</span></h4>
          {rows.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">{t("Nothing")}</p> : (
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {rows.slice(0, 5).map((i, n) => (
                <li key={`${i.kind}-${i.id ?? n}`} className="flex items-start justify-between gap-3 py-2 text-sm text-slate-700 dark:text-gray-200">
                  <span className="min-w-0 break-words">{[i.party, withDates(i.reference ?? "")].filter(Boolean).join(" · ") || "—"}</span>
                  <span className="whitespace-nowrap font-medium">{amount(Math.abs(Number(i.companyAmount)), false, f.currency)}</span>
                </li>
              ))}
              {rows.length > 5 && <li className="py-2 text-xs text-slate-500 dark:text-gray-400">{t("and {count} more", { count: rows.length - 5 })}</li>}
            </ul>
          )}
        </div>
      );
    };
    const net = sum(due, 1) - sum(due, -1);
    return (
      <section className={`${CARD} p-5`}>
        <h3 className={CARD_TITLE}>{t("Expected today")}</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
          {t("From the cash-flow forecast: invoices on the day the customer usually pays, bills, cheques and salaries on their day.")} <Link className={LINK} to="/cashFlowForecast">{t("Cash-Flow Forecast")}</Link>
        </p>
        <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-2">{list(t("To come in"), 1)}{list(t("To go out"), -1)}</div>
        <p className="mt-3 text-sm font-medium text-slate-800 dark:text-gray-100">
          {t("If all of it happens, money in less money out today is {amount}.", { amount: inText(net, f.currency) })}
        </p>
        {late.length > 0 && (
          <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
            {t("Already late and not counted here: {in} to receive, {out} to pay.", { in: inText(sum(late, 1), f.currency), out: inText(sum(late, -1), f.currency) })}
          </p>
        )}
      </section>
    );
  };

  const heads = (first: string) => (
    <thead>
      <tr className="border-b border-slate-200 dark:border-gray-800">
        <th className={TH}>{first}</th>
        <th className={`${TH} ${NUMBER}`}>{position ? dateLabel(position.since) : ""}</th>
        <th className={`${TH} ${NUMBER}`}>{t("Money in")}</th>
        <th className={`${TH} ${NUMBER}`}>{t("Money out")}</th>
        <th className={`${TH} ${NUMBER}`}>{position ? dateLabel(position.on) : ""}</th>
      </tr>
    </thead>
  );
  const cells = (moved: Moved, code?: string | null, strong = false) => {
    const show = (value: number) => amount(value, false, code ?? currency);
    return (
      <>
        <td className={`${CELL} ${NUMBER} ${below(moved.opening) || PLAIN}`}>{show(moved.opening)}</td>
        <td className={`${TD} ${NUMBER}`}>{Number(moved.in) === 0 ? "—" : show(moved.in)}</td>
        <td className={`${TD} ${NUMBER}`}>{Number(moved.out) === 0 ? "—" : show(moved.out)}</td>
        <td className={`${CELL} ${NUMBER} ${strong ? "font-semibold" : "font-medium"} ${below(moved.closing) || PLAIN}`}>{show(moved.closing)}</td>
      </>
    );
  };
  const ROW = "border-b border-slate-100 last:border-0 dark:border-gray-800";
  const TOTAL = "border-t border-slate-200 font-semibold dark:border-gray-700";

  const byBranch = position?.branches.some((b) => b.branchId != null) ?? false;
  const noRate = group?.companies.filter((c) => !c.translated) ?? [];
  const oldRate = group?.companies.filter((c) => c.oldRate) ?? [];

  return (
    <>
      <PageMeta title={t("Cash Position")} description="The money in the bank and cash accounts today and what moved" />
      <PageBreadcrumb pageTitle={t("Cash Position")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <section className={`${CARD} flex flex-wrap items-end gap-3 p-4`}>
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {t("At the end of")}
            <input type="date" value={on} max={todayIso()} onChange={(e) => setOn(e.target.value)} className={INPUT} />
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
            {t("Compare with")}
            <select value={compare} onChange={(e) => setCompare(e.target.value as Compare)} className={INPUT}>
              {COMPARE.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
            </select>
          </label>
          {compare === "OTHER" && (
            <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("Day to compare with")}
              <input type="date" value={other} max={on ? daysBefore(on, 1) : undefined} onChange={(e) => setOther(e.target.value)} className={INPUT} />
            </label>
          )}
          <button type="button" className={SECONDARY_BUTTON} disabled={loading} onClick={() => setAgain((n) => n + 1)}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {t("Refresh")}
          </button>
          <p className="min-w-0 flex-1 basis-64 text-xs text-slate-500 dark:text-gray-400">
            {t("From the books: what isn't recorded yet isn't here.")}
            {position?.limited && ` ${t("You work in some branches only, so you see their money and what has no branch.")}`}
          </p>
        </section>

        {error && <LoadProblem message={error} onRetry={() => setAgain((n) => n + 1)} size="page" card />}
        {!position && !error && <p className="py-10 text-center text-sm text-slate-500 dark:text-gray-400">{t("Loading…")}</p>}

        {position && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {tile(t("Cash on {date}", { date: dateLabel(position.on) }), amount(position.total.closing), undefined, below(position.total.closing) || undefined)}
              {tile(t("Since {date}", { date: dateLabel(position.since) }), amount(change(position.total), true), t("It was {amount}", { amount: inText(position.total.opening, currency) }),
                change(position.total) < 0 ? "text-rose-600 dark:text-rose-400" : change(position.total) > 0 ? "text-emerald-700 dark:text-emerald-400" : undefined)}
              {tile(t("Money in"), amount(position.total.in))}
              {tile(t("Money out"), amount(position.total.out))}
            </div>

            <section className={`${CARD} p-5`}>
              <h3 className={CARD_TITLE}>{t("What moved")}</h3>
              <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-slate-700 dark:text-gray-200">
                {note(position).map((line) => <li key={line}>{line}</li>)}
              </ul>
              {(position.kinds.length > 0 || position.largestIn.length > 0 || position.largestOut.length > 0) && (
                <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2 2xl:grid-cols-3">
                  <div className="min-w-0 overflow-x-auto lg:col-span-2 2xl:col-span-1">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-gray-800">
                          <th className={TH}>{t("Kind")}</th>
                          <th className={`${TH} ${NUMBER}`}>{t("Money in")}</th>
                          <th className={`${TH} ${NUMBER}`}>{t("Money out")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {position.kinds.map((k) => (
                          <tr key={k.kind} className={ROW}>
                            <td className={TD}>{t(KINDS[k.kind])}</td>
                            <td className={`${TD} ${NUMBER}`}>{Number(k.in) === 0 ? "—" : amount(k.in)}</td>
                            <td className={`${TD} ${NUMBER}`}>{Number(k.out) === 0 ? "—" : amount(k.out)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {movements(t("Largest amounts in"), position.largestIn)}
                  {movements(t("Largest amounts out"), position.largestOut)}
                </div>
              )}
            </section>

            {isToday && forecast && expected(forecast)}

            <section className={`${CARD} p-5`}>
              <h3 className={CARD_TITLE}>{t("By account")}</h3>
              {position.accounts.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">
                  {t("No bank or cash accounts yet.")} <Link className={LINK} to="/bankAccounts">{t("Add them under Bank & Cash")}</Link>
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full">
                    {heads(t("Account"))}
                    <tbody>
                      {position.accounts.map((a) => (
                        <tr key={a.bankAccountId ?? a.name} className={ROW}>
                          <td className={TD}>
                            {a.bankAccountId == null ? a.name : <Link className={LINK} to={`/bankAccounts/${a.bankAccountId}/reconcile`}>{a.name}</Link>}
                            {!a.active && <span className="ms-2 text-xs text-slate-500 dark:text-gray-400">{t("Closed")}</span>}
                            {a.closingInCurrency != null && <span className="block text-xs text-slate-500 dark:text-gray-400">{amount(a.closingInCurrency, false, a.currency)}</span>}
                            {a.openLines > 0 && (
                              <span className="block text-xs text-amber-700 dark:text-amber-400">
                                {t("Bank statement lines not in the books yet: {count}, adding up to {amount}", { count: a.openLines, amount: inText(a.openAmount, a.currency) })}
                              </span>
                            )}
                          </td>
                          {cells(a)}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className={TOTAL}>
                        <td className={TD}>
                          {t("Total")}
                          {Number(position.transfers) > 0 && <span className="block text-xs font-normal text-slate-500 dark:text-gray-400">{t("without money moved between these accounts")}</span>}
                        </td>
                        {cells(position.total, null, true)}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              {position.notCounted.map((n) => (
                <p key={n.code} className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                  {t("Ledger account {account} also holds {amount} that belongs to no bank account here; it isn't counted.", { account: `${n.code} ${n.name}`, amount: inText(n.amount, currency) })}
                </p>
              ))}
            </section>

            {byBranch && (
              <section className={`${CARD} p-5`}>
                <h3 className={CARD_TITLE}>{t("By branch")}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                  {t("What each branch's own receipts and payments left in the accounts. A branch goes below zero when another one's money pays its bills.")}
                </p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full">
                    {heads(t("Branch"))}
                    <tbody>
                      {position.branches.map((b) => (
                        <tr key={b.branchId ?? "none"} className={ROW}>
                          <td className={TD}>{b.branchId == null ? t("No branch") : branchLabel(branches, b.branchId)}</td>
                          {cells(b.moved)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {groupError && <p role="alert" className={`${CARD} p-4 text-sm text-amber-700 dark:text-amber-400`}>{groupError}</p>}
            {group?.total && (
              <section className={`${CARD} p-5`}>
                <h3 className={CARD_TITLE}>{t("Group: {name}", { name: group.groupName ?? "" })}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                  {t("Every company's cash in {currency}, at the exchange rate of {date} for both days. Money between the companies is counted in both.", { currency: group.currency ?? "", date: dateLabel(position.on) })}
                </p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full">
                    {heads(t("Company"))}
                    <tbody>
                      {group.companies.map((c) => (
                        <tr key={c.name} className={ROW}>
                          <td className={TD}>
                            {c.name}
                            {c.translated && c.currency !== group.currency && <span className="block text-xs text-slate-500 dark:text-gray-400">{amount(c.moved.closing, false, c.currency)}</span>}
                          </td>
                          {cells(c.translated ?? c.moved, c.translated ? group.currency : c.currency)}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className={TOTAL}>
                        <td className={TD}>{t("Total")}</td>
                        {cells(group.total, group.currency, true)}
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {noRate.length > 0 && (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                    {t("Not in the total, as there is no exchange rate for it: {list}.", { list: noRate.map((c) => `${c.name} (${c.currency ?? "?"})`).join(", ") })}{" "}
                    <Link className={LINK} to="/exchangeRates">{t("Exchange Rates")}</Link>
                  </p>
                )}
                {oldRate.length > 0 && (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                    {t("The exchange rate is more than 45 days old for: {list}.", { list: oldRate.map((c) => `${c.name} (${c.currency ?? "?"})`).join(", ") })}
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
