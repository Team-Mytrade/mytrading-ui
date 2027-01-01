import React, { useEffect, useRef, useState } from "react";
import { CloudOff, Lock, RotateCcw, type LucideIcon } from "lucide-react";
import { t } from "../../i18n/i18n";
import { NO_PERMISSION } from "../../utils/apiError";
import { ADD_BUTTON_COLORS } from "./AddButton";

const PAPER =
  "rounded-xl border border-[var(--page-edge)] bg-[var(--page-paper)] [box-shadow:var(--page-shadow)] dark:border-[#363636] dark:bg-[#272727]";
export const MESSAGE_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${ADD_BUTTON_COLORS}`;
/** The same words are kept with a full stop on one page and without it on another. */
const words = (message: string) => {
  const bare = message.replace(/\.$/, "");
  const found = [message, bare, `${bare}.`].find((m) => t(m) !== m);
  return (found ? t(found) : message).replace(/\.$/, "");
};
/** Shorter than this, the turning arrow would only flicker. */
const SHOWN_MS = 600;

/** A message in the middle of its place: what it is, what it means and what can be done about it. */
export const CenterMessage: React.FC<{
  icon: LucideIcon; title: string; hint?: string; size?: "page" | "section" | "small"; card?: boolean; children?: React.ReactNode;
}> = ({ icon: Icon, title, hint, size = "section", card = false, children }) => (
  <div className={`flex w-full flex-col items-center justify-center px-4 text-center ${card ? PAPER : ""} ${size === "page" ? "min-h-[55vh] py-12" : size === "section" ? "min-h-[16rem] py-10" : "py-6"}`}>
    <span className={`grid shrink-0 place-items-center rounded-full bg-cyan-50 text-cyan-700 ring-cyan-50/60 dark:bg-cyan-400/15 dark:text-cyan-300 dark:ring-cyan-400/5 ${size === "small" ? "h-11 w-11 ring-4" : "h-16 w-16 ring-8"}`}>
      <Icon className={size === "small" ? "h-5 w-5" : "h-7 w-7"} aria-hidden="true" />
    </span>
    <p className={`max-w-md break-words font-semibold text-slate-800 dark:text-gray-50 ${size === "small" ? "mt-3 text-sm" : "mt-5 text-lg"}`}>{title}</p>
    {hint && <p className={`mt-1.5 max-w-md text-slate-500 dark:text-gray-400 ${size === "small" ? "text-xs" : "text-sm"}`}>{hint}</p>}
    {children && <div className={`flex flex-wrap items-center justify-center gap-2 ${size === "small" ? "mt-3" : "mt-5"}`}>{children}</div>}
  </div>
);

/**
 * In place of what couldn't be loaded, in the middle of its page, card or list. Not for a message beside a form or a
 * button, nor while older figures still show. message: as the page says it, translated or not; card: with a background
 * of its own, where it isn't inside a card.
 */
const LoadProblem: React.FC<{
  message: string; onRetry?: () => unknown; size?: "page" | "section" | "small"; card?: boolean; children?: React.ReactNode;
}> = ({ message, onRetry, size, card, children }) => {
  const [trying, setTrying] = useState(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const refused = message === NO_PERMISSION || message === t(NO_PERMISSION);
  const retry = async () => {
    setTrying(true);
    await Promise.allSettled([Promise.resolve().then(onRetry), new Promise((done) => window.setTimeout(done, SHOWN_MS))]);
    if (here.current) setTrying(false);
  };
  return (
    <div role="alert" className="w-full" data-load-problem>
      <CenterMessage icon={refused ? Lock : CloudOff} title={words(message)} size={size} card={card}
        hint={refused ? undefined : t("Check your connection and try again. If it keeps happening, tell your administrator.")}>
        {onRetry && !refused ? (
          <button type="button" className={MESSAGE_BUTTON} disabled={trying} aria-busy={trying} onClick={() => void retry()}>
            <RotateCcw className={`h-4 w-4 ${trying ? "animate-spin [animation-direction:reverse]" : ""}`} aria-hidden="true" /> {t("Try again")}
          </button>
        ) : null}
        {children}
      </CenterMessage>
    </div>
  );
};

export default LoadProblem;
