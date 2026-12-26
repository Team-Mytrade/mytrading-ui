import { useEffect, useState } from "react";
import axios from "axios";
import { Phone } from "lucide-react";
import { companyCurrency, formatDate, formatMoney } from "../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { ToasterService } from "../Services/ToasterService";
import { st } from "./smartCheckWords";

/**
 * Collections → who to call first: customers with overdue money in the order to call them, with the reasons, the
 * phone, the best time and a way to log the call. Shows nothing while the check is off.
 */

interface Reason { code: string; value: number | null; usual: number | null; text: string | null; on: string | null }
interface Call {
  customerId: number; customerName: string | null; phone: string | null; owed: string; amount: number; daysLate: number;
  reasons: Reason[]; bestTime: { fromHour: number; toHour: number; calls: number; of: number } | null; lastCall: string | null;
}
interface View { on: boolean; today: string; callsRead: boolean; calls: Call[]; promised: number; onPlan: number; calledToday: number }
interface Draft { customerId: number; note: string; amount: string; date: string }

const FIRST = 8;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

const reasonText = (r: Reason): string | null => {
  switch (r.code) {
    case "PROMISE_BROKEN":
      return r.value != null ? st("Promised {amount} by {date} and didn't pay it all.", { amount: formatMoney(r.value, companyCurrency()), date: formatDate(r.on) })
        : st("Promised to pay by {date} and didn't.", { date: formatDate(r.on) });
    case "PLAN_BROKEN": return st("Didn't keep the payment plan.");
    case "BIG_SHARE": return st("{value}% of everything that is overdue.", { value: r.value ?? 0 });
    case "PAYS_BADLY": return st("Pays badly (credit grade {text}).", { text: r.text ?? "" });
    case "REMINDERS_DONE": return st("Every reminder has gone.");
    case "NO_REMINDER": return st("No reminder can be sent: no email, or no phone for texts.");
    case "VERY_LATE": return st("More than {value} days late.", { value: r.value ?? 0 });
    case "LATER_THAN_USUAL":
      return r.usual ? st("Later than usual: normally pays {usual} days late.", { usual: r.usual }) : st("Later than usual: normally pays on time.");
    case "WITHIN_USUAL": return st("Can wait: normally pays {usual} days late.", { usual: r.usual ?? 0 });
    case "JUST_CALLED": return st("Can wait: called on {date}.", { date: formatDate(r.on) });
    default: return null;
  }
};

const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** refresh: read again whenever it changes (the page's own data was read again). */
export default function CallList({ refresh, canLog, onLogged }: { refresh: unknown; canLog: boolean; onLogged: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    axios.get<View>("/v1/api/invoice/collections/call-list").then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [refresh]);

  if (!view?.on) return null;

  const save = async () => {
    if (!draft) return;
    const amount = Number(draft.amount);
    const promise = Boolean(draft.amount.trim() || draft.date);
    if (promise && (!Number.isFinite(amount) || amount <= 0 || !draft.date)) {
      ToasterService.error(st("For a promise, enter both the amount and the day."));
      return;
    }
    setBusy(true);
    try {
      await axios.post("/v1/api/crm/communications", {
        type: "CALL", subject: st(promise ? "Promise to pay" : "Payment call"), notes: draft.note.trim() || null,
        ...(promise ? { promisedAmount: amount, promisedDate: draft.date } : {}),
      }, { params: { customerId: draft.customerId } });
      ToasterService.success(st("Call logged"));
      setDraft(null);
      onLogged();
    } catch (err) {
      const said = axios.isAxiosError(err) ? err.response?.data?.error ?? err.response?.data?.message : null;
      ToasterService.error(st("The call could not be logged"), typeof said === "string" ? said : "");
    } finally {
      setBusy(false);
    }
  };

  const left = [
    view.promised > 0 && st("Promise still running: {n}", { n: view.promised }),
    view.onPlan > 0 && st("On a payment plan: {n}", { n: view.onPlan }),
    view.calledToday > 0 && st("Called today already: {n}", { n: view.calledToday }),
  ].filter(Boolean);
  const shown = all ? view.calls : view.calls.slice(0, FIRST);

  return (
    <section className={`${CARD} p-4`} data-smart-check="call-list" aria-label={st("Who to call first")}>
      <h2 className={CARD_TITLE}>{st("Who to call first")}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {st("Ordered by fixed rules from the amount overdue, broken promises, the credit grade, how late it is against the customer's habit, and calls already made.")}
      </p>
      {!view.callsRead && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300" role="alert">{st("CRM couldn't be read right now, so calls already made and the best time to call are missing.")}</p>
      )}
      {view.calls.length === 0 ? (
        <p className="py-4 text-sm text-slate-500 dark:text-gray-400">{st("Nobody to call right now.")}</p>
      ) : (
        <ol className="mt-3 divide-y divide-slate-100 dark:divide-gray-800">
          {shown.map((c, i) => {
            const reasons = c.reasons.map(reasonText).filter(Boolean);
            return (
              <li key={c.customerId} className="py-3">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-50 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300">{i + 1}</span>
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="text-sm font-semibold text-slate-800 dark:text-white">{c.customerName}</p>
                    {reasons.length > 0 && <p className="text-xs text-slate-600 dark:text-gray-300">{reasons.join(" ")}</p>}
                    {c.bestTime && (
                      <p className="text-xs text-slate-500 dark:text-gray-400">
                        {st("Best time to call:")} <bdi dir="ltr">{hour(c.bestTime.fromHour)}–{hour(c.bestTime.toHour)}</bdi>{" "}
                        {st("({calls} of {of} logged calls)", { calls: c.bestTime.calls, of: c.bestTime.of })}
                      </p>
                    )}
                  </div>
                  <div className="text-end text-sm text-slate-700 dark:text-gray-200">
                    <bdi dir="ltr" className="font-semibold">{c.owed}</bdi>
                    <span className="block text-xs text-slate-500 dark:text-gray-400">{st("Days late: {n}", { n: c.daysLate })}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {c.phone ? (
                      <a className={SECONDARY_BUTTON} href={`tel:${c.phone.replace(/[^+\d]/g, "")}`} aria-label={`${st("Call")} ${c.customerName ?? ""}`}>
                        <Phone className="h-4 w-4" aria-hidden="true" /> <bdi dir="ltr">{c.phone}</bdi>
                      </a>
                    ) : <span className="text-xs text-amber-700 dark:text-amber-300">{st("No phone on the invoices")}</span>}
                    {canLog && draft?.customerId !== c.customerId && (
                      <button type="button" className={SECONDARY_BUTTON} disabled={busy}
                        onClick={() => setDraft({ customerId: c.customerId, note: "", amount: "", date: "" })}>{st("Log the call")}</button>
                    )}
                  </div>
                </div>
                {draft?.customerId === c.customerId && (
                  <div className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3 dark:bg-[#222222] md:grid-cols-4">
                    <div className="md:col-span-2">
                      <label className={LABEL} htmlFor="cl-note">{st("What was said")}</label>
                      <input id="cl-note" className={INPUT} maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="cl-amount">{st("Promised amount (optional)")}</label>
                      <input id="cl-amount" className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="cl-date">{st("Promised by (optional)")}</label>
                      <input id="cl-date" type="date" className={INPUT} min={view.today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
                    </div>
                    <div className="flex justify-end gap-2 md:col-span-4">
                      <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{st("Cancel")}</button>
                      <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{st("Save the call")}</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {view.calls.length > FIRST && (
        <button type="button" className="text-xs text-cyan-700 underline dark:text-cyan-400" onClick={() => setAll(!all)}>
          {all ? st("Show fewer") : st("Show all {n}", { n: view.calls.length })}
        </button>
      )}
      {left.length > 0 && <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">{st("Left out:")} {left.join(" · ")}</p>}
    </section>
  );
}
