import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
<<<<<<< Updated upstream
import { AlertTriangle, Banknote, Boxes, Download, FileSpreadsheet, FileText, History, MessageSquare, MessageSquarePlus, RotateCcw, Send, Sparkles, Trash2, Users, Volume2, VolumeX, X } from "lucide-react";
=======
import { AlertTriangle, Banknote, Boxes, ChevronDown, Download, ExternalLink, FileSpreadsheet, FileText, History, MessageSquare, MessageSquarePlus, RotateCcw, Send, ShieldAlert, ShoppingCart, Sparkles, Trash2, Truck, Users, Volume2, VolumeX, X } from "lucide-react";
>>>>>>> Stashed changes
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { apiError } from "../../utils/apiError";
import { AuthContext } from "../../context/AuthContext";
import { type AccessInfo, type AppModule, getSelectedTenant, hasPermission, moduleForPath, pageDenied } from "../../access/access";
import { formatDate, formatTime } from "../../company/format";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import { newReference } from "../../offline/sendOnce";
import { supportAccessId } from "../../support/supportTab";
import { CARD, PAGE_BODY, PRIMARY_BUTTON, TOOL_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import { vt } from "../../voice/dictation";
import { canReadAloud, useReadAloud } from "../../voice/readAloud";
import AnswerCard from "./AnswerCard";
import { usedReports, type AnsweredTurn, type SavedAnswer, type Source } from "./answerParts";
import { addTurn, clearChats, lastAt, readChats, removeChat, type Chat } from "./askHistory";

const API = "/v1/api/invoice/ask";
// The chat open in this tab, so coming back from a report finds it again
const OPEN_KEY = "mytrade-ask-open";

interface Status {
  configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; resetsOn: string | null; model: string;
  message: string | null; reports: Source[];
}
interface Answer extends SavedAnswer { model: string; usedThisMonth: number; monthlyLimit: number | null }
interface Turn { id: number; at: string; question: string; answer?: SavedAnswer; error?: string }
const isAnswered = (turn: Turn): turn is AnsweredTurn => !!turn.answer;

<<<<<<< Updated upstream
const EXAMPLES: { title: string; icon: React.ElementType; questions: string[] }[] = [
  {
    title: "Finance", icon: Banknote, questions: [
      "Which customers owe us the most, and how much of it is overdue?",
      "What was our profit last month?",
      "Why did our profit change last month?",
      "Will our cash drop below zero in the next 8 weeks?",
    ],
  },
  { title: "Sales and stock", icon: Boxes, questions: ["How are sales doing this month?", "What should we reorder this week?"] },
  // 8.6.6 step 3: sales questions, answered from the CRM records the asker may see
  {
    title: "Customers and follow-up", icon: Users, questions: [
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

const AMBER: Look = {
  on: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100", icon: "text-amber-600 dark:text-amber-400",
  panel: "border-amber-100 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20",
  card: "border-amber-200 bg-amber-50 enabled:hover:border-amber-400 enabled:hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:enabled:hover:bg-amber-900/40",
};
const ROSE: Look = {
  on: "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-100", icon: "text-rose-600 dark:text-rose-400",
  panel: "border-rose-100 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20",
  card: "border-rose-200 bg-rose-50 enabled:hover:border-rose-400 enabled:hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:enabled:hover:bg-rose-900/40",
};
const TEAL: Look = {
  on: "border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-100", icon: "text-teal-600 dark:text-teal-400",
  panel: "border-teal-100 bg-teal-50/50 dark:border-teal-900/60 dark:bg-teal-950/20",
  card: "border-teal-200 bg-teal-50 enabled:hover:border-teal-400 enabled:hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/40 dark:enabled:hover:bg-teal-900/40",
};

/** Each question names the report (the server's tool) that answers it: a person sees only those their reports allow. */
interface Example { text: string; tool: string }
const EXAMPLES: { title: string; icon: React.ElementType; look: Look; questions: Example[] }[] = [
  {
    title: "Finance", icon: Banknote, look: GREEN, questions: [
      { text: "Which customers owe us the most, and how much of it is overdue?", tool: "receivables_aging" },
      { text: "What was our profit last month?", tool: "profit_and_loss" },
      { text: "Why did our profit change last month?", tool: "profit_change" },
      { text: "Will our cash drop below zero in the next 8 weeks?", tool: "cash_flow_forecast" },
    ],
  },
  {
    title: "Sales and stock", icon: Boxes, look: BLUE, questions: [
      { text: "How are sales doing this month?", tool: "sales_summary" },
      { text: "What should we reorder this week?", tool: "reorder_suggestions" },
      { text: "Which items will run out in the next two weeks?", tool: "stock_out" },
      { text: "What is our stock worth today?", tool: "stock_valuation" },
    ],
  },
  // 8.6.6 step 3: sales questions, answered from the CRM records the asker may see
  {
    title: "Customers and follow-up", icon: Users, look: VIOLET, questions: [
      { text: "Which deals should close in the next two weeks?", tool: "crm_deals" },
      { text: "Which customers are buying less or have stopped buying?", tool: "crm_customer_health" },
      { text: "What are my overdue tasks?", tool: "crm_tasks" },
      { text: "Which new leads came in this week?", tool: "crm_leads" },
    ],
  },
  {
    title: "Purchasing and suppliers", icon: ShoppingCart, look: AMBER, questions: [
      { text: "How much do we owe our suppliers, and how much of it is overdue?", tool: "payables_aging" },
      { text: "What did we buy this month, and from which suppliers?", tool: "purchase_summary" },
    ],
  },
  {
    title: "Delivery", icon: Truck, look: TEAL, questions: [
      { text: "Which deliveries are running late today?", tool: "delivery_eta" },
      { text: "How well did our deliveries go this month?", tool: "delivery_performance" },
      { text: "How much fuel did our vehicles use last month?", tool: "vehicle_fuel" },
    ],
  },
  {
    title: "Risk and compliance", icon: ShieldAlert, look: ROSE, questions: [
      { text: "Is anything unusual in our recent transactions?", tool: "risk_findings" },
      { text: "Are there new tax or compliance rules we should know about?", tool: "compliance_updates" },
>>>>>>> Stashed changes
    ],
  },
];

// Report pages stand outside the modules' own pages; each belongs to the module whose right opens it (access.ts)
const REPORT_PAGES: Partial<Record<string, AppModule>> = { "/reports/profit-bridge": "INVOICE", "/reports/price-volume-mix": "INVOICE", "/reports/fuel-co2": "DELIVERY" };

/** An answer holds figures of the reports it used: it leaves as a file only with the export right on each of them. */
const mayExport = (access: AccessInfo, turn: AnsweredTurn): boolean => usedReports(turn.answer.sources).every((s) => {
  const path = s.link.split("?")[0];
  const module = REPORT_PAGES[path] ?? moduleForPath(path);
  return (!module || module === "PLATFORM" || hasPermission(access, `${module}:EXPORT`) || hasPermission(access, `${module}:ADMIN`))
    && !pageDenied(access, path, "EXPORT");
});

const readOpen = (): string | null => { try { return sessionStorage.getItem(OPEN_KEY); } catch { return null; } };
const keepOpen = (id: string) => { try { sessionStorage.setItem(OPEN_KEY, id); } catch { /* it starts empty next time */ } };

/** Whose chats these are: this person in this company. None in a support tab, which is a customer's data. */
export default function AskPage() {
  const { access, user } = useContext(AuthContext);
  const person = user?.userId || user?.username;
  const company = access.superAdmin ? getSelectedTenant() ?? "*" : access.tenantId;
  const owner = person && company && !supportAccessId() ? `${company}:${person}` : null;
  return <AskChats key={owner ?? ""} owner={owner} />;
}

/**
 * Ask MyTrade (backlog 7.2.3 step 3): questions in plain language, answered only from the company's own reports, each
 * opened as the person asking. The answer names the reports it used and links to them; nothing is changed. Chats stay in
 * this browser for a week (askHistory).
 */
function AskChats({ owner }: { owner: string | null }) {
  const { access } = useContext(AuthContext);
  const isAdmin = hasPermission(access, "USERS:ADMIN");
  const [status, setStatus] = useState<Status | null>(null);
  const [chats, setChats] = useState<Chat[]>(() => readChats(owner));
  const [chatId, setChatId] = useState(() => {
    const open = readOpen();
    return open && readChats(owner).some((c) => c.id === open) ? open : newReference();
  });
  const [turns, setTurns] = useState<Turn[]>(() => chats.find((c) => c.id === chatId)?.turns ?? []);
  const [showHistory, setShowHistory] = useState(false); // on a phone; beside the chat on a wide screen
  const [showExport, setShowExport] = useState(false);
  const [exportProblem, setExportProblem] = useState(false);
  const { confirmState, confirm, handleConfirm, handleCancel } = useConfirmDialog();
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
<<<<<<< Updated upstream
=======
  // The module whose example questions are open; none when it is clicked again
  const [openModule, setOpenModule] = useState<string | null>(EXAMPLES[0].title);
>>>>>>> Stashed changes
  const endRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);
  // One line that grows with the question, up to about five
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.setProperty("height", "auto", "important");
    box.style.setProperty("height", `${Math.min(box.scrollHeight, 128)}px`, "important");
  }, [question]);
  const nextId = useRef(Math.max(0, ...turns.map((turn) => turn.id)) + 1);
  // LEAD-28: the answer read out, when asked for (each one, or always on this device)
  const { auto, setAuto, reading, problem: voiceProblem, read, quiet } = useReadAloud();
  const aloud = useRef(auto);
  useEffect(() => { aloud.current = auto; }, [auto]);

  const loadStatus = useCallback(() => {
    axios.get<Status>(`${API}/status`).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  }, []);
  useEffect(() => { loadStatus(); }, [loadStatus]);
  useEffect(() => { if (turns.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, busy]);
  useEffect(() => { keepOpen(chatId); }, [chatId]);
  useEffect(() => {
    if (!showExport) return;
    const outside = (e: MouseEvent) => { if (!exportRef.current?.contains(e.target as Node)) setShowExport(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setShowExport(false); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [showExport]);

  const ready = !!status && status.configured && status.enabled && !status.message;

  const ask = async (text: string, before: Turn[] = turns) => {
    const q = text.trim();
    if (!q || busy) return;
    quiet();
    // The earlier questions and answers (the server keeps nothing between questions)
    const history = before.flatMap((turn) => turn.answer
      ? [{ role: "user", text: turn.question }, { role: "assistant", text: turn.answer.answer }] : []);
    const id = nextId.current++;
    setTurns([...before, { id, at: new Date().toISOString(), question: q }]);
    setQuestion("");
    setBusy(true);
    try {
      const { data } = await axios.post<Answer>(API, { question: q, history }, { quiet: true } as object); // the page shows the answer or the problem itself
      const done: AnsweredTurn = { id, at: new Date().toISOString(), question: q, answer: { answer: data.answer, sources: data.sources } };
      // Kept even when the person has gone to another page meanwhile
      setChats(addTurn(owner, chatId, done));
      setTurns((all) => all.map((turn) => (turn.id === id ? done : turn)));
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
      if (aloud.current) void read(id, data.answer);
    } catch (err) {
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, error: apiError(err, t("Please try again.")) } : turn)));
      loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const show = (chat: Chat | null) => {
    quiet();
    setChatId(chat?.id ?? newReference());
    setTurns(chat?.turns ?? []);
    nextId.current = Math.max(0, ...(chat?.turns ?? []).map((turn) => turn.id)) + 1;
    setShowHistory(false);
  };
  const remove = (chat: Chat) => {
    setChats(removeChat(owner, chat.id));
    if (chat.id === chatId) show(null);
  };
  const clearAll = async () => {
    if (!(await confirm({ title: t("Clear history"), message: t("Delete all your Ask MyTrade chats from this browser? This can't be undone."), confirmLabel: t("Delete"), cancelLabel: t("Cancel") }))) return;
    setChats(clearChats(owner));
    show(null);
  };

  const days = useMemo(() => {
    const today = formatDate(new Date().toISOString());
    const yesterday = formatDate(new Date(Date.now() - 86_400_000).toISOString());
    const groups: { day: string; chats: Chat[] }[] = [];
    chats.forEach((chat) => {
      const date = formatDate(lastAt(chat));
      const day = date === today ? t("Today") : date === yesterday ? t("Yesterday") : date;
      const group = groups.find((g) => g.day === day);
      if (group) group.chats.push(chat);
      else groups.push({ day, chats: [chat] });
    });
    return groups;
  }, [chats]);

  const answered = turns.filter(isAnswered);
  const weekTurns = [...chats].reverse().flatMap((c) => c.turns);
  const chatFile = answered.filter((turn) => mayExport(access, turn));
  const weekFile = weekTurns.filter((turn) => mayExport(access, turn));
  const leftOut = Math.max(answered.length - chatFile.length, weekTurns.length - weekFile.length);
  const exportAs = async (kind: "pdf" | "excel", list: AnsweredTurn[]) => {
    setShowExport(false);
    setExportProblem(false);
    try {
      const file = await import("./askExport");
      if (kind === "pdf") await file.savePdf(list);
      else file.saveExcel(list);
    } catch {
      setExportProblem(true);
    }
  };

  // The reports this person may have looked at, each name once, linked to its page
  const reports = useMemo(() => {
    const byName = new Map<string, string>();
    (status?.reports ?? []).filter((r) => !r.refused).forEach((r) => { if (!byName.has(t(r.title))) byName.set(t(r.title), r.link); });
    return [...byName].map(([name, link]) => ({ name, link }));
  }, [status]);
  // Only the questions a report this person may open can answer; every one while the list isn't known yet
  const groups = useMemo(() => {
    if (!status?.reports?.length) return EXAMPLES;
    const open = new Set(status.reports.filter((r) => !r.refused).map((r) => r.tool));
    return EXAMPLES.map((g) => ({ ...g, questions: g.questions.filter((q) => open.has(q.tool)) })).filter((g) => g.questions.length > 0);
  }, [status]);
  const shownModule = groups.find((m) => m.title === openModule);
  const waitingForSetup = status && !ready ? t("Available once AI questions are set up") : undefined;
  const exportItem = "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-200 dark:hover:bg-gray-800";

  return (
    <>
      <PageMeta title={t("Ask MyTrade")} description="Questions answered from your company's reports" />
      <PageBreadcrumb
        pageTitle="Ask MyTrade"
        actions={
          <div className="flex items-center gap-2">
            {owner && (
              <button type="button" className={`${TOOL_BUTTON} lg:hidden`} aria-expanded={showHistory} onClick={() => setShowHistory((on) => !on)}>
                <History className="h-3.5 w-3.5" /> {t("Chat history")}
              </button>
            )}
            <button type="button" className={TOOL_BUTTON} disabled={busy || turns.length === 0} onClick={() => show(null)}>
              <MessageSquarePlus className="h-3.5 w-3.5" /> {t("New chat")}
            </button>
            <div ref={exportRef} className="relative">
              <button type="button" className={TOOL_BUTTON} aria-haspopup="true" aria-expanded={showExport} disabled={!answered.length && !weekTurns.length} onClick={() => setShowExport((on) => !on)}>
                <Download className="h-3.5 w-3.5" /> {t("Export")}
              </button>
              {showExport && (
                <div className="absolute end-0 top-full z-50 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-gray-700 dark:bg-[#1f1f1f]">
                  {([["This chat", chatFile], ...(owner ? [["All chats of the last 7 days", weekFile]] : [])] as [string, AnsweredTurn[]][]).map(([name, list]) => (
                    <div key={name} className="py-0.5">
                      <p className="px-2.5 pt-1 text-[11px] font-semibold text-slate-500 dark:text-gray-400">{t(name)}</p>
                      <button type="button" className={exportItem} disabled={!list.length} onClick={() => void exportAs("pdf", list)}><FileText className="h-4 w-4 text-rose-600" /> {t("PDF")}</button>
                      <button type="button" className={exportItem} disabled={!list.length} onClick={() => void exportAs("excel", list)}><FileSpreadsheet className="h-4 w-4 text-emerald-600" /> {t("Excel")}</button>
                    </div>
                  ))}
                  {leftOut > 0 && <p className="px-2.5 pb-1.5 pt-1 text-xs text-amber-700 dark:text-amber-400">{t("Answers from reports you may not export are left out.")}</p>}
                </div>
              )}
            </div>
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
<<<<<<< Updated upstream
                <div className="mt-6 grid gap-4 xl:grid-cols-3">
                  {EXAMPLES.map(({ title, icon: Icon, questions }) => (
                    <section key={title}>
                      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-gray-100"><Icon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" /> {t(title)}</h2>
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                        {questions.map((e) => (
                          <button key={e} type="button" disabled={!ready || busy} onClick={() => void ask(t(e))}
                            className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-start text-sm text-slate-700 transition enabled:hover:border-cyan-400 enabled:hover:bg-cyan-50 disabled:cursor-not-allowed disabled:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200 dark:enabled:hover:bg-cyan-950/30 dark:disabled:bg-[#1c1c1c]">
                            {t(e)}
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
=======
                <div className="mt-6 flex flex-wrap gap-2">
                  {groups.map(({ title, icon: Icon, look }) => {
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
                      {shownModule.questions.map(({ text }) => (
                        <button key={text} type="button" disabled={!ready || busy} title={waitingForSetup} onClick={() => void ask(t(text))}
                          className={`block w-full rounded-lg border px-3 py-2.5 text-start text-sm text-slate-700 transition disabled:cursor-not-allowed disabled:opacity-60 dark:text-gray-200 ${shownModule.look.card}`}>
                          {t(text)}
                        </button>
                      ))}
                    </div>
                  )}
>>>>>>> Stashed changes
                </div>
                {reports.length > 0 && (
                  <details className="mt-6 border-t border-slate-100 pt-3 dark:border-gray-800">
                    <summary className="cursor-pointer text-sm font-medium text-slate-600 dark:text-gray-300">{t("Reports it can look at for you")} ({reports.length})</summary>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-gray-400">{t("Click a report to open it yourself.")}</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {reports.map(({ name, link }) => (
                        <li key={name}>
                          <Link to={link} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 transition hover:border-cyan-400 hover:bg-cyan-50 hover:text-cyan-800 dark:border-gray-700 dark:bg-white/5 dark:text-gray-200 dark:hover:border-cyan-700 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-200">
                            {name} <ExternalLink className="h-3 w-3 opacity-50 rtl:-scale-x-100" aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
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
        </div>
      </div>
      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmLabel={confirmState.confirmLabel}
        cancelLabel={confirmState.cancelLabel} variant={confirmState.variant} onConfirm={handleConfirm} onCancel={handleCancel} />
    </>
  );
}
