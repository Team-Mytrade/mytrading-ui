import { useCallback, useContext, useEffect, useState } from "react";
import { AuthContext } from "../../context/AuthContext";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, groupError } from "../Invoice/consolidation/consolidation";
import { ACCESS_MODULES, Mine, SupportAccess, partnersApi, px } from "../../platform/partnersApi";
import { AccessTable, Rights, RightsFields } from "./partnerSupport";

/** Company Settings: the MyTrade partner that looks after this company, what it sees, and whom of its people to let in (7.3.1). Hidden without one. */
export default function YourPartner() {
  const { access } = useContext(AuthContext);
  const [partner, setPartner] = useState<Mine["partner"]>(null);
  const [rows, setRows] = useState<SupportAccess[]>([]);
  const [answering, setAnswering] = useState<(Rights & { row: SupportAccess; answer: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => partnersApi.supportHere().then(setRows).catch(() => setRows((before) => before)), []);
  useEffect(() => {
    partnersApi.mine().then((m) => setPartner(m?.partner ?? null)).catch(() => setPartner(null));
    load();
  }, [load]);
  // Who was let in stays readable after the partner has left
  if (!partner && rows.length === 0) return null;

  const own = access.superAdmin ? ACCESS_MODULES : ACCESS_MODULES.filter((m) => access.tenantModules.includes(m));
  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      ToasterService.success(done);
      setAnswering(null);
    } catch (err) {
      ToasterService.error(px("The support access could not be changed"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };
  const allow = () => {
    if (!answering) return;
    const { row, modules, mayChange, hours } = answering;
    if (modules.length === 0) {
      ToasterService.error(px("Choose at least one module."));
      return;
    }
    run(() => partnersApi.allowSupport(row.id, { modules, mayChange, hours }), px("{name} is let in", { name: row.personName }));
  };

  return (
    <section className={CARD}>
      {partner && (
        <div className="p-4">
          <h3 className={`${CARD_TITLE} mb-2`}>{px("Your partner")}</h3>
          <p className="text-sm text-slate-800 dark:text-gray-100">{px("{name} has been your MyTrade partner since {date}.", { name: partner.name, date: formatDate(partner.since) })}</p>
          {(partner.contactName || partner.contactEmail || partner.contactPhone) && (
            <p className="mt-1 text-xs text-slate-600 dark:text-gray-300">
              {partner.contactName && <span className="me-2">{partner.contactName}</span>}
              {partner.contactEmail && <a className="me-2 text-cyan-700 hover:underline dark:text-cyan-300" href={`mailto:${partner.contactEmail}`}><bdi dir="ltr">{partner.contactEmail}</bdi></a>}
              {partner.contactPhone && <a className="text-cyan-700 hover:underline dark:text-cyan-300" href={`tel:${partner.contactPhone}`}><bdi dir="ltr">{partner.contactPhone}</bdi></a>}
            </p>
          )}
          <p className="mt-2 text-[11px] text-slate-500 dark:text-gray-400">{px("Your partner sees your plan, its renewal, whether the account is active and how many users you have. It sees your data only while you let one of its people in, below.")}</p>
        </div>
      )}
      <div className="overflow-x-auto border-t border-slate-100 dark:border-gray-800">
        <div className="px-4 py-3">
          <h3 className={CARD_TITLE}>{px("Support access")}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{px("People of your partner who asked to come in and help. Nobody gets in before you allow it. After End they are out within 5 minutes. What they do is in your audit log under their name and the partner's.")}</p>
        </div>
        {answering && (
          <div className="space-y-3 border-y border-slate-100 p-4 dark:border-gray-800">
            <h4 className={CARD_TITLE}>{px("Let {name} in?", { name: `${answering.row.personName} (${answering.row.partnerName})` })}</h4>
            <p className="text-sm text-slate-700 dark:text-gray-200">{answering.row.reason}</p>
            <RightsFields id="yp" modules={own} value={answering} onChange={(rights) => setAnswering({ ...answering, ...rights })} />
            <div>
              <label className={LABEL} htmlFor="yp-answer">{px("Reason, if you refuse")}</label>
              <input id="yp-answer" className={INPUT} maxLength={500} value={answering.answer} onChange={(e) => setAnswering({ ...answering, answer: e.target.value })} />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setAnswering(null)}>{px("Close")}</button>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => run(() => partnersApi.refuseSupport(answering.row.id, answering.answer.trim()), px("Request refused"))}>{px("Refuse")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={allow}>{px("Allow")}</button>
            </div>
          </div>
        )}
        <AccessTable rows={rows} empty="Nobody has asked" actions={(r) => (
          <>
            {r.status === "PENDING" && <button type="button" className={PRIMARY_BUTTON} disabled={busy}
              onClick={() => setAnswering({ row: r, modules: r.modules.filter((m) => own.includes(m)), mayChange: r.mayChange, hours: r.hours, answer: "" })}>{px("Answer the request")}</button>}
            {r.status === "ACTIVE" && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => run(() => partnersApi.endSupport(r.id), px("Support access ended"))}>{px("End")}</button>}
          </>
        )} />
      </div>
    </section>
  );
}