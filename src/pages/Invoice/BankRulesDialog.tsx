// Bank rules (LEAD-4 step 2): words in the statement text, and an optional amount range, post a line to an account;
// Auto-match applies them to what the books don't have. Opened from Bank Reconciliation.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { GeneralAccount, accountLabel, apiError, dateLabel, money } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { BANK_RULES_API, BankRule, BankRuleRequest } from "./bankShared";
import { askConfirm } from "../../Services/dialogs";

interface RuleForm {
  name: string;
  matchText: string;
  direction: "" | "IN" | "OUT";
  minAmount: string;
  maxAmount: string;
  generalAccountId: string;
  description: string;
  thisAccountOnly: boolean;
  active: boolean;
}

const EMPTY: RuleForm = {
  name: "", matchText: "", direction: "", minAmount: "", maxAmount: "", generalAccountId: "", description: "",
  thisAccountOnly: false, active: true,
};

const DIRECTIONS = () => [
  { id: "", name: t("Money in and out") },
  { id: "IN", name: t("Money in") },
  { id: "OUT", name: t("Money out") },
];

const toRuleRequest =(form: RuleForm, bankAccountId: number | null): BankRuleRequest => ({
  name: form.name.trim(),
  bankAccountId: form.thisAccountOnly ? bankAccountId : null,
  matchText: form.matchText.trim(),
  direction: form.direction || null,
  minAmount: form.minAmount.trim() ? Number(form.minAmount) : null,
  maxAmount: form.maxAmount.trim() ? Number(form.maxAmount) : null,
  generalAccountId: Number(form.generalAccountId),
  description: form.description.trim() || null,
  active: form.active,
});

/** The company's bank rules: list, add, change, delete. */
const BankRulesDialog: React.FC<{
  bankAccountId: number | null;
  bankAccountName?: string;
  bankLedgerId?: number;
  currency?: string | null;
  ledgerAccounts: GeneralAccount[];
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onClose: () => void;
  onChanged: () => void;
}> = ({ bankAccountId, bankAccountName, bankLedgerId, currency, ledgerAccounts, canCreate, canUpdate, canDelete, onClose, onChanged }) => {
  const [rules, setRules] = useState<BankRule[] | null>(null);
  const [editing, setEditing] = useState<BankRule | "new" | null>(null);
  const [form, setForm] = useState<RuleForm>(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get<BankRule[]>(BANK_RULES_API);
      setRules(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setRules([]);
      ToasterService.error(apiError(err, t("Could not load the bank rules")));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Accounts a rule may post to: the server also refuses receivables, payables and others kept by documents
  const accountOptions = useMemo(
    () => ledgerAccounts
      .filter((a) => a.isActive !== false && a.allowTransactions !== false && a.id !== bankLedgerId)
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode))
      .map((a) => ({ id: String(a.id), name: accountLabel(a) })),
    [ledgerAccounts, bankLedgerId]
  );

  const openNew = () => {
    setEditing("new");
    setForm({ ...EMPTY, thisAccountOnly: bankAccountId != null });
  };

  const openEdit = (rule: BankRule) => {
    setEditing(rule);
    setForm({
      name: rule.name,
      matchText: rule.matchText,
      direction: rule.direction ?? "",
      minAmount: rule.minAmount != null ? String(rule.minAmount) : "",
      maxAmount: rule.maxAmount != null ? String(rule.maxAmount) : "",
      generalAccountId: String(rule.generalAccountId),
      description: rule.description ?? "",
      thisAccountOnly: rule.bankAccountId != null,
      active: rule.active,
    });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    if (!form.generalAccountId) return ToasterService.error(t("Choose the account"));
    // A rule kept for another bank account stays with that account
    const bank = editing !== "new" && editing.bankAccountId != null && editing.bankAccountId !== bankAccountId
      ? editing.bankAccountId : bankAccountId;
    setBusy(true);
    try {
      if (editing === "new") await axios.post(BANK_RULES_API, toRuleRequest(form, bank));
      else await axios.put(`${BANK_RULES_API}/${editing.id}`, toRuleRequest(form, bank));
      ToasterService.success(t("Bank rule saved"));
      setEditing(null);
      await load();
      onChanged();
    } catch (err) {
      ToasterService.error(apiError(err, t("Could not save the bank rule")));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (rule: BankRule) => {
    if (!await askConfirm(t("Delete the bank rule “{name}”? What it posted stays posted.", { name: rule.name }), "Delete")) return;
    setBusy(true);
    try {
      await axios.delete(`${BANK_RULES_API}/${rule.id}`);
      ToasterService.success(t("Bank rule deleted"));
      await load();
      onChanged();
    } catch (err) {
      ToasterService.error(apiError(err, t("Could not delete the bank rule")));
    } finally {
      setBusy(false);
    }
  };

  const range = (rule: BankRule) => {
    if (rule.minAmount != null && rule.maxAmount != null) return `${money(rule.minAmount, currency)} – ${money(rule.maxAmount, currency)}`;
    if (rule.minAmount != null) return t("from {amount}", { amount: money(rule.minAmount, currency) });
    if (rule.maxAmount != null) return t("up to {amount}", { amount: money(rule.maxAmount, currency) });
    return t("any amount");
  };

  const set = (key: keyof RuleForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <PaginatedPopup
      isOpen
      title={t(editing === "new" ? "New bank rule" : editing ? "Change bank rule" : "Bank rules")}
      subtitle={t("A line whose text has all the rule's words (and an amount in its range) is posted to its account by Auto-match. The most specific rule wins.")}
      onClose={editing ? () => setEditing(null) : onClose}
      maxWidthClassName="max-w-3xl"
      content={
        editing ? (
          <form onSubmit={save} className="flex flex-col">
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
              <FloatingInput label={t("Words in the statement text")} name="matchText" required value={form.matchText}
                onChange={(e) => set("matchText", e.target.value)} />
              <FloatingInput label={t("Rule name (optional)")} name="name" value={form.name} onChange={(e) => set("name", e.target.value)} />
              <FloatingSelect1 label={t("Lines")} name="direction" value={form.direction} options={DIRECTIONS()} includeEmptyOption={false}
                onChange={(e) => set("direction", e.target.value)} />
              <FloatingSelect1 label={t("Post to")} name="generalAccountId" required value={form.generalAccountId} options={accountOptions}
                onChange={(e) => set("generalAccountId", e.target.value)} />
              <FloatingInput label={t("Smallest amount (optional)")} name="minAmount" type="number" value={form.minAmount}
                onChange={(e) => set("minAmount", e.target.value)} />
              <FloatingInput label={t("Largest amount (optional)")} name="maxAmount" type="number" value={form.maxAmount}
                onChange={(e) => set("maxAmount", e.target.value)} />
              <div className="sm:col-span-2">
                <FloatingInput label={t("Description on the entry (optional)")} name="description" value={form.description}
                  onChange={(e) => set("description", e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-4 text-sm text-slate-700 sm:col-span-2">
                {bankAccountId != null && (
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={form.thisAccountOnly} onChange={(e) => set("thisAccountOnly", e.target.checked)} />
                    {t("Only for {account}", { account: bankAccountName ?? t("this account") })}
                  </label>
                )}
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
                  {t("In use")}
                </label>
              </div>
              <p className="text-xs text-slate-500 sm:col-span-2">
                {t("Words are matched anywhere in the description or reference, in any order, ignoring case and punctuation. Leave out dates and numbers that change every month.")}
              </p>
            </div>
            <DialogFooter onCancel={() => setEditing(null)} submitLabel={t("Save")} busy={busy} />
          </form>
        ) : (
          <div className="flex flex-col">
            <div className="max-h-[60dvh] overflow-auto px-4 py-4 sm:px-5">
              {canCreate && (
                <div className="mb-3 flex justify-end">
                  <button type="button" onClick={openNew} disabled={busy}
                    className="h-8 rounded-md bg-cyan-600 px-3 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                    {t("Add rule")}
                  </button>
                </div>
              )}
              {rules == null ? (
                <p className="py-6 text-center text-sm text-slate-400">{t("Loading…")}</p>
              ) : rules.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  {t("No bank rules yet. Add one here, or tick “Do this every time” when you post a line.")}
                </p>
              ) : (
                <table className="w-full min-w-[620px] text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">{t("Rule")}</th>
                      <th className="px-3 py-2">{t("Lines")}</th>
                      <th className="px-3 py-2">{t("Post to")}</th>
                      <th className="px-3 py-2 text-right">{t("Used")}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rules.map((rule) => (
                      <tr key={rule.id} className={rule.active ? "align-top" : "align-top opacity-60"}>
                        <td className="px-3 py-2">
                          <span className="text-slate-800">{rule.name}</span>
                          <span className="block text-xs text-slate-500">“{rule.matchText}”{rule.active ? "" : ` · ${t("not in use")}`}</span>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">
                          {rule.direction === "IN" ? t("Money in") : rule.direction === "OUT" ? t("Money out") : t("Money in and out")}
                          <span className="block">{range(rule)}</span>
                          <span className="block text-slate-400">{rule.bankAccountName ?? t("Every bank account")}</span>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-700">{rule.accountCode} {rule.accountName}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-slate-600">
                          {rule.timesUsed}
                          {rule.lastUsedOn && <span className="block text-slate-400">{dateLabel(rule.lastUsedOn)}</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {canUpdate && (
                            <button type="button" disabled={busy} onClick={() => openEdit(rule)} aria-label={t("Change")}
                              className="mr-2 text-slate-500 hover:text-cyan-700"><PencilSquareIcon className="h-4 w-4" /></button>
                          )}
                          {canDelete && (
                            <button type="button" disabled={busy} onClick={() => remove(rule)} aria-label={t("Delete")}
                              className="text-slate-400 hover:text-rose-600"><TrashIcon className="h-4 w-4" /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )
      }
    />
  );
};

export default BankRulesDialog;
