import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ChatBubbleLeftRightIcon, DocumentTextIcon, LifebuoyIcon, PaperClipIcon, ShoppingCartIcon } from "@heroicons/react/24/outline";
import { QUOTE_START_PATH, quotableFile, quoteStartState } from "../sales/quoteRequestDraft";
import { AuthContext } from "../context/AuthContext";
import { hasPermission } from "../access/access";
import { ToasterService } from "../Services/ToasterService";
import { t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { crmDateTime } from "../pages/CRM/crmShared";
import { canMakeTicket, ticketStartState } from "../pages/CRM/ticketStart";
import { MESSAGES_API, MessageRecord, canMakeOrder, canSendMessages, confirmationSentApi } from "./messagesApi";
import AiReply from "./AiReply";
import ChatOrders from "./ChatOrders";
import WhereIsMyOrder from "./WhereIsMyOrder";
import { INPUT, MAIN, NOTE } from "./messageUi";

// The WhatsApp conversation with a lead, contact, deal or customer (backlog 8.5.4): what they sent to the company's
// number and what was sent to them, and an answer while they wrote in the last 24 hours.

export interface ChatMessage {
  id: number;
  direction: "IN" | "OUT";
  phone: string;
  name: string | null;
  kind: string;
  body: string | null;
  media: boolean;
  mediaType: string | null;
  fileName: string | null;
  at: string;
  status: string;
  statusDetail: string | null;
  by: string | null;
  template: string | null;
}

export interface Conversation {
  on: boolean;
  messages: ChatMessage[];
  // By number: until when they may be answered freely
  open: Record<string, string>;
}

const KINDS: Record<string, string> = { image: "Photo", video: "Video", audio: "Voice message", sticker: "Sticker", document: "Document", location: "Location", contacts: "Contact", reaction: "Reaction" };
const TICKS: Record<string, string> = { SENT: "✓", DELIVERED: "✓✓", READ: "✓✓" };
export const REFRESH_MS = 20_000;

// A date written left to right keeps its order inside an Arabic sentence
const isolated = (text: string) => (text ? `⁨${text}⁩` : text);

/** What a message says, as one line when it isn't text. */
export const shownBody = (m: Pick<ChatMessage, "kind" | "body" | "fileName">) => {
  const what = KINDS[m.kind] ? `[${t(KINDS[m.kind])}${m.kind === "document" && m.fileName ? `: ${m.fileName}` : ""}]` : "";
  return [what, m.body ?? ""].filter(Boolean).join(" ");
};

/** The numbers still open, latest first. */
export const openNumbers = (open: Record<string, string>, now = Date.now()) =>
  Object.entries(open).filter(([, until]) => Date.parse(until) > now).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1])).map(([phone]) => phone);

export default function WhatsAppChat({ record, id }: { record: MessageRecord; id: number }) {
  const { access } = useContext(AuthContext);
  const api = `${MESSAGES_API}/${record.toLowerCase()}/${id}/whatsapp`;
  const [chat, setChat] = useState<Conversation | null | "failed">(null);
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  // 8.5.9 step 3: the order whose confirmation is in the answer box, and the orders list read again after it went out
  const [confirming, setConfirming] = useState<number | null>(null);
  const [ordersVersion, setOrdersVersion] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const allowed = hasPermission(access, "CRM:VIEW");

  const load = useCallback(() => {
    let live = true;
    axios.get<Conversation>(api, { quiet: true } as object).then((res) => live && setChat(res.data && Array.isArray(res.data.messages) ? { ...res.data, open: res.data.open ?? {} } : "failed")).catch(() => live && setChat((before) => (before && before !== "failed" ? before : "failed")));
    return () => {
      live = false;
    };
  }, [api]);
  useEffect(() => {
    if (!allowed) return undefined;
    const stop = load();
    // Looked at again while it is open and the page is seen
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [load, allowed]);

  const ready = chat && chat !== "failed" ? chat : null;
  const open = useMemo(() => (ready ? openNumbers(ready.open) : []), [ready]);
  useEffect(() => {
    if (open.length > 0 && !open.includes(to)) setTo(open[0]);
  }, [open, to]);
  const count = ready?.messages.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [count]);

  if (!allowed || !ready || (!ready.on && ready.messages.length === 0)) return null;
  const canAnswer = canSendMessages(access) && ready.on;
  // A service ticket from what they wrote since the last answer (8.5.7): it follows their number from then on
  const lastIn = [...ready.messages].reverse().find((m) => m.direction === "IN");
  const makeTicket = () => {
    if (!lastIn) return;
    const since = ready.messages.slice(ready.messages.map((m) => m.direction).lastIndexOf("OUT") + 1).filter((m) => m.direction === "IN" && m.phone === lastIn.phone);
    const description = (since.length ? since : [lastIn]).map(shownBody).filter(Boolean).join("\n").slice(0, 10000);
    navigate("/tickets", { state: ticketStartState({ record, id, channel: "WHATSAPP", sourceKey: lastIn.phone, subject: "", description }) });
  };
  // A quotation from what they asked since the last answer (10.2 step 3), with the last photo or PDF they sent
  const mayQuote = hasPermission(access, "SALES:CREATE");
  const mayOrder = canMakeOrder(access);
  const makeQuote = (mode: "QUOTE" | "ORDER" = "QUOTE") => {
    if (!lastIn) return;
    const since = ready.messages.slice(ready.messages.map((m) => m.direction).lastIndexOf("OUT") + 1).filter((m) => m.direction === "IN" && m.phone === lastIn.phone);
    const asked = since.length ? since : [lastIn];
    const text = asked.filter((m) => m.kind === "text" || m.body).map((m) => m.body ?? "").filter(Boolean).join("\n").slice(0, 20000);
    const withFile = [...asked].reverse().find((m) => m.media && quotableFile(m.mediaType));
    navigate(QUOTE_START_PATH, { state: quoteStartState({ text, record, id, from: `WhatsApp ${lastIn.name || lastIn.phone}`,
      file: withFile ? { url: `${api}/media/${withFile.id}`, name: withFile.fileName || "whatsapp-file", type: withFile.mediaType } : null,
      mode, conversation: mode === "ORDER" ? { channel: "WHATSAPP", key: lastIn.phone, messageId: lastIn.id } : null }) });
  };

  const answer = async () => {
    try {
      setBusy(true);
      await axios.post(api, { to, text });
      setText("");
      load();
      if (confirming != null) {
        // The message went out; a failure here only leaves the order unmarked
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
  const openFile = async (m: ChatMessage) => {
    // Opened before the answer: after it, the browser takes the window for an advertisement
    const shown = window.open("", "_blank");
    try {
      const res = await axios.get(`${api}/media/${m.id}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data as Blob);
      if (shown) {
        shown.opener = null;
        shown.location.href = url;
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = m.fileName || "whatsapp-file";
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      shown?.close();
      ToasterService.error(t(apiError(err, "The file could not be opened")));
    }
  };

  return (
    <section data-whatsapp-chat className="mt-4 rounded-xl border border-slate-200 bg-white p-3 dark:border-gray-800 dark:bg-white/[0.03]">
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <ChatBubbleLeftRightIcon className="h-4 w-4 text-emerald-600" /> {t("WhatsApp")}
        {lastIn && canMakeTicket(record) && hasPermission(access, "CRM:CREATE") && (
          <button type="button" data-make-ticket onClick={makeTicket} className="ms-auto inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
            <LifebuoyIcon className="h-3.5 w-3.5" /> {t("Make a ticket")}
          </button>
        )}
        {lastIn && mayQuote && (
          <button type="button" data-make-quote onClick={() => makeQuote()} className={`${canMakeTicket(record) && hasPermission(access, "CRM:CREATE") ? "" : "ms-auto "}inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300`}>
            <DocumentTextIcon className="h-3.5 w-3.5" /> {t("Quote from this")}
          </button>
        )}
        {lastIn && mayOrder && (
          <button type="button" data-make-order onClick={() => makeQuote("ORDER")} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
            <ShoppingCartIcon className="h-3.5 w-3.5" /> {t("Make an order")}
          </button>
        )}
      </h4>
      <ChatOrders channel="WHATSAPP" keys={ready.messages.filter((m) => m.direction === "IN").map((m) => m.phone)} version={ordersVersion}
        canConfirm={(key) => canAnswer && mayOrder && open.includes(key)}
        onConfirm={(o, written) => { if (o.key) setTo(o.key); setText(written); setConfirming(o.id); }} />
      {ready.messages.length === 0 && <p className="text-xs text-slate-500">{t("No WhatsApp messages yet.")}</p>}
      <div className="max-h-80 space-y-2 overflow-y-auto pe-1" data-messages>
        {ready.messages.map((m) => {
          const mine = m.direction === "OUT";
          return (
            <div key={m.id} data-message={m.direction} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${mine ? "bg-emerald-50 text-slate-800 dark:bg-emerald-900/40 dark:text-gray-100" : "bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-gray-100"}`}>
                <p className="whitespace-pre-wrap break-words" dir="auto">{shownBody(m)}</p>
                {m.media && (
                  <button type="button" onClick={() => openFile(m)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
                    <PaperClipIcon className="h-3.5 w-3.5" /> {t("Open file")}
                  </button>
                )}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
                  {[mine ? m.by : m.name, m.template ? t("Template {name}", { name: m.template }) : null, isolated(crmDateTime(m.at))].filter(Boolean).join(" · ")}
                  {mine && m.status !== "FAILED" && <span data-ticks className={`ms-1 ${m.status === "READ" ? "text-sky-600" : ""}`} title={t(m.status === "READ" ? "Read" : m.status === "DELIVERED" ? "Delivered" : "Sent")}>{TICKS[m.status] ?? ""}</span>}
                  {mine && m.status === "FAILED" && <span data-failed className="ms-1 font-semibold text-rose-600">{t("Not delivered")}{m.statusDetail ? `: ${m.statusDetail}` : ""}</span>}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {canAnswer && open.length > 0 && (
        <div className="mt-3 space-y-2" data-answer>
          {open.length > 1 && (
            <select className={INPUT} value={to} disabled={busy || writing} onChange={(e) => setTo(e.target.value)} aria-label={t("To")}>
              {open.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          )}
          {confirming == null && lastIn && open.includes(lastIn.phone) && (
            <WhereIsMyOrder record={record} id={id} version={`${lastIn.id}|${count}`} text={text} disabled={busy || writing}
              onReply={(written, phone) => { if (phone && open.includes(phone)) setTo(phone); setText(written); }} />
          )}
          <textarea className={INPUT} rows={2} dir="auto" maxLength={4096} value={text} disabled={busy || writing} placeholder={t("Answer…")} onChange={(e) => { setText(e.target.value); if (!e.target.value.trim()) setConfirming(null); }} />
          {/* Not over an order's confirmation: it would be marked as sent */}
          {confirming == null && open.includes(to) && (
            <AiReply key={`${api}|${to}`} record={record} id={id} target={{ channel: "WHATSAPP", to }} text={text} disabled={busy} onBusy={setWriting} onText={setText} />
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">{t("They can be answered freely until {time}.", { time: isolated(crmDateTime(ready.open[to] ?? "")) })}</span>
            <button type="button" className={MAIN} disabled={busy || writing || !text.trim()} onClick={answer}>{t(busy ? "Sending…" : "Send")}</button>
          </div>
        </div>
      )}
      {canAnswer && open.length === 0 && ready.messages.length > 0 && (
        <p className={`mt-3 ${NOTE}`} data-closed>{t("They last wrote more than 24 hours ago. WhatsApp only lets a template through now: use Send a message.")}</p>
      )}
      {chat === "failed" && <p className="text-xs text-slate-500">{t("The conversation could not be loaded.")}</p>}
    </section>
  );
}
