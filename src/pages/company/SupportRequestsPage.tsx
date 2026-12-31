import React, { useCallback, useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Plus, Send } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { INPUT, LABEL } from "../../messages/messageUi";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { RequestTable, RequestView } from "./supportRequestParts";
import { useSaving } from "./useSaving";
import { KINDS, SupportRequest, reason, su, supportApi } from "./supportRequests";

const EMPTY = "px-4 py-10 text-center text-sm text-slate-500 dark:text-gray-400";

function NewRequest({ page, onCancel, onSent }: { page: string | null; onCancel: () => void; onSent: (request: SupportRequest) => void }) {
  const [form, setForm] = useState({ kind: "PROBLEM", subject: "", text: "", blocked: false, page });
  const { busy, run } = useSaving();
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const sent = await supportApi.ask(form);
      ToasterService.success(su("Request {number} sent", { number: sent.number }));
      onSent(sent);
    }, (err) => ToasterService.error(su("The request couldn't be sent"), reason(err)));
  };
  return (
    <form className={`${CARD} space-y-4 p-4`} onSubmit={send}>
      <h2 className={CARD_TITLE}>{su("New request")}</h2>
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <div>
          <label className={LABEL} htmlFor="support-kind">{su("What is it about?")}</label>
          <select id="support-kind" className={INPUT} value={form.kind} onChange={(e) => set({ kind: e.target.value })}>
            {Object.entries(KINDS).map(([kind, name]) => <option key={kind} value={kind}>{su(name)}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="support-subject">{su("In a few words")}</label>
          <input id="support-subject" className={INPUT} required minLength={3} maxLength={150} dir="auto" value={form.subject} onChange={(e) => set({ subject: e.target.value })}
            placeholder={su("e.g. A quotation doesn't print")} />
        </div>
      </div>
      <div>
        <label className={LABEL} htmlFor="support-text">{su("Tell us more")}</label>
        <textarea id="support-text" className={INPUT} required rows={6} maxLength={5000} dir="auto" value={form.text} onChange={(e) => set({ text: e.target.value })}
          placeholder={su("What did you do, what did you expect, and what happened? Give document numbers if you can.")} />
        <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{su("Never write passwords or card numbers here.")}</p>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" checked={form.blocked} onChange={(e) => set({ blocked: e.target.checked })} /> {su("We can't work until this is solved")}
      </label>
      {form.page && (
        <p className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-gray-400">
          {su("Page: {page}", { page: `\u2066${form.page}\u2069` })}
          <button type="button" className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => set({ page: null })}>{su("Leave the page out")}</button>
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onCancel}>{su("Cancel")}</button>
        <button type="submit" className={PRIMARY_BUTTON} disabled={busy || form.subject.trim().length < 3 || !form.text.trim()}><Send className="h-4 w-4" aria-hidden="true" /> {su("Send")}</button>
      </div>
    </form>
  );
}

function Opened({ id, onBack }: { id: string; onBack: () => void }) {
  const [request, setRequest] = useState<SupportRequest | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const { busy, run } = useSaving();
  useEffect(() => {
    let left = false;
    supportApi.one(id).then((r) => !left && setRequest(r)).catch((err) => !left && setFailed(reason(err)));
    return () => { left = true; };
  }, [id]);
  if (!request) {
    return (
      <section className={`${CARD} ${EMPTY}`}>
        <p>{failed ? `${su("This request couldn't be opened")}. ${failed}` : su("Loading…")}</p>
        {failed && <button type="button" className={`${SECONDARY_BUTTON} mt-3`} onClick={onBack}>{su("All requests")}</button>}
      </section>
    );
  }
  const write = () => run(async () => {
    setRequest(await supportApi.write(request.id, text));
    setText("");
  }, (err) => ToasterService.error(su("The message couldn't be sent"), reason(err)));
  const solved = () => run(async () => setRequest(await supportApi.solved(request.id)), (err) => ToasterService.error(su("That couldn't be saved"), reason(err)));
  return (
    <RequestView request={request} onBack={onBack}>
      <div className="space-y-2">
        <label className={LABEL} htmlFor="support-write">{su("Write to MyTrade")}</label>
        <textarea id="support-write" className={INPUT} rows={4} maxLength={5000} dir="auto" disabled={busy} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-gray-400">
            {request.status === "RESOLVED" ? su("Writing again opens the request again.") : su("Never write passwords or card numbers here.")}
          </span>
          <span className="flex gap-2">
            {request.status !== "RESOLVED" && <button type="button" className={SECONDARY_BUTTON} disabled={busy || !!text.trim()} onClick={solved}>{su("Mark as solved")}</button>}
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !text.trim()} onClick={write}><Send className="h-4 w-4" aria-hidden="true" /> {su("Send")}</button>
          </span>
        </div>
      </div>
    </RequestView>
  );
}

function List({ admin, onOpen, onNew }: { admin: boolean; onOpen: (id: number) => void; onNew: () => void }) {
  const [rows, setRows] = useState<SupportRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    supportApi.mine().then(setRows).catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{su(admin ? "Your company's requests" : "Your requests")}</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{su("Ask the people who run MyTrade. The answer comes here, and your bell tells you.")}</p>
        </div>
        <button type="button" className={PRIMARY_BUTTON} onClick={onNew}><Plus className="h-4 w-4" aria-hidden="true" /> {su("New request")}</button>
      </div>
      {rows?.length ? <RequestTable rows={rows} onOpen={onOpen} /> : (
        <div className={EMPTY}>
          <p>{su(failed ? "The requests couldn't be loaded" : rows ? "You haven't asked anything yet" : "Loading…")}</p>
          {failed && <button type="button" className={`${SECONDARY_BUTTON} mt-3`} onClick={load}>{su("Try again")}</button>}
        </div>
      )}
    </section>
  );
}

/** Settings → MyTrade support: people at a company ask MyTrade's own support and read the answers. ?show= opens one, ?new= writes one (?page=: about that page). */
const SupportRequestsPage: React.FC = () => {
  const { access } = useContext(AuthContext);
  const [params, setParams] = useSearchParams();
  const show = params.get("show");
  const list = () => setParams({});
  return (
    <>
      <PageMeta title={su("MyTrade support")} description="Ask MyTrade's support and read the answers" />
      <PageBreadcrumb pageTitle={su("MyTrade support")} />
      <div className={PAGE_BODY}>
        {access.superAdmin ? (
          <section className={`${CARD} ${EMPTY}`}>
            <p>{su("You run MyTrade: companies' requests are on the Platform page.")}</p>
            <Link className={`${SECONDARY_BUTTON} mt-3`} to="/platform/support-requests">{su("Open Support requests")}</Link>
          </section>
        ) : show ? <Opened key={show} id={show} onBack={list} />
          : params.has("new") ? <NewRequest page={params.get("page")} onCancel={list} onSent={(r) => setParams({ show: String(r.id) }, { replace: true })} />
          : <List admin={hasPermission(access, "USERS:ADMIN")} onOpen={(id) => setParams({ show: String(id) })} onNew={() => setParams({ new: "1" })} />}
      </div>
    </>
  );
};

export default SupportRequestsPage;
