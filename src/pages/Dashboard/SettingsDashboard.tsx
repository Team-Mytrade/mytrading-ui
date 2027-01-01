// Settings at a glance (company administrators): users, roles, how much MyTrade is used, what is stuck and what changed
// last. Every figure is the one on its own Settings page.
import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";
import { Activity, AlertTriangle, Building, CheckCircle2, Gauge, GitBranch, HeartPulse, History, ShieldCheck, UserPlus, Users } from "lucide-react";
import axios from "axios";
import { canAccessPath } from "../../access/access";
import { type ManagedUser, type RoleAccess, userAdminApi } from "../../access/accessApi";
import { actionLabel, type AuditPage, auditApi, moduleLabel } from "../../audit/auditApi";
import { formatAmountsInText, formatDateTime } from "../../company/format";
import { branchesApi } from "../../company/branchesApi";
import { AuthContext } from "../../context/AuthContext";
import { t } from "../../i18n/i18n";
import { type CompanyHealth, monitoringApi, waitedFor } from "../../monitoring/monitoringApi";
import { moduleName } from "../company/adoptionShared";
import { DashboardLayout, type DashboardTile, EmptyState, formatNumber, KpiCard, ModuleTiles, Panel, type Tone, useDashboardSources } from "./dashboardKit";
import { cardPath } from "./cardViews";

interface Adoption {
  score: number | null;
  people: number;
  activePeople: number;
  modules: { module: string; measured: boolean; score: number | null }[];
}

const SOURCES = {
  users: () => userAdminApi.users(),
  roles: () => userAdminApi.roles(),
  adoption: async () => (await axios.get<Adoption>("/v1/api/user/adoption", { params: { weeks: 4 } })).data,
  health: () => monitoringApi.company(),
  audit: () => auditApi.search({ page: 0, size: 12 }),
  branches: () => branchesApi.list(),
};
const LABELS: Record<keyof typeof SOURCES, string> = {
  users: "users", roles: "roles", adoption: "adoption", health: "system health", audit: "audit log", branches: "branches",
};

const ROW = "flex items-center justify-between gap-3 py-2 text-sm";
const LIST = "divide-y divide-gray-100 dark:divide-gray-800";
const OPEN = "text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300";

/** Name, bar and figure on one line. */
function BarRow({ name, percent, value, bar = "bg-[#0097a7]" }: { name: string; percent: number; value: string; bar?: string }) {
  return (
    <li className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3rem] items-center gap-3 py-1.5 text-xs text-slate-600 dark:text-gray-300">
      <span className="truncate" title={name}>{name}</span>
      <span className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-[#3a3a3a]" aria-hidden="true">
        <span className={`block h-full rounded-full ${bar}`} style={{ width: `${percent}%` }} />
      </span>
      <span className="text-end font-bold tabular-nums text-slate-900 dark:text-white">{value}</span>
    </li>
  );
}

export default function SettingsDashboard() {
  const { access } = useContext(AuthContext);
  const { loading, data, failed } = useDashboardSources(SOURCES, LABELS);
  const users = data.users as ManagedUser[] | undefined;
  const roles = data.roles as RoleAccess[] | undefined;
  const adoption = data.adoption as Adoption | undefined;
  const health = data.health as CompanyHealth | undefined;
  const audit = data.audit as AuditPage | undefined;

  const active = (users ?? []).filter((u) => u.active);
  const invited = active.filter((u) => u.invitePending).length;
  const stuck = (health?.waiting ?? []).filter((w) => w.problem);
  const problems = stuck.length + (health?.alerts.length ?? 0);

  const byRole = useMemo(() => {
    const counts = new Map<number, { name: string; count: number }>();
    (users ?? []).filter((u) => u.active).forEach((u) => u.roles.forEach((r) => {
      const row = counts.get(r.id) ?? { name: r.roleName, count: 0 };
      row.count += 1;
      counts.set(r.id, row);
    }));
    return [...counts.entries()].map(([id, row]) => ({ id, ...row })).sort((a, b) => b.count - a.count);
  }, [users]);
  const most = Math.max(1, ...byRole.map((r) => r.count));
  const modules = (adoption?.modules ?? []).filter((m) => m.measured && m.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const tiles: DashboardTile[] = ([
    { name: "Users", route: "/role_config", icon: UserPlus, tone: "blue", count: users ? users.length : null },
    { name: "Roles & Permissions", route: "/rolesPermissions", icon: ShieldCheck, tone: "purple", count: roles ? roles.length : null },
    { name: "Company Settings", route: "/company-settings", icon: Building, tone: "teal" },
    { name: "Branches", route: "/branches", icon: GitBranch, tone: "amber", count: Array.isArray(data.branches) ? data.branches.length : null },
    { name: "Audit Log", route: "/audit-log", icon: History, tone: "indigo", count: audit ? audit.total : null },
    { name: "System health", route: "/system-health", icon: HeartPulse, tone: "emerald" },
    { name: "Adoption", route: "/adoption", icon: Gauge, tone: "orange" },
  ] satisfies DashboardTile[]).filter((tile) => canAccessPath(access, tile.route));

  const score = adoption?.score ?? null;
  const scoreTone: Tone = score === null ? "cyan" : score >= 70 ? "emerald" : score >= 40 ? "amber" : "red";
  const checked = !!health?.available;

  return (
    <DashboardLayout
      failed={failed}
      links={<ModuleTiles tiles={tiles} loading={loading} />}
      kpis={
        <>
          <KpiCard label="Active users" value={users ? formatNumber(active.length) : "—"} icon={Users} tone="cyan" loading={loading} to={cardPath("users-active")}
            hint={users ? t("{count} have not accepted the invite", { count: formatNumber(invited) }) : undefined} />
          <KpiCard label="Roles" value={roles ? formatNumber(roles.length) : "—"} icon={ShieldCheck} tone="cyan" loading={loading} to="/rolesPermissions"
            hint={roles ? t("{count} made by your company", { count: formatNumber(roles.filter((r) => !r.systemRole).length) }) : undefined} />
          <KpiCard label="Adoption score" value={score === null ? "—" : `${Math.round(score)}%`} icon={Gauge} tone={scoreTone} loading={loading} to="/adoption"
            hint={adoption ? t("{active} of {people} people active, last 4 weeks", { active: formatNumber(adoption.activePeople), people: formatNumber(adoption.people) }) : undefined} />
          <KpiCard label="Needs a look" value={checked ? formatNumber(problems) : "—"} icon={HeartPulse} tone={!checked ? "cyan" : problems ? "red" : "emerald"} loading={loading} to="/system-health"
            hint={!checked ? undefined : problems ? "Stuck items and alerts" : "Nothing is stuck."} />
        </>
      }
    >
      <Panel title="Needs a look" subtitle="Stuck items and alerts" icon={AlertTriangle} bodyClass="px-4 py-1"
        action={<Link to="/system-health" className={OPEN}>{t("System health")}</Link>}>
        {!checked || problems === 0 ? (
          <EmptyState loading={loading} height={160}>{checked ? t("Nothing is stuck.") : t("System health is not available.")}</EmptyState>
        ) : (
          <ul className={LIST}>
            {health!.alerts.map((a, i) => (
              <li key={`${a.name}-${i}`} className={ROW}>
                <span className="min-w-0 truncate text-slate-800 dark:text-gray-100">{a.summary || a.name}</span>
                <span className="flex-none rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-400/15 dark:text-rose-300">{t("Alert")}</span>
              </li>
            ))}
            {stuck.map((w) => (
              <li key={w.what} className={ROW}>
                <span className="min-w-0 truncate text-slate-800 dark:text-gray-100">
                  {t(w.label)}
                  {w.oldestSeconds != null && <span className="ms-1.5 text-xs text-slate-500 dark:text-gray-400">{t("oldest")} {waitedFor(w.oldestSeconds)}</span>}
                </span>
                <span className="flex-none rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-rose-700 dark:bg-rose-400/15 dark:text-rose-300">{formatNumber(w.count)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Latest changes" subtitle="From the audit log" icon={Activity} bodyClass="px-4 py-1"
        action={<Link to="/audit-log" className={OPEN}>{t("Audit Log")}</Link>}>
        {!audit?.items.length ? (
          <EmptyState loading={loading} height={160}>{audit ? t("Nothing recorded yet.") : t("The audit log is not available.")}</EmptyState>
        ) : (
          <ul className={LIST}>
            {audit.items.map((row) => (
              <li key={row.id} className="py-2">
                <p className="truncate text-sm text-slate-800 dark:text-gray-100">{row.summary ? formatAmountsInText(row.summary) : t(actionLabel(row.action))}</p>
                <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                  {/* The log keeps UTC */}
                  {formatDateTime(`${row.occurredAt}Z`)} · {row.fullName || row.username || t("System")} · {t(moduleLabel(row.module))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Users by role" subtitle="Active users; one person can have several roles" icon={Users}>
        {byRole.length === 0 ? (
          <EmptyState loading={loading} height={160}>{users ? t("No active users yet.") : t("Users are not available.")}</EmptyState>
        ) : (
          <ul>{byRole.map((r) => <BarRow key={r.id} name={r.name} percent={(r.count / most) * 100} value={formatNumber(r.count)} />)}</ul>
        )}
      </Panel>

      <Panel title="Use by module" subtitle="Adoption score, last 4 weeks" icon={CheckCircle2}
        action={<Link to="/adoption" className={OPEN}>{t("Adoption")}</Link>}>
        {modules.length === 0 ? (
          <EmptyState loading={loading} height={160}>{adoption ? t("No use recorded yet.") : t("Adoption figures are not available.")}</EmptyState>
        ) : (
          <ul>
            {modules.map((m) => {
              const s = Math.round(m.score ?? 0);
              return <BarRow key={m.module} name={moduleName(m.module)} percent={Math.min(100, s)} value={`${s}%`}
                bar={s >= 70 ? "bg-emerald-500" : s >= 40 ? "bg-amber-500" : "bg-rose-500"} />;
            })}
          </ul>
        )}
      </Panel>
    </DashboardLayout>
  );
}
