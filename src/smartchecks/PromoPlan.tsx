import { useEffect, useState } from "react";
import axios from "axios";
import { companyCurrency, formatDate, formatMoney, formatNumber } from "../company/format";
import { FoldBox, NOTE, WARN } from "./FoldBox";
import { st } from "./smartCheckWords";

/**
 * Price lists → Trade schemes → the scheme form: what the scheme on the form is likely to do, per product and sales channel,
 * from the last 8 weeks and what past schemes really did (smart check edition.promo-plan; sales PromoPlanService). Saves nothing.
 */

type Basis = "PRODUCT" | "CATEGORY" | "KIND" | "NONE";
interface Row {
  productId: number; channel: string | null; unitsBefore: number; perDay: number; liftPercent: number | null; basis: Basis; ownChannel: boolean;
  schemesKnown: number; expectedUnits: number; extraUnits: number; price: number | null; extraValue: number | null;
}
interface Result {
  status: "READY" | "NO_PRODUCTS" | "TOO_MANY_PRODUCTS"; from: string; to: string; days: number; daysAssumed: boolean; baseFrom: string; baseTo: string;
  currencyCode: string | null; rows: Row[]; expectedUnits: number; extraUnits: number; extraValue: number | null; freeUnits: number | null;
  givenLow: number | null; givenHigh: number | null; netLow: number | null; netHigh: number | null; pastSchemes: number; overlaps: string[];
}
interface View { on: boolean; categoriesUnavailable: boolean; result: Result | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 text-xs text-slate-700 dark:text-gray-200";
const NUM = `${TD} text-end tabular-nums`;
const BASIS: Record<Basis, string> = {
  PRODUCT: "this product's past schemes", CATEGORY: "past schemes on its category", KIND: "past schemes of this kind", NONE: "no past scheme to go by",
};
const n = (v: number | null | undefined, digits = 1) => (v == null ? "—" : formatNumber(Number(v), digits));
// Kept left to right inside an Arabic sentence
const ltr = (s: string) => `\u2066${s}\u2069`;

export default function PromoPlanCard({ body, productLabel }: { body: Record<string, unknown>; productLabel: (id: number) => string }) {
  const text = JSON.stringify(body);
  const [view, setView] = useState<{ text: string; data: View } | null>(null);

  // Asked once the form rests, not on every key
  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => {
      axios.post<View>("/v1/api/sales/schemes/plan", JSON.parse(text)).then((r) => { if (current) setView({ text, data: r.data }); }).catch(() => undefined);
    }, 600);
    return () => { current = false; window.clearTimeout(timer); };
  }, [text]);

  const data = view?.data;
  if (!data?.on || !data.result) return null;
  const r = data.result;
  const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(Number(v), r.currencyCode ?? companyCurrency()));
  const range = (low: number | null, high: number | null) => (low == null || high == null ? null : Number(low) === Number(high) ? money(low) : ltr(`${money(low)} – ${money(high)}`));
  const known = r.rows.some((x) => x.liftPercent != null);
  const losing = r.netLow != null && Number(r.netLow) < 0;
  const summary = r.status === "NO_PRODUCTS" ? st("Pick the products to see what it may do")
    : r.status === "TOO_MANY_PRODUCTS" ? st("Pick 30 products or fewer to see what it may do")
    : !known ? st("No past scheme to learn the lift from")
    : st("About {units} extra units, worth {value}", { units: n(r.extraUnits, 0), value: money(r.extraValue) });
  const given = r.givenLow == null ? null : range(r.givenLow, r.givenHigh);
  const net = r.netLow == null ? null : range(r.netLow, r.netHigh);

  return (
    <FoldBox name="promo-plan" title={st("Expected effect")} summary={summary} warn={losing || r.overlaps.length > 0}>
      {r.overlaps.length > 0 && (
        <p className={`${WARN} mb-2`}>{st("Other schemes on these products at the same time: {codes}. Lines take the best one for the customer, so the effects don't add up.", { codes: ltr(r.overlaps.join(", ")) })}</p>
      )}
      {r.rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs" data-promo-plan>
            <thead>
              <tr>
                <th className={TH}>{st("Product")}</th>
                <th className={TH}>{st("Channel")}</th>
                <th className={`${TH} text-end`}>{st("A day now")}</th>
                <th className={`${TH} text-end`}>{st("Lift")}</th>
                <th className={TH}>{st("Learnt from")}</th>
                <th className={`${TH} text-end`}>{st("Expected units")}</th>
                <th className={`${TH} text-end`}>{st("Extra units")}</th>
                <th className={`${TH} text-end`}>{st("Extra value")}</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((x) => (
                <tr key={`${x.productId}-${x.channel ?? ""}`} className="border-t border-slate-100 dark:border-gray-800">
                  <td className={TD}><bdi>{productLabel(x.productId)}</bdi></td>
                  <td className={TD}>{x.channel ? <bdi>{x.channel}</bdi> : st("No channel")}</td>
                  <td className={NUM}>{n(x.perDay)}</td>
                  <td className={NUM}>{x.liftPercent == null ? "—" : `${x.liftPercent}%`}</td>
                  <td className={TD}>
                    {st(BASIS[x.basis])}
                    {x.basis !== "NONE" && <span className="block text-slate-500">{st(x.ownChannel ? "{n} in this channel" : "{n} in all channels", { n: x.schemesKnown })}</span>}
                  </td>
                  <td className={NUM}>{n(x.expectedUnits)}</td>
                  <td className={NUM}>{n(x.extraUnits)}</td>
                  <td className={NUM}>{money(x.extraValue)}</td>
                </tr>
              ))}
              <tr className="border-t border-slate-200 font-semibold dark:border-gray-700">
                <td className={TD} colSpan={5}>{st("All")}</td>
                <td className={NUM}>{n(r.expectedUnits)}</td>
                <td className={NUM}>{n(r.extraUnits)}</td>
                <td className={NUM}>{money(r.extraValue)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {r.status === "READY" && (
        <div className="mt-2 space-y-1 text-xs text-slate-700 dark:text-gray-200">
          {r.freeUnits != null && <p>{st("Free units: about {n}.", { n: n(r.freeUnits) })}</p>}
          <p>{given ? st("Given away: about {amount}.", { amount: given }) : st("Given away: not known ahead (a period rebate is paid on what each customer reaches).")}</p>
          {net && <p className={losing ? WARN : undefined}>{st("Extra value less what it gives away: {amount}.", { amount: net })} {losing ? st("It may not pay for itself.") : st("It looks likely to pay for itself.")}</p>}
        </div>
      )}
      <p className={`${NOTE} mt-2`}>
        {st("From {from} to {to}: {days} days.", { from: formatDate(r.from), to: formatDate(r.to), days: r.days })}{" "}
        {r.daysAssumed && st("No end date, so 30 days are assumed.")}{" "}
        {st("A day now = paid units a day from {from} to {to}, for the scheme's customers.", { from: formatDate(r.baseFrom), to: formatDate(r.baseTo) })}{" "}
        {st("Past schemes measured: {n}.", { n: r.pastSchemes })}{" "}
        {data.categoriesUnavailable && st("The product categories couldn't be read, so nothing was learnt from products of the same category.")}{" "}
        {st("The lift is the middle of what past schemes really did (as Scheme effect measures it), the channel's own first: same product, then same category, then same kind; a fall counts as none. A slab discount gives away between its first and its top slab; free goods at the rate the last 8 weeks' lines would have earned them. It is an estimate and saves nothing.")}
      </p>
    </FoldBox>
  );
}
