import React from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "../../../context/ThemeContext";
import { formatMoney } from "../../../company/format";
import { TrendPoint, niceTicks } from "../../Invoice/trendFigures";
import { t } from "../../../i18n/i18n";

// The gross profit's colour in the Profit trend too (checked for colour-blind readers on both surfaces)
const COLOR = "#c66a05";
const CHROME = {
  light: { grid: "#dbe5cf", axis: "#64748b" },
  dark: { grid: "#2a2a2a", axis: "#9ca3af" },
};

/** A bar of gross margin per day, week or month; one not over yet, or cut by the dates, is paler. Below zero it hangs down. */
const MarginBars: React.FC<{ title: string; points: TrendPoint[] }> = ({ title, points }) => {
  const { theme } = useTheme();
  const chrome = theme === "dark" ? CHROME.dark : CHROME.light;
  const ticks = niceTicks(points.map((p) => p.gross));
  const narrow = window.innerWidth < 640;
  const BarTooltip = ({ active, payload }: { active?: boolean; payload?: readonly { payload?: TrendPoint }[] }) => {
    const p = payload?.[0]?.payload;
    if (!active || !p) return null;
    const row = (label: string, text: string, strong?: boolean) => (
      <p className="flex items-center justify-between gap-4 text-slate-700 dark:text-gray-200">
        <span className="flex items-center gap-1.5">{strong && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR }} />}{t(label)}</span>
        <bdi dir="ltr" className="font-medium">{text}</bdi>
      </p>
    );
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-gray-700 dark:bg-[#222222]">
        <p className="mb-1 font-semibold text-slate-800 dark:text-white">{p.name}</p>
        {row("Gross margin", formatMoney(p.gross), true)}
        {row("Net sales", formatMoney(p.revenue))}
        {row("Gross margin %", p.grossPercent === null ? "—" : `${p.grossPercent.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`)}
      </div>
    );
  };
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-[#191919]">
      <h2 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{t(title)}</h2>
      {/* Figures of the chart are in the table below it */}
      <div className="mt-3 h-64" dir="ltr" role="img" aria-label={t(title)}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap={points.length > 31 ? 1 : 2}>
            <CartesianGrid stroke={chrome.grid} vertical={false} />
            <XAxis dataKey="axis" tick={{ fontSize: 11, fill: chrome.axis }} tickLine={false} axisLine={{ stroke: chrome.grid }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tick={{ fontSize: 11, fill: chrome.axis }} tickLine={false} axisLine={false} width={narrow ? 64 : 82} tickFormatter={(v: number) => formatMoney(v, { compact: true })}
              ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} interval={0} />
            <Tooltip content={(props) => <BarTooltip active={props.active} payload={props.payload as readonly { payload?: TrendPoint }[]} />} cursor={{ fill: chrome.axis, fillOpacity: 0.1 }} />
            <ReferenceLine y={0} stroke={chrome.axis} strokeOpacity={0.5} />
            <Bar dataKey="gross" name={t("Gross margin")} maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {points.map((p) => <Cell key={p.dates} fill={COLOR} fillOpacity={p.part ? 0.55 : 1} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {points.some((p) => p.part) && <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{t("Paler bars are not whole: so far, or cut by the dates.")}</p>}
    </section>
  );
};

export default MarginBars;
