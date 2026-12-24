import { useCallback, useEffect, useRef, useState } from "react";
import { ToasterService } from "../../Services/ToasterService";
import { todayIso } from "../../company/format";
import { CommissionStatement, Partner, partnersApi, px } from "../../platform/partnersApi";
import { StatementView, totalsText } from "../company/partnerStatement";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, groupError } from "../Invoice/consolidation/consolidation";

const lastMonth = (): string => {
  const [year, month] = todayIso().split("-").map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
};

/** A partner's commission of a month, for the platform: tick what was paid for, approve, and note the payment (7.3.1 step 2). */
export default function PartnerCommission({ partner, onClose }: { partner: Partner; onClose: () => void }) {
  const [month, setMonth] = useState(lastMonth);
  const [statement, setStatement] = useState<CommissionStatement | null>(null);
  const [paying, setPaying] = useState<{ paidOn: string; reference: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const wanted = useRef("");

  const load = useCallback(async () => {
    if (!month) return;
    wanted.current = month;
    setStatement(null);
    try {
      const found = await partnersApi.statement(partner.id, month);
      if (wanted.current === month) setStatement(found);
    } catch (err) {
      ToasterService.error(px("The commission could not be loaded"), groupError(err, ""));
    }
  }, [partner.id, month]);
  useEffect(() => { setPaying(null); load(); }, [load, partner.commissionFirstYear, partner.commissionRenewal]);

  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      ToasterService.success(px(done));
      setPaying(null);
    } catch (err) {
      ToasterService.error(px("The commission could not be changed"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };
  // Totals follow the ticks
  const choose = (periodId: number, include: boolean) => setStatement((s) => {
    if (!s) return s;
    const lines = s.lines.map((l) => (l.periodId === periodId ? { ...l, include } : l));
    const sums = new Map<string, number>();
    lines.filter((l) => l.include && l.amount != null).forEach((l) => sums.set(l.currency ?? "", (sums.get(l.currency ?? "") ?? 0) + Number(l.amount)));
    return { ...s, lines, totals: [...sums].sort().map(([currency, amount]) => ({ currency, amount })) };
  });
  const agreed = partner.commissionFirstYear != null;
  const s = statement;

  return (
    <div className="border-b border-slate-100 dark:border-gray-800">
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-3">
        <div>
          <label className={LABEL} htmlFor="cm-month">{px("Commission of")}</label>
          <input id="cm-month" type="month" className={INPUT} value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{px("Close")}</button>
      </div>
      <p className="px-4 pt-2 text-xs text-slate-500 dark:text-gray-400">
        {px(agreed ? "Every paid period that started is listed, with earlier ones not settled yet. A period that started isn't proof that it was paid: untick what wasn't."
          : "No commission is agreed with this partner. Enter the two percents with Edit.")}
      </p>
      {!s ? <p className="p-6 text-center text-sm text-slate-400">{px("Loading...")}</p> : (
        <StatementView statement={s} modules={[]} onChoice={s.status === "DRAFT" && agreed ? choose : undefined} />
      )}
      {s && (
        <div className="flex flex-wrap items-end justify-end gap-2 p-4">
          {s.status === "DRAFT" && s.ready && s.lines.length > 0 && (
            <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => run(() => partnersApi.approveStatement(partner.id, s.month,
              s.lines.map((l) => ({ periodId: l.periodId, include: l.include }))), "Commission approved")}>
              {px("Approve {total}", { total: totalsText(s) })}
            </button>
          )}
          {s.status === "DRAFT" && agreed && !s.ready && <span className="text-xs text-slate-500">{px("A month can be approved once it is over.")}</span>}
          {s.status === "APPROVED" && !paying && (
            <>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => run(() => partnersApi.reopenStatement(s.id as number), "Approval taken back")}>{px("Take the approval back")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => setPaying({ paidOn: todayIso(), reference: "" })}>{px("Note the payment")}</button>
            </>
          )}
          {paying && s.status === "APPROVED" && (
            <>
              <div><label className={LABEL} htmlFor="cm-paid">{px("Paid on")}</label><input id="cm-paid" type="date" className={INPUT} value={paying.paidOn} onChange={(e) => setPaying({ ...paying, paidOn: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="cm-ref">{px("Reference")}</label><input id="cm-ref" className={INPUT} maxLength={100} value={paying.reference} onChange={(e) => setPaying({ ...paying, reference: e.target.value })} /></div>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setPaying(null)}>{px("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy || !paying.paidOn} onClick={() => run(() => partnersApi.statementPaid(s.id as number, paying.paidOn, paying.reference.trim()), "Payment noted")}>{px("Save")}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}