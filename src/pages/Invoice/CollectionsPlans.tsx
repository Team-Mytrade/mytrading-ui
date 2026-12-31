import React, { Fragment, useMemo, useState } from "react";
import axios from "axios";
import { Plus, Trash2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, formatDateTime, formatMoney } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, apiError } from "./invoiceShared";
import { Plan, Row, tc } from "./collectionsShared";
import { askText } from "../../Services/dialogs";

const API = `${INVOICE_API}/collections/plans`;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 align-top text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
// Days after its day an unpaid instalment breaks the plan (PaymentReminderService.PROMISE_GRACE_DAYS)
const GRACE_DAYS = 3;

const STATUS: Record<Plan["status"], string> = { ACTIVE: "Running", COMPLETED: "Completed", BROKEN: "Broken", CANCELLED: "Cancelled" };
const STATUS_TONE: Record<Plan["status"], string> = {
  ACTIVE: "text-cyan-700 dark:text-cyan-400",
  COMPLETED: "text-emerald-700 dark:text-emerald-400",
  BROKEN: "text-rose-600 dark:text-rose-400",
  CANCELLED: "text-slate-500 dark:text-gray-400",
};
const STATE: Record<string, string> = { PAID: "Paid", PART: "Part paid", DUE: "Due", MISSED: "Missed" };

interface Line { dueDate: string; amount: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};
const cents = (n: number) => Math.round(n * 100);

/** Equal instalments (in cents); the last takes what is left over. */
const spread = (total: number, count: number, first: string, every: number): Line[] => {
  const all = cents(total);
  const each = Math.floor(all / count);
  return Array.from({ length: count }, (_, i) => ({
    dueDate: addDays(first, i * every),
    amount: ((i === count - 1 ? all - each * (count - 1) : each) / 100).toFixed(2),
  }));
};

/** LEAD-2 step 2: agree a payment plan for one customer's overdue invoices (INVOICE:APPROVE). */
export const PlanForm: React.FC<{ row: Row; today: string; onClose: () => void; onSaved: () => void }> = ({ row, today, onClose, onSaved }) => {
  const [chosen, setChosen] = useState<number[]>(row.overdue.map((o) => o.invoiceId));
  const [count, setCount] = useState(3);
  const [first, setFirst] = useState(addDays(today, 7));
  const [every, setEvery] = useState(30);
  const picked = row.overdue.filter((o) => chosen.includes(o.invoiceId));
  const currencies = Array.from(new Set(picked.map((o) => o.currency)));
  const currency = currencies[0] ?? "";
  const total = picked.reduce((s, o) => s + Number(o.balance), 0);
  const [lines, setLines] = useState<Line[]>(() => spread(row.overdue.reduce((s, o) => s + Number(o.balance), 0), 3, addDays(today, 7), 30));
  const [note, setNote] = useState("");
  const [send, setSend] = useState(true);
  const [busy, setBusy] = useState(false);
  const sum = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const adds = cents(sum) === cents(total);

  const toggle = (id: number) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const respread = () => count >= 1 && count <= 24 && first && every >= 1 && setLines(spread(total, count, first, every));
  const change = (i: number, part: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...part } : l)));

  const save = async () => {
    if (currencies.length !== 1) {
      ToasterService.error(tc("Choose invoices of one currency."));
      return;
    }
    if (!adds) {
      ToasterService.error(tc("The instalments must add up to what the invoices owe."));
      return;
    }
    setBusy(true);
    try {
      await axios.post(API, {
        customerId: row.customerId,
        invoiceIds: chosen,
        instalments: lines.map((l) => ({ dueDate: l.dueDate, amount: Number(l.amount) })),
        note: note.trim() || null,
        send,
      });
      ToasterService.success(tc("Payment plan agreed"));
      onSaved();
    } catch (err) {
      ToasterService.error(tc("The payment plan could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <h2 className={CARD_TITLE}>{tc("Agree a payment plan")}: {row.customerName}</h2>
      <div>
        <p className={LABEL}>{tc("Invoices")}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {row.overdue.map((o) => (
            <label key={o.invoiceId} className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={chosen.includes(o.invoiceId)} onChange={() => toggle(o.invoiceId)} />
              <bdi dir="ltr">{o.invoiceNumber}</bdi> · <bdi dir="ltr">{formatMoney(o.balance, o.currency || undefined)}</bdi> · {formatDate(o.dueDate)}
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-28">
          <label className={LABEL} htmlFor="pp-count">{tc("Instalments")}</label>
          <input id="pp-count" type="number" min={1} max={24} className={INPUT} value={count} onChange={(e) => setCount(Number(e.target.value))} />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-first">{tc("First on")}</label>
          <input id="pp-first" type="date" min={today} className={INPUT} value={first} onChange={(e) => setFirst(e.target.value)} />
        </div>
        <div className="w-28">
          <label className={LABEL} htmlFor="pp-every">{tc("Every (days)")}</label>
          <input id="pp-every" type="number" min={1} max={365} className={INPUT} value={every} onChange={(e) => setEvery(Number(e.target.value))} />
        </div>
        <button type="button" className={SECONDARY_BUTTON} onClick={respread}>{tc("Spread evenly")}</button>
      </div>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]">
          <tr>
            <th className={TH}>#</th>
            <th className={TH}>{tc("Due on")}</th>
            <th className={`${TH} text-end`}>{tc("Amount")}</th>
            <th className={TH} aria-label={tc("Remove")} />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {lines.map((l, i) => (
            <tr key={i}>
              <td className={TD}>{i + 1}</td>
              <td className={TD}>
                <input type="date" min={today} aria-label={tc("Due on")} className={`${INPUT} py-1`} value={l.dueDate} onChange={(e) => change(i, { dueDate: e.target.value })} />
              </td>
              <td className={TD}>
                <input dir="ltr" inputMode="decimal" aria-label={tc("Amount")} className={`${INPUT} py-1 text-end`} value={l.amount} onChange={(e) => change(i, { amount: e.target.value })} />
              </td>
              <td className={`${TD} text-end`}>
                {lines.length > 1 && (
                  <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tc("Remove")} aria-label={tc("Remove")} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={SECONDARY_BUTTON} disabled={lines.length >= 24}
          onClick={() => setLines((ls) => [...ls, { dueDate: ls.length ? addDays(ls[ls.length - 1].dueDate, every || 30) : first, amount: "" }])}>
          <Plus className="h-4 w-4" /> {tc("Add an instalment")}
        </button>
        <span className={`text-sm ${adds ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
          {tc("Instalments: {sum} of {total}", { sum: formatMoney(sum, currency || undefined), total: formatMoney(total, currency || undefined) })}
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor="pp-note">{tc("Note")}</label>
          <input id="pp-note" className={INPUT} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <label className="inline-flex items-center gap-2 self-end text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> {tc("Send the plan to the customer")}
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{tc("Close")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || chosen.length === 0} onClick={save}>{tc("Agree the plan")}</button>
      </div>
    </div>
  );
};

/** The company's payment plans, newest first; send (INVOICE:UPDATE) or cancel (INVOICE:APPROVE) a running one. */
export const PlansCard: React.FC<{ plans: Plan[]; canWork: boolean; canSetUp: boolean; onChanged: () => void }> = ({ plans, canWork, canSetUp, onChanged }) => {
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => plans.slice(0, 50), [plans]);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      ToasterService.success(done);
      onChanged();
    } catch (err) {
      ToasterService.error(tc("The payment plan could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  const cancel = async (p: Plan) => {
    const reason = (await askText(tc("Why is it cancelled?")))?.trim();
    if (reason) run(() => axios.post(`${API}/${p.id}/cancel`, { reason }), tc("Plan cancelled"));
  };

  return (
    <div className={`${CARD} overflow-x-auto`}>
      <div className="border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h2 className={CARD_TITLE}>{tc("Payment plans")}</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
          {tc("While a plan runs, its invoices get one reminder a few days before each instalment and one the day after if it is unpaid, with pay-online links for that instalment; other reminders stop. An instalment unpaid {days} days after its day breaks the plan. Agreeing or cancelling a plan needs the right to approve invoices.", { days: GRACE_DAYS })}
        </p>
      </div>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]">
          <tr>
            <th className={TH}>{tc("Customer")}</th>
            <th className={`${TH} text-end`}>{tc("Total")}</th>
            <th className={`${TH} text-end`}>{tc("Paid")}</th>
            <th className={TH}>{tc("Next instalment")}</th>
            <th className={TH}>{tc("Status")}</th>
            <th className={TH} aria-label={tc("Send")} />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {shown.length === 0 ? (
            <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-slate-400">{tc("No payment plans yet.")}</td></tr>
          ) : shown.map((p) => (
            <Fragment key={p.id}>
              <tr>
                <td className={TD}>
                  <button type="button" className="text-start text-cyan-700 underline dark:text-cyan-400" onClick={() => setOpen(open === p.id ? null : p.id)}>
                    {p.customerName}
                  </button>
                  <span className="block text-xs text-slate-500 dark:text-gray-400">{formatDate(p.startedOn)}{p.madeBy ? ` · ${p.madeBy}` : ""}</span>
                </td>
                <td className={`${TD} whitespace-nowrap text-end`}><bdi dir="ltr">{formatMoney(p.total, p.currency || undefined)}</bdi></td>
                <td className={`${TD} whitespace-nowrap text-end`}><bdi dir="ltr">{formatMoney(p.paid, p.currency || undefined)}</bdi></td>
                <td className={`${TD} whitespace-nowrap`}>
                  {p.next ? <>{formatDate(p.next.dueDate)} · <bdi dir="ltr">{formatMoney(Number(p.next.amount) - Number(p.next.paid), p.currency || undefined)}</bdi></> : "—"}
                </td>
                <td className={`${CELL} ${STATUS_TONE[p.status]}`}>
                  {tc(STATUS[p.status])}
                  {p.endReason && <span className="block text-xs">{p.endReason}</span>}
                  <span className="block text-xs text-slate-500 dark:text-gray-400">
                    {p.sentAt ? tc("Sent to the customer {how}", { how: `${tc(p.sentBy === "TEXT" ? "By WhatsApp / SMS" : "By email")} · ${formatDateTime(p.sentAt)}` })
                      : p.sendFailure ?? tc("Not sent to the customer")}
                  </span>
                </td>
                <td className={`${TD} whitespace-nowrap text-end`}>
                  {p.status === "ACTIVE" && canWork && (
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => run(() => axios.post(`${API}/${p.id}/send`), tc("Plan sent"))}>
                      {tc("Send to the customer")}
                    </button>
                  )}
                  {p.status === "ACTIVE" && canSetUp && (
                    <button type="button" className={`${SECONDARY_BUTTON} ms-1`} disabled={busy} onClick={() => cancel(p)}>{tc("Cancel the plan")}</button>
                  )}
                </td>
              </tr>
              {open === p.id && (
                <tr className="bg-slate-50 dark:bg-[#222222]">
                  <td colSpan={6} className="px-4 py-3 text-sm text-slate-700 dark:text-gray-200">
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {tc("Invoices")}: {p.invoices.map((i) => i.invoiceNumber).join(", ")}{p.note ? ` · ${p.note}` : ""}
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {p.instalments.map((i) => (
                        <li key={i.no}>
                          {tc("Instalment {n}", { n: i.no })}: {formatDate(i.dueDate)} · <bdi dir="ltr">{formatMoney(i.amount, p.currency || undefined)}</bdi> ·{" "}
                          <span className={i.state === "MISSED" ? "text-rose-600 dark:text-rose-400" : i.state === "PAID" ? "text-emerald-700 dark:text-emerald-400" : ""}>{tc(STATE[i.state])}</span>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
};
