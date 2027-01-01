import { useEffect, useId, useState } from "react";
import axios from "axios";
import { companyCurrency, formatMoney, formatNumber } from "../company/format";
import { INCOTERMS, SHIPMENT_MODES } from "../purchase/shipmentApi";
import { amountText } from "./amountText";
import { FoldBox, NOTE, WARN } from "./FoldBox";
import { Choice } from "./LandedEstimate";
import { st } from "./smartCheckWords";

interface Cost { rfqVendorId: number; price: number; cost: number; compared: boolean }
interface Line { rfqLineId: number; costs: Cost[]; cheapest: number | null; differs: boolean; saving: number | null }
interface Charge { kind: string; source: string; amount: number | null }
interface Vendor { rfqVendorId: number; name: string | null; local: boolean; problem: string | null; missing: string[]; mode: string | null; incoterm: string | null;
  termsFrom: string | null; charges: Charge[]; duty: number | null; without: string[]; goods: number | null; total: number | null; percent: number | null }
interface View { on: boolean; shown: boolean; problem: string | null; currency: string | null; vendors: Vendor[]; lines: Line[]; differs: number; saving: number | null }
interface Typed { mode?: string; incoterm?: string; freight?: string }
interface Asked { id: number; productCode: string | null; productName: string | null; uom: string | null; quantity: number }

const MODE: Record<string, string> = { SEA: "Sea", AIR: "Air", ROAD: "Road", RAIL: "Rail", COURIER: "Courier" };
const KIND: Record<string, string> = { FREIGHT: "Freight", INSURANCE: "Insurance", CLEARING: "Clearing and handling" };
const INPUT = "w-28 rounded-md border border-slate-300 bg-white px-2 py-1 text-end text-xs text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-100";
const LINK = "text-xs font-medium text-cyan-700 underline dark:text-cyan-400";
const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const BUTTON = "rounded-lg border border-cyan-300 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-700 dark:text-cyan-300 dark:hover:bg-cyan-950/40";
const BADGE = "ms-1 whitespace-nowrap rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300";

/**
 * Smart check trade.landed-estimate on a request for quotation: what each quote is expected to cost in the store, and
 * where the lowest price isn't the cheapest there. What is chosen here is only worked with. version: changes with the
 * quotes. onPick: ticks the cheapest in the store for the award, by item.
 */
export default function LandedQuotes({ rfqId, version, lines, onPick }: { rfqId: number; version: string; lines: Asked[]; onPick?: (picks: Record<number, number>) => void }) {
  return <Card key={`${rfqId}-${version}`} url={`/v1/api/purchase/rfqs/${rfqId}/landed-estimate`} lines={lines} onPick={onPick} />;
}

function Card({ url, lines, onPick }: { url: string; lines: Asked[]; onPick?: (picks: Record<number, number>) => void }) {
  const id = useId();
  const [typed, setTyped] = useState<Record<number, Typed>>({});
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The vendor whose last freight key was not taken
  const [refused, setRefused] = useState<number | null>(null);

  const query = new URLSearchParams();
  Object.entries(typed).forEach(([vendor, v]) => {
    if (v.mode || v.incoterm || v.freight) query.append("vendor", [vendor, v.mode ?? "", v.incoterm ?? "", v.freight ?? ""].join(":"));
  });
  const address = query.size ? `${url}?${query}` : url;
  useEffect(() => {
    let current = true;
    // Once, a moment after the last key
    const wait = setTimeout(() => {
      axios.get<View>(address)
        .then((r) => { if (current) { setView(r.data); setError(null); } })
        .catch(() => { if (current) setError(st("The estimate couldn't be worked out. Try again shortly.")); });
    }, address === url ? 0 : 400);
    return () => { current = false; clearTimeout(wait); };
  }, [address, url]);

  // Every vendor local: nothing to add, unless one was just said to ship from abroad
  if (!view?.on || !view.shown) return null;

  const change = (vendor: number, patch: Typed) => setTyped((now) => ({ ...now, [vendor]: { ...now[vendor], ...patch } }));
  const base = view.currency ?? companyCurrency();
  const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0), base);
  const percent = (v: number | null) => `${formatNumber(v ?? 0, 1)}%`;
  const kinds = (list: string[]) => list.map((k) => st(KIND[k] ?? k)).join(st(", "));
  const compared = view.lines.filter((l) => l.cheapest != null);
  const open = view.vendors.some((v) => v.problem || v.without.includes("FREIGHT"));
  const problemOf = (v: Vendor) => v.problem === "NEED_TERMS" ? st("Choose how the goods travel and the Incoterm to see it.")
    : v.problem === "NO_RATE" ? st("Finance has no {currency} rate. Add it to see the expected cost.", { currency: v.missing.filter(Boolean).join(st(", ")) })
      : v.problem === "PRODUCTS_UNREADABLE" ? st("The products couldn't be read. Try again shortly.") : st("The goods have no prices yet.");
  const summary = view.problem ? st("The exchange rates couldn't be read. Try again shortly.")
    : view.differs > 0 ? st("Items where the lowest price isn't the cheapest in your store: {n}. Difference: {amount}", { n: view.differs, amount: money(view.saving) })
      : open ? st("Some quotes can't be compared yet: how they travel or their freight isn't known")
        : compared.length ? st("The lowest prices are the cheapest in your store too") : st("Two quotes for the same item are needed to compare");

  return (
    <FoldBox name="landed-quotes" title={st("Expected cost in your store")} summary={summary} warn={Boolean(view.problem) || view.differs > 0 || open}>
      {error && <p className="mb-2 text-xs text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {!view.problem && (
        <>
          <p className={NOTE}>{st("The quoted price with freight, insurance, customs duty and clearing, by your own earlier shipments and duty rates. An estimate: it changes no quote or order, and what you choose here isn't saved.")}</p>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
            {view.vendors.map((v) => {
              const mine = typed[v.rfqVendorId];
              const freight = v.charges.find((c) => c.kind === "FREIGHT");
              const name = v.name ?? "";
              return (
                <li key={v.rfqVendorId} className="flex flex-wrap items-end gap-x-3 gap-y-1 py-2">
                  <div className="w-full sm:w-52">
                    <p className="text-xs font-semibold text-slate-800 dark:text-white"><bdi>{name}</bdi></p>
                    {v.local ? <p className={NOTE}>{st("Bought here: the price is the cost")}</p>
                      : v.total != null && !v.problem && <p className={NOTE}>{st("{total}, {percent} above the vendor's price", { total: money(v.total), percent: percent(v.percent) })}</p>}
                  </div>
                  <Choice id={`${id}-mode-${v.rfqVendorId}`} label={st("Mode")} value={mine?.mode ?? v.mode ?? ""} onChange={(mode) => change(v.rfqVendorId, { mode })}
                    options={SHIPMENT_MODES.map((m) => [m, st(MODE[m])])} empty={!mine?.mode && !v.mode} />
                  <Choice id={`${id}-term-${v.rfqVendorId}`} label={st("Incoterm")} value={mine?.incoterm ?? v.incoterm ?? ""} onChange={(incoterm) => change(v.rfqVendorId, { incoterm })}
                    options={INCOTERMS.map((i) => [i, i])} empty={!mine?.incoterm && !v.incoterm} />
                  {freight && !v.problem && (freight.source !== "IN_PRICE") && (
                    <div>
                      <label htmlFor={`${id}-freight-${v.rfqVendorId}`} className={`${NOTE} mb-1 block`}>{st("Freight for all of it ({currency})", { currency: base })}</label>
                      <input id={`${id}-freight-${v.rfqVendorId}`} className={INPUT} dir="ltr" inputMode="decimal"
                        value={mine?.freight ?? (freight.amount == null ? "" : String(Math.round(freight.amount * 100) / 100))}
                        onChange={(e) => { const next = amountText(e.target.value); setRefused(next === null ? v.rfqVendorId : null); if (next !== null) change(v.rfqVendorId, { freight: next }); }}
                        onBlur={() => { setRefused(null); if (mine?.freight === "") change(v.rfqVendorId, { freight: undefined }); }} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 pb-1">
                    {refused === v.rfqVendorId && <p className="text-xs text-red-600 dark:text-red-400" role="alert">{st("Numbers only, zero or more")}</p>}
                    {v.problem && <p className={WARN}>{problemOf(v)}</p>}
                    {!v.problem && v.without.length > 0 && <p className={WARN}>{st("Not known, so left out: {missing}", { missing: kinds(v.without) })}</p>}
                    {v.termsFrom && !mine?.mode && !mine?.incoterm && <p className={NOTE}>{st("As on this vendor's last shipment, {number}", { number: v.termsFrom })}</p>}
                    {mine && (mine.mode || mine.incoterm || mine.freight) && (
                      <button type="button" className={LINK} aria-label={`${st("Undo what I chose")} ${name}`} onClick={() => setTyped((now) => ({ ...now, [v.rfqVendorId]: {} }))}>{st("Undo what I chose")}</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full" data-landed-quotes>
              <thead><tr>
                <th className={TH}>{st("Item")}</th>
                {view.vendors.map((v) => <th key={v.rfqVendorId} className={`${TH} text-end`}><bdi>{v.name}</bdi></th>)}
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {view.lines.map((l) => {
                  const asked = lines.find((x) => x.id === l.rfqLineId);
                  return (
                    <tr key={l.rfqLineId}>
                      <td className={TD}>
                        <bdi className="font-medium">{asked?.productCode} {asked?.productName}</bdi>
                        {l.differs && <p className={WARN}>{st("The lowest price costs {amount} more in your store, for {quantity}", { amount: money(l.saving), quantity: `${asked?.quantity ?? ""} ${asked?.uom ?? ""}`.trim() })}</p>}
                      </td>
                      {view.vendors.map((v) => {
                        const c = l.costs.find((x) => x.rfqVendorId === v.rfqVendorId);
                        return (
                          <td key={v.rfqVendorId} className={`${TD} text-end tabular-nums`}>
                            {!c ? <span className="text-slate-500 dark:text-gray-400">–</span> : (
                              <>
                                {l.cheapest === v.rfqVendorId && <span className={BADGE}>{st("Cheapest in your store")}</span>} <b className="whitespace-nowrap font-semibold"><bdi>{money(c.cost)}</bdi></b>
                                <p className={NOTE}>{st("quoted {price}", { price: money(c.price) })}</p>
                                {!c.compared && <p className={WARN}>{st("without freight, so not compared")}</p>}
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={`${NOTE} mt-2`}>{st("Each vendor's cost is for everything it quoted, sent together. If you give it only some items, a fixed freight charge weighs more on each.")}</p>
          {onPick && compared.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button type="button" className={BUTTON} onClick={() => onPick(Object.fromEntries(compared.map((l) => [l.rfqLineId, l.cheapest as number])))}>{st("Pick the cheapest in your store")}</button>
              <p className={NOTE}>{st("It only ticks them in the comparison below. Quotes that couldn't be compared are not picked.")}</p>
            </div>
          )}
        </>
      )}
    </FoldBox>
  );
}
