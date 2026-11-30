import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../../Services/ToasterService";
import { CARD, CARD_TITLE, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { apiError } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import { ACCOUNT_KINDS, COST_LABELS, COST_STREAMS, CT_API, CtAccount, INCOME_STREAMS, KIND_LABELS, QUIET, STREAM_LABELS } from "./corporateTaxShared";
import { INPUT, NOTE, TD, TH } from "./corporateTaxUi";

/** How each income and expense account is treated: its whole amount, in every return that isn't filed. */
const CorporateTaxAccounts: React.FC<{ canEdit: boolean; freeZone: boolean }> = ({ canEdit, freeZone }) => {
  const [accounts, setAccounts] = useState<CtAccount[] | null>(null);
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState<"all" | "treated" | "suggested" | "unplaced">("all");
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    axios
      .get<CtAccount[]>(`${CT_API}/accounts`)
      .then((r) => setAccounts(Array.isArray(r.data) ? r.data : []))
      .catch((err) => {
        setAccounts([]);
        ToasterService.error(t("The accounts could not be loaded"), apiError(err, ""));
      });
  }, []);

  const set = async (account: CtAccount, kind: string | null) => {
    try {
      setSaving(account.accountId);
      const { data } = await axios.put<CtAccount>(`${CT_API}/accounts`, { accountId: account.accountId, kind }, QUIET);
      setAccounts((list) => (list ?? []).map((a) => (a.accountId === data.accountId ? data : a)));
    } catch (err) {
      ToasterService.error(t("The treatment could not be saved"), apiError(err, ""));
    } finally {
      setSaving(null);
    }
  };

  const place = async (account: CtAccount, stream: string | null) => {
    try {
      setSaving(account.accountId);
      const { data } = await axios.put<CtAccount>(`${CT_API}/accounts/stream`, { accountId: account.accountId, stream }, QUIET);
      setAccounts((list) => (list ?? []).map((a) => (a.accountId === data.accountId ? data : a)));
    } catch (err) {
      ToasterService.error(t("The place could not be saved"), apiError(err, ""));
    } finally {
      setSaving(null);
    }
  };

  const unplaced = useMemo(() => (accounts ?? []).filter((a) => !a.stream && !a.streamByItself), [accounts]);
  const suggested = useMemo(() => (accounts ?? []).filter((a) => a.suggested), [accounts]);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (accounts ?? []).filter(
      (a) =>
        (!words || `${a.accountCode} ${a.accountName}`.toLowerCase().includes(words)) &&
        (only === "all" || (only === "treated" ? !!(a.kind || a.byRole) : only === "unplaced" ? !a.stream && !a.streamByItself : !!a.suggested))
    );
  }, [accounts, search, only]);

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="space-y-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h2 className={CARD_TITLE}>{t("How the accounts are treated")}</h2>
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {t("Accounts without a treatment are ordinary: income is taxed and costs are deducted. A treatment counts for the account's whole amount; where only a part of it is concerned, leave it and add an adjustment on the return.")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${INPUT} max-w-xs`} placeholder={t("Search accounts")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("Search accounts")} />
          <select className={`${INPUT} max-w-xs pe-8`} value={only} onChange={(e) => setOnly(e.target.value as typeof only)} aria-label={t("Show")}>
            <option value="all">{t("All accounts")}</option>
            <option value="treated">{t("With a treatment")}</option>
            <option value="suggested">{t("To be checked ({n})", { n: suggested.length })}</option>
            {freeZone && <option value="unplaced">{t("Income without a place ({n})", { n: unplaced.length })}</option>}
          </select>
        </div>
        {suggested.length > 0 && <p className={NOTE}>{t("The names of {n} accounts look as if they needed a treatment. It is only a guess: confirm it, or choose Ordinary.", { n: suggested.length })}</p>}
        {freeZone && (
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("Where it belongs decides the rate in the free zone. Qualifying: sales to companies in a free zone that use what they buy themselves, and qualifying activities with anyone. Not qualifying: excluded activities and everything else. Costs are shared unless you say whose they are.")}
          </p>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr><th className={TH}>{t("Account")}</th><th className={TH}>{t("Type")}</th>{freeZone && <th className={TH}>{t("Belongs to")}</th>}<th className={TH}>{t("Treatment")}</th><th className={TH} /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {accounts === null ? (
              <tr><td className={TD} colSpan={5}>{t("Loading…")}</td></tr>
            ) : shown.length === 0 ? (
              <tr><td className={TD} colSpan={5}>{t("No accounts found")}</td></tr>
            ) : shown.map((a) => (
              <tr key={a.accountId}>
                <td className={TD}><span className="font-medium">{a.accountCode}</span> · {a.accountName}</td>
                <td className={TD}>{t(a.accountType === "INCOME" ? "Income" : "Expense")}</td>
                {freeZone && (
                  <td className={TD}>
                    <select className={`${INPUT} min-w-[16rem] pe-8 ${!a.stream && !a.streamByItself ? "border-amber-400" : ""}`} value={a.stream ?? ""} disabled={!canEdit || saving === a.accountId}
                      aria-label={`${t("Belongs to")} ${a.accountCode}`} onChange={(e) => place(a, e.target.value || null)}>
                      <option value="">{a.streamByItself ? t("Nothing chosen: shared") : t("Nothing chosen yet")}</option>
                      {(a.accountType === "INCOME" ? [...INCOME_STREAMS, ...(a.streamByItself === "SHARED" ? (["SHARED"] as const) : [])] : COST_STREAMS).map((s) => (
                        <option key={s} value={s}>{t(a.accountType === "INCOME" ? STREAM_LABELS[s] : COST_LABELS[s])}</option>
                      ))}
                    </select>
                  </td>
                )}
                <td className={TD}>
                  <select className={`${INPUT} min-w-[18rem] pe-8`} value={a.kind ?? ""} disabled={!canEdit || saving === a.accountId} aria-label={`${t("Treatment")} ${a.accountCode}`}
                    onChange={(e) => set(a, e.target.value || null)}>
                    <option value="">{a.byRole ? t("Automatic: {kind}", { kind: t(KIND_LABELS[a.byRole] ?? a.byRole) }) : t("Ordinary (nothing chosen)")}</option>
                    {ACCOUNT_KINDS[a.accountType].map((k) => <option key={k} value={k}>{t(KIND_LABELS[k])}</option>)}
                  </select>
                </td>
                <td className={`${TD} whitespace-nowrap`}>
                  {a.suggested && canEdit && (
                    <button type="button" className={SECONDARY_BUTTON} disabled={saving === a.accountId} onClick={() => set(a, a.suggested)}>
                      {t("Set: {kind}", { kind: t(KIND_LABELS[a.suggested] ?? a.suggested) })}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CorporateTaxAccounts;
