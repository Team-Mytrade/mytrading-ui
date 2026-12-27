import { useContext, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Building2, Globe, Settings2, ShieldCheck } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { getSelectedTenant, setSelectedTenant } from "./access";
import { TENANTS_CHANGED_EVENT, TenantAccess, platformApi, tenantStatusOf } from "./accessApi";
import { ToasterService } from "../Services/ToasterService";

const ALL = "";

// A record id in a path or query: digits, or a UUID
const RECORD_ID = /^(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * The same page for another company, without the previous company's record: "/quotations/123" becomes
 * "/quotations", and "?editId=5" is dropped. Other query values (e.g. "?tab=roles") stay.
 */
const pageForOtherCompany = (pathname: string, search: string): string => {
  const segments = pathname.split("/");
  const firstId = segments.findIndex((segment, i) => i > 0 && RECORD_ID.test(segment));
  const path = firstId > 0 ? segments.slice(0, firstId).join("/") || "/" : pathname;
  const params = new URLSearchParams(search);
  [...params.keys()].forEach((key) => {
    const value = params.get(key) ?? "";
    if (/id$/i.test(key) || RECORD_ID.test(value)) params.delete(key);
  });
  const query = params.toString();
  return path + (query ? `?${query}` : "");
};

// Cyan theme (matches the #4DD0E1 Add buttons and the sidebar). The select sets its own height with no
// vertical padding: the forms plugin's padding and line height cut the text off in a short select.
const BAR =
  "flex flex-wrap items-center justify-between gap-2 border-b border-[#d5eef2] bg-[#f4fcfd] px-3 py-1.5 text-xs text-slate-600 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-300";
const BADGE =
  "inline-flex items-center gap-1 rounded-full bg-[rgb(var(--brand-600,0_151_167))] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white dark:bg-cyan-800";
const PICKER =
  "h-8 w-52 cursor-pointer truncate rounded-lg border border-[rgb(var(--brand-100,178_235_242))] bg-white py-0 pl-8 pr-8 text-xs font-medium leading-normal text-slate-800 shadow-sm outline-none transition-colors hover:border-[rgb(var(--brand-300,77_208_225))] focus:border-[rgb(var(--brand-600,0_151_167))] focus:ring-2 focus:ring-[rgb(var(--brand-300,77_208_225))]/40 sm:w-64 dark:border-gray-700 dark:bg-[#202020] dark:text-gray-200";
const BAR_BUTTON =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[rgb(var(--brand-100,178_235_242))] bg-white px-3 text-xs font-medium text-[rgb(var(--brand-700,0_111_122))] shadow-sm transition-colors hover:border-[rgb(var(--brand-300,77_208_225))] hover:bg-[rgb(var(--brand-50,224_247_250))] dark:border-gray-700 dark:bg-[#202020] dark:text-cyan-300 dark:hover:bg-[#262626]";

/**
 * Super Admin bar under the header: which company their actions apply to, and a picker to switch.
 * Switching keeps the open page and reloads it with the new company's data (AppLayout); a page opened for one
 * record of the previous company goes back to its list.
 */
export default function TenantBanner() {
  const { access, loading } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [tenantId, setTenantId] = useState(getSelectedTenant());
  const [tenants, setTenants] = useState<TenantAccess[]>([]);

  useEffect(() => {
    const update = () => setTenantId(getSelectedTenant());
    window.addEventListener("app-tenant-changed", update);
    return () => window.removeEventListener("app-tenant-changed", update);
  }, []);

  useEffect(() => {
    // The bar is drawn while sign-in is still finishing: asking then went out with the stored (possibly expired) token,
    // before the session was renewed and before fetch learnt to renew on 401, and the 401 left the picker empty for good
    if (!access.superAdmin || loading) return;
    let failed = false;
    const reload = () => platformApi.tenants().then(
      (list) => { failed = false; setTenants(list); },
      // A failed reload keeps the companies already listed
      () => { failed = true; },
    );
    reload();
    // A renewed session retries a list that could not be loaded
    const retry = () => { if (failed) reload(); };
    // Tenants & Modules announces created, renamed or re-statused companies so the picker lists them at once
    window.addEventListener(TENANTS_CHANGED_EVENT, reload);
    window.addEventListener("app-token-refreshed", retry);
    return () => {
      window.removeEventListener(TENANTS_CHANGED_EVENT, reload);
      window.removeEventListener("app-token-refreshed", retry);
    };
  }, [access.superAdmin, loading, tenantId]);

  if (!access.superAdmin) return null;

  const current = tenants.find((t) => t.tenantId === tenantId);
  const sorted = [...tenants].sort((a, b) => a.tenantName.localeCompare(b.tenantName));

  const switchTo = (next: string) => {
    const value = next === ALL ? null : next;
    if (value === tenantId) return;
    setSelectedTenant(value);
    const name = value ? tenants.find((t) => t.tenantId === value)?.tenantName ?? value : null;
    ToasterService.success(name ? `Now working in ${name}` : "Now working across all tenants");
    const page = pageForOtherCompany(location.pathname, location.search);
    if (page !== location.pathname + location.search) navigate(page, { replace: true });
  };

  return (
    <div className={BAR}>
      <div className="flex min-w-0 items-center gap-2">
        <span className={BADGE}>
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Super Admin
        </span>
        <span className="hidden font-medium text-slate-500 sm:inline dark:text-gray-400">Working in</span>
        <div className="relative">
          {tenantId ? (
            <Building2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--brand-600,0_151_167))]" aria-hidden="true" />
          ) : (
            <Globe className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--brand-600,0_151_167))]" aria-hidden="true" />
          )}
          <select
            aria-label="Company to work in"
            className={PICKER}
            value={tenantId ?? ALL}
            onChange={(e) => switchTo(e.target.value)}
          >
            <option value={ALL}>All tenants (platform)</option>
            {/* The selected tenant stays listed even before the list loads */}
            {tenantId && !current && <option value={tenantId}>{tenantId}</option>}
            {sorted.map((t) => (
              <option key={t.tenantId} value={t.tenantId} disabled={!t.active && t.tenantId !== tenantId}>
                {t.tenantName}{t.active ? "" : ` (${tenantStatusOf(t).toLowerCase()})`}
              </option>
            ))}
          </select>
        </div>
        {current && <span className="hidden truncate text-[11px] text-slate-500 dark:text-gray-400 md:inline">{current.tenantId}</span>}
      </div>

      <div className="flex items-center gap-2">
        {tenantId && (
          <button type="button" className={BAR_BUTTON} onClick={() => switchTo(ALL)}>
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            All tenants
          </button>
        )}
        <Link to="/platform/tenants" className={BAR_BUTTON}>
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
          Manage tenants
        </Link>
      </div>
    </div>
  );
}
