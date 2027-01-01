// Calls to user-service access/platform APIs (see my-trading/docs/RBAC.md).
import axios from "axios";
import { AppModule } from "./access";
import { apiError } from "../utils/apiError";

export interface TenantAdmin {
  userId: string;
  fullName: string;
  email: string;
  active: boolean;
  invitePending: boolean;
}

// SUSPENDED and INACTIVE companies' users can't sign in; SUSPENDED is meant to be temporary
export type TenantStatus = "ACTIVE" | "SUSPENDED" | "INACTIVE";

/** Fired after a company is created, renamed or changes status, so lists of companies reload. */
export const TENANTS_CHANGED_EVENT = "app-tenants-changed";
export const announceTenantsChanged = () => window.dispatchEvent(new Event(TENANTS_CHANGED_EVENT));

export interface TenantAccess {
  tenantId: string;
  tenantName: string;
  // True only when the status is ACTIVE
  active: boolean;
  status?: TenantStatus;
  statusReason?: string | null;
  statusChangedAt?: string | null;
  modules: AppModule[];
  admins: TenantAdmin[];
  userCount: number;
  /** The company's own address: subdomain.app-domain; null when none. */
  subdomain?: string | null;
  /** Sub menu pages the company doesn't get (menu routes); empty = every page of its modules. */
  hiddenPages?: string[];
}

export interface RoleAccess {
  id: number;
  roleCode: string;
  roleName: string;
  systemRole: boolean;
  permissions: string[];
  grantable: boolean;
  // Users who have the role (when the server sends it)
  userCount?: number;
  // Pages the role narrows below its module rights (none: every page follows the module)
  pageLimits?: PageLimit[];
}

/** A role's limit on one menu page: the actions it allows there (VIEW … EXPORT); empty = the page is hidden. */
export interface PageLimit {
  pageKey: string;
  module: string;
  actions: string[];
}

export interface ManagedUser {
  userId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  active: boolean;
  invitePending: boolean;
  employeeId?: number | null;
  employeeCode?: string | null;
  designation?: string | null;
  roles: { id: number; roleName: string; systemRole: boolean }[];
  // False when the user holds permissions beyond the signed-in user's authority (no edit/invite/deactivate)
  manageable: boolean;
  // For SMS and WhatsApp alerts
  mobile?: string | null;
  // The branches they work in (empty: every branch) and their default branch (BR-1)
  branchIds?: number[];
  defaultBranchId?: number | null;
}

export interface UserForm {
  username?: string;
  email: string;
  firstName: string;
  lastName: string;
  designation?: string;
  roleIds?: number[];
  // Empty string removes it
  mobile?: string;
}

export interface TenantProvisionRequest {
  tenantName: string;
  modules: AppModule[];
  /** Sub menu pages of those modules left off for the company (menu routes). */
  hiddenPages?: string[];
  /** A plan from the catalogue; its modules replace the ones above. */
  planId?: number;
  /** The database server its data is kept on, by name; left out: the main one. */
  databaseServer?: string;
  admin: {
    username: string;
    email: string;
    firstName: string;
    lastName: string;
    // Left out, the admin is emailed a link to set their own password
    password?: string;
  };
}

const request = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
  const token = localStorage.getItem("accessToken");
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message =
      data?.error || data?.message || (data && typeof data === "object" ? Object.values(data)[0] : null);
    throw new Error(typeof message === "string" ? message : `Request failed (${response.status})`);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
};

export const platformApi = {
  tenants: () => request<TenantAccess[]>("/v1/api/user/platform/tenants"),
  provision: (body: TenantProvisionRequest) =>
    request<{ tenant: TenantAccess; inviteSent: boolean }>("/v1/api/user/platform/tenants", { method: "POST", body: JSON.stringify(body) }),
  rename: (tenantId: string, tenantName: string) =>
    request<TenantAccess>(`/v1/api/user/platform/tenants/${encodeURIComponent(tenantId)}`, {
      method: "PUT",
      body: JSON.stringify({ tenantName }),
    }),
  inviteAdmin: (tenantId: string, userId: string) =>
    request<{ inviteSent: boolean }>(
      `/v1/api/user/platform/tenants/${encodeURIComponent(tenantId)}/admins/${encodeURIComponent(userId)}/invite`,
      { method: "POST" },
    ),
  setModules: (tenantId: string, modules: AppModule[]) =>
    request<TenantAccess>(`/v1/api/user/platform/tenants/${encodeURIComponent(tenantId)}/modules`, {
      method: "PUT",
      body: JSON.stringify(modules),
    }),
  /** The sub menu pages the company doesn't get ([] = every page of its modules). */
  setHiddenPages: (tenantId: string, hiddenPages: string[]) =>
    request<TenantAccess>(`/v1/api/user/platform/tenants/${encodeURIComponent(tenantId)}/pages`, {
      method: "PUT",
      body: JSON.stringify(hiddenPages),
    }),
  // The reason is required for SUSPENDED and INACTIVE
  /** Sets (or clears with "") the company's own address; returns it with its full URL when the base domain is set. */
  setSubdomain: (tenantId: string, subdomain: string) =>
    axios.put<{ subdomain: string | null; url: string | null; baseDomain: string | null }>(
      `/v1/api/user/platform/tenants/${encodeURIComponent(tenantId)}/subdomain`, { subdomain }).then((r) => r.data),
  setStatus: (tenantId: string, status: TenantStatus, reason: string) =>
    request<TenantAccess>(`/v1/api/user/platform/tenants/${encodeURIComponent(tenantId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, reason }),
    }),
};

export const tenantStatusOf = (t: Pick<TenantAccess, "active" | "status">): TenantStatus =>
  t.status ?? (t.active ? "ACTIVE" : "INACTIVE");

// Users and custom roles of the current company (axios, so expired tokens are refreshed)
const ACCESS = "/v1/api/user/access";
export const userAdminApi = {
  users: () => axios.get<ManagedUser[]>(`${ACCESS}/users`).then((r) => r.data),
  create: (form: UserForm) =>
    axios.post<{ user: ManagedUser; inviteSent: boolean }>(`${ACCESS}/users`, form).then((r) => r.data),
  update: (userId: string, form: UserForm) =>
    axios.put<ManagedUser>(`${ACCESS}/users/${encodeURIComponent(userId)}`, form).then((r) => r.data),
  invite: (userId: string) =>
    axios.post<{ inviteSent: boolean }>(`${ACCESS}/users/${encodeURIComponent(userId)}/invite`).then((r) => r.data),
  // Takes the user's authenticator app off (lost phone); they set it up again if the company requires it
  resetMfa: (userId: string) => axios.delete(`${ACCESS}/users/${encodeURIComponent(userId)}/mfa`),
  /** Links the login to an employee record (null removes the link); self-service follows at the next sign-in. */
  linkEmployee: (userId: string, employeeId: number | null, employeeCode: string | null) =>
    axios.put<ManagedUser>(`${ACCESS}/users/${encodeURIComponent(userId)}/employee`, { employeeId, employeeCode }).then((r) => r.data),
  // No branches: every branch
  setBranches: (userId: string, branchIds: number[], defaultBranchId: number | null) =>
    axios.put<ManagedUser>(`${ACCESS}/users/${encodeURIComponent(userId)}/branches`, { branchIds, defaultBranchId }).then((r) => r.data),
  setActive: (userId: string, active: boolean) =>
    axios.get(`/v1/api/user/${encodeURIComponent(userId)}/${active ? "activate" : "deactivate"}`),
  assignRoles: (userId: string, roleIds: number[]) =>
    axios.put<string[]>(`${ACCESS}/users/${encodeURIComponent(userId)}/roles`, roleIds).then((r) => r.data),
  roles: () => axios.get<RoleAccess[]>(`${ACCESS}/roles`).then((r) => r.data),
  modules: () => axios.get<AppModule[]>(`${ACCESS}/modules`).then((r) => r.data),
  grantable: () => axios.get<string[]>(`${ACCESS}/grantable`).then((r) => r.data),
  createRole: (roleName: string, permissions: string[], pageLimits: PageLimit[] = []) =>
    axios.post<RoleAccess>(`${ACCESS}/roles`, { roleName, permissions, pageLimits }).then((r) => r.data),
  updateRole: (roleId: number, roleName: string, permissions: string[], pageLimits: PageLimit[] = []) =>
    axios.put<RoleAccess>(`${ACCESS}/roles/${roleId}`, { roleName, permissions, pageLimits }).then((r) => r.data),
  deleteRole: (roleId: number) => axios.delete(`${ACCESS}/roles/${roleId}`),
};

/** The server's message for a failed call. */
export const errorText = (err: any, fallback: string): string =>
  err?.isAxiosError ? apiError(err, fallback) : err?.message || fallback;

export const accessApi = {
  roles: () => request<RoleAccess[]>("/v1/api/user/access/roles"),
  userRoles: (userId: string) =>
    request<number[]>(`/v1/api/user/access/users/${encodeURIComponent(userId)}/roles`),
  assignRoles: (userId: string, roleIds: number[]) =>
    request<string[]>(`/v1/api/user/access/users/${encodeURIComponent(userId)}/roles`, {
      method: "PUT",
      body: JSON.stringify(roleIds),
    }),
};
