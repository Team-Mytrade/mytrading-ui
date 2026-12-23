import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Ban, Plus } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { formatDate, todayIso } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { money } from "../invoiceShared";
import { AccountView, Accounts, GROUP_API, GroupStatus, INPUT, LABEL, TD, TH, groupError } from "./consolidation";
import { JournalView, tj, typed } from "./step3";

type Member = GroupStatus["members"][number];

interface Draft {
  date: string;
  kind: "CHARGE" | "SETTLEMENT";
  seller: string;
  buyer: string;
  currency: string;
  amount: string;
  description: string;
  sellerAccountId: string;
  buyerAccountId: string;
}

interface Cancelling {
  journal: JournalView;
  date: string;
  reason: string;
}

/** Which of a company's accounts fit a side: income (seller's charge), expense or asset (buyer's charge), asset (bank, a settlement). */
const fits = (a: AccountView, kind: Draft["kind"], seller: boolean) =>
  kind === "SETTLEMENT" ? a.type === "ASSET" : seller ? a.type === "INCOME" : a.type === "EXPENSE" || a.type === "ASSET";

/** Journals between two companies of the group, posted in both companies' books (FIN-3 step 3). */
const GroupJournals: React.FC<{ editable: boolean; members: Member[] }> = ({ editable, members }) => {
  const [journals, setJournals] = useState<JournalView[] | null>(null);
  const [accounts, setAccounts] = useState<AccountView[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cancelling, setCancelling] = useState<Cancelling | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => axios.get<JournalView[]>(`${GROUP_API}/journals`).then((r) => setJournals(Array.isArray(r.data) ? r.data : [])).catch((err) => {
    setJournals((before) => before ?? []);
    ToasterService.error(tj("The journals could not be loaded"), groupError(err, ""));
  }), []);

  useEffect(() => {
    load();
    if (editable) axios.get<Accounts>(`${GROUP_API}/accounts`).then((r) => setAccounts(r.data.accounts)).catch(() => setAccounts([]));
  }, [load, editable]);

  const nameOf = (tenantId: string) => members.find((m) => m.tenantId === tenantId)?.name ?? tenantId;
  const parent = members.find((m) => m.parent);
  const start = () => {
    const other = members.find((m) => !m.parent);
    setDraft({
      date: todayIso(), kind: "CHARGE", seller: parent?.tenantId ?? "", buyer: other?.tenantId ?? "", currency: parent?.currency ?? "",
      amount: "", description: "", sellerAccountId: "", buyerAccountId: "",
    });
  };
  const choices = useMemo(() => {
    if (!draft) return { seller: [], buyer: [] };
    const of = (company: string, seller: boolean) => accounts.filter((a) => a.company === company && fits(a, draft.kind, seller));
    return { seller: of(draft.seller, true), buyer: of(draft.buyer, false) };
  }, [accounts, draft]);
  const currencies = useMemo(() => [...new Set(members.map((m) => m.currency))], [members]);

  // The seller is the side that charged; on a settlement the same company is paid
  const sellerLabel = (kind: Draft["kind"]) => tj(kind === "CHARGE" ? "Charged by" : "Paid to");
  const buyerLabel = (kind: Draft["kind"]) => tj(kind === "CHARGE" ? "Charged to" : "Paid by");
  const accountLabel = (kind: Draft["kind"], seller: boolean, company: string) => tj(kind === "SETTLEMENT" ? "Bank or cash account of {company}"
    : seller ? "Income account of {company}" : "Expense or asset account of {company}", { company: nameOf(company) });

  const post = async () => {
    if (!draft) return;
    const amount = typed(draft.amount);
    const problem = !draft.seller || !draft.buyer || draft.seller === draft.buyer ? tj("Choose two different companies.")
      : !(amount > 0) ? tj("Enter an amount more than 0.")
        : !draft.sellerAccountId || !draft.buyerAccountId ? tj("Choose both accounts.")
          : !draft.description.trim() ? tj("Say what it is for.") : null;
    if (problem) {
      ToasterService.error(problem);
      return;
    }
    setBusy(true);
    try {
      await axios.post(`${GROUP_API}/journals`, {
        date: draft.date, kind: draft.kind, seller: draft.seller, buyer: draft.buyer, currency: draft.currency, amount,
        description: draft.description.trim(), sellerAccountId: Number(draft.sellerAccountId), buyerAccountId: Number(draft.buyerAccountId),
      });
      ToasterService.success(tj("Journal posted in both books"));
      setDraft(null);
      await load();
    } catch (err) {
      ToasterService.error(tj("The journal could not be posted"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!cancelling) return;
    if (!cancelling.reason.trim()) {
      ToasterService.error(tj("Say what it is for."));
      return;
    }
    setBusy(true);
    try {
      await axios.post(`${GROUP_API}/journals/${cancelling.journal.id}/cancel`, { date: cancelling.date, reason: cancelling.reason.trim() });
      ToasterService.success(tj("Journal cancelled"));
      setCancelling(null);
      await load();
    } catch (err) {
      ToasterService.error(tj("The journal could not be cancelled"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const company = (id: string, label: string, value: string, onChange: (v: string) => void) => (
    <div>
      <label className={LABEL} htmlFor={id}>{label}</label>
      <select id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
        {members.map((m) => <option key={m.tenantId} value={m.tenantId}>{m.name}</option>)}
      </select>
    </div>
  );
  const account = (id: string, label: string, value: string, list: AccountView[], onChange: (v: string) => void) => (
    <div>
      <label className={LABEL} htmlFor={id}>{label}</label>
      <select id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{tj("Choose an account")}</option>
        {list.map((a) => <option key={a.accountId} value={a.accountId}>{a.code} {a.name}</option>)}
      </select>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
        {tj("A journal between two companies of the group is posted in both companies' books at once, each at its own exchange rate: the seller's Due from group companies against its income, the buyer's expense against Due to group companies (a settlement: the money paid back). Choose under Between companies which customer and vendor each company is first; the consolidation then takes both sides out.")}
      </div>

      {draft && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h2 className={CARD_TITLE}>{tj("New journal")}</h2>
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className={LABEL} htmlFor="gj-kind">{tj("Kind")}</label>
              <select id="gj-kind" className={INPUT} value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as Draft["kind"], sellerAccountId: "", buyerAccountId: "" })}>
                <option value="CHARGE">{tj("Charges (management fee, rent, recharged costs)")}</option>
                <option value="SETTLEMENT">{tj("Pays what it owes")}</option>
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="gj-date">{tj("Date")}</label>
              <input id="gj-date" type="date" className={INPUT} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="gj-currency">{tj("Currency")}</label>
              <select id="gj-currency" className={INPUT} value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })}>
                {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="gj-amount">{tj("Amount")}</label>
              <input id="gj-amount" className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
            </div>
            {company("gj-seller", sellerLabel(draft.kind), draft.seller, (v) => setDraft({ ...draft, seller: v, sellerAccountId: "" }))}
            {account("gj-seller-account", accountLabel(draft.kind, true, draft.seller), draft.sellerAccountId, choices.seller, (v) => setDraft({ ...draft, sellerAccountId: v }))}
            {company("gj-buyer", buyerLabel(draft.kind), draft.buyer, (v) => setDraft({ ...draft, buyer: v, buyerAccountId: "" }))}
            {account("gj-buyer-account", accountLabel(draft.kind, false, draft.buyer), draft.buyerAccountId, choices.buyer, (v) => setDraft({ ...draft, buyerAccountId: v }))}
            <div className="md:col-span-4">
              <label className={LABEL} htmlFor="gj-text">{tj("Description")}</label>
              <input id="gj-text" className={INPUT} maxLength={200} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{tj("Close")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={post}>{tj("Post in both books")}</button>
          </div>
        </div>
      )}

      {cancelling && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h2 className={CARD_TITLE}>{tj("Cancel this journal?")}</h2>
          <p className="text-sm text-slate-600 dark:text-gray-300">{cancelling.journal.description} — {tj("Both companies' entries are reversed on the day you choose.")}</p>
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className={LABEL} htmlFor="gj-cancel-date">{tj("Date")}</label>
              <input id="gj-cancel-date" type="date" className={INPUT} value={cancelling.date} onChange={(e) => setCancelling({ ...cancelling, date: e.target.value })} />
            </div>
            <div className="md:col-span-3">
              <label className={LABEL} htmlFor="gj-cancel-reason">{tj("Reason")}</label>
              <input id="gj-cancel-reason" className={INPUT} maxLength={255} value={cancelling.reason} onChange={(e) => setCancelling({ ...cancelling, reason: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setCancelling(null)}>{tj("Close")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={cancel}>{tj("Cancel journal")}</button>
          </div>
        </div>
      )}

      <div className={`${CARD} overflow-x-auto`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <h2 className={CARD_TITLE}>{tj("Journals")}</h2>
          {editable && <button type="button" className={PRIMARY_BUTTON} onClick={start}><Plus className="h-4 w-4" /> {tj("New journal")}</button>}
        </div>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{tj("Date")}</th>
              <th className={TH}>{tj("Description")}</th>
              <th className={TH}>{tj("Seller")}</th>
              <th className={TH}>{tj("Buyer")}</th>
              <th className={`${TH} text-end`}>{tj("Amount")}</th>
              <th className={TH}>{tj("Entries")}</th>
              <th className={TH} aria-label={tj("Cancel journal")} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {journals === null ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">{tj("Loading...")}</td></tr>
            ) : journals.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">{tj("No journals yet")}</td></tr>
            ) : journals.map((j) => (
              <tr key={j.id} className={`align-top ${j.status === "CANCELLED" ? "opacity-60" : ""}`}>
                <td className={`${TD} whitespace-nowrap`}>{formatDate(j.date)}</td>
                <td className={TD}>
                  {j.description}
                  <span className="block text-xs text-slate-500 dark:text-gray-400">
                    {tj(j.kind === "CHARGE" ? "Charge" : j.kind === "TAX_SHARE" ? "Share of Corporate Tax, posted on the group's return" : "Settlement")}
                    {j.status === "CANCELLED" && <> · {tj("Cancelled on {date}", { date: formatDate(j.cancelledOn) })}: {j.cancelReason}</>}
                  </span>
                </td>
                <td className={TD}>{j.sellerName ?? j.seller}<span className="block text-xs text-slate-500 dark:text-gray-400">{j.sellerAccount}</span></td>
                <td className={TD}>{j.buyerName ?? j.buyer}<span className="block text-xs text-slate-500 dark:text-gray-400">{j.buyerAccount}</span></td>
                <td className={`${TD} whitespace-nowrap text-end`}><bdi dir="ltr">{money(j.amount, j.currency)}</bdi></td>
                <td className={`${TD} whitespace-nowrap text-xs`} dir="ltr">{j.sellerEntry}<span className="block">{j.buyerEntry}</span></td>
                <td className={`${TD} text-end`}>
                  {editable && j.status === "POSTED" && j.kind !== "TAX_SHARE" && (
                    <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tj("Cancel journal")} aria-label={tj("Cancel journal")}
                      onClick={() => setCancelling({ journal: j, date: todayIso() < j.date ? j.date : todayIso(), reason: "" })}>
                      <Ban className="h-4 w-4" />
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

export default GroupJournals;
