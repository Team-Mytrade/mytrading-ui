import { formatDate, formatTime } from "../company/format";
import { FoldBox, Group, NOTE, Name } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Visit report: visits very short, far from the customer, or too soon after the last. Shows nothing while the check is off. */

interface Item { id: number; partyName: string | null; rep: string; repName: string | null; day: string; checkInAt: string; minutesOnSite: number | null; metres: number | null; codes: string[]; km: number | null; gapMinutes: number | null }
interface View { on: boolean; visits: number; flagged: number; unplaced: number; people: { rep: string; name: string; visits: number; flagged: number }[]; items: Item[] }

const why = (i: Item, code: string) => {
  switch (code) {
    case "SHORT": return st("on site for {n} min", { n: i.minutesOnSite ?? 0 });
    case "FAR": return st("checked in {n} m from the usual place", { n: i.metres ?? 0 });
    case "FAST": return st("{km} km from the visit before, {n} min after leaving it", { km: i.km ?? 0, n: i.gapMinutes ?? 0 });
    default: return "";
  }
};

export default function VisitChecks({ from, to, owner }: { from: string; to: string; owner: string }) {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (owner) query.set("owner", owner);
  const view = useCheck<View>(`/v1/api/crm/report-center/visits/check?${query}`);
  if (!view?.on) return null;
  return (
    <FoldBox name="visit-checks" title={st("Visits to look at")} warn={view.flagged > 0}
      summary={view.flagged === 0 ? st("Nothing unusual in {n} visits", { n: view.visits }) : st("{n} of {all} visits", { n: view.flagged, all: view.visits })}>
      <Group title={st("By person")} items={view.people.map((p) => ({ key: p.rep, node: <><Name>{p.name}</Name> · {st("{n} of {all} visits", { n: p.flagged, all: p.visits })}</> }))} />
      <Group title={st("The visits")} items={view.items.map((i) => ({ key: i.id, node: (
        <><Name>{i.partyName ?? `#${i.id}`}</Name> · <bdi>{i.repName ?? i.rep}</bdi> · {formatDate(i.day)}, {formatTime(i.checkInAt)}
          <p>{i.codes.map((c) => why(i, c)).filter(Boolean).join(" · ")}</p></>) }))} />
      {view.flagged > view.items.length && <p className={`mt-2 ${NOTE}`}>{st("The first {n} are listed.", { n: view.items.length })}</p>}
      <p className={`mt-2 ${NOTE}`}>
        {st("Under 5 minutes, more than 300 m away, or faster than 150 km/h from the visit before. A quick drop-off or a weak GPS signal looks the same, and the usual place is where the first visit checked in: ask first.")}
        {view.unplaced > 0 ? ` ${st("Visits whose places you can't see, so not checked for the way driven: {n}.", { n: view.unplaced })}` : ""}
      </p>
    </FoldBox>
  );
}
