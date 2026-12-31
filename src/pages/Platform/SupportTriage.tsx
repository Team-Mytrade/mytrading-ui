import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { APP_MODULES, MODULE_LABELS, type AppModule } from "../../access/access";
import { errorText } from "../../access/accessApi";
import { Chip, INPUT, LABEL } from "../../messages/messageUi";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { when, type SupportRequest } from "../company/supportRequests";
import { TRIAGE_KINDS, URGENCIES, closestPages, helpLink, helpTitle, tr, triageApi, type HelpPage, type Proposal, type Sort, type SortForm } from "./triageParts";

const TONE = { URGENT: "red", HIGH: "amber" } as const;
const moduleName = (module: string): string => tr(MODULE_LABELS[module as AppModule] ?? module);
const why = (err: unknown): string => tr(errorText(err, "Please try again.").replace(/^[a-zA-Z]+: /, ""));

/** What the list shows of a sort. */
export function SortChips({ sort }: { sort?: Sort }) {
  if (!sort) return null;
  return (
    <>
      <Chip tone={TONE[sort.urgency as keyof typeof TONE] ?? "grey"} text={tr(URGENCIES[sort.urgency] ?? sort.urgency)} />
      {sort.module && <Chip tone="grey" text={moduleName(sort.module)} />}
    </>
  );
}

function Choice({ id, label, value, options, empty, disabled, onChange }: {
  id: string; label: string; value: string; options: [string, string][]; empty: string; disabled: boolean; onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className={LABEL} htmlFor={id}>{tr(label)}</label>
      <select id={id} className={INPUT} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">{tr(empty)}</option>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}

/** On an opened request: what it is, how urgent, which module and what helps. AI proposes; only what the operator saves counts. */
export default function SupportTriage({ request }: { request: SupportRequest }) {
  const [form, setForm] = useState<SortForm>({ kind: request.kind, urgency: "", module: null, helpPage: null, runbook: null });
  const [saved, setSaved] = useState<Sort | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "ready">("loading");
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState<"" | "ai" | "save">("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [pages, setPages] = useState<HelpPage[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const live = useRef(true);
  const id = request.id;

  const load = useCallback(() => {
    setState("loading");
    triageApi.sorts([id]).then(async ([sort]) => {
      // The saved page stays in the choices, also when it isn't one of the closest now
      const title = sort?.helpPage ? await helpTitle(sort.helpPage) : null;
      if (!live.current) return;
      if (sort) {
        setSaved(sort);
        setForm({ kind: sort.kind, urgency: sort.urgency, module: sort.module, helpPage: title ? sort.helpPage : null, runbook: sort.runbook });
        const key = sort.helpPage;
        if (key && title) setPages((now) => (now.some((p) => p.key === key) ? now : [...now, { key, title, text: "" }]));
      }
      setState("ready");
    }).catch(() => { if (live.current) setState("failed"); });
  }, [id]);
  useEffect(() => {
    live.current = true;
    load();
    triageApi.ready().then((yes) => { if (live.current) setAi(yes); }).catch(() => undefined);
    return () => { live.current = false; };
  }, [load]);
  useEffect(() => {
    let left = false;
    void closestPages(request).then((found) => {
      if (!left) setPages((now) => [...found, ...now.filter((p) => !p.text && !found.some((f) => f.key === p.key))]);
    }).catch(() => undefined);
    return () => { left = true; };
  }, [request]);

  const propose = async () => {
    setBusy("ai");
    setMessage(null);
    try {
      const sent = await closestPages(request);
      const found = await triageApi.propose(request, sent);
      if (!live.current) return;
      setProposal(found);
      setPages((now) => [...sent, ...now.filter((p) => !sent.some((s) => s.key === p.key))]);
      setForm({ kind: found.kind, urgency: found.urgency, module: found.module, helpPage: sent[found.helpPages[0]]?.key ?? null, runbook: found.runbooks[0]?.name ?? null });
    } catch (err) {
      if (live.current) setMessage(`${tr("The request couldn't be read")}. ${why(err)}`);
    } finally {
      if (live.current) setBusy("");
    }
  };
  const save = async () => {
    setBusy("save");
    setMessage(null);
    try {
      const sort = await triageApi.save(id, form);
      if (live.current) setSaved(sort);
    } catch (err) {
      if (live.current) setMessage(`${tr("The sort couldn't be saved")}. ${why(err)}`);
    } finally {
      if (live.current) setBusy("");
    }
  };

  const same = saved !== null && (["kind", "urgency", "module", "helpPage", "runbook"] as const).every((k) => saved[k] === form[k]);
  const off = busy !== "" || state !== "ready";
  const runbooks = [...new Set([...(proposal?.runbooks.map((r) => r.name) ?? []), ...(saved?.runbook ? [saved.runbook] : [])])];
  const section = proposal?.runbooks.find((r) => r.name === form.runbook);
  const set = (change: Partial<SortForm>) => setForm((now) => ({ ...now, ...change }));

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-support-triage>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{tr("Sort this request")}</h3>
          <p className="text-xs text-slate-500 dark:text-gray-400">{tr("Only MyTrade sees this. It changes nothing for the company.")}</p>
        </div>
        {ai && (
          <button type="button" className={`${SECONDARY_BUTTON} inline-flex items-center gap-1`} disabled={off} onClick={() => void propose()}>
            <Sparkles className="h-3.5 w-3.5 text-cyan-600" aria-hidden="true" /> {tr(busy === "ai" ? "Reading…" : "Sort with AI")}
          </button>
        )}
      </div>
      {state === "failed" ? (
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          {tr("The sort couldn't be loaded")}. <button type="button" className="font-semibold underline" onClick={load}>{tr("Try again")}</button>
        </p>
      ) : (
        <>
          {proposal && (
            <div className="space-y-1 rounded-lg bg-cyan-50/60 p-3 text-sm text-slate-700 dark:bg-cyan-950/20 dark:text-gray-200" data-proposal>
              <p dir="auto">{proposal.summary}</p>
              {proposal.why && <p className="text-xs" dir="auto">{proposal.why}</p>}
              {proposal.raised && <p className="text-xs text-amber-800 dark:text-amber-300">{tr("Raised to High because they can't work.")}</p>}
              {proposal.missing.length > 0 && (
                <div className="text-xs">
                  <span className="font-semibold">{tr("Ask them:")}</span>
                  <ul className="list-disc ps-5">{proposal.missing.map((m) => <li key={m} dir="auto">{m}</li>)}</ul>
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {tr("Proposed by AI. Check it, then save.")} {tr("Company and person aren't sent, and email addresses, long numbers and passwords in the text are hidden. Nothing is answered for you.")}
              </p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Choice id="triage-kind" label="Kind" empty="Choose" disabled={off} value={form.kind} onChange={(kind) => set({ kind })}
              options={Object.entries(TRIAGE_KINDS).map(([k, text]) => [k, tr(text)])} />
            <Choice id="triage-urgency" label="Urgency" empty="Choose" disabled={off} value={form.urgency} onChange={(urgency) => set({ urgency })}
              options={Object.entries(URGENCIES).map(([k, text]) => [k, tr(text)])} />
            <Choice id="triage-module" label="Module" empty="None" disabled={off} value={form.module ?? ""} onChange={(module) => set({ module: module || null })}
              options={APP_MODULES.map((m) => [m, moduleName(m)])} />
            <Choice id="triage-help" label="Help page" empty="None" disabled={off} value={form.helpPage ?? ""} onChange={(helpPage) => set({ helpPage: helpPage || null })}
              options={pages.map((p) => [p.key, p.title])} />
            {runbooks.length > 0 && (
              <Choice id="triage-runbook" label="Runbook section" empty="None" disabled={off} value={form.runbook ?? ""} onChange={(runbook) => set({ runbook: runbook || null })}
                options={runbooks.map((r) => [r, r])} />
            )}
          </div>
          {section && (
            <details className="text-xs text-slate-700 dark:text-gray-200">
              <summary className="cursor-pointer font-semibold"><bdi dir="ltr">RUNBOOKS.md: {section.name}</bdi></summary>
              <p className="mt-1 max-h-64 overflow-y-auto whitespace-pre-wrap text-start" dir="ltr">{section.text}</p>
            </details>
          )}
          {message && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{message}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-gray-400">
            <span>
              {state === "ready" && (saved ? tr("Sorted by {name}, {when}", { name: `\u2068${saved.setBy}\u2069`, when: when(saved.setAt) }) : tr("Not sorted yet"))}
              {form.helpPage && <> · <Link className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300" to={helpLink(form.helpPage)} target="_blank">{tr("Open the help page")}</Link></>}
            </span>
            <button type="button" className={SECONDARY_BUTTON} disabled={off || same || !form.kind || !form.urgency} onClick={() => void save()}>{tr(busy === "save" ? "Saving…" : "Save the sort")}</button>
          </div>
        </>
      )}
    </div>
  );
}
