import { useCallback, useEffect, useState } from "react";
import { LifeBuoy } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { MyCustomer, SupportAccess, partnersApi, px } from "../../platform/partnersApi";
import { supportTabUrl } from "../../support/supportTab";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, groupError } from "../Invoice/consolidation/consolidation";
import { AccessTable, Rights, RightsFields } from "./partnerSupport";

type Form = Rights & { linkId: string; userId: string; reason: string };
const EMPTY: Form = { linkId: "", userId: "", reason: "", modules: [], mayChange: false, hours: 4 };

/** My customers: asking a customer to let one of the partner's people in, and who is in (7.3.1 step 2). */
export default function PartnerCustomerSupport({ customers }: { customers: MyCustomer[] }) {
  const [rows, setRows] = useState<SupportAccess[] | null>(null);
  const [people, setPeople] = useState<{ userId: string; name: string }[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => partnersApi.supportAsked().then(setRows).catch(() => setRows((before) => before ?? [])), []);
  useEffect(() => {
    load();
    partnersApi.people().then(setPeople).catch(() => setPeople([]));
  }, [load]);

  const run = async (what: () => Promise<unknown>, done: string, failed: string) => {
    setBusy(true);
    try {
      await what();
      ToasterService.success(px(done));
      setForm(null);
    } catch (err) {
      ToasterService.error(px(failed), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };
  const send = () => {
    if (!form) return;
    const wrong = !form.linkId ? "Choose the customer." : !form.userId ? "Choose who will help." : form.reason.trim().length < 5 ? "Say what the help is about."
      : form.modules.length === 0 ? "Choose at least one module." : null;
    if (wrong) {
      ToasterService.error(px(wrong));
      return;
    }
    run(() => partnersApi.askSupport({ ...form, linkId: Number(form.linkId), reason: form.reason.trim() }), "The customer was asked", "The customer could not be asked");
  };

  return (
    <section className={`${CARD} overflow-x-auto`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{px("Support access")}</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{px("Ask a customer to let one of your people in for a while. Its administrator decides, and can end it at any moment.")}</p>
        </div>
        {customers.length > 0 && <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(form ?? EMPTY)}><LifeBuoy className="h-4 w-4" /> {px("Ask to help")}</button>}
      </div>
      {form && (
        <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor="ps-customer">{px("Customer")}</label>
              <select id="ps-customer" className={INPUT} value={form.linkId} onChange={(e) => setForm({ ...form, linkId: e.target.value })}>
                <option value="">{px("Choose a company")}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="ps-person">{px("Who will help")}</label>
              <select id="ps-person" className={INPUT} value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
                <option value="">{px("Choose a person")}</option>
                {people.map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL} htmlFor="ps-reason">{px("What for (the customer reads this)")}</label>
            <input id="ps-reason" className={INPUT} maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <RightsFields id="ps" value={form} onChange={(rights) => setForm({ ...form, ...rights })} />
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setForm(null)}>{px("Close")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={send}>{px("Ask the customer")}</button>
          </div>
        </div>
      )}
      <AccessTable company rows={rows ?? []} empty={rows ? "You haven't asked for support access yet" : "Loading..."} actions={(r) => (
        <>
          {r.mine && <a className={PRIMARY_BUTTON} href={supportTabUrl(r.id)} target="_blank" rel="noopener">{px("Open")}</a>}
          {(r.status === "PENDING" || r.status === "ACTIVE") && (
            <button type="button" className={SECONDARY_BUTTON} disabled={busy}
              onClick={() => run(() => partnersApi.finishSupport(r.id), r.status === "PENDING" ? "Request withdrawn" : "Support access ended", "The support access could not be changed")}>
              {px(r.status === "PENDING" ? "Withdraw" : "End")}
            </button>
          )}
        </>
      )} />
    </section>
  );
}