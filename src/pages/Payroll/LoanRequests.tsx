import { FormEvent, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, apiFieldErrors } from "../../utils/apiError";
import { formatDate } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, TOOL_BUTTON } from "./hrmsUi";
import { NewLoanDialog, RequestTerms } from "./LoanDialogs";
import { EmployeeLoan, LOANS_API, LOAN_REQUESTS_API, LoanRequest, LoanRequestList, LoanRequestSettings, QUIET, REQUEST_CHIP, TYPE_LABEL, loanMoney } from "./loans";

const SMALL_PRIMARY = PRIMARY_BUTTON.replace("px-4 py-2 text-sm", "h-7 px-3 text-xs");

function RefuseDialog({ request, onClose, onDone }: { request: LoanRequest; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await axios.post(`${LOAN_REQUESTS_API}/${request.id}/refuse`, { reason }, QUIET);
      ToasterService.success(t("Request refused"));
      onDone();
    } catch (e) {
      setError(apiFieldErrors(e).reason ?? "");
      ToasterService.error(apiError(e, "The request was not refused"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <PaginatedPopup
      isOpen
      title="Refuse the request"
      subtitle={`${request.employeeName || request.employeeCode} · ${t(TYPE_LABEL[request.type])} · ${loanMoney(request.amount, request.currency)}`}
      maxWidthClassName="max-w-xl"
      submitLabel="Refuse"
      onClose={onClose}
      onSubmit={submit}
      submitting={saving}
      requireComplete
      fields={[
        <div key="reason" className="col-span-full">
          <FloatingInput label={t("Why? The employee sees it")} name="refuseReason" value={reason} maxLength={300} required error={error}
            onChange={(e) => { setReason(e.target.value); setError(""); }} />
        </div>,
      ]}
    />
  );
}

/** Which of the two employees may ask for on My Salary. Both are off until HR switches them on. */
export function RequestSettingsDialog({ settings, onClose, onSaved }: { settings: LoanRequestSettings; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await axios.put(`${LOANS_API}/request-settings`, form, QUIET);
      ToasterService.success(t("Saved"));
      onSaved();
    } catch (e) {
      ToasterService.error(apiError(e, "The settings were not saved"));
    } finally {
      setSaving(false);
    }
  };
  const box = (key: keyof LoanRequestSettings, label: string) => (
    <label key={key} className="col-span-full flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
      <input type="checkbox" name={key} checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
        className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500" />
      {t(label)}
    </label>
  );
  return (
    <PaginatedPopup
      isOpen
      title="What employees may ask for"
      subtitle="They ask on My Salary, within what the law allows. HR approves or refuses each request here."
      maxWidthClassName="max-w-xl"
      onClose={onClose}
      onSubmit={submit}
      submitting={saving}
      fields={[
        box("askForAdvances", "Employees can ask for a salary advance"),
        box("askForLoans", "Employees can ask for a loan"),
        <p key="note" className="col-span-full text-xs text-slate-500 dark:text-gray-400">{t("Requests that already wait stay here until HR answers them.")}</p>,
      ]}
    />
  );
}

const RequestLine = ({ request }: { request: LoanRequest }) => (
  <div className="min-w-0">
    <p className="font-semibold text-slate-900 dark:text-white">
      {request.employeeName || request.employeeCode || `EMP-${request.employeeId}`}
      <span className="ms-2 text-[10px] font-normal text-slate-500 dark:text-gray-400">{[request.employeeCode, request.department].filter(Boolean).join(" • ")}</span>
    </p>
    <p>
      {t(TYPE_LABEL[request.type])} · <RequestTerms request={request} />
    </p>
    <p className="text-[10px] text-slate-500 dark:text-gray-400">{[`${t("Asked on")} ${formatDate(request.askedOn)}`, request.reason].filter(Boolean).join(" · ")}</p>
  </div>
);

/** Loans & Advances: what employees asked for and nobody answered yet, and the last answers. Nothing without any. */
export function LoanRequestsCard({ list, canDecide, onChanged }: { list: LoanRequestList; canDecide: boolean; onChanged: (loan?: EmployeeLoan) => void }) {
  const [approving, setApproving] = useState<LoanRequest | null>(null);
  const [refusing, setRefusing] = useState<LoanRequest | null>(null);
  const [showDecided, setShowDecided] = useState(false);
  if (list.waiting.length === 0 && list.decided.length === 0) return null;
  return (
    <section className={`${CARD} mb-[17px] p-4 text-xs text-slate-600 dark:text-gray-300`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={CARD_TITLE}>{t("Requests from employees")}{list.waiting.length > 0 && ` (${list.waiting.length})`}</h3>
        {list.decided.length > 0 && (
          <button type="button" aria-expanded={showDecided} onClick={() => setShowDecided(!showDecided)} className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
            {t(showDecided ? "Hide answered requests" : "Show answered requests")}
          </button>
        )}
      </div>
      {list.waiting.length === 0 && <p className="mt-1">{t("No request is waiting.")}</p>}
      <ul className="divide-y divide-slate-100 dark:divide-gray-800">
        {list.waiting.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <RequestLine request={request} />
            {request.own
              ? <span className="text-slate-500 dark:text-gray-400">{t("Someone else decides your own request.")}</span>
              : canDecide && (
                <div className="flex gap-2">
                  <button type="button" className={TOOL_BUTTON} onClick={() => setRefusing(request)}>{t("Refuse")}</button>
                  <button type="button" className={SMALL_PRIMARY} onClick={() => setApproving(request)}>{t("Approve")}</button>
                </div>
              )}
          </li>
        ))}
      </ul>
      {showDecided && (
        <ul className="divide-y divide-slate-100 border-t border-slate-200 dark:divide-gray-800 dark:border-gray-700">
          {list.decided.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <RequestLine request={request} />
              <div className="flex max-w-xs flex-col items-end gap-1 text-end">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${REQUEST_CHIP[request.status].className}`}>{t(REQUEST_CHIP[request.status].label)}</span>
                <span className="text-[10px] text-slate-500 dark:text-gray-400">{[formatDate(request.decidedOn), request.decidedBy, request.answer].filter(Boolean).join(" · ")}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {approving && <NewLoanDialog request={approving} onClose={() => setApproving(null)} onSaved={(loan) => { setApproving(null); onChanged(loan); }} />}
      {refusing && <RefuseDialog request={refusing} onClose={() => setRefusing(null)} onDone={() => { setRefusing(null); onChanged(); }} />}
    </section>
  );
}