import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router";
import { AlertTriangle, Sparkles, X } from "lucide-react";
import { canAccessPath, hasPermission, pageDenied } from "../access/access";
import { DirectoryUser, useUserDirectory } from "../access/useUserDirectory";
import { formatDateTime } from "../company/format";
import { AuthContext } from "../context/AuthContext";
import { apiError, nowDateTimeInput, withZoneOffset } from "../pages/CRM/crmShared";
import { QUOTE_START_PATH, quoteStartState } from "../sales/quoteRequestDraft";
import { ACTIVITIES_PATH, activityStartState, CommandDraft, draftWhen } from "./commandDraft";
import { ct } from "./commandWords";
import DictateButton from "./DictateButton";
import { vt } from "./dictation";
import { canReadAloud, useReadAloud } from "./readAloud";
import { confirmationOf } from "./spokenConfirm";
import { matchNames, NameMatch, sureMatch } from "./spokenNames";

const API = "/v1/api/invoice/ask/command";
const QUIET = { quiet: true } as object;
const MAX = 1000;

interface RecordRef { key: string; type: "CUSTOMER" | "LEAD"; id: number; name: string }
type Customer = { id: number; customerName?: string; name?: string };
type Lead = { id: number; name?: string; companyName?: string; converted?: boolean; status?: string };

const listOf = async <T,>(url: string): Promise<T[]> => {
  const { data } = await axios.get<T[]>(url, QUIET);
  return Array.isArray(data) ? data : [];
};

const KIND_TITLE = { TASK: "New task", LOG: "Something that happened", QUOTE: "New quotation", QUESTION: "A question", UNCLEAR: "Not clear" } as const;
const TYPE_LABEL: Record<string, string> = { CALL: "Call", MEETING: "Meeting", EMAIL: "Email", TASK: "Task" };
const PRIORITY_LABEL: Record<string, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };
const SELECT = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";

/**
 * Say it, check it, save it (backlog 10.19 LEAD-28 step 2). The words become a draft; the names in them are looked up
 * only in the lists this person can read; the draft then opens on its normal page, where they check and save it.
 */
export default function VoiceCommandBox({ onClose }: { onClose: () => void }) {
  const { access, user } = useContext(AuthContext);
  const navigate = useNavigate();
  const { users } = useUserDirectory();
  const me = user?.username ?? "";
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<CommandDraft | null>(null);
  const [records, setRecords] = useState<NameMatch<RecordRef>[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [record, setRecord] = useState("");
  // null: as found in the directory; set once the person picks
  const [pickedPerson, setPickedPerson] = useState<string | null>(null);
  const { auto, setAuto, problem: voiceProblem, read: readAloud, quiet } = useReadAloud();
  const open = useRef(true);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    open.current = true;
    const before = document.activeElement as HTMLElement | null;
    return () => {
      open.current = false;
      before?.focus?.();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !box.current) return;
      // Tab stays inside the box
      const stops = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled), select:not(:disabled), textarea:not(:disabled)")];
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const may = (path: string, right: string) =>
    canAccessPath(access, path) && (hasPermission(access, `${right}:CREATE`) || hasPermission(access, `${right}:ADMIN`)) && !pageDenied(access, path, "CREATE");
  const mayActivity = may(ACTIVITIES_PATH, "CRM");
  const mayQuote = may(QUOTE_START_PATH, "SALES");

  /** The customers (and, for an activity, leads) the heard name may be, from the lists the next page uses itself. */
  const findRecords = async (d: CommandDraft) => {
    const forQuote = d.kind === "QUOTE";
    const asked = await Promise.allSettled([
      listOf<Customer>(forQuote ? "/v1/api/sales/quotations/getCustomers" : "/v1/api/common/customers"),
      forQuote ? Promise.resolve([] as Lead[]) : listOf<Lead>("/v1/api/crm/leads"),
    ]);
    const customers = asked[0].status === "fulfilled" ? asked[0].value : [];
    const leads = asked[1].status === "fulfilled" ? asked[1].value : [];
    const all: (RecordRef & { names: (string | undefined)[] })[] = [
      ...customers.map((c) => ({ key: `CUSTOMER:${c.id}`, type: "CUSTOMER" as const, id: c.id, name: c.customerName || c.name || "", names: [c.customerName || c.name] })),
      ...leads.filter((l) => !(l.converted || l.status === "CONVERTED"))
        .map((l) => ({ key: `LEAD:${l.id}`, type: "LEAD" as const, id: l.id, name: l.name || l.companyName || "", names: [l.name, l.companyName] })),
    ];
    const found = matchNames(d.recordNames, all, (r) => r.names);
    const ofType = d.recordType ? found.filter((m) => m.item.type === d.recordType) : found;
    return { matches: ofType.length ? ofType : found, failed: asked.some((a) => a.status === "rejected") };
  };

  const peopleFor = (d: CommandDraft): NameMatch<DirectoryUser>[] => (d.forMe ? [] : matchNames(d.personNames, users, (u) => [u.fullName, u.username]));

  const read = async () => {
    const words = text.trim();
    if (!words || busy || listening) return;
    quiet();
    setBusy(true);
    setError("");
    setDraft(null);
    setPickedPerson(null);
    try {
      const { data } = await axios.post<CommandDraft>(API, { text: words }, QUIET);
      const useful = data.kind === "QUOTE" ? mayQuote : (data.kind === "TASK" || data.kind === "LOG") && mayActivity;
      const found = useful && data.recordNames.length ? await findRecords(data) : { matches: [], failed: false };
      if (!open.current) return;
      setRecords(found.matches);
      setListFailed(found.failed);
      const record = sureMatch(found.matches);
      setRecord(record?.key ?? "");
      setDraft(data);
      if (auto && (useful || data.kind === "QUESTION" || data.kind === "UNCLEAR")) {
        const person = sureMatch(peopleFor(data));
        void readAloud(1, confirmationOf(data, {
          person: data.forMe || (person && person.username === me) ? "ME" : person ? person.fullName || person.username : null,
          record: record?.name ?? null,
          when: draftWhen(data, nowDateTimeInput()),
        }));
      }
    } catch (err) {
      if (open.current) setError(apiError(err, ct("The draft couldn't be made. Try again.")));
    } finally {
      if (open.current) setBusy(false);
    }
  };

  const people = draft ? peopleFor(draft) : [];
  const person = pickedPerson ?? (draft?.forMe ? me : sureMatch(people)?.username ?? "");
  const chosen = records.find((m) => m.item.key === record)?.item ?? null;
  const when = draft ? draftWhen(draft, nowDateTimeInput()) : null;
  const activity = draft?.kind === "TASK" || draft?.kind === "LOG";
  const refused = draft && (activity && !mayActivity ? ct("You don't have the right to add tasks and activities.")
    : draft.kind === "QUOTE" && !mayQuote ? ct("You don't have the right to make quotations.") : "");

  const openDraft = () => {
    if (!draft || refused) return;
    if (draft.kind === "QUESTION") {
      navigate("/ask", { state: { question: draft.text } });
    } else if (draft.kind === "QUOTE") {
      navigate(QUOTE_START_PATH, { state: quoteStartState({ text: draft.text, record: chosen ? "CUSTOMER" : "NONE", id: chosen?.id ?? 0, from: ct("your spoken request") }) });
    } else if (activity) {
      const at = when ? `${when}:00` : undefined;
      navigate(ACTIVITIES_PATH, {
        state: activityStartState({
          title: draft.title ?? draft.text.slice(0, 200),
          description: draft.details ?? undefined,
          activityType: draft.activityType ?? "TASK",
          priority: draft.priority ?? undefined,
          status: draft.kind === "LOG" ? "COMPLETED" : "PENDING",
          scheduledTime: draft.kind === "TASK" ? at : undefined,
          completedTime: draft.kind === "LOG" ? at : undefined,
          assignedTo: person || undefined,
          lead: chosen?.type === "LEAD" ? { id: chosen.id, name: chosen.name } : null,
          customer: chosen?.type === "CUSTOMER" ? { id: chosen.id, customerName: chosen.name } : null,
        }),
      });
    }
    onClose();
  };

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex gap-2 text-sm">
      <dt className="w-20 flex-none text-slate-500 dark:text-gray-400">{ct(label)}</dt>
      <dd className="min-w-0 flex-1 text-slate-800 dark:text-gray-100" dir="auto">{value}</dd>
    </div>
  );
  const heardRecord = draft?.recordNames[0];
  const heardPerson = draft?.personNames[0];

  return (
    <div data-overlay className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-3 sm:items-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={ct("Say what you want to do")}
        className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl dark:bg-[#272727]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{ct("Say what you want to do")}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
              {ct("Add a task, note a call or visit, start a quotation or ask a question. You check the draft and save it yourself.")}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={ct("Close")} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800"><X className="h-4 w-4" /></button>
        </div>

        <textarea autoFocus rows={3} maxLength={MAX} dir="auto" value={text} disabled={busy} aria-label={ct("What you want to do")}
          placeholder={ct("e.g. Remind Ravi to call Al Noor tomorrow at 10 about the late payment")}
          onChange={(e) => { setText(e.target.value); setDraft(null); }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void read(); } }}
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100" />
        <DictateButton autoStart className="mt-2" value={text} maxLength={MAX} disabled={busy} onListening={setListening}
          onChange={(said) => { setText(said); setDraft(null); }} />

        {!draft && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1 text-xs text-slate-500 dark:text-gray-400">
              {listening ? ct("Click Stop when you have finished speaking.") : ct("The words are sent to Anthropic's AI. Each draft counts as one AI use.")}
            </span>
            <button type="button" onClick={read} disabled={busy || listening || !text.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Sparkles className="h-4 w-4" /> {busy ? ct("Reading…") : ct("Make a draft")}
            </button>
          </div>
        )}
        {canReadAloud() && (
          <label className="mt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {vt("Read the draft aloud")}
            {voiceProblem && <span className="text-amber-700 dark:text-amber-400">{vt(voiceProblem)}</span>}
          </label>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{ct(error)}</p>}

        {draft && (
          <div data-voice-draft className="mt-4 space-y-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700" aria-live="polite">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{ct(KIND_TITLE[draft.kind])}</h3>
            {activity && (
              <dl className="space-y-1.5">
                {row("Title", draft.title ?? draft.text)}
                {row("Type", ct(TYPE_LABEL[draft.activityType ?? "TASK"]))}
                {draft.priority && row("Priority", ct(PRIORITY_LABEL[draft.priority]))}
                {row(draft.kind === "LOG" ? "Happened" : "When", when
                  ? <>{formatDateTime(withZoneOffset(when))}{!draft.time && <span className="text-slate-500 dark:text-gray-400"> · {ct("no time said: check it")}</span>}</>
                  : <span className="text-slate-500 dark:text-gray-400">{ct("no day said")}</span>)}
              </dl>
            )}
            {activity && !refused && (
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-300">
                {ct("For")}
                <select className={SELECT} value={person} onChange={(e) => setPickedPerson(e.target.value)}>
                  <option value="">{ct("Choose on the next page")}</option>
                  {me && <option value={me}>{ct("Me")}</option>}
                  {people.filter((m) => m.item.username !== me).map((m) => (
                    <option key={m.item.username} value={m.item.username}>{m.item.fullName ? `${m.item.fullName} (${m.item.username})` : m.item.username}</option>
                  ))}
                </select>
                {heardPerson && !person && (
                  <span className="mt-1 block font-normal text-amber-700 dark:text-amber-400">
                    {ct(people.length ? "Heard “{name}”: choose who it is." : "Heard “{name}”, but nobody here has that name.", { name: heardPerson })}
                  </span>
                )}
              </label>
            )}
            {(activity || draft.kind === "QUOTE") && !refused && heardRecord && (
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-300">
                {ct("About")}
                <select className={SELECT} value={record} onChange={(e) => setRecord(e.target.value)}>
                  <option value="">{ct("Choose on the next page")}</option>
                  {records.map((m) => <option key={m.item.key} value={m.item.key}>{`${m.item.name} · ${ct(m.item.type === "LEAD" ? "Lead" : "Customer")}`}</option>)}
                </select>
                {!record && (
                  <span className="mt-1 block font-normal text-amber-700 dark:text-amber-400">
                    {ct(records.length ? "Heard “{name}”: choose which one."
                      : listFailed ? "Heard “{name}”, but the list couldn't be read. Choose on the next page."
                        : "Heard “{name}”, but no customer or lead you can see has that name.", { name: heardRecord })}
                  </span>
                )}
              </label>
            )}
            {draft.kind === "QUOTE" && !refused && <p className="text-sm text-slate-600 dark:text-gray-300">{ct("Your words are put in the request there; click Read to match the products.")}</p>}
            {draft.kind === "QUESTION" && <p className="text-sm text-slate-600 dark:text-gray-300">{ct("Your question is filled in there; click Ask to send it.")}</p>}
            {draft.kind === "UNCLEAR" && (
              <p className="text-sm text-slate-600 dark:text-gray-300">
                {ct("Say or type a task, a call or visit, a quotation or a question. Approving, paying, sending and deleting are done on their own pages.")}
              </p>
            )}
            {(draft.leftOut || refused) && (
              <p className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
                <span dir="auto">{refused || ct("Also heard, not in this draft: {text}", { text: draft.leftOut! })}</span>
              </p>
            )}
            {draft.kind !== "UNCLEAR" && !refused && (
              <div className="flex justify-end">
                <button type="button" onClick={openDraft} className="rounded-lg bg-cyan-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-cyan-700">
                  {ct(draft.kind === "TASK" ? "Open the task to check and save" : draft.kind === "LOG" ? "Open the activity to check and save"
                    : draft.kind === "QUOTE" ? "Open in Quote from a request" : "Open in Ask MyTrade")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
