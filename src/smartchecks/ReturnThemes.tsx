import { useState } from "react";
import { formatDate, formatMoney } from "../company/format";
import { labelOf } from "../pages/Invoice/invoiceShared";
import { FoldBox, Name, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Returns & Refunds: why goods come back, and the products and customers with more returns than usual (smart check sales.return-reasons). */

interface Key { theme: string | null; label: string | null }
interface ReturnLine { counter: boolean; id: number; number: string | null; on: string; customerName: string | null; products: string[]; picked: string | null; note: string | null; value: number | null }
interface ThemeRow { key: Key; recent: number; recentShare: number; before: number; beforeShare: number; value: number; rising: boolean; returns: ReturnLine[] }
interface Flag {
  kind: "PRODUCT" | "CUSTOMER"; id: number; name: string; rising: boolean; recent: number; recentSales: number; before: number; beforeSales: number;
  othersReturns: number; othersSales: number; mostly: Key | null; mostlyCount: number; returns: ReturnLine[];
}
interface Result { recent: number; before: number; silent: number; themes: ThemeRow[]; flags: Flag[] }
interface View { on: boolean; from: string | null; recentFrom: string | null; currency: string | null; result: Result | null; missingRates: string[] }

const THEME: Record<string, string> = {
  ORDER_MISTAKE: "Too many or ordered by mistake",
  WRONG_ITEM: "Wrong item sent",
  DAMAGED: "Damaged goods",
  FAULTY: "Faulty or poor quality",
  INCOMPLETE: "Parts missing",
  EXPIRED: "Expired or short-dated",
  NOT_SUITABLE: "Doesn't fit or suit",
  LATE: "Delivered late",
  UNSOLD: "Didn't sell",
  PRICE: "Price",
  CHANGED_MIND: "No longer wanted",
};

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const HEAD = "mt-4 text-xs font-semibold text-slate-700 dark:text-gray-200";
const LINK = "text-start font-medium text-cyan-700 underline dark:text-cyan-400";

const themeName = (k: Key) => (k.theme ? st(THEME[k.theme] ?? k.theme) : k.label ?? "");

/** "4.5", "18": the share of the sales that came back, in percent. */
const rate = (returns: number, sales: number) => {
  const p = sales > 0 ? Math.min(100, (returns / sales) * 100) : 0;
  return p < 10 ? String(Math.round(p * 10) / 10) : String(Math.round(p));
};

export default function ReturnThemes() {
  const view = useCheck<View>("/v1/api/sales/report-center/returns/reasons");
  const [open, setOpen] = useState<string | null>(null);
  if (!view?.on || !view.result) return null;
  const r = view.result;
  const money = (v: number) => formatMoney(v, view.currency ?? undefined);
  const all = r.recent + r.before;
  const rising = r.flags.filter((x) => x.rising);
  const theme = r.themes.find((x) => x.rising);
  const top = r.themes.find((x) => x.recent > 0);
  const summary = all === 0 ? st("No returns in the last 15 months.")
    : rising.length > 1 ? st("Returns rising: {a} and {n} more", { a: rising[0].name, n: rising.length - 1 })
    : rising.length ? st("Returns rising: {a}", { a: rising[0].name })
    : theme ? st("Rising: {t}, {n}% of the returns of the last 90 days, {b}% in the year before", { t: themeName(theme.key), n: theme.recentShare, b: theme.beforeShare })
    : top ? st("Returns in the last 90 days: {n}, most often {t} ({p}%)", { n: r.recent, t: themeName(top.key), p: top.recentShare })
    : st("Returns in the last 90 days: {n}", { n: r.recent });

  const toggle = (id: string) => setOpen(open === id ? null : id);
  const returns = (id: string, list: ReturnLine[], total: number) => open === id && (
    <ul className="mt-1 space-y-1 border-s-2 border-slate-200 ps-3 dark:border-gray-700" data-return-lines>
      {list.map((x) => (
        <li key={`${x.counter}-${x.id}`} className="break-words text-xs text-slate-600 dark:text-gray-300">
          <Name>{x.number ?? `#${x.id}`}</Name>
          {" · "}{formatDate(x.on)}
          {x.customerName && <> · <bdi>{x.customerName}</bdi></>}
          {x.products.length > 0 && <> · <bdi>{x.products.join(", ")}</bdi></>}
          {x.value != null && <> · {money(x.value)}</>}
          <span className="block text-slate-500 dark:text-gray-400"><bdi>{[x.counter ? st("Counter return") : x.picked ? labelOf(x.picked) : null, x.note].filter(Boolean).join(": ")}</bdi></span>
        </li>
      ))}
      {total > list.length && <li className={NOTE}>{st("The latest {n} of {t}.", { n: list.length, t: total })}</li>}
    </ul>
  );

  return (
    <FoldBox name="return-themes" title={st("Return reasons")} summary={summary} warn={rising.length > 0 || !!theme}>
      {all > 0 && (
        <>
          <h3 className={HEAD}>{st("Products and customers with more returns than usual")}</h3>
          {r.flags.length === 0 ? <p className={NOTE}>{st("No product or customer has clearly more returns than before, or than the others.")}</p> : (
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {r.flags.map((x) => {
                const id = `f-${x.kind}-${x.id}`;
                const total = x.recent + x.before;
                return (
                  <li key={id} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300" data-return-flag={x.kind}>
                    <span className="text-slate-500 dark:text-gray-400">{st(x.kind === "PRODUCT" ? "Product" : "Customer")}: </span><Name>{x.name}</Name>
                    {x.rising && <span className="ms-2 whitespace-nowrap font-semibold text-amber-700 dark:text-amber-300">{st("rising")}</span>}{" · "}
                    <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}>
                      {x.rising
                        ? st("{r} returns on {s} orders in the last 90 days ({p}%), {b} on {o} in the year before ({q}%)", { r: x.recent, s: x.recentSales, p: rate(x.recent, x.recentSales), b: x.before, o: x.beforeSales, q: rate(x.before, x.beforeSales) })
                        : st("{r} returns on {s} orders in the last 15 months ({p}%), the others {q}%", { r: total, s: x.recentSales + x.beforeSales, p: rate(total, x.recentSales + x.beforeSales), q: rate(x.othersReturns, x.othersSales) })}
                    </button>
                    {x.mostly && <> · {st("mostly: {t} ({n})", { t: themeName(x.mostly), n: x.mostlyCount })}</>}
                    {returns(id, x.returns, total)}
                  </li>
                );
              })}
            </ul>
          )}

          <h3 className={HEAD}>{st("Why goods come back")}</h3>
          {r.themes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr>
                    <th className={TH}>{st("Why")}</th>
                    <th className={`${TH} text-end`}>{st("Last 90 days")}</th>
                    <th className={`${TH} text-end`}>{st("The year before")}</th>
                    {view.currency && <th className={`${TH} text-end`}>{st("Value returned in the last 90 days")}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {r.themes.map((x) => {
                    const id = `t-${x.key.theme ?? x.key.label}`;
                    return (
                      <tr key={id} data-return-theme={x.key.theme ?? x.key.label}>
                        <td className={TD}>
                          <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}><bdi>{themeName(x.key)}</bdi></button>
                          {x.rising && <span className="ms-2 whitespace-nowrap font-semibold text-amber-700 dark:text-amber-300">{st("rising")}</span>}
                          {returns(id, x.returns, x.recent + x.before)}
                        </td>
                        <td className={`${TD} whitespace-nowrap text-end ${x.rising ? "font-semibold" : ""}`}>{x.recent ? `${x.recent} · ${x.recentShare}%` : "—"}</td>
                        <td className={`${TD} whitespace-nowrap text-end`}>{x.before ? `${x.before} · ${x.beforeShare}%` : "—"}</td>
                        {view.currency && <td className={`${TD} whitespace-nowrap text-end`}>{x.value ? money(x.value) : "—"}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className={`${NOTE} mt-3 space-y-1`}>
            {r.silent > 0 && <p>{st("Returns with no usable reason: {n} of {t}. Pick a reason other than Other, or write in a few words why the goods came back.", { n: r.silent, t: all })}</p>}
            {!view.currency && <p>{st("The exchange rates couldn't be read, so there are no values.")}</p>}
            {view.missingRates.length > 0 && <p>{st("No exchange rate for {c}, so those values are left out.", { c: view.missingRates.join(", ") })}</p>}
            <p>{st("From the reason picked and the words in the note, English or Arabic, for order and counter returns since {d}; it doesn't follow the filters above. Rejected returns don't count. A return can count under several reasons. Returns are set against delivered orders, and only differences larger than chance are listed. It changes nothing.", { d: formatDate(view.from) })}</p>
          </div>
        </>
      )}
    </FoldBox>
  );
}
