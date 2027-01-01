import { useState } from "react";
import { formatDate, formatMoney } from "../company/format";
import { labelOf } from "../pages/Invoice/invoiceShared";
import { FoldBox, Name, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Purchase Returns: why goods go back to vendors, and the vendors and products with more sent back than usual (smart check sales.return-reasons). */

interface ReturnLine { id: number; number: string | null; on: string; vendorName: string | null; products: string[]; picked: string | null; note: string | null; value: number | null }
interface ThemeRow { theme: string; recent: number; recentShare: number; before: number; beforeShare: number; value: number; rising: boolean; returns: ReturnLine[] }
interface Flag {
  kind: "VENDOR" | "PRODUCT"; id: number; name: string; rising: boolean; recent: number; recentReceipts: number; before: number; beforeReceipts: number;
  othersBack: number; othersReceipts: number; mostly: string | null; mostlyCount: number; from: string | null; fromCount: number; value: number | null; returnCount: number; returns: ReturnLine[];
}
interface Result { recent: number; before: number; silent: number; themes: ThemeRow[]; flags: Flag[] }
interface View { on: boolean; from: string | null; recentFrom: string | null; currency: string | null; result: Result | null; missingRates: string[] }

const THEME: Record<string, string> = {
  EXCESS_QUANTITY: "More than ordered",
  WRONG_ITEM: "Wrong item sent",
  DAMAGED: "Damaged goods",
  QUALITY_ISSUE: "Poor quality",
  DEFECTIVE: "Defective",
  PAPERS: "Certificates, papers or labels",
  INCOMPLETE: "Parts missing",
  EXPIRED: "Expired or short-dated",
  LATE: "Delivered late",
  PRICE: "Price",
};

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const HEAD = "mt-4 text-xs font-semibold text-slate-700 dark:text-gray-200";
const LINK = "text-start font-medium text-cyan-700 underline dark:text-cyan-400";

const themeName = (theme: string) => st(THEME[theme] ?? theme);

/** "4.5", "18": the share of the receipts with goods sent back, in percent. */
const rate = (back: number, receipts: number) => {
  const p = receipts > 0 ? Math.min(100, (back / receipts) * 100) : 0;
  return p < 10 ? String(Math.round(p * 10) / 10) : String(Math.round(p));
};

export default function VendorReturnThemes() {
  const view = useCheck<View>("/v1/api/purchase/returns/reasons");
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
    : theme ? st("Rising: {t}, {n}% of the returns of the last 90 days, {b}% in the year before", { t: themeName(theme.theme), n: theme.recentShare, b: theme.beforeShare })
    : r.flags.length ? st("More sent back than to others: {a}", { a: r.flags[0].name })
    : top ? st("Returns in the last 90 days: {n}, most often {t} ({p}%)", { n: r.recent, t: themeName(top.theme), p: top.recentShare })
    : st("Returns in the last 90 days: {n}", { n: r.recent });

  const toggle = (id: string) => setOpen(open === id ? null : id);
  const returns = (id: string, list: ReturnLine[], total: number) => open === id && (
    <ul className="mt-1 space-y-1 border-s-2 border-slate-200 ps-3 dark:border-gray-700" data-return-lines>
      {list.map((x) => (
        <li key={x.id} className="break-words text-xs text-slate-600 dark:text-gray-300">
          <Name>{x.number ?? `#${x.id}`}</Name>
          {" · "}{formatDate(x.on)}
          {x.vendorName && <> · <bdi>{x.vendorName}</bdi></>}
          {x.products.length > 0 && <> · <bdi>{x.products.join(", ")}</bdi></>}
          {x.value != null && <> · {money(x.value)}</>}
          <span className="block text-slate-500 dark:text-gray-400"><bdi>{[x.picked ? labelOf(x.picked) : null, x.note].filter(Boolean).join(": ")}</bdi></span>
        </li>
      ))}
      {total > list.length && <li className={NOTE}>{st("The latest {n} of {t}.", { n: list.length, t: total })}</li>}
    </ul>
  );

  return (
    <FoldBox name="vendor-return-themes" title={st("Return reasons")} summary={summary} warn={r.flags.length > 0 || !!theme}>
      {all > 0 && (
        <>
          <h3 className={HEAD}>{st("Vendors and products with more sent back than usual")}</h3>
          {r.flags.length === 0 && <p className={`${NOTE} mt-1`}>{st("No vendor or product has clearly more sent back than before, or than the others.")}</p>}
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
            {r.flags.map((x) => {
              const id = `${x.kind}-${x.id}`;
              const back = x.recent + x.before;
              const receipts = x.recentReceipts + x.beforeReceipts;
              return (
                <li key={id} className="py-2 text-xs text-slate-600 dark:text-gray-300" data-return-flag={id}>
                  <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}><bdi>{x.name}</bdi></button>
                  <span className="ms-2 text-slate-500 dark:text-gray-400">{st(x.kind === "VENDOR" ? "vendor" : "product")}</span>
                  {x.rising && <span className="ms-2 whitespace-nowrap font-semibold text-amber-700 dark:text-amber-300">{st("rising")}</span>}
                  <p className="mt-0.5">
                    {x.rising
                      ? st("Goods sent back from {r} of {s} receipts in the last 90 days ({p}%), {b} of {o} in the year before ({q}%)",
                        { r: x.recent, s: x.recentReceipts, p: rate(x.recent, x.recentReceipts), b: x.before, o: x.beforeReceipts, q: rate(x.before, x.beforeReceipts) })
                      : st("Goods sent back from {r} of {s} receipts in the last 15 months ({p}%), the others {q}%",
                        { r: back, s: receipts, p: rate(back, receipts), q: rate(x.othersBack, x.othersReceipts) })}
                  </p>
                  {(x.mostly || x.from || (view.currency && x.value)) && (
                    <p className="mt-0.5 text-slate-500 dark:text-gray-400">
                      {[
                        x.mostly ? st("mostly: {t} ({n})", { t: themeName(x.mostly), n: x.mostlyCount }) : null,
                        x.from ? st(x.kind === "VENDOR" ? "most often {p} ({n})" : "most often to {p} ({n})", { p: x.from, n: x.fromCount }) : null,
                        view.currency && x.value ? st("value sent back: {v}", { v: money(x.value) }) : null,
                      ].filter(Boolean).map((words, i) => <span key={i}>{i > 0 && " · "}<bdi>{words}</bdi></span>)}
                    </p>
                  )}
                  {returns(id, x.returns, x.returnCount)}
                </li>
              );
            })}
          </ul>

          <h3 className={HEAD}>{st("Why goods go back")}</h3>
          {r.themes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr>
                    <th className={TH}>{st("Why")}</th>
                    <th className={`${TH} text-end`}>{st("Last 90 days")}</th>
                    <th className={`${TH} text-end`}>{st("The year before")}</th>
                    {view.currency && <th className={`${TH} text-end`}>{st("Value sent back in the last 90 days")}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {r.themes.map((x) => {
                    const id = `t-${x.theme}`;
                    return (
                      <tr key={id} data-return-theme={x.theme}>
                        <td className={TD}>
                          <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}>{themeName(x.theme)}</button>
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
            {r.silent > 0 && <p>{st("Returns with no usable reason: {n} of {t}. Pick a reason other than Other, or write in a few words why the goods went back.", { n: r.silent, t: all })}</p>}
            {!view.currency && <p>{st("The exchange rates couldn't be read, so there are no values.")}</p>}
            {view.missingRates.length > 0 && <p>{st("No exchange rate for {c}, so those values are left out.", { c: view.missingRates.join(", ") })}</p>}
            <p>{st("From the reason picked and the words in the notes, English or Arabic, for the returns sent back since {d}; drafts and cancelled ones don't count, and a return can count under several reasons. Goods rejected at receipt count once they are on a return. Vendors and products are judged by how many of their goods receipts had something sent back, and only differences larger than chance are listed. Fixed rules; nothing is sent to an AI, and nothing is changed.", { d: formatDate(view.from) })}</p>
          </div>
        </>
      )}
    </FoldBox>
  );
}
