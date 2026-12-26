import { formatDate } from "../company/format";
import { FoldBox, Group, NOTE, Name } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Attendance reports: lateness or absence that rose in the last four weeks. Shows nothing while the check is off. */

interface Rise { what: "LATE" | "ABSENT"; employeeId: number | null; name: string; times: number; days: number; percent: number; before: number; people: number }
interface View { on: boolean; from: string; to: string; departments: Rise[]; people: Rise[]; compared: number; unread: boolean }

const line = (r: Rise) => (
  <><Name>{r.name}</Name>{r.people > 0 ? ` (${st("people: {n}", { n: r.people })})` : ""}
    <p>{r.what === "LATE"
      ? st("Late on {percent}% of days ({times} of {days}), {before}% before", { percent: r.percent, times: r.times, days: r.days, before: r.before })
      : st("Absent without leave on {percent}% of days ({times} of {days}), {before}% before", { percent: r.percent, times: r.times, days: r.days, before: r.before })}</p></>
);

export default function LatenessPatterns() {
  const view = useCheck<View>("/v1/api/attendance/dashboard/lateness-patterns");
  if (!view?.on) return null;
  const found = view.departments.length + view.people.length;
  return (
    <FoldBox name="lateness-patterns" title={st("Rising lateness or absence")} warn={found > 0}
      summary={found === 0 ? st("Nothing rose in the last 4 weeks") : [
        view.departments.length > 0 && st("Departments: {n}", { n: view.departments.length }),
        view.people.length > 0 && st("People: {n}", { n: view.people.length }),
      ].filter(Boolean).join(" · ")}>
      <Group title={st("By department")} items={view.departments.map((r) => ({ key: r.name + r.what, node: line(r) }))} />
      <Group title={st("By person")} items={view.people.map((r) => ({ key: `${r.employeeId}${r.what}`, node: line(r) }))} />
      <p className={`mt-2 ${NOTE}`}>
        {st("{from} to {to} against the 8 weeks before, for the {n} people with days in both. Leave, holidays and weekly days off don't count. Ask before you judge: a new shift, road works or an illness look the same.",
          { from: formatDate(view.from), to: formatDate(view.to), n: view.compared })}
        {view.unread ? ` ${st("The departments couldn't be read just now.")}` : ""}
      </p>
    </FoldBox>
  );
}
