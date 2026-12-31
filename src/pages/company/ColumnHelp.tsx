import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { errorText } from "../../access/accessApi";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { cw } from "./columnWords";
import { BAD_TEXT, NOTE } from "./importUi";

const URL_HELP = "/v1/api/common/import/column-help";
const WHY: Record<string, string> = {
  NOT_SET_UP: "AI isn't set up on this server yet.", OFF: "AI features are off for your company.", USED_UP: "This month's AI uses are all used.",
};
const QUIET = { quiet: true } as object;
const MOST_COLUMNS = 100;

export interface AskedColumn { header: string; required: boolean; note: string | null; choices: string[]; taken: boolean }
export interface AskedFileColumn { header: string; shapes: string[]; words: string[]; column: number | null }
/** Places in the two lists that were asked about. */
export interface ColumnAnswer {
  matches: { file: number; column: number; sure: boolean }[];
  meanings: { file: number; from: string; to: string }[];
  usedThisMonth: number;
  monthlyLimit: number | null;
}

interface Props {
  title: string;
  columns: AskedColumn[];
  /** What the rules couldn't place; empty: nothing to ask. */
  file: AskedFileColumn[];
  /** What goes to the AI, in one line. */
  note: string;
  disabled?: boolean;
  /** Takes the answer over and says how many suggestions it used. */
  onAnswer: (answer: ColumnAnswer) => number;
}

/** Suggest with AI, on Match the columns (master.import-mapping): it only fills in choices, which the person checks and can change. */
export default function ColumnHelp({ title, columns, file, note, disabled, onAnswer }: Props) {
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    const cantSay = cw("AI can't be used right now; try again shortly.");
    axios.get<{ ready: boolean; why: string | null }>(URL_HELP, QUIET).then(
      ({ data }) => live.current && setWhy(data.ready ? null : WHY[data.why ?? ""] ? cw(WHY[data.why ?? ""]) : cantSay),
      (e) => live.current && setWhy(errorText(e, cantSay)));
    return () => { live.current = false; };
  }, []);

  const ask = async () => {
    setBusy(true);
    setError(null);
    setSaid(null);
    try {
      const { data } = await axios.post<ColumnAnswer>(URL_HELP, { title, columns, file: file.slice(0, MOST_COLUMNS) }, QUIET);
      if (!live.current) return;
      const used = onAnswer(data);
      setSaid([
        used > 0 ? cw("AI suggested {n}. Check each one before you go on.", { n: formatNumber(used, 0) }) : cw("AI found nothing more to match."),
        data.monthlyLimit ? cw("AI uses this month: {used} of {limit}.", { used: formatNumber(data.usedThisMonth, 0), limit: formatNumber(data.monthlyLimit, 0) }) : "",
      ].join(" ").trim());
    } catch (e) {
      if (live.current) setError(t(errorText(e, cw("The columns couldn't be matched by AI"))));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={SECONDARY_BUTTON} disabled={busy || disabled || !!why || file.length === 0} onClick={() => void ask()}>
        <Sparkles className="h-4 w-4" aria-hidden="true" /> {cw(busy ? "Asking AI…" : "Suggest with AI")}
      </button>
      <p className={`min-w-[14rem] flex-1 ${NOTE}`} aria-live="polite">
        {said ?? why ?? (file.length === 0 ? cw("Everything is matched; there is nothing to ask AI.") : note)}
      </p>
      {error && <p className={`w-full text-sm ${BAD_TEXT}`} role="alert">{error}</p>}
    </div>
  );
}
