import { useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { formatDate, formatNumber, todayIso, weekdayName } from "../company/format";
import { speechLanguage, useDictation, vt } from "./dictation";
import { spokenDate, spokenNumber } from "./spokenValues";

interface Props {
  kind: "number" | "date";
  /** What the box holds now: the note of what was heard goes once it is changed by hand. */
  value: string;
  /** "250" or "2026-12-25" */
  onValue: (value: string) => void;
  /** What is being said: "Quantity" */
  label: string;
  /** Whole numbers only */
  whole?: boolean;
  disabled?: boolean;
}

/**
 * A small microphone for a number or a date (backlog 10.19 LEAD-28 step 3): one phrase, in the language chosen at the
 * Dictate button. What was heard is shown beside what was made of it; a phrase that isn't one clear value changes
 * nothing. Put it in a wrapping flex row: the note takes a line of its own.
 */
export default function SayValueButton({ kind, value, onValue, label, whole, disabled }: Props) {
  const [heard, setHeard] = useState<{ words: string; value: string | null } | null>(null);
  const { listening, interim, problem, start, stop } = useDictation((words) => {
    stop(false);
    const number = kind === "number" ? spokenNumber(words) : null;
    const found = kind === "date" ? spokenDate(words, todayIso()) : number != null && number > 0 && (!whole || number % 1 === 0) ? String(number) : null;
    setHeard({ words, value: found });
    if (found) onValue(found);
  });
  const shown = heard && (heard.value == null || heard.value === value) ? heard : null;
  const asText = (v: string) => (kind === "date" ? `${weekdayName(new Date(`${v}T12:00:00`))} ${formatDate(v)}` : formatNumber(v, 6));

  return (
    <>
      <button type="button" disabled={disabled} aria-pressed={listening} aria-label={`${listening ? vt("Stop") : vt("Say it")}: ${label}`} title={listening ? vt("Stop") : vt("Say it")}
        onClick={() => { setHeard(null); if (listening) stop(); else start(speechLanguage()); }}
        className={`shrink-0 rounded-xl border p-2.5 disabled:opacity-50 ${listening
          ? "border-rose-600 bg-rose-600 text-white"
          : "border-slate-300 text-slate-600 dark:border-gray-700 dark:text-gray-300"}`}>
        {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
      </button>
      {(listening || problem || shown) && (
        <span role="status" dir="auto" className={`order-last basis-full text-xs ${listening ? "text-cyan-700 dark:text-cyan-300"
          : problem || !shown?.value ? "text-amber-700 dark:text-amber-400" : "text-slate-500 dark:text-gray-400"}`}>
          {listening ? interim || vt("Listening…")
            : problem ? vt(problem)
              : shown!.value ? vt("Heard “{words}”: {value}").replace("{words}", () => shown!.words).replace("{value}", () => asText(shown!.value!))
                : vt(kind === "date" ? "Heard “{words}”, but that isn't one clear date. Say it again or pick it."
                  : whole ? "Heard “{words}”, but that isn't one clear whole number. Say it again or type it."
                    : "Heard “{words}”, but that isn't one clear number. Say it again or type it.").replace("{words}", () => shown!.words)}
        </span>
      )}
    </>
  );
}
