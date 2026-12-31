import { useEffect, useState } from "react";
import axios from "axios";
import { smallerPhoto } from "../pages/product-catalogue/smallerPhoto";
import { formatNumber } from "../company/format";
import { t } from "../i18n/i18n";
import { st } from "./smartCheckWords";

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Copied { source: string; note: string; place: string | null; items: number; cut: boolean; other: string[]; unknown: string[]; usedThisMonth: number; monthlyLimit: number | null }

const URL = "/v1/api/purchase/requisition-note/ai";
const MOST_EMAIL = 40000;
const MOST_BYTES = 10 * 1024 * 1024;
/** Copying saves nothing: no "Saved successfully" (AuthContext). */
const QUIET = { quiet: true } as object;
const isolate = (s: string) => `\u2068${s}\u2069`;

/**
 * Slice 3 of purchase.requisition-from-note: a photo of a list or a long email copied with AI (Claude) into the note box,
 * one item a line as written; the rules then read it as a typed note. Hidden when the server has no AI key.
 */
/** onNote: the note for the box, and where it is for (offered for Remarks; the rules know only a few place words). */
export default function NoteFromAi({ disabled, onNote }: { disabled: boolean; onNote: (note: string, place: string | null) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState<Copied | null>(null);

  useEffect(() => {
    let live = true;
    axios.get<Status>(`${URL}/status`, QUIET).then(({ data }) => { if (live) setStatus(data); }).catch(() => { if (live) setStatus(null); });
    return () => { live = false; };
  }, []);
  if (!status?.configured) return null;

  const blocked = !status.enabled || !!status.message;
  const copy = async () => {
    setBusy(true);
    setProblem("");
    setCopied(null);
    try {
      const body = new FormData();
      if (photo) {
        if (photo.size > MOST_BYTES) throw new Error(st("The file is over 10 MB; take a smaller photo"));
        // Handwriting stays readable at 1,600 pixels; a PDF goes as it is
        const sent = photo.type.startsWith("image/") ? await smallerPhoto(photo, 1600) : photo;
        body.append("file", sent, photo.name);
      } else {
        body.append("text", email);
      }
      const { data } = await axios.post<Copied>(URL, body, QUIET);
      setCopied(data);
      setStatus({ ...status, usedThisMonth: data.usedThisMonth });
      if (data.items > 0) {
        onNote(data.note, data.place);
        setPhoto(null);
        setEmail("");
      } else {
        setProblem(st("Nothing to buy was found in it."));
      }
    } catch (e) {
      const message = axios.isAxiosError(e) ? (e.response?.data as { message?: string } | undefined)?.message : (e as Error)?.message;
      setProblem(message ? st(message.replace(/^\w+: /, "")) : st("It couldn't be copied. Try again, or type the items."));
    } finally {
      setBusy(false);
    }
  };

  const link = "text-xs font-medium text-cyan-700 underline-offset-2 hover:underline disabled:opacity-50 dark:text-cyan-300";
  const small = "text-xs text-slate-500 dark:text-gray-400";
  if (!open) {
    return (
      <button type="button" className={link} disabled={disabled} onClick={() => setOpen(true)} data-note-ai-open>
        {st("From a photo or a long email (AI)")}
      </button>
    );
  }
  return (
    <div className="mt-2 w-full space-y-2 rounded-lg border border-cyan-200 bg-white p-3 dark:border-cyan-900/50 dark:bg-gray-900" data-note-ai>
      <p className={small}>
        {st("AI (Claude, by Anthropic) copies the items as they are written into the note box. It doesn't choose products: the note is read as if you had typed it, and you check every line.")}
        {status.monthlyLimit != null && ` ${st("AI uses this month: {used} of {limit}.", { used: formatNumber(status.usedThisMonth), limit: formatNumber(status.monthlyLimit) })}`}
      </p>
      {copied && copied.items > 0 ? (
        // Copied: the form folds away so that the lines read below stay in sight
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={link} onClick={() => setCopied(null)} data-note-ai-again>{st("Copy another")}</button>
          <button type="button" className={link} onClick={() => { setOpen(false); setProblem(""); setCopied(null); }}>{t("Close")}</button>
        </div>
      ) : blocked ? (
        <p className="text-sm text-amber-700 dark:text-amber-300">{st(status.message ?? "AI features are off for your company. An administrator can turn them on in Company Settings.")}</p>
      ) : (
        <>
          <label className="block text-sm font-medium" htmlFor="note-ai-photo">{st("Photo of the list, or a PDF")}</label>
          <input id="note-ai-photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" disabled={busy || !!email.trim()}
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          <label className="block text-sm font-medium" htmlFor="note-ai-email">{st("Or paste the email or chat")}</label>
          <textarea id="note-ai-email" value={email} onChange={(e) => setEmail(e.target.value)} rows={4} maxLength={MOST_EMAIL} disabled={busy || !!photo}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222]" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={copy} disabled={busy || disabled || (!photo && !email.trim())} data-note-ai-copy
              className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50">
              {busy ? st("Copying…") : st("Copy into the note")}
            </button>
            <button type="button" className={link} onClick={() => { setOpen(false); setProblem(""); setCopied(null); }}>{t("Close")}</button>
          </div>
        </>
      )}
      {problem && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{problem}</p>}
      {copied && copied.items > 0 && (
        <div className="space-y-1 text-sm" data-note-ai-done>
          <p>{copied.items === 1 ? st("1 item copied from {source}. Check the note: it was read below.", { source: isolate(st(copied.source)) })
            : st("{n} items copied from {source}. Check the note: it was read below.", { n: copied.items, source: isolate(st(copied.source)) })}</p>
          {copied.cut && <p className="text-amber-700 dark:text-amber-300">{st("The list was longer than the note box takes: the last items were left out. Copy the rest separately.")}</p>}
          {copied.unknown.length > 0 && (
            <p className="text-amber-700 dark:text-amber-300" data-note-ai-unknown>
              {st("Not in the email, check them: {figures}", { figures: copied.unknown.map(isolate).join(", ") })}
            </p>
          )}
          {copied.other.length > 0 && (
            <p className={small} data-note-ai-other>{st("Also asked, not something to buy: {asks}", { asks: copied.other.map((o) => `“${isolate(o)}”`).join(", ") })}</p>
          )}
        </div>
      )}
    </div>
  );
}
