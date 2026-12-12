import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Database, Loader2, RotateCw } from "lucide-react";
import { CompanyDatabase, companyDatabasesApi, servicesDone } from "../../platform/companyDatabasesApi";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

/*
 * The New tenant wizard's last step when new companies get a database of their own: user-service makes it and each
 * service makes its tables there (20–60 s). Shows each service as it finishes; Retry runs only the ones that failed.
 */

const SERVICE_LABELS: Record<string, string> = {
  common: "Products, customers and vendors",
  attendance: "Attendance and leave",
  sales: "Sales",
  crm: "CRM",
  delivery: "Delivery",
  eventnotify: "Notifications and messages",
  inventory: "Inventory",
  invoice: "Finance and invoices",
  payroll: "Payroll",
  purchase: "Purchase",
};

interface Props {
  tenantId: string;
  tenantName: string;
  first: CompanyDatabase;
  onDone: () => void;
}

export default function CompanyDatabaseProgress({ tenantId, tenantName, first, onDone }: Props) {
  const [db, setDb] = useState<CompanyDatabase>(first);
  const [retrying, setRetrying] = useState(false);
  const [lost, setLost] = useState(false);

  // Asks again every 2 seconds while it is being prepared
  useEffect(() => {
    if (db.status !== "PREPARING") return;
    const timer = window.setTimeout(() => {
      companyDatabasesApi.get(tenantId)
        .then((next) => { setLost(false); if (next) setDb(next); })
        .catch(() => setLost(true));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [db, tenantId]);

  const retry = async () => {
    setRetrying(true);
    try {
      setDb(await companyDatabasesApi.retry(tenantId));
    } catch {
      // the toast says why; the panel keeps the last answer
    } finally {
      setRetrying(false);
    }
  };

  const done = servicesDone(db);
  const total = db.services.length || 10;
  const ready = db.status === "READY";
  const failed = db.status === "FAILED";

  return (
    <div className="space-y-4" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${ready ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : failed ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300"}`}>
          {ready ? <CheckCircle2 className="h-5 w-5" /> : failed ? <AlertTriangle className="h-5 w-5" /> : <Database className="h-5 w-5" />}
        </span>
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            {ready ? t("The company's database is ready") : failed ? t("Some parts of the company's database could not be made")
              : t("Preparing the company's database")}
          </h4>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {ready ? `${tenantName} ${t("can be used now.")}`
              : failed ? t("Retry makes only the parts that failed. You can also close this and retry later from the Tenants page.")
                : t("Each part of MyTrade makes its tables in the company's own database. This takes up to a minute.")}
          </p>
        </div>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-xs text-slate-500 dark:text-gray-400">
          <span>{done} / {total} {t("done")}</span>
          <span className="font-mono">{db.databaseName}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800">
          <div className={`h-full rounded-full transition-all ${failed ? "bg-amber-500" : "bg-emerald-500"}`}
            style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
      </div>

      <ul className="grid gap-1.5 sm:grid-cols-2">
        {db.services.map((s) => (
          <li key={s.service} className="flex items-start gap-2 rounded-lg border border-slate-100 px-3 py-2 text-xs dark:border-gray-800">
            {s.error ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              : s.version ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                : <Loader2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 ${db.status === "PREPARING" ? "animate-spin" : ""}`} />}
            <span className="min-w-0">
              <span className="block font-medium text-slate-700 dark:text-gray-200">{t(SERVICE_LABELS[s.service] ?? s.service)}</span>
              {s.error && <span className="block break-words text-amber-700 dark:text-amber-300">{s.error}</span>}
            </span>
          </li>
        ))}
      </ul>

      {lost && <p className="text-xs text-amber-700 dark:text-amber-300">{t("Can't reach the server; still trying.")}</p>}

      <div className="flex justify-end gap-2">
        {failed && (
          <button type="button" className={SECONDARY_BUTTON} onClick={retry} disabled={retrying}>
            <RotateCw className={`me-1 inline h-4 w-4 ${retrying ? "animate-spin" : ""}`} />{t(retrying ? "Retrying..." : "Retry")}
          </button>
        )}
        <button type="button" className={ready ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={onDone}>
          {t(ready ? "Done" : "Close")}
        </button>
      </div>
    </div>
  );
}
