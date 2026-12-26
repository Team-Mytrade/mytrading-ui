import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../context/AuthContext";
import { t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { MESSAGES_API, MessageRecord } from "./messagesApi";
import { NOTE } from "./messageUi";

// A suggested answer to what a customer wrote (crm.inbox-replies): written from the conversation, their orders, unpaid
// invoices and tickets, into the answer box. What was typed there is the point to make. Nothing is sent. One AI use each.

interface Suggestion {
  text: string;
  // Numbers in it that aren't in what it was written from
  check: string[];
  orders: boolean;
  invoices: boolean;
}

const SENDER = "[[SENDER]]";

/** Give it a key per number or mail answered, so an answer for one never lands in another's box. */
export default function AiReply({ record, id, target, text, disabled, onBusy, onText }: {
  record: MessageRecord; id: number; target: { channel: "WHATSAPP"; to: string } | { channel: "EMAIL"; messageId: number };
  text: string; disabled?: boolean; onBusy: (busy: boolean) => void; onText: (text: string) => void;
}) {
  const { user } = useContext(AuthContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ suggestion: Suggestion; before: string } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // Sent or emptied: what was said about it goes too
  useEffect(() => {
    if (!text.trim()) setMade(null);
  }, [text]);

  const write = async () => {
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      // Nothing is saved: no "Saved successfully" (AuthContext)
      const { data } = await axios.post<Suggestion>(`${MESSAGES_API}/${record.toLowerCase()}/${id}/suggest`, { ...target, note: text.trim().slice(0, 1000) || null },
        { quiet: true } as object);
      if (!live.current) return;
      // The sender's name is put in here, so it never goes to the AI
      onText(data.text.split(SENDER).join(user?.fullName || "").replace(/\n+$/, ""));
      setMade({ suggestion: { ...data, check: data.check ?? [] }, before: text });
    } catch (err) {
      if (live.current) setError(t(apiError(err, "The answer couldn't be written")));
    } finally {
      onBusy(false);
      if (live.current) setBusy(false);
    }
  };

  const used = made && (made.suggestion.orders && made.suggestion.invoices ? "Written by AI from this conversation, their orders and their unpaid invoices."
    : made.suggestion.orders ? "Written by AI from this conversation and their orders."
      : made.suggestion.invoices ? "Written by AI from this conversation and their unpaid invoices." : "Written by AI from this conversation.");
  return (
    <div data-ai-reply className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" data-ai-reply-write disabled={busy || disabled} onClick={write}
          title={t("What you typed in the box is taken as the point to make. Phone numbers and email addresses are not sent to the AI.")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-300">
          <SparklesIcon className="h-4 w-4" />{t(busy ? "Writing…" : "Suggest a reply")}
        </button>
        {made?.before.trim() && !busy && (
          <button type="button" data-ai-reply-back disabled={disabled} onClick={() => { onText(made.before); setMade(null); }} className="text-xs font-semibold text-slate-600 hover:underline dark:text-gray-300">
            {t("Put my text back")}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert" data-ai-reply-error>{error}</p>}
      {made && !busy && <p className="text-xs text-slate-500 dark:text-gray-400" data-ai-reply-used>{t(used || "")} {t("Read it before you send.")}</p>}
      {made && !busy && made.suggestion.check.length > 0 && (
        <p className={NOTE} data-ai-reply-check>{t("Check these: they aren't in the conversation or the records:")} <bdi>{made.suggestion.check.join(" · ")}</bdi></p>
      )}
    </div>
  );
}
