import { useContext, useEffect, useState } from "react";
import { LifeBuoy } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { formatDateTime } from "../company/format";
import { useCompany } from "../company/companyApi";
import { px } from "../platform/partnersApi";
import { leaveSupport, supportAccessId, supportUntil } from "./supportTab";

/** Under the header of a support tab (7.3.1): whose company this is, what may be done and until when. */
export default function SupportBanner() {
  return supportAccessId() ? <Bar /> : null;
}

function Bar() {
  const { access, user } = useContext(AuthContext);
  const { company } = useCompany();
  const [until, setUntil] = useState(supportUntil());
  useEffect(() => {
    const update = () => setUntil(supportUntil());
    window.addEventListener("app-token-refreshed", update);
    return () => window.removeEventListener("app-token-refreshed", update);
  }, []);
  // At the end of the time the next request would find out; the tab says so by itself
  useEffect(() => {
    if (!until) return;
    const timer = window.setTimeout(() => leaveSupport(true), Math.min(Math.max(until - Date.now(), 0), 2 ** 31 - 1));
    return () => window.clearTimeout(timer);
  }, [until]);
  const mayChange = access.permissions.some((p) => p.endsWith(":UPDATE"));
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-100 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
      <span className="flex items-center gap-2">
        <LifeBuoy className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <b>{px("Support access: {company}", { company: company?.companyName ?? "…" })}</b>{" · "}{user?.fullName}{" · "}
          {px(mayChange ? "You can see and change" : "You can only see")}
          {until && ` · ${px("until {date}", { date: formatDateTime(new Date(until).toISOString()) })}`}
        </span>
      </span>
      <button type="button" className="h-7 rounded-lg border border-amber-400 bg-white px-3 font-semibold text-amber-900 hover:bg-amber-50 dark:border-amber-800 dark:bg-transparent dark:text-amber-200" onClick={() => leaveSupport()}>
        {px("Leave")}
      </button>
    </div>
  );
}