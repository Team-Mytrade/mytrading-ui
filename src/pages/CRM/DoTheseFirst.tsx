import { ReactNode, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios, { AxiosRequestConfig } from "axios";
import { t } from "../../i18n/i18n";
import { FoldBox } from "../../smartchecks/FoldBox";
import { NEXT_API, NextKind, Suggestion, TONE, nextActionText, useNextStepChanges } from "./nextAction";

// "Do these first" (smart check crm.next-best-action): the most important next steps on the signed-in person's own
// leads, deals and customers, most urgent first. On My day and, folded, on Deals.

export interface FirstStep {
  kind: NextKind; id: number; name: string; with?: string | null; leadId?: number | null; customerId?: number | null; phone?: string | null; step: Suggestion;
}
interface First { on: boolean; total: number; rows: FirstStep[] }

const SHOWN = 5;
/** The record a step is about. */
export const FIRST_LINK: Record<NextKind, (id: number) => string> = {
  leads: (id) => `/crm-view/leads/${id}`,
  deals: (id) => `/opportunities?editId=${id}`,
  customers: (id) => `/crm-view/customers/${id}`,
};

/** Null while loading, with the check off, or when it can't be read. Read again when reloadKey changes. */
export function useDoTheseFirst(reloadKey?: unknown): First | null {
  const [first, setFirst] = useState<First | null>(null);
  const changes = useNextStepChanges();
  useEffect(() => {
    let live = true;
    axios.get<First>(`${NEXT_API}/first`, { quiet: true } as AxiosRequestConfig)
      .then((res) => live && setFirst(res.data?.on ? res.data : null)).catch(() => live && setFirst(null));
    return () => { live = false; };
  }, [reloadKey, changes]);
  return first;
}

/** Five steps, more on request (the service sends twenty at most). call: what to show beside one, such as a phone button. */
export function FirstSteps({ first, call }: { first: First; call?: (step: FirstStep) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {first.rows.length === 0 && <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">{t("Nothing urgent on your leads, deals and customers.")}</p>}
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
        {(all ? first.rows : first.rows.slice(0, SHOWN)).map((row) => {
          const { title, reason } = nextActionText(row.step);
          return (
            <li key={`${row.kind}-${row.id}`} className="flex items-center gap-3 py-2.5" data-first-step={row.step.code}>
              <Link to={FIRST_LINK[row.kind](row.id)} className="flex min-w-0 flex-1 items-start gap-2">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[row.step.priority]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block truncate text-xs font-medium text-slate-700 dark:text-gray-200"><bdi>{[row.name, row.with].filter(Boolean).join(" · ")}</bdi></span>
                  <span className="block text-xs text-slate-500 dark:text-gray-400">{reason}</span>
                </span>
              </Link>
              {call?.(row)}
            </li>
          );
        })}
      </ul>
      {first.rows.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="mt-2 text-sm font-semibold text-cyan-700 dark:text-cyan-400">
          {all ? t("Show less") : t("Show more")}
        </button>
      )}
    </>
  );
}

/** At the top of Deals, folded; on a phone it is on My day. */
export function DoTheseFirstBox({ reloadKey }: { reloadKey?: unknown }) {
  const first = useDoTheseFirst(reloadKey);
  if (!first) return null;
  const urgent = first.rows.some((r) => r.step.priority === "HIGH");
  return (
    <div className="mx-3 mb-3 hidden md:block">
      <FoldBox name="do-these-first" title={t("Do these first")} warn={urgent}
        summary={first.rows.length ? `${first.total} · ${nextActionText(first.rows[0].step).title}: ${first.rows[0].name}` : t("Nothing urgent on your leads, deals and customers.")}>
        <FirstSteps first={first} />
      </FoldBox>
    </div>
  );
}
