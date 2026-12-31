import { useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, BookOpen, Loader2, Route as RouteIcon, Sparkles, X } from "lucide-react";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { helpTopicById } from "../index";
import { textDirection, useHelpTranslation } from "../translations";
import { ha } from "./assistantWords";
import { MOST_QUESTION, titleOf, useHelpAssistant, type HelpPlace } from "./useHelpAssistant";

type Assistant = ReturnType<typeof useHelpAssistant>;

const placeLink = (place: HelpPlace) => (place.kind === "flow" ? `/help/flow/${place.id}` : `/help/${place.id}`);

/** The answer with its steps and the help pages it comes from. Nothing while there is none. */
export const HelpAnswer = ({ assistant, onNavigate }: { assistant: Assistant; onNavigate?: () => void }) => {
  const translation = useHelpTranslation();
  const { busy, outcome, clear } = assistant;
  if (!busy && !outcome) return null;
  const reply = outcome && "reply" in outcome ? outcome.reply : null;
  return (
    <section data-help-answer aria-label={ha("Answer from the help")} aria-busy={busy}
      className="rounded-2xl border border-cyan-200 bg-white p-4 shadow-sm dark:border-cyan-500/30 dark:bg-[#1f1f1f]">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1" role={outcome && "message" in outcome && outcome.bad ? "alert" : "status"}>
          {busy && (
            <p className="flex items-center gap-2 pt-1.5 text-sm text-slate-600 dark:text-gray-300">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {ha("Looking in the help…")}
            </p>
          )}
          {outcome && "message" in outcome && (
            <p className={`pt-1.5 text-sm ${outcome.bad ? "text-rose-700 dark:text-rose-300" : "text-slate-700 dark:text-gray-200"}`}>{outcome.message}</p>
          )}
          {reply && (
            <div className="space-y-3">
              <p className="break-words pt-1.5 text-sm font-semibold text-slate-900 dark:text-white" dir="auto">{reply.question}</p>
              {reply.covered ? (
                <div className="space-y-3" dir={reply.arabic ? "rtl" : "ltr"} lang={reply.arabic ? "ar" : "en"}>
                  {reply.answer && <p className="text-sm leading-relaxed text-slate-700 dark:text-gray-200">{reply.answer}</p>}
                  {reply.steps.length > 0 && (
                    <ol className="space-y-2">
                      {reply.steps.map((step, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[11px] font-bold text-white">{i + 1}</span>
                          <span className="min-w-0 pt-0.5 text-sm leading-relaxed text-slate-700 dark:text-gray-200">{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-700 dark:text-gray-200">
                  {ha("The help for the pages you can open doesn't answer this. Try other words, or ask your administrator.")}
                </p>
              )}
              {reply.covered && reply.unknown.length > 0 && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300" data-help-unknown>
                  {ha("Not in the help, so check before you rely on it: {list}", { list: reply.unknown.join(" · ") })}
                </p>
              )}
              {reply.covered && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-gray-400">{ha("From these help pages")}</p>
                  <ul className="space-y-1.5">
                    {reply.places.map((place) => {
                      const route = place.kind === "topic" ? helpTopicById(place.id)?.route : undefined;
                      const Icon = place.kind === "flow" ? RouteIcon : BookOpen;
                      return (
                        <li key={placeLink(place)} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          <Link to={placeLink(place)} onClick={onNavigate} className="inline-flex min-w-0 items-center gap-1.5 font-medium text-cyan-700 hover:underline dark:text-cyan-400">
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span {...textDirection(translation !== null)}>{titleOf(place, translation)}</span>
                          </Link>
                          {route && !route.includes(":") && (
                            <Link to={route} onClick={onNavigate} className="inline-flex items-center gap-0.5 text-xs text-slate-500 hover:text-cyan-700 hover:underline dark:text-gray-400 dark:hover:text-cyan-400">
                              {t("Open page")}
                              <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {reply.covered && `${ha("Written by AI from the pages above. Your question isn't saved.")} `}
                {reply.monthlyLimit ? ha("AI uses this month: {used} of {limit}.", { used: formatNumber(reply.usedThisMonth, 0), limit: formatNumber(reply.monthlyLimit, 0) }) : ""}
              </p>
            </div>
          )}
        </div>
        {!busy && (
          <button type="button" onClick={clear} aria-label={ha("Clear the answer")} title={ha("Clear the answer")}
            className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
};

/** In the F1 panel: a question about the page the person is on, or anything else. Hidden where AI isn't on. */
const AskHelp = ({ here, onNavigate }: { here: HelpPlace | null; onNavigate?: () => void }) => {
  const assistant = useHelpAssistant(here);
  const [question, setQuestion] = useState("");
  if (!assistant.available) return null;
  return (
    <div className="mb-6 space-y-3" data-ask-help>
      <form onSubmit={(e) => { e.preventDefault(); void assistant.ask(question); }}>
        <label htmlFor="ask-help" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-gray-200">
          {here ? ha("Ask about this page or any other") : ha("Ask about any page")}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="ask-help" type="text" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={MOST_QUESTION} dir={question ? "auto" : undefined} autoComplete="off"
            placeholder={ha("e.g. How do I approve a purchase order?")}
            className="h-8 min-w-48 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-white" />
          <button type="submit" disabled={assistant.busy || !question.trim()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400 bg-cyan-300 px-3 text-sm font-semibold text-cyan-950 hover:border-cyan-600 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {ha("Ask AI")}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-gray-400">
          {ha("Your question and the matching help pages go to the AI, never your company's data. One AI use.")}
        </p>
      </form>
      <HelpAnswer assistant={assistant} onNavigate={onNavigate} />
    </div>
  );
};

export default AskHelp;
