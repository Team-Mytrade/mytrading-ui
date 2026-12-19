import { useCallback, useEffect, useRef, useState } from "react";
import { readStored, writeStored } from "../offline/sendOnce";
import { speakable, speechPieces, textLanguage } from "./speechText";

/** Reading an answer out with the device's own voices (backlog 10.19 LEAD-28 step 1). */

const ALOUD_KEY = "mytrade-read-aloud";
export const canReadAloud = () => "speechSynthesis" in window;

/** The device's voices; some browsers list them only a moment after the first time they are asked. */
const voicesOf = async (): Promise<SpeechSynthesisVoice[]> => {
  const now = speechSynthesis.getVoices();
  if (now.length) return now;
  return new Promise((resolve) => {
    const done = () => {
      speechSynthesis.removeEventListener?.("voiceschanged", done);
      window.clearTimeout(timer);
      resolve(speechSynthesis.getVoices());
    };
    const timer = window.setTimeout(done, 1000);
    speechSynthesis.addEventListener?.("voiceschanged", done);
  });
};

/** One answer at a time; reading is which answer (its id), null when quiet. */
export const useReadAloud = () => {
  const [auto, setAutoState] = useState(() => canReadAloud() && readStored<boolean>(ALOUD_KEY) === true);
  const [reading, setReading] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Each reading has a number: pieces and endings of an earlier one are ignored
  const run = useRef(0);

  const quiet = useCallback(() => {
    run.current++;
    if (canReadAloud()) speechSynthesis.cancel();
    setReading(null);
  }, []);
  useEffect(() => () => {
    run.current++;
    if (canReadAloud()) speechSynthesis.cancel();
  }, []);

  const read = useCallback(async (id: number, answer: string) => {
    if (!canReadAloud()) return;
    speechSynthesis.cancel();
    const mine = ++run.current;
    setProblem(null);
    setReading(id);
    const lang = textLanguage(answer);
    const voices = await voicesOf();
    if (run.current !== mine) return;
    const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang) && v.default) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    const pieces = speechPieces(speakable(answer));
    if (!voice || !pieces.length) {
      if (!voice) setProblem(lang === "ar" ? "This device has no Arabic voice. Add one in its language or speech settings." : "This device has no voice for this language.");
      setReading(null);
      return;
    }
    const over = () => { if (run.current === mine) setReading(null); };
    pieces.forEach((piece, i) => {
      const u = new SpeechSynthesisUtterance(piece);
      u.voice = voice;
      u.lang = voice.lang;
      // The microphone or another page cancels every piece: each one ends the reading
      u.onerror = over;
      if (i === pieces.length - 1) u.onend = over;
      speechSynthesis.speak(u);
    });
  }, []);

  const setAuto = useCallback((on: boolean) => {
    setAutoState(on);
    writeStored(ALOUD_KEY, on);
    if (!on) quiet();
  }, [quiet]);

  return { auto, setAuto, reading, problem, read, quiet };
};
