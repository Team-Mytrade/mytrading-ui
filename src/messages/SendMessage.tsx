import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { PaperAirplaneIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../context/AuthContext";
import { ToasterService } from "../Services/ToasterService";
import { t } from "../i18n/i18n";
import { ConsentState, choiceOf, lookupConsent } from "../consent/consentApi";
import { ConsentChip } from "../consent/ContactConsent";
import { apiError } from "../utils/apiError";
import {
  Composer, KIND_SHORT, MESSAGES_API, MessageKind, MessageRecord, Rendered, SentMessage, canSendMessages, hasField, isArabic, languageName, said, variableName,
} from "./messagesApi";
import AiDraft from "./AiDraft";
import { Bubble, INPUT, LABEL, MAIN, MessageFrame, NOTE, QUIET } from "./messageUi";

// "Send a message" on leads, contacts, deals and customers (backlog 8.5.3)

type Loaded<T> = T | null | "failed";

/** The message itself: whom it goes to, from which template, what it says. */
function MessageDialog({ record, id, onClose, onSent }: { record: MessageRecord; id: number; onClose: () => void; onSent?: () => void }) {
  const api = `${MESSAGES_API}/${record.toLowerCase()}/${id}`;
  const [composer, setComposer] = useState<Loaded<Composer>>(null);
  const [to, setTo] = useState("");
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [language, setLanguage] = useState("");
  const [draft, setDraft] = useState<Loaded<Rendered>>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});
  // Typed over what the template said: another address doesn't throw it away
  const [edited, setEdited] = useState(false);
  const [marketing, setMarketing] = useState(false);
  // The company mailbox an email goes from; null: the company's address
  const [mailboxId, setMailboxId] = useState<number | null>(null);
  const [consent, setConsent] = useState<ConsentState | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    axios.get<Composer>(api).then((res) => {
      if (!live) return;
      setComposer(res.data);
      setTo(res.data.addresses[0]?.address ?? "");
      setMailboxId(res.data.mailboxes?.[0]?.id ?? null);
    }).catch(() => live && setComposer("failed"));
    return () => {
      live = false;
    };
  }, [api]);

  const ready = composer && composer !== "failed" ? composer : null;
  const address = ready?.addresses.find((a) => a.address === to) ?? null;
  const email = address?.channel === "EMAIL";
  const choices = (ready?.templates ?? []).filter((x) => (email ? x.kind === "EMAIL" : x.kind === "WHATSAPP_OWN" || (x.kind === "WHATSAPP" && ready?.whatsApp)));
  const template = choices.find((x) => x.id === templateId) ?? null;
  const kind: MessageKind = template ? template.kind : email ? "EMAIL" : "WHATSAPP_OWN";
  const offer = template ? template.purpose === "MARKETING" : marketing;
  const channel = email ? "EMAIL" : "WHATSAPP";

  // What they agreed to on this channel; the service asks again before it goes
  useEffect(() => {
    setConsent(null);
    if (!to) return undefined;
    let live = true;
    lookupConsent([{ channel, address: to }]).then((states) => live && setConsent(states[0] ?? null)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [to, channel]);

  // Filled in for this person. Only the last answer counts
  const asked = useRef(0);
  const fill = (id: number, lang: string, whom: string) => {
    const mine = ++asked.current;
    setDraft(null);
    axios.post<Rendered>(`${api}/preview`, { templateId: id, language: lang || null, to: whom }).then((res) => {
      if (mine !== asked.current) return;
      setDraft(res.data);
      setLanguage(res.data.language);
      setSubject(res.data.subject ?? "");
      setBody(res.data.body ?? "");
      setVariables(Object.fromEntries(res.data.variables.map((v) => [v.key, v.value])));
      setEdited(false);
    }).catch((err) => {
      if (mine !== asked.current) return;
      setDraft("failed");
      ToasterService.error(t(apiError(err, "The template could not be filled in")));
    });
  };
  const choose = (next: number | null) => {
    setTemplateId(next);
    setLink(null);
    if (next === null) {
      asked.current++;
      setDraft(null);
    } else {
      fill(next, language || (ready?.language ?? ""), to);
    }
  };
  const moveTo = (next: string) => {
    const before = email;
    setTo(next);
    setLink(null);
    const after = ready?.addresses.find((a) => a.address === next)?.channel === "EMAIL";
    if (before !== after) choose(null);
    else if (templateId !== null && !edited) fill(templateId, language, next);
  };
  const change = (what: () => void) => {
    what();
    setEdited(true);
    setLink(null);
  };

  const filled = draft && draft !== "failed" ? draft : null;
  const open = kind === "WHATSAPP" ? Object.values(variables).some((v) => hasField(v) || !v.trim()) : hasField(subject) || hasField(body);
  const complete = kind === "WHATSAPP" ? !!filled : body.trim() !== "" && (kind !== "EMAIL" || subject.trim() !== "");
  const choice = consent ? choiceOf(consent) : null;
  const unwanted = choice === "BLOCKED" || (offer && choice !== null && choice !== "GIVEN");
  const waiting = templateId !== null && !filled;
  const send = async () => {
    // Opened before the answer: after it, the browser takes the window for an advertisement
    const own = kind === "WHATSAPP_OWN" ? window.open("", "_blank") : null;
    try {
      setBusy(true);
      const { data } = await axios.post<SentMessage>(`${api}/send`, {
        templateId, kind, marketing, language: language || null, to, subject: kind === "EMAIL" ? subject : null, body: kind === "WHATSAPP" ? null : body, variables: kind === "WHATSAPP" ? variables : null,
        mailboxId: kind === "EMAIL" ? mailboxId : null,
      });
      if (!data.logged) ToasterService.warning(t("It went out, but could not be noted as an interaction. Please note it yourself."));
      onSent?.();
      if (data.url) {
        if (own) {
          own.opener = null;
          own.location.href = data.url;
        } else {
          setLink(data.url);
          return;
        }
      }
      ToasterService.success(t(data.url ? "Opened in WhatsApp. It is noted as an interaction." : "Message sent"));
      onClose();
    } catch (err) {
      own?.close();
      ToasterService.error(t(apiError(err, "The message could not be sent")));
    } finally {
      setBusy(false);
    }
  };

  const label = kind === "EMAIL" ? "Send email" : kind === "WHATSAPP" ? "Send by WhatsApp" : "Open in WhatsApp";
  return (
    <MessageFrame id="message-title" title={t("Send a message")} subtitle={ready?.label} onClose={onClose} footer={(
      <>
        <button type="button" className={QUIET} disabled={busy} onClick={onClose}>{t(link ? "Close" : "Cancel")}</button>
        {link ? <a className={`${MAIN} inline-flex items-center`} href={link} target="_blank" rel="noreferrer" onClick={onClose}>{t("Open WhatsApp")}</a>
          : address && <button type="button" className={MAIN} disabled={busy || waiting || open || !complete || unwanted} onClick={send}>{busy ? t("Sending…") : t(label)}</button>}
      </>
    )}>
      {composer === null && <p className="text-sm text-slate-400">{t("Loading…")}</p>}
      {composer === "failed" && <p className="text-sm text-slate-500">{t("Messages can't be written right now. Please try again.")}</p>}
      {ready && ready.addresses.length === 0 && <p className="text-sm text-slate-500">{t("There is no email address or phone number to write to.")}</p>}
      {ready && address && (
        <>
          <div className="space-y-3">
            <label className="block">
              <span className={LABEL}>{t("To")}</span>
              <select className={INPUT} value={to} disabled={busy} onChange={(e) => moveTo(e.target.value)} data-to>
                {ready.addresses.map((a) => <option key={a.address} value={a.address}>{`${a.name ? `${a.name} · ` : ""}${a.address}`}</option>)}
              </select>
            </label>
            {email && (ready.mailboxes?.length ?? 0) > 0 && (
              <label className="block">
                <span className={LABEL}>{t("From")}</span>
                <select className={INPUT} value={mailboxId ?? ""} disabled={busy} onChange={(e) => setMailboxId(e.target.value ? Number(e.target.value) : null)} data-from>
                  {ready.mailboxes?.map((m) => <option key={m.id} value={m.id}>{m.address}</option>)}
                  <option value="">{t("Your company's usual address")}</option>
                </select>
              </label>
            )}
            <label className="block">
              <span className={LABEL}>{t("Template")}</span>
              <select className={INPUT} value={templateId ?? ""} disabled={busy} onChange={(e) => choose(e.target.value ? Number(e.target.value) : null)} data-template>
                <option value="">{t(email ? "None: write the email yourself" : "None: write it yourself, from your own phone")}</option>
                {choices.map((x) => <option key={x.id} value={x.id}>{email ? x.name : `${x.name} (${t(KIND_SHORT[x.kind])})`}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {choice && <ConsentChip choice={choice} />}
            {template && template.languages.length > 1 && (
              <span className="inline-flex gap-1" data-languages>
                {template.languages.map((l) => (
                  <button key={l} type="button" disabled={busy} aria-pressed={l === language} onClick={() => fill(template.id, l, to)}
                    className={`rounded-md px-2 py-0.5 font-semibold ring-1 ${l === language ? "bg-cyan-600 text-white ring-cyan-600" : "ring-slate-200 hover:bg-slate-50 dark:ring-gray-700"}`}>{languageName(l)}</button>
                ))}
              </span>
            )}
          </div>
          {choice === "BLOCKED" && <p className={NOTE} data-unwanted>{t("They asked for no messages at all here.")}</p>}
          {unwanted && choice !== "BLOCKED" && <p className={NOTE} data-unwanted>{t("This is news or an offer, and they haven't agreed to those here.")}</p>}
          {templateId !== null && draft === null && <p className="text-sm text-slate-400">{t("Loading…")}</p>}
          {filled && kind === "WHATSAPP" && (
            <>
              {filled.variables.map((v) => (
                <label key={v.key} className="block">
                  <span className={LABEL}>{t(v.key.startsWith("header:") ? "Instead of {variable} in the heading" : "Instead of {variable}", { variable: variableName(v.key) })}</span>
                  <input className={INPUT} dir="auto" maxLength={1000} value={variables[v.key] ?? ""} disabled={busy} onChange={(e) => change(() => setVariables({ ...variables, [v.key]: e.target.value }))} />
                </label>
              ))}
              <Bubble language={filled.language} header={said(filled.header, "header:", variables)} body={said(filled.body, "body:", variables)} footer={filled.footer} buttons={filled.buttons} />
            </>
          )}
          {kind !== "WHATSAPP" && (templateId === null || filled) && (
            <>
              {/* 8.6.6: an AI draft from the record, when no template is used */}
              {templateId === null && (
                <AiDraft record={record} id={id} channel={email ? "EMAIL" : "WHATSAPP"} toName={address?.name ?? null} disabled={busy}
                  onDraft={(d) => change(() => { if (email) setSubject(d.subject ?? ""); setBody(d.body); })} />
              )}
              {kind === "EMAIL" && (
                <label className="block">
                  <span className={LABEL}>{t("Subject")} *</span>
                  <input className={INPUT} dir="auto" maxLength={300} value={subject} disabled={busy} onChange={(e) => change(() => setSubject(e.target.value))} />
                </label>
              )}
              <label className="block">
                <span className={LABEL}>{t("Message")} *</span>
                <textarea className={INPUT} dir={templateId !== null && isArabic(language) ? "rtl" : "auto"} rows={kind === "EMAIL" ? 11 : 5} maxLength={kind === "EMAIL" ? 20000 : 1500} value={body} disabled={busy}
                  onChange={(e) => change(() => setBody(e.target.value))} />
              </label>
            </>
          )}
          {open && complete && <p className={NOTE} data-open>{t("What is written ${…} isn't known here: write it yourself or take it out.")}</p>}
          {template === null && (
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={marketing} disabled={busy} onChange={(e) => setMarketing(e.target.checked)} /> {t("This is news or an offer")}
            </label>
          )}
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t(kind === "EMAIL" && mailboxId !== null ? "It comes from this mailbox in your name; their answer comes back to it and is shown on this record. It is noted as an interaction."
              : kind === "EMAIL" ? "It comes from your company's address in your name; their answer comes to your email. It is noted as an interaction."
              : kind === "WHATSAPP" ? "It goes from your company's WhatsApp number and is noted as an interaction."
              : "WhatsApp opens with this text on your own phone or computer; you press send there. It is noted as an interaction.")}
          </p>
        </>
      )}
    </MessageFrame>
  );
}

/** The button, for those who may write interactions. */
export default function SendMessage({ record, id, variant = "drawer", onSent }: { record: MessageRecord; id: number; variant?: "drawer" | "button"; onSent?: () => void }) {
  const { access } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  if (!canSendMessages(access)) return null;
  return (
    <>
      <button type="button" data-send-message onClick={() => setOpen(true)}
        className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 ${variant === "drawer" ? "mt-4 w-full" : ""}`}>
        <PaperAirplaneIcon className="h-4 w-4 rtl:-scale-x-100" /> {t("Send a message")}
      </button>
      {open && <MessageDialog record={record} id={id} onClose={() => setOpen(false)} onSent={onSent} />}
    </>
  );
}
