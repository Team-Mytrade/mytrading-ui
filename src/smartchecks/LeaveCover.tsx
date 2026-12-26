import { formatDate } from "../company/format";
import { Box, useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Where leave is decided: whether the team, department, place or job would be short of people, and other dates. Shows nothing while off. */

interface Cover { kind: string; name: string | null; size: number; most: number; days: string[]; who: string[] }
interface View { on: boolean; unread: boolean; groups: Cover[]; waiting: string[]; dates: { from: string; to: string }[] }

const DAYS = 4;

const groupText = (g: Cover): string | null => {
  const name = g.name ?? "";
  switch (g.kind) {
    case "TEAM": return st("The team");
    case "DEPARTMENT": return st("Department {name}", { name });
    case "LOCATION": return st("Work location {name}", { name });
    case "JOB": return st("Everyone with the job {name}", { name });
    default: return null;
  }
};

const range = (d: { from: string; to: string }) => (d.from === d.to ? formatDate(d.from) : `${formatDate(d.from)} – ${formatDate(d.to)}`);

export default function LeaveCover({ id }: { id: number | null }) {
  const view = useCheck<View>(id ? `/v1/api/attendance/leave-approvals/${id}/cover` : null);
  if (!view?.on) return null;
  if (view.unread) return <Box name="leave-cover" tone="note" lines={[st("Who else is away couldn't be read right now.")]} />;
  // A kind this version doesn't know yet is left out
  const groups = view.groups.filter((g) => groupText(g));
  if (!groups.length) return null;
  const short = groups.filter((g) => g.days.length > 0);
  const waiting = view.waiting.length > 0 ? [st("Also asked for leave on these days, not decided yet: {names}.", { names: view.waiting.join(", ") })] : [];

  if (!short.length) {
    const most = groups.map((g) => st("{group}: {most} of {size}", { group: groupText(g) ?? "", most: g.most, size: g.size })).join(" · ");
    return <Box name="leave-cover" tone="fine" title={st("Enough people stay")} lines={[st("Away at most, with this leave: {list}.", { list: most }), ...waiting]} />;
  }
  const lines = short.map((g) => {
    const days = g.days.slice(0, DAYS).map((d) => formatDate(d)).join(", ") + (g.days.length > DAYS ? ` ${st("and {n} more", { n: g.days.length - DAYS })}` : "");
    const vars = { group: groupText(g) ?? "", most: g.most, size: g.size, days, names: g.who.join(", ") };
    return g.who.length > 0 ? st("{group}: {most} of {size} would be away at once, with {names}. Days: {days}.", vars) : st("{group}: {most} of {size} would be away at once. Days: {days}.", vars);
  });
  const dates = view.dates.length > 0 ? [st("Other dates of the same length with enough people: {dates}.", { dates: view.dates.map(range).join(` ${st("or")} `) })] : [];
  return <Box name="leave-cover" tone="warn" title={st("This leave leaves too few people")} lines={[...lines, ...waiting, ...dates]} after={st("By fixed rules, from your own records. The decision is yours.")} />;
}
