// AI usage (administrators): this month's AI uses against the plan's limit, and the calls and tokens of each service. The
// same figures as Company Settings → AI features.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, BarChart3, Boxes, Coins, Gauge, Landmark, Settings, ShoppingBag, ShoppingCart, Sparkles, Table2, Users, Wallet, type LucideIcon } from "lucide-react";
import axios from "axios";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  CHART_AXIS, CHART_GRID_V, CHART_HOVER, CHART_LEGEND, ChartBox, DashboardLayout, EmptyState, KpiCard, Panel, TABLE_CELL, TABLE_HEAD, type Tone, sum, toneIcon,
  useDashboardSources,
} from "./dashboardKit";
import { formatDate, formatNumber } from "../../company/format";
import { isRightToLeft } from "../../i18n/i18n";
import { SERVICE_NAMES, WARN_AT, aiWords as tu, type ServiceTotal } from "../company/aiUsage";

interface AiStatus { enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; resetsOn: string | null }

const SOURCES = {
  status: async () => (await axios.get<AiStatus>("/v1/api/user/company/ai")).data,
  services: async () => (await axios.get<ServiceTotal[]>("/v1/api/user/company/ai/usage/month")).data,
};
const LABELS: Record<keyof typeof SOURCES, string> = { status: "AI uses", services: "tokens by service" };

const LOOKS: Record<string, { icon: LucideIcon; tone: Tone }> = {
  INVOICE: { icon: Landmark, tone: "cyan" }, SALES: { icon: ShoppingCart, tone: "emerald" }, PURCHASE: { icon: ShoppingBag, tone: "indigo" },
  CRM: { icon: Users, tone: "purple" }, PAYROLL: { icon: Wallet, tone: "orange" }, COMMON: { icon: Boxes, tone: "teal" },
};
const OTHER = { icon: Sparkles, tone: "blue" as Tone };

// Two colours that stay apart for colour-blind readers, on the light and the dark card
const INPUT_COLOR = "#0097a7";
const OUTPUT_COLOR = "#d97706";
const END = "text-end tabular-nums";
const whole = (n: number) => formatNumber(n, 0);

export default function AiUsageDashboard() {
  const { loading, data, failed } = useDashboardSources(SOURCES, LABELS);
  const status = data.status as AiStatus | undefined;
  const services = data.services as ServiceTotal[] | undefined;
  const rtl = isRightToLeft();

  const rows = useMemo(() => (services ?? [])
    .map((r) => ({ ...r, name: tu(SERVICE_NAMES[r.service] ?? "Other"), total: r.inputTokens + r.outputTokens }))
    .sort((a, b) => b.total - a.total), [services]);

  const uses = sum(rows, (r) => r.uses), fails = sum(rows, (r) => r.failed);
  const input = sum(rows, (r) => r.inputTokens), output = sum(rows, (r) => r.outputTokens), tokens = input + output;
  const share = (part: number, all: number) => (all ? Math.round((part * 100) / all) : 0);

  const used = status?.usedThisMonth ?? 0, limit = status?.monthlyLimit ?? null;
  // Rounded down, so 100% only when none are left
  const percent = limit ? Math.min(100, Math.floor((used * 100) / limit)) : 0;
  const limitText = limit === null ? tu("No limit") : tu("of {limit} ({percent}%)", { limit: whole(limit), percent });
  const resets = limit !== null && status?.resetsOn ? ` · ${tu("Resets on {date}", { date: formatDate(status.resetsOn) })}` : "";

  const settingsLink = (
    <Link to="/company-settings" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
      <Settings className="h-3.5 w-3.5" aria-hidden /> {tu("AI settings")}
    </Link>
  );
  const nothing = <EmptyState loading={loading}>{tu(services ? "No AI uses yet this month." : "Could not load the tokens by service.")}</EmptyState>;

  return (
    <DashboardLayout
      failed={failed}
      panelClass="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
      links={status && !status.enabled ? (
        <p className="flex-none rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {tu("AI features are off for your company.")} <Link to="/company-settings" className="font-semibold underline">{tu("Open Company Settings")}</Link>
        </p>
      ) : undefined}
      kpis={
        <>
          <KpiCard label={tu("AI uses this month")} value={status ? whole(used) : "—"} hint={status ? limitText + resets : undefined} icon={Sparkles}
            tone={limit !== null && percent >= 100 ? "red" : percent >= WARN_AT ? "amber" : "purple"} loading={loading} to="#ai-by-service" />
          <KpiCard label={tu("Tokens this month")} value={services ? whole(tokens) : "—"}
            hint={services ? tu("{input} in · {output} out", { input: whole(input), output: whole(output) }) : undefined} icon={Coins} tone="cyan" loading={loading} to="#ai-by-service" />
          <KpiCard label={tu("Average tokens per use")} value={services && uses ? whole(Math.round(tokens / uses)) : "—"}
            hint={tu("Input and output together")} icon={Gauge} tone="emerald" loading={loading} to="#ai-by-service" />
          <KpiCard label={tu("Failed calls")} value={services ? whole(fails) : "—"}
            hint={services ? tu("{percent}% of all calls", { percent: share(fails, uses + fails) }) : undefined} icon={AlertTriangle} tone={fails ? "red" : "teal"} loading={loading} to="#ai-by-service" />
        </>
      }
    >
      <Panel title={tu("Tokens by service")} subtitle={tu("Where this month's tokens went")} icon={BarChart3}>
        {rows.length === 0 ? nothing : (
          // Left to right inside: the page's right-to-left would turn the labels' anchors over; the axes are mirrored instead
          <div dir="ltr" className="h-full"><ChartBox><ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={rtl ? { left: 64, right: 0 } : { left: 0, right: 64 }}>
              <CartesianGrid {...CHART_GRID_V} />
              <XAxis type="number" {...CHART_AXIS} reversed={rtl} tickFormatter={(v) => whole(Number(v))} tickCount={4} />
              <YAxis type="category" dataKey="name" {...CHART_AXIS} width={rtl ? 124 : 104} orientation={rtl ? "right" : "left"} />
              <Tooltip {...CHART_HOVER} formatter={(value, name) => [whole(Number(value)), name]} />
              <Legend {...CHART_LEGEND} />
              <Bar dataKey="inputTokens" name={tu("Input tokens")} stackId="tokens" fill={INPUT_COLOR} maxBarSize={24} />
              <Bar dataKey="outputTokens" name={tu("Output tokens")} stackId="tokens" fill={OUTPUT_COLOR} radius={[0, 4, 4, 0]} maxBarSize={24}>
                <LabelList dataKey="total" position="right" formatter={(v) => whole(Number(v))} className="fill-slate-600 dark:fill-[#d4d4d4]" fontSize={11} />
              </Bar>
            </BarChart>
          </ResponsiveContainer></ChartBox></div>
        )}
      </Panel>

      <Panel id="ai-by-service" title={tu("Details by service")} subtitle={tu("Uses, failed calls and tokens this month")} icon={Table2} bodyClass="overflow-x-auto" action={settingsLink}>
        {rows.length === 0 ? nothing : (
          <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-800">
            <thead>
              <tr>
                <th scope="col" className={`${TABLE_HEAD} !text-start`}>{tu("Service")}</th>
                {["Uses", "Failed", "Input", "Output"].map((h) => <th key={h} scope="col" className={`${TABLE_HEAD} !text-end`}>{tu(h)}</th>)}
                <th scope="col" className={`${TABLE_HEAD} !text-start`}>{tu("Share")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rows.map((r) => {
                const { icon: Icon, tone } = LOOKS[r.service] ?? OTHER;
                const part = share(r.total, tokens);
                return (
                  <tr key={r.service} className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40">
                    <th scope="row" className={`${TABLE_CELL} text-start`}>
                      <span className="inline-flex items-center gap-2.5 font-medium text-slate-900 dark:text-white">
                        <span className={`grid h-7 w-7 flex-none place-items-center rounded-lg ${toneIcon(tone)}`}><Icon className="h-4 w-4" aria-hidden /></span>
                        {r.name}
                      </span>
                    </th>
                    <td className={`${TABLE_CELL} ${END}`}>{whole(r.uses)}</td>
                    <td className={`${TABLE_CELL} ${END} ${r.failed ? "!text-rose-700 font-semibold dark:!text-rose-300" : ""}`}>{whole(r.failed)}</td>
                    <td className={`${TABLE_CELL} ${END}`}>{whole(r.inputTokens)}</td>
                    <td className={`${TABLE_CELL} ${END}`}>{whole(r.outputTokens)}</td>
                    <td className={TABLE_CELL}>
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 dark:bg-[#3a3a3a]" aria-hidden>
                          <span className="block h-full rounded-full bg-[#0097a7]" style={{ width: `${part}%` }} />
                        </span>
                        <span className="text-xs tabular-nums">{r.total > 0 && part === 0 ? "<1" : part}%</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-semibold dark:bg-[#2f2f2f]">
                <th scope="row" className={`${TABLE_CELL} text-start !text-slate-900 dark:!text-white`}>{tu("Total")}</th>
                {[uses, fails, input, output].map((n, i) => <td key={i} className={`${TABLE_CELL} ${END} !text-slate-900 dark:!text-white`}>{whole(n)}</td>)}
                <td className={TABLE_CELL} />
              </tr>
            </tfoot>
          </table>
        )}
        <p className="px-4 py-2 text-[11px] text-slate-500 dark:text-[#a3a3a3]">
          {tu("The limit counts uses, not tokens. Failed calls don't count, and their tokens may be missing here.")}
        </p>
      </Panel>
    </DashboardLayout>
  );
}
