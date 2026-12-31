import { language, t } from "../../i18n/i18n";

// Proof of delivery check (delivery.pod-check): what AI saw on the photos, and what that means for the proof. Shapes follow
// common-service DeliveryPhotoCheck; shown by PhotoCheck.tsx.

export interface CheckedPhoto {
  shows: "PAPER" | "GOODS" | "OTHER";
  readable: "YES" | "PARTLY" | "NO";
  problem: "NONE" | "BLURRED" | "DARK" | "GLARE" | "CUT_OFF" | "FAR" | "COVERED";
  signature: "YES" | "NO" | "UNSURE";
  stamp: "YES" | "NO" | "UNSURE";
  number: string;
  signedBy: string;
  written: string;
}

const AR: Record<string, string> = {
  "Check the photos with AI": "افحص الصور بالذكاء الاصطناعي",
  "Checking…": "جارٍ الفحص…",
  "One AI use. The photos go to the AI, which looks for a signature or stamp and whether the paper can be read.":
    "استخدام واحد للذكاء الاصطناعي. تُرسل الصور إليه ليبحث عن توقيع أو ختم ويرى هل يمكن قراءة الورقة.",
  "AI uses this month: {used} of {limit}.": "استخدامات الذكاء الاصطناعي هذا الشهر: {used} من {limit}.",
  "AI isn't set up on this server yet.": "لم يُعدّ الذكاء الاصطناعي على هذا الخادم بعد.",
  "AI features are off for your company.": "ميزات الذكاء الاصطناعي متوقفة في شركتك.",
  "This month's AI uses are all used.": "استُهلكت كل استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "AI can't be used right now; try again shortly.": "لا يمكن استخدام الذكاء الاصطناعي الآن؛ حاول بعد قليل.",
  "The photos couldn't be checked": "تعذر فحص الصور",
  "The paper can be read and is signed or stamped.": "يمكن قراءة الورقة وعليها توقيع أو ختم.",
  "The signed paper is hard to read.": "الورقة الموقّعة صعبة القراءة.",
  "A signature or stamp can't be made out for certain.": "لا يمكن التأكد من وجود توقيع أو ختم.",
  "No signature or stamp was found on the paper.": "لم يوجد توقيع أو ختم على الورقة.",
  "No delivery paper is in the photos.": "لا توجد ورقة تسليم في الصور.",
  "Take the photo again before you leave.": "أعد التقاط الصورة قبل أن تغادر.",
  "Ask for a signature or stamp on the paper, then take the photo again.": "اطلب توقيعًا أو ختمًا على الورقة ثم أعد التقاط الصورة.",
  "If you have a signed paper, add a photo of it.": "إن كانت لديك ورقة موقّعة فأضف صورتها.",
  "Photo {n}": "الصورة {n}",
  "Delivery paper": "ورقة تسليم",
  "Goods or place": "بضائع أو مكان",
  "Something else": "شيء آخر",
  "signed": "موقّعة",
  "stamped": "مختومة",
  "maybe signed": "ربما موقّعة",
  "maybe stamped": "ربما مختومة",
  "no signature or stamp": "بلا توقيع أو ختم",
  "can be read": "مقروءة",
  "partly readable": "مقروءة جزئيًا",
  "can't be read": "غير مقروءة",
  "blurred": "غير واضحة",
  "too dark": "مظلمة جدًا",
  "glare": "فيها وهج",
  "part of it is cut off": "جزء منها خارج الصورة",
  "too far away": "بعيدة جدًا",
  "something covers it": "شيء يغطيها",
  "Number": "الرقم",
  "Name beside the signature": "الاسم بجانب التوقيع",
  "Written by hand": "مكتوب بخط اليد",
  "AI can be wrong; look at the photos yourself. It doesn't check whose signature it is.":
    "قد يخطئ الذكاء الاصطناعي؛ انظر إلى الصور بنفسك. وهو لا يتحقق من صاحب التوقيع.",
};

export const kw = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** good: a paper that proves it. look: something to do. none: no paper, which may be quite right. */
export interface Verdict { tone: "good" | "look" | "none"; says: string; driver: string }

/** Of all photos together: one good paper is enough, whatever the others show. */
export function verdict(photos: CheckedPhoto[]): Verdict {
  const papers = photos.filter((p) => p.shows === "PAPER");
  const marked = papers.filter((p) => p.signature === "YES" || p.stamp === "YES");
  if (marked.some((p) => p.readable === "YES")) return { tone: "good", says: "The paper can be read and is signed or stamped.", driver: "" };
  if (marked.length > 0) return { tone: "look", says: "The signed paper is hard to read.", driver: "Take the photo again before you leave." };
  if (papers.some((p) => p.signature === "UNSURE" || p.stamp === "UNSURE")) {
    return { tone: "look", says: "A signature or stamp can't be made out for certain.", driver: "Take the photo again before you leave." };
  }
  if (papers.length > 0) {
    // Hardly readable: the signature may be there but not visible
    return papers.some((p) => p.readable === "YES")
      ? { tone: "look", says: "No signature or stamp was found on the paper.", driver: "Ask for a signature or stamp on the paper, then take the photo again." }
      : { tone: "look", says: "No signature or stamp was found on the paper.", driver: "Take the photo again before you leave." };
  }
  return { tone: "none", says: "No delivery paper is in the photos.", driver: "If you have a signed paper, add a photo of it." };
}

const SHOWS = { PAPER: "Delivery paper", GOODS: "Goods or place", OTHER: "Something else" };
const READABLE = { YES: "can be read", PARTLY: "partly readable", NO: "can't be read" };
const PROBLEM = {
  NONE: "", BLURRED: "blurred", DARK: "too dark", GLARE: "glare", CUT_OFF: "part of it is cut off", FAR: "too far away", COVERED: "something covers it",
};

/** "Delivery paper: signed, partly readable, glare", as keys for kw. */
export function facts(p: CheckedPhoto): string[] {
  const marks = p.shows !== "PAPER" ? [] : [
    p.signature === "YES" ? "signed" : p.signature === "UNSURE" ? "maybe signed" : "",
    p.stamp === "YES" ? "stamped" : p.stamp === "UNSURE" ? "maybe stamped" : "",
  ].filter(Boolean);
  return [SHOWS[p.shows], ...(p.shows === "PAPER" && marks.length === 0 ? ["no signature or stamp"] : marks),
    // Goods that can be seen need no word
    ...(p.shows === "PAPER" || p.readable !== "YES" ? [READABLE[p.readable]] : []), PROBLEM[p.problem]].filter(Boolean);
}
