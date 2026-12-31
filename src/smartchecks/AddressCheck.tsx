import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { errorText } from "../access/accessApi";
import { usePermissions } from "../access/usePermissions";
import { formatNumber } from "../company/format";
import { language } from "../i18n/i18n";
import { adt } from "./addressCheckWords";
import { masterLink } from "./masterLinks";

/**
 * Customers, Vendors, Customer Addresses → addresses to tidy up (master.addresses): one line, and on Show the changes the
 * rules suggest, to tick and save, and the addresses a person has to look at. Nothing changes by itself. For people who
 * may change the list's records; shows nothing while the check is off, or when it can't be read.
 */

type Kind = "customers" | "vendors" | "deliveries";
type Show = "CHANGES" | "PROBLEMS";
interface Change { field: string; from: string | null; to: string; why: string; sure: boolean }
interface Row { id: number; owner?: number; code?: string | null; name: string | null; address: string; changes: Change[]; problems: string[]; sure: boolean }
interface View { on: boolean; addresses: number; change: number; look: number; withoutPin?: number; rows: Row[] }
interface Saved { saved: number; changed: number[] }

const PAGE = 40;
const MOST_SAVED = 100;

const urlOf = (kind: Kind) => (kind === "deliveries" ? "/v1/api/delivery/customer-addresses/address-check" : `/v1/api/common/${kind}/address-check`);

const fieldText = (field: string): string => {
  switch (field) {
    case "LINE1": return adt("Street");
    case "LINE2": return adt("Address line 2");
    case "CITY": return adt("City");
    case "STATE": return adt("State or emirate");
    case "COUNTRY": return adt("Country");
    case "POSTAL_CODE": return adt("Postal code or P.O. Box");
    default: return field;
  }
};

const whyText = (c: Change): string => {
  switch (c.why) {
    case "SPACES": return adt("extra spaces or commas");
    case "ONE_NAME": return adt("the name the forms use");
    case "MOST_USED": return c.sure ? adt("your usual spelling") : adt("another name of the city; you use this one most");
    case "FORMAT": return adt("the format used there");
    case "MOVED": return c.field === "CITY" ? adt("state, country or code taken out") : adt("was written in the city");
    case "FROM_PLACE": return adt("follows from the rest of the address");
    case "TYPING": return adt("looks like a typing slip");
    default: return "";
  }
};

const problemText = (code: string, kind: Kind): string => {
  switch (code) {
    case "NO_COUNTRY": return adt("No country");
    case "NO_STREET": return adt("No street");
    case "NO_CITY": return adt("No city");
    case "NO_STATE": return adt("No state or emirate");
    case "NO_POSTAL_CODE": return adt("No postal code");
    case "NO_BUILDING_NUMBER": return kind === "vendors" ? adt("No 4-digit building number") : adt("No 4-digit building number in front of the street");
    case "STATE_UNKNOWN": return adt("State or emirate isn't one of the country's");
    case "POSTAL_CODE_WRONG": return adt("Postal code isn't in the country's format");
    case "CITY_IN_OTHER_COUNTRY": return adt("City or state is in another country");
    case "CITY_IN_OTHER_STATE": return adt("City is in another state or emirate");
    case "PIN_IN_OTHER_STATE": return adt("PIN code belongs to another state");
    default: return code;
  }
};

// Correcting a customer leaves the list; coming back, it is as it was left
const left: Partial<Record<Kind, { open: boolean; show: Show }>> = {};

interface Props {
  kind: Kind;
  /** After addresses were changed here. */
  onSaved: () => void;
  /** Delivery addresses: opens one in the page's own form. */
  onOpen?: (id: number) => void;
  /** Another number asks again (an address was changed on the page). */
  refresh?: number;
}

export default function AddressCheck({ kind, onSaved, onOpen, refresh = 0 }: Props) {
  const { canUpdate } = usePermissions();
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(left[kind]?.open ?? false);
  const [show, setShow] = useState<Show>(left[kind]?.show ?? "CHANGES");
  const [from, setFrom] = useState(0);
  const [ticked, setTicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  useEffect(() => { left[kind] = { open, show }; }, [kind, open, show]);

  const load = useCallback(async (which: Show | null) => {
    try {
      const { data } = await axios.get<View>(urlOf(kind), { params: which ? { show: which } : {} });
      setView(data);
      return data;
    } catch {
      return null;
    }
  }, [kind]);

  useEffect(() => {
    if (!canUpdate) return;
    const was = left[kind];
    void load(was?.open ? was.show : null);
  }, [canUpdate, kind, load, refresh]);

  if (!canUpdate || !view?.on || (view.change + view.look + (view.withoutPin ?? 0) === 0 && !message)) return null;

  const look = async (which: Show) => {
    setShow(which);
    setFrom(0);
    setMessage(null);
    if (!(await load(which))) setMessage({ text: adt("The addresses couldn't be read. Try again."), bad: true });
  };
  const toggle = () => {
    if (!open) void look(view.change > 0 ? "CHANGES" : "PROBLEMS");
    setOpen(!open);
  };

  const rows = view.rows.filter((r) => (show === "CHANGES" ? r.changes : r.problems).length > 0);
  const page = rows.slice(from, from + PAGE);
  const sure = rows.filter((r) => r.sure);
  const chosen = show === "CHANGES" ? rows.filter((r) => ticked.includes(r.id)) : [];
  const allSure = sure.length > 0 && sure.every((r) => ticked.includes(r.id));

  const save = async () => {
    setBusy(true);
    setMessage(null);
    let saved = 0;
    let others = 0;
    let failed: string | null = null;
    try {
      for (let i = 0; i < chosen.length; i += MOST_SAVED) {
        const addresses = chosen.slice(i, i + MOST_SAVED).map((r) => ({ id: r.id, to: Object.fromEntries(r.changes.map((c) => [c.field, c.to])) }));
        const { data } = await axios.put<Saved>(urlOf(kind), { addresses }, { quiet: true } as object);
        saved += data.saved;
        others += data.changed.length;
      }
    } catch (err) {
      failed = errorText(err, adt("The addresses couldn't be changed. Try again."));
    }
    if (saved > 0) onSaved();
    // What changed changes the other suggestions too, so what was ticked is read again before it can be saved
    if (saved > 0 || others > 0) {
      setTicked([]);
      const now = await load(show);
      if (now && from >= now.rows.length) setFrom(0);
    }
    const done = others > 0 ? adt("Addresses changed: {n}. Left alone, as someone changed them meanwhile: {m}.", { n: formatNumber(saved, 0), m: formatNumber(others, 0) })
      : adt("Addresses changed: {n}.", { n: formatNumber(saved, 0) });
    setMessage(failed ? { text: saved > 0 ? `${done} ${failed}` : failed, bad: true } : { text: done, bad: others > 0 });
    setBusy(false);
  };

  const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs ${on
    ? "border-cyan-600 bg-cyan-600 text-white"
    : "border-slate-200 text-slate-600 hover:border-cyan-500 dark:border-gray-700 dark:text-gray-300"}`;
  const link = "text-xs text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
  const nameClass = "break-words text-start text-sm text-cyan-700 hover:underline dark:text-cyan-400";
  const arrow = language() === "ar" ? "←" : "→";
  const comma = language() === "ar" ? "؛" : ";";
  const pins = view.withoutPin ?? 0;
  const counts = [view.change > 0 && adt("suggested changes: {n}", { n: formatNumber(view.change, 0) }), view.look > 0 && adt("to look at: {n}", { n: formatNumber(view.look, 0) }),
    pins > 0 && adt("without a map pin: {n}", { n: formatNumber(pins, 0) })].filter(Boolean).join(" · ");
  const total = show === "CHANGES" ? view.change : view.look;

  const whose = (r: Row) => {
    const text = <>{r.code && <><bdi dir="ltr" className="font-semibold">{r.code}</bdi> · </>}<bdi>{r.name}</bdi></>;
    return kind === "deliveries"
      ? <button type="button" className={nameClass} onClick={() => onOpen?.(r.id)}>{text}</button>
      : <Link to={masterLink(kind, r.owner ?? r.id, r.name ?? "", canUpdate)} className={nameClass}>{text}</Link>;
  };

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="addresses" aria-label={adt("Addresses to tidy up")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{adt("Addresses to tidy up")}</h2>
        <span className="text-xs text-slate-500 dark:text-gray-400">{counts || adt("Nothing left to tidy up.")}</span>
        {(open || counts) && (
          <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={toggle}>
            {open ? adt("Hide") : adt("Show")}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3">
          {pins > 0 && <p className="mb-2 text-xs text-slate-500 dark:text-gray-400">{adt("Routes and arrival times leave out an address without a map pin. Set the pin on the stop in Delivery Runs; otherwise the first proof of delivery with a location sets it.")}</p>}
          {view.change + view.look > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {([["CHANGES", view.change, adt("Suggested changes")], ["PROBLEMS", view.look, adt("To look at")]] as [Show, number, string][]).map(([which, n, text]) => (n > 0 || which === show) && (
                  <button key={which} type="button" className={chip(show === which)} aria-pressed={show === which} disabled={busy} onClick={() => void look(which)}>
                    {text} · {formatNumber(n, 0)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
                {show === "CHANGES" ? adt("Tick the addresses to change and save; nothing changes by itself. If only part of a suggestion is right, open the record and change it there. Documents already made keep the address they were made with.")
                  : adt("These lack something, or their parts contradict each other. Open the record and correct it.")}
              </p>
            </>
          )}

          {/* Its own scroll, so the button stays in sight */}
          <ul className="mt-2 max-h-[28rem] overflow-y-auto pe-2">
            {page.map((r) => (
              <li key={r.id} className="flex items-start gap-3 border-t border-slate-100 py-2 dark:border-gray-800">
                {show === "CHANGES" && (
                  <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-600" checked={ticked.includes(r.id)} disabled={busy}
                    aria-label={adt("Change the address of {name}", { name: r.name ?? r.code ?? "" })}
                    onChange={(e) => setTicked(e.target.checked ? [...ticked, r.id] : ticked.filter((id) => id !== r.id))} />
                )}
                <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1 md:grid-cols-2">
                  <div className="min-w-0">
                    {whose(r)}
                    <p className="break-words text-xs text-slate-500 dark:text-gray-400"><bdi>{r.address}</bdi></p>
                  </div>
                  {show === "CHANGES" ? (
                    <ul className="min-w-0 space-y-0.5">
                      {r.changes.map((c) => (
                        <li key={c.field} className="break-words text-xs text-slate-600 dark:text-gray-300">
                          {fieldText(c.field)}: {c.from ? <bdi className="text-slate-400 line-through dark:text-gray-500">{c.from}</bdi> : <span className="text-slate-400 dark:text-gray-500">{adt("empty")}</span>}
                          {" "}{arrow}{" "}<bdi className="font-medium text-slate-800 dark:text-white">{c.to}</bdi>
                          {" "}<span className={c.sure ? "text-slate-400 dark:text-gray-500" : "text-amber-700 dark:text-amber-300"}>({whyText(c)}{c.sure ? "" : `${comma} ${adt("check this one")}`})</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="min-w-0 break-words text-xs text-amber-700 dark:text-amber-300">{r.problems.map((p) => problemText(p, kind)).join(" · ")}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {rows.length > PAGE && (
            <div className="flex items-center gap-3 border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
              <span>{adt("{from} to {to} of {n}", { from: formatNumber(from + 1, 0), to: formatNumber(from + page.length, 0), n: formatNumber(rows.length, 0) })}</span>
              <button type="button" className={link} disabled={from === 0 || busy} onClick={() => setFrom(from - PAGE)}>{adt("Previous")}</button>
              <button type="button" className={link} disabled={from + PAGE >= rows.length || busy} onClick={() => setFrom(from + PAGE)}>{adt("Next")}</button>
            </div>
          )}
          {total > rows.length && rows.length > 0 && (
            <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{adt("Only the first {n} are listed; the others follow once these are done.", { n: formatNumber(rows.length, 0) })}</p>
          )}

          {message && <p role={message.bad ? "alert" : "status"} className={`mt-2 text-sm ${message.bad ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}>{message.text}</p>}

          {show === "CHANGES" && rows.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" disabled={chosen.length === 0 || busy} onClick={() => void save()}
                className="inline-flex h-9 items-center rounded-lg bg-cyan-600 px-4 text-sm font-medium text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? adt("Saving…") : adt("Change ticked addresses ({n})", { n: formatNumber(chosen.length, 0) })}
              </button>
              {sure.length > 0 && !allSure && (
                <button type="button" className={link} disabled={busy} onClick={() => setTicked([...new Set([...ticked, ...sure.map((r) => r.id)])])}>
                  {adt("Tick every sure one ({n})", { n: formatNumber(sure.length, 0) })}
                </button>
              )}
              {chosen.length > 0 && <button type="button" className={link} disabled={busy} onClick={() => setTicked([])}>{adt("Untick all")}</button>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
