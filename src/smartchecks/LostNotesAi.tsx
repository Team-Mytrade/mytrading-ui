import { useEffect, useState, type ReactNode } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { formatDate } from "../company/format";
import { SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { ToasterService } from "../Services/ToasterService";
import { NOTE } from "./FoldBox";
import { st } from "./smartCheckWords";

/**
 * The AI part of crm.lost-reasons: the notes of deals lost lately that the fixed words find no theme in, sorted with AI into the
 * same themes (one AI use). Each theme comes with the note's own words, checked on the server. Only the notes are sent; nothing
 * is saved or changed. The result stays for this browser session, so a reload doesn't spend another use.
 */

interface Sorted { id: number; name: string | null; on: string; ownerName: string | null; note: string; themes: string[]; quote: string }
interface Reading { read: number; counts: { theme: string; count: number }[]; deals: Sorted[]; nothing: number; warnings: string[]; usedThisMonth: number; monthlyLimit: number | null }

const API = "/v1/api/crm/report-center/win-loss/themes/ai";
const KEPT = "lostThemes.ai";
const LINK = "text-start font-medium text-cyan-700 underline dark:text-cyan-400";

const readKept = (count: number): Reading | null => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as { count: number; reading: Reading } | null;
    // Only while the same notes wait: a new lost deal asks again
    return kept && kept.count === count && Array.isArray(kept.reading?.deals) ? kept.reading : null;
  } catch {
    return null;
  }
};

/** count: notes waiting; themeName: a theme's words; canOpen: may open a deal. */
export default function LostNotesAi({ count, themeName, canOpen }: { count: number; themeName: (theme: string) => string; canOpen: boolean }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(() => readKept(count));
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    axios.get<{ ready: boolean }>(API).then((r) => { if (current) setReady(r.data.ready); }).catch(() => undefined);
    return () => { current = false; };
  }, []);

  if (!ready && !reading) return null;

  const sort = async () => {
    setBusy(true);
    try {
      const r = (await axios.post<Reading>(API)).data;
      setReading(r);
      try {
        sessionStorage.setItem(KEPT, JSON.stringify({ count, reading: r }));
      } catch {
        // Kept until the page is opened again
      }
    } catch (err) {
      const said = axios.isAxiosError(err) ? err.response?.data?.error ?? err.response?.data?.message : null;
      ToasterService.error(st("The notes couldn't be sorted with AI"), typeof said === "string" ? said : "");
    } finally {
      setBusy(false);
    }
  };

  const deal = (d: Sorted): ReactNode => (
    <li key={d.id} className="break-words text-xs text-slate-600 dark:text-gray-300">
      {canOpen ? <Link to={`/opportunities?editId=${d.id}`} className={LINK}><bdi>{d.name || `#${d.id}`}</bdi></Link> : <bdi>{d.name || `#${d.id}`}</bdi>}
      {" · "}{formatDate(d.on)}
      {d.ownerName && <> · <bdi>{d.ownerName}</bdi></>}
      <span className="block text-slate-500 dark:text-gray-400"><bdi>“{d.quote}”</bdi></span>
    </li>
  );

  return (
    <div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-lost-notes-ai>
      {!reading ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-60 text-xs text-slate-600 dark:text-gray-300">
            {st("Notes the fixed words can't sort: {n}. AI can sort them into the same reasons, with each note's own words. Only the notes are sent, without e-mail addresses or phone numbers; never the deal, customer or sales person.", { n: count })}
          </p>
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void sort()}>{busy ? st("Sorting…") : st("Sort with AI")}</button>
        </div>
      ) : (
        <>
          <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{st("Sorted by AI: {n} of {t} notes", { n: reading.deals.length, t: reading.read })}</h3>
          {reading.counts.length === 0 ? <p className={NOTE}>{st("AI found no reason in these notes.")}</p> : (
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {reading.counts.map((c) => (
                <li key={c.theme} className="py-1.5 text-xs text-slate-600 dark:text-gray-300" data-lost-ai-theme={c.theme}>
                  <button type="button" className={LINK} aria-expanded={open === c.theme} onClick={() => setOpen(open === c.theme ? null : c.theme)}>
                    {st("{t}: {n}", { t: themeName(c.theme), n: c.count })}
                  </button>
                  {open === c.theme && (
                    <ul className="mt-1 space-y-1 border-s-2 border-slate-200 ps-3 dark:border-gray-700">{reading.deals.filter((d) => d.themes.includes(c.theme)).map(deal)}</ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className={`${NOTE} mt-2 space-y-1`}>
            {reading.nothing > 0 && <p>{st("Notes with no reason AI could show in their words: {n}.", { n: reading.nothing })}</p>}
            {reading.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-300"><bdi>{w}</bdi></p>)}
            <p>{st("Read by AI from the notes of the last 90 days and not added to the table above: check before acting on it. Nothing was saved.")}</p>
          </div>
        </>
      )}
    </div>
  );
}
