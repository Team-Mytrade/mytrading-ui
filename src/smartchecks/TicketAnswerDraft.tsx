import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../context/AuthContext";
import { language, t } from "../i18n/i18n";
import { NOTE, WARN } from "./FoldBox";

/**
 * CRM → Service Tickets, the answer box (AI part of smart check service.ticket-triage): an answer to the customer written by
 * AI from the ticket's conversation, its product and warranty, solved tickets like it (other customers' names and numbers
 * taken out first) and the published help articles about it. What was typed in the box is the point to make. Then, by fixed
 * rules, what it promises that wasn't asked for and the numbers its sources don't have. Nothing is sent. One AI use each.
 */

interface Status { on: boolean; configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Source { kind: string; id: number; label: string }
interface Draft {
  text: string; check: string[]; promises: string[]; basedOn: Source[]; articlesRead: number; solvedRead: number; usedThisMonth: number; monthlyLimit: number | null;
}

const API = "/v1/api/crm/tickets";
const SENDER = "[[SENDER]]";
const PROMISE: Record<string, string> = {
  REFUND: "a refund", REPLACEMENT: "a replacement", FREE: "something free of charge", DISCOUNT: "a discount", COMPENSATION: "compensation",
  VISIT: "a visit on a set day", WARRANTY: "warranty cover this ticket doesn't show",
};

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Write the answer with AI": "اكتب الإجابة بالذكاء الاصطناعي",
  "Writing…": "جارٍ الكتابة…",
  "Written from this ticket's conversation, solved tickets like it and your help articles. What you typed in the box is taken as the point to make. Uses one AI use.":
    "تُكتب من محادثة هذه التذكرة والتذاكر المحلولة المشابهة لها ومقالات المساعدة لديكم. ما كتبته في المربع يُعد النقطة المطلوب ذكرها. تستهلك استخدامًا واحدًا للذكاء الاصطناعي.",
  "Put my text back": "أعد نصي",
  "Written by AI from this ticket's conversation.": "كتبها الذكاء الاصطناعي من محادثة هذه التذكرة.",
  "Read it before you send.": "اقرأها قبل الإرسال.",
  "It used: {list}": "استخدمت: {list}",
  "Help article “{title}”": "مقالة المساعدة «{title}»",
  "Solved ticket {number}": "التذكرة المحلولة {number}",
  "It promises what you didn't ask for: {list}. Change it unless that is agreed.": "تَعِد بما لم تطلبه: {list}. غيّرها ما لم يكن ذلك متفقًا عليه.",
  "a refund": "استرداد المبلغ",
  "a replacement": "الاستبدال",
  "something free of charge": "شيئًا مجانيًا",
  "a discount": "خصمًا",
  "compensation": "تعويضًا",
  "a visit on a set day": "زيارة في يوم محدد",
  "warranty cover this ticket doesn't show": "تغطية ضمان لا تظهرها هذه التذكرة",
  "Check these: they aren't in the ticket or what it was written from:": "تحقق من هذه: ليست في التذكرة ولا فيما كُتبت منه:",
  "AI uses this month: {used} of {limit}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}",
  "AI uses this month: {used}": "استخدامات الذكاء الاصطناعي هذا الشهر: {used}",
  "The answer couldn't be written": "تعذرت كتابة الإجابة",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const errorOf = (err: unknown, fallback: string) => {
  const said = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
  return said ? t(said) : tr(fallback);
};
const joined = (list: string[]) => list.join(language() === "ar" ? "، " : ", ");

/** Inside the answer box. Give it key={ticketId}, so an answer for one ticket never lands in another's box. */
export default function TicketAnswerDraft({ ticketId, text, disabled, onBusy, onText }: {
  ticketId: number; text: string; disabled?: boolean; onBusy: (busy: boolean) => void; onText: (text: string) => void;
}) {
  const { user } = useContext(AuthContext);
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ draft: Draft; before: string } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    axios.get<Status>(`${API}/answer-draft`).then((r) => { if (live.current) setStatus(r.data); }).catch(() => undefined);
    return () => {
      live.current = false;
    };
  }, []);
  // Sent or emptied: what was said about it goes too
  useEffect(() => {
    if (!text.trim()) setMade(null);
  }, [text]);

  if (!status || !status.on || !status.configured || !status.enabled || status.message) return null;

  const write = async () => {
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      // Nothing is saved: no "Saved successfully" (AuthContext)
      const { data } = await axios.post<Draft>(`${API}/${ticketId}/answer-draft`, { note: text.trim().slice(0, 1000) || null }, { quiet: true } as object);
      if (!live.current) return;
      // The sender's name is put in here, so it never goes to the AI
      onText(data.text.split(SENDER).join(user?.fullName || "").replace(/\n+$/, ""));
      setMade({ draft: { ...data, check: data.check ?? [], promises: data.promises ?? [], basedOn: data.basedOn ?? [] }, before: text });
    } catch (err) {
      if (live.current) setError(errorOf(err, "The answer couldn't be written"));
    } finally {
      onBusy(false);
      if (live.current) setBusy(false);
    }
  };

  const d = made && !busy ? made.draft : null;
  const used = d?.basedOn.map((s) => (s.kind === "ARTICLE" ? tr("Help article “{title}”", { title: s.label }) : tr("Solved ticket {number}", { number: s.label }))) ?? [];
  return (
    <div data-ticket-answer-ai className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" data-ticket-answer-write disabled={busy || disabled} onClick={write}
          title={tr("Written from this ticket's conversation, solved tickets like it and your help articles. What you typed in the box is taken as the point to make. Uses one AI use.")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-300">
          <SparklesIcon className="h-4 w-4" />{busy ? tr("Writing…") : tr("Write the answer with AI")}
        </button>
        {made?.before.trim() && !busy && (
          <button type="button" data-ticket-answer-back disabled={disabled} onClick={() => { onText(made.before); setMade(null); }}
            className="text-xs font-semibold text-slate-600 hover:underline dark:text-gray-300">
            {tr("Put my text back")}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert" data-ticket-answer-error>{error}</p>}
      {d && d.promises.length > 0 && (
        <p className={WARN} role="alert" data-ticket-answer-promises>
          {tr("It promises what you didn't ask for: {list}. Change it unless that is agreed.", { list: joined(d.promises.map((p) => tr(PROMISE[p] ?? p))) })}
        </p>
      )}
      {d && d.check.length > 0 && (
        <p className={WARN} data-ticket-answer-check>{tr("Check these: they aren't in the ticket or what it was written from:")} <bdi>{d.check.join(" · ")}</bdi></p>
      )}
      {d && (
        <p className={NOTE} data-ticket-answer-used>
          {tr("Written by AI from this ticket's conversation.")} {used.length > 0 && <><bdi>{tr("It used: {list}", { list: joined(used) })}</bdi>. </>}{tr("Read it before you send.")}{" "}
          {d.monthlyLimit != null ? tr("AI uses this month: {used} of {limit}", { used: d.usedThisMonth, limit: d.monthlyLimit }) : tr("AI uses this month: {used}", { used: d.usedThisMonth })}
        </p>
      )}
    </div>
  );
}
