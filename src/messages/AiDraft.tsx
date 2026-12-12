import { useContext, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../context/AuthContext";
import { language as screenLanguage, t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { MessageRecord } from "./messagesApi";
import { INPUT, LABEL } from "./messageUi";

// AI message drafts (backlog 8.6.6 step 2): the CRM writes an email or WhatsApp text from the record and a purpose, in
// English or Arabic; it lands in the message box to be read and changed before anything is sent. One AI use each time.

const PURPOSES: { value: string; label: string }[] = [
  { value: "FOLLOW_UP", label: "Follow up" },
  { value: "THANKS", label: "Say thank you" },
  { value: "QUOTE", label: "About our quotation" },
  { value: "PAYMENT", label: "Payment reminder" },
  { value: "REORDER", label: "Time to order again" },
  { value: "MEETING", label: "Ask for a meeting" },
  { value: "OTHER", label: "Something else (say what)" },
];

export interface DraftResult {
  subject: string | null;
  body: string;
}

const SENDER = "[[SENDER]]";

export default function AiDraft({ record, id, channel, toName, disabled, onDraft }: {
  record: MessageRecord; id: number; channel: "EMAIL" | "WHATSAPP"; toName: string | null; disabled?: boolean; onDraft: (d: DraftResult) => void;
}) {
  const { user } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState("FOLLOW_UP");
  const [note, setNote] = useState("");
  const [lang, setLang] = useState<"en" | "ar">(screenLanguage() === "ar" ? "ar" : "en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const write = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await axios.post<{ subject: string | null; body: string }>(`/v1/api/crm/ai/draft/${record.toLowerCase()}/${id}`,
        { channel, purpose, note: note.trim() || null, language: lang, toName });
      // The sender's name is put in here, so it never goes to the AI
      const name = user?.fullName || "";
      onDraft({ subject: data.subject, body: data.body.split(SENDER).join(name).replace(/\n+$/, "") });
    } catch (err) {
      setError(apiError(err, "The draft couldn't be written"));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" data-ai-draft-open disabled={disabled} onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-300">
        <SparklesIcon className="h-4 w-4" />{t("Draft it with AI")}
      </button>
    );
  }
  return (
    <div data-ai-draft className="space-y-2 rounded-lg border border-cyan-100 bg-cyan-50/50 p-3 dark:border-cyan-900 dark:bg-cyan-950/20">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className={LABEL}>{t("What is it for?")}</span>
          <select className={INPUT} value={purpose} disabled={busy} onChange={(e) => setPurpose(e.target.value)} data-ai-purpose>
            {PURPOSES.map((p) => <option key={p.value} value={p.value}>{t(p.label)}</option>)}
          </select>
        </label>
        <div>
          <span className={LABEL}>{t("Language")}</span>
          <span className="inline-flex gap-1" data-ai-language>
            {(["en", "ar"] as const).map((l) => (
              <button key={l} type="button" disabled={busy} aria-pressed={l === lang} onClick={() => setLang(l)}
                className={`h-9 rounded-md px-3 text-xs font-semibold ring-1 ${l === lang ? "bg-cyan-600 text-white ring-cyan-600" : "bg-white ring-slate-200 hover:bg-slate-50 dark:bg-gray-900 dark:ring-gray-700"}`}>
                {l === "en" ? "English" : "العربية"}
              </button>
            ))}
          </span>
        </div>
      </div>
      <label className="block">
        <span className={LABEL}>{t(purpose === "OTHER" ? "What should it say?" : "Anything to add (optional)")}</span>
        <input className={INPUT} dir="auto" maxLength={500} value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} data-ai-note
          placeholder={t("e.g. the new stock arrives next week")} />
      </label>
      {error && <p className="text-xs text-rose-700 dark:text-rose-300" data-ai-draft-error>{error}</p>}
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{t("It replaces what is in the message box. Read it before you send.")}</p>
        <button type="button" data-ai-draft-write disabled={busy || disabled || (purpose === "OTHER" && !note.trim())} onClick={write}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-50">
          <SparklesIcon className="h-3.5 w-3.5" />{busy ? t("Writing…") : t("Write the draft")}
        </button>
      </div>
    </div>
  );
}
