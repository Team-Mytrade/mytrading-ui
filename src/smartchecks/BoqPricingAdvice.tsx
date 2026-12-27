import { formatAmount, formatDate } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";
import { FoldBox, Group, NOTE } from "./FoldBox";

export interface BoqSuggestion {
  lineId: number; unitCost: number; match: "SAME_PRODUCT" | "SAME_TEXT" | "SIMILAR"; similarity: number; fromTender: string; fromDate: string | null; seen: number;
  markup: number | null; markupCount: number;
}
interface Answer { suggestions: BoqSuggestion[]; uncosted: number; missing: number; wonMarkup: number | null; wonTenders: number; lostMarkup: number | null; lostTenders: number }
interface View { on: boolean; preparing: boolean; currency: string | null; answer: Answer | null }

const MATCH: Record<BoqSuggestion["match"], string> = { SAME_PRODUCT: "same product", SAME_TEXT: "same description", SIMILAR: "{percent}% alike" };

/** The note kept with a cost taken from an earlier tender (the cost is saved as typed). */
export const adviceNote = (s: BoqSuggestion) => [st("From {tender}", { tender: s.fromTender }), s.fromDate ? formatDate(s.fromDate) : null].filter(Boolean).join(" · ").slice(0, 200);

/**
 * Smart check project.boq-pricing on a tender's pricing tab: costs and markups for its lines without a cost, from the
 * company's earlier tenders. Use fills the form only; the person checks and saves.
 */
export default function BoqPricingAdvice({ tenderId, version, describe, onUse, onUseMarkup }: {
  tenderId: number; version: string; describe: (lineId: number) => string;
  onUse: (suggestions: BoqSuggestion[]) => void; onUseMarkup: (markup: number) => void;
}) {
  const view = useCheck<View>(`/v1/api/crm/tenders/${tenderId}/boq-pricing?v=${encodeURIComponent(version)}`);
  const a = view?.answer;
  if (!view?.on || !view.preparing || !a || (a.uncosted === 0 && a.wonMarkup == null)) return null;
  const money = (v: number) => `${formatAmount(v, view.currency)} ${view.currency ?? ""}`.trim();
  const summary = a.uncosted === 0 ? st("Every line has a cost")
    : st("Costs found for {found} of {count} lines without one", { found: a.suggestions.length, count: a.uncosted });
  return (
    <FoldBox name="boq-pricing" title={st("Prices from earlier tenders")} summary={summary}>
      {a.wonMarkup != null && (
        <p className="mt-2 text-xs" data-boq-markups>
          {st("Middle markup on tenders you won: {won}% ({n})", { won: a.wonMarkup, n: a.wonTenders })}
          {a.lostMarkup != null && <> · {st("on tenders you lost: {lost}% ({n})", { lost: a.lostMarkup, n: a.lostTenders })}</>}
          {" "}<button type="button" className="text-cyan-700 hover:underline" onClick={() => onUseMarkup(a.wonMarkup as number)} data-boq-use-markup>{st("Use {won}% as the tender's markup", { won: a.wonMarkup })}</button>
        </p>
      )}
      <Group items={a.suggestions.map((s) => ({
        key: s.lineId,
        node: (
          <span data-boq-suggestion={s.lineId}>
            <bdi>{describe(s.lineId)}</bdi>: <b dir="ltr">{money(s.unitCost)}</b> · {st(MATCH[s.match], { percent: s.similarity })} · {adviceNote(s)}
            {s.seen > 1 ? ` · ${st("{n} earlier lines", { n: s.seen })}` : ""}
            {s.markup != null ? ` · ${st("markup {markup}% on {n} won", { markup: s.markup, n: s.markupCount })}` : ""}
          </span>
        ),
      }))} />
      {a.missing > 0 && <p className={`mt-2 ${NOTE}`}>{st("{n} lines have nothing like them in earlier tenders; use Fill empty costs or type them.", { n: a.missing })}</p>}
      {a.suggestions.length > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <button type="button" className="h-8 rounded-lg border border-cyan-600 px-3 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/30" onClick={() => onUse(a.suggestions)} data-boq-use>
            {st("Use these for lines still empty")}
          </button>
          <span className={NOTE}>{st("Fills the form only; check the costs and save. Kept as typed costs with the earlier tender's number.")}</span>
        </div>
      )}
    </FoldBox>
  );
}
