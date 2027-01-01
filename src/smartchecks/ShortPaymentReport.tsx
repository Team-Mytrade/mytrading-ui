import { Fragment, useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { canAccessPath } from "../access/access";
import { formatDate, formatMoney } from "../company/format";
import { AuthContext } from "../context/AuthContext";
import { FoldBox, Name, NOTE } from "./FoldBox";
import { st } from "./smartCheckWords";

/** Collections → Short payments by reason: the reasons confirmed in the last 12 months and what became of the money (ar.short-payment-reasons). */

interface Money { amount: number; paid: number; credited: number; writtenOff: number; open: number }
interface Line { invoiceId: number; invoiceNumber: string; customerName: string | null; on: string; currency: string; amount: number; open: number; note: string | null }
interface ReasonRow { reason: string; count: number; recent: number; money: Money; lines: Line[] }
interface CustomerRow { customerId: number; customerName: string | null; count: number; money: Money; mostly: string; mostlyCount: number; lines: Line[] }
interface View { on: boolean; from: string | null; currency: string | null; count: number; money: Money; reasons: ReasonRow[]; customers: CustomerRow[]; missingRates: string[] }

const TH = "px-1.5 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-1.5 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const LINK = "text-start font-medium text-cyan-700 underline dark:text-cyan-400";
const PARTS: [keyof Money, string][] = [["amount", "Paid short"], ["paid", "Paid since"], ["credited", "Credited"], ["writtenOff", "Written off"], ["open", "Still open"]];

/** refresh, saved: read again when either changes. */
export default function ShortPaymentReport({ refresh, saved, names }: { refresh: unknown; saved: number; names: Record<string, string> }) {
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { access } = useContext(AuthContext);
  const canOpen = canAccessPath(access, "/invoices");

  useEffect(() => {
    let current = true;
    axios.get<View>("/v1/api/invoice/collections/short-payments/report").then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [refresh, saved]);

  if (!view?.on || view.count === 0) return null;
  const money = (v: number) => formatMoney(v, view.currency ?? undefined);
  const name = (reason: string) => st(names[reason] ?? reason);
  const top = view.reasons[0];
  const toggle = (id: string) => setOpen(open === id ? null : id);

  const lines = (id: string, list: Line[], total: number) => open === id && (
    <ul className="mt-1 max-w-[70vw] space-y-1 border-s-2 sm:max-w-none border-slate-200 ps-3 dark:border-gray-700" data-short-lines>
      {list.map((l) => (
        <li key={l.invoiceId} className="break-words text-xs text-slate-600 dark:text-gray-300">
          {canOpen ? <Link to={`/invoices?invoiceId=${l.invoiceId}`} className={LINK}><bdi>{l.invoiceNumber}</bdi></Link> : <bdi>{l.invoiceNumber}</bdi>}
          {" · "}<bdi>{l.customerName ?? ""}</bdi>{" · "}{formatDate(l.on)}{" · "}{formatMoney(l.amount, l.currency)}
          {" · "}{l.open > 0 ? st("{m} still open", { m: formatMoney(l.open, l.currency) }) : st("settled")}
          {l.note && <> · <bdi>{l.note}</bdi></>}
        </li>
      ))}
      {total > list.length && <li className={NOTE}>{st("The latest {n} of {t}.", { n: list.length, t: total })}</li>}
    </ul>
  );

  return (
    <FoldBox name="short-payment-report" title={st("Short payments by reason")}
      summary={st("{n} in 12 months, {m} short, {o} still open. Most: {r}", { n: view.count, m: money(view.money.amount), o: money(view.money.open), r: name(top.reason) })}>
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr>
              <th className={TH}>{st("Why")}</th>
              <th className={`${TH} text-end`}>{st("Invoices")}</th>
              <th className={`${TH} text-end`}>{st("Last 90 days")}</th>
              {PARTS.map(([k, label]) => <th key={k} className={`${TH} text-end`}>{st(label)}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.reasons.map((r) => (
              <Fragment key={r.reason}>
              <tr data-short-reason={r.reason}>
                <td className={`${TD} min-w-36`}>
                  <button type="button" className={LINK} aria-expanded={open === r.reason} onClick={() => toggle(r.reason)}>{name(r.reason)}</button>
                </td>
                <td className={`${TD} text-end`}>{r.count}</td>
                <td className={`${TD} text-end`}>{r.recent || "—"}</td>
                {PARTS.map(([k]) => <td key={k} className={`${TD} whitespace-nowrap text-end`}>{r.money[k] ? money(r.money[k]) : "—"}</td>)}
              </tr>
              {open === r.reason && <tr><td colSpan={3 + PARTS.length} className={TD}>{lines(r.reason, r.lines, r.count)}</td></tr>}
              </Fragment>
            ))}
            <tr className="font-semibold" data-short-total>
              <td className={TD}>{st("Total")}</td>
              <td className={`${TD} text-end`}>{view.count}</td>
              <td className={`${TD} text-end`}>{view.reasons.reduce((n, r) => n + r.recent, 0) || "—"}</td>
              {PARTS.map(([k]) => <td key={k} className={`${TD} whitespace-nowrap text-end`}>{view.money[k] ? money(view.money[k]) : "—"}</td>)}
            </tr>
          </tbody>
        </table>
      </div>

      {view.customers.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-semibold text-slate-700 dark:text-gray-200">{st("Customers who paid short more than once")}</h3>
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
            {view.customers.map((c) => {
              const id = `c-${c.customerId}`;
              return (
                <li key={id} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300" data-short-customer={c.customerId}>
                  <Name>{c.customerName ?? `#${c.customerId}`}</Name>{" · "}
                  <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}>{st("{n} invoices, {m}", { n: c.count, m: money(c.money.amount) })}</button>
                  {" · "}{st("mostly {r} ({k} of {n})", { r: name(c.mostly), k: c.mostlyCount, n: c.count })}
                  {lines(id, c.lines, c.count)}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className={`${NOTE} mt-3 space-y-1`}>
        {view.missingRates.length > 0 && <p>{st("No exchange rate for {c}, so those values are left out.", { c: view.missingRates.join(", ") })}</p>}
        <p>{st("Only invoices whose reason a person confirmed since {d}, by the latest reason, with the amount open on that day at the invoice's own exchange rate. Paid since includes credit the customer used. It changes nothing.", { d: formatDate(view.from) })}</p>
      </div>
    </FoldBox>
  );
}
