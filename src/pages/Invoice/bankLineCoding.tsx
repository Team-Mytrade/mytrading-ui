import React, { useEffect, useState } from "react";
import axios from "axios";
import { language, t } from "../../i18n/i18n";
import { dateLabel, money } from "./invoiceShared";
import { BANK_API } from "./bankShared";

// Bank line coding (smart check bank.line-coding): the server sends the account and counts, the wording is here so it reads in Arabic.

export interface LineCoding {
  lineId: number; accountId: number; accountCode: string; accountName: string; times: number; of: number; words: string[];
  smallest: number; largest: number; lastDate: string; lastDescription: string | null;
}
export interface BankCoding { on: boolean; lines: LineCoding[] }

const AR: Record<string, string> = {
  "Coded like this before: {account}, {times} of {of} lines like it": "رُمّزت أسطر مثله سابقًا: {account}، {times} من {of} أسطر مشابهة",
  "{smallest} to {largest}, last on {date}: {text}": "من {smallest} إلى {largest}، آخرها في {date}: {text}",
  "{amount}, last on {date}: {text}": "{amount}، آخرها في {date}: {text}",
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
export const useBankCoding = (bankAccountId: string | undefined, reload: unknown): Map<number, LineCoding> => {
  const [byLine, setByLine] = useState<Map<number, LineCoding>>(new Map());
  useEffect(() => {
    if (!bankAccountId) return;
    let live = true;
    axios.get<BankCoding>(`${BANK_API}/${bankAccountId}/coding`).then(
      (res) => { if (live) setByLine(new Map((res.data?.on ? res.data.lines : []).map((c) => [c.lineId, c]))); },
      () => { if (live) setByLine(new Map()); },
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
