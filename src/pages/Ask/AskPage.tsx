import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
<<<<<<< Updated upstream
import { AlertTriangle, ArrowUpRight, Lock, RotateCcw, Send, Sparkles, Volume2, VolumeX } from "lucide-react";
=======
import { AlertTriangle, Banknote, Boxes, ChevronDown, Download, FileSpreadsheet, FileText, History, MessageSquare, MessageSquarePlus, RotateCcw, Send, Sparkles, Trash2, Users, Volume2, VolumeX, X } from "lucide-react";
>>>>>>> Stashed changes
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { apiError } from "../../utils/apiError";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { formatDate } from "../../company/format";
import { CARD, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import { vt } from "../../voice/dictation";
import { canReadAloud, useReadAloud } from "../../voice/readAloud";

const API = "/v1/api/invoice/ask";

interface Source { tool: string; title: string; link: string; refused: boolean; note: string | null }
interface Status {
  configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; resetsOn: string | null; model: string;
  message: string | null; reports: Source[];
}
interface Answer { answer: string; sources: Source[]; model: string; usedThisMonth: number; monthlyLimit: number | null }
interface Turn { id: number; question: string; answer?: Answer; error?: string }

<<<<<<< Updated upstream
const EXAMPLES = [
  "Which customers owe us the most, and how much of it is overdue?",
  "What was our profit last month?",
  "Why did our profit change last month?",
  "What should we reorder this week?",
  "Will our cash drop below zero in the next 8 weeks?",
  "How are sales doing this month?",
  // 8.6.6 step 3: sales questions, answered from the CRM records the asker may see
  "Which deals should close in the next two weeks?",
  "Which customers are buying less or have stopped buying?",
  "What are my overdue tasks?",
=======
/** A module's own light colour: on: its tab when open; icon; panel: behind its questions; card: each question. */
interface Look { on: string; icon: string; panel: string; card: string }
const GREEN: Look = {
  on: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100", icon: "text-emerald-600 dark:text-emerald-400",
  panel: "border-emerald-100 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20",
  card: "border-emerald-200 bg-emerald-50 enabled:hover:border-emerald-400 enabled:hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:enabled:hover:bg-emerald-900/40",
};
const BLUE: Look = {
  on: "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700 dark:bg-sky-950/50 dark:text-sky-100", icon: "text-sky-600 dark:text-sky-400",
  panel: "border-sky-100 bg-sky-50/50 dark:border-sky-900/60 dark:bg-sky-950/20",
  card: "border-sky-200 bg-sky-50 enabled:hover:border-sky-400 enabled:hover:bg-sky-100 dark:border-sky-900 dark:bg-sky-950/40 dark:enabled:hover:bg-sky-900/40",
};
const VIOLET: Look = {
  on: "border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-700 dark:bg-violet-950/50 dark:text-violet-100", icon: "text-violet-600 dark:text-violet-400",
  panel: "border-violet-100 bg-violet-50/50 dark:border-violet-900/60 dark:bg-violet-950/20",
  card: "border-violet-200 bg-violet-50 enabled:hover:border-violet-400 enabled:hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/40 dark:enabled:hover:bg-violet-900/40",
};

const EXAMPLES: { title: string; icon: React.ElementType; look: Look; questions: string[] }[] = [
  {
    title: "Finance", icon: Banknote, look: GREEN, questions: [
      "Which customers owe us the most, and how much of it is overdue?",
      "What was our profit last month?",
      "Why did our profit change last month?",
      "Will our cash drop below zero in the next 8 weeks?",
    ],
  },
  { title: "Sales and stock", icon: Boxes, look: BLUE, questions: ["How are sales doing this month?", "What should we reorder this week?"] },
  // 8.6.6 step 3: sales questions, answered from the CRM records the asker may see
  {
    title: "Customers and follow-up", icon: Users, look: VIOLET, questions: [
      "Which deals should close in the next two weeks?",
      "Which customers are buying less or have stopped buying?",
      "What are my overdue tasks?",
    ],
  },
>>>>>>> Stashed changes
];

/**
 * Ask MyTrade (backlog 7.2.3 step 3): questions in plain language, answered only from the company's own reports, each
 * opened as the person asking. The answer names the reports it used and links to them; nothing is changed.
 */
export default function AskPage() {
  const { access } = useContext(AuthContext);
  const isAdmin = hasPermission(access, "USERS:ADMIN");
  const [status, setStatus] = useState<Status | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  // A page may hand over a question (the profit bridge); it is sent only when the person clicks Ask
  const location = useLocation();
  const [question, setQuestion] = useState(() => {
    const handed = (location.state as { question?: unknown } | null)?.question;
    return typeof handed === "string" ? handed.slice(0, 1000) : "";
  });
  // Handed over while this page is already open (a spoken question, LEAD-28)
  const [takenFrom, setTakenFrom] = useState(location.key);
  if (takenFrom !== location.key) {
    setTakenFrom(location.key);
    const handed = (location.state as { question?: unknown } | null)?.question;
    if (typeof handed === "string" && handed) setQuestion(handed.slice(0, 1000));
  }
  const [busy, setBusy] = useState(false);
  // The module whose example questions are open; none when it is clicked again
  const [openModule, setOpenModule] = useState<string | null>(EXAMPLES[0].title);
  const shownModule = EXAMPLES.find((m) => m.title === openModule);
  const endRef = useRef<HTMLDivElement | null>(null);
  const nextId = useRef(1);
  // LEAD-28: the answer read out, when asked for (each one, or always on this device)
  const { auto, setAuto, reading, problem: voiceProblem, read, quiet } = useReadAloud();
  const aloud = useRef(auto);
  useEffect(() => { aloud.current = auto; }, [auto]);

  const loadStatus = useCallback(() => {
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, []);
  useEffect(() => { loadStatus(); }, [loadStatus]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, busy]);

  const ready = !!status && status.configured && status.enabled && !status.message;

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    quiet();
    // The earlier questions and answers (the server keeps nothing between questions)
    const history = turns.flatMap((turn) => turn.answer
      ? [{ role: "user", text: turn.question }, { role: "assistant", text: turn.answer.answer }] : []);
    const id = nextId.current++;
    setTurns((all) => [...all, { id, question: q }]);
    setQuestion("");
    setBusy(true);
    try {
      const { data } = await axios.post<Answer>(API, { question: q, history });
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, answer: data } : turn)));
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
      if (aloud.current) void read(id, data.answer);
    } catch (err) {
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, error: apiError(err, t("Please try again.")) } : turn)));
      loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const allowed = status?.reports.filter((r) => !r.refused) ?? [];

  return (
    <>
      <PageMeta title={t("Ask MyTrade")} description="Questions answered from your company's reports" />
      <PageBreadcrumb pageTitle="Ask MyTrade" />
      <div className={`${PAGE_BODY} mx-auto flex max-w-4xl flex-col gap-4`}>
        <p className="text-sm text-slate-600 dark:text-gray-300">
          {t("Ask about sales, money owed, profit, cash or stock. Answers come only from the reports you can open, with a link to each; nothing is changed.")}
        </p>

        {status && !ready && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
            <span>
              {t(status.message ?? "AI questions aren't available.")}
              {isAdmin && status.configured && !status.enabled && <> <Link className="underline" to="/company-settings">{t("Open Company Settings")}</Link></>}
            </span>
          </div>
        )}

        {turns.length === 0 && (
          <div className={`${CARD} space-y-3 p-4`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{t("Try asking")}</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((e) => (
                <button key={e} type="button" disabled={!ready || busy} className={`${SECONDARY_BUTTON} text-start`} onClick={() => ask(t(e))}>{t(e)}</button>
              ))}
            </div>
            {allowed.length > 0 && (
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t("Reports it can look at for you")}: {allowed.map((r) => t(r.title)).filter((v, i, a) => a.indexOf(v) === i).join(" · ")}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3" aria-live="polite">
          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-2">
              <div className="self-end max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-sm bg-[rgb(var(--brand-600,0_151_167))] px-4 py-2 text-sm text-white" dir="auto">{turn.question}</div>
              {turn.answer ? (
                <div className={`${CARD} max-w-[92%] space-y-3 p-4`}>
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--brand-600,0_151_167))]" />
                    <div className="min-w-0 flex-1 whitespace-pre-wrap text-sm leading-6 text-slate-800 dark:text-gray-100" dir="auto">{turn.answer.answer}</div>
                    {canReadAloud() && (
                      <button type="button" aria-label={vt(reading === turn.id ? "Stop reading" : "Read aloud")} title={vt(reading === turn.id ? "Stop reading" : "Read aloud")}
                        className="flex-none rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-gray-400 dark:hover:bg-gray-800"
                        onClick={() => (reading === turn.id ? quiet() : void read(turn.id, turn.answer!.answer))}>
                        {reading === turn.id ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                  {turn.answer.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 dark:border-gray-800">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t("From")}</span>
                      {turn.answer.sources.map((s) => s.refused ? (
                        <span key={`${s.tool} ${s.link}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 dark:bg-gray-800 dark:text-gray-400" title={t("You don't have access to this report")}>
                          <Lock className="h-3 w-3" /> {t(s.title)}
                        </span>
                      ) : (
                        <Link key={s.link + s.tool} to={s.link} className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2 py-0.5 text-xs font-medium text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-950/40 dark:text-cyan-200">
                          {t(s.title)} <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : turn.error ? (
                <div className="flex max-w-[92%] items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
                  <span className="flex-1">{turn.error}</span>
                  <button type="button" className="inline-flex items-center gap-1 text-xs underline" disabled={busy || !ready}
                    onClick={() => { setTurns((all) => all.filter((x) => x.id !== turn.id)); ask(turn.question); }}>
                    <RotateCcw className="h-3 w-3" /> {t("Ask again")}
                  </button>
                </div>
              ) : (
                <div className={`${CARD} max-w-[92%] p-4 text-sm text-slate-500`}>
                  <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 animate-pulse" /> {t("Looking at your reports…")}</span>
                </div>
              )}
            </div>
<<<<<<< Updated upstream
          ))}
          <div ref={endRef} />
=======
          </div>
        }
      />
      <div className={PAGE_BODY}>
        <div className={`grid items-start gap-4 ${owner ? "lg:grid-cols-[minmax(0,1fr)_260px]" : ""}`}>
          {owner && (
            <aside aria-label={t("Chat history")} className={`${CARD} ${showHistory ? "" : "hidden"} p-3 lg:sticky lg:top-24 lg:order-last lg:block`}>
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-gray-100"><History className="h-4 w-4 text-slate-400" aria-hidden="true" /> {t("Chat history")}</h2>
                {chats.length > 0 && <button type="button" disabled={busy} className="text-xs text-slate-500 hover:text-rose-600 disabled:opacity-50 dark:text-gray-400" onClick={() => void clearAll()}>{t("Clear history")}</button>}
              </div>
              {chats.length === 0
                ? <p className="px-1 py-4 text-sm text-slate-500 dark:text-gray-400">{t("Your questions and answers will be listed here.")}</p>
                : (
                  <div className="mt-2 max-h-[55vh] space-y-3 overflow-y-auto">
                    {days.map((group) => (
                      <div key={group.day}>
                        <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-gray-400">{group.day}</p>
                        <ul className="space-y-0.5">
                          {group.chats.map((chat) => (
                            <li key={chat.id} className={`group flex items-center rounded-lg ${chat.id === chatId ? "bg-cyan-50 dark:bg-cyan-950/40" : "hover:bg-slate-50 dark:hover:bg-white/5"}`}>
                              <button type="button" disabled={busy} aria-current={chat.id === chatId} title={chat.turns[0].question} onClick={() => show(chat)}
                                className="flex min-w-0 flex-1 items-start gap-2 px-2 py-2 text-start disabled:cursor-not-allowed">
                                <MessageSquare className="mt-0.5 h-3.5 w-3.5 flex-none text-slate-400" aria-hidden="true" />
                                <span className="min-w-0">
                                  <span className="block truncate text-[13px] text-slate-700 dark:text-gray-200"><bdi>{chat.turns[0].question}</bdi></span>
                                  <span className="block text-[11px] text-slate-500 dark:text-gray-400">{formatTime(lastAt(chat))}{chat.turns.length > 1 ? ` · ${t("{count} questions", { count: chat.turns.length })}` : ""}</span>
                                </span>
                              </button>
                              <button type="button" disabled={busy} aria-label={`${t("Delete")}: ${chat.turns[0].question}`} title={t("Delete")} onClick={() => remove(chat)}
                                className="flex-none rounded-lg p-1.5 text-slate-400 hover:text-rose-600 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              <p className="mt-3 border-t border-slate-100 px-1 pt-2 text-[11px] leading-4 text-slate-500 dark:border-gray-800 dark:text-gray-400">
                {t("Kept in this browser for 7 days, also after you sign out. On a shared computer, clear it when you finish.")}
              </p>
            </aside>
          )}

          <div className="flex min-w-0 flex-col gap-4">
            {status && !ready && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
                <span>
                  {t(status.message ?? "AI questions aren't available.")}
                  {isAdmin && status.configured && !status.enabled && <> <Link className="underline" to="/company-settings">{t("Open Company Settings")}</Link></>}
                </span>
              </div>
            )}
            {exportProblem && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                <span className="flex-1">{t("The file couldn't be made. Please try again.")}</span>
                <button type="button" aria-label={t("Close")} onClick={() => setExportProblem(false)}><X className="h-4 w-4" /></button>
              </div>
            )}

            {turns.length === 0 && (
              <div className={`${CARD} p-5 sm:p-7`}>
                <div className="mx-auto max-w-2xl text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300"><Sparkles className="h-6 w-6" aria-hidden="true" /></span>
                  <h1 className="mt-3 text-xl font-semibold text-slate-900 dark:text-white">{t("What would you like to know?")}</h1>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-gray-300">
                    {t("Ask about sales, money owed, profit, cash or stock. Answers come only from the reports you can open, with a link to each; nothing is changed.")}
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-2">
                  {EXAMPLES.map(({ title, icon: Icon, look }) => {
                    const on = title === openModule;
                    return (
                      <button key={title} type="button" aria-expanded={on} aria-controls="ask-examples" onClick={() => setOpenModule(on ? null : title)}
                        className={`flex max-w-full flex-auto items-center gap-2 rounded-xl sm:whitespace-nowrap border px-3 py-2.5 text-start text-sm font-semibold transition ${on ? look.on
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-300 dark:hover:bg-white/5"}`}>
                        <Icon className={`h-4 w-4 flex-none ${look.icon}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">{t(title)}</span>
                        <ChevronDown className={`h-4 w-4 flex-none opacity-60 transition-transform ${on ? "rotate-180" : ""}`} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
                <div id="ask-examples">
                  {shownModule && (
                    <div className={`mt-2 grid gap-2 rounded-xl border p-3 sm:grid-cols-2 ${shownModule.look.panel}`}>
                      {shownModule.questions.map((e) => (
                        <button key={e} type="button" disabled={!ready || busy} onClick={() => void ask(t(e))}
                          className={`block w-full rounded-lg border px-3 py-2.5 text-start text-sm text-slate-700 transition disabled:cursor-not-allowed disabled:opacity-60 dark:text-gray-200 ${shownModule.look.card}`}>
                          {t(e)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {reports.length > 0 && (
                  <details className="mt-6 border-t border-slate-100 pt-3 dark:border-gray-800">
                    <summary className="cursor-pointer text-sm font-medium text-slate-600 dark:text-gray-300">{t("Reports it can look at for you")} ({reports.length})</summary>
                    <ul className="mt-2.5 flex flex-wrap gap-1.5">
                      {reports.map((name) => <li key={name} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-white/10 dark:text-gray-300">{name}</li>)}
                    </ul>
                  </details>
                )}
              </div>
            )}

            {turns.length > 0 && (
              <div className="flex flex-col gap-3" aria-live="polite">
                {turns.map((turn) => (
                  <div key={turn.id} className="flex flex-col gap-2.5">
                    <div className="max-w-[85%] self-end whitespace-pre-wrap rounded-2xl rounded-ee-sm bg-[rgb(var(--brand-600,0_151_167))] px-4 py-2 text-sm text-white" dir="auto">{turn.question}</div>
                    {isAnswered(turn) ? (
                      <AnswerCard turn={turn} reading={reading === turn.id} onRead={() => (reading === turn.id ? quiet() : void read(turn.id, turn.answer.answer))} />
                    ) : turn.error ? (
                      <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
                        <span className="flex-1">{turn.error}</span>
                        <button type="button" className="inline-flex items-center gap-1 text-xs underline" disabled={busy || !ready}
                          onClick={() => void ask(turn.question, turns.filter((x) => x.id !== turn.id))}>
                          <RotateCcw className="h-3 w-3" /> {t("Ask again")}
                        </button>
                      </div>
                    ) : (
                      <div className={`${CARD} space-y-3 p-4`}>
                        <span className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-gray-400"><Sparkles className="h-4 w-4 animate-pulse" /> {t("Looking at your reports…")}</span>
                        <div className="animate-pulse space-y-2" aria-hidden="true">
                          <div className="h-3 w-4/5 rounded bg-slate-100 dark:bg-gray-800" />
                          <div className="h-3 w-3/5 rounded bg-slate-100 dark:bg-gray-800" />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                <div ref={endRef} className="scroll-mb-24" />
              </div>
            )}

            <form className={`${CARD} sticky bottom-2 z-10 space-y-1.5 px-2.5 py-1.5 focus-within:border-cyan-400`} onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="ask-q" className="sr-only">{t("Your question")}</label>
                <textarea ref={boxRef} id="ask-q" rows={1} maxLength={1000} dir="auto" value={question} disabled={!ready}
                  placeholder={t("Ask a question about your business…")}
                  className="min-h-9 min-w-0 flex-1 basis-32 sm:basis-60 resize-none rounded-lg border-0 bg-transparent px-2 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white"
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(question); } }} />
                <DictateButton value={question} onChange={setQuestion} maxLength={1000} disabled={!ready} className="order-last max-w-md sm:order-none" />
                <div className="ms-auto flex items-center gap-2">
                  {canReadAloud() && (
                    <button type="button" aria-pressed={auto} aria-label={vt("Read answers aloud")} title={vt("Read answers aloud")} onClick={() => setAuto(!auto)}
                      className={`rounded-lg border p-2 ${auto ? "border-cyan-400 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-300 text-slate-500 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"}`}>
                      {auto ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    </button>
                  )}
                  <button type="submit" className={PRIMARY_BUTTON} disabled={!ready || busy || !question.trim()}><Send className="h-4 w-4 rtl:-scale-x-100" /> {t("Ask")}</button>
                </div>
              </div>
              {voiceProblem && <p role="alert" className="px-1 text-xs text-amber-700 dark:text-amber-400">{vt(voiceProblem)}</p>}
            </form>
            {status?.configured && status.enabled && (
              <p className="text-center text-[11px] text-slate-500 dark:text-gray-400">
                {status.monthlyLimit == null
                  ? t("{n} AI uses this month", { n: status.usedThisMonth })
                  : t("{n} of {limit} AI uses this month", { n: status.usedThisMonth, limit: status.monthlyLimit })}
                {status.resetsOn ? ` · ${t("resets")} ${formatDate(status.resetsOn)}` : ""} · {t("Answers can be wrong: check the figures in the report.")}
              </p>
            )}
          </div>
>>>>>>> Stashed changes
        </div>

        <form className={`${CARD} sticky bottom-2 space-y-2 p-2`} onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <div className="flex items-end gap-2">
          <label htmlFor="ask-q" className="sr-only">{t("Your question")}</label>
          <textarea id="ask-q" rows={2} maxLength={1000} dir="auto" value={question} disabled={!ready}
            placeholder={t("Ask a question about your business…")}
            className="min-h-[2.75rem] flex-1 resize-none rounded-lg border-0 bg-transparent px-2 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(question); } }} />
          <button type="submit" className={PRIMARY_BUTTON} disabled={!ready || busy || !question.trim()}><Send className="h-4 w-4" /> {t("Ask")}</button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <DictateButton value={question} onChange={setQuestion} maxLength={1000} disabled={!ready} className="min-w-0 flex-1" />
            {canReadAloud() && (
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-gray-300">
                <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {vt("Read answers aloud")}
              </label>
            )}
          </div>
          {voiceProblem && <p role="alert" className="px-1 text-xs text-amber-700 dark:text-amber-400">{vt(voiceProblem)}</p>}
        </form>
        {status?.configured && status.enabled && (
          <p className="text-center text-[11px] text-slate-400">
            {status.monthlyLimit == null
              ? t("{n} AI uses this month", { n: status.usedThisMonth })
              : t("{n} of {limit} AI uses this month", { n: status.usedThisMonth, limit: status.monthlyLimit })}
            {status.resetsOn ? ` · ${t("resets")} ${formatDate(status.resetsOn)}` : ""} · {t("Answers can be wrong: check the figures in the report.")}
          </p>
        )}
      </div>
    </>
  );
}
