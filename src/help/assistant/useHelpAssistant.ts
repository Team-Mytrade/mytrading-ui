import { useCallback, useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { AuthContext } from "../../context/AuthContext";
import { canAccessPath, type AccessInfo } from "../../access/access";
import { errorText } from "../../access/accessApi";
import { HELP_FLOWS, HELP_TOPICS, helpFlowById, helpTopicById } from "../index";
import { helpIn, localizeFlow, localizeTopic, type HelpTranslation } from "../translations";
import { helpFinder, type HelpFinder, type HelpMatch } from "./findHelp";
import { ha } from "./assistantWords";

// A question about using the app (platform.help-assistant): the pages that fit it best are found here in the browser, of
// those the person can open, and their text goes to the AI with the question. The answer names the pages it comes from.

const API = "/v1/api/common/help-assistant";
/** As many as the server takes. */
const MOST_PAGES = 6;
export const MOST_QUESTION = 500;

export type HelpPlace = Pick<HelpMatch, "kind" | "id">;
interface Reply { covered: boolean; answer: string; steps: string[]; pages: number[]; unknown: string[]; usedThisMonth: number; monthlyLimit: number | null }
export interface HelpReply extends Omit<Reply, "pages"> {
  question: string;
  arabic: boolean;
  /** Where the answer comes from. */
  places: HelpPlace[];
}
type Outcome = { reply: HelpReply } | { message: string; bad: boolean };

const finders = new Map<HelpTranslation | null, HelpFinder>();
const finderFor = (translation: HelpTranslation | null): HelpFinder => {
  let finder = finders.get(translation);
  if (!finder) finders.set(translation, (finder = helpFinder(HELP_TOPICS, HELP_FLOWS, translation)));
  return finder;
};

/** Business flows are for everyone, as in the Help Center; a page's help only for who can open the page. */
const mayRead = (access: AccessInfo) => (place: HelpPlace): boolean => {
  if (place.kind === "flow") return true;
  const topic = helpTopicById(place.id);
  return !!topic && canAccessPath(access, topic.route);
};

/** The pages closest to what is typed, best first (no AI). */
export const closestHelp = (query: string, translation: HelpTranslation | null, access: AccessInfo): HelpPlace[] =>
  finderFor(translation).best(query, MOST_PAGES, mayRead(access));

// Asked once per company while the app is open; not remembered when it couldn't be asked
const ready = new Map<string, Promise<boolean>>();
const isReady = (company: string): Promise<boolean> => {
  let answer = ready.get(company);
  if (!answer) {
    answer = axios.get<{ ready: boolean; why: string | null }>(API, { quiet: true, skipSessionExpiredHandling: true } as object)
      .then(({ data }) => {
        if (data.why === "UNKNOWN") ready.delete(company);
        return data.ready;
      })
      .catch(() => {
        ready.delete(company);
        return false;
      });
    ready.set(company, answer);
  }
  return answer;
};

// The last answer stays while the person follows its links, for the same person only
let kept: { who: string; outcome: Outcome } | null = null;

export const useHelpAssistant = (here: HelpPlace | null = null) => {
  const { access, user } = useContext(AuthContext);
  const who = `${user?.userId ?? ""}|${access.tenantId ?? ""}`;
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(() => (kept?.who === who ? kept.outcome : null));
  const asking = useRef(0);

  useEffect(() => {
    let live = true;
    void isReady(who).then((yes) => { if (live) setAvailable(yes); });
    return () => { live = false; };
  }, [who]);
  useEffect(() => () => { asking.current++; }, []);

  const show = useCallback((next: Outcome | null) => {
    kept = next && "reply" in next ? { who, outcome: next } : null;
    setOutcome(next);
  }, [who]);

  const clear = useCallback(() => {
    asking.current++;
    setBusy(false);
    show(null);
  }, [show]);

  const ask = async (typed: string) => {
    const question = typed.replace(/\s+/g, " ").trim().slice(0, MOST_QUESTION);
    if (!question || busy) return;
    const mine = ++asking.current;
    setBusy(true);
    show(null);
    try {
      const arabic = /[\u0600-\u06FF]/.test(question);
      // Arabic words are found in the Arabic help, also while the screen is in English
      const translation = arabic ? await helpIn("ar") : null;
      const finder = finderFor(translation);
      const best: HelpPlace[] = finder.best(question, MOST_PAGES, mayRead(access)).map(({ kind, id }) => ({ kind, id }));
      // "Who approves this?": the page the person is on comes first, and the server is told it is that one
      const onIt = (place: HelpPlace) => place.kind === here?.kind && place.id === here.id;
      const found = here ? [here, ...best.filter((place) => !onIt(place))].slice(0, MOST_PAGES) : best;
      const pages = found.map((place) => ({ place, title: titleOf(place, translation), text: finder.text(place, question, arabic) })).filter((p) => p.text);
      if (mine !== asking.current) return;
      if (pages.length === 0) {
        show({ message: ha("No help page has these words. Try other words, in English or Arabic."), bad: false });
        return;
      }
      const { data } = await axios.post<Reply>(API, { question, language: arabic ? "ar" : "en", pages: pages.map(({ title, text }) => ({ title, text })), here: pages[0] && onIt(pages[0].place) ? 0 : null }, { quiet: true } as object);
      if (mine !== asking.current) return;
      show({ reply: { ...data, question, arabic, places: data.pages.flatMap((n) => (pages[n] ? [pages[n].place] : [])) } });
    } catch (err) {
      if (mine === asking.current) show({ message: errorText(err, ha("The question couldn't be answered. Try again.")), bad: true });
    } finally {
      if (mine === asking.current) setBusy(false);
    }
  };

  return { available, busy, outcome, ask, clear };
};

/** A help page's title, in the translation's language when there is one. */
export const titleOf = (place: HelpPlace, translation: HelpTranslation | null): string => {
  if (place.kind === "flow") {
    const flow = helpFlowById(place.id);
    return flow ? localizeFlow(flow, translation).flow.title : "";
  }
  const topic = helpTopicById(place.id);
  return topic ? localizeTopic(topic, translation).topic.title : "";
};
