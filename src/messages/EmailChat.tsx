import { useCallback, useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { EnvelopeIcon, PaperClipIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../context/AuthContext";
import { hasPermission } from "../access/access";
import { ToasterService } from "../Services/ToasterService";
import { t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { crmDateTime } from "../pages/CRM/crmShared";
import { canMakeTicket, ticketStartState } from "../pages/CRM/ticketStart";
import { QUOTE_START_PATH, quoteStartState } from "../sales/quoteRequestDraft";
import { MESSAGES_API, MessageRecord, canMakeOrder, canSendMessages, confirmationSentApi } from "./messagesApi";
import AiReply from "./AiReply";
import ChatOrders from "./ChatOrders";
import WhereIsMyOrder from "./WhereIsMyOrder";
import { INPUT, MAIN, NOTE, QUIET } from "./messageUi";

// The email conversation with a lead, contact, deal or customer (backlog 8.5.5): what they wrote to the company's
// mailboxes and what was sent to them from there, and an answer that stays in their conversation.

// Of a sent mail that is counted: an indication, as mail programs fetch pictures themselves or not at all
export interface EmailSeen {
  openedAt: string | null;
  lastOpenedAt: string | null;
  opens: number;
  links: { url: string; times: number; lastAt: string }[];
}

export interface EmailItem {
  id: number;
  direction: "IN" | "OUT";
  address: string;
  name: string | null;
  subject: string | null;
  text: string | null;
  // All of it, when there is more than the new text (quoted earlier mails)
  body: string | null;
  files: string[];
  at: string;
  by: string | null;
  template: string | null;
  mailbox: string | null;
  threadKey: string;
  seen?: EmailSeen | null;
}

export interface EmailConversation {
  canAnswer: boolean;
  messages: EmailItem[];
}

export const REFRESH_MS = 30_000;

// A date or address written left to right keeps its order inside an Arabic sentence
const isolated = (text: string) => (text ? `⁨${text}⁩` : text);

export default function EmailChat({ record, id }: { record: MessageRecord; id: number }) {
  const { access } = useContext(AuthContext);
  const api = `${MESSAGES_API}/${record.toLowerCase()}/${id}/email`;
  const [chat, setChat] = useState<EmailConversation | null>(null);
  const [whole, setWhole] = useState<Set<number>>(new Set());
  const [answering, setAnswering] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  // 8.5.9 step 3: the order whose confirmation is in the answer box, and the orders list read again after it went out
  const [confirming, setConfirming] = useState<number | null>(null);
  const [ordersVersion, setOrdersVersion] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const allowed = hasPermission(access, "CRM:VIEW");

  const load = useCallback(() => {
    let live = true;
    axios.get<EmailConversation>(api, { quiet: true } as object)
      .then((res) => live && res.data && Array.isArray(res.data.messages) && setChat(res.data))
      // What is shown stays; a record whose mail can't be read shows no box
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api]);
  useEffect(() => {
    setChat(null);
    setAnswering(null);
    setText("");
    if (!allowed) return undefined;
    const stop = load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [load, allowed]);

  const count = chat?.messages.length ?? 0;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count]);

  if (!allowed || !chat || count === 0) return null;
  const mayWrite = canSendMessages(access);
  const canAnswer = mayWrite && chat.canAnswer;
  const answered = chat.messages.find((m) => m.id === answering) ?? null;
  // A service ticket from a mail they wrote (8.5.7): it follows that conversation from then on
  const mayTicket = canMakeTicket(record) && hasPermission(access, "CRM:CREATE");
  const makeTicket = (m: EmailItem) => navigate("/tickets", {
    state: ticketStartState({ record, id, channel: "EMAIL", sourceKey: m.threadKey, subject: (m.subject || "").replace(/^\s*((re|fwd?|aw|wg)\s*:\s*)+/i, "").slice(0, 200),
      description: [m.text || "", m.files.length ? `[${t("Files")}: ${m.files.join(", ")}]` : ""].filter(Boolean).join("\n").slice(0, 10000) }),
  });

  // A quotation from what they wrote (10.2 step 3); attachments stay in the mail, so the words only
  const mayQuote = hasPermission(access, "SALES:CREATE");
  const mayOrder = canMakeOrder(access);
  const makeQuote = (m: EmailItem, mode: "QUOTE" | "ORDER" = "QUOTE") => navigate(QUOTE_START_PATH, {
    state: quoteStartState({ text: [m.subject ? `Subject: ${m.subject}` : "", m.body || m.text || ""].filter(Boolean).join("\n").slice(0, 20000),
      record, id, from: `Email ${m.name || m.address}`, mode,
      conversation: mode === "ORDER" ? { channel: "EMAIL", key: m.threadKey || `MAIL-${m.id}`, messageId: m.id } : null }),
  });

  const send = async () => {
    if (!answered) return;
    try {
      setBusy(true);
      await axios.post(api, { messageId: answered.id, text });
      ToasterService.success(t("Answer sent"));
      setText("");
      setAnswering(null);
      load();
      if (confirming != null) {
        await axios.post(confirmationSentApi(confirming), {}, { quiet: true } as object).catch(() => undefined);
        setConfirming(null);
        setOrdersVersion((v) => v + 1);
      }
    } catch (err) {
      ToasterService.error(t(apiError(err, "The answer could not be sent")));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (which: number) => setWhole((before) => {
    const next = new Set(before);
    if (!next.delete(which)) next.add(which);
    return next;
  });

  return (
    <section data-email-chat className="mt-4 rounded-xl border border-slate-200 bg-white p-3 dark:border-gray-800 dark:bg-white/[0.03]">
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <EnvelopeIcon className="h-4 w-4 text-cyan-600" /> {t("Email")}
      </h4>
      <ChatOrders channel="EMAIL" keys={chat.messages.filter((m) => m.direction === "IN").map((m) => m.threadKey || `MAIL-${m.id}`)} version={ordersVersion}
        canConfirm={(key) => canAnswer && mayOrder && chat.messages.some((m) => m.direction === "IN" && (m.threadKey || `MAIL-${m.id}`) === key)}
        onConfirm={(o, written) => {
          // Answered in its thread: the mail it was made from, else their latest mail in that thread
          const inThread = chat.messages.filter((m) => m.direction === "IN" && (m.threadKey || `MAIL-${m.id}`) === o.key);
          const to = inThread.find((m) => m.id === o.messageId) ?? inThread[inThread.length - 1];
          if (!to) return;
          setAnswering(to.id);
          setText(written);
          setConfirming(o.id);
        }} />
      <div ref={box} className="max-h-96 space-y-2 overflow-y-auto pe-1" data-emails>
        {chat.messages.map((m) => {
          const mine = m.direction === "OUT";
          return (
            <div key={m.id} data-email={m.direction} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[92%] rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-gray-100 ${mine ? "bg-cyan-50 dark:bg-cyan-900/40" : "bg-slate-100 dark:bg-white/10"}`}>
                {m.subject && <p className="mb-1 break-words text-xs font-semibold" dir="auto">{m.subject}</p>}
                <p className="whitespace-pre-wrap break-words" dir="auto">{whole.has(m.id) && m.body ? m.body : m.text}</p>
                {m.files.length > 0 && (
                  <p className="mt-1 flex items-start gap-1 text-xs text-slate-600 dark:text-gray-300">
                    <PaperClipIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span className="break-all" dir="auto">{m.files.join(", ")}</span>
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
                  {[mine ? m.by : m.name || isolated(m.address), mine ? t("to {address}", { address: isolated(m.address) }) : null, m.template ? t("Template {name}", { name: m.template }) : null,
                    m.mailbox ? isolated(m.mailbox) : null, isolated(crmDateTime(m.at))].filter(Boolean).join(" · ")}
                </p>
                {mine && m.seen && (
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-gray-300" data-seen title={t("An indication: some mail programs open mails themselves, others don't show that they were opened.")}>
                    <span className="block">
                      {m.seen.opens === 0 || !m.seen.openedAt ? t("Not opened as far as is known")
                        : m.seen.opens === 1 ? t("Opened {at}", { at: isolated(crmDateTime(m.seen.openedAt)) })
                          : t("Opened {count} times, last {at}", { count: String(m.seen.opens), at: isolated(crmDateTime(m.seen.lastOpenedAt ?? m.seen.openedAt)) })}
                    </span>
                    {m.seen.links.map((l) => (
                      <span key={l.url} className="block break-all">{t("Clicked {link} ({count}×)", { link: isolated(l.url), count: String(l.times) })}</span>
                    ))}
                  </p>
                )}
                <p className="mt-1 flex gap-3 text-xs font-semibold">
                  {m.body && (
                    <button type="button" data-whole onClick={() => toggle(m.id)} className="text-cyan-700 hover:underline dark:text-cyan-300">{t(whole.has(m.id) ? "Show less" : "Show the whole mail")}</button>
                  )}
                  {canAnswer && (
                    <button type="button" data-answer-this disabled={busy || writing} onClick={() => { setAnswering(m.id); setConfirming(null); }} className="text-cyan-700 hover:underline dark:text-cyan-300">{t(mine ? "Write again" : "Answer")}</button>
                  )}
                  {!mine && mayQuote && (
                    <button type="button" data-make-quote onClick={() => makeQuote(m)} className="text-cyan-700 hover:underline dark:text-cyan-300">{t("Quote from this")}</button>
                  )}
                  {!mine && mayOrder && (
                    <button type="button" data-make-order onClick={() => makeQuote(m, "ORDER")} className="text-cyan-700 hover:underline dark:text-cyan-300">{t("Make an order")}</button>
                  )}
                  {!mine && mayTicket && m.threadKey && (
                    <button type="button" data-make-ticket onClick={() => makeTicket(m)} className="text-cyan-700 hover:underline dark:text-cyan-300">{t("Make a ticket")}</button>
                  )}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      {canAnswer && answered && (
        <div className="mt-3 space-y-2" data-email-answer>
          <p className="break-words text-xs text-slate-500 dark:text-gray-400">
            {t("To {address}, about: {subject}", { address: isolated(answered.address), subject: isolated(answered.subject || t("No subject")) })}
          </p>
          {confirming == null && answered.direction === "IN" && (
            <WhereIsMyOrder record={record} id={id} messageId={answered.id} version={answered.id} text={text} disabled={busy || writing} onReply={setText} />
          )}
          <textarea className={INPUT} rows={5} dir="auto" maxLength={20000} autoFocus value={text} disabled={busy || writing} placeholder={t("Answer…")} onChange={(e) => setText(e.target.value)} />
          {/* Not over an order's confirmation, nor where they wrote nothing in that conversation */}
          {confirming == null && chat.messages.some((m) => m.direction === "IN" && (m.id === answered.id || (m.threadKey && m.threadKey === answered.threadKey))) && (
            <AiReply key={`${api}|${answered.id}`} record={record} id={id} target={{ channel: "EMAIL", messageId: answered.id }} text={text} disabled={busy} onBusy={setWriting} onText={setText} />
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={QUIET} disabled={busy || writing} onClick={() => { setAnswering(null); setConfirming(null); }}>{t("Cancel")}</button>
            <button type="button" className={MAIN} disabled={busy || writing || !text.trim()} onClick={send}>{t(busy ? "Sending…" : "Send")}</button>
          </div>
        </div>
      )}
      {mayWrite && !chat.canAnswer && (
        <p className={`mt-3 ${NOTE}`} data-no-sender>{t("No mailbox can send yet: a CRM admin fills in the outgoing mail server under CRM Settings → Email messages.")}</p>
      )}
    </section>
  );
}
