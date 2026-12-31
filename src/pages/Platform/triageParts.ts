import { useEffect, useState } from "react";
import axios from "axios";
import { language, t } from "../../i18n/i18n";
import { HELP_FLOWS, HELP_TOPICS, findHelpTopic } from "../../help/index";
import { helpIn } from "../../help/translations";
import { helpFinder, type HelpFinder } from "../../help/assistant/findHelp";
import { titleOf, type HelpPlace } from "../../help/assistant/useHelpAssistant";
import type { SupportRequest } from "../company/supportRequests";

// How MyTrade sorts a company's support request (platform.support-triage, Super Admin): AI proposes, the operator saves.

export interface Sort { requestId: number; kind: string; urgency: string; module: string | null; helpPage: string | null; runbook: string | null; setBy: string; setAt: string }
export type SortForm = Pick<Sort, "kind" | "urgency" | "module" | "helpPage" | "runbook">;
export interface Proposal {
  kind: string; urgency: string; raised: boolean; module: string | null; summary: string; why: string; missing: string[];
  helpPages: number[]; runbooks: { name: string; text: string }[];
}
/** A help page that may fit, with the text the AI gets. */
export interface HelpPage { key: string; title: string; text: string }

const AI = "/v1/api/common/platform/support/triage";
const SORTS = "/v1/api/user/platform/support-triage";
const MOST_PAGES = 6;
const quiet = { quiet: true } as object;

export const triageApi = {
  ready: () => axios.get<{ ready: boolean }>(AI, quiet).then((r) => r.data.ready),
  // Who wrote it isn't sent
  propose: (request: SupportRequest, pages: HelpPage[]) => axios.post<Proposal>(AI, {
    kind: request.kind, subject: request.subject, blocked: request.blocked, page: request.page, language: language(),
    messages: (request.messages ?? []).map(({ fromSupport, text }) => ({ fromSupport, text })),
    helpPages: pages.map(({ title, text }) => ({ title, text })),
  }, quiet).then((r) => r.data),
  sorts: (ids: number[]) => axios.get<Sort[]>(SORTS, { ...quiet, params: { ids: ids.join(",") } }).then((r) => r.data),
  save: (id: number, form: SortForm) => axios.put<Sort>(`${SORTS}/${id}`, form, quiet).then((r) => r.data),
};

/** The sorts of the requests in the list; none when they can't be read, the list works without. */
export const useSorts = (rows: SupportRequest[] | null): Map<number, Sort> => {
  const [sorts, setSorts] = useState<Map<number, Sort>>(new Map());
  useEffect(() => {
    if (!rows?.length) return;
    let left = false;
    triageApi.sorts(rows.map((r) => r.id)).then((found) => { if (!left) setSorts(new Map(found.map((s) => [s.requestId, s]))); }).catch(() => undefined);
    return () => { left = true; };
  }, [rows]);
  return sorts;
};

const keyOf = (place: HelpPlace): string => `${place.kind}/${place.id}`;
const placeOf = (key: string): HelpPlace => {
  const slash = key.indexOf("/");
  return { kind: key.slice(0, slash) === "flow" ? "flow" : "topic", id: key.slice(slash + 1) };
};
export const helpLink = (key: string): string => {
  const { kind, id } = placeOf(key);
  return kind === "flow" ? `/help/flow/${id}` : `/help/${id}`;
};
/** null when that page no longer exists. */
export const helpTitle = async (key: string): Promise<string | null> => titleOf(placeOf(key), await helpIn(language())) || null;

let english: HelpFinder | null = null;
let arabicFinder: HelpFinder | null = null;
/** The help pages closest to what the company wrote; the page the request is about comes first. */
export const closestPages = async (request: SupportRequest): Promise<HelpPage[]> => {
  const words = [request.subject, ...(request.messages ?? []).filter((m) => !m.fromSupport).map((m) => m.text)].join(" ").slice(0, 1500);
  const arabic = /[\u0600-\u06FF]/.test(words);
  const translation = arabic ? await helpIn("ar") : null;
  const finder = arabic ? (arabicFinder ??= helpFinder(HELP_TOPICS, HELP_FLOWS, translation)) : (english ??= helpFinder(HELP_TOPICS, HELP_FLOWS, null));
  const about = request.page ? findHelpTopic(request.page) : null;
  const places: HelpPlace[] = finder.best(words, MOST_PAGES).map(({ kind, id }) => ({ kind, id }));
  if (about) places.unshift({ kind: "topic", id: about.id });
  const shown = await helpIn(language());
  return [...new Map(places.map((p) => [keyOf(p), p])).values()].slice(0, MOST_PAGES)
    .map((p) => ({ key: keyOf(p), title: titleOf(p, shown), text: finder.text(p, words, arabic).slice(0, 1500) })).filter((p) => p.title);
};

export const URGENCIES: Record<string, string> = { URGENT: "Urgent", HIGH: "High", NORMAL: "Normal", LOW: "Low" };
export const TRIAGE_KINDS: Record<string, string> = { PROBLEM: "Something doesn't work", QUESTION: "A question", ACCOUNT: "Sign-in, users or plan", IDEA: "An idea" };

const AR: Record<string, string> = {
  "Sort this request": "صنّف هذا الطلب",
  "Only MyTrade sees this. It changes nothing for the company.": "لا يراه إلا MyTrade، ولا يغيّر شيئًا لدى الشركة.",
  "Sort with AI": "صنّف بالذكاء الاصطناعي",
  "Reading…": "جارٍ القراءة…",
  "Kind": "النوع",
  "Urgency": "الأولوية",
  "Module": "الوحدة",
  "Help page": "صفحة المساعدة",
  "Runbook section": "قسم دليل التشغيل",
  "None": "بدون",
  "Choose": "اختر",
  "Urgent": "عاجل",
  "High": "عالية",
  "Normal": "عادية",
  "Low": "منخفضة",
  "Something doesn't work": "شيء لا يعمل",
  "A question": "سؤال",
  "Sign-in, users or plan": "الدخول أو المستخدمون أو الخطة",
  "An idea": "فكرة",
  "Save the sort": "حفظ التصنيف",
  "Saving…": "جارٍ الحفظ…",
  "Open the help page": "افتح صفحة المساعدة",
  "Proposed by AI. Check it, then save.": "اقتراح من الذكاء الاصطناعي. راجعه ثم احفظ.",
  "Raised to High because they can't work.": "رُفعت إلى عالية لأن عملهم متوقف.",
  "Ask them:": "اسألهم:",
  "Company and person aren't sent, and email addresses, long numbers and passwords in the text are hidden. Nothing is answered for you.":
    "لا يُرسل اسم الشركة ولا الشخص، وتُخفى عناوين البريد والأرقام الطويلة وكلمات المرور في النص. ولا يُرسل أي ردّ نيابة عنك.",
  "Sorted by {name}, {when}": "صنّفه {name}، {when}",
  "Not sorted yet": "لم يُصنّف بعد",
  "The sort couldn't be loaded": "تعذر تحميل التصنيف",
  "The sort couldn't be saved": "تعذر حفظ التصنيف",
  "The request couldn't be read": "تعذرت قراءة الطلب",
  "Please try again.": "يرجى المحاولة مرة أخرى.",
  "Try again": "حاول مجددًا",
  "CRM": "إدارة علاقات العملاء",
  "HRM": "الموارد البشرية",
  "AI isn't set up on this server yet: add an Anthropic API key": "لم يُضبط الذكاء الاصطناعي على هذا الخادم بعد: أضف مفتاح Anthropic API",
  "The AI service returned an answer that can't be used; try again": "أعادت خدمة الذكاء الاصطناعي إجابة لا يمكن استخدامها؛ حاول مجددًا",
  "No such support request": "لا يوجد طلب دعم كهذا",
};
export const tr = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
