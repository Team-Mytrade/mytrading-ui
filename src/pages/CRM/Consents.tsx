import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { ClipboardDocumentIcon, HandRaisedIcon, PlusIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { CANCEL_BUTTON, ConsentChip, ConsentDialog, ConsentFrame, ConsentHistory, SAVE_BUTTON, consentMessage, copyOwnPage } from "../../consent/ContactConsent";
import {
  CHANNELS, CHANNEL_LABELS, CHOICE_LABELS, CONSENTS_API, ConsentAddress, ConsentChannel, ConsentListing, ConsentRow, ConsentState, PHONE_CHANNELS, RepliesSetup,
  STAFF_SOURCES, canChangeConsent, choiceOf, lookupConsent, sourceLabel,
} from "../../consent/consentApi";
import { crmDateTime } from "./crmShared";

// CRM → Consent & Opt-outs (backlog 8.5.1): every address that agreed to something or opted out, a list pasted in, and
// where STOP replies come in. CRM admins and company administrators; the replies are for the latter.

const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";
const INPUT =
  "w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const QUIET = "h-8 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200";
const MOST = 5000;
const STATES: [string, string][] = [["", "Everyone"], ["OPTED_OUT", "Opted out"], ["BLOCKED", CHOICE_LABELS.BLOCKED], ["REFUSED", CHOICE_LABELS.REFUSED], ["GIVEN", CHOICE_LABELS.GIVEN]];

type Shown = ConsentRow & { id: string };

function AddMany({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [channel, setChannel] = useState<ConsentChannel>("EMAIL");
  const [what, setWhat] = useState("REFUSED");
  const [source, setSource] = useState("IMPORT");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ changed: number; unchanged: number; kept: number; invalid: string[] } | null>(null);
  const agreed = what === "GIVEN";
  const ready = lines.trim() !== "" && (!agreed || note.trim().length >= 5);
  const save = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post(`${CONSENTS_API}/many`, { channel, what, source, note: note.trim() || null, lines });
      setResult(data);
      onDone();
    } catch (err) {
      ToasterService.error(t(consentMessage(err, "The list could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ConsentFrame id="consent-many" title={t("Add a list")} onClose={onClose}
      footer={result ? <button type="button" className={SAVE_BUTTON} onClick={onClose}>{t("Done")}</button> : (
        <>
          <button type="button" className={CANCEL_BUTTON} disabled={busy} onClick={onClose}>{t("Cancel")}</button>
          <button type="button" className={SAVE_BUTTON} disabled={busy || !ready} onClick={save}>{busy ? t("Saving…") : t("Save")}</button>
        </>
      )}>
      {result ? (
        <div className="space-y-2 text-sm text-gray-700 dark:text-gray-200" data-result>
          <p>{t("{changed} saved, {unchanged} were so already.", { changed: String(result.changed), unchanged: String(result.unchanged) })}</p>
          {result.kept > 0 && <p>{t("{kept} had opted out: a list doesn't undo that. Change them one by one, with a note.", { kept: String(result.kept) })}</p>}
          {result.invalid.length > 0 && (
            <div>
              <p>{t("Not an address, left out:")}</p>
              <ul dir="ltr" className="mt-1 max-h-40 overflow-y-auto rounded-lg bg-slate-50 p-2 text-xs dark:bg-white/5">{result.invalid.map((x, i) => <li key={i} className="break-all">{x}</li>)}</ul>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={LABEL}>{t("Channel")}</span>
              <select className={`h-9 ${INPUT}`} value={channel} onChange={(e) => setChannel(e.target.value as ConsentChannel)}>
                {CHANNELS.map((c) => <option key={c} value={c}>{t(CHANNEL_LABELS[c])}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>{t("These people")}</span>
              <select className={`h-9 ${INPUT}`} value={what} onChange={(e) => setWhat(e.target.value)}>
                {(["REFUSED", "BLOCKED", "GIVEN"] as const).map((w) => <option key={w} value={w}>{t(CHOICE_LABELS[w])}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>{t("How do you know?")} *</span>
              <select className={`h-9 ${INPUT}`} value={source} onChange={(e) => setSource(e.target.value)}>
                {STAFF_SOURCES.map((s) => <option key={s} value={s}>{sourceLabel(s)}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>{t("Note")}{agreed ? " *" : ""}</span>
              <input className={`h-9 ${INPUT}`} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={agreed ? t("When and how they agreed") : ""} />
            </label>
          </div>
          <label className="block">
            <span className={LABEL}>{t("One address a line, a name after a comma if you like (up to 2,000 lines)")} *</span>
            <textarea dir="ltr" className={`py-2 font-mono text-xs ${INPUT}`} rows={8} value={lines} onChange={(e) => setLines(e.target.value)}
              placeholder={channel === "EMAIL" ? "anna@example.com, Anna" : "+971501234567, Anna"} />
          </label>
        </>
      )}
    </ConsentFrame>
  );
}

const PROBLEMS: Record<string, string> = {
  NOT_SET_UP: "Set the channel up first, in Notification Settings → Alert channels.",
  NO_APP_SECRET: "Add the app secret of your Meta app to the WhatsApp channel (Notification Settings → Alert channels); without it no reply is taken.",
};

function Replies() {
  const [setups, setSetups] = useState<RepliesSetup[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    axios.get<RepliesSetup[]>(`${CONSENTS_API}/replies`).then((res) => setSetups(Array.isArray(res.data) ? res.data : null)).catch(() => setSetups(null));
  }, []);
  const run = async (send: () => Promise<{ data: RepliesSetup }>, done: string) => {
    try {
      setBusy(true);
      const { data } = await send();
      setSetups((all) => (all ?? []).map((s) => (s.channel === data.channel ? data : s)));
      ToasterService.success(t(done));
    } catch (err) {
      ToasterService.error(t(consentMessage(err, "That could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      ToasterService.success(t("Copied"));
    } catch {
      ToasterService.info(t("Select the text and copy it"));
    }
  };
  const Value = ({ label, text }: { label: string; text: string }) => (
    <div className="mt-2">
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>{t(label)}</span>
        <button type="button" onClick={() => copy(text)} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
          <ClipboardDocumentIcon className="h-4 w-4" /> {t("Copy")}
        </button>
      </div>
      <code dir="ltr" className="block break-all rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:bg-gray-900 dark:text-gray-200">{text}</code>
    </div>
  );
  if (!setups) return null;
  return (
    <section className={CARD} data-replies>
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("STOP replies")}</h2>
      <p className="mt-0.5 max-w-3xl text-sm text-gray-500 dark:text-gray-400">
        {t("Someone who answers a WhatsApp message or an SMS with STOP gets nothing more on that channel; START lets invoices and reminders through again. Give your provider this address to send replies to.")}
      </p>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        {setups.map((s) => (
          <div key={s.channel} className="rounded-lg border border-slate-200 p-4 dark:border-gray-800" data-reply={s.channel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t(CHANNEL_LABELS[s.channel])}</h3>
              <span className="flex gap-2">
                {s.on && <button type="button" className={QUIET} disabled={busy} onClick={() => run(() => axios.delete(`${CONSENTS_API}/replies/${s.channel}`), "Replies switched off")}>{t("Switch off")}</button>}
                {s.problem !== "NOT_SET_UP" && (
                  <button type="button" className={QUIET} disabled={busy} onClick={() => run(() => axios.post(`${CONSENTS_API}/replies/${s.channel}`), s.on ? "New address made: give it to your provider" : "Replies switched on")}>
                    {t(s.on ? "Make a new address" : "Switch on")}
                  </button>
                )}
              </span>
            </div>
            {s.problem && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">{t(PROBLEMS[s.problem])}</p>}
            {s.on && s.path && <Value label={s.channel === "WHATSAPP" ? "Callback URL (Meta → WhatsApp → Configuration)" : "Address for incoming messages"} text={`${window.location.origin}${s.path}`} />}
            {s.on && s.channel === "WHATSAPP" && s.key && <Value label="Verify token" text={s.key} />}
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {t(s.channel === "WHATSAPP"
                ? "Subscribe to messages, and to user_preferences for WhatsApp's own \"Stop marketing messages\"."
                : "A sender name can't be answered, only a number can. Where replies don't come back, send people their own page instead.")}
            </p>
            {s.channel === "WHATSAPP" && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400" data-inbox-note>
                {t("Messages people write to your number come in at the same address and go to the CRM (CRM Settings → WhatsApp messages).")}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Consents() {
  const { access } = useContext(AuthContext);
  const [listing, setListing] = useState<ConsentListing | null | "failed">(null);
  const [channel, setChannel] = useState("");
  const [state, setState] = useState("");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ row: ConsentRow; states: ConsentState[] } | null>(null);
  const [history, setHistory] = useState<{ of: ConsentAddress; name: string | null } | null>(null);
  const mayChange = canChangeConsent(access);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const load = useCallback(() => {
    let live = true;
    axios.get<ConsentListing>(CONSENTS_API, { params: { channel, state, search, page: 0, size: MOST } })
      .then((res) => live && setListing(res.data)).catch(() => live && setListing("failed"));
    return () => {
      live = false;
    };
  }, [channel, state, search]);
  useEffect(() => load(), [load]);

  const edit = async (row: ConsentRow) => {
    try {
      // A phone number's other channels too
      const wanted = (row.channel === "EMAIL" ? (["EMAIL"] as ConsentChannel[]) : PHONE_CHANNELS).map((c) => ({ channel: c, address: row.address }));
      setEditing({ row, states: await lookupConsent(wanted) });
    } catch (err) {
      ToasterService.error(t(consentMessage(err, "What they agreed to could not be read")));
    }
  };

  const columns: ColumnDef<Shown>[] = [
    {
      key: "address", label: "Address", sortable: true, minWidth: 280,
      render: (row) => (
        <div className="min-w-0">
          <bdi dir="ltr" className="block break-all text-sm font-medium text-gray-900 dark:text-white">{row.address}</bdi>
          {row.name && <span className="text-xs text-gray-500"><bdi>{row.name}</bdi></span>}
        </div>
      ),
    },
    { key: "channel", label: "Channel", sortable: true, sortValueGetter: (row) => t(CHANNEL_LABELS[row.channel]), exportValueGetter: (row) => t(CHANNEL_LABELS[row.channel]), render: (row) => t(CHANNEL_LABELS[row.channel]) },
    { key: "consent", label: "Consent", sortable: true, minWidth: 190, sortValueGetter: (row) => t(CHOICE_LABELS[choiceOf(row)]), exportValueGetter: (row) => t(CHOICE_LABELS[choiceOf(row)]), render: (row) => <ConsentChip choice={choiceOf(row)} /> },
    {
      key: "source", label: "How", minWidth: 180, exportValueGetter: (row) => [sourceLabel(row.source), row.note].filter(Boolean).join(": "),
      render: (row) => <span className="text-xs text-gray-600 dark:text-gray-300">{sourceLabel(row.source)}{row.note ? `: ${row.note}` : ""}</span>,
    },
    { key: "at", label: "When", sortable: true, minWidth: 170, sortValueGetter: (row) => row.at ?? "", exportValueGetter: (row) => crmDateTime(row.at), render: (row) => <span className="text-xs text-gray-600 dark:text-gray-300">{crmDateTime(row.at)}</span> },
    { key: "by", label: "By", exportValueGetter: (row) => row.by ?? t("themselves"), render: (row) => <span className="text-xs text-gray-600 dark:text-gray-300">{row.by ?? t("themselves")}</span> },
    {
      key: "actions", label: "Actions", minWidth: 220,
      render: (row) => (
        <span className="flex flex-wrap gap-2 text-xs font-semibold">
          {mayChange && <button type="button" className="text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => edit(row)}>{t("Change")}</button>}
          <button type="button" className="text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setHistory({ of: { channel: row.channel, address: row.address }, name: row.name })}>{t("History")}</button>
          {mayChange && <button type="button" className="text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => copyOwnPage({ channel: row.channel, address: row.address })}>{t("Copy their page")}</button>}
        </span>
      ),
    },
  ];
  const found = listing && listing !== "failed" ? listing : null;
  const rows: Shown[] = (found?.rows ?? []).map((r) => ({ ...r, id: `${r.channel} ${r.address}` }));

  return (
    <>
      <PageMeta title={t("Consent & Opt-outs")} description="Who agreed to news and offers, and who opted out" />
      <PageBreadcrumb pageTitle="Consent & Opt-outs" />
      <div className="w-full space-y-4 px-3 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
            {t("Asked before every message to a customer, contact or supplier. News and offers go only to people who agreed to them; invoices, quotations and reminders go to everyone who didn't ask for nothing at all.")}
          </p>
          <button type="button" onClick={() => setAdding(true)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700">
            <PlusIcon className="h-4 w-4" /> {t("Add a list")}
          </button>
        </div>
        {found && (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {found.counts.map((c) => (
              <div key={c.channel} className={`${CARD} !p-4`} data-count={c.channel}>
                <p className="text-xs font-semibold text-slate-500">{t(CHANNEL_LABELS[c.channel])}</p>
                <p className="mt-1 text-sm text-gray-900 dark:text-white">
                  <span className="text-xl font-bold">{c.given}</span> {t("agreed")}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">{t("{refused} no news and offers · {blocked} nothing at all", { refused: String(c.refused), blocked: String(c.blocked) })}</p>
              </div>
            ))}
          </div>
        )}
        <section className={CARD}>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <label className="block w-40">
              <span className={LABEL}>{t("Channel")}</span>
              <select className={`h-9 ${INPUT}`} value={channel} onChange={(e) => setChannel(e.target.value)}>
                <option value="">{t("All")}</option>
                {CHANNELS.map((c) => <option key={c} value={c}>{t(CHANNEL_LABELS[c])}</option>)}
              </select>
            </label>
            <label className="block w-56">
              <span className={LABEL}>{t("Show")}</span>
              <select className={`h-9 ${INPUT}`} value={state} onChange={(e) => setState(e.target.value)}>
                {STATES.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </label>
            <label className="block min-w-[12rem] flex-1">
              <span className={LABEL}>{t("Address or name")}</span>
              <input className={`h-9 ${INPUT}`} value={typed} maxLength={100} onChange={(e) => setTyped(e.target.value)} />
            </label>
          </div>
          {listing === "failed" && <p className="text-sm text-gray-500">{t("The list could not be loaded.")}</p>}
          {found && found.total > rows.length && (
            <p className="mb-2 text-xs text-gray-500" data-more>{t("The latest {shown} of {total}: search to find the others.", { shown: String(rows.length), total: String(found.total) })}</p>
          )}
          {listing !== "failed" && (
            <ReusableTable<Shown> data={rows} columns={columns} loading={listing === null} pageSize={10} enableRowDetails={false}
              emptyState={(
                <div className="flex flex-col items-center py-8">
                  <HandRaisedIcon className="mb-2 h-10 w-10 text-gray-300" />
                  <p className="text-sm text-gray-500">{t(channel || state || search ? "Nobody like that." : "Nobody agreed to anything or opted out yet.")}</p>
                </div>
              )} />
          )}
        </section>
        {hasPermission(access, "USERS:ADMIN") && <Replies />}
        <p className="text-xs text-gray-500">
          {t("Someone's consent is also on their lead, contact and customer page.")}{" "}
          <Link className="text-cyan-700 hover:underline dark:text-cyan-300" to="/crm-settings">{t("The website form can ask for it too (CRM Settings).")}</Link>
        </p>
      </div>
      {adding && <AddMany onClose={() => setAdding(false)} onDone={load} />}
      {editing && <ConsentDialog name={editing.row.name} states={editing.states} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {history && <ConsentHistory of={history.of} name={history.name} onClose={() => setHistory(null)} />}
    </>
  );
}
