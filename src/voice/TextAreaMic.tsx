import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, MicOff } from "lucide-react";
import { appendSpoken } from "./speechText";
import { keepSpeechLanguage, SPEECH_LANGUAGES, speechLanguage, useDictation, vt } from "./dictation";
import "../styles/TextAreaMic.css";

/**
 * A microphone on every text area of the app (user, 2027-01-01), mounted once in App like the tooltips: it shows in the
 * corner of the text area being typed in, and what is said is added after what is there, as if typed (React hears it as
 * input). Nothing is saved or sent by voice. Left out: a text area that already has its own Dictate button beside it,
 * one that is read-only or disabled, and one marked data-no-mic.
 */
const SIZE = 26;
const INSET = 6;

const valueSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;

/** Puts the text in as if typed, so the page's own state follows. */
const typeInto = (box: HTMLTextAreaElement, text: string) => {
  valueSetter?.call(box, text);
  box.dispatchEvent(new Event("input", { bubbles: true }));
};

const wanted = (el: EventTarget | null): el is HTMLTextAreaElement => {
  if (!(el instanceof HTMLTextAreaElement) || el.disabled || el.readOnly || el.closest("[data-no-mic]")) return false;
  // Its own Dictate button sits next to it (a label row above, or the same row): that one is used
  let around: HTMLElement | null = el.parentElement;
  for (let i = 0; around && i < 3; i++, around = around.parentElement) {
    if (around.querySelector("[data-dictate]")) return false;
  }
  return true;
};

export default function TextAreaMic() {
  const [box, setBox] = useState<HTMLTextAreaElement | null>(null);
  const [lang, setLang] = useState(speechLanguage);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const holder = useRef<HTMLDivElement | null>(null);

  const { listening, interim, problem, start, stop } = useDictation((words) => {
    const target = boxRef.current;
    if (!target || !target.isConnected) return;
    const max = target.maxLength > 0 ? target.maxLength : undefined;
    typeInto(target, appendSpoken(target.value, words, " ", max));
  });
  const listeningRef = useRef(listening);
  useEffect(() => { listeningRef.current = listening; }, [listening]);

  const show = useCallback((next: HTMLTextAreaElement | null) => {
    if (next === boxRef.current) return;
    if (listeningRef.current) stop();
    boxRef.current = next;
    setBox(next);
  }, [stop]);

  // Which text area: the one focused; it stays while listening or while the pointer is on the microphone
  useEffect(() => {
    const focusIn = (e: FocusEvent) => {
      if (holder.current?.contains(e.target as Node)) return;
      if (wanted(e.target)) show(e.target);
      else if (!listeningRef.current) show(null);
    };
    const focusOut = (e: FocusEvent) => {
      if (e.target !== boxRef.current || listeningRef.current) return;
      const next = e.relatedTarget as Node | null;
      if (next && holder.current?.contains(next)) return;
      // Give the next focus a moment: moving to another text area takes over from here
      window.setTimeout(() => {
        if (!listeningRef.current && document.activeElement !== boxRef.current && !holder.current?.contains(document.activeElement)) show(null);
      }, 0);
    };
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    return () => {
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
    };
  }, [show]);

  // Emptied while listening (its form was sent or reset), or gone from the page: the microphone stops
  useEffect(() => {
    if (!box) return;
    const check = window.setInterval(() => {
      if (!box.isConnected || box.disabled) { stop(false); show(null); }
    }, 500);
    const emptied = () => { if (listeningRef.current && !box.value) stop(false); };
    box.addEventListener("reset", emptied);
    return () => { window.clearInterval(check); box.removeEventListener("reset", emptied); };
  }, [box, stop, show]);

  // Kept on the text area's corner while the page scrolls or the box grows
  useLayoutEffect(() => {
    if (!box) return;
    let frame = 0;
    const place = () => {
      const el = holder.current;
      if (el) {
        const at = box.getBoundingClientRect();
        const rtl = getComputedStyle(box).direction === "rtl";
        const short = at.height < SIZE + INSET * 2 + 8;
        const top = short ? at.top + (at.height - SIZE) / 2 : at.bottom - SIZE - INSET;
        el.style.top = `${Math.round(top)}px`;
        el.style.left = rtl ? `${Math.round(at.left + INSET)}px` : "";
        el.style.right = rtl ? "" : `${Math.round(window.innerWidth - at.right + INSET + 14)}px`;
        el.style.visibility = at.width === 0 || at.bottom < 0 || at.top > window.innerHeight ? "hidden" : "visible";
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [box]);

  if (!box) return null;
  const language = SPEECH_LANGUAGES.find((l) => l.code === lang) ?? SPEECH_LANGUAGES[0];
  const nextLanguage = () => {
    const at = SPEECH_LANGUAGES.findIndex((l) => l.code === lang);
    const next = SPEECH_LANGUAGES[(at + 1) % SPEECH_LANGUAGES.length].code;
    setLang(next);
    keepSpeechLanguage(next);
  };
  const said = listening ? interim || vt("Listening…") : problem ? vt(problem) : "";

  return createPortal(
    <div ref={holder} className="textarea-mic" data-listening={listening || undefined}
      // The text area keeps the focus and its caret
      onPointerDown={(e) => e.preventDefault()}>
      {said && <span className={`textarea-mic__said ${problem && !listening ? "textarea-mic__said--problem" : ""}`} role={problem && !listening ? "alert" : undefined} dir="auto">{said}</span>}
      {!listening && (
        <button type="button" tabIndex={-1} className="textarea-mic__lang" title={`${vt("Dictation language")}: ${vt(language.label)}`} onClick={nextLanguage}>
          {language.short}
        </button>
      )}
      <button type="button" tabIndex={-1} className="textarea-mic__button" aria-pressed={listening}
        title={listening ? vt("Stop") : vt("Dictate")} aria-label={listening ? vt("Stop") : vt("Dictate")}
        onClick={() => { if (listening) stop(); else { box.focus(); start(lang); } }}>
        {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
      </button>
    </div>,
    document.body,
  );
}
