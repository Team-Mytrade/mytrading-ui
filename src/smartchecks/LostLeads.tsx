import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { canAccessPath } from "../access/access";
import { formatDate, formatMoney } from "../company/format";
import { AuthContext } from "../context/AuthContext";
import { FoldBox, Name, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Win / Loss Reasons: why leads are lost, which sources lose more, and who was lost without being contacted (smart check crm.lost-reasons). */

interface Key { theme: string | null; label: string | null }
interface LeadLine { id: number; name: string | null; on: string; reason: string | null; ownerName: string | null; value: number | null }
interface ThemeRow { key: Key; recent: number; recentShare: number; before: number; beforeShare: number; value: number; rising: boolean; deals: LeadLine[] }
type Kind = "SOURCE" | "CAMPAIGN" | "REP";
interface Standout { kind: Kind; name: string; key: Key; count: number; lost: number; share: number; othersShare: number; leads: LeadLine[] }
interface Losing { kind: Kind; name: string; lost: number; ended: number; share: number; othersShare: number }
interface Result {
  recentLost: number; beforeLost: number; silent: number; themes: ThemeRow[]; standouts: Standout[]; losing: Losing[];
  untouched: { recent: number; before: number; leads: LeadLine[] };
}
interface View { on: boolean; allowed: boolean; from: string | null; recentFrom: string | null; currency: string | null; result: Result | null; missingRates: string[] }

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
const KIND: Record<Kind, string> = { SOURCE: "Lead source", CAMPAIGN: "Campaign", REP: "Sales person" };

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const HEAD = "mt-4 text-xs font-semibold text-slate-700 dark:text-gray-200";
const LINK = "text-start font-medium text-cyan-700 underline dark:text-cyan-400";
const ROW = "break-words py-1.5 text-xs text-slate-600 dark:text-gray-300";

const themeName = (k: Key) => (k.theme ? st(THEME[k.theme] ?? k.theme) : k.label ?? "");
const percent = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

export default function LostLeads() {
  const view = useCheck<View>("/v1/api/crm/report-center/win-loss/lost-leads");
  const [open, setOpen] = useState<string | null>(null);
  const { access } = useContext(AuthContext);
  const canOpen = canAccessPath(access, "/leads");
  if (!view?.on || !view.allowed || !view.result) return null;
  const r = view.result;
  const money = (v: number) => formatMoney(v, view.currency ?? undefined);
  const lost = r.recentLost + r.beforeLost;
  const never = r.untouched.recent + r.untouched.before;
  const rising = r.themes.filter((x) => x.rising);
  const top = r.themes.find((x) => x.recent > 0);
  const summary = lost === 0 ? st("No leads lost in the last 15 months.")
    : rising.length ? st("Rising: {t}, {n}% of the leads lost in the last 90 days, {b}% in the year before", { t: themeName(rising[0].key), n: rising[0].recentShare, b: rising[0].beforeShare })
    : r.losing.length ? st("Loses more leads than the others: {a}", { a: r.losing[0].name })
    : top ? st("Leads lost in the last 90 days: {n}, most often {t} ({p}%)", { n: r.recentLost, t: themeName(top.key), p: top.recentShare })
    : st("Leads lost in the last 90 days: {n}", { n: r.recentLost });

  const toggle = (id: string) => setOpen(open === id ? null : id);
  const leads = (id: string, list: LeadLine[], total: number) => open === id && (
    <ul className="mt-1 space-y-1 border-s-2 border-slate-200 ps-3 dark:border-gray-700" data-lost-lead-lines>
      {list.map((d) => (
        <li key={d.id} className="break-words text-xs text-slate-600 dark:text-gray-300">
          {canOpen ? <Link to={`/leads?editId=${d.id}`} className={LINK}><bdi>{d.name || `#${d.id}`}</bdi></Link> : <bdi>{d.name || `#${d.id}`}</bdi>}
          {" · "}{formatDate(d.on)}
          {d.ownerName && <> · <bdi>{d.ownerName}</bdi></>}
          {d.value != null && <> · {money(d.value)}</>}
          {d.reason && <> · <bdi>{d.reason}</bdi></>}
        </li>
      ))}
      {total > list.length && <li className={NOTE}>{st("The latest {n} of {t}.", { n: list.length, t: total })}</li>}
    </ul>
  );

  return (
    <FoldBox name="lost-leads" title={st("Lost lead reasons")} summary={summary} warn={rising.length > 0 || r.losing.length > 0}>
      {(lost > 0 || r.losing.length > 0) && (
        <>
          {r.themes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr>
                    <th className={TH}>{st("Why")}</th>
                    <th className={`${TH} text-end`}>{st("Last 90 days")}</th>
                    <th className={`${TH} text-end`}>{st("The year before")}</th>
                    <th className={`${TH} text-end`}>{st("Expected value lost in the last 90 days")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {r.themes.map((x) => {
                    const id = `t-${x.key.theme ?? x.key.label}`;
                    return (
                      <tr key={id} data-lost-lead-theme={x.key.theme ?? x.key.label}>
                        <td className={TD}>
                          <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}><bdi>{themeName(x.key)}</bdi></button>
                          {x.rising && <span className="ms-2 whitespace-nowrap font-semibold text-amber-700 dark:text-amber-300">{st("rising")}</span>}
                          {leads(id, x.deals, x.recent + x.before)}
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
          )}

          <h3 className={HEAD}>{st("Sources and campaigns that lose more leads")}</h3>
          {r.losing.length === 0 ? <p className={NOTE}>{st("No source or campaign loses clearly more of its leads than the others.")}</p> : (
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {r.losing.map((x) => (
                <li key={`${x.kind}-${x.name}`} className={ROW} data-losing={x.kind}>
                  <span className="text-slate-500 dark:text-gray-400">{st(KIND[x.kind])}: </span><Name>{x.name}</Name>{" · "}
                  {st("lost {l} of the {e} leads that ended ({s}%, others {o}%)", { l: x.lost, e: x.ended, s: x.share, o: x.othersShare })}
                </li>
              ))}
            </ul>
          )}

          <h3 className={HEAD}>{st("Lost without being contacted")}</h3>
          {never === 0 ? <p className={NOTE}>{st("None: each lost lead has a call, meeting, message or done follow-up of ours.")}</p> : (
            <div className={ROW} data-never-contacted>
              <button type="button" className={LINK} aria-expanded={open === "never"} onClick={() => toggle("never")}>
                {st("{n} of {l} lost in the last 90 days ({p}%), {b} of {m} in the year before ({q}%)",
                  { n: r.untouched.recent, l: r.recentLost, p: percent(r.untouched.recent, r.recentLost), b: r.untouched.before, m: r.beforeLost, q: percent(r.untouched.before, r.beforeLost) })}
              </button>
              {leads("never", r.untouched.leads, never)}
            </div>
          )}

          {r.standouts.length > 0 && (
            <>
              <h3 className={HEAD}>{st("What stands out")}</h3>
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
                {r.standouts.map((x) => {
                  const id = `s-${x.kind}-${x.name}-${x.key.theme ?? x.key.label}`;
                  return (
                    <li key={id} className={ROW} data-lost-lead-standout={x.kind}>
                      <span className="text-slate-500 dark:text-gray-400">{st(KIND[x.kind])}: </span><Name>{x.name}</Name>{" · "}
                      <button type="button" className={LINK} aria-expanded={open === id} onClick={() => toggle(id)}>
                        {st("{t}: {n} of {l} lost leads ({s}%, others {o}%)", { t: themeName(x.key), n: x.count, l: x.lost, s: x.share, o: x.othersShare })}
                      </button>
                      {leads(id, x.leads, x.count)}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <div className={`${NOTE} mt-3 space-y-1`}>
            {r.silent > 0 && <p>{st("Lost leads with no usable reason: {n} of {t}. Pick a reason other than Other when a lead is marked Lost.", { n: r.silent, t: lost })}</p>}
            {view.missingRates.length > 0 && <p>{st("No exchange rate for {c}, so those values are left out.", { c: view.missingRates.join(", ") })}</p>}
            <p>{st("From the reason picked, for leads marked Lost since {d}; it doesn't follow the filters above. A lead counts on the day it was last changed. Its notes aren't read, as they mostly hold the enquiry itself. Sources and campaigns are compared on the leads that came in since then and ended, lost or as a customer, and only differences larger than chance are listed. Contacts count only when they are logged in the CRM. Fixed rules; it changes no lead.", { d: formatDate(view.from) })}</p>
          </div>
        </>
      )}
    </FoldBox>
  );
}
