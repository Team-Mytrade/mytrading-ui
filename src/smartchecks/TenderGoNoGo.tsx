import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Pick = "BID" | "THINK" | "NO_BID";
interface Factor { name: "FIT" | "MARGIN" | "WINS" | "CAPACITY" | "TIME"; points: number; most: number; basis: string; percent: number | null; count: number | null }
interface Answer { score: number; pick: Pick; factors: Factor[]; beatenBy: string[]; late: boolean; daysLeft: number | null; openChecks: number }
interface View { on: boolean; preparing: boolean; costsShown: boolean; answer: Answer | null }

const PICK: Record<Pick, { label: string; tone: string }> = {
  BID: { label: "Bid", tone: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200" },
  THINK: { label: "Think it over", tone: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200" },
  NO_BID: { label: "Don't bid", tone: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200" },
};

const NAME: Record<Factor["name"], string> = { FIT: "Fit", MARGIN: "Margin", WINS: "Past wins", CAPACITY: "Capacity", TIME: "Time" };

function basis(f: Factor): string {
  switch (f.basis) {
    case "NO_LINES": return st("no BOQ lines yet");
    case "OWN_PRODUCTS": return st("{percent}% of {count} lines are your products", { percent: f.percent ?? 0, count: f.count ?? 0 });
    case "COSTS_HIDDEN": return st("costs aren't shown to you");
    case "NOT_PRICED": return st("not priced yet");
    case "PRICED": return st("{percent}% over cost on {count} priced lines", { percent: f.percent ?? 0, count: f.count ?? 0 });
    case "THIS_CLIENT": return st("won {percent}% of {count} tenders with this client", { percent: f.percent ?? 0, count: f.count ?? 0 });
    case "ALL_TENDERS": return st("won {percent}% of {count} tenders in two years (none or one with this client)", { percent: f.percent ?? 0, count: f.count ?? 0 });
    case "NO_HISTORY": return st("no decided tenders yet");
    case "OTHER_TENDERS": return st("{count} other tenders due within two weeks", { count: f.count ?? 0 });
    case "NO_DEADLINE": return st("no submission deadline set");
    case "LATE": return st("the deadline has passed");
    case "DAYS_LEFT": return st("{days} days left, {count} checklist items open", { days: f.percent ?? 0, count: f.count ?? 0 });
    default: return "";
  }
}

/** Smart check project.go-no-go: bid or not on a tender being prepared, with the score's parts. */
export default function TenderGoNoGo({ id, version }: { id: number; version: string }) {
  const view = useCheck<View>(`/v1/api/crm/tenders/${id}/go-no-go?v=${encodeURIComponent(version)}`);
  const a = view?.answer;
  if (!view?.on || !view.preparing || !a) return null;
  const pick = PICK[a.pick];
  return (
    <div className={`mb-3 rounded-lg border px-3 py-2 text-xs ${pick.tone}`} data-smart-check="go-no-go" data-pick={a.pick}>
      <p className="text-sm font-semibold">
        {st("Bid or no bid: {pick}", { pick: st(pick.label) })} · {st("{score} out of 100", { score: a.score })}
      </p>
      <ul className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {a.factors.map((f) => (
          <li key={f.name} data-factor={f.name}>
            <span className="font-medium">{st(NAME[f.name])} {f.points}/{f.most}</span>: {basis(f)}
          </li>
        ))}
      </ul>
      {a.beatenBy.length > 0 && <p className="mt-1">{st("Beat you before: {names} (5 points off each, 10 at most)", { names: a.beatenBy.join(", ") })}</p>}
      <p className="mt-1 opacity-80">{st("60 or more: bid; 40 to 59: think it over; under 40 or past the deadline: don't bid. From this tender and your earlier ones.")}</p>
    </div>
  );
}
