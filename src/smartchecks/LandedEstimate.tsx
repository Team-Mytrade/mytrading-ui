import { ReactNode, useEffect, useId, useState } from "react";
import axios from "axios";
import { errorText } from "../access/accessApi";
import { companyCurrency, formatDate, formatMoney, formatNumber } from "../company/format";
import { INCOTERMS, SHIPMENT_MODES } from "../purchase/shipmentApi";
import { amountText } from "./amountText";
import { FoldBox, NOTE, WARN } from "./FoldBox";
import { st } from "./smartCheckWords";

type Kind = "FREIGHT" | "INSURANCE" | "CLEARING";
interface Share { group: "VENDOR" | "ORIGIN" | "MODE"; percent: number; lowest: number; highest: number; enough: boolean;
  shipments: { shipmentNumber: string; date: string | null; percent: number }[] }
interface Charge { kind: Kind; source: "IN_PRICE" | "TYPED" | "RECORDED" | "POLICY" | "CUSTOMS" | "KEPT" | "PAST" | "NONE"; amount: number | null; percent: number | null;
  offered: number | null; past: Share | null }
interface Money { currency: string; amount: number; value: number; rate: number | null; rateDate: string | null; old: boolean }
interface Item { name: string | null; unit: string | null; quantity: number; price: number; cost: number; low: number | null; high: number | null;
  perBase: number | null; baseUnit: string | null; hsCode: string | null; dutyRate: number | null; rateSource: string; rateFrom: string | null; rateDate: string | null }
interface Compared { kind: "GOODS" | "DUTY" | Kind; source: string; expected: number | null; actual: number | null }
interface Kept { at: string; by: string | null; mode: string; incoterm: string; currency: string; rows: Compared[]; expected: number; actual: number | null;
  expectedPercent: number | null; actualPercent: number | null; complete: boolean; items: { name: string | null; unit: string | null; expected: number; actual: number }[] }
interface View { on: boolean; shown: boolean; problem: string | null; missing: string[]; mode: string | null; incoterm: string | null; termsFrom: string | null;
  ownShipment: boolean; currency: string | null; goods: Money[]; goodsValue: number | null; charges: Charge[]; dutySource: string | null; duty: number | null;
  vat: number | null; total: number | null; low: number | null; high: number | null; percent: number | null; spread: string; items: Item[]; unpriced: (string | null)[];
  canKeep: boolean; kept: Kept | null }

interface Typed { mode?: string; incoterm?: string; FREIGHT?: string; INSURANCE?: string; CLEARING?: string; currency?: string; spread?: string }

const MODE: Record<string, string> = { SEA: "Sea", AIR: "Air", ROAD: "Road", RAIL: "Rail", COURIER: "Courier" };
const KIND: Record<Kind, string> = { FREIGHT: "Freight", INSURANCE: "Insurance", CLEARING: "Clearing and handling" };
const INPUT = "rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-100";
const LINK = "me-3 text-xs font-medium text-cyan-700 underline dark:text-cyan-400";
const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const BUTTON = "rounded-lg border border-cyan-300 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 disabled:opacity-50 dark:border-cyan-700 dark:text-cyan-300 dark:hover:bg-cyan-950/40";

const percent = (v: number | null | undefined) => `${formatNumber(v ?? 0, 1)}%`;

/**
 * Smart check trade.landed-estimate: what an order's or a shipment's goods are expected to cost in the store, before
 * the bills are in. What is typed here is only worked with, unless a shipment's estimate is kept (canKeep: may change
 * shipments); a kept one is set beside the real cost. version: changes when the shipment's costs or status do.
 */
export default function LandedEstimate({ kind, id, canKeep = false, version = "" }: { kind: "order" | "shipment"; id: number | null; canKeep?: boolean; version?: string }) {
  // Another record starts afresh
  return id ? <Card key={`${kind}-${id}-${version}`} mayKeep={canKeep} url={`/v1/api/purchase/${kind === "order" ? "purchase-orders" : "shipments"}/${id}/landed-estimate`} kind={kind} /> : null;
}

function Card({ url, kind, mayKeep }: { url: string; kind: "order" | "shipment"; mayKeep: boolean }) {
  const name = useId();
  const [typed, setTyped] = useState<Typed>({});
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The box whose last key was not taken
  const [refused, setRefused] = useState<Kind | null>(null);
  const [saving, setSaving] = useState(false);

  const query = new URLSearchParams();
  Object.entries(typed).forEach(([key, value]) => { if (value) query.set(key.toLowerCase(), value); });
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

  if (!view?.on || !view.shown) return null;

  const change = (patch: Typed) => setTyped((now) => ({ ...now, ...patch }));
  const save = async (keep: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const quiet = { quiet: true } as object;
      const { data } = keep ? await axios.put<View>(url, Object.fromEntries(query), quiet) : await axios.delete<View>(url, quiet);
      setView(data);
      // The amounts are the kept ones now
      change({ FREIGHT: undefined, INSURANCE: undefined, CLEARING: undefined });
    } catch (e) {
      setError(errorText(e, st("The estimate couldn't be saved. Try again shortly.")));
    } finally {
      setSaving(false);
    }
  };
  const kept = view.kept;
  const keeps = mayKeep && view.canKeep;
  const base = view.currency ?? companyCurrency();
  const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0), base);
  const typedIn = typed.currency ?? base;
  const typedRate = view.goods.find((g) => g.currency === typedIn)?.rate ?? 1;
  const inBox = (amount: number) => String(Math.round((amount / typedRate) * 100) / 100);
  const without = view.charges.filter((c) => c.source === "NONE").map((c) => st(KIND[c.kind]));
  const missing = without.join(st(", "));
  const list = view.missing.filter(Boolean).join(st(", "));

  const problem = view.problem === "NEED_TERMS" ? st("Choose how the goods travel and the Incoterm to see it.")
    : view.problem === "NO_RATE" ? st("Finance has no {currency} rate. Add it to see the expected cost.", { currency: list })
      : view.problem === "RATES_UNREADABLE" ? st("The exchange rates couldn't be read. Try again shortly.")
        : view.problem === "PRODUCTS_UNREADABLE" ? st("The products couldn't be read. Try again shortly.")
          : view.problem ? st("The goods have no prices yet.") : null;
  const summary = kept?.complete && kept.actual != null
    ? st("{actual} in the end; {expected} was expected", { actual: formatMoney(kept.actual, kept.currency), expected: formatMoney(kept.expected, kept.currency) })
    : problem ?? (without.length
    ? st("{total} without: {missing}", { total: money(view.total), missing })
    : st("{total}, {percent} above the vendor's price", { total: money(view.total), percent: percent(view.percent) }));

  return (
    <FoldBox name="landed-estimate" title={st("Expected landed cost")} summary={summary} warn={!kept?.complete && (Boolean(problem) || without.length > 0)}>
      {kept && <Beside kept={kept} onRemove={keeps && !saving ? () => save(false) : undefined} />}
      <p className={NOTE}>{keeps ? st("An estimate. It changes no stock value, account, order or price. What you type here is saved only when you keep it.")
        : st("An estimate. It changes no stock value, account, order or price, and what you type here isn't saved.")}</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <Choice id={`${name}-mode`} label={st("Mode")} value={view.mode ?? ""} onChange={(mode) => change({ mode })}
          options={SHIPMENT_MODES.map((m) => [m, st(MODE[m])])} empty={!view.mode} />
        <Choice id={`${name}-term`} label={st("Incoterm")} value={view.incoterm ?? ""} onChange={(incoterm) => change({ incoterm })}
          options={INCOTERMS.map((i) => [i, i])} empty={!view.incoterm} />
        {!view.problem && view.goods.some((g) => g.currency !== base) && (
          <Choice id={`${name}-money`} label={st("Type amounts in")} value={typedIn} onChange={(currency) => change({ currency, FREIGHT: undefined, INSURANCE: undefined, CLEARING: undefined })}
            options={[base, ...view.goods.map((g) => g.currency).filter((c) => c !== base)].map((c) => [c, c])} />
        )}
        {!view.problem && view.items.length > 1 && (
          <Choice id={`${name}-spread`} label={st("Spread by")} value={view.spread} onChange={(spread) => change({ spread })}
            options={[["VALUE", st("Value")], ["QUANTITY", st("Quantity")]]} />
        )}
        {kind === "order" && view.termsFrom && !typed.mode && !typed.incoterm && (
          <p className={`${NOTE} pb-1.5`}>{view.ownShipment ? st("As on its shipment {number}", { number: view.termsFrom }) : st("As on this vendor's last shipment, {number}", { number: view.termsFrom })}</p>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {problem && <p className={`${WARN} mt-2`}>{problem}</p>}

      {!view.problem && (
        <>
          <dl className="mt-3 max-w-3xl divide-y divide-slate-100 dark:divide-gray-800">
            <Row label={st("Goods")} amount={money(view.goodsValue)}>
              {view.goods.filter((g) => g.rate != null).map((g) => (
                <p key={g.currency} className={g.old ? WARN : NOTE}>
                  {st("{amount} at {rate}, the rate of {date}", { amount: formatMoney(g.amount, g.currency), rate: g.rate ?? "", date: formatDate(g.rateDate) })}
                  {g.old && ` · ${st("an old rate")}`}
                </p>
              ))}
            </Row>
            {view.charges.map((c) => {
              const value = typed[c.kind] ?? (c.amount == null ? "" : inBox(c.amount));
              const open = c.source !== "IN_PRICE" || c.kind === "CLEARING";
              const label = st(KIND[c.kind]);
              return (
                <Row key={c.kind} label={label} amount={open
                  ? <input className={`${INPUT} w-28 text-end`} dir="ltr" inputMode="decimal" aria-label={`${label} (${typedIn})`} value={value}
                      onChange={(e) => { const next = amountText(e.target.value); setRefused(next === null ? c.kind : null); if (next !== null) change({ [c.kind]: next }); }}
                      onBlur={() => { setRefused(null); if (typed[c.kind] === "") change({ [c.kind]: undefined }); }} />
                  : "–"}>
                  {refused === c.kind && <p className="text-xs text-red-600 dark:text-red-400" role="alert">{st("Numbers only, zero or more")}</p>}
                  <Why charge={c} mode={view.mode} incoterm={view.incoterm} order={kind === "order"} />
                  {open && typed[c.kind] !== undefined && <button type="button" className={LINK} onClick={() => change({ [c.kind]: undefined })}>{st("Undo what I typed")}</button>}
                  {c.source === "NONE" && c.offered != null && typed[c.kind] === undefined && (
                    <button type="button" className={LINK} onClick={() => change({ [c.kind]: inBox(c.offered ?? 0) })}>{st("Use {percent}", { percent: percent(c.past?.percent) })}</button>
                  )}
                </Row>
              );
            })}
            <Row label={st("Customs duty")} amount={view.dutySource === "IN_PRICE" ? "–" : money(view.duty)}>
              <p className={NOTE}>{view.dutySource === "ENTRY" ? st("As on its customs entry") : view.dutySource === "RECORDED" ? st("As recorded on the shipment")
                : view.dutySource === "IN_PRICE" ? st("In the vendor's price ({incoterm})", { incoterm: view.incoterm ?? "" }) : st("By your duty rates, on goods, freight and insurance")}</p>
            </Row>
            <Row strong label={without.length ? st("In your store, without: {missing}", { missing }) : st("In your store")} amount={money(view.total)}>
              <p className={NOTE}>{st("{percent} above the vendor's price", { percent: percent(view.percent) })}
                {view.low != null && view.high != null && view.low !== view.high && <> · <bdi>{st("{low} to {high} as freight goes", { low: money(view.low), high: money(view.high) })}</bdi></>}</p>
            </Row>
          </dl>
          {view.vat != null && view.vat > 0 && <p className={`${NOTE} mt-1`}>{st("Also to pay at customs and claimed back: import VAT {amount}.", { amount: money(view.vat) })}</p>}
          <Items view={view} money={money} />
          {keeps && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button type="button" className={BUTTON} disabled={saving} onClick={() => save(true)}>
                {saving ? st("Saving…") : kept ? st("Keep this one instead") : st("Keep this estimate")}</button>
              <p className={NOTE}>{st("To see it beside the real cost once the bills are in. A freight quote you typed is kept with it.")}</p>
            </div>
          )}
          {view.unpriced.length > 0 && <p className={`${WARN} mt-2`}>{st("Left out, as they have no price: {items}", { items: view.unpriced.filter(Boolean).join(st(", ")) })}</p>}
        </>
      )}
    </FoldBox>
  );
}

/** The estimate kept on the shipment, charge by charge, beside what was really paid. */
function Beside({ kept, onRemove }: { kept: Kept; onRemove?: () => void }) {
  const money = (v: number) => formatMoney(v, kept.currency);
  const name = (r: Compared) => r.kind === "GOODS" ? st("Goods") : r.kind === "DUTY" ? st("Customs duty") : st(KIND[r.kind]);
  const inPrice = (r: Compared) => r.source === "IN_PRICE";
  const known = (r: Compared) => r.expected != null || inPrice(r);
  const waiting = kept.rows.filter((r) => r.actual == null && !inPrice(r) && r.expected !== 0);
  const difference = (expected: number, actual: number) => {
    const d = Math.round((actual - expected) * 1000) / 1000;
    return <bdi className={d > 0 ? "text-amber-800 dark:text-amber-300" : undefined}>{d > 0 ? "+" : ""}{money(d)}</bdi>;
  };
  const NUMBER = `${TD} whitespace-nowrap text-end tabular-nums`;
  return (
    <div className="mb-3 rounded-lg border border-slate-200 p-3 dark:border-gray-800" data-landed-kept>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{st("The estimate you kept, and the real cost")}</h3>
        <p className={NOTE}>{kept.by ? st("Kept on {date} by {name}", { date: formatDate(kept.at), name: kept.by }) : st("Kept on {date}", { date: formatDate(kept.at) })}
          {" · "}{st(MODE[kept.mode] ?? kept.mode)} · {kept.incoterm}</p>
        {onRemove && <button type="button" className={`${LINK} ms-auto`} onClick={onRemove}>{st("Remove it")}</button>}
      </div>
      <div className="mt-1 overflow-x-auto">
        <table className="w-full max-w-3xl">
          <thead><tr>
            <th className={TH}><span className="sr-only">{st("Cost")}</span></th><th className={`${TH} text-end`}>{st("Expected")}</th>
            <th className={`${TH} text-end`}>{st("Real")}</th><th className={`${TH} text-end`}>{st("Difference")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {kept.rows.map((r) => (
              <tr key={r.kind}>
                <td className={TD}>{name(r)}</td>
                <td className={NUMBER}>{r.expected != null ? <bdi>{money(r.expected)}</bdi> : inPrice(r) ? st("in the price") : st("not known")}</td>
                <td className={NUMBER}>{r.actual != null ? <bdi>{money(r.actual)}</bdi> : waiting.includes(r) ? st("not in yet") : "–"}</td>
                <td className={NUMBER}>{r.actual != null && known(r) ? difference(r.expected ?? 0, r.actual) : ""}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className={TD}>{kept.complete || kept.actual == null ? st("In your store") : st("In your store, so far")}</td>
              <td className={NUMBER}><bdi>{money(kept.expected)}</bdi></td>
              <td className={NUMBER}>{kept.actual != null ? <bdi>{money(kept.actual)}</bdi> : "–"}</td>
              <td className={NUMBER}>{kept.complete && kept.actual != null && kept.rows.every(known) ? difference(kept.expected, kept.actual) : ""}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {kept.complete && kept.actualPercent != null && kept.expectedPercent != null
        ? <p className={`${NOTE} mt-1`}>{st("It came to {actual} above the vendor's price; {expected} was expected.", { actual: percent(kept.actualPercent), expected: percent(kept.expectedPercent) })}</p>
        : kept.actual != null && <p className={`${NOTE} mt-1`}>{st("Still to come: {missing}. Only posted landed costs count as real.", { missing: waiting.map(name).join(st(", ")) || st("receiving the goods") })}</p>}
      {kept.items.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
          {kept.items.map((i, n) => (
            <li key={n} className="flex flex-wrap justify-between gap-x-4 py-1 text-xs text-slate-700 dark:text-gray-200">
              <bdi className="font-medium">{i.name}</bdi>
              <span>{st("{expected} expected, {actual} really", { expected: money(i.expected), actual: money(i.actual) })}{i.unit && <> / <bdi>{i.unit}</bdi></>} ({difference(i.expected, i.actual)})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Choice({ id, label, value, options, onChange, empty }: { id: string; label: string; value: string; options: string[][]; onChange: (value: string) => void; empty?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className={`${NOTE} mb-1 block`}>{label}</label>
      <select id={id} className={`${INPUT} !pe-7`} value={value} onChange={(e) => onChange(e.target.value)}>
        {empty && <option value="">{st("Choose…")}</option>}
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}

function Row({ label, amount, strong, children }: { label: string; amount: ReactNode; strong?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
      <dt className={`min-w-0 flex-1 text-xs sm:w-44 sm:flex-none ${strong ? "font-semibold text-slate-800 dark:text-white" : "text-slate-600 dark:text-gray-300"}`}>{label}</dt>
      <dd className={`w-32 text-end text-xs tabular-nums ${strong ? "font-semibold text-slate-800 dark:text-white" : "text-slate-700 dark:text-gray-200"}`}>{amount}</dd>
      <dd className="w-full min-w-0 space-y-0.5 sm:w-auto sm:flex-1">{children}</dd>
    </div>
  );
}

function Why({ charge: c, mode, incoterm, order }: { charge: Charge; mode: string | null; incoterm: string | null; order: boolean }) {
  const [list, setList] = useState(false);
  if (c.source === "IN_PRICE") return <p className={NOTE}>{st("In the vendor's price ({incoterm})", { incoterm: incoterm ?? "" })}</p>;
  const past = c.past;
  const of = past && (past.group === "VENDOR" ? st("this vendor's last shipments ({mode}): {n}", { mode: st(MODE[mode ?? ""] ?? ""), n: past.shipments.length })
    : past.group === "ORIGIN" ? st("the last shipments from the same country ({mode}): {n}", { mode: st(MODE[mode ?? ""] ?? ""), n: past.shipments.length })
      : st("your last shipments ({mode}): {n}", { mode: st(MODE[mode ?? ""] ?? ""), n: past.shipments.length }));
  const text = c.source === "TYPED" ? st("Typed, {percent} of the goods", { percent: percent(c.percent) })
    : c.source === "RECORDED" ? (order ? st("This order's share of what is recorded on the shipment, {percent}", { percent: percent(c.percent) }) : st("Recorded on the shipment, {percent}", { percent: percent(c.percent) }))
      : c.source === "POLICY" ? st("The cargo insurance taken, {percent}", { percent: percent(c.percent) })
        : c.source === "CUSTOMS" ? st("As declared to customs, {percent}", { percent: percent(c.percent) })
          : c.source === "KEPT" ? st("Typed and kept on the shipment, {percent}", { percent: percent(c.percent) })
          : c.source === "PAST" && past && past.lowest === past.highest ? st("{percent}: as on {shipments}", { percent: percent(past.percent), shipments: of ?? "" })
            : c.source === "PAST" && past ? st("{percent}: the middle of {shipments} ({low} to {high})", { percent: percent(past.percent), shipments: of ?? "", low: percent(past.lowest), high: percent(past.highest) })
            : past ? st("Not known: too few earlier shipments. It was {percent} on {shipments}.", { percent: percent(past.percent), shipments: of ?? "" })
              : st("Not known: no earlier shipment to go by. Type it.");
  return (
    <>
      <p className={c.source === "NONE" ? WARN : NOTE}>{text}</p>
      {past && (c.source === "PAST" || c.source === "NONE") && (
        <button type="button" className={LINK} aria-expanded={list} onClick={() => setList(!list)}>{list ? st("Hide the shipments") : st("Show the shipments")}</button>
      )}
      {past && list && (
        <ul className={NOTE}>
          {past.shipments.map((s) => <li key={s.shipmentNumber}><bdi>{s.shipmentNumber}</bdi> · {formatDate(s.date)} · <bdi>{percent(s.percent)}</bdi></li>)}
        </ul>
      )}
    </>
  );
}

function Items({ view, money }: { view: View; money: (v: number | null) => string }) {
  const range = view.items.some((i) => i.low != null && i.low !== i.high);
  const duty = (i: Item) => i.dutyRate == null ? null
    : i.rateSource === "MANUAL" ? st("{rate}, as on entry {number} of {date}", { rate: percent(i.dutyRate), number: i.rateFrom ?? "", date: formatDate(i.rateDate) })
      : i.rateSource === "NO_HS_CODE" ? st("{rate}, your default: no HS code", { rate: percent(i.dutyRate) })
        : i.rateSource === "DEFAULT" ? st("{rate}, your default: no rate for HS {code}", { rate: percent(i.dutyRate), code: i.hsCode ?? "" })
          : st("{rate}, HS {code}", { rate: percent(i.dutyRate), code: i.rateSource });
  const doubtful = (i: Item) => i.rateSource === "NO_HS_CODE" || i.rateSource === "DEFAULT";
  const showDuty = view.items.some((i) => i.dutyRate != null);
  const per = (i: Item, v: number | null) => <><bdi>{money(v)}</bdi>{i.unit && <span className="text-slate-500 dark:text-gray-400"> / {i.unit}</span>}</>;
  return (
    <>
      <div className="mt-3 hidden overflow-x-auto md:block">
        <table className="min-w-full" data-landed-items>
          <thead><tr>
            <th className={TH}>{st("Item")}</th><th className={`${TH} text-end`}>{st("Vendor's price")}</th><th className={`${TH} text-end`}>{st("Expected cost")}</th>
            {range && <th className={`${TH} text-end`}>{st("As freight goes")}</th>}{showDuty && <th className={TH}>{st("Duty")}</th>}
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {view.items.map((i, n) => (
              <tr key={n}>
                <td className={TD}><bdi>{i.name}</bdi></td>
                <td className={`${TD} text-end`}>{per(i, i.price)}</td>
                <td className={`${TD} text-end`}><b className="font-semibold">{per(i, i.cost)}</b>{i.perBase != null && <p className={NOTE}><bdi>{money(i.perBase)}</bdi> / {i.baseUnit}</p>}</td>
                {range && <td className={`${TD} text-end`}><bdi>{money(i.low)}</bdi> – <bdi>{money(i.high)}</bdi></td>}
                {showDuty && <td className={TD}><span className={doubtful(i) ? WARN : undefined}>{duty(i)}</span></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-3 space-y-2 md:hidden">
        {view.items.map((i, n) => (
          <li key={n} className="rounded-lg border border-slate-100 p-2 text-xs text-slate-700 dark:border-gray-800 dark:text-gray-200">
            <p className="font-medium text-slate-800 dark:text-white"><bdi>{i.name}</bdi></p>
            <p>{st("Vendor's price")}: {per(i, i.price)}</p>
            <p>{st("Expected cost")}: <b className="font-semibold">{per(i, i.cost)}</b>{i.perBase != null && <> · <bdi>{money(i.perBase)}</bdi> / {i.baseUnit}</>}</p>
            {range && <p className={NOTE}>{st("As freight goes")}: <bdi>{money(i.low)}</bdi> – <bdi>{money(i.high)}</bdi></p>}
            {i.dutyRate != null && <p className={doubtful(i) ? WARN : NOTE}>{st("Duty")}: {duty(i)}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
