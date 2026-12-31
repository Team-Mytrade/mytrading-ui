import { formatDate, formatMoney } from "../company/format";
import { FoldBox, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** RFQ page: what each item cost before and a price to aim for (smart check purchase.negotiation-brief). Fixed rules. */

type Code = "NEW_ITEM" | "RISING" | "FALLING" | "BIG_ORDER" | "ONE_SUPPLIER" | "OLD_PRICES" | "QUOTE_ABOVE_WALK_AWAY" | "QUOTE_AT_TARGET" | "QUOTE_BETWEEN";
interface Point { code: Code; vendor: string | null; number: number | null }
interface Paid { price: number; vendor: string | null; date: string }
interface Line {
  product: string | null; unit: string | null; unitKnown: boolean; buys: number; buysInYear: number; boughtInYear: number;
  last: Paid | null; lowest: Paid | null; typical: number | null; trendPercent: number | null; usualOrder: number | null; orderTimes: number | null;
  suppliers: number; target: number | null; walkAway: number | null; bestQuote: { vendorName: string | null; price: number } | null;
  quoteVsTarget: number | null; points: Point[];
}
interface VendorSpend { vendor: string | null; spent: number | null; orders: number }
interface View { on: boolean; rfqNumber: string | null; ratesKnown: boolean; currency: string | null; lines: Line[]; vendors: VendorSpend[] }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const NUM = `${TD} text-end tabular-nums`;
const day = (d: string | null | undefined) => (d ? `\u2068${formatDate(d)}\u2069` : "");
const num = (v: number | null | undefined, digits = 1) => (v == null ? "—" : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits }));

export default function NegotiationBrief({ rfqId, version }: { rfqId: number; version: number }) {
  const view = useCheck<View>(`/v1/api/purchase/rfqs/${rfqId}/negotiation-brief?v=${version}`);
  if (!view?.on || view.lines.length === 0) return null;
  const cur = view.currency || undefined;
  const m = (v: number | null | undefined) => (v == null ? "—" : <bdi dir="ltr">{formatMoney(Number(v), cur)}</bdi>);
  const mt = (v: number | null | undefined) => `\u2066${v == null ? "—" : formatMoney(Number(v), cur)}\u2069`;
  const said = (p: Point): string => {
    switch (p.code) {
      case "NEW_ITEM": return st("Never bought before: no price to aim from.");
      case "RISING": return st("Prices rose {n}% over the last 6 months.", { n: num(p.number) });
      case "FALLING": return st("Prices fell {n}% over the last 6 months: ask for the lower level.", { n: num(Math.abs(Number(p.number))) });
      case "BIG_ORDER": return st("This order is {n}× the usual size: ask for a volume price.", { n: num(p.number, 2) });
      case "ONE_SUPPLIER": return st("Only {name} supplied it in two years: little competition.", { name: p.vendor ?? "—" });
      case "OLD_PRICES": return st("Not bought in the last 12 months: the prices are old.");
      case "QUOTE_ABOVE_WALK_AWAY": return st("The best quote, {name} at {price}, is above the walk-away price.", { name: p.vendor ?? "—", price: mt(p.number) });
      case "QUOTE_AT_TARGET": return st("The best quote, {name} at {price}, is at or under the target.", { name: p.vendor ?? "—", price: mt(p.number) });
      case "QUOTE_BETWEEN": return st("The best quote, {name} at {price}, is between the target and the walk-away price: there is room to ask.", { name: p.vendor ?? "—", price: mt(p.number) });
    }
  };
  const warn = view.lines.filter((l) => l.points.some((p) => p.code === "RISING" || p.code === "QUOTE_ABOVE_WALK_AWAY" || p.code === "ONE_SUPPLIER")).length;
  const withTarget = view.lines.filter((l) => l.target != null).length;
  return (
    <div className="mb-4">
      <FoldBox name="negotiation-brief" title={st("Negotiation brief")} warn={warn > 0}
        summary={st("Targets for {n} of {all} items", { n: withTarget, all: view.lines.length })}>
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs" data-negotiation-brief>
            <thead>
              <tr>
                <th className={TH}>{st("Item")}</th>
                <th className={`${TH} text-end`}>{st("Last paid")}</th>
                <th className={`${TH} text-end`}>{st("Lowest, 12 months")}</th>
                <th className={`${TH} text-end`}>{st("Typical, 12 months")}</th>
                <th className={`${TH} text-end`}>{st("Bought, 12 months")}</th>
                <th className={`${TH} text-end`}>{st("Target price")}</th>
                <th className={`${TH} text-end`}>{st("Walk away above")}</th>
                <th className={`${TH} text-end`}>{st("Best quote")}</th>
              </tr>
            </thead>
            <tbody>
              {view.lines.map((l, i) => (
                <tr key={`${l.product}${i}`} className="border-t border-slate-100 dark:border-gray-800">
                  <td className={TD}>
                    <bdi className="font-medium">{l.product ?? "—"}</bdi>
                    <span className="block text-slate-500">{l.unitKnown ? st("per {unit}", { unit: l.unit ?? "" }) : st("per base unit")}</span>
                    {l.points.length > 0 && (
                      <ul className="mt-1 space-y-0.5">
                        {l.points.map((p) => <li key={p.code} className={p.code === "FALLING" || p.code === "QUOTE_AT_TARGET" || p.code === "BIG_ORDER" ? NOTE : WARN}>{said(p)}</li>)}
                      </ul>
                    )}
                  </td>
                  <td className={NUM}>{m(l.last?.price)}{l.last && <span className="block text-slate-500"><bdi>{l.last.vendor}</bdi> {day(l.last.date)}</span>}</td>
                  <td className={NUM}>{m(l.lowest?.price)}{l.lowest && <span className="block text-slate-500"><bdi>{l.lowest.vendor}</bdi> {day(l.lowest.date)}</span>}</td>
                  <td className={NUM}>{m(l.typical)}</td>
                  <td className={NUM}>{l.unitKnown ? num(l.boughtInYear, 2) : "—"}{l.usualOrder != null && <span className="block text-slate-500">{st("usual order {n}", { n: num(l.usualOrder, 2) })}</span>}</td>
                  <td className={`${NUM} font-semibold`}>{m(l.target)}</td>
                  <td className={NUM}>{m(l.walkAway)}</td>
                  <td className={NUM}>{l.bestQuote ? <>{m(l.bestQuote.price)}<span className="block text-slate-500"><bdi>{l.bestQuote.vendorName}</bdi></span>{l.quoteVsTarget != null && <span className="block text-slate-500">{st("{n} against the target", { n: `\u2066${l.quoteVsTarget > 0 ? "+" : ""}${num(l.quoteVsTarget)}%\u2069` })}</span>}</> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {view.vendors.length > 0 && (
          <p className={`${NOTE} mt-2`}>
            {st("Bought from the invited vendors in the last 12 months:")}{" "}
            {view.vendors.map((v, i) => (
              <span key={`${v.vendor}${i}`}>{i > 0 && " · "}<bdi>{v.vendor ?? "—"}</bdi> {v.spent == null ? st("nothing") : <>{m(v.spent)} ({st("{n} orders", { n: v.orders })})</>}</span>
            ))}
          </p>
        )}
        <p className={`${NOTE} mt-2`}>
          {!view.ratesKnown && `${st("Exchange rates couldn't be read, so only amounts in {currency} count.", { currency: view.currency ?? "—" })} `}
          {st("From your own purchase orders of the last 24 months, after discounts and before tax, in your currency. Target: the lowest price paid in the last 12 months (the last price when bought fewer than 2 times), 3% less when this order is 1.5× the usual size or more. Walk away above the typical price of the last 12 months. No market index is connected, so outside price moves aren't known. It changes nothing.")}
        </p>
      </FoldBox>
    </div>
  );
}
