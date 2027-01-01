import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Activity, Building2, CheckCircle2, CreditCard, Database, LogIn, Mail, PauseCircle, Pencil, Power, PowerOff, Trash2, X } from "lucide-react";
import TenantPlanDialog from "./TenantPlanDialog";
import MenuPagePicker from "./MenuPagePicker";
import NewTenantWizard from "./NewTenantWizard";
import DatabaseBadge from "./DatabaseBadge";
import MoveCompanyDialog from "./MoveCompanyDialog";
import { CompanyDatabase, companyDatabasesApi, isMoving } from "../../platform/companyDatabasesApi";
import { CompanyPlan, EmployeeUsage, Plan, SUBSCRIPTION_TONE, plansApi, subscriptionText } from "../../platform/plansApi";
import TenantClosureDialog, { TenantClosure, closing, closureApi } from "./TenantClosureDialog";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { AppModule, MODULE_LABELS, getSelectedTenant, setSelectedTenant } from "../../access/access";
import { TenantAccess, TenantAdmin, TenantStatus, announceTenantsChanged, platformApi, tenantStatusOf } from "../../access/accessApi";
import {
  CARD, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON, STATS_ROW,
} from "../Payroll/hrmsUi";
import { formatDate } from "../../company/format";
import { grafanaLink, monitoringApi } from "../../monitoring/monitoringApi";

import { t as tr } from "../../i18n/i18n";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";


const message = (e: unknown, fallback: string) => (e as Error)?.message || fallback;

const STATUS: Record<TenantStatus, { label: string; chip: string; effect: string }> = {
  ACTIVE: {
    label: "Active", chip: "bg-emerald-50 text-emerald-700",
    effect: "Its users can sign in and work as usual.",
  },
  SUSPENDED: {
    label: "Suspended", chip: "bg-amber-50 text-amber-700",
    effect: "Its users can't sign in, and open sessions end within 15 minutes. Use it for a temporary stop such as an unpaid subscription; nothing is deleted.",
  },
  INACTIVE: {
    label: "Inactive", chip: "bg-slate-100 text-slate-500",
    effect: "The account is closed: its users can't sign in, and open sessions end within 15 minutes. Its data is kept and it can be made active again.",
  },
};

const changedOn = (value?: string | null) =>
  value ? formatDate(value) : "";

/**
 * Super Admin: the companies on the platform. Create one (its first Tenant Administrator is invited by
 * email), rename it, choose its modules, suspend or close it, resend the admin's invite, or work inside it.
 */
export default function TenantsPage() {
  const navigate = useNavigate();
  const [listError, setListError] = useState<unknown>(null);
  const [tenants, setTenants] = useState<TenantAccess[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<TenantAccess | null>(null);
  const [editName, setEditName] = useState("");
  const [editSubdomain, setEditSubdomain] = useState("");
  const [editModules, setEditModules] = useState<AppModule[]>([]);
  const [editHidden, setEditHidden] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusFor, setStatusFor] = useState<TenantAccess | null>(null);
  const [nextStatus, setNextStatus] = useState<TenantStatus>("ACTIVE");
  const [reason, setReason] = useState("");
  const [closures, setClosures] = useState<Record<string, TenantClosure>>({});
  const [closureFor, setClosureFor] = useState<TenantAccess | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [companyPlans, setCompanyPlans] = useState<Record<string, CompanyPlan>>({});
  // Active employees against the plan, as counted in the last hour
  const [employeeUsage, setEmployeeUsage] = useState<Record<string, EmployeeUsage>>({});
  // Companies with a database of their own (OPS-4); every other company is in the shared database
  const [databases, setDatabases] = useState<Record<string, CompanyDatabase>>({});
  const [moveFor, setMoveFor] = useState<TenantAccess | null>(null);
  // Whether company databases can be on another server (data residency)
  const [otherServers, setOtherServers] = useState(false);
  useEffect(() => {
    companyDatabasesApi.servers().then((list) => setOtherServers(list.some((s) => s.name))).catch(() => setOtherServers(false));
  }, []);
  // While a company is being moved, follow it (every 3 seconds) until it is in its own database or the move stopped
  const moving = Object.values(databases).some(isMoving);
  useEffect(() => {
    if (!moving) return;
    const timer = window.setTimeout(() => {
      companyDatabasesApi.all().then((list) => {
        const next = Object.fromEntries(list.map((d) => [d.tenantId, d]));
        Object.values(next).forEach((d) => {
          if (!isMoving(databases[d.tenantId]) || isMoving(d)) return;
          if (d.status === "READY" && !d.error) ToasterService.success(`${d.tenantName ?? d.tenantId}: ${tr("moved to its own database.")}`);
          else ToasterService.error(`${d.tenantName ?? d.tenantId}: ${d.error ?? ""}`);
        });
        setDatabases(next);
      }).catch(() => undefined);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [moving, databases]);
  const retryDatabase = async (tenantId: string) => {
    try {
      const db = await companyDatabasesApi.retry(tenantId);
      setDatabases((all) => ({ ...all, [tenantId]: db }));
      if (db.status === "READY") ToasterService.success(tr("The company's database is ready."));
    } catch {
      // the toast says why
    }
  };
  const [planFor, setPlanFor] = useState<TenantAccess | null>(null);
  // Where Grafana is, for each company's Health link (null: not set up, the link is left out)
  const [grafanaUrl, setGrafanaUrl] = useState<string | null>(null);
  useEffect(() => {
    monitoringApi.grafanaUrl().then(setGrafanaUrl).catch(() => setGrafanaUrl(null));
  }, []);
  const selected = getSelectedTenant();

  const load = useCallback(async () => {
    setListError(null);
    setLoading(true);
    try {
      setTenants(await platformApi.tenants());
      closureApi.all().then((list) => setClosures(Object.fromEntries(list.map((c) => [c.tenantId, c])))).catch(() => undefined);
      plansApi.list().then(setPlans).catch(() => undefined);
      plansApi.companies().then((list) => setCompanyPlans(Object.fromEntries(list.map((p) => [p.tenantId, p])))).catch(() => undefined);
      plansApi.employeeUsage().then((list) => setEmployeeUsage(Object.fromEntries(list.map((u) => [u.tenantId, u])))).catch(() => undefined);
      companyDatabasesApi.all().then((list) => setDatabases(Object.fromEntries(list.map((d) => [d.tenantId, d])))).catch(() => undefined);
    } catch (e) {
      setListError(e);
      ToasterService.error(message(e, "Could not load tenants."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The list tools' Refresh button reloads the companies (a tenant created elsewhere shows up)
  useEffect(() => {
    window.addEventListener("reusable-table:refresh", load);
    return () => window.removeEventListener("reusable-table:refresh", load);
  }, [load]);

  const stats = useMemo(() => ({
    total: tenants.length,
    active: tenants.filter((t) => tenantStatusOf(t) === "ACTIVE").length,
    suspended: tenants.filter((t) => tenantStatusOf(t) === "SUSPENDED").length,
    inactive: tenants.filter((t) => tenantStatusOf(t) === "INACTIVE").length,
  }), [tenants]);

  const openEdit = (t: TenantAccess) => {
    setEditing(t);
    setEditName(t.tenantName);
    setEditSubdomain(t.subdomain ?? "");
    setEditModules(t.modules.filter((m) => m !== "USERS"));
    setEditHidden(t.hiddenPages ?? []);
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editName.trim()) {
      ToasterService.error("Enter the company name.");
      return;
    }
    setSaving(true);
    try {
      if (editName.trim() !== editing.tenantName) await platformApi.rename(editing.tenantId, editName.trim());
      if (editSubdomain.trim().toLowerCase() !== (editing.subdomain ?? "")) await platformApi.setSubdomain(editing.tenantId, editSubdomain.trim());
      const before = [...editing.modules].filter((m) => m !== "USERS").sort().join(",");
      if ([...editModules].sort().join(",") !== before) await platformApi.setModules(editing.tenantId, editModules);
      if ([...editHidden].sort().join(",") !== [...(editing.hiddenPages ?? [])].sort().join(",")) {
        await platformApi.setHiddenPages(editing.tenantId, editHidden);
      }
      ToasterService.success(`${editName.trim()} saved.`);
      setEditing(null);
      load();
      announceTenantsChanged();
    } catch (e) {
      ToasterService.error(message(e, "Could not save the tenant."));
    } finally {
      setSaving(false);
    }
  };

  const openStatus = (t: TenantAccess) => {
    setStatusFor(t);
    // Offer the likely next step: suspend an active company, reactivate a stopped one
    setNextStatus(tenantStatusOf(t) === "ACTIVE" ? "SUSPENDED" : "ACTIVE");
    setReason("");
  };

  const saveStatus = async () => {
    if (!statusFor) return;
    if (nextStatus !== "ACTIVE" && !reason.trim()) {
      ToasterService.error(`Give the reason for ${nextStatus === "SUSPENDED" ? "suspending" : "deactivating"} ${statusFor.tenantName}.`);
      return;
    }
    setSaving(true);
    try {
      await platformApi.setStatus(statusFor.tenantId, nextStatus, reason.trim());
      ToasterService.success(`${statusFor.tenantName} is now ${STATUS[nextStatus].label.toLowerCase()}.`);
      setStatusFor(null);
      load();
      announceTenantsChanged();
    } catch (e) {
      ToasterService.error(message(e, "Could not change the status."));
    } finally {
      setSaving(false);
    }
  };

  const inviteAdmin = async (t: TenantAccess, admin: TenantAdmin) => {
    try {
      const { inviteSent } = await platformApi.inviteAdmin(t.tenantId, admin.userId);
      if (inviteSent) ToasterService.success(`A set-password link was emailed to ${admin.email}.`);
      else ToasterService.error("The email could not be sent. Check the mail settings of the user service.");
    } catch (e) {
      ToasterService.error(message(e, "Could not send the invite."));
    }
  };

  const workIn = (tenantId: string | null) => {
    setSelectedTenant(tenantId);
    ToasterService.success(tenantId ? `Now working in ${tenants.find((t) => t.tenantId === tenantId)?.tenantName ?? tenantId}` : "Now working across all tenants");
    navigate("/");
  };

  const columns: ColumnDef<TenantAccess & { id: string }>[] = [
    {
      key: "tenantName", label: "Company", sortable: true,
      render: (t) => (
        <div>
          <span className="block text-xs font-semibold text-slate-900 dark:text-white">
            {t.tenantName}
            {selected === t.tenantId && <span className="ml-2 rounded bg-cyan-50 px-1.5 text-[10px] font-semibold text-cyan-700">{tr("working here")}</span>}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-gray-400">{t.tenantId}</span>
          {t.subdomain && <span className="block text-[11px] font-medium text-cyan-700 dark:text-cyan-300">{t.subdomain}.</span>}
        </div>
      ),
    },
    {
      key: "modules", label: "Modules",
      render: (t) => (
        <div className="flex max-w-xs flex-wrap gap-1">
          {t.modules.map((m) => (
            <span key={m} className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-transparent dark:bg-cyan-950/40 dark:text-cyan-300">
              {MODULE_LABELS[m] ?? m}
            </span>
          ))}
          {(t.hiddenPages?.length ?? 0) > 0 && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700" title={t.hiddenPages!.join(", ")}>
              {t.hiddenPages!.length} {tr("sub menus off")}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "plan", label: "Plan", sortable: true, sortValueGetter: (t) => companyPlans[t.tenantId]?.planName ?? "",
      render: (t) => {
        const plan = companyPlans[t.tenantId];
        const staff = employeeUsage[t.tenantId];
        return plan ? (
          <div>
            <span className="block text-xs font-semibold text-slate-800 dark:text-gray-100">{plan.planName}</span>
            {plan.subscription && (
              <span className={`mb-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${SUBSCRIPTION_TONE[plan.subscription.state]}`}>
                {tr(subscriptionText(plan.subscription, (d) => formatDate(d)))}
              </span>
            )}
            {staff && staff.maxEmployees != null && (
              <span className={`block text-[11px] ${staff.state === "OVER" ? "font-semibold text-red-600" : staff.state === "NEAR" ? "text-amber-700" : "text-slate-500"}`}
                title={staff.state === "OVER" ? tr("More employees than the plan includes") : undefined}>
                {staff.employees} / {staff.maxEmployees} {tr("employees")}
              </span>
            )}
            {plan.overridden.length > 0 && (
              <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700" title={plan.overridden.join(", ")}>
                {tr("agreed differently")}
              </span>
            )}
          </div>
        ) : <span className="text-[11px] text-slate-400">{tr("No plan")}</span>;
      },
    },
    {
      key: "admins", label: "Tenant admin",
      render: (t) => t.admins.length === 0 ? <span className="text-[11px] text-amber-600">{tr("None")}</span> : (
        <div className="space-y-1">
          {t.admins.map((a) => (
            <div key={a.userId} className="flex items-start gap-1">
              {a.active && (
                <button type="button" title={tr(a.invitePending ? "Resend invite" : "Email a set-password link")} className={`${ROW_ICON_BUTTON} shrink-0`}
                  onClick={() => inviteAdmin(t, a)}>
                  <Mail className="h-4 w-4" />
                </button>
              )}
              <div className="min-w-0">
                <span className="block truncate text-xs text-slate-800 dark:text-gray-200">{a.fullName}</span>
                <span className="block truncate text-[11px] text-slate-500">{a.email}</span>
                {a.invitePending && <span className="mt-0.5 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">{tr("Invite pending")}</span>}
                {!a.active && <span className="mt-0.5 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{tr("Inactive")}</span>}
              </div>
            </div>
          ))}
        </div>
      ),
    },
    { key: "userCount", label: "Users", sortable: true },
    {
      key: "status", label: "Status", sortable: true, sortValueGetter: (t) => STATUS[tenantStatusOf(t)].label,
      render: (t) => {
        const status = STATUS[tenantStatusOf(t)];
        return (
          <div className="max-w-[14rem]">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.chip}`}>{status.label}</span>
            {t.statusReason && (
              <span className="mt-1 block truncate text-[11px] text-slate-500 dark:text-gray-400" title={t.statusReason}>
                {t.statusReason}
              </span>
            )}
            {t.statusChangedAt && <span className="block text-[10px] text-slate-400">{tr("since")} {changedOn(t.statusChangedAt)}</span>}
            <DatabaseBadge db={databases[t.tenantId]} onRetry={() => retryDatabase(t.tenantId)} />
            {closing(closures[t.tenantId]) && (
              <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                {closures[t.tenantId].status === "DELETED" ? tr("Data deleted")
                  : `${tr("Data deleted after")} ${formatDate(`${closures[t.tenantId].deleteAfter}Z`)}`}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "actions", label: "Actions",
      render: (t) => (
        <div className="flex items-center gap-1">
          <button type="button" title={tr("Edit name and modules")} className={ROW_ICON_BUTTON} onClick={() => openEdit(t)}><Pencil className="h-4 w-4" /></button>
          <button type="button" title={tr("Plan, limits and prices")} className={ROW_ICON_BUTTON} onClick={() => setPlanFor(t)}><CreditCard className="h-4 w-4" /></button>
          {(!databases[t.tenantId] || databases[t.tenantId].status === "MOVE_FAILED") && (
            <button type="button" title={tr("Move to own database")} aria-label={tr("Move to own database")} className={ROW_ICON_BUTTON}
              onClick={() => setMoveFor(t)}><Database className="h-4 w-4" /></button>
          )}
          {databases[t.tenantId]?.status === "READY" && (otherServers || !!databases[t.tenantId].server || !!databases[t.tenantId].oldCopies?.length) && (
            <button type="button" title={tr("Move to another server, or delete the old copy")} aria-label={tr("Move to another server, or delete the old copy")} className={ROW_ICON_BUTTON}
              onClick={() => setMoveFor(t)}><Database className="h-4 w-4" /></button>
          )}
            {grafanaUrl && (
              <a href={grafanaLink(grafanaUrl, "mt-company-health", { tenant: t.tenantId })} target="_blank" rel="noreferrer"
                title={tr("Company health in Grafana")} aria-label={tr("Company health in Grafana")} className={ROW_ICON_BUTTON}><Activity className="h-4 w-4" /></a>
            )}
          <button type="button" title={tr(selected === t.tenantId ? "Already working here" : "Work in this tenant")} className={ROW_ICON_BUTTON}
            disabled={selected === t.tenantId || !t.active} onClick={() => workIn(t.tenantId)}>
            <LogIn className="h-4 w-4" />
          </button>
          {!closing(closures[t.tenantId]) && (
            <button type="button" title={tr("Change status (suspend, close or reactivate)")} className={t.active ? ROW_ICON_BUTTON_DANGER : ROW_ICON_BUTTON}
              onClick={() => openStatus(t)}>
              <Power className="h-4 w-4" />
            </button>
          )}
          <button type="button" title={tr(closing(closures[t.tenantId]) ? "Closure and final export" : "Close the company and delete its data")}
            className={ROW_ICON_BUTTON_DANGER} onClick={() => setClosureFor(t)}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageMeta title={tr("Tenants & Modules")} description="Companies on the platform and the modules they use" />
      <PageBreadcrumb pageTitle="Tenants & Modules" actions={<AddButton label={tr("New tenant")} permission={null} onClick={() => setCreating(true)} />} />

      <div className={PAGE_BODY}>
        <div className={STATS_ROW}>
          <StatsCard label={tr("Tenants")} value={stats.total} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<Building2 />} loading={loading} />
          <StatsCard label={tr("Active")} value={stats.active} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<CheckCircle2 />} loading={loading} />
          <StatsCard label={tr("Suspended")} value={stats.suspended} gradient="from-amber-50 to-orange-50" borderColor="border-amber-100" labelColor="text-amber-600" icon={<PauseCircle />} loading={loading} />
          <StatsCard label={tr("Inactive")} value={stats.inactive} gradient="from-red-50 to-rose-50" borderColor="border-red-100" labelColor="text-red-600" icon={<PowerOff />} loading={loading} />
        </div>

        <div className="mb-3 text-xs text-slate-600 dark:text-gray-300">
          {selected ? (
            <>
              Working in <b>{tenants.find((t) => t.tenantId === selected)?.tenantName ?? selected}</b>.{" "}
              <button type="button" className="font-semibold text-cyan-600 hover:underline" onClick={() => workIn(null)}>{tr("Switch to all tenants")}</button>
            </>
          ) : (
            "Working across all tenants. Use the sign-in icon on a row to work inside one company."
          )}
        </div>

        <ReusableTable
          data={tenants.map((t) => ({ ...t, id: t.tenantId }))}
          loadError={listError}
          onRetry={load}
          columns={columns}
          loading={loading}
          pageSize={10}
          defaultSortKey="tenantName"
          searchable
          searchPlaceholder={tr("Search company or tenant id")}
          enableRowDetails={false}
        />
      </div>

      {editing && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div data-overlay-panel className={`${CARD} max-h-full w-full max-w-2xl space-y-4 overflow-y-auto p-5`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{tr("Edit")} {editing.tenantName}</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className={LABEL} htmlFor="tenant-edit-name">{tr("Company name")}</label>
              <input id="tenant-edit-name" className={INPUT} value={editName} maxLength={255} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className={LABEL} htmlFor="tenant-edit-subdomain">{tr("Company address")}</label>
              <div className="flex items-center gap-1">
                <input id="tenant-edit-subdomain" className={`${INPUT} lowercase`} value={editSubdomain} maxLength={40} placeholder="gulf-trading"
                  onChange={(e) => setEditSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
                <span className="whitespace-nowrap text-xs text-slate-500">.{tr("your app domain")}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {tr("Its sign-in page shows the company's logo and colour, and only its users can sign in there. Empty: no own address.")}
              </p>
            </div>
            <div>
              <label className={LABEL}>{tr("Main menus and sub menus")}</label>
              <MenuPagePicker modules={editModules} hiddenPages={editHidden}
                onChange={(modules, hidden) => { setEditModules(modules); setEditHidden(hidden); }} />
            </div>
            <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-gray-700">
              <div className="mb-1 font-semibold text-slate-700 dark:text-gray-200">{tr("Tenant admin")}</div>
              {editing.admins.length === 0 ? (
                <p className="text-amber-600">{tr("None")}</p>
              ) : (
                editing.admins.map((a) => (
                  <div key={a.userId} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="text-slate-700 dark:text-gray-300">{a.fullName} <span className="text-slate-500">{a.email}</span></span>
                    {a.invitePending && (
                      <button type="button" className="font-semibold text-cyan-600 hover:underline" onClick={() => inviteAdmin(editing, a)}>{tr("Resend invite")}</button>
                    )}
                  </div>
                ))
              )}
              <button
                type="button"
                className="mt-2 font-semibold text-cyan-600 hover:underline"
                onClick={() => {
                  setSelectedTenant(editing.tenantId);
                  setEditing(null);
                  navigate("/company-settings");
                }}
              >
                {tr("Edit company details (address, tax ids, logo, currency)")} →
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setEditing(null)}>{tr("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={saveEdit}>{tr(saving ? "Saving..." : "Save")}</button>
            </div>
          </div>
        </div>
      )}

      {moveFor && (
        <MoveCompanyDialog tenantId={moveFor.tenantId} tenantName={moveFor.tenantName} db={databases[moveFor.tenantId]}
          onClose={() => setMoveFor(null)}
          onChanged={(db) => {
            setDatabases((all) => ({ ...all, [db.tenantId]: db }));
            setMoveFor(null);
          }} />
      )}

      {planFor && (
        <TenantPlanDialog tenant={planFor} plans={plans} current={companyPlans[planFor.tenantId]} onClose={() => setPlanFor(null)}
          onSaved={(p) => {
            setCompanyPlans((all) => ({ ...all, [p.tenantId]: p }));
            setPlanFor(null);
            load();
          }} />
      )}

      {closureFor && (
        <TenantClosureDialog tenant={closureFor} closure={closures[closureFor.tenantId]} onClose={() => setClosureFor(null)}
          onChanged={(c) => {
            setClosures((all) => ({ ...all, [c.tenantId]: c }));
            if (c.status === "CANCELLED") setClosureFor(null);
            load();
          }} />
      )}

      {statusFor && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div data-overlay-panel className={`${CARD} w-full max-w-lg space-y-4 p-5`} role="dialog" aria-labelledby="tenant-status-title">
            <div className="flex items-center justify-between">
              <h3 id="tenant-status-title" className="text-sm font-semibold text-slate-900 dark:text-white">{tr("Status of")} {statusFor.tenantName}</h3>
              <button type="button" onClick={() => setStatusFor(null)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-slate-600 dark:text-gray-300">
              {tr("Now")} <b>{STATUS[tenantStatusOf(statusFor)].label}</b>
              {statusFor.statusChangedAt && <> since {changedOn(statusFor.statusChangedAt)}</>}
              {statusFor.statusReason && <>: {statusFor.statusReason}</>}
            </p>
            <div>
              <label className={LABEL} htmlFor="tenant-status">{tr("New status")}</label>
              <select id="tenant-status" className={INPUT} value={nextStatus} onChange={(e) => setNextStatus(e.target.value as TenantStatus)}>
                {(Object.keys(STATUS) as TenantStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{STATUS[nextStatus].effect}</p>
            </div>
            <div>
              <label className={LABEL} htmlFor="tenant-status-reason">
                {nextStatus === "ACTIVE" ? "Note (optional)" : "Reason *"}
              </label>
              <textarea id="tenant-status-reason" className={INPUT} rows={3} maxLength={500} value={reason}
                placeholder={nextStatus === "ACTIVE" ? "e.g. Payment received" : nextStatus === "SUSPENDED" ? "e.g. Subscription unpaid since 1 Oct" : "e.g. Customer cancelled the contract"}
                onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setStatusFor(null)}>{tr("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={saving || (nextStatus === "ACTIVE" && tenantStatusOf(statusFor) === "ACTIVE")}
                onClick={saveStatus}>
                {saving ? "Saving..." : nextStatus === "ACTIVE" ? "Make active" : nextStatus === "SUSPENDED" ? "Suspend" : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      )}

      {creating && (
        <NewTenantWizard plans={plans} onClose={() => setCreating(false)}
          onCreated={(tenant) => {
            setCreating(false);
            // List the new company straight away, before the reload returns
            setTenants((all) => (all.some((x) => x.tenantId === tenant.tenantId) ? all : [...all, tenant]));
            load();
            announceTenantsChanged();
          }} />
      )}
    </>
  );
}
