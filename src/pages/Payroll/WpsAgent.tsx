import { useState } from "react";
import axios from "axios";
import { AlertTriangle, Copy, Download, KeyRound, PlugZap, RefreshCw, Send, X } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, apiFieldErrors } from "../../utils/apiError";
import { formatDateTime, formatMoney } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON, TOOL_BUTTON } from "./hrmsUi";
import { WpsState, WpsStateChip } from "./WpsStateChip";

const API = "/v1/api/payroll/gulf/wps-agent";

export interface WpsConnection {
  ready: boolean;
  connected: boolean;
  agentName: string | null;
  host: string | null;
  port: number | null;
  username: string | null;
  signIn: "PASSWORD" | "KEY" | null;
  hasPassword: boolean;
  publicKey: string | null;
  serverKeyType: string | null;
  serverKey: string | null;
  uploadFolder: string | null;
  answersFolder: string | null;
  directUpload: boolean;
  connectedBy: string | null;
  connectedAt: string | null;
  lastCheckedAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  canChange: boolean;
}

export interface WpsFileView {
  id: number;
  batchReference: string;
  fileName: string;
  employees: number;
  total: number;
  agentName: string | null;
  state: WpsState;
  live: boolean;
  sentBy: string | null;
  sentAt: string;
  wpsReference: string | null;
  answeredAt: string | null;
  answeredBy: string | null;
  answerFile: string | null;
  note: string | null;
  returnedCount: number;
  returnedAmount: number | null;
  issues: {
    kind: "ERROR" | "RETURN";
    line: number | null;
    personId: string | null;
    employeeId: number | null;
    employeeName: string | null;
    code: string | null;
    description: string | null;
    amount: number | null;
  }[];
}

export interface WpsOverview {
  connection: WpsConnection;
  files: WpsFileView[];
  unread: { id: number; fileName: string; size: number; receivedAt: string; note: string | null }[];
}

/** What a run needs to be sent: as the Salary files list shows it. */
interface Run {
  batchReference: string;
  uaeEmployees: number;
  uaeTotal: number;
  wpsProblems: string[];
}

const INPUT = "h-9 w-full rounded-lg border border-gray-300 px-2.5 text-sm dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-0.5 block text-xs font-semibold text-gray-700 dark:text-gray-300";
const aed = (amount: number) => formatMoney(amount, { currency: "AED" });

/** A run's salary files at the agent: how the last one stands, what is wrong, and sending or recording an answer. */
export function WpsRunFiles({ run, files, connection, canSend, canExport, onDownload, onChanged }: {
  run: Run;
  /** The run's files, the newest first. */
  files: WpsFileView[];
  connection: WpsConnection;
  canSend: boolean;
  canExport: boolean;
  onDownload: (path: string, name: string) => void;
  onChanged: () => void;
}) {
  const [dialog, setDialog] = useState<"send" | "answer" | null>(null);
  const last = files[0];
  const errors = last?.issues.filter((i) => i.kind === "ERROR") ?? [];
  const returned = last?.issues.filter((i) => i.kind === "RETURN") ?? [];
  const sendable = canSend && connection.connected && run.wpsProblems.length === 0 && !last?.live;
  const answerable = canSend && last && ["SENT", "UNSURE", "ACCEPTED"].includes(last.state);
  if (!last && !sendable) return null;

  return (
    <div className="mt-2 rounded-lg bg-slate-50 p-2.5 dark:bg-[#222222]" data-wps-run={run.batchReference}>
      {last && (
        <>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <WpsStateChip state={last.state} />
            <span className="text-[11px] text-gray-500">
              {last.sentBy ? t("Sent {time} by {name}", { time: formatDateTime(last.sentAt), name: last.sentBy }) : formatDateTime(last.sentAt)}
            </span>
          </div>
          {last.wpsReference && <p className="mt-1 text-[11px] text-gray-600 dark:text-gray-300">{t("WPS number")}: <span dir="ltr">{last.wpsReference}</span></p>}
          {last.state === "UNSURE" && (
            <p className="mt-1 text-[11px] font-medium text-amber-700">
              {t("The connection broke while the file was going out. Ask the agent whether {file} arrived, then record the answer; until then the run can't be sent again.", { file: last.fileName })}
            </p>
          )}
          {last.note && <p className="mt-1 text-[11px] text-gray-600 dark:text-gray-300">{t(last.note)}</p>}
          {errors.length > 0 && (
            <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-[11px] text-rose-700 dark:text-rose-300">
              {errors.map((e, i) => (
                <li key={i} className="flex gap-1">
                  <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />
                  <span>
                    {[e.employeeName, e.line != null ? t("line {n}", { n: e.line }) : null].filter(Boolean).join(", ")}
                    {e.employeeName || e.line != null ? ": " : ""}{e.description ?? ""}{e.code ? ` (${e.code})` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {last.returnedCount > 0 && (
            <div className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
              <p className="font-medium">
                {t("Salaries that came back: {count}, {amount}. Correct the bank details and pay them again outside this file.", { count: last.returnedCount, amount: aed(last.returnedAmount ?? 0) })}
              </p>
              <ul className="mt-0.5 max-h-40 space-y-0.5 overflow-y-auto">
                {returned.map((r, i) => (
                  <li key={i}>{r.employeeName ?? r.personId} · <span dir="ltr">{aed(r.amount ?? 0)}</span>{r.description ? ` · ${t(r.description)}` : ""}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <div className={`flex flex-wrap gap-1.5 ${last ? "mt-2" : ""}`}>
        {sendable && (
          <button type="button" className={TOOL_BUTTON} onClick={() => setDialog("send")}>
            <Send className="h-3.5 w-3.5" />{t(last ? "Send again" : "Send to the agent")}
          </button>
        )}
        {answerable && <button type="button" className={TOOL_BUTTON} onClick={() => setDialog("answer")}>{t("Record the answer")}</button>}
        {last && canExport && (
          <button type="button" className={TOOL_BUTTON} onClick={() => onDownload(`/wps/sent/${last.id}`, last.fileName)}>
            <Download className="h-3.5 w-3.5" />{t("The file sent")}
          </button>
        )}
      </div>
      {files.length > 1 && (
        <details className="mt-2 text-[11px] text-gray-500">
          <summary className="cursor-pointer">{t("Earlier files")} ({files.length - 1})</summary>
          <ul className="mt-1 space-y-1">
            {files.slice(1).map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2">
                <WpsStateChip state={f.state} /> {formatDateTime(f.sentAt)} · <span dir="ltr">{aed(f.total)}</span>
                {f.note ? <span>{t(f.note)}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      )}
      {dialog === "send" && <SendDialog run={run} connection={connection} onClose={() => setDialog(null)} onDone={() => { setDialog(null); onChanged(); }} />}
      {dialog === "answer" && last && <AnswerDialog file={last} onClose={() => setDialog(null)} onDone={() => { setDialog(null); onChanged(); }} />}
    </div>
  );
}

function Shell({ title, hint, wide, onClose, children }: { title: string; hint?: string; wide?: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`${CARD} max-h-[90vh] w-full ${wide ? "max-w-2xl" : "max-w-md"} overflow-y-auto p-5 text-start`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
            {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
          </div>
          <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" onClick={onClose} aria-label={t("Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** The last look before salaries leave: how many, how much, to whom. The server refuses if the file says otherwise. */
function SendDialog({ run, connection, onClose, onDone }: { run: Run; connection: WpsConnection; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<WpsFileView>(`${API}/files`, { batchReference: run.batchReference, employees: run.uaeEmployees, total: run.uaeTotal });
      if (data.state === "FAILED") ToasterService.error(data.note ?? "The file wasn't sent");
      else if (data.state === "UNSURE") ToasterService.warning(t("The connection broke. Ask the agent whether the file arrived."));
      else ToasterService.success(t("Sent. The agent's answer shows here once it comes."));
      onDone();
    } catch (error) {
      ToasterService.error(apiError(error, "The file wasn't sent"));
      setBusy(false);
    }
  };
  return (
    <Shell title={t("Send the salaries to the agent?")} onClose={busy ? () => undefined : onClose}>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-500">{t("Payroll run")}</dt><dd className="font-medium dark:text-white" dir="ltr">{run.batchReference}</dd>
        <dt className="text-slate-500">{t("Salaries")}</dt><dd className="font-medium dark:text-white">{run.uaeEmployees}</dd>
        <dt className="text-slate-500">{t("Total")}</dt><dd className="font-medium dark:text-white" dir="ltr">{aed(run.uaeTotal)}</dd>
        <dt className="text-slate-500">{t("To")}</dt><dd className="font-medium dark:text-white">{connection.agentName ?? ""} <span dir="ltr" className="text-slate-500">{connection.host}</span></dd>
      </dl>
      <ul className="mt-3 list-disc space-y-1 ps-5 text-xs text-slate-600 dark:text-gray-300">
        <li>{t("Don't upload the same file on the agent's website as well: the salaries could be paid twice.")}</li>
        <li>{t("While the agent has the file, this payroll run can't be reopened or rolled back.")}</li>
        <li>{t("The agent pays once your account with it holds the total.")}</li>
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void send()}>
          <Send className="h-4 w-4" />{t(busy ? "Sending..." : "Send")}
        </button>
      </div>
    </Shell>
  );
}

const ANSWERS: { value: string; label: string; from: WpsState[] }[] = [
  { value: "ACCEPTED", label: "They accepted it", from: ["SENT", "UNSURE"] },
  { value: "REJECTED", label: "They refused it", from: ["SENT", "UNSURE", "ACCEPTED"] },
  { value: "NOT_RECEIVED", label: "They never got it", from: ["SENT", "UNSURE"] },
  { value: "CANCELLED", label: "They cancelled it at our request", from: ["SENT", "UNSURE", "ACCEPTED"] },
];

/** Some agents answer by email or phone only. */
function AnswerDialog({ file, onClose, onDone }: { file: WpsFileView; onClose: () => void; onDone: () => void }) {
  const [result, setResult] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const accepted = result === "ACCEPTED";
  const save = async () => {
    setBusy(true);
    try {
      await axios.post(`${API}/files/${file.id}/answer`, { result, reference: accepted ? reference.trim() || null : null, note: note.trim() || null });
      ToasterService.success(t("Answer recorded"));
      onDone();
    } catch (error) {
      ToasterService.error(apiError(error, "Could not save"));
      setBusy(false);
    }
  };
  return (
    <Shell title={t("Record the agent's answer")} hint={t("For an answer that came by email or phone. Answer files are read by themselves.")} onClose={onClose}>
      <p className="mt-3 break-all text-xs text-slate-600 dark:text-gray-300" dir="ltr">{file.fileName}</p>
      <fieldset className="mt-3 space-y-1.5 text-sm text-slate-800 dark:text-gray-100">
        <legend className={LABEL}>{t("What did the agent say?")}</legend>
        {ANSWERS.filter((a) => a.from.includes(file.state)).map((a) => (
          <label key={a.value} className="flex items-center gap-2">
            <input type="radio" name="wps-answer" value={a.value} checked={result === a.value} onChange={() => setResult(a.value)} />{t(a.label)}
          </label>
        ))}
      </fieldset>
      {accepted && (
        <label className="mt-3 block"><span className={LABEL}>{t("WPS number (optional)")}</span>
          <input className={INPUT} dir="ltr" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
      )}
      <label className="mt-3 block"><span className={LABEL}>{t(accepted ? "Note (optional)" : "What they said, and who said it")}</span>
        <textarea className={`${INPUT} h-20 py-2`} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {result && !accepted && <p className="mt-2 text-xs text-amber-700">{t("The run can then be changed and sent again. Be sure the agent won't pay this file.")}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || !result || (!accepted && !note.trim())} onClick={() => void save()}>{t("Save")}</button>
      </div>
    </Shell>
  );
}

/** The connection to the agent's server, and answer files nobody could read. */
export function WpsAgentCard({ overview, canExport, onDownload, onChanged }: {
  overview: WpsOverview;
  canExport: boolean;
  onDownload: (path: string, name: string) => void;
  onChanged: () => void;
}) {
  const [connecting, setConnecting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = overview.connection;

  const act = async (work: () => Promise<unknown>, failed: string) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      ToasterService.error(apiError(error, failed));
    } finally {
      setBusy(false);
      onChanged();
    }
  };
  const check = () => act(async () => {
    const { data } = await axios.post<{ read: number; unread: number }>(`${API}/check`);
    if (data.read === 0) ToasterService.info(t("No new answers from the agent"));
    else ToasterService.success(t("{count} new answer files read", { count: data.read }));
  }, "The agent's server could not be read");

  return (
    <section className={`${CARD} p-4`} data-wps-agent>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={`${CARD_TITLE} flex items-center gap-2`}><PlugZap className="h-4 w-4" />{t("UAE: WPS agent's server")}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.connected
            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" : "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300"}`}>
            {t(c.connected ? "Connected" : "Not connected")}
          </span>
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {c.connected && <button type="button" className={TOOL_BUTTON} disabled={busy} onClick={() => void check()}><RefreshCw className="h-3.5 w-3.5" />{t("Check now")}</button>}
          {c.canChange && c.ready && <button type="button" className={TOOL_BUTTON} onClick={() => setConnecting(true)}>{t(c.connected ? "Change" : "Connect")}</button>}
          {c.canChange && c.connected && <button type="button" className={TOOL_BUTTON} disabled={busy} onClick={() => setRemoving(true)}>{t("Remove")}</button>}
        </div>
      </div>
      {c.connected ? (
        <div className="mt-2 text-xs text-slate-600 dark:text-gray-300">
          <p>{c.agentName ? `${c.agentName} · ` : ""}<span dir="ltr">{c.username}@{c.host}:{c.port}</span></p>
          <p className="mt-0.5 text-slate-500">
            {c.lastOkAt ? t("Last read {time}", { time: formatDateTime(c.lastOkAt) }) : ""}
            {" · "}{t("Looked at every 10 minutes while a file waits for its answer")}
          </p>
          {c.lastError && <p className="mt-1 flex gap-1 text-rose-700 dark:text-rose-300"><AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />{t(c.lastError)}</p>}
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-600 dark:text-gray-300">
          {t("Send salary files straight to the bank or exchange house that pays them, and read its answers here. Ask the agent for an SFTP (host-to-host) login.")}{" "}
          {!c.ready ? t("The administrator of this MyTrade server has to set payroll.secret first.")
            : !c.canChange ? t("An HR administrator connects it.") : ""}
        </p>
      )}
      {overview.unread.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-900/10">
          <h4 className="text-xs font-semibold text-amber-800 dark:text-amber-300">{t("Files from the agent that need you")}</h4>
          <ul className="mt-1 divide-y divide-amber-100 dark:divide-amber-900/30">
            {overview.unread.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 py-1.5 text-xs" data-unread={f.id}>
                <div className="min-w-[200px] flex-1">
                  <div className="break-all font-medium text-slate-800 dark:text-gray-100" dir="ltr">{f.fileName}</div>
                  <div className="text-[11px] text-slate-600 dark:text-gray-300">{formatDateTime(f.receivedAt)}{f.note ? ` · ${t(f.note)}` : ""}</div>
                </div>
                {canExport && (
                  <button type="button" className={TOOL_BUTTON} onClick={() => onDownload(`/wps/answers/${f.id}`, f.fileName)}>
                    <Download className="h-3.5 w-3.5" />{t("Download")}
                  </button>
                )}
                <button type="button" className={TOOL_BUTTON} disabled={busy}
                  onClick={() => void act(() => axios.post(`${API}/answers/${f.id}/seen`), "Could not save")}>{t("Dealt with")}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {connecting && <ConnectDialog connection={c} onClose={() => { setConnecting(false); onChanged(); }} onDone={() => { setConnecting(false); onChanged(); }} />}
      {removing && (
        <Shell title={t("Remove the login?")} onClose={() => setRemoving(false)}>
          <p className="mt-3 text-sm text-slate-700 dark:text-gray-200">
            {t("The password or key is deleted. Files already sent stay here; their answers are then recorded by hand.")}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setRemoving(false)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy}
              onClick={() => { setRemoving(false); void act(() => axios.delete(`${API}/connection`), "Could not remove the login"); }}>{t("Remove")}</button>
          </div>
        </Shell>
      )}
    </section>
  );
}

interface ServerKey {
  type: string;
  fingerprint: string;
}

/** The agent's server and login. Saved only when signing in works; the server's key is compared by a person. */
function ConnectDialog({ connection, onClose, onDone }: { connection: WpsConnection; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({
    agentName: connection.agentName ?? "", host: connection.host ?? "", port: String(connection.port ?? 22), username: connection.username ?? "",
    signIn: connection.signIn ?? "PASSWORD", password: "", uploadFolder: connection.uploadFolder ?? "", answersFolder: connection.answersFolder ?? "",
    directUpload: connection.directUpload,
  });
  const [picked, setPicked] = useState<ServerKey | null>(connection.serverKey && connection.serverKeyType
    ? { type: connection.serverKeyType, fingerprint: connection.serverKey } : null);
  const [keys, setKeys] = useState<ServerKey[]>(picked ? [picked] : []);
  const [publicKey, setPublicKey] = useState(connection.publicKey);
  const [replacing, setReplacing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const set = (part: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...part }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in part))));
    if ("host" in part || "port" in part) {
      // Another server has another key
      setKeys([]);
      setPicked(null);
    }
  };
  const run = async (what: string, work: () => Promise<void>, failed: string) => {
    setBusy(what);
    setErrors({});
    try {
      await work();
    } catch (error) {
      setErrors(apiFieldErrors(error));
      ToasterService.error(apiError(error, failed));
    } finally {
      setBusy("");
    }
  };
  const readKeys = () => run("keys", async () => {
    const { data } = await axios.post<ServerKey[]>(`${API}/connection/server-keys`, { host: form.host.trim(), port: Number(form.port) || null });
    setKeys(data);
    setPicked(null);
  }, "The server's key could not be read");
  const makeKey = () => run("key", async () => {
    const { data } = await axios.post<WpsConnection>(`${API}/connection/key`);
    setPublicKey(data.publicKey);
    setReplacing(false);
  }, "The key could not be made");
  const save = () => run("save", async () => {
    await axios.put(`${API}/connection`, {
      agentName: form.agentName.trim() || null, host: form.host.trim(), port: Number(form.port) || null, username: form.username.trim(), signIn: form.signIn,
      password: form.signIn === "PASSWORD" && form.password ? form.password : null, serverKeyType: picked?.type ?? null, serverKey: picked?.fingerprint ?? null,
      uploadFolder: form.uploadFolder.trim() || null, answersFolder: form.answersFolder.trim() || null, directUpload: form.directUpload,
    });
    ToasterService.success(t("Connected: signing in worked and both folders open"));
    onDone();
  }, "The connection was not saved");
  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(publicKey ?? "");
      ToasterService.success(t("Copied"));
    } catch {
      ToasterService.error("Could not copy");
    }
  };
  const input = (key: "agentName" | "host" | "port" | "username" | "uploadFolder" | "answersFolder", label: string, hint?: string) => (
    <label className="block">
      <span className={LABEL}>{t(label)}</span>
      <input className={`${INPUT} ${errors[key] ? "border-red-500" : ""}`} dir={key === "agentName" ? undefined : "ltr"} value={form[key]} autoComplete="off"
        inputMode={key === "port" ? "numeric" : undefined} onChange={(e) => set({ [key]: e.target.value })} />
      {errors[key] ? <span className="text-[11px] text-red-600">{t(errors[key])}</span> : hint && <span className="text-[11px] text-gray-500">{t(hint)}</span>}
    </label>
  );

  return (
    <Shell wide title={t("Connect to the WPS agent")} hint={t("Enter what the agent gave you for SFTP. It is saved only if signing in works.")} onClose={onClose}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {input("agentName", "Agent's name")}
        {input("username", "User name")}
        {input("host", "Server", "e.g. sftp.example.ae")}
        {input("port", "Port", "Usually 22")}
      </div>

      <h4 className={`${CARD_TITLE} mt-4`}>{t("The server's key")}</h4>
      <p className="mt-0.5 text-xs text-slate-500">{t("It proves this really is the agent's server. Compare it with the fingerprint the agent gave you; if none matches, don't connect.")}</p>
      <div className="mt-2 space-y-1.5">
        {keys.map((k) => (
          <label key={k.fingerprint} className="flex items-center gap-2 text-xs text-slate-800 dark:text-gray-100">
            <input type="radio" name="wps-server-key" checked={picked?.fingerprint === k.fingerprint} onChange={() => { setPicked(k); setErrors({}); }} />
            <span dir="ltr" className="break-all font-mono">{k.type} {k.fingerprint}</span>
          </label>
        ))}
        <button type="button" className={TOOL_BUTTON} disabled={busy !== "" || !form.host.trim()} onClick={() => void readKeys()}>
          <RefreshCw className="h-3.5 w-3.5" />{t(busy === "keys" ? "Reading..." : "Read the server's key")}
        </button>
        {keys.length > 0 && !picked && <p className="text-[11px] text-amber-700">{t("Pick the one that matches the agent's.")}</p>}
        {errors.serverKey && <p className="text-[11px] text-red-600">{t(errors.serverKey)}</p>}
      </div>

      <h4 className={`${CARD_TITLE} mt-4`}>{t("Signing in")}</h4>
      <div className="mt-1 flex gap-4 text-sm text-slate-800 dark:text-gray-100">
        <label className="flex items-center gap-2"><input type="radio" name="wps-sign-in" checked={form.signIn === "PASSWORD"} onChange={() => set({ signIn: "PASSWORD" })} />{t("Password")}</label>
        <label className="flex items-center gap-2"><input type="radio" name="wps-sign-in" checked={form.signIn === "KEY"} onChange={() => set({ signIn: "KEY" })} />{t("Key")}</label>
      </div>
      {form.signIn === "PASSWORD" ? (
        <label className="mt-2 block sm:max-w-[50%]">
          <span className={LABEL}>{t("The agent's password")}</span>
          <input type="password" autoComplete="new-password" dir="ltr" className={`${INPUT} ${errors.password ? "border-red-500" : ""}`} value={form.password}
            placeholder={connection.hasPassword ? t("Kept; type it only to change it") : ""} onChange={(e) => set({ password: e.target.value })} />
          {errors.password && <span className="text-[11px] text-red-600">{t(errors.password)}</span>}
        </label>
      ) : (
        <div className="mt-2 text-xs text-slate-600 dark:text-gray-300">
          {publicKey ? (
            <>
              <p>{t("Give this public key to the agent. The private half stays on this server, encrypted.")}</p>
              <div className="mt-1 flex items-start gap-2">
                <code dir="ltr" className="max-h-20 flex-1 overflow-y-auto break-all rounded bg-slate-100 p-2 text-[11px] dark:bg-[#222222]">{publicKey}</code>
                <button type="button" className={TOOL_BUTTON} onClick={() => void copyKey()}><Copy className="h-3.5 w-3.5" />{t("Copy")}</button>
              </div>
              {replacing ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-amber-700">
                  {t("The present key stops working at once, and nothing is sent until the agent has the new one.")}
                  <button type="button" className={TOOL_BUTTON} disabled={busy !== ""} onClick={() => void makeKey()}>{t("Replace the key")}</button>
                  <button type="button" className={TOOL_BUTTON} onClick={() => setReplacing(false)}>{t("Keep it")}</button>
                </div>
              ) : (
                <button type="button" className="mt-1.5 text-cyan-700 hover:underline" onClick={() => setReplacing(true)}>{t("Make a new key")}</button>
              )}
            </>
          ) : (
            <button type="button" className={TOOL_BUTTON} disabled={busy !== ""} onClick={() => void makeKey()}>
              <KeyRound className="h-3.5 w-3.5" />{t("Make a key")}
            </button>
          )}
          {errors.signIn && <p className="mt-1 text-[11px] text-red-600">{t(errors.signIn)}</p>}
        </div>
      )}

      <h4 className={`${CARD_TITLE} mt-4`}>{t("Folders on the server")}</h4>
      <div className="mt-1 grid gap-3 sm:grid-cols-2">
        {input("uploadFolder", "Salary files go to", "e.g. /inbound; empty for the folder you land in")}
        {input("answersFolder", "Answers come from", "e.g. /outbound")}
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs text-slate-700 dark:text-gray-200">
        <input type="checkbox" className="mt-0.5" checked={form.directUpload} onChange={(e) => set({ directUpload: e.target.checked })} />
        <span>{t("Upload straight to the file's name")}
          <span className="block text-[11px] text-gray-500">{t("Only when the agent's server doesn't allow renaming. Otherwise the file gets its name once it is complete, so the agent never picks up half of it.")}</span>
        </span>
      </label>

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy === "save"} onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy !== "" || !form.host.trim() || !form.username.trim() || !picked} onClick={() => void save()}>
          {t(busy === "save" ? "Signing in..." : "Test and save")}
        </button>
      </div>
    </Shell>
  );
}