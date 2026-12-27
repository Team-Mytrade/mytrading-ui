import { Bar, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney, formatMonth, monthNames } from "../company/format";
import { useTheme } from "../context/ThemeContext";
import type { CurveMonth } from "./ProjectCashCurve";
import { st } from "./smartCheckWords";

/** A project's money in (up) and out (down) by month, and its running balance; what is expected is lighter and dashed. */

const COLORS = {
  light: { in: "#0891b2", out: "#c2410c", line: "#334155", low: "#e11d48", grid: "#e2e8f0", axis: "#64748b", surface: "#ffffff" },
  dark: { in: "#0891b2", out: "#e0763a", line: "#d1d5db", low: "#f43f5e", grid: "#2a2a2a", axis: "#9ca3af", surface: "#1c1c1c" },
};
const AHEAD = 0.45;

interface Point extends CurveMonth { label: string; down: number; downAhead: number; past?: number; next?: number }

const Row = ({ label, value, currency }: { label: string; value: number; currency: string }) => (
  <p className="flex justify-between gap-4 text-slate-600 dark:text-gray-300"><span>{label}</span><bdi dir="ltr" className="tabular-nums">{formatMoney(value, currency)}</bdi></p>
);

const Tip = ({ active, payload, currency }: { active?: boolean; payload?: readonly { payload?: Point }[]; currency: string }) => {
  const m = payload?.[0]?.payload;
  if (!active || !m) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-gray-700 dark:bg-[#222222]">
      <p className="font-semibold text-slate-800 dark:text-white">{formatMonth(m.month)}</p>
      {m.in !== 0 && <Row label={st("Money in")} value={m.in} currency={currency} />}
      {m.inAhead !== 0 && <Row label={st("Money in, expected")} value={m.inAhead} currency={currency} />}
      {m.out !== 0 && <Row label={st("Money out")} value={m.out} currency={currency} />}
      {m.outAhead !== 0 && <Row label={st("Money out, expected")} value={m.outAhead} currency={currency} />}
      <p className="mt-0.5 flex justify-between gap-4 font-semibold text-slate-800 dark:text-white"><span>{st("Balance at the end")}</span><bdi dir="ltr" className="tabular-nums">{formatMoney(m.balance, currency)}</bdi></p>
    </div>
  );
};

export default function ProjectCashCurveChart({ months, today, currency, lowest, lowestMonth }: {
  months: CurveMonth[]; today: string; currency: string; lowest: number; lowestMonth: string | null;
}) {
  const { theme } = useTheme();
  const c = theme === "dark" ? COLORS.dark : COLORS.light;
  const now = today.slice(0, 7);
  const names = monthNames("short");
  const points: Point[] = months.map((m, i) => ({
    ...m,
    label: `${names[Number(m.month.slice(5)) - 1]} ${m.month.slice(2, 4)}`,
    down: -m.out, downAhead: -m.outAhead,
    // The dashed part starts where the solid one ends
    past: m.month < now ? m.balance : undefined,
    next: m.month >= now || (months[i + 1] && months[i + 1].month >= now) ? m.balance : undefined,
  }));
  const low = lowest < 0 && lowestMonth ? points.find((p) => p.month === lowestMonth) : undefined;
  const swatch = (color: string) => <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} aria-hidden="true" />;
  return (
    <div className="mt-3">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-gray-300" aria-label={st("Legend")}>
        <li className="flex items-center gap-1.5">{swatch(c.in)}{st("Money in")}</li>
        <li className="flex items-center gap-1.5">{swatch(c.out)}{st("Money out")}</li>
        <li className="flex items-center gap-1.5"><svg width="18" height="6" aria-hidden="true"><line x1="0" y1="3" x2="18" y2="3" stroke={c.line} strokeWidth="2" /></svg>{st("Balance so far")}</li>
        {low && <li className="flex items-center gap-1.5"><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill={c.low} /></svg>{st("Lowest point")}</li>}
        <li className="text-slate-500 dark:text-gray-400">{st("Lighter and dashed: expected")}</li>
      </ul>
      {/* The figures are in the table below it */}
      <div className="mt-2 overflow-x-auto" dir="ltr">
        <div className="h-64" style={{ minWidth: points.length * 26 + 90 }} role="img" aria-label={st("Money in, money out and the balance by month")}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} stackOffset="sign" margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={c.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: c.axis }} tickLine={false} axisLine={{ stroke: c.grid }} interval="preserveStartEnd" minTickGap={12} />
              <YAxis tick={{ fontSize: 11, fill: c.axis }} tickLine={false} axisLine={false} width={78} tickFormatter={(v: number) => formatMoney(v, { currency, compact: true })} />
              <Tooltip content={(props) => <Tip active={props.active} payload={props.payload as readonly { payload?: Point }[]} currency={currency} />} cursor={{ fill: c.axis, fillOpacity: 0.08 }} />
              <Bar dataKey="in" stackId="m" fill={c.in} maxBarSize={20} stroke={c.surface} strokeWidth={1} isAnimationActive={false} />
              <Bar dataKey="inAhead" stackId="m" fill={c.in} fillOpacity={AHEAD} maxBarSize={20} stroke={c.surface} strokeWidth={1} isAnimationActive={false} />
              <Bar dataKey="down" stackId="m" fill={c.out} maxBarSize={20} stroke={c.surface} strokeWidth={1} isAnimationActive={false} />
              <Bar dataKey="downAhead" stackId="m" fill={c.out} fillOpacity={AHEAD} maxBarSize={20} stroke={c.surface} strokeWidth={1} isAnimationActive={false} />
              <ReferenceLine y={0} stroke={c.axis} strokeOpacity={0.6} />
              <Line type="linear" dataKey="past" stroke={c.line} strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="linear" dataKey="next" stroke={c.line} strokeWidth={2} strokeDasharray="5 3" dot={points.length === 1 ? { r: 4, fill: c.line } : false} isAnimationActive={false}
                activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2 }} />
              {low && <ReferenceDot x={low.label} y={low.balance} r={5} fill={c.low} stroke={c.surface} strokeWidth={2} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
