import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { AlertTriangle, LifeBuoy, RotateCcw, Send, Sparkles } from "lucide-react";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { said, ta } from "./portalAssistantWords";

// Customer portal → Ask (portal.assistant): the customer asks about its own account in its own words. The server looks
// only at what this portal already shows, holds back an answer whose numbers aren't in it, and changes nothing. The tab
// shows only while the company has switched it on.

export const ASSISTANT_API = "/v1/api/invoice/portal/assistant";
const MOST_LETTERS = 500;
const EARLIER = 4;

/** answer null: it couldn't be answered for certain. lookedAt: the parts of the account it was answered from. */
interface Answer { answer: string | null; lookedAt: string[] }
interface Turn { id: number; question: string; answer?: Answer; error?: string }

/** Where each part is seen in the portal; rebates have no tab. */
const PARTS: Record<string, string> = {
  INVOICES: "Invoices", PAYMENTS: "Payments", CREDITS: "Credit notes", STATEMENT: "Statement", ORDERS: "My orders",
};

const EXAMPLES = [
  "How much do I owe, and what is overdue?",
  "Where is my last order?",
  "Did you receive my last payment?",
  "What is left to reach my next rebate?",
];

/** tabs: those the portal shows now, so no answer leads to one that isn't there. */
export default function PortalAssistant({ company, tabs, onOpen }: { company: string; tabs: string[]; onOpen: (tab: string) => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (turns.length > 0) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns]);

  const ask = async (text: string, before: Turn[] = turns) => {
    const q = text.trim();
    if (!q || busy) return;
    // The server keeps nothing between questions: the last answers go along, so "and when is it due?" is understood
    const earlier = before.filter((turn) => turn.answer?.answer).slice(-EARLIER)
      .map((turn) => ({ question: turn.question, answer: turn.answer!.answer }));
    const id = nextId.current++;
    setTurns([...before, { id, question: q }]);
    setQuestion("");
    setBusy(true);
    const settle = (result: Partial<Turn>) => setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)));
    try {
      const { data } = await axios.post<Answer>(ASSISTANT_API, { question: q, earlier }, { quiet: true } as object);
      settle({ answer: { answer: data?.answer || null, lookedAt: data?.lookedAt ?? [] } });
    } catch (err) {
      settle({ error: said(errorText(err, "")) });
    } finally {
      setBusy(false);
    }
  };

  const support = (
    <button type="button" className={SECONDARY_BUTTON} onClick={() => onOpen("SUPPORT")}><LifeBuoy className="h-4 w-4" /> {ta("Ask us under Support")}</button>
  );

  return (
    <div className={`${CARD} space-y-4 p-4`} data-portal-assistant>
      <div>
        <h2 className={`${CARD_TITLE} flex items-center gap-2`}><Sparkles className="h-4 w-4 text-cyan-700 dark:text-cyan-300" /> {ta("Ask about your account")}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">
          {ta("Ask about your orders, invoices, payments, statement or rebates. AI answers from your own account only and can't change anything.")}
        </p>
      </div>

      {turns.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <button key={e} type="button" className={`${SECONDARY_BUTTON} text-start`} disabled={busy} onClick={() => void ask(ta(e))}>{ta(e)}</button>
          ))}
        </div>
      )}

      {turns.length > 0 && (
        <div className="flex flex-col gap-3" aria-live="polite">
          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-2" data-turn>
              <div className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-ee-sm bg-cyan-700 px-4 py-2 text-sm text-white" dir="auto">{turn.question}</div>
              {turn.answer?.answer ? (
                <div className="max-w-[92%] space-y-3 self-start rounded-2xl rounded-es-sm bg-slate-50 px-4 py-3 dark:bg-[#222222]" data-answer>
                  <div className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-800 dark:text-gray-100" dir="auto">{turn.answer.answer}</div>
                  <LookedAt parts={turn.answer.lookedAt} tabs={tabs} onOpen={onOpen} />
                </div>
              ) : turn.answer ? (
                <div className="max-w-[92%] space-y-3 self-start rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-900/20 dark:text-amber-100" data-unsure>
                  <p>{ta("I can't answer that for certain. The lists in this portal have the exact figures, or ask us.")}</p>
                  <LookedAt parts={turn.answer.lookedAt} tabs={tabs} onOpen={onOpen} />
                  {support}
                </div>
              ) : turn.error ? (
                <div role="alert" className="max-w-[92%] space-y-3 self-start rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  <p className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 flex-none" /> <span>{turn.error}</span></p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void ask(turn.question, turns.filter((x) => x.id !== turn.id))}>
                      <RotateCcw className="h-4 w-4" /> {ta("Ask again")}
                    </button>
                    {support}
                  </div>
                </div>
              ) : (
                <div className="self-start rounded-2xl rounded-es-sm bg-slate-50 px-4 py-3 text-sm text-slate-500 dark:bg-[#222222] dark:text-gray-400">
                  <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 animate-pulse" /> {ta("Looking at your account…")}</span>
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}

      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <textarea rows={2} maxLength={MOST_LETTERS} dir="auto" value={question} aria-label={ta("Your question")} placeholder={ta("Type your question…")}
            className="w-full flex-1 resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(question); } }} />
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !question.trim()}><Send className="h-4 w-4" /> {ta("Ask")}</button>
        </div>
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {ta("Answers are written by AI (Claude, by Anthropic) and can be wrong: check amounts and dates in the lists. {company} can see what you ask.", { company })}
        </p>
      </form>
    </div>
  );
}

function LookedAt({ parts, tabs, onOpen }: { parts: string[]; tabs: string[]; onOpen: (tab: string) => void }) {
  const shown = parts.filter((p) => PARTS[p] && tabs.includes(p));
  if (shown.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-slate-500 dark:text-gray-400">{ta("See it under")}</span>
      {shown.map((p) => (
        <button key={p} type="button" data-part={p} onClick={() => onOpen(p)}
          className="rounded-full bg-cyan-50 px-2.5 py-1 font-medium text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-900/30 dark:text-cyan-200">
          {ta(PARTS[p])}
        </button>
      ))}
    </div>
  );
}
