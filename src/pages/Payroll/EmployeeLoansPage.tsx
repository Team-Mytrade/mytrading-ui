import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AlertCircle, AlertTriangle, RefreshCw } from "lucide-react";
import { BanknotesIcon, CalendarDaysIcon, CheckCircleIcon, ClockIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { AddButton } from "../../components/common/AddButton";
import { usePermissions } from "../../access/usePermissions";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, formatMonth } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PAGE_BODY, STATS_ROW, TOOL_BUTTON } from "./hrmsUi";
import { LoanDetailsDialog, NewLoanDialog } from "./LoanDialogs";
import { LoanRequestsCard, RequestSettingsDialog } from "./LoanRequests";
import { EmployeeLoan, LOANS_API, LOAN_REQUESTS_API, LoanList, LoanRequestList, QUIET, STATUS_CHIP, TYPE_LABEL, loanMoney, perCurrency } from "./loans";

type Shown = "ALL" | "ACTIVE" | "CLOSED";

/** Loans and salary advances to employees: what each still owes, and the instalments payroll takes from the salaries. */
export default function EmployeeLoansPage() {
  const { canApprove, canCreate, canUpdate } = usePermissions("HRM");
  const { access } = useContext(AuthContext);
  // A Super Admin working across all tenants has no company here
  const platformWide = access.superAdmin && !getSelectedTenant();
  const [listError, setListError] = useState<unknown>(null);
  const [list, setList] = useState<LoanList>({ loans: [], owed: {} });
  const [loading, setLoading] = useState(false);
  const [shown, setShown] = useState<Shown>("ALL");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [requests, setRequests] = useState<LoanRequestList | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = useCallback(() => {
    setListError(null);
    if (platformWide || !canApprove) return;
    setLoading(true);
    axios.get<LoanList>(LOANS_API)
      .then((r) => setList(r.data), (e) => { setListError(e); ToasterService.error(apiError(e, "The loans could not be loaded")); })
      .finally(() => setLoading(false));
    axios.get<LoanRequestList>(LOAN_REQUESTS_API, QUIET)
      .then((r) => setRequests(r.data?.waiting ? r.data : null), (e) => ToasterService.error(apiError(e, "The employees' requests could not be loaded")));
  }, [platformWide, canApprove]);
  useEffect(load, [load]);

  const active = useMemo(() => list.loans.filter((loan) => loan.status === "ACTIVE"), [list]);
  const closed = useMemo(() => list.loans.filter((loan) => loan.status === "CLOSED"), [list]);
  // Next instalments per currency: amounts of different currencies are never added up
  const next = useMemo(() => active.reduce<Record<string, number>>((sum, loan) => {
    const currency = loan.currency ?? "";
    return { ...sum, [currency]: (sum[currency] ?? 0) + Number(loan.nextAmount ?? 0) };
  }, {}), [active]);
  const rows = shown === "ALL" ? list.loans : shown === "ACTIVE" ? active : closed;
  const pick = (status: Shown) => setShown((current) => (current === status ? "ALL" : status));

  const columns: ColumnDef<EmployeeLoan>[] = [
    {
      key: "employeeName",
      label: "Employee",
      sortable: true,
      minWidth: 170,
      filterValueGetter: (loan) => `${loan.employeeName ?? ""} ${loan.employeeCode ?? ""}`,
      render: (loan) => (
        <div className="flex flex-col">
          <span className="font-semibold text-gray-900 dark:text-white">{loan.employeeName || loan.employeeCode || `EMP-${loan.employeeId}`}</span>
          <span className="text-[10px] text-gray-500 dark:text-gray-400">
            {[loan.employeeCode, loan.department].filter(Boolean).join(" • ")}{loan.employed ? "" : ` • ${t("Left the company")}`}
          </span>
        </div>
      ),
    },
    {
      key: "type",
      label: "Type",
      sortable: true,
      minWidth: 140,
      filterOptions: [{ label: "Loan", value: "LOAN" }, { label: "Salary advance", value: "ADVANCE" }],
      render: (loan) => (
        <div className="flex max-w-[220px] flex-col">
          <span className="text-xs">{t(TYPE_LABEL[loan.type])} · {formatDate(loan.givenOn)}</span>
          {loan.reason && <span className="truncate text-[10px] text-gray-500" title={loan.reason}>{loan.reason}</span>}
        </div>
      ),
    },
    {
      key: "repaid",
      label: "Repaid",
      sortable: true,
      minWidth: 150,
      render: (loan) => {
        const share = Number(loan.amount) > 0 ? Math.min(100, Math.round((Number(loan.repaid) / Number(loan.amount)) * 100)) : 0;
        return loan.status === "CANCELLED" ? <span className="text-xs text-gray-400">—</span> : (
          <div className="min-w-[120px]">
            <div className="text-xs tabular-nums"><span dir="ltr">{loanMoney(loan.repaid, loan.currency)}</span> {t("of")} <span dir="ltr">{loanMoney(loan.amount, loan.currency)}</span></div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800" role="img" aria-label={`${share}%`}>
              <div className="h-full rounded-full bg-cyan-500" style={{ width: `${share}%` }} />
            </div>
          </div>
        );
      },
    },
    {
      key: "balance",
      label: "Still owed",
      sortable: true,
      minWidth: 120,
      render: (loan) => <span className="text-xs font-semibold tabular-nums" dir="ltr">{loanMoney(loan.balance, loan.currency)}</span>,
    },
    {
      key: "nextMonth",
      label: "Next instalment",
      sortable: true,
      minWidth: 140,
      render: (loan) => (loan.nextMonth ? (
        <div className="flex flex-col text-xs">
          <span className="tabular-nums"><span dir="ltr">{loanMoney(loan.nextAmount, loan.currency)}</span> · {formatMonth(loan.nextMonth)}</span>
          <span className="text-[10px] text-gray-500">{t("last")}: {formatMonth(loan.lastMonth)}</span>
        </div>
      ) : <span className="text-xs text-gray-400">—</span>),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      minWidth: 130,
      filterOptions: [{ label: "Being paid back", value: "ACTIVE" }, { label: "Closed", value: "CLOSED" }, { label: "Cancelled", value: "CANCELLED" }],
      render: (loan) => (
        <div className="flex flex-col items-start gap-1">
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_CHIP[loan.status].className}`}>{t(STATUS_CHIP[loan.status].label)}</span>
          {loan.booksError && (
            <span className="flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300" title={t(loan.booksError)}>
              <AlertTriangle className="h-3 w-3" />{t("Not in the books yet")}
            </span>
          )}
        </div>
      ),
    },
  ];

  if (!canApprove) {
    return (
      <div className={PAGE_BODY}>
        <p className="text-sm text-slate-500">{t("You need HRM approve permission to see employees' loans.")}</p>
      </div>
    );
  }

  return (
    <>
      <PageMeta title={t("Loans & Advances")} description="Loans and salary advances to employees, paid back from their salaries" />
      <PageBreadcrumb
        pageTitle="Loans & Advances"
        actions={platformWide ? undefined : (
          <>
            <button type="button" className={TOOL_BUTTON} onClick={load} disabled={loading}><RefreshCw className="h-3.5 w-3.5" /> {t("Refresh")}</button>
            {canUpdate && requests && <button type="button" className={TOOL_BUTTON} onClick={() => setSettingsOpen(true)}>{t("Employee requests")}</button>}
            {canCreate && <AddButton label="New loan or advance" onClick={() => setAdding(true)} />}
          </>
        )}
      />
      {platformWide ? (
        <div className={PAGE_BODY}>
          <section className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
            <h3 className={CARD_TITLE}>{t("Pick a company")}</h3>
            <p className="mt-2">{t("Employees' loans belong to one company. Choose it in \"Working in\" at the top to see them.")}</p>
          </section>
        </div>
      ) : (
        <div className={PAGE_BODY}>
          <div className={STATS_ROW}>
            <StatsCard label={t("Being paid back")} value={active.length} selected={shown === "ACTIVE"} onClick={() => pick("ACTIVE")} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<ClockIcon className="h-5 w-5" />} />
            <StatsCard label={t("Still owed")} value={perCurrency(list.owed)} gradient="from-amber-50 to-yellow-50" borderColor="border-amber-100" labelColor="text-amber-600" icon={<BanknotesIcon className="h-5 w-5" />} />
            <StatsCard label={t("Next instalments")} value={perCurrency(next)} gradient="from-purple-50 to-pink-50" borderColor="border-purple-100" labelColor="text-purple-600" icon={<CalendarDaysIcon className="h-5 w-5" />} />
            <StatsCard label={t("Closed")} value={closed.length} selected={shown === "CLOSED"} onClick={() => pick("CLOSED")} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<CheckCircleIcon className="h-5 w-5" />} onRefresh={load} />
          </div>
          {requests && <LoanRequestsCard list={requests} canDecide={canCreate} onChanged={(loan) => { load(); if (loan) setOpenId(loan.id); }} />}
          <div className={`${CARD} p-4`}>
            <ReusableTable
              data={rows}
              loadError={listError}
              onRetry={load}
              columns={columns}
              loading={loading}
              pageSize={10}
              onRowClick={(loan) => setOpenId(loan.id)}
              enableRowDetails={false}
              emptyState={
                <div className="flex flex-col items-center justify-center py-12">
                  <AlertCircle className="mb-3 h-12 w-12 text-gray-400 dark:text-slate-500" />
                  <p className="text-sm text-gray-500 dark:text-slate-400">{t("No loans or salary advances yet")}</p>
                </div>
              }
            />
          </div>
        </div>
      )}
      {adding && <NewLoanDialog onClose={() => setAdding(false)} onSaved={(loan) => { setAdding(false); load(); setOpenId(loan.id); }} />}
      {settingsOpen && requests && (
        <RequestSettingsDialog settings={requests.settings} onClose={() => setSettingsOpen(false)} onSaved={() => { setSettingsOpen(false); load(); }} />
      )}
      {openId != null && <LoanDetailsDialog key={openId} id={openId} canChange={canUpdate} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}
