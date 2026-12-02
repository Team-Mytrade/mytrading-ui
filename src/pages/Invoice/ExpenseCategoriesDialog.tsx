// FIN-8: every expense account's category in one list, to map them in one go.
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { accountLabel, apiError } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import { AccountCategory, CATEGORIES_API, EXPENSE_CATEGORIES, categoryName } from "./oneOff";
import { t } from "../../i18n/i18n";

interface Props {
  isOpen: boolean;
  editable: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const ExpenseCategoriesDialog: React.FC<Props> = ({ isOpen, editable, onClose, onSaved }) => {
  const [list, setList] = useState<AccountCategory[] | null>(null);
  // By account: the category chosen here, "" = automatic
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    setList(null);
    setChosen({});
    setFailed("");
    axios
      .get<AccountCategory[]>(CATEGORIES_API)
      .then((r) => alive && setList(Array.isArray(r.data) ? r.data : []))
      .catch((err) => alive && setFailed(apiError(err, t("The categories could not be loaded"))));
    return () => {
      alive = false;
    };
  }, [isOpen]);

  const valueOf = (a: AccountCategory) => chosen[a.accountId] ?? a.chosen ?? "";
  const changes = useMemo(() => (list ?? []).filter((a) => (chosen[a.accountId] ?? a.chosen ?? "") !== (a.chosen ?? "")), [list, chosen]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (changes.length === 0) return onClose();
    setBusy(true);
    try {
      await axios.put(CATEGORIES_API, changes.map((a) => ({ accountId: a.accountId, category: valueOf(a) || null })));
      ToasterService.success(t("Expense categories saved"));
      onSaved();
      onClose();
    } catch (err) {
      ToasterService.error(apiError(err, t("The categories could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PaginatedPopup
      isOpen={isOpen}
      title={t("Expense categories")}
      subtitle={t("What each expense account counts as when expenses are shown by category. Automatic goes by what the account is used for and its name.")}
      onClose={onClose}
      maxWidthClassName="max-w-2xl"
      content={
        <form onSubmit={save} className="flex flex-col">
          <div className="max-h-[60vh] space-y-1 overflow-y-auto px-4 py-4 sm:px-5">
            {failed && <p className="text-sm text-red-600">{failed}</p>}
            {!failed && !list && <p className="text-sm text-slate-500">{t("Loading…")}</p>}
            {list?.length === 0 && <p className="text-sm text-slate-500">{t("No expense accounts yet")}</p>}
            {(list ?? []).map((a) => (
              <label key={a.accountId} className="flex flex-col gap-1 border-b border-slate-100 py-1.5 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
                <span className={`text-sm ${a.active ? "text-slate-800 dark:text-gray-100" : "text-slate-400"}`}>{accountLabel(a)}</span>
                <select disabled={!editable} value={valueOf(a)} onChange={(e) => setChosen((c) => ({ ...c, [a.accountId]: e.target.value }))}
                  className={`w-full rounded-lg border border-slate-200 bg-white py-1 pe-8 ps-2 text-sm sm:w-72 dark:border-gray-700 dark:bg-[#222222] dark:text-white ${valueOf(a) ? "" : "text-slate-500"}`}>
                  <option value="">{t("Automatic: {category}", { category: categoryName(a.automatic) })}</option>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
                </select>
              </label>
            ))}
          </div>
          {editable && <DialogFooter onCancel={onClose} submitLabel={t("Save changes")} busy={busy} />}
        </form>
      }
    />
  );
};

export default ExpenseCategoriesDialog;
