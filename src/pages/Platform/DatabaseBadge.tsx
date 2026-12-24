import { Database, RotateCw } from "lucide-react";
import { CompanyDatabase, servicesDone } from "../../platform/companyDatabasesApi";
import { t } from "../../i18n/i18n";

/*
 * Tenants page: where the company's data is (OPS-4). "Shared" for a company in the shared database, "Own database"
 * once its own one is ready, else its state; a failed one can be retried from the badge.
 */

const CHIP = "mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold";

export default function DatabaseBadge({ db, onRetry }: { db?: CompanyDatabase; onRetry: () => void }) {
  if (!db) {
    return <span className={`${CHIP} bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400`} title={t("The company's data is in the shared database.")}>
      <Database className="h-3 w-3" />{t("Shared")}</span>;
  }
  const where = db.server ? t(db.serverCountry || db.server) : null;
  const title = `${db.databaseName}${db.server ? ` (${db.server})` : ""}${db.error ? ` — ${db.error}` : ""}`;
  switch (db.status) {
    case "READY":
      // A move to another server that stopped: it works where it did, the title says why
      if (db.error) {
        return <span className={`${CHIP} bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200`} title={title}>
          <Database className="h-3 w-3" />{t("Own database")}{where ? ` · ${where}` : ""} · {t("move stopped")}</span>;
      }
      return <span className={`${CHIP} bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300`} title={title}>
        <Database className="h-3 w-3" />{t("Own database")}{where ? ` · ${where}` : ""}</span>;
    case "FAILED":
      return (
        <button type="button" onClick={onRetry} title={title} aria-label={t("Retry the company's database")}
          className={`${CHIP} bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200`}>
          <RotateCw className="h-3 w-3" />{t("Database failed")} · {t("Retry")}
        </button>
      );
    case "MOVING":
    case "MOVING_OWN":
      return <span className={`${CHIP} bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300`} title={title}>
        <Database className="h-3 w-3 animate-pulse" />{t("Moving · read-only")}{db.moveStep ? ` · ${db.moveStep.split(" (").map((x, i) => (i ? ` (${x}` : t(x))).join("")}` : ""}</span>;
    case "MOVE_FAILED":
      // The move stopped: the company works in the shared database as before
      return <span className={`${CHIP} bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200`} title={title}>
        <Database className="h-3 w-3" />{t("Shared · move stopped")}</span>;
    case "DROPPED":
      return <span className={`${CHIP} bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400`} title={title}>
        <Database className="h-3 w-3" />{t("Database removed")}</span>;
    default:
      return <span className={`${CHIP} bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300`} title={title}>
        <Database className="h-3 w-3" />{t("Database being prepared")} {servicesDone(db)}/{db.services.length}</span>;
  }
}
