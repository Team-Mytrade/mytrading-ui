import React, { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { ArrowPathIcon, BuildingLibraryIcon, ClockIcon, LinkIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { formatDateTime } from "../../company/format";
import { apiError, dateLabel, money } from "./invoiceShared";
import { BANK_API } from "./bankShared";
import { t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

// Bank & Cash → Reconcile, the account's live bank feed (backlog 7.1.5). A finance admin connects it with the bank's
// consent; then the bank's booked transactions come in by themselves each day (and on Fetch now) and Auto-match runs.
// Until a provider is contracted the server's mock bank answers, with MyTrading's own test consent screen.

const QUIET = { quiet: true } as object;
const SMALL = "flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium disabled:opacity-50";

interface Feed {
  bankAccountId: number; available: boolean; configured: boolean; provider: string; status: string | null; providerAccountName?: string | null;
  consentExpiresAt?: string | null; fetchFrom?: string | null; lastFetchedAt?: string | null; lastBookedDate?: string | null; failures: number;
  lastError?: string | null; bankBalance?: number | null; bankBalanceAt?: string | null; statementBalance?: number | null; statementBalanceDate?: string | null;
  connectedBy?: string | null; connectedAt?: string | null;
}
interface ProviderAccount { id: string; name: string; iban?: string | null; accountNumber?: string | null; currency?: string | null }
interface Connect { state: string; method: "MOCK" | "REDIRECT"; url?: string | null; bankName?: string | null }
interface Fetched { imported: number; duplicates: number; pending: number; otherCurrency: number; autoMatch?: { matched: number } | null; feed: Feed }
interface Complete { feed: Feed; choose: ProviderAccount[]; fetched?: Fetched | null }
interface Read { fetchedAt: string; trigger: "CONNECT" | "MANUAL" | "DAILY"; ok: boolean; imported: number; duplicates: number; pending: number; otherCurrency: number; matched: number; error?: string | null }

const TRIGGER: Record<string, string> = { CONNECT: "On connecting", MANUAL: "Fetch now", DAILY: "Daily" };
const DAY_MS = 86400000;

const fetchedText = (f: Fetched) => {
  const parts = [t("{count} new lines from the bank", { count: String(f.imported) })];
  if (f.autoMatch && f.autoMatch.matched > 0) parts.push(t("{count} matched", { count: String(f.autoMatch.matched) }));
  if (f.pending > 0) parts.push(t("{count} not booked yet", { count: String(f.pending) }));
  if (f.otherCurrency > 0) parts.push(t("{count} in another currency left out", { count: String(f.otherCurrency) }));
  return parts.join(" · ");
};

const BankFeedPanel: React.FC<{ bankAccountId: string; currency?: string | null; onFetched: () => void }> = ({ bankAccountId, currency, onFetched }) => {
  const { access } = useContext(AuthContext);
  const canAdmin = access?.superAdmin || hasPermission(access, "INVOICE:ADMIN");
  const { canUpdate } = usePermissions();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Connect | null>(null);
  const [choose, setChoose] = useState<{ state: string; accounts: ProviderAccount[] } | null>(null);
  const [picked, setPicked] = useState("");
  const [reads, setReads] = useState<Read[] | null>(null);

  const loadReads = useCallback(async () => {
    try {
      setReads((await axios.get<Read[]>(`${BANK_API}/${bankAccountId}/feed/history`, QUIET)).data);
    } catch {
      setReads([]);
    }
  }, [bankAccountId]);
  const toggleReads = () => (reads ? setReads(null) : loadReads());

  const load = useCallback(async () => {
    try {
      setFeed((await axios.get<Feed>(`${BANK_API}/${bankAccountId}/feed`, QUIET)).data);
    } catch {
      setFeed(null);
    }
  }, [bankAccountId]);
  useEffect(() => { load(); }, [load]);

  const act = async <T,>(work: () => Promise<T>, failed: string) => {
    setBusy(true);
    try {
      return await work();
    } catch (err) {
      ToasterService.error(t(apiError(err, failed)));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const connect = () => act(async () => {
    const { data } = await axios.post<Connect>(`${BANK_API}/${bankAccountId}/feed/connect`, undefined, QUIET);
    if (data.method === "REDIRECT" && data.url) {
      window.location.assign(data.url);
      return;
    }
    setAsking(data);
  }, "The bank could not be asked");

  const finished = (data: Complete, state: string) => {
    setFeed(data.feed);
    if (data.choose.length > 0) {
      setChoose({ state, accounts: data.choose });
      setPicked("");
      return;
    }
    setChoose(null);
    ToasterService.success(t("Connected to the bank"), data.fetched ? fetchedText(data.fetched) : undefined);
    if (reads) loadReads();
    onFetched();
  };

  const answer = (allow: boolean) => {
    const state = asking?.state;
    if (!state) return;
    setAsking(null);
    act(async () => {
      const { data } = await axios.post<Complete>(`${BANK_API}/${bankAccountId}/feed/complete`, { state, code: allow ? "mock-ok" : "mock-refused" }, QUIET);
      finished(data, state);
    }, "The account could not be connected");
  };

  const pickAccount = () => {
    if (!choose || !picked) return;
    act(async () => {
      const { data } = await axios.post<Complete>(`${BANK_API}/${bankAccountId}/feed/complete`, { state: choose.state, providerAccountId: picked }, QUIET);
      finished(data, choose.state);
    }, "The account could not be connected");
  };

  const fetchNow = () => act(async () => {
    const { data } = await axios.post<Fetched>(`${BANK_API}/${bankAccountId}/feed/fetch`, undefined, QUIET);
    setFeed(data.feed);
    ToasterService.success(t("Bank read"), fetchedText(data));
    onFetched();
  }, "The bank could not be read").then(() => { load(); if (reads) loadReads(); });

  const disconnect = async () => {
    if (!await askConfirm(t("Disconnect the bank feed? Nothing more comes in by itself; the lines already there stay."))) return;
    act(async () => {
      setFeed((await axios.delete<Feed>(`${BANK_API}/${bankAccountId}/feed`, QUIET)).data);
      ToasterService.success(t("Bank feed disconnected"));
    }, "The bank feed could not be disconnected");
  };

  if (!feed || !feed.available) return null;
  const status = feed.status;
  const connected = status === "CONNECTED";
  const ended = status === "CONSENT_ENDED";
  const daysLeft = feed.consentExpiresAt ? Math.floor((new Date(feed.consentExpiresAt).getTime() - Date.now()) / DAY_MS) : null;
  const ending = connected && daysLeft != null && daysLeft <= 7;
  const difference = feed.bankBalance != null && feed.statementBalance != null ? feed.bankBalance - feed.statementBalance : null;

  return (
    <section className={`rounded-xl border px-4 py-3 text-sm ${ended || ending || (connected && feed.failures > 0) ? "border-amber-200 bg-amber-50/60" : "border-slate-200 bg-white"}`} data-bank-feed={status ?? "NONE"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <BuildingLibraryIcon className="mt-0.5 h-5 w-5 shrink-0 text-cyan-600" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-semibold text-slate-800">
              {t("Bank feed")}:{" "}
              {connected ? t("connected to {name}", { name: feed.providerAccountName ?? "" })
                : ended ? t("the bank's consent has ended")
                  : t("not connected")}
              {feed.provider === "MOCK" && (connected || ended) && <span className="ms-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{t("Test bank")}</span>}
            </p>
            {connected ? (
              <p className="text-xs text-slate-600" data-bank-feed-state>
                {feed.lastFetchedAt ? t("Last read {when}", { when: formatDateTime(feed.lastFetchedAt) }) : t("Not read yet")}
                {feed.lastBookedDate && <> · {t("transactions up to {day}", { day: dateLabel(feed.lastBookedDate) })}</>}
                {" · "}{t("read again by itself every day")}
                {feed.consentExpiresAt && <> · {t("consent until {day}", { day: dateLabel(feed.consentExpiresAt.slice(0, 10)) })}</>}
              </p>
            ) : ended ? (
              <p className="text-xs text-slate-600">{t("Nothing comes in until the account is reconnected. The lines already there stay.")}</p>
            ) : (
              <p className="text-xs text-slate-600">
                {t("Connect it, and the bank's transactions come in by themselves every day, without importing statements.")}
                {!feed.configured && canAdmin && <span className="ms-1 text-amber-700">{t("Bank feeds aren't set up on this server yet; ask your administrator.")}</span>}
              </p>
            )}
            {connected && feed.failures > 0 && feed.lastError && (
              <p className="text-xs font-medium text-amber-800" data-bank-feed-error>
                {t(feed.lastError)}{feed.failures > 1 && <> ({t("{count} reads failed in a row", { count: String(feed.failures) })})</>}
              </p>
            )}
            {ending && (
              <p className="text-xs font-medium text-amber-800" data-bank-feed-ending>
                {daysLeft! <= 0 ? t("The bank's consent ends today; renew it so the transactions keep coming in.")
                  : t("The bank's consent ends in {count} days; renew it so the transactions keep coming in.", { count: String(daysLeft) })}
              </p>
            )}
            {connected && feed.bankBalance != null && (
              <p className="text-xs text-slate-600" data-bank-feed-balance>
                {t("The bank's balance")}: <b dir="ltr">{money(feed.bankBalance, currency)}</b>
                {feed.statementBalance != null && (
                  <> · {t("the statement's last balance {amount} on {day}", { amount: money(feed.statementBalance, currency), day: dateLabel(feed.statementBalanceDate) })}
                    {difference != null && Math.abs(difference) >= 0.005 && <span className="ms-1 text-amber-700">({t("today's transactions not booked yet, or lines missing")})</span>}
                  </>
                )}
              </p>
            )}
            {connected && <p className="text-[11px] text-slate-500">{t("Importing a statement as well can bring the same transactions in twice.")}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connected && canUpdate && (
            <button type="button" onClick={fetchNow} disabled={busy} className={`${SMALL} border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100`} data-bank-feed-fetch>
              <ArrowPathIcon className="h-4 w-4" /> {t("Fetch now")}
            </button>
          )}
          {(!connected || ending) && canAdmin && feed.configured && !choose && (
            <button type="button" onClick={connect} disabled={busy} className={`${SMALL} border-cyan-600 bg-cyan-600 text-white hover:bg-cyan-700`} data-bank-feed-connect>
              <LinkIcon className="h-4 w-4" /> {t(ending ? "Renew the consent" : ended ? "Reconnect the account" : "Connect to the bank")}
            </button>
          )}
          {status && status !== "CONNECTING" && (
            <button type="button" onClick={toggleReads} className={`${SMALL} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`} aria-expanded={!!reads} data-bank-feed-history-toggle>
              <ClockIcon className="h-4 w-4" /> {t(reads ? "Hide reads" : "Reads")}
            </button>
          )}
          {(connected || ended) && canAdmin && (
            <button type="button" onClick={disconnect} disabled={busy} className={`${SMALL} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`} data-bank-feed-disconnect>
              {t("Disconnect the feed")}
            </button>
          )}
        </div>
      </div>

      {reads && (
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200" data-bank-feed-history>
          {reads.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">{t("The bank hasn't been read yet.")}</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-1.5 text-start font-medium">{t("When")}</th>
                  <th className="px-3 py-1.5 text-start font-medium">{t("How")}</th>
                  <th className="px-3 py-1.5 text-start font-medium">{t("Result")}</th>
                </tr>
              </thead>
              <tbody>
                {reads.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100" data-bank-feed-read={r.ok ? "ok" : "failed"}>
                    <td className="whitespace-nowrap px-3 py-1.5 text-slate-700">{formatDateTime(r.fetchedAt)}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{t(TRIGGER[r.trigger] ?? r.trigger)}</td>
                    <td className={`px-3 py-1.5 ${r.ok ? "text-slate-700" : "font-medium text-amber-800"}`}>
                      {r.ok ? fetchedText({ imported: r.imported, duplicates: r.duplicates, pending: r.pending, otherCurrency: r.otherCurrency, autoMatch: { matched: r.matched }, feed })
                        : t(r.error ?? "Failed")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {choose && (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3" data-bank-feed-choose>
          <p className="text-xs font-semibold text-slate-700">{t("Which of the accounts you shared is this one?")}</p>
          {choose.accounts.map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name="feed-account" value={a.id} checked={picked === a.id} onChange={() => setPicked(a.id)} />
              <span>{a.name}</span>
              <span className="text-xs text-slate-500" dir="ltr">{[a.iban, a.accountNumber, a.currency].filter(Boolean).join(" · ")}</span>
            </label>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={pickAccount} disabled={busy || !picked} className={`${SMALL} border-cyan-600 bg-cyan-600 text-white hover:bg-cyan-700`} data-bank-feed-pick>{t("Use this account")}</button>
            <button type="button" onClick={() => setChoose(null)} className={`${SMALL} border-slate-300 bg-white text-slate-700`}>{t("Cancel")}</button>
          </div>
        </div>
      )}

      {asking && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" data-bank-feed-consent>
          <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("Test bank (no real bank is asked)")}</p>
              <p className="mt-1 text-base font-semibold text-slate-900">{asking.bankName || t("Your bank")}</p>
            </div>
            <p className="text-sm text-slate-700">{t("MyTrading asks to read this account's transactions and balance for 90 days. It can't move money.")}</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => answer(false)} className={`${SMALL} border-slate-300 bg-white text-slate-700`} data-bank-feed-refuse>{t("Refuse")}</button>
              <button type="button" onClick={() => answer(true)} className={`${SMALL} border-cyan-600 bg-cyan-600 text-white hover:bg-cyan-700`} data-bank-feed-allow>{t("Allow")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default BankFeedPanel;
