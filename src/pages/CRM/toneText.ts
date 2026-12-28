import axios, { AxiosRequestConfig } from "axios";
import { language, t } from "../../i18n/i18n";

// Customers who write that they are unhappy or may leave (smart check crm.sentiment): the reads, and the wording of them.

export type ToneKind = "customers" | "leads" | "contacts" | "tickets" | "interactions";

/** kind, id: the ticket or interaction it was written in. through: sent back when the mark is ended. */
export interface ToneMark {
  level: "UNHAPPY" | "MAY_LEAVE"; kind: "tickets" | "interactions"; id: number; ticketNumber: string | null; subject: string | null; by: string | null;
  channel: string | null; at: string; words: string[]; through: string;
}
export interface ToneView { on: boolean; mark: ToneMark | null; more: number; ended: { kind: "tickets" | "interactions"; id: number; what: "DONE" | "WRONG"; by: string | null } | null }

export const LEVEL: Record<ToneMark["level"], string> = { UNHAPPY: "Unhappy", MAY_LEAVE: "May leave" };
export const CHANNEL: Record<string, string> = { EMAIL: "Email", WHATSAPP: "WhatsApp", PORTAL: "Customer portal" };

const API = "/v1/api/crm/tone";
const quiet = { quiet: true } as AxiosRequestConfig;
const FRESH_MS = 5 * 60 * 1000;
// Off for this company: not asked again for a while. on: a mark was read, so it is
let off: { key: string; at: number } | null = null;

const asked = async <T extends { on: boolean }>(path: string, company: string): Promise<T | null> => {
  if (off && off.key === company && Date.now() - off.at < FRESH_MS) return null;
  try {
    const { data } = await axios.get<T>(`${API}/${path}`, quiet);
    if (data?.on) return data;
    if (data?.on === false) off = { key: company, at: Date.now() };
  } catch {
    // Not known: the page works without marks
  }
  return null;
};

/** Null while the company doesn't use it, or when it can't be read. */
export const readTone = (kind: ToneKind, id: number, company: string) => asked<ToneView>(`${kind}/${id}`, company);
export type ToneListKind = "tickets" | "interactions" | "customers";
export const readToneMarks = async (kind: ToneListKind, company: string) =>
  (await asked<{ on: boolean; marks: Record<string, ToneMark> }>(kind, company))?.marks ?? null;

/** "Ahmed wrote it on WhatsApp, 27 Dec 10:33." when: already in words. */
export const wroteText = (by: string, channel: string, when: string) => {
  const vars = { name: by || toneT("The customer"), date: when };
  if (channel === "WHATSAPP") return toneT("{name} wrote it on WhatsApp, {date}.", vars);
  if (channel === "EMAIL") return toneT("{name} wrote it by email, {date}.", vars);
  return channel === "PORTAL" ? toneT("{name} wrote it on the customer portal, {date}.", vars) : toneT("{name} wrote it, {date}.", vars);
};

export const endTone = (m: ToneMark, what: "DONE" | "WRONG") => axios.put(`${API}/${m.kind}/${m.id}/end`, { what, through: m.through });
export const undoTone = (kind: string, id: number) => axios.put(`${API}/${kind}/${id}/undo`, {});

// This feature's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Unhappy": "غير راضٍ",
  "May leave": "قد يتركنا",
  "Customer portal": "بوابة العملاء",
  "They chose the type Complaint.": "اختار نوع «شكوى».",
  "Open the conversation": "فتح المحادثة",
  "Open ticket {number}": "فتح التذكرة {number}",
  "Dealt with": "تمت المعالجة",
  "Not a complaint": "ليست شكوى",
  "Someone has spoken to them. The mark goes, for everyone.": "تحدث إليه أحد. تختفي العلامة عند الجميع.",
  "These words don't mean it. The mark goes, for everyone.": "هذه الكلمات لا تعني ذلك. تختفي العلامة عند الجميع.",
  "+{n} more conversations like this": "محادثات أخرى مثلها: {n}",
  "Marked as dealt with by {name}.": "وضع {name} علامة «تمت المعالجة».",
  "Marked as not a complaint by {name}.": "وضع {name} علامة «ليست شكوى».",
  "Undo": "تراجع",
  "It couldn't be saved. Try again.": "تعذّر الحفظ. حاول مرة أخرى.",
  "This has changed since you opened it. Look at it again.": "تغيّر هذا منذ أن فتحته. راجعه مرة أخرى.",
  "Tone alerts is switched off": "تنبيهات النبرة متوقفة",
  "The interaction could not be opened": "تعذّر فتح التفاعل",
  "Unhappy customers": "عملاء غير راضين",
  "The customer": "العميل",
  "{name} wrote it on WhatsApp, {date}.": "كتب ذلك {name} على واتساب، {date}.",
  "{name} wrote it by email, {date}.": "كتب ذلك {name} بالبريد الإلكتروني، {date}.",
  "{name} wrote it on the customer portal, {date}.": "كتب ذلك {name} على بوابة العملاء، {date}.",
  "{name} wrote it, {date}.": "كتب ذلك {name}، {date}.",
  "What they say": "ما يقولونه",
  "Call them: they may leave": "اتصل بهم: قد يتركوننا",
  "Call them about what went wrong": "اتصل بهم بشأن ما حدث",
  "Start with what went wrong": "ابدأ بما حدث",
  "They may leave.": "قد يتركوننا.",
  "They are unhappy.": "هم غير راضين.",
  "No unhappy customers here.": "لا يوجد هنا عملاء غير راضين.",
  "From the customer's own words, by fixed rules. It can be wrong.": "من كلمات العميل نفسه وبقواعد ثابتة، وقد يخطئ.",
  "No tickets from unhappy customers here.": "لا توجد هنا تذاكر من عملاء غير راضين.",
};
export const toneT = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** The message cut where the customer's words are, to mark them: every second piece is one of them. */
export const cutAtWords = (text: string, words: string[]): string[] => {
  const pieces: string[] = [];
  let rest = text;
  for (const w of words) {
    // The latest place: an earlier message may have said the same
    const at = w && pieces.length === 0 ? rest.lastIndexOf(w) : w ? rest.indexOf(w) : -1;
    if (at < 0) continue;
    pieces.push(rest.slice(0, at), w);
    rest = rest.slice(at + w.length);
  }
  return [...pieces, rest];
};
