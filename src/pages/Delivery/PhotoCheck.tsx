import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "lucide-react";
import { errorText } from "../../access/accessApi";
import { formatNumber } from "../../company/format";
import { language, t, useLanguage } from "../../i18n/i18n";
import { CheckedPhoto, facts, kw, verdict } from "./photoFindings";

const URL_CHECK = "/v1/api/common/delivery-photos/check";
const QUIET = { quiet: true } as object;
const WHY: Record<string, string> = {
  NOT_SET_UP: "AI isn't set up on this server yet.", OFF: "AI features are off for your company.", USED_UP: "This month's AI uses are all used.",
};
const TONE = {
  good: "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/30 dark:text-green-200",
  look: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200",
  none: "border-slate-200 bg-slate-50 text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200",
};

interface Check { photos: CheckedPhoto[]; usedThisMonth: number; monthlyLimit: number | null }
interface Props {
  /** The photos, small enough to send; read when the button is clicked. */
  photos: () => Promise<Blob[]>;
  /** In Driver Mode: big enough to tap, says what to do at the door, and isn't there at all when AI can't be used. */
  driver?: boolean;
}

/** Check the photos with AI (delivery.pod-check). It only tells; the proof is saved, or stays, as it is. */
export default function PhotoCheck({ photos, driver }: Props) {
  useLanguage();
  // undefined: not known yet
  const [why, setWhy] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    const cantSay = "AI can't be used right now; try again shortly.";
    axios.get<{ ready: boolean; why: string | null }>(URL_CHECK, QUIET).then(
      ({ data }) => live.current && setWhy(data.ready ? null : WHY[data.why ?? ""] ?? cantSay),
      () => live.current && setWhy(cantSay));
    return () => { live.current = false; };
  }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    setCheck(null);
    try {
      const form = new FormData();
      (await photos()).forEach((photo, i) => form.append("photos", photo, `photo-${i + 1}.jpg`));
      const { data } = await axios.post<Check>(URL_CHECK, form, QUIET);
      if (live.current) setCheck(data);
    } catch (e) {
      if (live.current) setError(t(errorText(e, kw("The photos couldn't be checked"))));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  if (why === undefined || (driver && why)) return null;
  const all = check ? verdict(check.photos) : null;
  const n = (value: number) => formatNumber(value, 0);
  return (
    <div className="mt-3 space-y-2 text-start" data-testid="photo-check">
      <div className={driver ? "space-y-1" : "flex flex-wrap items-center gap-3"}>
        <button type="button" disabled={busy || !!why} onClick={() => void run()}
          className={`inline-flex items-center justify-center gap-2 border border-cyan-600 font-medium text-cyan-700 hover:bg-cyan-50 disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950/40 ${
            driver ? "w-full rounded-xl py-2.5 text-sm" : "h-8 rounded-lg px-3 text-xs"}`}>
          <SparklesIcon className="h-4 w-4" aria-hidden="true" /> {kw(busy ? "Checking…" : "Check the photos with AI")}
        </button>
        <p className="min-w-[14rem] flex-1 text-xs text-slate-500 dark:text-gray-400">
          {why ? kw(why) : check?.monthlyLimit ? kw("AI uses this month: {used} of {limit}.", { used: n(check.usedThisMonth), limit: n(check.monthlyLimit) })
            : kw("One AI use. The photos go to the AI, which looks for a signature or stamp and whether the paper can be read.")}
        </p>
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {check && all && (
        <div className={`rounded-lg border p-3 text-sm ${TONE[all.tone]}`} role="status">
          <p className="font-semibold">{kw(all.says)}{driver && all.driver && ` ${kw(all.driver)}`}</p>
          <ul className="mt-1 space-y-1 text-xs">
            {check.photos.map((p, i) => (
              <li key={i}>
                {kw("Photo {n}", { n: n(i + 1) })}: {facts(p).map((f) => kw(f)).join(language() === "ar" ? "، " : ", ")}
                {p.number && <> · {kw("Number")}: <bdi>{p.number}</bdi></>}
                {p.signedBy && <> · {kw("Name beside the signature")}: <bdi>{p.signedBy}</bdi></>}
                {p.written && <span className="block font-semibold">{kw("Written by hand")}: <bdi>{p.written}</bdi></span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs opacity-80">{kw("AI can be wrong; look at the photos yourself. It doesn't check whose signature it is.")}</p>
        </div>
      )}
    </div>
  );
}
