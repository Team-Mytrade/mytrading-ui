import { FormEvent, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, apiFieldErrors } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { Limits } from "./LoanDialogs";
import { LoanLimits, LoanType, MY_LOAN_REQUESTS_API, QUIET, TYPE_LABEL, monthOptions, paidBackIn } from "./loans";

/** My Salary: an employee asks for a loan or a salary advance; HR answers it. */
export default function AskForLoanDialog({ types, limits, onClose, onAsked }: { types: LoanType[]; limits: LoanLimits; onClose: () => void; onAsked: () => void }) {
  const [form, setForm] = useState({ type: types[0], amount: "", instalment: "", firstMonth: limits.nextMonth, reason: "", agreed: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const currency = limits.currency ? ` (${limits.currency})` : "";
  const set = (change: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...change }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in change))));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      await axios.post(MY_LOAN_REQUESTS_API, { ...form, amount: Number(form.amount), instalment: Number(form.instalment) }, QUIET);
      ToasterService.success(t("Your request is with HR"));
      onAsked();
    } catch (error) {
      setErrors(apiFieldErrors(error));
      ToasterService.error(apiError(error, "Your request was not sent"));
    } finally {
      setSaving(false);
    }
  };

  const summary = paidBackIn(Number(form.amount), Number(form.instalment), form.firstMonth);
  return (
    <PaginatedPopup
      isOpen
      title={types.length > 1 ? "Ask for a loan or advance" : types[0] === "LOAN" ? "Ask for a loan" : "Ask for a salary advance"}
      subtitle="HR approves or refuses it; you are told either way. No interest is charged."
      submitLabel="Send to HR"
      onClose={onClose}
      onSubmit={submit}
      submitting={saving}
      requireComplete
      canSubmit={form.agreed}
      itemsPerPage={20}
      fields={[
        ...(types.length > 1 ? [
          <FloatingSelect key="type" label={t("Type")} name="askType" value={form.type} includeEmptyOption={false} error={errors.type}
            options={types.map((type) => ({ id: type, name: TYPE_LABEL[type] }))} onChange={(e) => set({ type: e.target.value as LoanType })} />,
        ] : []),
        <Limits key="limits" limits={limits} type={form.type} agreed own />,
        <FloatingInput key="amount" label={`${t("Amount")}${currency}`} name="askAmount" type="number" min="0" step="0.01" value={form.amount} required
          error={errors.amount} onChange={(e) => set({ amount: e.target.value })} />,
        <FloatingInput key="instalment" label={`${t("Instalment each month")}${currency}`} name="askInstalment" type="number" min="0" step="0.01" value={form.instalment} required
          error={errors.instalment} onChange={(e) => set({ instalment: e.target.value })} />,
        <FloatingSelect key="firstMonth" label={t("First instalment from the salary of")} name="askFirstMonth" value={form.firstMonth} includeEmptyOption={false}
          error={errors.firstMonth} options={monthOptions(limits.nextMonth)} onChange={(e) => set({ firstMonth: e.target.value })} />,
        <FloatingInput key="reason" label={t("What it is for (optional)")} name="askReason" value={form.reason} maxLength={300} error={errors.reason}
          onChange={(e) => set({ reason: e.target.value })} />,
        ...(summary ? [<p key="summary" className="col-span-full -mt-1 text-xs text-slate-500 dark:text-gray-400">{summary}</p>] : []),
        <label key="agreed" className="col-span-full flex cursor-pointer items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" name="askAgreed" checked={form.agreed} onChange={(e) => set({ agreed: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500" />
          <span>
            {t("I agree that these instalments are taken from my salary until all of it is paid back, and what is left from my final settlement if I leave.")}
            {errors.agreed && <span className="error-text block">{t(errors.agreed)}</span>}
          </span>
        </label>,
      ]}
    />
  );
}