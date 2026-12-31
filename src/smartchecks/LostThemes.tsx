import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { canAccessPath } from "../access/access";
import { formatDate, formatMoney } from "../company/format";
import { AuthContext } from "../context/AuthContext";
import { FoldBox, Name, NOTE } from "./FoldBox";
import LostNotesAi from "./LostNotesAi";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Win / Loss Reasons: themes in why deals are lost, what is rising and what stands out (smart check crm.lost-reasons). */

interface Key { theme: string | null; label: string | null }
interface DealLine { id: number; name: string | null; on: string; reason: string | null; note: string | null; ownerName: string | null; value: number | null }
interface ThemeRow { key: Key; recent: number; recentShare: number; before: number; beforeShare: number; value: number; rising: boolean; deals: DealLine[] }
interface Standout { kind: "PRODUCT" | "REP" | "COMPETITOR"; name: string; key: Key; count: number; lost: number; share: number; othersShare: number; deals: DealLine[] }
interface Winner { name: string; count: number; recent: number; value: number; mostly: Key | null; mostlyCount: number; deals: DealLine[] }
interface Result { recentLost: number; beforeLost: number; silent: number; themes: ThemeRow[]; standouts: Standout[]; winners: Winner[] }
interface View { on: boolean; allowed: boolean; from: string | null; recentFrom: string | null; currency: string | null; result: Result | null; missingRates: string[]; notesToRead?: number }

const THEME: Record<string, string> = {
  PRICE: "Price",
  COMPETITOR: "Lost to a competitor",
  BUDGET: "No budget",
  NO_RESPONSE: "No answer",
  AVAILABILITY: "Product not available",
  DELIVERY: "Delivery time",
  QUALITY: "Quality or specification",
  PAYMENT: "Payment terms",
  PUT_OFF: "Cancelled or put off",
};
const KIND: Record<Standout["kind"], string> = { PRODUCT: "Product", REP: "Sales person", COMPETITOR: "Competitor" };

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const HEAD = "mt-4 text-xs font-semibold text-slate-700 dark:text-gray-200";
const LINK = "text-start font-medium text-cyan-700 underline dark:text-cyan-400";

const themeName = (k: Key) => (k.theme ? st(THEME[k.theme] ?? k.theme) : k.label ?? "");

export default function LostThemes() {
  const view = useCheck<View>("/v1/api/crm/report-center/win-loss/themes");
  const [open, setOpen] = useState<string | null>(null);
  const { access } = useContext(AuthContext);
  const canOpen = canAccessPath(access, "/opportunities");
  if (!view?.on || !view.allowed || !view.result) return null;
  const r = view.result;
  const money = (v: number) => formatMoney(v, view.currency ?? undefined);
  const lost = r.recentLost + r.beforeLost;
  const rising = r.themes.filter((x) => x.rising);
  const top = r.themes.find((x) => x.recent > 0);
  const summary = lost === 0 ? st("No deals lost in the last 15 months.")
    : rising.length ? st("Rising: {t}, {n}% of the deals lost in the last 90 days, {b}% in the year before", { t: themeName(rising[0].key), n: rising[0].recentShare, b: rising[0].beforeShare })
    : top ? st("Deals lost in the last 90 days: {n}, most often {t} ({p}%)", { n: r.recentLost, t: themeName(top.key), p: top.recentShare })
    : st("Deals lost in the last 90 days: {n}", { n: r.recentLost });

  const toggle = (id: string) => setOpen(open === id ? null : id);
  const deals = (id: string, list: DealLine[], total: number) => open === id && (
    <ul className="mt-1 space-y-1 border-s-2 border-slate-200 ps-3 dark:border-gray-700" data-lost-deals>
      {list.map((d) => (
        <li key={d.id} className="break-words text-xs text-slate-600 dark:text-gray-300">
          {canOpen ? <Link to={`/opportunities?editId=${d.id}`} className={LINK}><bdi>{d.name || `#${d.id}`}</bdi></Link> : <bdi>{d.name || `#${d.id}`}</bdi>}
          {" · "}{formatDate(d.on)}
          {d.ownerName && <> · <bdi>{d.ownerName}</bdi></>}
          {d.value != null && <> · {money(d.value)}</>}
          {(d.reason || d.note) && <span className="block text-slate-500 dark:text-gray-400"><bdi>{[d.reason, d.note].filter(Boolean).join(": ")}</bdi></span>}
        </li>
      ))}
      {total > list.length && <li className={NOTE}>{st("The latest {n} of {t}.", { n: list.length, t: total })}</li>}
    </ul>
  );

  return (
    <FoldBox name="lost-themes" title={st("Lost deal themes")} summary={summary} warn={rising.length > 0}>
      {lost > 0 && (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr>
                  <th className={TH}>{st("Why")}</th>
                  <th className={`${TH} text-end`}>{st("Last 90 days")}</th>
                  <th className={`${TH} text-end`}>{st("The year before")}</th>
                  <th className={`${TH} text-end`}>{st("Value lost in the last 90 days")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {r.themes.map((x) => {
                  const id = `t-${x.key.theme ?? x.key.label}`;
                  return (
                    <tr key={id} data-lost-theme={x.key.theme ?? x.key.label}>
                      <td className={TD}>
                        <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}><bdi>{themeName(x.key)}</bdi></button>
                        {x.rising && <span className="ms-2 whitespace-nowrap font-semibold text-amber-700 dark:text-amber-300">{st("rising")}</span>}
                        {deals(id, x.deals, x.recent + x.before)}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-end ${x.rising ? "font-semibold" : ""}`}>{x.recent ? `${x.recent} · ${x.recentShare}%` : "—"}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{x.before ? `${x.before} · ${x.beforeShare}%` : "—"}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{x.value ? money(x.value) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3 className={HEAD}>{st("What stands out")}</h3>
          {r.standouts.length === 0 ? <p className={NOTE}>{st("No product, sales person or competitor loses clearly more often for one reason than the rest.")}</p> : (
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {r.standouts.map((x) => {
                const id = `s-${x.kind}-${x.name}-${x.key.theme ?? x.key.label}`;
                return (
                  <li key={id} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300" data-lost-standout={x.kind}>
                    <span className="text-slate-500 dark:text-gray-400">{st(KIND[x.kind])}: </span><Name>{x.name}</Name>{" · "}
                    <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}>
                      {st("{t}: {n} of {l} lost deals ({s}%, others {o}%)", { t: themeName(x.key), n: x.count, l: x.lost, s: x.share, o: x.othersShare })}
                    </button>
                    {deals(id, x.deals, x.count)}
                  </li>
                );
              })}
            </ul>
          )}

          {r.winners.length > 0 && (
            <>
              <h3 className={HEAD}>{st("Who won instead")}</h3>
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
                {r.winners.map((x) => {
                  const id = `w-${x.name}`;
                  return (
                    <li key={id} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300" data-lost-winner>
                      <Name>{x.name}</Name>{" · "}
                      <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}>{st("Deals: {n}, of them in the last 90 days: {r}", { n: x.count, r: x.recent })}</button>
                      {x.value > 0 && <> · {money(x.value)}</>}
                      {x.mostly && x.mostlyCount > 1 && <> · {st("mostly on: {t}", { t: themeName(x.mostly) })}</>}
                      {deals(id, x.deals, x.count)}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {(view.notesToRead ?? 0) > 0 && <LostNotesAi count={view.notesToRead ?? 0} themeName={(t) => st(THEME[t] ?? t)} canOpen={canOpen} />}

          <div className={`${NOTE} mt-3 space-y-1`}>
            {r.silent > 0 && <p>{st("Lost deals with no usable reason or note: {n} of {t}. A short note when a deal is marked Lost makes this list better.", { n: r.silent, t: lost })}</p>}
            {view.missingRates.length > 0 && <p>{st("No exchange rate for {c}, so those values are left out.", { c: view.missingRates.join(", ") })}</p>}
            <p>{st("From the reason picked and the words in the note, English or Arabic, for deals lost since {d}; it doesn't follow the filters above. A deal can count under several reasons. Competitors come from tenders and notes. It changes no deal.", { d: formatDate(view.from) })}</p>
          </div>
        </>
      )}
    </FoldBox>
  );
}
