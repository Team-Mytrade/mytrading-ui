import { useCallback, useEffect, useRef, useState } from "react";
import { language, t } from "../i18n/i18n";
import { readStored, writeStored } from "../offline/sendOnce";

/**
 * Dictation (backlog 10.19 LEAD-28 step 1): the browser's own speech-to-text (Chrome, Edge, Safari). MyTrade records
 * nothing and gets only the words; the browser may send the sound to its maker (Google, Microsoft, Apple) to turn it
 * into words. One microphone at a time across the whole app.
 */

// This feature's own Arabic
const VOICE_AR: Record<string, string> = {
  "Dictate": "إملاء",
  "Clear what is written here?": "هل تريد مسح المكتوب هنا؟",
  "Stop": "إيقاف",
  "Listening…": "أستمع…",
  "Dictation language": "لغة الإملاء",
  "English": "الإنجليزية",
  "Arabic (UAE)": "العربية (الإمارات)",
  "Arabic (Saudi Arabia)": "العربية (السعودية)",
  "Arabic (Egypt)": "العربية (مصر)",
  "Dictation isn't available in this browser. Use Chrome, Edge or Safari, or type instead.": "الإملاء غير متاح في هذا المتصفح. استخدم Chrome أو Edge أو Safari، أو اكتب بدلًا من ذلك.",
  "Allow the microphone for this site and try again.": "اسمح باستخدام الميكروفون لهذا الموقع وحاول مجددًا.",
  "The browser gives the microphone only to secure (https) addresses.": "لا يتيح المتصفح الميكروفون إلا للعناوين الآمنة (https).",
  "No microphone was found.": "لم يُعثر على ميكروفون.",
  "Dictation needs a connection.": "يحتاج الإملاء إلى اتصال.",
  "Your browser can't listen in this language. Choose another one.": "لا يستطيع متصفحك الاستماع بهذه اللغة. اختر لغة أخرى.",
  "Dictation stopped. Try again.": "توقف الإملاء. حاول مجددًا.",
  "Say it": "قلها",
  "Search by voice": "البحث بالصوت",
  "Heard “{words}”: {value}": "سُمع «{words}»: {value}",
  "Heard “{words}”, but that isn't one clear number. Say it again or type it.": "سُمع «{words}»، لكنه ليس رقمًا واحدًا واضحًا. قله مجددًا أو اكتبه.",
  "Heard “{words}”, but that isn't one clear whole number. Say it again or type it.": "سُمع «{words}»، لكنه ليس رقمًا صحيحًا واحدًا واضحًا. قله مجددًا أو اكتبه.",
  "Heard “{words}”, but that isn't one clear date. Say it again or pick it.": "سُمع «{words}»، لكنه ليس تاريخًا واحدًا واضحًا. قله مجددًا أو اختره.",
  "Read the draft aloud": "اقرأ المسودة بصوت عالٍ",
  "Read answers aloud": "اقرأ الإجابات بصوت عالٍ",
  "Read aloud": "اقرأ بصوت عالٍ",
  "Stop reading": "أوقف القراءة",
  "This device has no Arabic voice. Add one in its language or speech settings.": "لا يوجد صوت عربي على هذا الجهاز. أضفه من إعدادات اللغة أو النطق.",
  "This device has no voice for this language.": "لا يوجد صوت لهذه اللغة على هذا الجهاز.",
};
export const vt = (text: string): string => (language() === "ar" ? VOICE_AR[text] : undefined) ?? t(text);

export const SPEECH_LANGUAGES = [
  { code: "en-US", short: "EN", label: "English" },
  { code: "ar-AE", short: "ع AE", label: "Arabic (UAE)" },
  { code: "ar-SA", short: "ع SA", label: "Arabic (Saudi Arabia)" },
  { code: "ar-EG", short: "ع EG", label: "Arabic (Egypt)" },
] as const;

const LANGUAGE_KEY = "mytrade-speech-language";
/** The last language chosen on this device, else the app's own. */
export const speechLanguage = (): string => {
  const kept = readStored<string>(LANGUAGE_KEY);
  return SPEECH_LANGUAGES.some((l) => l.code === kept) ? kept! : language() === "ar" ? "ar-AE" : "en-US";
};

interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
}
const speechApi = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const problemOf = (error: string): string | null => {
  switch (error) {
    case "aborted": case "no-speech": return null;
    case "not-allowed": case "service-not-allowed":
      return window.isSecureContext ? "Allow the microphone for this site and try again." : "The browser gives the microphone only to secure (https) addresses.";
    case "audio-capture": return "No microphone was found.";
    case "network": return "Dictation needs a connection.";
    case "language-not-supported": return "Your browser can't listen in this language. Choose another one.";
    default: return "Dictation stopped. Try again.";
  }
};

/** Stops whichever microphone is on, so a second one takes over. */
let stopCurrent: (() => void) | null = null;

/** onSaid gets each finished phrase; interim is what is being heard now (shown, never kept). */
export const useDictation = (onSaid: (words: string) => void) => {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const session = useRef<{ end: (keepLast: boolean) => void } | null>(null);
  const said = useRef(onSaid);
  useEffect(() => { said.current = onSaid; }, [onSaid]);

  /** keepLast: the phrase being spoken still arrives; otherwise it is dropped. */
  const stop = useCallback((keepLast = true) => session.current?.end(keepLast), []);
  useEffect(() => () => session.current?.end(false), []);

  const start = useCallback((lang: string) => {
    setProblem(null);
    const Api = speechApi();
    if (!Api) {
      setProblem("Dictation isn't available in this browser. Use Chrome, Edge or Safari, or type instead.");
      return;
    }
    stopCurrent?.();
    window.speechSynthesis?.cancel();
    // Chrome on Android repeats every phrase when it listens continuously: one phrase at a time there, started again
    const onePhrase = /Android/i.test(navigator.userAgent);
    const r = new Api();
    r.lang = lang;
    r.continuous = !onePhrase;
    r.interimResults = true;
    let wanted = true;
    let heard = false;
    const finish = () => {
      r.onresult = null;
      r.onerror = null;
      r.onend = null;
      if (session.current === mine) session.current = null;
      if (stopCurrent === endMine) stopCurrent = null;
      setListening(false);
      setInterim("");
    };
    const mine = {
      end: (keepLast: boolean) => {
        wanted = false;
        if (keepLast) {
          r.stop();
        } else {
          finish();
          r.abort();
        }
      },
    };
    const endMine = () => mine.end(false);
    r.onresult = (e) => {
      let done = "";
      let now = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) done += e.results[i][0].transcript;
        else now += e.results[i][0].transcript;
      }
      heard = true;
      setInterim(now);
      if (done.trim()) said.current(done.trim());
    };
    r.onerror = (e) => {
      wanted = false;
      setProblem(problemOf(e.error));
    };
    r.onend = () => {
      if (onePhrase && wanted && heard) {
        heard = false;
        try {
          r.start();
          return;
        } catch {
          // Can't go on: stopped
        }
      }
      finish();
    };
    session.current = mine;
    stopCurrent = endMine;
    try {
      r.start();
      setListening(true);
    } catch {
      finish();
      setProblem("Dictation stopped. Try again.");
    }
  }, []);

  return { listening, interim, problem, start, stop };
};

export const keepSpeechLanguage = (code: string) => writeStored(LANGUAGE_KEY, code);
