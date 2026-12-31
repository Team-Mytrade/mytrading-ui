import { useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import { errorText } from "../../access/accessApi";
import { AuthContext } from "../../context/AuthContext";
import { EDITIONS, et } from "../../company/editions/editions";
import { formatNumber } from "../../company/format";
import { FACTS, settingAt, settingsFor } from "../../company/setupSettings";
import { language, t } from "../../i18n/i18n";
import { INPUT, LABEL } from "../../messages/messageUi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, TOOL_BUTTON } from "../Payroll/hrmsUi";
import { BAD_TEXT, NOTE } from "./importUi";
import { sw } from "./setupAssistantWords";

const URL_ADVICE = "/v1/api/common/setup-assistant";
const QUIET = { quiet: true } as object;
const MOST_LETTERS = 1500;
const WHY: Record<string, string> = {
  NOT_SET_UP: "AI isn't set up on this server yet.", OFF: "AI features are off for your company.", USED_UP: "This month's AI uses are all used.",
};

interface Pick { id: string; first: boolean; how: string | null; why: string | null }
interface Advice { edition: string | null; editionWhy: string | null; picks: Pick[]; usedThisMonth: number; monthlyLimit: number | null }
/** asked: what the advice was given for. */
interface Kept { about: string; facts: string[]; advice: Advice | null; asked: string | null }

const NOTHING: Kept = { about: "", facts: [], advice: null, asked: null };
const said = (about: string, facts: string[]) => JSON.stringify([about.trim(), [...facts].sort()]);

const read = (key: string): Kept => {
  try {
    return { ...NOTHING, ...JSON.parse(sessionStorage.getItem(key) ?? "{}") };
  } catch {
    return NOTHING;
  }
};

/**
 * What should we set up? (platform.setup-assistant): the administrator says what the company does, AI picks settings from
 * those this person can open. The suggestions stay in the browser tab, so they are still here after each page is visited.
 */
export default function SetupAssistant({ tenantId, country, edition: chosen }: { tenantId: string; country: string | null; edition: string | null }) {
  const navigate = useNavigate();
  const { access } = useContext(AuthContext);
  const key = `setup-assistant:${tenantId}`;
  const [kept, setKept] = useState<Kept>(() => read(key));
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(true);
  const latest = useRef(kept);
  const settings = useMemo(() => settingsFor(access), [access]);
  const { about, facts, advice } = kept;

  useEffect(() => {
    live.current = true;
    const cantSay = "AI can't be used right now; try again shortly.";
    axios.get<{ ready: boolean; why: string | null }>(URL_ADVICE, QUIET).then(
      ({ data }) => live.current && setWhy(data.ready ? null : WHY[data.why ?? ""] ?? cantSay),
      (e) => live.current && setWhy(errorText(e, cantSay)));
    return () => { live.current = false; };
  }, []);

  const keep = (next: Partial<Kept>) => {
    latest.current = { ...latest.current, ...next };
    try {
      sessionStorage.setItem(key, JSON.stringify(latest.current));
    } catch { /* only lost when the page is left */ }
    setKept(latest.current);
  };

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await axios.post<Advice>(URL_ADVICE, {
        about, facts, country, language: language(),
        settings: settings.map((s) => ({ id: s.route, title: s.title, what: s.what })),
        editions: Object.values(EDITIONS).map((e) => ({ id: e.industry, title: e.title, what: e.summary })),
      }, QUIET);
      // Also when the page was left meanwhile: the use is spent, so the answer waits in the tab
      keep({ advice: data, asked: said(about, facts) });
    } catch (e) {
      if (live.current) setError(t(errorText(e, sw("The settings couldn't be suggested"))));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  // A page this person can no longer open isn't offered
  const picks = (advice?.picks ?? []).filter((p) => settings.some((s) => s.route === p.id));
  const edition = Object.values(EDITIONS).find((e) => e.industry === advice?.edition && e.industry !== chosen);
  const empty = !about.trim() && facts.length === 0;

  const row = (id: string, title: string, how: string | null, reason: string | null, route: string) => (
    <li key={id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-sm font-medium text-slate-800 dark:text-gray-100">{title}</p>
        {how && <p className="mt-0.5 text-sm text-slate-600 dark:text-gray-300" dir="auto">{how}</p>}
        {reason && <p className={`mt-0.5 ${NOTE}`} dir="auto">{sw("Why: {reason}", { reason })}</p>}
      </div>
      <button type="button" className={TOOL_BUTTON} aria-label={sw("Open {page}", { page: title })} onClick={() => navigate(route)}>
        {sw("Open")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
      </button>
    </li>
  );
  const group = (title: string, first: boolean) => {
    const some = picks.filter((p) => p.first === first);
    return some.length > 0 && (
      <div>
        <h4 className="text-xs font-semibold text-slate-500 dark:text-gray-400">{sw(title)}</h4>
        <ul className="divide-y divide-slate-100 dark:divide-gray-800">
          {some.map((p) => row(p.id, sw(settingAt(p.id)!.title), p.how, p.why, p.id))}
        </ul>
      </div>
    );
  };

  return (
    <section className={`${CARD} space-y-3 p-4`} data-testid="setup-assistant">
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 h-5 w-5 flex-none text-[rgb(var(--brand-600,0_151_167))]" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className={CARD_TITLE}>{sw("What should we set up?")}</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">
            {sw("Say what your company does, and AI picks the settings to look at first. It changes nothing; you set each one on its own page.")}
          </p>
        </div>
      </div>
      {/* Without AI there is nothing to fill in; suggestions given before stay */}
      {why ? <p className={NOTE}>{sw(why)}</p> : (
        <>
          <div>
            <label className={LABEL} htmlFor="setup-about">{sw("What does your company do?")}</label>
            <textarea id="setup-about" className={INPUT} rows={3} maxLength={MOST_LETTERS} value={about} disabled={busy} dir="auto"
              placeholder={sw("e.g. We import tiles and sanitary ware and sell to contractors on credit and to walk-in customers from two showrooms.")}
              onChange={(e) => keep({ about: e.target.value })} />
          </div>
          <fieldset disabled={busy}>
            <legend className={LABEL}>{sw("Tick what applies")}</legend>
            <div className="mt-1 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
              {FACTS.map((fact) => (
                <label key={fact} className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                  <input type="checkbox" className="h-4 w-4 accent-cyan-600" checked={facts.includes(fact)}
                    onChange={(e) => keep({ facts: e.target.checked ? [...facts, fact] : facts.filter((f) => f !== fact) })} />
                  {sw(fact)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || empty} onClick={() => void ask()}>
              <Sparkles className="h-4 w-4" aria-hidden="true" /> {sw(busy ? "Asking AI…" : advice ? "Suggest again" : "Suggest settings")}
            </button>
            <p className={`min-w-[14rem] flex-1 ${NOTE}`}>
              {sw("One AI use. What you write and tick goes to the AI with your country; leave out people's names.")}
            </p>
          </div>
        </>
      )}
      {error && <p className={`text-sm ${BAD_TEXT}`} role="alert">{error}</p>}
      {advice && !busy && (
        <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-gray-800" aria-live="polite" data-testid="setup-advice">
          {!why && kept.asked !== said(about, facts) && <p className={NOTE}>{sw("You changed what you wrote; suggest again to include it.")}</p>}
          {edition && (
            <ul>{row("edition", `${sw("Industry edition")}: ${et(edition.title)}`, null, advice.editionWhy, "/industry-edition")}</ul>
          )}
          {group("Before you start", true)}
          {group("Can wait", false)}
          {!edition && picks.length === 0 && (
            <p className="text-sm text-slate-600 dark:text-gray-300">
              {sw("AI found nothing in particular to set up. Say a little more about how you buy, sell and deliver.")}
            </p>
          )}
          <p className={NOTE}>
            {sw("Suggested by AI from what you wrote, and it can be wrong. Kept in this browser tab only.")}
            {advice.monthlyLimit ? ` ${sw("AI uses this month: {used} of {limit}.", { used: formatNumber(advice.usedThisMonth, 0), limit: formatNumber(advice.monthlyLimit, 0) })}` : ""}
          </p>
        </div>
      )}
    </section>
  );
}
