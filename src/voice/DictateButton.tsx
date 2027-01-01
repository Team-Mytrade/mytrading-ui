import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, RotateCcw } from "lucide-react";
import { askConfirm } from "../Services/dialogs";
import { appendSpoken } from "./speechText";
import { keepSpeechLanguage, SPEECH_LANGUAGES, speechLanguage, useDictation, vt } from "./dictation";

interface Props {
  value: string;
  onChange: (text: string) => void;
  maxLength?: number;
  /** Between phrases: a space, or a new line where each phrase is an item. */
  separator?: string;
  disabled?: boolean;
  className?: string;
  /** Listen as soon as it is shown: only where the person just clicked a microphone. */
  autoStart?: boolean;
  onListening?: (listening: boolean) => void;
  /** What Reset does once the person said yes: empties the box unless given; null where there is no Reset. */
  onReset?: (() => void) | null;
  /** Whether there is anything to reset: something is written, unless given. */
  canReset?: boolean;
  /** What Reset asks first, in the screen's language. */
  resetQuestion?: string;
}

/**
 * The microphone for a text box (backlog 10.19 LEAD-28 step 1): what is said is added after what is there, to be
 * checked like typed text; nothing is saved or sent by voice. Emptying the box (its form was sent) turns it off. Put it
 * beside the box, not inside its label. Reset, beside it, empties the box after asking.
 */
export default function DictateButton({ value, onChange, maxLength, separator = " ", disabled, className = "", autoStart, onListening, onReset, canReset, resetQuestion }: Props) {
  const [lang, setLang] = useState(speechLanguage);
  // The newest text: two phrases can arrive before the page draws again
  const text = useRef(value);
  const { listening, interim, problem, start, stop } = useDictation((words) => {
    text.current = appendSpoken(text.current, words, separator, maxLength);
    onChange(text.current);
  });
  useEffect(() => {
    // Sent or cleared while listening: the last words belong to what was sent, not to the empty box
    if (listening && text.current && !value) stop(false);
    text.current = value;
  }, [value, listening, stop]);
  useEffect(() => { if (disabled) stop(false); }, [disabled, stop]);
  useEffect(() => { onListening?.(listening); }, [listening, onListening]);
  // Once, when it is first shown
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoStart) start(lang); }, []);

  const reset = async () => {
    if (!(await askConfirm(resetQuestion ?? vt("Clear what is written here?"), "Reset"))) return;
    stop(false);
    if (onReset) onReset();
    else onChange("");
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 text-xs ${className}`} data-dictate>
      <button type="button" disabled={disabled} aria-pressed={listening} title={listening ? vt("Stop") : vt("Dictate")}
        onClick={() => (listening ? stop() : start(lang))}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-50 ${listening
          ? "border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"}`}>
        {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {listening ? vt("Stop") : vt("Dictate")}
      </button>
      <select value={lang} disabled={disabled || listening} aria-label={vt("Dictation language")} title={vt("Dictation language")}
        onChange={(e) => { setLang(e.target.value); keepSpeechLanguage(e.target.value); }}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
        {SPEECH_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{vt(l.label)}</option>)}
      </select>
      {onReset !== null && (canReset ?? !!value) && (
        <button type="button" disabled={disabled} onClick={() => void reset()} data-reset
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800">
          <RotateCcw className="h-4 w-4" /> {vt("Reset")}
        </button>
      )}
      {listening && <span className="min-w-0 flex-1 text-cyan-700 dark:text-cyan-300" dir="auto">{interim || <span className="animate-pulse">{vt("Listening…")}</span>}</span>}
      {problem && !listening && <span role="alert" className="min-w-0 flex-1 text-amber-700 dark:text-amber-400">{vt(problem)}</span>}
    </div>
  );
}
