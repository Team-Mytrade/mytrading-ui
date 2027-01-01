import { useEffect, useState } from "react";
import axios from "axios";
import { companyCurrency, formatDate, formatDateTime, formatMoney } from "../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { ToasterService } from "../Services/ToasterService";
import { st } from "./smartCheckWords";
import PromisesToRead, { type PromiseReading, type Unread } from "./PromisesToRead";

/**
 * Collections → promises to pay found in messages and call notes (ar.promises) that nobody has logged yet. Log opens the
 * day and amount to check first; the promise is logged at the time of the message, so it leaves the list. Shows nothing
 * while the check is off, for someone who may not read CRM, or when there is nothing to log.
 */

interface Row {
  id: number; customerId: number; customerName: string | null; type: string; by: string | null; saidAt: string; sentence: string;
  day: string | null; about: boolean; passed: boolean; amount: number | null; otherCurrency: boolean; ai?: boolean; warnings?: string[];
}
interface View { on: boolean; chatsRead: boolean; more: boolean; promises: Row[]; toRead?: Unread[] }

const API = "/v1/api/crm/communications";
const HIDDEN = "promisesFound.hidden";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TYPES: Record<string, string> = { CALL: "Call", MEETING: "Meeting", EMAIL: "Email", WHATSAPP: "WhatsApp" };

const keyOf = (r: Row) => `${r.ai ? "ai|" : ""}${r.id}|${r.saidAt}`;
const AI_READ = "promisesFound.ai";
// What was read with AI stays for this browser session: a reload doesn't spend another AI use
const readAi = (): Row[] => {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(AI_READ) ?? "[]");
    return Array.isArray(kept) ? (kept as Row[]).filter((r) => r && typeof r.id === "number" && r.ai) : [];
  } catch {
    return [];
  }
};
const keepAi = (rows: Row[]) => {
  try {
    sessionStorage.setItem(AI_READ, JSON.stringify(rows.slice(-50)));
  } catch {
    // Kept until the page is opened again
  }
};

const readHidden = (): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? "[]");
    return Array.isArray(kept) ? kept.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
};

/** refresh: read again whenever it changes. canLog: may log a promise (CRM create too). owed: what each customer owes late, as text. */
export default function PromisesFound({ refresh, canLog, owed, onLogged }: { refresh: unknown; canLog: boolean; owed: (customerId: number) => string | null; onLogged: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [hidden, setHidden] = useState(readHidden);
  const [draft, setDraft] = useState<{ key: string; amount: string; date: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  // Promises read with AI, shown with the others until logged
  const [aiRows, setAiRowsNow] = useState<Row[]>(readAi);
  const setAiRows = (next: (rows: Row[]) => Row[]) => setAiRowsNow((rows) => { const n = next(rows); keepAi(n); return n; });

  useEffect(() => {
    let current = true;
    axios.get<View>(`${API}/payment-promises`).then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [refresh]);

  useEffect(() => {
    let current = true;
    if (canLog) axios.get<{ ready: boolean }>(`${API}/payment-promises/ai`).then((r) => { if (current) setAiReady(r.data.ready); }).catch(() => undefined);
    return () => { current = false; };
  }, [canLog]);

  if (!view?.on) return null;
  // Only while that message still waits: once a promise is logged from it, it is gone
  const rows = [...view.promises, ...aiRows.filter((a) => (view.toRead ?? []).some((u) => u.id === a.id))]
    .filter((r) => !hidden.includes(keyOf(r)));
  const toRead = aiReady && canLog ? (view.toRead ?? []).filter((u) => !aiRows.some((a) => a.id === u.id)) : [];
  if (rows.length === 0 && view.chatsRead && toRead.length === 0) return null;

  const fromAi = (u: Unread, r: PromiseReading) => setAiRows((a) => [...a.filter((x) => x.id !== u.id), {
    id: u.id, customerId: u.customerId, customerName: u.customerName, type: u.type, by: r.by, saidAt: r.saidAt ?? u.saidAt, sentence: r.quote ?? u.words,
    day: r.day, about: false, passed: r.passed, amount: r.amount, otherCurrency: r.otherCurrency, ai: true, warnings: r.warnings,
  }]);

  const hide = (r: Row) => {
    // The newest 200 are enough: the server looks two weeks back
    const next = [...hidden, keyOf(r)].slice(-200);
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN, JSON.stringify(next));
    } catch {
      // Hidden until the page is opened again
    }
  };

  const save = async (r: Row) => {
    if (!draft) return;
    const amount = Number(draft.amount.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0 || !draft.date) {
      ToasterService.error(st("Enter the amount and the day."));
      return;
    }
    setBusy(true);
    try {
      await axios.post(API, {
        type: r.type, subject: st("Promise to pay"), notes: r.by ? `${r.by}: ${r.sentence}` : r.sentence, communicationTime: r.saidAt,
        promisedAmount: amount, promisedDate: draft.date,
      }, { params: { customerId: r.customerId } });
      ToasterService.success(st("Promise logged"));
      setDraft(null);
      setAiRows((a) => a.filter((x) => keyOf(x) !== keyOf(r)));
      onLogged();
    } catch (err) {
      const said = axios.isAxiosError(err) ? err.response?.data?.error ?? err.response?.data?.message : null;
      ToasterService.error(st("The promise could not be logged"), typeof said === "string" ? said : "");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${CARD} p-4`} data-smart-check="promises-found" aria-label={st("Promises found in messages")}>
      <h2 className={CARD_TITLE}>{st("Promises found in messages")}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {st("What customers wrote, or colleagues noted, in the last 14 days that reads like a promise to pay and isn't logged yet. Found by fixed rules: check the day and the amount before you log it.")}
        {view.more && ` ${st("There were more messages than are searched; the oldest were left out.")}`}
      </p>
      {!view.chatsRead && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300" role="alert">{st("WhatsApp and email conversations couldn't be searched right now; only call and meeting notes were.")}</p>
      )}
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
        {rows.map((r) => {
          const open = draft?.key === keyOf(r);
          const late = owed(r.customerId);
          return (
            <li key={keyOf(r)} className="py-3">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">{r.customerName ?? `#${r.customerId}`}</p>
                  <p className="break-words text-sm text-slate-700 dark:text-gray-200"><bdi>“{r.sentence}”</bdi></p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {[r.by, st(TYPES[r.type] ?? "Note"), formatDateTime(r.saidAt), r.ai ? st("Read by AI: check it") : null].filter(Boolean).join(" · ")}
                  </p>
                  {r.warnings?.map((w) => <p key={w} className="text-xs text-amber-700 dark:text-amber-300"><bdi>{w}</bdi></p>)}
                </div>
                <div className="text-end text-sm text-slate-700 dark:text-gray-200">
                  <span className="font-semibold">{!r.day ? st("No day given") : r.about ? st("About {date}", { date: formatDate(r.day) }) : formatDate(r.day)}</span>
                  {r.passed && <span className="block text-xs text-rose-600 dark:text-rose-400">{st("That day has passed")}</span>}
                  <span className="block text-xs text-slate-500 dark:text-gray-400">
                    {r.amount != null ? <bdi dir="ltr">{formatMoney(r.amount, companyCurrency())}</bdi> : r.otherCurrency ? st("In another currency") : st("No amount written")}
                  </span>
                </div>
                {!open && (
                  <div className="flex flex-wrap gap-2">
                    {canLog && (
                      <button type="button" className={PRIMARY_BUTTON} disabled={busy}
                        onClick={() => setDraft({ key: keyOf(r), amount: r.amount != null ? String(r.amount) : "", date: r.day ?? "" })}>{st("Log it")}</button>
                    )}
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => hide(r)}>{st("Not a promise")}</button>
                  </div>
                )}
              </div>
              {open && draft && (
                <div className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3 dark:bg-[#222222] md:grid-cols-3">
                  <div>
                    <label className={LABEL} htmlFor="pf-amount">{`${st("Amount")} (${companyCurrency()})`}</label>
                    <input id="pf-amount" className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
                    {late && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{st("Overdue now:")} <bdi dir="ltr">{late}</bdi></p>}
                  </div>
                  <div>
                    <label className={LABEL} htmlFor="pf-date">{st("Will pay by")}</label>
                    <input id="pf-date" type="date" className={INPUT} min={r.saidAt.slice(0, 10)} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
                  </div>
                  <div className="flex items-end justify-end gap-2">
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{st("Cancel")}</button>
                    <button type="button" className={`${PRIMARY_BUTTON} whitespace-nowrap`} disabled={busy} onClick={() => save(r)}>{st("Log the promise")}</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {toRead.length > 0 && <PromisesToRead rows={toRead} onPromise={fromAi} />}
    </section>
  );
}
