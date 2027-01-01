import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { Eye, Mail, MailWarning, Pencil, ShieldOff, UserCheck, Users, UserX } from "lucide-react";
import { menuForRoles } from "../../access/menuPages";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PlanUsageNotice from "../../components/common/PlanUsageNotice";
import { AddButton } from "../../components/common/AddButton";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { usePermissions } from "../../access/usePermissions";
import { ManagedUser, RoleAccess, UserForm, errorText, userAdminApi } from "../../access/accessApi";
import { useBranches } from "../../company/branchesApi";
import { useCompany } from "../../company/companyApi";
import { limitPhoneInput, phonePlaceholder, phoneProblemFor } from "../../utils/phone";
import {
  CARD, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON, STATS_ROW,
} from "../Payroll/hrmsUi";

import { t } from "../../i18n/i18n";
import { useCardView } from "../Dashboard/cardViews";
import CardNotice from "../Dashboard/CardNotice";
import { askConfirm } from "../../Services/dialogs";
import { DrawerHeader } from "../../components/common/DrawerParts";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 disabled:text-slate-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

const emptyForm = (): UserForm => ({ username: "", email: "", firstName: "", lastName: "", designation: "", roleIds: [], mobile: "" });

interface EmployeeOption {
  id: number;
  employeeCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

const statusOf = (u: ManagedUser) => (!u.active ? "Inactive" : u.invitePending ? "Invite pending" : "Active");

/**
 * The company's logins. New users get no password: they receive a "set your password" email.
 * Roles are limited to what the signed-in user may grant (the server checks the same rule).
 */
export default function UsersPage() {
  const { user, access } = useContext(AuthContext);
  const [showMenu, setShowMenu] = useState(false);
  const { canCreate, canUpdate } = usePermissions();
  const [listError, setListError] = useState<unknown>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<RoleAccess[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | "new" | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm());
  const { company } = useCompany();
  // The mobile's problem for the company's country (India: 10 digits), shown under the box and blocking Save
  const mobileProblem = phoneProblemFor(form.mobile, company?.country);
  const [saving, setSaving] = useState(false);
  // Employee records (Payroll), to link a login to the person's employee record; null when they can't be read
  const [employees, setEmployees] = useState<EmployeeOption[] | null>(null);
  const [employeeId, setEmployeeId] = useState<number | "">("");
  // The branches they work in (none ticked: every branch) and their default branch (BR-1)
  const { branches } = useBranches();
  const [branchIds, setBranchIds] = useState<number[]>([]);
  const [defaultBranchId, setDefaultBranchId] = useState<number | "">("");
  // Other pages link here with ?userId= or ?employeeId= to show one person
  const [searchParams, setSearchParams] = useSearchParams();
  const filterUserId = searchParams.get("userId");
  const filterEmployeeId = searchParams.get("employeeId");
  const filtered = filterUserId || filterEmployeeId;

  const load = useCallback(async () => {
    setListError(null);
    setLoading(true);
    try {
      const [u, r] = await Promise.all([userAdminApi.users(), userAdminApi.roles()]);
      setUsers(u);
      setRoles(r);
    } catch (err) {
      setListError(err);
      ToasterService.error(errorText(err, "Could not load users."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((u) => u.active && !u.invitePending).length,
    pending: users.filter((u) => u.active && u.invitePending).length,
    inactive: users.filter((u) => !u.active).length,
  }), [users]);

  // Opened from a dashboard card: the users it counts
  const card = useCardView();
  const listed = users.filter((u) => (!filterUserId || u.userId === filterUserId) && (!filterEmployeeId || String(u.employeeId) === filterEmployeeId) && card.keep(u));

  const openNew = () => {
    setForm(emptyForm());
    setBranchIds([]);
    setDefaultBranchId("");
    setEditing("new");
  };

  const openEdit = (u: ManagedUser) => {
    setForm({
      username: u.username, email: u.email, firstName: u.firstName, lastName: u.lastName,
      designation: u.designation ?? "", roleIds: u.roles.map((r) => r.id), mobile: u.mobile ?? "",
    });
    setEmployeeId(u.employeeId ?? "");
    setBranchIds(u.branchIds ?? []);
    setDefaultBranchId(u.defaultBranchId ?? "");
    setEditing(u);
    if (employees === null) {
      axios.get<EmployeeOption[]>("/v1/api/common/employee/all").then((r) => setEmployees(r.data ?? [])).catch(() => setEmployees([]));
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email.trim() || !form.firstName.trim() || !form.lastName.trim() || (editing === "new" && !form.username?.trim())) {
      ToasterService.error("Username, email, first name and last name are required.");
      return;
    }
    if (mobileProblem) {
      ToasterService.error(t(mobileProblem));
      return;
    }
    setSaving(true);
    try {
      if (editing === "new") {
        const result = await userAdminApi.create(form);
        if (branchIds.length > 0 || defaultBranchId !== "") {
          await userAdminApi.setBranches(result.user.userId, branchIds, defaultBranchId === "" ? null : defaultBranchId);
        }
        if (result.inviteSent) {
          ToasterService.success(`${result.user.firstName} was added and invited by email to set a password.`);
        } else {
          ToasterService.error(`${result.user.firstName} was added, but the invite email could not be sent. Use "Send invite" to try again.`);
        }
      } else if (editing) {
        await userAdminApi.update(editing.userId, form);
        const before = editing.roles.map((r) => r.id).sort().join(",");
        const after = [...(form.roleIds ?? [])].sort().join(",");
        if (before !== after) {
          await userAdminApi.assignRoles(editing.userId, form.roleIds ?? []);
        }
        if ((editing.employeeId ?? "") !== employeeId) {
          const linked = employees?.find((emp) => emp.id === employeeId);
          await userAdminApi.linkEmployee(editing.userId, employeeId === "" ? null : employeeId, linked?.employeeCode ?? null);
        }
        const branchesBefore = [...(editing.branchIds ?? [])].sort().join(",");
        if (branchesBefore !== [...branchIds].sort().join(",") || (editing.defaultBranchId ?? "") !== defaultBranchId) {
          await userAdminApi.setBranches(editing.userId, branchIds, defaultBranchId === "" ? null : defaultBranchId);
        }
        ToasterService.success(t("User updated. Role, employee and branch changes apply from their next sign-in."));
      }
      setEditing(null);
      load();
    } catch (err) {
      ToasterService.error(errorText(err, "Could not save the user."));
    } finally {
      setSaving(false);
    }
  };

  const sendInvite = async (u: ManagedUser) => {
    try {
      const { inviteSent } = await userAdminApi.invite(u.userId);
      if (inviteSent) ToasterService.success(`A set-password link was emailed to ${u.email}.`);
      else ToasterService.error("The email could not be sent. Check the mail settings of the user service.");
    } catch (err) {
      ToasterService.error(errorText(err, "Could not send the invite."));
    }
  };

  const resetMfa = async (u: ManagedUser) => {
    if (!await askConfirm(t("Reset two-step sign-in for {name}? Their authenticator app stops working; they sign in with their password and set it up again if your company requires it.", { name: `${u.firstName} ${u.lastName}` }))) return;
    try {
      await userAdminApi.resetMfa(u.userId);
      ToasterService.success(t("Two-step sign-in reset."));
    } catch (err) {
      ToasterService.error(errorText(err, t("Could not reset two-step sign-in.")));
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    const verb = u.active ? "Deactivate" : "Activate";
    if (!await askConfirm(`${verb} ${u.firstName} ${u.lastName}?${u.active ? " They won't be able to sign in." : ""}`)) return;
    try {
      await userAdminApi.setActive(u.userId, !u.active);
      ToasterService.success(`${u.firstName} ${u.active ? "deactivated" : "activated"}.`);
      load();
    } catch (err) {
      ToasterService.error(errorText(err, `Could not ${verb.toLowerCase()} the user.`));
    }
  };

  const columns: ColumnDef<ManagedUser & { id: string }>[] = [
    {
      key: "name", label: "Name", sortable: true,
      sortValueGetter: (u) => `${u.firstName} ${u.lastName}`,
      render: (u) => (
        <div>
          <span className="block text-xs font-semibold text-slate-900 dark:text-white">{u.firstName} {u.lastName}</span>
          <span className="text-[11px] text-slate-500 dark:text-gray-400">{u.designation || "—"}</span>
        </div>
      ),
    },
    { key: "username", label: "Username", sortable: true },
    { key: "email", label: "Email", sortable: true },
    {
      key: "roles", label: "Roles",
      render: (u) => u.roles.length === 0
        ? <span className="text-[11px] text-amber-600">{t("No role (can only use self-service)")}</span>
        : (
          <div className="flex flex-wrap gap-1">
            {u.roles.map((r) => (
              <span key={r.id} className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-transparent dark:bg-cyan-950/40 dark:text-cyan-300">
                {r.roleName}
              </span>
            ))}
          </div>
        ),
    },
    { key: "employeeCode", label: "Employee", render: (u) => u.employeeCode || "—" },
    // Once the company has branches: where each person works
    ...(branches.length > 0 ? [{
      key: "branches", label: "Branches",
      render: (u: ManagedUser) => !u.branchIds?.length
        ? <span className="text-[11px] text-slate-500">{t("All branches")}</span>
        : (
          <span className="text-[11px] text-slate-700 dark:text-gray-200">
            {u.branchIds.map((id) => branches.find((b) => b.id === id)?.code ?? `#${id}`).join(", ")}
          </span>
        ),
    }] : []),
    {
      key: "status", label: "Status", sortable: true, sortValueGetter: statusOf,
      render: (u) => {
        const s = statusOf(u);
        const cls = s === "Active" ? "bg-emerald-50 text-emerald-700" : s === "Invite pending" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500";
        return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{s}</span>;
      },
    },
    {
      key: "actions", label: "Actions",
      render: (u) => !u.manageable ? (
        <span className="text-[11px] text-slate-400" title={t("This user has permissions beyond yours, so only a higher administrator can change their account")}>{t("Restricted")}</span>
      ) : (
        <div className="flex items-center gap-1">
          {canUpdate && <button type="button" title={t("Edit")} className={ROW_ICON_BUTTON} onClick={() => openEdit(u)}><Pencil className="h-4 w-4" /></button>}
          {canUpdate && u.active && (
            <button type="button" title={t(u.invitePending ? "Resend invite" : "Email a set-password link")} className={ROW_ICON_BUTTON} onClick={() => sendInvite(u)}>
              <Mail className="h-4 w-4" />
            </button>
          )}
          {canUpdate && (
            <button type="button" title={t("Reset two-step sign-in")} className={ROW_ICON_BUTTON} onClick={() => resetMfa(u)}>
              <ShieldOff className="h-4 w-4" />
            </button>
          )}
          {canUpdate && u.userId !== user?.userId && (
            u.active
              ? <button type="button" title={t("Deactivate")} className={ROW_ICON_BUTTON_DANGER} onClick={() => toggleActive(u)}><UserX className="h-4 w-4" /></button>
              : <button type="button" title={t("Activate")} className={ROW_ICON_BUTTON} onClick={() => toggleActive(u)}><UserCheck className="h-4 w-4" /></button>
          )}
        </div>
      ),
    },
  ];

  const assignedIds = new Set(form.roleIds ?? []);
  // What the person will see with the ticked roles: main menus and their sub menus (read only; Roles & Permissions
  // decides it). Pages the company doesn't have arrive in the signed-in admin's token as "page|*".
  const companyHidden = (access.pageDenies ?? []).filter((d) => d.endsWith("|*")).map((d) => d.slice(0, -2));
  const menuPreview = menuForRoles(roles.filter((r) => assignedIds.has(r.id)), companyHidden);
  const toggleRole = (id: number) =>
    setForm((f) => ({ ...f, roleIds: assignedIds.has(id) ? (f.roleIds ?? []).filter((r) => r !== id) : [...(f.roleIds ?? []), id] }));
  // A default outside the ticked branches goes; a branch switched off stays only if the user already had it
  const toggleBranch = (id: number) => {
    const next = branchIds.includes(id) ? branchIds.filter((b) => b !== id) : [...branchIds, id];
    setBranchIds(next);
    if (defaultBranchId !== "" && next.length > 0 && !next.includes(defaultBranchId)) setDefaultBranchId("");
  };
  const defaultChoices = branchIds.length > 0 ? branches.filter((b) => branchIds.includes(b.id)) : branches.filter((b) => b.active);

  return (
    <>
      <PageMeta title={t("Users")} description="Company users, their roles and invites" />
      <PageBreadcrumb pageTitle="Users" actions={canCreate ? <AddButton label={t("Add user")} onClick={openNew} /> : undefined} />

      <div className={PAGE_BODY}>
        <PlanUsageNotice kind="users" />
        <div className={STATS_ROW}>
          <StatsCard label={t("Users")} value={stats.total} gradient="from-cyan-50 to-blue-50" borderColor="border-cyan-100" labelColor="text-cyan-600" icon={<Users />} loading={loading} />
          <StatsCard label={t("Active")} value={stats.active} gradient="from-green-50 to-emerald-50" borderColor="border-green-100" labelColor="text-green-600" icon={<UserCheck />} loading={loading} />
          <StatsCard label={t("Invite pending")} value={stats.pending} gradient="from-amber-50 to-yellow-50" borderColor="border-amber-100" labelColor="text-amber-600" icon={<MailWarning />} loading={loading} />
          <StatsCard label={t("Inactive")} value={stats.inactive} gradient="from-red-50 to-rose-50" borderColor="border-red-100" labelColor="text-red-600" icon={<UserX />} loading={loading} />
        </div>

        {filtered && (
          <div className="mb-3 flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
            {t("Showing one user.")}
            <button type="button" className="font-semibold text-cyan-600 hover:underline" onClick={() => setSearchParams({})}>{t("Show all users")}</button>
          </div>
        )}
        <CardNotice card={card} rows={listed} loading={loading} className="mb-3" />
        <ReusableTable
          data={listed.map((u) => ({ ...u, id: u.userId }))}
          loadError={listError}
          onRetry={load}
          columns={columns}
          loading={loading}
          pageSize={10}
          defaultSortKey="name"
          searchable
          searchPlaceholder={t("Search name, username or email")}
          enableRowDetails={false}
        />
      </div>

      {editing && (
        <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form data-overlay-panel onSubmit={save} className={`${CARD} max-h-full w-full max-w-lg space-y-4 overflow-y-auto p-5`}>
            <DrawerHeader title={editing === "new" ? t("Add user") : `Edit ${editing.firstName} ${editing.lastName}`} onClose={() => setEditing(null)} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL}>{t("First name *")}</label>
                <input className={INPUT} value={form.firstName} maxLength={100} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{t("Last name *")}</label>
                <input className={INPUT} value={form.lastName} maxLength={100} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>Username (to sign in) *</label>
                <input className={INPUT} value={form.username} disabled={editing !== "new"} maxLength={150}
                  onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder={t("e.g. asha.rao@company.com")} />
              </div>
              <div>
                <label className={LABEL}>{t("Email *")}</label>
                <input className={INPUT} type="email" value={form.email} maxLength={150} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{t("Designation")}</label>
                <input className={INPUT} value={form.designation ?? ""} maxLength={100} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
              </div>
              <div>
                <label className={LABEL} htmlFor="user-mobile">{t("Mobile")}</label>
                <input id="user-mobile" className={INPUT} type="tel" value={form.mobile ?? ""} maxLength={24} placeholder={phonePlaceholder(company?.country)}
                  aria-invalid={!!mobileProblem} onChange={(e) => setForm({ ...form, mobile: limitPhoneInput(e.target.value) })} />
                {mobileProblem && <p className="mt-1 text-[11px] text-red-600">{t(mobileProblem)}</p>}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{t("For SMS and WhatsApp alerts, if the company turns them on.")}</p>
              </div>
              {editing !== "new" && (
                <div className="col-span-2">
                  <label className={LABEL} htmlFor="user-employee">{t("Employee record")}</label>
                  <select id="user-employee" className={INPUT} value={employeeId} disabled={employees === null}
                    onChange={(e) => setEmployeeId(e.target.value ? Number(e.target.value) : "")}>
                    <option value="">{t("Not linked")}</option>
                    {/* A link to an employee that isn't in the list (e.g. no Payroll access) stays selectable */}
                    {employeeId !== "" && !(employees ?? []).some((emp) => emp.id === employeeId) && (
                      <option value={employeeId}>{editing.employeeCode ?? `#${employeeId}`}</option>
                    )}
                    {(employees ?? []).map((emp) => {
                      const takenBy = users.find((u) => u.employeeId === emp.id && u.userId !== editing.userId);
                      return (
                        <option key={emp.id} value={emp.id} disabled={!!takenBy}>
                          {`${emp.firstName ?? ""} ${emp.lastName ?? ""}`.trim()}{emp.employeeCode ? ` (${emp.employeeCode})` : ""}
                          {takenBy ? ` — ${t("linked to")} ${takenBy.username}` : ""}
                        </option>
                      );
                    })}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
                    {t("Attendance and HR self-service (punch, leave, regularization, on-duty, My Attendance) work on this employee. Applies from their next sign-in.")}
                    {employees !== null && employees.length === 0 && ` ${t("No employee records could be read: add the person in Payroll, or sign in with HR access.")}`}
                  </p>
                </div>
              )}
            </div>

            {branches.length > 0 && (
              <div className="space-y-3">
                <div>
                  <span className={LABEL}>{t("Branches")}</span>
                  <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 p-2 dark:border-gray-700">
                    {branches.filter((b) => b.active || branchIds.includes(b.id)).map((b) => (
                      <label key={b.id} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs ${branchIds.includes(b.id)
                        ? "border-cyan-400 bg-cyan-50 text-cyan-800 dark:border-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-200"
                        : "border-slate-200 text-slate-600 dark:border-gray-700 dark:text-gray-300"}`}>
                        <input type="checkbox" className="h-3 w-3" checked={branchIds.includes(b.id)} onChange={() => toggleBranch(b.id)} />
                        {b.code} · {b.name}
                      </label>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
                    {t(branchIds.length === 0 ? "None ticked: they work in every branch." : "They work in the ticked branches only.")} {t("Applies from their next sign-in.")}
                  </p>
                </div>
                <div>
                  <label className={LABEL} htmlFor="user-default-branch">{t("Default branch")}</label>
                  <select id="user-default-branch" className={INPUT} value={defaultBranchId}
                    onChange={(e) => setDefaultBranchId(e.target.value ? Number(e.target.value) : "")}>
                    <option value="">{t(branchIds.length === 1 ? "The ticked branch" : "None")}</option>
                    {defaultChoices.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">{t("Where their new documents go unless they choose another branch.")}</p>
                </div>
              </div>
            )}

            <div>
              <label className={LABEL}>{t("Roles")}</label>
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-gray-700">
                {roles.length === 0 && <p className="text-xs text-slate-400">{t("No roles yet.")}</p>}
                {roles.map((r) => (
                  <label key={r.id} className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-xs ${r.grantable ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-[#222222]" : "opacity-50"}`}
                    title={r.grantable ? r.permissions.join(", ") : "You can't grant this role: it includes permissions you may not hand out"}>
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={assignedIds.has(r.id)} disabled={!r.grantable} onChange={() => toggleRole(r.id)} />
                      <span className="font-medium text-slate-800 dark:text-gray-200">{r.roleName}</span>
                      {r.systemRole && <span className="rounded bg-slate-100 px-1.5 text-[10px] text-slate-500 dark:bg-[#2a2a2a]">{t("system")}</span>}
                    </span>
                    <span className="text-[10px] text-slate-400">{r.permissions.length} permission(s)</span>
                  </label>
                ))}
              </div>
              {editing === "new" && (
                <p className="mt-2 text-[11px] text-slate-500 dark:text-gray-400">
                  {t("No password is set here: the user gets an email to choose their own.")}
                </p>
              )}
            </div>

            <div>
              <button type="button" onClick={() => setShowMenu((v) => !v)} aria-expanded={showMenu}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${showMenu ? "border-cyan-400 bg-cyan-50 text-cyan-800 dark:border-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-[#2a2a2a]"}`}>
                <Eye className="h-3.5 w-3.5" />{t("What they'll see")}
                <span className="text-slate-400">· {menuPreview.length} {t("main menus")}</span>
              </button>
              {showMenu && (
                <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-gray-700">
                  <p className="mb-2 text-[11px] text-slate-500 dark:text-gray-400">
                    {t("Main menus and sub menus from the ticked roles. Crossed out: hidden by a role's page access. Change it in Roles & Permissions.")}
                  </p>
                  {menuPreview.length === 0 ? (
                    <p className="text-xs text-slate-400">{t("Only self-service: tick a role to give menus.")}</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {menuPreview.map((g) => (
                        <div key={g.menu}>
                          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">{t(g.menu)}</p>
                          <ul className="space-y-0.5 text-xs">
                            {g.pages.map((p) => (
                              <li key={p.key} className={p.hidden ? "text-rose-500 line-through decoration-rose-400 dark:text-rose-400" : "text-slate-700 dark:text-gray-200"}>
                                {t(p.name)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setEditing(null)}>{t("Cancel")}</button>
              <button type="submit" className={PRIMARY_BUTTON} disabled={saving}>
                {saving ? "Saving..." : editing === "new" ? "Add and send invite" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
