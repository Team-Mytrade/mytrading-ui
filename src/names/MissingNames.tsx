import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { errorText } from "../access/accessApi";
import { usePermissions } from "../access/usePermissions";
import { useCompany } from "../company/companyApi";
import { formatNumber } from "../company/format";
import { MasterKind as Kind, masterLink } from "../smartchecks/masterLinks";
import { asksArabicNames, forgetArabicNames } from "./arabicNames";
import { mt } from "./missingNamesWords";

/**
 * Products, Customers, Vendors → records with a name in one language only (master.bilingual): one line, and on Fill in the
 * records with a box for the missing name. People type it or have AI suggest it, tick what is right and save: nothing is
 * saved by itself. For companies in the Gulf, and people who may change the list's records.
 */

type Missing = "ARABIC" | "ENGLISH";
interface Row { id: number; code: string | null; name: string; about: string | null }
interface Ai { ready: boolean; why: string | null; usedThisMonth: number; monthlyLimit: number | null }
interface View { arabic: number; english: number; rows: Row[]; ai: Ai | null }
interface Suggestions { names: { id: number; name: string | null; sure: boolean }[]; usedThisMonth: number; monthlyLimit: number | null }
interface Saved { saved: number; refused: { id: number; why: string }[] }
interface Entry { name: string; ticked: boolean; note?: string; warn?: boolean }

/** As many as one AI use takes. */
const PAGE = 40;
const MOST_SAVED = 100;

const aiText = (why: string | null): string | null => {
  switch (why) {
    case "NOT_SET_UP": return mt("AI isn't set up on this server, so names are typed by hand.");
    case "OFF": return mt("AI features are off for your company (Company Settings), so names are typed by hand.");
    case "USED_UP": return mt("This month's AI uses are used up, so names are typed by hand.");
    case "UNKNOWN": return mt("Whether AI can be used can't be checked right now.");
    default: return null;
  }
};

const refusedText = (why: string, missing: Missing): string => {
  switch (why) {
    case "NOT_ARABIC": return mt("Not saved: write it in Arabic letters");
    case "NOT_ENGLISH": return mt("Not saved: write it in English letters only");
    case "TOO_LONG": return mt("Not saved: too long");
    case "EMPTY": return missing === "ARABIC" ? mt("Not saved: the Arabic name is empty") : mt("Not saved: the English name is empty");
    default: return mt("Not saved: someone changed this record meanwhile");
  }
};

export default function MissingNames({ kind, onSaved }: { kind: Kind; onSaved: () => void }) {
  const { canUpdate } = usePermissions();
  const { company } = useCompany();
  const asked = canUpdate && asksArabicNames(company?.country);
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState<Missing>("ARABIC");
  const [from, setFrom] = useState(0);
  // By record: a record lacks one of the two only, so both tabs share them
  const [entries, setEntries] = useState<Record<number, Entry>>({});
  const [busy, setBusy] = useState<"suggest" | "save" | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [uses, setUses] = useState<{ used: number; limit: number } | null>(null);

  const load = useCallback(async (which: Missing | null) => {
    try {
      const { data } = await axios.get<View>(`/v1/api/common/${kind}/missing-names`, { params: which ? { missing: which } : {} });
      setView(data);
      return data;
    } catch {
      return null;
    }
  }, [kind]);

  useEffect(() => { if (asked) void load(null); }, [asked, load]);

  if (!asked || !view || (view.arabic + view.english === 0 && !message)) return null;

  const show = async (which: Missing) => {
    setMissing(which);
    setFrom(0);
    setMessage(null);
    if (!(await load(which))) setMessage({ text: mt("The names couldn't be read. Try again."), bad: true });
  };
  const toggle = () => {
    if (!open) void show(view.arabic > 0 ? "ARABIC" : "ENGLISH");
    setOpen(!open);
  };

  const rows = view.rows;
  const page = rows.slice(from, from + PAGE);
  const ticked = rows.filter((r) => entries[r.id]?.ticked && entries[r.id].name.trim());
  const empty = page.filter((r) => !entries[r.id]?.name.trim());
  const put = (id: number, entry: Entry) => setEntries((now) => ({ ...now, [id]: entry }));

  const suggest = async () => {
    setBusy("suggest");
    setMessage(null);
    try {
      const names = empty.map(({ id, name, about }) => ({ id, name, about }));
      const { data } = await axios.post<Suggestions>(`/v1/api/common/${kind}/missing-names/suggest`, { missing, names }, { quiet: true } as object);
      setEntries((now) => {
        const next = { ...now };
        for (const s of data.names) {
          // What was typed while waiting stays
          if (next[s.id]?.name.trim()) continue;
          next[s.id] = s.name
            ? { name: s.name, ticked: s.sure, note: s.sure ? mt("Suggested by AI") : mt("Suggested by AI: check the spelling"), warn: !s.sure }
            : { name: "", ticked: false, note: mt("No suggestion") };
        }
        return next;
      });
      setUses(data.monthlyLimit ? { used: data.usedThisMonth, limit: data.monthlyLimit } : null);
    } catch (err) {
      setMessage({ text: errorText(err, mt("The names couldn't be suggested. Try again.")), bad: true });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy("save");
    setMessage(null);
    let saved = 0;
    const refused: Saved["refused"] = [];
    let failed: string | null = null;
    try {
      for (let i = 0; i < ticked.length; i += MOST_SAVED) {
        const names = ticked.slice(i, i + MOST_SAVED).map((r) => ({ id: r.id, was: r.name, name: entries[r.id].name }));
        const { data } = await axios.put<Saved>(`/v1/api/common/${kind}/missing-names`, { missing, names }, { quiet: true } as object);
        saved += data.saved;
        refused.push(...data.refused);
      }
    } catch (err) {
      failed = errorText(err, mt("The names couldn't be saved. Try again."));
    }
    if (refused.length) {
      setEntries((now) => {
        const next = { ...now };
        for (const r of refused) next[r.id] = { name: now[r.id]?.name ?? "", ticked: false, note: refusedText(r.why, missing), warn: true };
        return next;
      });
    }
    if (saved > 0) {
      forgetArabicNames();
      onSaved();
      const now = await load(missing);
      if (now && from >= now.rows.length) setFrom(0);
    }
    setMessage(failed ? { text: saved > 0 ? `${mt("Saved: {n}.", { n: formatNumber(saved, 0) })} ${failed}` : failed, bad: true }
      : { text: refused.length ? mt("Saved: {n}. Not saved: {m}.", { n: formatNumber(saved, 0), m: formatNumber(refused.length, 0) }) : mt("Saved: {n}.", { n: formatNumber(saved, 0) }), bad: refused.length > 0 });
    setBusy(null);
  };

  const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs ${on
    ? "border-cyan-600 bg-cyan-600 text-white"
    : "border-slate-200 text-slate-600 hover:border-cyan-500 dark:border-gray-700 dark:text-gray-300"}`;
  const link = "text-xs text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
  const counts = [view.arabic > 0 && mt("without Arabic: {n}", { n: formatNumber(view.arabic, 0) }), view.english > 0 && mt("without English: {n}", { n: formatNumber(view.english, 0) })]
    .filter(Boolean).join(" · ");
  const why = view.ai ? aiText(view.ai.why) : null;
  const label = missing === "ARABIC" ? mt("Name in Arabic") : mt("Name in English");

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-missing-names={kind} aria-label={mt("Names in one language only")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{mt("Names in one language only")}</h2>
        <span className="text-xs text-slate-500 dark:text-gray-400">{counts || mt("Every record has both names.")}</span>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={toggle}>
          {open ? mt("Hide") : mt("Fill in")}
        </button>
      </div>
      {open && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            {([["ARABIC", view.arabic, mt("Without Arabic")], ["ENGLISH", view.english, mt("Without English")]] as [Missing, number, string][]).map(([which, n, text]) => (n > 0 || which === missing) && (
              <button key={which} type="button" className={chip(missing === which)} aria-pressed={missing === which} disabled={busy !== null} onClick={() => void show(which)}>
                {text} · {formatNumber(n, 0)}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
            {missing === "ARABIC" ? (view.ai?.ready ? mt("Type the Arabic name, or have it suggested, then tick what is right and save. It prints under the usual name on documents.")
              : mt("Type the Arabic name and save. It prints under the usual name on documents."))
              : mt("The English name becomes the usual name, and the Arabic one moves to Name in Arabic. Documents already made don't change.")}
            {kind !== "products" && ` ${mt("A company's legal name is on its trade licence or tax certificate: check it there.")}`}
          </p>
          {why && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400" data-missing-names-ai={view.ai?.why}>{why}</p>}

          {/* Its own scroll, so Save stays in sight */}
          <ul className="mt-2 max-h-[28rem] overflow-y-auto pe-2">
            {page.map((r) => {
              const entry = entries[r.id] ?? { name: "", ticked: false };
              return (
                <li key={r.id} className="grid items-start gap-x-4 gap-y-1 border-t border-slate-100 py-2 dark:border-gray-800 md:grid-cols-2">
                  <div className="min-w-0 self-center">
                    <Link to={masterLink(kind, r.id, r.name, canUpdate)} className="break-words text-sm text-cyan-700 hover:underline dark:text-cyan-400">
                      {r.code && <><bdi dir="ltr" className="font-semibold">{r.code}</bdi> · </>}<bdi>{r.name}</bdi>
                    </Link>
                    {r.about && <p className="text-xs text-slate-500 dark:text-gray-400"><bdi>{r.about}</bdi></p>}
                  </div>
                  <div className="flex min-w-0 items-start gap-3">
                    <input type="checkbox" className="mt-2.5 h-4 w-4 shrink-0 accent-cyan-600" checked={entry.ticked} disabled={!entry.name.trim() || busy !== null}
                      aria-label={mt("Save the name of {name}", { name: r.name })} onChange={(e) => put(r.id, { ...entry, ticked: e.target.checked })} />
                    <div className="min-w-0 flex-1">
                      <input type="text" value={entry.name} maxLength={kind === "customers" ? 150 : 200} disabled={busy === "save"}
                        dir={missing === "ARABIC" ? "rtl" : "ltr"} lang={missing === "ARABIC" ? "ar" : "en"} aria-label={`${label}: ${r.name}`} placeholder={label}
                        onChange={(e) => put(r.id, { name: e.target.value, ticked: e.target.value.trim() !== "" })}
                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
                      {entry.note && <p className={`mt-0.5 text-xs ${entry.warn ? "text-amber-700 dark:text-amber-300" : "text-slate-500 dark:text-gray-400"}`}>{entry.note}</p>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {rows.length > PAGE && (
            <div className="flex items-center gap-3 border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
              <span>{mt("{from} to {to} of {n}", { from: formatNumber(from + 1, 0), to: formatNumber(from + page.length, 0), n: formatNumber(missing === "ARABIC" ? view.arabic : view.english, 0) })}</span>
              <button type="button" className={link} disabled={from === 0 || busy !== null} onClick={() => setFrom(from - PAGE)}>{mt("Previous")}</button>
              <button type="button" className={link} disabled={from + PAGE >= rows.length || busy !== null} onClick={() => setFrom(from + PAGE)}>{mt("Next")}</button>
            </div>
          )}

          {message && <p role={message.bad ? "alert" : "status"} className={`mt-2 text-sm ${message.bad ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}>{message.text}</p>}

          {page.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" disabled={ticked.length === 0 || busy !== null} onClick={() => void save()}
                className="inline-flex h-9 items-center rounded-lg bg-cyan-600 px-4 text-sm font-medium text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
                {busy === "save" ? mt("Saving…") : mt("Save ticked names ({n})", { n: formatNumber(ticked.length, 0) })}
              </button>
              {view.ai?.ready && (
                <button type="button" disabled={empty.length === 0 || busy !== null} onClick={() => void suggest()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
                  <SparklesIcon className="h-4 w-4" />
                  {busy === "suggest" ? mt("Looking for names…") : mt("Suggest with AI ({n})", { n: formatNumber(empty.length, 0) })}
                </button>
              )}
              {view.ai?.ready && (
                <span className="text-xs text-slate-500 dark:text-gray-400">
                  {kind === "products" ? mt("One AI use. Only the names shown here, their category and brand go to the AI.") : kind === "vendors"
                    ? mt("One AI use. Only the names shown here and their country go to the AI.") : mt("One AI use. Only the names shown here go to the AI.")}
                  {uses && ` ${mt("AI uses this month: {used} of {limit}.", { used: uses.used, limit: uses.limit })}`}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
