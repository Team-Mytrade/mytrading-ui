import React, { useEffect, useState } from "react";
import axios from "axios";
import { language, t } from "../../i18n/i18n";
import { dateLabel, money } from "./invoiceShared";
import { BANK_API, PartyProposal } from "./bankShared";

// Bank line coding (smart check bank.line-coding): the server sends the account and counts, the wording is here so it reads in Arabic.

export interface LineCoding {
  lineId: number; accountId: number; accountCode: string; accountName: string; times: number; of: number; words: string[];
  smallest: number; largest: number; lastDate: string; lastDescription: string | null;
}
/** Whose money lines like it were before, and what this one would pay of theirs. */
export interface LineParty { lineId: number; times: number; of: number; lastDate: string; lastDescription: string | null; party: PartyProposal }
export interface BankCoding { on: boolean; lines: LineCoding[]; parties?: LineParty[] }
interface Learned { accounts: Map<number, LineCoding>; parties: Map<number, LineParty> }
const NOTHING: Learned = { accounts: new Map(), parties: new Map() };

const AR: Record<string, string> = {
  "Coded like this before: {account}, {times} of {of} lines like it": "رُمّزت أسطر مثله سابقًا: {account}، {times} من {of} أسطر مشابهة",
  "{smallest} to {largest}, last on {date}: {text}": "من {smallest} إلى {largest}، آخرها في {date}: {text}",
  "{amount}, last on {date}: {text}": "{amount}، آخرها في {date}: {text}",
  "Lines like it were from {name}: {times} of {of}": "أسطر مثله كانت من {name}: {times} من {of}",
  "Lines like it were paid to {name}: {times} of {of}": "أسطر مثله دُفعت إلى {name}: {times} من {of}",
  "Last on {date}: {text}": "آخرها في {date}: {text}",
  "From the receipts and payments lines like it were matched to in the last 12 months; fixed rules, nothing is sent to an AI. Check that it is theirs before you record it.":
    "من الإيصالات والمدفوعات التي طوبقت معها أسطر مشابهة في آخر 12 شهرًا؛ قواعد ثابتة، لا يُرسل شيء إلى ذكاء اصطناعي. تأكد أنه يخصهم قبل تسجيله.",
  "Post to {code}": "رحّل إلى {code}",
  "Post to {code} every time": "رحّل إلى {code} دائمًا",
  "From the company's own coding of lines like it in the last 12 months; fixed rules, nothing is sent to an AI.":
    "من ترميز الشركة نفسها لأسطر مشابهة في آخر 12 شهرًا؛ قواعد ثابتة، لا يُرسل شيء إلى ذكاء اصطناعي.",
};

/** Like t(), with bank line coding's own Arabic first. */
export const lc = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** Suggestions by statement line id; empty while loading, when the check is off or when they couldn't be read. */
export const useBankCoding = (bankAccountId: string | undefined, reload: unknown): Learned => {
  const [byLine, setByLine] = useState<Learned>(NOTHING);
  useEffect(() => {
    if (!bankAccountId) return;
    let live = true;
    axios.get<BankCoding>(`${BANK_API}/${bankAccountId}/coding`).then(
      (res) => {
        if (live) setByLine(res.data?.on ? { accounts: new Map(res.data.lines.map((c) => [c.lineId, c])), parties: new Map((res.data.parties ?? []).map((p) => [p.lineId, p])) } : NOTHING);
      },
      () => { if (live) setByLine(NOTHING); },
    );
    return () => { live = false; };
  }, [bankAccountId, reload]);
  return byLine;
};

/**
 * Under an open line: the account lines like it went to, with buttons that open the Post dialog filled in (once, or
 * every time: a bank rule with the words those lines share).
 */
export const LineCodingHint: React.FC<{
  coding: LineCoding;
  currency?: string | null;
  canPost: boolean;
  busy: boolean;
  onPost: (coding: LineCoding, everyTime: boolean) => void;
}> = ({ coding, currency, canPost, busy, onPost }) => {
  const account = `${coding.accountCode} ${coding.accountName}`;
  const same = Math.abs(coding.largest - coding.smallest) < 0.005;
  const text = coding.lastDescription || "—";
  return (
    <span className="mt-1 block text-slate-600" data-testid="line-coding" title={lc("From the company's own coding of lines like it in the last 12 months; fixed rules, nothing is sent to an AI.")}>
      {lc("Coded like this before: {account}, {times} of {of} lines like it", { account, times: coding.times, of: coding.of })}
      <span className="block text-[11px] text-slate-500">
        {same
          ? lc("{amount}, last on {date}: {text}", { amount: money(coding.smallest, currency), date: dateLabel(coding.lastDate), text })
          : lc("{smallest} to {largest}, last on {date}: {text}", { smallest: money(coding.smallest, currency), largest: money(coding.largest, currency), date: dateLabel(coding.lastDate), text })}
      </span>
      {canPost && (
        <span className="mt-1 flex flex-wrap gap-1.5">
          <button type="button" disabled={busy} onClick={() => onPost(coding, false)}
            className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] text-cyan-800 hover:bg-cyan-100 disabled:opacity-60">
            {lc("Post to {code}", { code: coding.accountCode })}
          </button>
          {coding.words.length > 0 && (
            <button type="button" disabled={busy} onClick={() => onPost(coding, true)}
              className="rounded-full border border-cyan-200 bg-white px-2 py-0.5 text-[11px] text-cyan-800 hover:bg-cyan-50 disabled:opacity-60">
              {lc("Post to {code} every time", { code: coding.accountCode })}
            </button>
          )}
        </span>
      )}
    </span>
  );
};

// A Latin name inside Arabic text keeps its own direction
const apart = (text: string) => `\u2068${text}\u2069`;

/** Under an open line that names nobody: the customer or vendor lines like it belonged to, with the button that records it. */
export const LinePartyHint: React.FC<{ found: LineParty; label: string; canRecord: boolean; busy: boolean; onRecord: () => void }> = ({ found, label, canRecord, busy, onRecord }) => (
  <span className="mt-1 block text-slate-600" data-testid="line-party"
    title={lc("From the receipts and payments lines like it were matched to in the last 12 months; fixed rules, nothing is sent to an AI. Check that it is theirs before you record it.")}>
    {lc(found.party.kind === "RECEIPT" ? "Lines like it were from {name}: {times} of {of}" : "Lines like it were paid to {name}: {times} of {of}",
      { name: apart(found.party.partyName), times: found.times, of: found.of })}
    <span className="block text-[11px] text-slate-500">{lc("Last on {date}: {text}", { date: dateLabel(found.lastDate), text: apart(found.lastDescription || "—") })}</span>
    {canRecord && (
      <button type="button" disabled={busy} onClick={onRecord}
        className="mt-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-start text-[11px] text-emerald-800 hover:bg-emerald-100 disabled:cursor-default disabled:opacity-60">
        {label}
      </button>
    )}
  </span>
);
