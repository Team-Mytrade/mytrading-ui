// Expense Claims (FIN-6): finance approves what employees paid for the company (all or part of it, each line on its expense
// account) or refuses it with a reason, then records the payment. Nobody decides or pays their own claim.
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import axios from "axios";
import { ExclamationTriangleIcon, PaperClipIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { Notice } from "../../components/phone/PhoneUi";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney, moneyDecimals } from "../../company/format";
import { GeneralAccount, INVOICE_API, PAYMENT_METHOD_OPTIONS, accountLabel, labelOf, paymentMethodLabel, todayInput } from "./invoiceShared";
import { bankAccountName, defaultBankAccountId, useBankAccounts } from "./bankShared";
import BankAccountField from "./BankAccountField";
import { ClaimChip, ReceiptSheet } from "./ExpenseClaimParts";
import { CLAIMS_API, Claim, ClaimDetail, QUIET, flagText, problem, say } from "./claimsShared";
import { ExpensePolicyDialog } from "./ExpensePolicyParts";
import { policyNoteText, sayPolicy } from "./policyShared";
import LoadProblem from "../../components/common/LoadProblem";

type Filter = "SUBMITTED" | "APPROVED" | "PAID" | "REFUSED" | "ALL";
const FILTERS: { id: Filter; name: string }[] = [
  { id: "SUBMITTED", name: "To decide" }, { id: "APPROVED", name: "To pay" }, { id: "PAID", name: "Paid" }, { id: "REFUSED", name: "Not approved" }, { id: "ALL", name: "All" },
];
const BUTTON = "rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60";
const PLAIN = `${BUTTON} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200`;
const PRIMARY = `${BUTTON} bg-cyan-600 text-white shadow-sm hover:bg-cyan-700`;
const MUTED = "text-xs text-slate-500 dark:text-gray-400";

function ClaimDialog({ start, accounts, onClose, onChanged }: { start: ClaimDetail; accounts: GeneralAccount[]; onClose: () => void; onChanged: () => void }) {
  const { canApprove, canCreate } = usePermissions();
  const banks = useBankAccounts();
  const [detail, setDetail] = useState(start);
  const { claim, lines } = detail;
  const [amounts, setAmounts] = useState<Record<number, string>>(() => Object.fromEntries(start.lines.map((l) => [l.id, String(l.companyAmount ?? 0)])));
  const [chosen, setChosen] = useState<Record<number, string>>(() => Object.fromEntries(start.lines.map((l) => [l.id, l.accountId != null ? String(l.accountId) : ""])));
  const [answer, setAnswer] = useState("");
  const [refusing, setRefusing] = useState(false);
  const [pay, setPay] = useState({ paidOn: todayInput(), paymentMethod: "BANK_TRANSFER", bankAccountId: null as string | null, reference: "" });
  const [undoing, setUndoing] = useState<"approval" | "payment" | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = claim.currency ?? companyCurrency();
  const money = (v?: number | null) => formatMoney(v ?? 0, currency);
  const deciding = claim.status === "SUBMITTED" && canApprove && !claim.own;
  const paying = claim.status === "APPROVED" && canCreate && !claim.own;
  const approving = lines.reduce((sum, l) => sum + (Number(amounts[l.id]) || 0), 0);
  const less = approving < Number(claim.total ?? 0) - 1e-9;
  const outside = lines.some((l) => amounts[l.id] === "" || Number(amounts[l.id]) < 0 || Number(amounts[l.id]) > Number(l.companyAmount ?? 0));
  const bankId = pay.bankAccountId ?? (banks ? defaultBankAccountId(banks, pay.paymentMethod) : "");
  const accountOptions = useMemo(() => accounts.filter((a) => a.accountType === "EXPENSE" && a.isActive !== false && a.allowTransactions !== false)
    .map((a) => ({ id: String(a.id), name: accountLabel(a) })), [accounts]);
  const accountName = (id?: number | null) => (id == null ? say("Purchases and expenses") : accountLabel(accounts.find((a) => a.id === id)));

  const act = async (path: string, body: object | null, done: string, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await axios.post<ClaimDetail>(`${CLAIMS_API}/${claim.id}/${path}`, body, QUIET);
      ToasterService.success(say(done));
      setDetail(data);
      setRefusing(false);
      setAnswer("");
      setAmounts(Object.fromEntries(data.lines.map((l) => [l.id, String(l.companyAmount ?? 0)])));
      onChanged();
    } catch (e) {
      setError(problem(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (refusing) return void act("refuse", { reason: answer }, "Claim refused", "The claim was not refused");
    if (deciding) {
      return void act("approve", { answer: answer.trim() || null, lines: lines.map((l) => ({ id: l.id, amount: Number(amounts[l.id]), accountId: chosen[l.id] ? Number(chosen[l.id]) : null })) },
        "Claim approved", "The claim was not approved");
    }
    if (paying) {
      void act("pay", { paidOn: pay.paidOn || null, paymentMethod: pay.paymentMethod, bankAccountId: bankId ? Number(bankId) : null, reference: pay.reference.trim() || null },
        "Payment recorded", "The payment was not recorded");
    }
  };

  return (
    <>
      <PaginatedPopup isOpen title={`${claim.number ?? ""} · ${claim.employeeName ?? ""}`} subtitle={claim.purpose} maxWidthClassName="max-w-5xl" onClose={onClose} content={
        <form onSubmit={submit} className="flex flex-col">
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-gray-300">
              <ClaimChip status={claim.status} finance />
              <span>{say("Sent on {date}", { date: formatDate(claim.submittedAt) })}</span>
              {claim.decidedAt && <span>{say(claim.status === "REFUSED" ? "Refused by {name} on {date}" : "Approved by {name} on {date}", { name: claim.decidedBy ?? "—", date: formatDate(claim.decidedAt) })}</span>}
              {claim.paidOn && <span>{say("Paid back on {date}", { date: formatDate(claim.paidOn) })} · {paymentMethodLabel(claim.paymentMethod)}
                {claim.bankAccountId != null && banks ? ` · ${bankAccountName(banks, claim.bankAccountId)}` : ""}{claim.paymentReference ? ` · ${claim.paymentReference}` : ""}</span>}
            </div>
            {claim.answer && <Notice tone="slate">{claim.answer}</Notice>}
            {claim.own && claim.status !== "PAID" && claim.status !== "REFUSED" && <Notice tone="amber">{say("Someone else has to decide and pay your own claim.")}</Notice>}
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-gray-800 dark:border-gray-700">
              {lines.map((l) => (
                <div key={l.id} className="grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_16rem_9rem] md:items-start" data-line>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-slate-800 dark:text-gray-100">{l.description}</p>
                    <p className={MUTED}>{formatDate(l.date)} · {labelOf(l.category)} · {formatMoney(l.companyAmount, currency)}
                      {l.currency !== currency && ` (${formatMoney(l.amount, l.currency ?? undefined)}${l.rate != null ? `, ${say("rate {rate}", { rate: String(Number(l.rate)) })}` : ""})`}</p>
                    {l.fileId != null && (
                      <button type="button" onClick={() => setViewing(l.fileId ?? null)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-300">
                        <PaperClipIcon className="h-3.5 w-3.5" /> {say("Open the receipt")}
                      </button>
                    )}
                    {l.flags.map((f) => (
                      <p key={f.code} className="mt-1 flex items-start gap-1 text-xs text-amber-800 dark:text-amber-200" data-flag={f.code}>
                        <ExclamationTriangleIcon className="mt-px h-3.5 w-3.5 shrink-0" /> {flagText(f)}
                      </p>
                    ))}
                    {(l.policy ?? []).map((n) => (
                      <p key={n.code} className="mt-1 flex items-start gap-1 text-xs text-amber-800 dark:text-amber-200" data-flag={n.code}>
                        <ExclamationTriangleIcon className="mt-px h-3.5 w-3.5 shrink-0" /> {policyNoteText(n, currency)}
                      </p>
                    ))}
                  </div>
                  {deciding && !refusing ? (
                    <>
                      <FloatingSelect1 label={say("Expense account")} name={`account-${l.id}`} value={chosen[l.id]} options={accountOptions} emptyOptionLabel={say("Purchases and expenses")}
                        onChange={(e) => setChosen((all) => ({ ...all, [l.id]: e.target.value }))} />
                      <FloatingInput label={say("Pay back")} name={`amount-${l.id}`} type="number" min="0" max={String(l.companyAmount ?? 0)} step={String(10 ** -moneyDecimals(currency))} value={amounts[l.id]}
                        onChange={(e) => setAmounts((all) => ({ ...all, [l.id]: e.target.value }))} />
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-600 dark:text-gray-300">{claim.status === "APPROVED" || claim.status === "PAID" ? accountName(l.accountId) : ""}</p>
                      <p className="text-sm font-semibold text-slate-800 dark:text-gray-100 md:text-end">{money(l.approvedAmount ?? l.companyAmount)}</p>
                    </>
                  )}
                </div>
              ))}
              <p className="flex justify-between p-3 text-sm font-semibold text-slate-800 dark:text-gray-100">
                <span>{say("Total")}</span><span data-total>{deciding && !refusing ? money(approving) : money(claim.approvedTotal ?? claim.total)}</span>
              </p>
            </div>
            {deciding && (
              <div className="space-y-1">
                <FloatingInput name="answer" maxLength={300} value={answer} required={refusing || less} onChange={(e) => setAnswer(e.target.value)}
                  label={say(refusing ? "Why? The employee sees it" : less ? "Say why less is paid back; the employee sees it" : "A note to the employee (optional)")} />
                {!refusing && <p className={MUTED}>{say("Approving books it as an expense and as money owed to the employee.")}</p>}
              </div>
            )}
            {paying && (
              <div className="space-y-2">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FloatingInput label={say("Paid on")} name="paidOn" type="date" required max={todayInput()} value={pay.paidOn} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} />
                  <FloatingSelect1 label={say("Paid by")} name="paymentMethod" value={pay.paymentMethod} options={PAYMENT_METHOD_OPTIONS} includeEmptyOption={false}
                    onChange={(e) => setPay({ ...pay, paymentMethod: e.target.value, bankAccountId: null })} />
                  <BankAccountField accounts={banks} label={say("Paid from")} value={bankId} onChange={(bankAccountId) => setPay({ ...pay, bankAccountId })} />
                  <FloatingInput label={say("Reference")} name="reference" maxLength={100} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
                </div>
                <p className={MUTED}>{say("Records a payment you made; no money is sent from here.")}</p>
              </div>
            )}
            {error && <Notice tone="red">{error}</Notice>}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
            {!claim.own && canApprove && claim.status === "APPROVED" && <button type="button" className={PLAIN} disabled={busy} onClick={() => setUndoing("approval")}>{say("Undo the approval")}</button>}
            {!claim.own && canApprove && claim.status === "PAID" && <button type="button" className={PLAIN} disabled={busy} onClick={() => setUndoing("payment")}>{say("Undo the payment")}</button>}
            {deciding && !refusing && <button type="button" className={PLAIN} disabled={busy} onClick={() => setRefusing(true)}>{say("Refuse")}</button>}
            {refusing && <button type="button" className={PLAIN} disabled={busy} onClick={() => setRefusing(false)}>{say("Back")}</button>}
            {refusing && <button type="submit" className={`${BUTTON} bg-red-600 text-white hover:bg-red-700`} disabled={busy || !answer.trim()}>{say("Refuse the claim")}</button>}
            {deciding && !refusing && <button type="submit" className={PRIMARY} disabled={busy || outside || approving <= 0 || (less && !answer.trim())}>{say("Approve {amount}", { amount: money(approving) })}</button>}
            {paying && <button type="submit" className={PRIMARY} disabled={busy || !pay.paidOn}>{say("Record payment of {amount}", { amount: money(claim.approvedTotal) })}</button>}
          </div>
        </form>
      } />
      {viewing != null && <ReceiptSheet api={CLAIMS_API} claimId={claim.id} fileId={viewing} name={detail.files.find((f) => f.id === viewing)?.fileName} onClose={() => setViewing(null)} />}
      <ConfirmDialog isOpen={undoing != null} variant="warning" title={say(undoing === "payment" ? "Undo the payment" : "Undo the approval")} confirmLabel={say(undoing === "payment" ? "Undo the payment" : "Undo the approval")}
        message={say(undoing === "payment" ? "The booking of the payment is reversed and the claim waits to be paid again." : "The booking is reversed and the claim waits for a decision again.")}
        onCancel={() => setUndoing(null)} onConfirm={() => {
          const which = undoing;
          setUndoing(null);
          void act(which === "payment" ? "undo-payment" : "undo-approval", null, "Undone", "It was not undone");
        }} />
    </>
  );
}

export default function ExpenseClaims() {
  const [params, setParams] = useSearchParams();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [accounts, setAccounts] = useState<GeneralAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("SUBMITTED");
  const [open, setOpen] = useState<ClaimDetail | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const { canApprove } = usePermissions();

  const load = useCallback(async () => {
    try {
      setClaims((await axios.get<Claim[]>(CLAIMS_API, QUIET)).data);
      setError(null);
    } catch (e) {
      setError(problem(e, "The claims could not be loaded"));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    axios.get<GeneralAccount[]>(`${INVOICE_API}/general-accounts`, QUIET)
      .then((r) => setAccounts([...r.data].sort((a, b) => a.accountCode.localeCompare(b.accountCode)))).catch(() => setAccounts([]));
  }, [load]);

  const show = useCallback(async (id: number) => {
    try {
      setOpen((await axios.get<ClaimDetail>(`${CLAIMS_API}/${id}`, QUIET)).data);
    } catch (e) {
      ToasterService.error(problem(e, "The claim could not be opened"));
    }
  }, []);
  // From an alert: straight to that claim, once
  const asked = Number(params.get("claim")) || null;
  useEffect(() => {
    if (asked == null) return;
    void show(asked);
    setParams({}, { replace: true });
  }, [asked, show, setParams]);

  const currency = companyCurrency();
  const sum = (list: Claim[]) => list.reduce((total, c) => total + Number(c.approvedTotal ?? c.total ?? 0), 0);
  const waiting = claims.filter((c) => c.status === "SUBMITTED");
  const owed = claims.filter((c) => c.status === "APPROVED");
  const [since] = useState(() => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
  const paid = claims.filter((c) => c.status === "PAID" && (c.paidOn ?? "") >= since);
  const shown = filter === "ALL" ? claims : claims.filter((c) => c.status === filter);

  const columns: ColumnDef<Claim>[] = [
    { key: "number", label: say("Claim"), sortable: true, render: (c) => <span className="font-medium text-slate-800 dark:text-gray-100">{c.number}</span> },
    { key: "employeeName", label: say("Employee"), sortable: true, render: (c) => <span>{c.employeeName}<span className={`block ${MUTED}`}>{c.employeeCode}</span></span> },
    { key: "purpose", label: say("What the claim is for"), sortable: true, render: (c) => c.purpose },
    { key: "submittedAt", label: say("Sent"), sortable: true, render: (c) => formatDate(c.submittedAt) },
    { key: "total", label: say("Claimed"), sortable: true, className: "text-right", headerClassName: "text-right", sortValueGetter: (c) => Number(c.total ?? 0), render: (c) => formatMoney(c.total, c.currency ?? currency) },
    { key: "approvedTotal", label: say("Approved"), sortable: true, className: "text-right", headerClassName: "text-right", sortValueGetter: (c) => Number(c.approvedTotal ?? 0),
      render: (c) => (c.approvedTotal != null ? formatMoney(c.approvedTotal, c.currency ?? currency) : "—") },
    { key: "status", label: say("Status"), sortable: true, render: (c) => <ClaimChip status={c.status} finance /> },
  ];

  return (
    <>
      <PageMeta title={say("Expense Claims")} description="What employees paid for the company" />
      <PageBreadcrumb pageTitle={say("Expense Claims")} />
      <div className="w-full max-w-none space-y-4 py-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatsCard label={`${say("Waiting for a decision")} (${waiting.length})`} value={formatMoney(sum(waiting), currency)} gradient="from-amber-50 to-yellow-50" borderColor="border-amber-100" labelColor="text-amber-700" />
          <StatsCard label={`${say("Approved, to be paid")} (${owed.length})`} value={formatMoney(sum(owed), currency)} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-700" />
          <StatsCard label={`${say("Paid in the last 30 days")} (${paid.length})`} value={formatMoney(sum(paid), currency)} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-700" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
              className={`filter-button rounded-full border px-3 py-1 text-xs font-medium transition ${filter === f.id ? "border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"}`}>
              {say(f.name)}{f.id === "SUBMITTED" && waiting.length ? ` (${waiting.length})` : f.id === "APPROVED" && owed.length ? ` (${owed.length})` : ""}
            </button>
          ))}
          <button type="button" className="ms-auto text-sm font-medium text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setPolicyOpen(true)}>{sayPolicy("Expense policy")}</button>
        </div>
        {error && !claims.length ? <LoadProblem message={error} onRetry={load} card /> : error && <Notice tone="red">{error}</Notice>}
        {!(error && !claims.length) && <ReusableTable data={shown} columns={columns} pageSize={10} loading={loading} enableRowDetails={false} onRowClick={(c) => void show(c.id)} emptyState={
          <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            {say(claims.length ? "No claims here" : "Nobody has claimed anything yet. Employees send their claims from My Expenses.")}
          </p>
        } />}
      </div>
      {policyOpen && <ExpensePolicyDialog canChange={canApprove} onClose={() => setPolicyOpen(false)} />}
      {open && <ClaimDialog key={open.claim.id} start={open} accounts={accounts} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </>
  );
}
