import { FormEvent, ReactNode, useEffect, useState } from "react";
import axios from "axios";
import { AlertTriangle, Undo2 } from "lucide-react";
import PaginatedPopup from "../../components/common/unpopup";
import SearchableSelect from "../../components/inputfeild/SearchableSelect";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, apiFieldErrors } from "../../utils/apiError";
import { formatDate, formatMonth, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import ApprovalAdvice from "../../smartchecks/ApprovalAdvice";
import { CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON, TOOL_BUTTON } from "./hrmsUi";
import {
  ENTRY_LABEL, EmployeeLoan, LOANS_API, LOAN_REQUESTS_API, LoanEntry, LoanLimits, LoanRequest, LoanType, QUIET, STATUS_CHIP, TYPE_LABEL, entryNote, loanMoney,
  loanTitle, monthOptions, paidBackIn, thisMonth, useBankAccounts,
} from "./loans";

const NOTE = "text-xs text-slate-500 dark:text-gray-400";

interface Person {
  id: number;
  firstName?: string;
  lastName?: string;
  employeeCode?: string;
  active?: boolean;
  draft?: boolean;
}

/** What an employee asks for: "SAR 6,000.00 · SAR 500.00 a month, from the salary of Jan 2027" */
export function RequestTerms({ request }: { request: LoanRequest }) {
  const money = (amount: number) => <span dir="ltr" className="tabular-nums">{loanMoney(amount, request.currency)}</span>;
  return (
    <>
      <b>{money(request.amount)}</b> · {Number(request.instalment) >= Number(request.amount) ? t("Paid back at once, from the salary of")
        : <>{money(request.instalment)} {t("a month, from the salary of")}</>} {formatMonth(request.firstMonth)}
    </>
  );
}

/** What the law lets the company hold back from this employee's pay; own: the employee reads it. */
export function Limits({ limits, type, agreed, own = false }: { limits: LoanLimits; type: LoanType; agreed: boolean; own?: boolean }) {
  const money = (amount: number | null) => loanMoney(amount, limits.currency);
  const forLoans = agreed ? limits.mostWithAgreement : limits.mostForLoans;
  const rows: [string, string][] = [
    [t("A full month's pay"), money(limits.monthlyPay)],
    ...(type === "LOAN" && forLoans != null ? [[t("At most for loans in a month"), money(forLoans)] as [string, string]] : []),
    [t("At most held back in all in a month"), money(limits.mostInAll)],
    ...(Number(limits.alreadyTaken) > 0 ? [[t(own ? "Your other loans already take" : "Their other loans already take"), money(limits.alreadyTaken)] as [string, string]] : []),
  ];
  return (
    <div className="col-span-full rounded-lg border border-cyan-100 bg-cyan-50/60 p-3 text-xs dark:border-cyan-900 dark:bg-cyan-950/30">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-slate-600 dark:text-gray-300">{label}</dt>
            <dd className="font-semibold tabular-nums text-slate-900 dark:text-white" dir="ltr">{value}</dd>
          </div>
        ))}
      </dl>
      {limits.agreementNeeded && !own && <p className="mt-2 text-slate-600 dark:text-gray-300">{t("The employee has to agree in writing to the deductions.")}</p>}
      {type === "LOAN" && !agreed && limits.mostForLoans != null && limits.mostWithAgreement == null && (
        <p className="mt-2 text-slate-600 dark:text-gray-300">{t("With the employee's written agreement more can go to loans: enter the day they signed.")}</p>
      )}
      {limits.leaving && (
        <p className="mt-2 flex gap-1 text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />{t(own ? "You are leaving: what is still owed is taken with your final settlement."
            : "This employee is leaving: what is still owed is taken with the full and final settlement.")}
        </p>
      )}
    </div>
  );
}

const EMPTY = { employeeId: "", type: "LOAN" as LoanType, amount: "", givenOn: "", payout: "BANK", bankAccountId: "", instalment: "", firstMonth: "", agreedOn: "", reason: "" };

/**
 * Records a loan or a salary advance; its instalments then come off the salaries by themselves. With a request it
 * approves what an employee asked for: as asked, or with other figures.
 */
export function NewLoanDialog({ request, onClose, onSaved }: { request?: LoanRequest; onClose: () => void; onSaved: (loan: EmployeeLoan) => void }) {
  const [form, setForm] = useState({
    ...EMPTY, givenOn: todayIso(), answer: "",
    ...(request && { employeeId: String(request.employeeId), type: request.type, amount: String(request.amount), instalment: String(request.instalment) }),
  });
  const [people, setPeople] = useState<{ value: string; label: string; keywords?: string[] }[]>([]);
  const [limits, setLimits] = useState<LoanLimits | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const accounts = useBankAccounts(true);
  const earlier = form.payout === "EARLIER";
  // The employee agreed to these instalments when they asked; for more, or more a month, they have to agree again
  const covered = !!request && Number(form.amount) <= Number(request.amount) && Number(form.instalment) <= Number(request.instalment);

  const set = (change: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...change }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in change))));
  };

  useEffect(() => {
    if (request) return;
    axios.get<Person[] | { data?: Person[] }>("/v1/api/common/employee/all", QUIET).then((r) => {
      const rows = Array.isArray(r.data) ? r.data : r.data?.data ?? [];
      setPeople(rows.filter((p) => p.active !== false && !p.draft).map((p) => ({
        value: String(p.id),
        label: [`${p.firstName ?? ""} ${p.lastName ?? ""}`.trim(), p.employeeCode].filter(Boolean).join(" · "),
        keywords: p.employeeCode ? [p.employeeCode] : undefined,
      })));
    }, (e) => ToasterService.error(apiError(e, "The employees could not be loaded")));
  }, [request]);

  useEffect(() => {
    setLimits(null);
    if (!form.employeeId) return undefined;
    let current = true;
    axios.get<LoanLimits>(`${LOANS_API}/limits/${form.employeeId}`, QUIET).then((r) => {
      if (!current) return;
      setLimits(r.data);
      setForm((f) => ({ ...f, firstMonth: request && request.firstMonth > r.data.nextMonth ? request.firstMonth : r.data.nextMonth }));
    }, (e) => {
      if (current) setErrors((old) => ({ ...old, employeeId: apiError(e, "What may be taken from the pay could not be worked out") }));
    });
    return () => { current = false; };
  }, [form.employeeId, request]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const terms = {
        amount: Number(form.amount), givenOn: form.givenOn || null, bankAccountId: !earlier && form.bankAccountId ? Number(form.bankAccountId) : null,
        instalment: Number(form.instalment), firstMonth: form.firstMonth, agreedOn: (!covered && form.agreedOn) || null,
      };
      const { data } = request
        ? await axios.post<EmployeeLoan>(`${LOAN_REQUESTS_API}/${request.id}/approve`, { ...terms, answer: form.answer }, QUIET)
        : await axios.post<EmployeeLoan>(LOANS_API, { ...terms, employeeId: Number(form.employeeId), type: form.type, payout: form.payout, reason: form.reason }, QUIET);
      ToasterService.success(t(request ? "Request approved" : form.type === "ADVANCE" ? "Salary advance recorded" : "Loan recorded"));
      onSaved(data);
    } catch (error) {
      setErrors(apiFieldErrors(error));
      ToasterService.error(apiError(error, request ? "The request was not approved" : "The loan was not recorded"));
    } finally {
      setSaving(false);
    }
  };

  const summary = paidBackIn(Number(form.amount), Number(form.instalment), form.firstMonth);
  return (
    <PaginatedPopup
      isOpen
      title={request ? "Approve the request" : "New loan or advance"}
      subtitle={request ? "You can give less or change the instalment; the employee is told." : "Its instalments come off the salaries by themselves, within what the law allows."}
      submitLabel={request ? "Approve" : "Save"}
      onClose={onClose}
      onSubmit={submit}
      submitting={saving}
      requireComplete
      canSubmit={Boolean(form.employeeId && limits)}
      itemsPerPage={20}
      fields={[
        ...(request ? [
          <div key="request" className="col-span-full text-sm text-slate-700 dark:text-gray-200">
            <b className="text-slate-900 dark:text-white">{request.employeeName || request.employeeCode}</b> · {t(TYPE_LABEL[request.type])} · {t("asked for")} <RequestTerms request={request} />
            {request.reason && <p className={NOTE}>{request.reason}</p>}
            {errors.employeeId && <span className="error-text">{t(errors.employeeId)}</span>}
            <div className="mt-2 empty:hidden"><ApprovalAdvice kind="loans" id={request.id} /></div>
          </div>,
        ] : [
          <div key="employee">
            <SearchableSelect label="Employee" value={form.employeeId} options={people} required placeholder="Name or employee code"
              onChange={(employeeId) => set({ employeeId })} />
            {errors.employeeId && <span className="error-text">{t(errors.employeeId)}</span>}
          </div>,
          <FloatingSelect key="type" label={t("Type")} name="loanType" value={form.type} includeEmptyOption={false} error={errors.type}
            options={[{ id: "LOAN", name: "Loan" }, { id: "ADVANCE", name: "Salary advance" }]}
            onChange={(e) => set({ type: e.target.value as LoanType })} />,
        ]),
        ...(limits ? [<Limits key="limits" limits={limits} type={form.type} agreed={covered || Boolean(form.agreedOn)} />] : []),
        ...(request ? [] : [
          <FloatingSelect key="payout" label={t("Where the money comes from")} name="loanPayout" value={form.payout} includeEmptyOption={false} error={errors.payout}
            options={[{ id: "BANK", name: "Paid out from the bank" }, { id: "EARLIER", name: "Given earlier, before MyTrade" }]}
            onChange={(e) => set({ payout: e.target.value })} />,
        ]),
        ...(!earlier && accounts.length > 0 ? [
          <FloatingSelect key="account" label={t("Paid from")} name="loanAccount" value={form.bankAccountId} error={errors.bankAccountId}
            emptyOptionLabel="Bank (default account)" options={accounts} onChange={(e) => set({ bankAccountId: e.target.value })} />,
        ] : [
          <p key="accountNote" className={`${NOTE} self-end pb-2`}>
            {t(earlier ? "Enter what is still owed. Nothing goes to the books: add it to your opening balances." : "The payment is posted out of the Bank account.")}
          </p>,
        ]),
        <FloatingInput key="amount" label={`${t(earlier ? "Still owed" : "Amount")}${limits?.currency ? ` (${limits.currency})` : ""}`} name="loanAmount" type="number"
          min="0" step="0.01" value={form.amount} required error={errors.amount} onChange={(e) => set({ amount: e.target.value })} />,
        <FloatingInput key="givenOn" label={t("Given on")} name="loanGivenOn" type="date" value={form.givenOn} max={todayIso()} required
          error={errors.givenOn} onChange={(e) => set({ givenOn: e.target.value })} />,
        <FloatingInput key="instalment" label={`${t("Instalment each month")}${limits?.currency ? ` (${limits.currency})` : ""}`} name="loanInstalment" type="number"
          min="0" step="0.01" value={form.instalment} required error={errors.instalment} onChange={(e) => set({ instalment: e.target.value })} />,
        <FloatingSelect key="firstMonth" label={t("First instalment from the salary of")} name="loanFirstMonth" value={form.firstMonth} required
          error={errors.firstMonth} options={monthOptions(limits?.nextMonth ?? thisMonth())} onChange={(e) => set({ firstMonth: e.target.value })} />,
        ...(summary ? [<p key="summary" className={`${NOTE} col-span-full -mt-1`}>{summary}</p>] : []),
        ...(covered ? [
          <p key="agreed" className={`${NOTE} self-end pb-2`}>{t("The employee agreed to these instalments with the request, on")} {formatDate(request?.agreedOn)}.</p>,
        ] : [
          <FloatingInput key="agreedOn" label={t("Employee agreed in writing on")} name="loanAgreedOn" type="date" value={form.agreedOn} max={todayIso()}
            required={limits?.agreementNeeded} error={errors.agreedOn} onChange={(e) => set({ agreedOn: e.target.value })} />,
        ]),
        request
          ? <FloatingInput key="answer" label={t("Note for the employee (optional)")} name="loanAnswer" value={form.answer} maxLength={300}
              error={errors.answer} onChange={(e) => set({ answer: e.target.value })} />
          : <FloatingInput key="reason" label={t("What it is for (optional)")} name="loanReason" value={form.reason} maxLength={300}
              error={errors.reason} onChange={(e) => set({ reason: e.target.value })} />,
      ]}
    />
  );
}

type Action = "change" | "skip" | "repay" | "writeOff" | "cancel";
const ACTIONS: Record<Action, { button: string; title: string; submit: string; done: string; failed: string; danger?: boolean }> = {
  change: { button: "Change instalment", title: "Change the instalment", submit: "Save", done: "Instalment changed", failed: "The instalment was not changed" },
  skip: { button: "Skip a month", title: "Take nothing from one salary", submit: "Skip the month", done: "Month skipped", failed: "The month was not skipped" },
  repay: { button: "Record a repayment", title: "Paid back outside payroll", submit: "Record", done: "Repayment recorded", failed: "The repayment was not recorded" },
  writeOff: { button: "Write off", title: "Write off what is still owed", submit: "Write off", done: "Written off", failed: "It was not written off", danger: true },
  cancel: { button: "Cancel the loan", title: "Cancel: recorded by mistake", submit: "Cancel the loan", done: "Loan cancelled", failed: "The loan was not cancelled", danger: true },
};

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <div className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-gray-400">{t(label)}</div>
    <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{children}</div>
  </div>
);

/** One loan: what is owed, what each salary took, the salaries to come, and HR's changes. */
export function LoanDetailsDialog({ id, canChange, onClose, onChanged }: { id: number; canChange: boolean; onClose: () => void; onChanged: () => void }) {
  const [loan, setLoan] = useState<EmployeeLoan | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [allMonths, setAllMonths] = useState(false);
  const accounts = useBankAccounts(action === "repay");

  useEffect(() => {
    let current = true;
    axios.get<EmployeeLoan>(`${LOANS_API}/${id}`, QUIET).then((r) => { if (current) setLoan(r.data); }, (e) => {
      if (!current) return;
      ToasterService.error(apiError(e, "The loan could not be loaded"));
      onClose();
    });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const run = async (call: () => Promise<{ data: EmployeeLoan }>, done: string, failed: string) => {
    setBusy(true);
    setErrors({});
    try {
      const { data } = await call();
      setLoan(data);
      setAction(null);
      ToasterService.success(t(done));
      onChanged();
    } catch (error) {
      setErrors(apiFieldErrors(error));
      ToasterService.error(apiError(error, failed));
    } finally {
      setBusy(false);
    }
  };

  if (!loan) return <PaginatedPopup isOpen title="Loan" onClose={onClose} content={<p className="p-6 text-sm text-slate-500">{t("Loading…")}</p>} />;

  const money = (amount: number | null | undefined) => loanMoney(amount, loan.currency);
  const open = loan.status === "ACTIVE";
  const entries = loan.entries ?? [];
  const schedule = loan.schedule ?? [];
  const nothingPaidBack = !entries.some((e) => !e.cancelled && e.kind !== "PAID_OUT" && Number(e.amount) > 0);

  const start = (next: Action) => {
    setErrors({});
    setForm({
      change: { instalment: String(loan.instalment), nextMonth: loan.nextMonth ?? "", agreedOn: loan.agreedOn ?? "" },
      skip: { month: loan.nextMonth ?? "", reason: "" },
      repay: { amount: String(loan.balance), date: todayIso(), bankAccountId: "", note: "" },
      writeOff: { reason: "" },
      cancel: { reason: "" },
    }[next]);
    setAction(next);
  };
  const field = (key: string) => ({ value: form[key] ?? "", error: errors[key], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!action) return;
    const url = `${LOANS_API}/${loan.id}`;
    const { done, failed } = ACTIONS[action];
    run(() => ({
      change: () => axios.put<EmployeeLoan>(url, {
        instalment: Number(form.instalment), nextMonth: form.nextMonth !== loan.nextMonth ? form.nextMonth : null, agreedOn: form.agreedOn || null,
      }, QUIET),
      skip: () => axios.post<EmployeeLoan>(`${url}/skip`, { month: form.month, reason: form.reason }, QUIET),
      repay: () => axios.post<EmployeeLoan>(`${url}/repayments`, {
        amount: Number(form.amount), date: form.date || null, bankAccountId: form.bankAccountId ? Number(form.bankAccountId) : null, note: form.note,
      }, QUIET),
      writeOff: () => axios.post<EmployeeLoan>(`${url}/write-off`, { reason: form.reason }, QUIET),
      cancel: () => axios.post<EmployeeLoan>(`${url}/cancel`, { reason: form.reason }, QUIET),
    })[action](), done, failed);
  };

  const fields: Record<Action, ReactNode> = {
    change: (
      <>
        <FloatingInput label={`${t("Instalment each month")}${loan.currency ? ` (${loan.currency})` : ""}`} name="changeInstalment" type="number" min="0" step="0.01" required {...field("instalment")} />
        <FloatingSelect label={t("Next instalment from the salary of")} name="changeNext" includeEmptyOption={false}
          options={monthOptions(loan.nextMonth && loan.nextMonth < thisMonth() ? loan.nextMonth : thisMonth())} {...field("nextMonth")} />
        <FloatingInput label={t("Employee agreed in writing on")} name="changeAgreed" type="date" max={todayIso()} {...field("agreedOn")} />
        <p className={`${NOTE} self-end pb-2`}>{paidBackIn(Number(loan.balance), Number(form.instalment), form.nextMonth ?? "")}</p>
      </>
    ),
    skip: (
      <>
        <FloatingSelect label={t("Salary of")} name="skipMonth" includeEmptyOption={false}
          options={schedule.map((due) => ({ id: due.month, name: formatMonth(due.month) }))} {...field("month")} />
        <FloatingInput label={t("Why (optional)")} name="skipReason" maxLength={300} {...field("reason")} />
        <p className={`${NOTE} col-span-full`}>{t("The loan then lasts a month longer.")}</p>
      </>
    ),
    repay: (
      <>
        <FloatingInput label={`${t("Amount")}${loan.currency ? ` (${loan.currency})` : ""}`} name="repayAmount" type="number" min="0" step="0.01" required {...field("amount")} />
        <FloatingInput label={t("Paid back on")} name="repayDate" type="date" max={todayIso()} required {...field("date")} />
        {accounts.length > 0 && <FloatingSelect label={t("Received in")} name="repayAccount" emptyOptionLabel="Bank (default account)" options={accounts} {...field("bankAccountId")} />}
        <FloatingInput label={t("Note (optional)")} name="repayNote" maxLength={500} {...field("note")} />
      </>
    ),
    writeOff: (
      <>
        <div className="col-span-full"><FloatingInput label={t("Why it is written off")} name="writeOffReason" maxLength={500} required {...field("reason")} /></div>
        <p className={`${NOTE} col-span-full`}>{t("The company lets go of the amount: it becomes a cost of staff in the books. Check whether it counts as income of the employee.")}</p>
      </>
    ),
    cancel: (
      <>
        <div className="col-span-full"><FloatingInput label={t("Why (optional)")} name="cancelReason" maxLength={300} {...field("reason")} /></div>
        <p className={`${NOTE} col-span-full`}>{t("Only for a loan that was never given. Its payout is taken out of the books again.")}</p>
      </>
    ),
  };
  const available: Action[] = ["change", ...(schedule.length ? ["skip" as Action] : []), "repay", nothingPaidBack ? "cancel" : "writeOff"];
  if (nothingPaidBack) available.push("writeOff");

  const entryRow = (entry: LoanEntry) => (
    <tr key={entry.id} className={`border-b border-gray-100 dark:border-[#2a2a2a] ${entry.cancelled ? "text-gray-400 line-through" : ""}`}>
      <td className="py-1.5 pe-3">
        {t(ENTRY_LABEL[entry.kind])}{entry.month ? ` · ${formatMonth(entry.month)}` : ""}
        {entry.note && <div className="text-[10px] text-gray-500">{entryNote(entry.note, loan.currency)}</div>}
      </td>
      <td className="py-1.5 pe-3 whitespace-nowrap">{formatDate(entry.date)}</td>
      <td className="whitespace-nowrap py-1.5 text-end tabular-nums" dir="ltr">{entry.kind === "PAID_OUT" ? "" : "− "}{money(entry.amount)}</td>
      <td className="w-8 py-1 text-end">
        {canChange && !entry.cancelled && (entry.kind === "REPAYMENT" || entry.kind === "WRITE_OFF") && (
          <button type="button" disabled={busy} title={t("Recorded by mistake: take it back")} aria-label={t("Recorded by mistake: take it back")}
            className="rounded p-1 text-slate-400 hover:bg-cyan-50 hover:text-cyan-700 dark:hover:bg-cyan-950/40"
            onClick={() => run(() => axios.post<EmployeeLoan>(`${LOANS_API}/${loan.id}/entries/${entry.id}/take-back`, null, QUIET), "Taken back: it is owed again", "It was not taken back")}>
            <Undo2 className="h-3.5 w-3.5" />
          </button>
        )}
      </td>
    </tr>
  );
  const shownMonths = allMonths ? schedule : schedule.slice(0, 6);

  return (
    <PaginatedPopup
      isOpen
      title={loanTitle(loan)}
      subtitle={[loan.employeeCode, loan.department, loan.reason].filter(Boolean).join(" · ")}
      onClose={onClose}
      content={
        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label="Amount"><span dir="ltr">{money(loan.amount)}</span></Fact>
            <Fact label="Still owed"><span dir="ltr">{money(loan.balance)}</span></Fact>
            <Fact label="Instalment each month"><span dir="ltr">{money(loan.instalment)}</span></Fact>
            <Fact label="Status"><span className={`rounded-full border px-2 py-0.5 text-[10px] ${STATUS_CHIP[loan.status].className}`}>{t(STATUS_CHIP[loan.status].label)}</span></Fact>
            <Fact label="Given on">{formatDate(loan.givenOn)}</Fact>
            <Fact label="Agreed in writing on">{formatDate(loan.agreedOn)}</Fact>
            <Fact label="Next instalment">{loan.nextMonth ? formatMonth(loan.nextMonth) : "—"}</Fact>
            <Fact label="Last instalment">{loan.lastMonth ? formatMonth(loan.lastMonth) : "—"}</Fact>
          </div>
          {loan.booksError && (
            <p className="flex gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /><span>{t("Not in the books yet; it is tried again by itself:")} {t(loan.booksError)}</span>
            </p>
          )}

          {canChange && open && !action && (
            <div className="flex flex-wrap gap-2">
              {available.map((name) => (
                <button key={name} type="button" className={TOOL_BUTTON} onClick={() => start(name)}>{t(ACTIONS[name].button)}</button>
              ))}
            </div>
          )}
          {action && (
            <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-gray-800 dark:bg-gray-950">
              <h4 className={`${CARD_TITLE} mb-2`}>{t(ACTIONS[action].title)}</h4>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{fields[action]}</div>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setAction(null)}>{t("Back")}</button>
                <button type="submit" disabled={busy} className={ACTIONS[action].danger ? PRIMARY_BUTTON.replace("bg-cyan-600", "bg-red-600").replace("hover:bg-cyan-700", "hover:bg-red-700") : PRIMARY_BUTTON}>
                  {t(busy ? "Saving..." : ACTIONS[action].submit)}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section>
              <h4 className={`${CARD_TITLE} mb-1`}>{t("What happened")}</h4>
              <table className="w-full text-xs text-slate-700 dark:text-gray-300"><tbody>{entries.map(entryRow)}</tbody></table>
            </section>
            {open && (
              <section>
                <h4 className={`${CARD_TITLE} mb-1`}>{t("Salaries to come")}</h4>
                <table className="w-full text-xs text-slate-700 dark:text-gray-300">
                  <thead>
                    <tr className="border-b border-gray-200 text-[10px] uppercase tracking-wide text-gray-500 dark:border-[#2a2a2a]">
                      <th className="py-1 text-start font-medium">{t("Salary of")}</th>
                      <th className="py-1 text-end font-medium">{t("Instalment")}</th>
                      <th className="py-1 text-end font-medium">{t("Owed after it")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownMonths.map((due) => (
                      <tr key={due.month} className="border-b border-gray-100 dark:border-[#2a2a2a]">
                        <td className="py-1.5">{formatMonth(due.month)}</td>
                        <td className="py-1.5 text-end tabular-nums" dir="ltr">{money(due.amount)}</td>
                        <td className="py-1.5 text-end tabular-nums" dir="ltr">{money(due.owedAfter)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {schedule.length > 6 && (
                  <button type="button" className="mt-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setAllMonths(!allMonths)}>
                    {allMonths ? t("Show fewer") : `${t("Show all")} (${schedule.length})`}
                  </button>
                )}
                {loan.skippedMonths.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-gray-300">
                    {t("Skipped:")}
                    {loan.skippedMonths.map((month) => (
                      <span key={month} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 dark:border-gray-700">
                        {formatMonth(month)}
                        {canChange && month >= thisMonth() && (
                          <button type="button" disabled={busy} title={t("Take the instalment after all")} aria-label={`${t("Take the instalment after all")} ${formatMonth(month)}`}
                            className="text-slate-400 hover:text-cyan-700"
                            onClick={() => run(() => axios.delete<EmployeeLoan>(`${LOANS_API}/${loan.id}/skip/${month}`, QUIET), "The instalment is taken after all", "The month could not be changed")}>
                            <Undo2 className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      }
    />
  );
}
