import axios from "axios";
import { useEffect, useState } from "react";
import { formatDate, formatMoney } from "../company/format";
import type { QuotationLine } from "../pages/Sales/QuotationItemsEditor";
import { st } from "./smartCheckWords";

type Basis = "CUSTOMER_LAST" | "WON_MEDIAN" | "BELOW_LOST";
interface Suggestion {
  line: number; productId: number; price: number | null; suggested: number | null; basis: Basis | null;
  last: { price: number; date: string | null; quoteNumber: string | null } | null;
  wonCount: number; wonMedian: number | null; wonLow: number | null; wonHigh: number | null;
  lostCount: number; lostMedian: number | null; lostLow: number | null; flags: string[];
}
interface View { on: boolean; currency: string | null; lines: Suggestion[] }

/**
 * Smart check sales.win-price: under a quotation's lines, the price that tends to win for each, from the company's own
 * answered quotations; Use puts it on the line (before the line's discount). Shows nothing when off or nothing to say.
 */
export default function WinPrice({ quotationId, customerId, currency, lines, onUse }: {
  quotationId: number | null; customerId: number | null; currency: string | null; lines: QuotationLine[];
  onUse: (index: number, unitPrice: number) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const body = {
    quotationId, customerId, currencyCode: currency,
    lines: lines.map((l) => ({ productId: l.itemType === "PRODUCT" ? l.productId ?? null : null, unit: l.uom || null,
      quantity: l.quantity, unitPrice: l.unitPrice, discountPercentage: l.discountPercentage })),
  };
  const key = JSON.stringify(body);
  useEffect(() => {
    if (!currency || !body.lines.some((l) => l.productId)) {
      setView(null);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      axios.post<View>("/v1/api/sales/quotations/win-price", body)
        .then((r) => alive && setView(r.data))
        .catch(() => alive && setView(null));
    }, 600);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!view?.on || !view.lines?.length) return null;
  const money = (v: number | null | undefined) => (v == null ? "" : formatMoney(Number(v), view.currency ?? currency ?? undefined));
  const basisText = (s: Suggestion) => {
    switch (s.basis) {
      case "CUSTOMER_LAST":
        return st("what this customer accepted on {quote} ({date})", { quote: s.last?.quoteNumber ?? "", date: s.last?.date ? formatDate(s.last.date) : "" });
      case "WON_MEDIAN":
        return st("the usual accepted price: {n} quotations, {low} to {high}", { n: s.wonCount, low: money(s.wonLow), high: money(s.wonHigh) });
      case "BELOW_LOST":
        return st("quotations at {lost} or more were turned down; accepted ones were around this", { lost: money(s.lostLow) });
      default:
        return "";
    }
  };
  const flagText = (s: Suggestion, flag: string) => {
    switch (flag) {
      case "ABOVE_LOST": return st("At or above {lost}, where {n} quotations were turned down.", { lost: money(s.lostLow), n: s.lostCount });
      case "BELOW_WON": return st("Well below the usual accepted price of {won}.", { won: money(s.wonMedian) });
      case "ABOVE_LAST": return st("More than this customer's last price of {last}.", { last: money(s.last?.price) });
      case "BELOW_LAST": return st("Less than this customer's last price of {last}.", { last: money(s.last?.price) });
      default: return null;
    }
  };
  return (
    <div className="mt-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-950 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-cyan-100"
      data-smart-check="win-price">
      <p className="font-semibold">{st("Prices that won before")}</p>
      <ul className="mt-1 space-y-1.5">
        {view.lines.map((s) => {
          const index = s.line - 1;
          const line = lines[index];
          if (!line) return null;
          const off = Number(line.discountPercentage) || 0;
          const gross = s.suggested != null && off < 100 ? Math.round((Number(s.suggested) / (1 - off / 100)) * 100) / 100 : null;
          const same = s.suggested != null && s.price != null && Math.abs(Number(s.suggested) - Number(s.price)) < 0.005;
          return (
            <li key={s.line} data-line={s.line} className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="font-medium">{[line.productCode, line.productName].filter(Boolean).join(" · ")}</span>
                {s.suggested != null && (
                  <> — {st("about {price} a unit", { price: money(s.suggested) })} <span className="opacity-80">({basisText(s)})</span></>
                )}
                {s.flags.map((f) => flagText(s, f)).filter(Boolean).map((text, i) => (
                  <span key={i} className="block text-amber-800 dark:text-amber-300">{text}</span>
                ))}
              </span>
              {gross != null && !same && (
                <button type="button" onClick={() => onUse(index, gross)}
                  className="shrink-0 rounded-md border border-cyan-300 bg-white px-2 py-0.5 font-medium text-cyan-800 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-[#1b1b1b] dark:text-cyan-200">
                  {st("Use {price}", { price: money(gross) })}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1 opacity-80">{st("Per unit after the line's discount, from your quotations of the last year that were accepted or turned down, in this currency and unit, for half to twice the quantity. Use puts the price on the line before its discount.")}</p>
    </div>
  );
}
