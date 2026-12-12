import { useState } from "react";
import { Database, X } from "lucide-react";
import { CompanyDatabase, companyDatabasesApi } from "../../platform/companyDatabasesApi";
import { CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

/*
 * Tenants page: move a company that works in the shared database into a database of its own (OPS-4 step 6).
 */

interface Props {
  tenantId: string;
  tenantName: string;
  /** The last move stopped (MOVE_FAILED): why. */
  lastError?: string | null;
  onClose: () => void;
  onStarted: (db: CompanyDatabase) => void;
}

export default function MoveCompanyDialog({ tenantId, tenantName, lastError, onClose, onStarted }: Props) {
  const [starting, setStarting] = useState(false);

  const start = async () => {
    setStarting(true);
    try {
      onStarted(await companyDatabasesApi.move(tenantId));
    } catch {
      // the toast says why
    } finally {
      setStarting(false);
    }
  };

  return (
    <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div data-overlay-panel className={`${CARD} w-full max-w-lg space-y-4 p-5`} role="dialog" aria-labelledby="move-company-title">
        <div className="flex items-center justify-between">
          <h3 id="move-company-title" className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
            <Database className="h-4 w-4 text-cyan-600" />{t("Move to own database")}: {tenantName}
          </h3>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <ul className="list-disc space-y-1.5 ps-5 text-xs text-slate-600 dark:text-gray-300">
          <li>{t("For a few minutes the company's people can look at everything but not change anything, and its scheduled jobs wait.")}</li>
          <li>{t("Its data is copied into a database of its own and every table is counted and compared. Any difference stops the move: the new database is removed and the company carries on in the shared database as before.")}</li>
          <li>{t("Its old rows stay in the shared database for 30 days, then are deleted.")}</li>
          <li>{t("Do it at a quiet hour for the company.")}</li>
        </ul>
        {lastError && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-500/10 dark:text-amber-200">
            {t("Last time:")} {lastError}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Cancel")}</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={starting} onClick={start}>{t(starting ? "Starting..." : "Move now")}</button>
        </div>
      </div>
    </div>
  );
}
