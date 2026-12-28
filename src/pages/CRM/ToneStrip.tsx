import { useCallback, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSelectedTenant, hasPermission } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { AuthContext } from "../../context/AuthContext";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, crmDateTime } from "./crmShared";
import { CHANNEL, cutAtWords, endTone, LEVEL, readTone, readToneMarks, ToneKind, ToneListKind, ToneMark, toneT, ToneView, undoTone } from "./toneText";

// Customers who write that they are unhappy or may leave (smart check crm.sentiment): the strip on their page, their ticket or
// conversation, and the label in the lists. Nothing shows while the check is off.

const PILL = { UNHAPPY: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200", MAY_LEAVE: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200" };
const BOX = { UNHAPPY: "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30", MAY_LEAVE: "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" };
const BUTTON = "inline-flex min-h-9 items-center justify-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800";

function useCompany(): string | null {
  const { access } = useContext(AuthContext);
  return hasPermission(access, "CRM:VIEW") ? String((access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "") : null;
}

export function ToneLabel({ level }: { level: ToneMark["level"] }) {
  return (
    <span data-tone={level} title={toneT("From the customer's own words, by fixed rules. It can be wrong.")}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${PILL[level]}`}>
      {toneT(LEVEL[level])}
    </span>
  );
}

/** Every ticket's, interaction's or customer's mark, by id; null while the check is off. version: read again when it changes. */
export function useToneMarks(kind: ToneListKind, version?: unknown): [Record<string, ToneMark> | null, () => void] {
  const company = useCompany();
  const [marks, setMarks] = useState<Record<string, ToneMark> | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (company == null) return undefined;
    let live = true;
    void readToneMarks(kind, company).then((read) => live && setMarks(read));
    return () => { live = false; };
  }, [kind, company, version, again]);
  return [marks, useCallback(() => setAgain((n) => n + 1), [])];
}

/** A message with the words that made the mark lit up. */
export function ToneWords({ text, mark }: { text: string; mark?: ToneMark | null }) {
  if (!mark) return <>{text}</>;
  return <>{cutAtWords(text, mark.words).map((piece, i) => (i % 2 ? <mark key={i} data-tone-words className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-700/60">{piece}</mark> : piece))}</>;
}

/** onChanged: a mark was ended or taken back. version: read again when it changes. */
export default function ToneStrip({ kind, id, version, onChanged, className = "" }: { kind: ToneKind; id: number; version?: unknown; onChanged?: () => void; className?: string }) {
  const company = useCompany();
  const { canUpdate } = usePermissions("CRM");
  const [view, setView] = useState<ToneView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setView(null);
  }, [kind, id]);
  useEffect(() => {
    if (company == null || !id) return undefined;
    let live = true;
    void readTone(kind, id, company).then((read) => live && setView(read));
    return () => { live = false; };
  }, [kind, id, company, version]);

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      onChanged?.();
    } catch (err) {
      ToasterService.error(toneT(apiError(err, "It couldn't be saved. Try again.")));
    } finally {
      // Refused or not, what it is now
      if (company != null) setView(await readTone(kind, id, company));
      setBusy(false);
    }
  };

  if (!view || (!view.mark && !view.ended)) return null;
  const { mark, ended, more } = view;
  const here = mark != null && mark.kind === kind && mark.id === id;
  return (
    <div className={`space-y-2 ${className}`} data-tone-strip>
      {mark && (
        <section className={`rounded-xl border p-3 ${BOX[mark.level]}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-gray-300">
            <ToneLabel level={mark.level} />
            <span>
              {mark.by && <bdi className="font-medium">{mark.by}</bdi>}{mark.by && " · "}
              {mark.channel ? `${toneT(CHANNEL[mark.channel] ?? mark.channel)} · ` : ""}{crmDateTime(mark.at)}
            </span>
          </div>
          <div className="mt-1.5 space-y-0.5 text-sm text-gray-900 dark:text-gray-100">
            {mark.words.length === 0 ? <p>{toneT("They chose the type Complaint.")}</p>
              : mark.words.map((w, i) => <p key={i} dir="auto" className="break-words">“{w}”</p>)}
          </div>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {!here && (
              <Link to={mark.kind === "tickets" ? `/tickets?show=${mark.id}` : `/communication-history?show=${mark.id}`} className={BUTTON}>
                {mark.kind === "tickets" ? toneT("Open ticket {number}", { number: mark.ticketNumber ?? "" }) : toneT("Open the conversation")}
              </Link>
            )}
            {canUpdate && (
              <>
                <button type="button" disabled={busy} className={BUTTON} title={toneT("Someone has spoken to them. The mark goes, for everyone.")}
                  onClick={() => void act(() => endTone(mark, "DONE"))}>{toneT("Dealt with")}</button>
                <button type="button" disabled={busy} className={BUTTON} title={toneT("These words don't mean it. The mark goes, for everyone.")}
                  onClick={() => void act(() => endTone(mark, "WRONG"))}>{toneT("Not a complaint")}</button>
              </>
            )}
            {more > 0 && <span className="text-xs text-slate-600 dark:text-gray-300">{toneT("+{n} more conversations like this", { n: more })}</span>}
          </div>
        </section>
      )}
      {ended && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-gray-400" data-tone-ended>
          {toneT(ended.what === "WRONG" ? "Marked as not a complaint by {name}." : "Marked as dealt with by {name}.", { name: ended.by ?? "—" })}
          {canUpdate && (
            <button type="button" disabled={busy} onClick={() => void act(() => undoTone(ended.kind, ended.id))}
              className="min-h-9 font-semibold text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400">{toneT("Undo")}</button>
          )}
        </p>
      )}
    </div>
  );
}
