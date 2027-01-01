import { SidebarProvider, useSidebar } from "../context/SidebarContext";
import { Navigate, Outlet, useLocation } from "react-router";
import AppHeader from "./AppHeader";
import Backdrop from "./Backdrop";
import AppSidebar from "./AppSidebar";
import { AuthContext } from "../context/AuthContext";
import SignIn from "../pages/AuthPages/SignIn";
import { useContext } from "react";
import { canAccessPath, getSelectedTenant, moduleForPath } from "../access/access";
import ChooseCompany from "../access/ChooseCompany";
import NoAccess from "../access/NoAccess";
import TenantBanner from "../access/TenantBanner";
import SupportBanner from "../support/SupportBanner";
import { useRegionalVersion } from "../company/companyApi";
import { useLanguage } from "../i18n/i18n";


import { useState, useEffect, useRef, Suspense } from "react";
import PageLoading from "../components/common/PageLoading";
import PageLoadBoundary from "../pwa/PageLoadBoundary";
// Also installs the branch view's request interceptor (reports and dashboards for one branch)
import { viewedBranch } from "../company/branchView";
import "../styles/PageLook.css";
import "../styles/FilterButtons.css";
import "../styles/SalesDarkMode.css";
import { saveReturnPath } from "../utils/sessionRecovery";

const LayoutContent: React.FC = () => {
  const { isExpanded, isHovered, sidebarWidth, isResizing } = useSidebar();
  const location = useLocation();
  const { access, isLoggedIn, loading } = useContext(AuthContext);
  // Dates, times and money follow the company's regional settings
  const regional = useRegionalVersion(isLoggedIn);
  const lang = useLanguage();
  const [isLargeScreen, setIsLargeScreen] = useState(window.innerWidth >= 1024);
  // The company a Super Admin works in: switching it reloads the open page with that company's data
  const [tenantId, setTenantId] = useState(getSelectedTenant());

  // A saved report view opened (REP-1): the report is drawn again with its filters. Kept after the report rewrites its address
  const openedView = useRef(0);
  openedView.current = (location.state as { reportView?: number } | null)?.reportView ?? openedView.current;

  useEffect(() => {
    const update = () => setTenantId(getSelectedTenant());
    window.addEventListener("app-tenant-changed", update);
    return () => window.removeEventListener("app-tenant-changed", update);
  }, []);
  // HR, payroll and attendance records belong to one company: a Super Admin picks it before such a page opens
  const pageModule = moduleForPath(location.pathname);
  const needsCompany = access.superAdmin && !tenantId && (pageModule === "HRM" || pageModule === "ATTENDANCE");
  const isSalesModule = [
    "/sales-dashboard", "/sales-targets", "/sales-persons", "/sales-orders",
    "/return-requests", "/refunds", "/quotations", "/quote-view", "/quote-from-request", "/credit-limit",
    "/sales-channels", "/service-schedules", "/service-schedule-notify",
    "/sales-pos", "/sales-price-lists", "/sales-online-stores", "/van-sales",
  ].some((path) => location.pathname.startsWith(path));

  useEffect(() => {
    const handleResize = () => {
      setIsLargeScreen(window.innerWidth >= 1024);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (

    // overflow-clip, not overflow-hidden: a hidden box can still be scrolled by the browser (e.g. to show a focused
    // sr-only file input after an upload), which shifted the whole app up and left a grey band; clip can't scroll
    <div className="h-screen overflow-clip bg-[#eaf8fa] dark:bg-[#1f1f1f] lg:flex">
      <div>
        <AppSidebar />
        <Backdrop />
      </div>
      <div
        style={{
          // Start side: the sidebar is on the right in Arabic
          marginInlineStart: isLargeScreen
            ? (isExpanded || isHovered ? `${sidebarWidth}px` : "60px")
            : "0px",
          width: isLargeScreen
            ? `calc(100% - ${(isExpanded || isHovered ? `${sidebarWidth}px` : "60px")})`
            : "100%",
        }}
        className={`flex h-screen min-w-0 flex-col overflow-clip ${isResizing ? "transition-none" : "transition-all duration-300 ease-in-out"}`}
      >
        <div className="shrink-0">
          <AppHeader />
          <TenantBanner />
          <SupportBanner />
        </div>
        {/* Every page scrolls vertically when its content is taller than the window (a list of "scrollable
            pages" used to decide this, and pages missing from it were cut off); never sideways */}
        <div className={`app-content-tight app-page app-content-scroll min-h-0 flex-1 w-full overflow-x-hidden overflow-y-auto overscroll-contain px-2 py-[3px] md:px-3 md:py-[3px] ${isSalesModule ? "sales-module" : ""}`}>
          {/* Sign-in still finishing (the stored token may have expired): a page opened now would load its data
              before the session is renewed and before requests learn to renew on 401, and keep the failure */}
          {loading || (!regional.ready && isLoggedIn) ? (
            <PageLoading />
          ) : needsCompany && (pageModule === "HRM" || pageModule === "ATTENDANCE") ? (
            <ChooseCompany module={pageModule} />
          ) : canAccessPath(access, location.pathname) ? (
            // Pages are loaded on demand; header and sidebar stay while one loads. A new language, regional
            // setting or company (Super Admin) draws the page again.
            // A report or dashboard viewed for another branch (BR-1 step 5) is drawn again too, reading that branch
            <Suspense key={`${regional.version}-${lang}-${tenantId ?? "all"}-${viewedBranch() ?? ""}-${openedView.current}`} fallback={<PageLoading />}>
              <PageLoadBoundary><Outlet /></PageLoadBoundary>
            </Suspense>
          ) : (
            <NoAccess />
          )}
        </div>
      </div>
    </div>
  );
};

const AppLayout: React.FC = () => {
  const { isLoggedIn, loading, access } = useContext(AuthContext);
  const hasStoredSession = !!localStorage.getItem("accessToken");
  const location = useLocation();

  // A request opened from an approval email or notification (?requestId=), and My day or Driver Mode kept on a phone's Home
  // Screen: back to it after signing in
  const comesBack = /[?&]requestId=/.test(location.search) || ["/crm-phone", "/driver"].includes(location.pathname);
  useEffect(() => {
    if (!loading && !isLoggedIn && comesBack) saveReturnPath();
  }, [loading, isLoggedIn, comesBack]);

  // A customer's portal account never sees the staff application
  if (isLoggedIn && access.portalCustomerId != null) {
    return <Navigate to="/portal" replace />;
  }
  // ... nor does a vendor's (PUR-1)
  if (isLoggedIn && access.portalVendorId != null) {
    return <Navigate to="/vendor-portal" replace />;
  }

  if (loading && hasStoredSession) {
    return (
      <SidebarProvider>
        <LayoutContent />
      </SidebarProvider>
    );
  }

  if (loading) {
    return null;
  }

  if (!isLoggedIn) {
    return <SignIn />;
  }

  return (
    <SidebarProvider>
      <LayoutContent />
    </SidebarProvider>
  );
};

export default AppLayout;
