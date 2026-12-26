import { useEffect, useState } from "react";
import { Database } from "lucide-react";
import { companyDatabasesApi, CompanyDatabaseProblem, DatabaseServer } from "../../platform/companyDatabasesApi";
import { formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

/*
 * Platform → Monitoring: company databases that need a look (OPS-4 step 5; the CompanyDatabaseNeedsLook alert).
 * Hidden while no company has a database of its own and there is no other database server.
 */

const REASONS: Record<string, string> = {
  failed: "Could not be made",
  stuck: "Preparing for over 15 minutes",
  "not updated": "A service could not update it",
  behind: "Behind on a service's version",
  "stray rows": "Has another company's rows",
};

const TH = "px-2 py-1.5 text-start text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 align-top text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;

export default function CompanyDatabaseHealth({ refreshKey }: { refreshKey?: unknown }) {
  const [count, setCount] = useState(0);
  const [problems, setProblems] = useState<CompanyDatabaseProblem[] | null>(null);

  const [servers, setServers] = useState<DatabaseServer[]>([]);

  useEffect(() => {
    companyDatabasesApi.servers().then(setServers).catch(() => setServers([]));
    companyDatabasesApi.all().then((list) => setCount(list.filter((d) => d.status !== "DROPPED").length)).catch(() => setCount(0));
    companyDatabasesApi.health().then(setProblems).catch(() => setProblems(null));
  }, [refreshKey]);

  const others = servers.some((s) => s.name);
  if (count === 0 && !problems?.length && !others) return null;

  return (
    <div className={`${CARD} mt-4 p-4`}>
      <h3 className={`${CARD_TITLE} mb-1 flex items-center gap-1.5`}><Database className="h-4 w-4 text-cyan-600" />{t("Company databases")}</h3>
      <p className="mb-3 text-[11px] text-slate-500 dark:text-gray-400">
        {count} {t("companies have a database of their own. Those that need a look are listed; Retry is on the Tenants page.")}
      </p>
      {problems && problems.length === 0 ? (
        <p className="py-3 text-center text-xs text-emerald-700 dark:text-emerald-300">{t("Every company database is ready and up to date.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700">
                <th className={TH}>{t("Company")}</th>
                <th className={TH}>{t("What")}</th>
                <th className={TH}>{t("Services")}</th>
                <th className={TH}>{t("Since")}</th>
              </tr>
            </thead>
            <tbody>
              {(problems ?? []).map((p) => (
                <tr key={`${p.tenantId}-${p.reason}`} className="border-b border-slate-100 last:border-0 dark:border-gray-800">
                  <td className={TD}>
                    <span className="font-medium">{p.tenantName || p.tenantId}</span>
                    <span className="ms-1.5 font-mono text-[10px] text-slate-400">{p.databaseName}</span>
                  </td>
                  <td className={TD}>{t(REASONS[p.reason] ?? p.reason)}</td>
                  <td className={TD}>{p.services.join(", ")}</td>
                  <td className={`${TD} whitespace-nowrap`}>{p.since ? formatDateTime(p.since) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {others && (
        <div className="mt-4 overflow-x-auto">
          <h4 className="mb-1 text-xs font-semibold text-slate-700 dark:text-gray-200">{t("Database servers")}</h4>
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700">
                <th className={TH}>{t("Server")}</th>
                <th className={TH}>{t("Country")}</th>
                <th className={TH}>{t("Own databases")}</th>
                <th className={TH}>{t("One query takes")}</th>
                <th className={TH}>{t("Database")}</th>
                <th className={TH}>{t("Stored files")}</th>
              </tr>
            </thead>
            <tbody>
              {servers.map((s) => (
                <tr key={s.name ?? ""} className="border-b border-slate-100 last:border-0 dark:border-gray-800">
                  <td className={`${TD} font-medium`}>{s.name ?? t("Main server")}</td>
                  <td className={TD}>{s.country ? t(s.country) : ""}</td>
                  <td className={TD}>{s.companies}</td>
                  <td className={`${TD} whitespace-nowrap`}>{s.milliseconds == null ? "" : `${s.milliseconds} ms`}</td>
                  <td className={`${CELL} ${!s.reachable ? "font-semibold text-red-700 dark:text-red-300" : s.slow ? "text-amber-700 dark:text-amber-300" : PLAIN}`}>
                    {t(!s.reachable ? "Can't be reached: its companies wait" : s.slow ? "Far away: its companies' pages are slow" : "Answers")}
                  </td>
                  <td className={`${CELL} ${s.files === "UNREACHABLE" ? "font-semibold text-red-700 dark:text-red-300" : PLAIN}`}>
                    {!s.name ? "" : s.files === "UNREACHABLE" ? `${t("Can't be used by:")} ${(s.filesTrouble ?? []).join(", ")}`
                      : t(s.files === "OK" ? "Kept there" : "On the main server")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
