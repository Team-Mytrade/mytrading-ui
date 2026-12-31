import { useEffect, useState } from "react";
import { AlertTriangle, Database, Trash2, X } from "lucide-react";
import { CompanyDatabase, DatabaseServer, canTakeCompany, companyDatabasesApi } from "../../platform/companyDatabasesApi";
import { formatDate } from "../../company/format";
import { CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

/*
 * Tenants page: move a company that works in the shared database into a database of its own (OPS-4 step 6), or its own
 * database to another server (data residency step 2); and delete what the last move left behind.
 */

interface Props {
  tenantId: string;
  tenantName: string;
  /** Not there, or MOVE_FAILED: the company works in the shared database. READY: in its own. */
  db?: CompanyDatabase;
  onClose: () => void;
  onChanged: (db: CompanyDatabase) => void;
}

const MAIN = "";
const placeName = (server: string | null, country: string | null | undefined) =>
  server ? (country ? `${t(country)} (${server})` : server) : t("Main server");

export default function MoveCompanyDialog({ tenantId, tenantName, db, onClose, onChanged }: Props) {
  const own = db?.status === "READY";
  const [busy, setBusy] = useState(false);
  const [servers, setServers] = useState<DatabaseServer[]>([]);
  const [target, setTarget] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    companyDatabasesApi.servers().then(setServers).catch(() => setServers([]));
  }, []);

  // Where it can go: the main server or another one, but not where it is
  const places = servers.filter((s) => !own || db.filesElsewhere || (s.name ?? MAIN) !== (db.server ?? MAIN));
  const chosen = target ?? (own ? places.find(canTakeCompany)?.name ?? MAIN : MAIN);
  const place = places.find((s) => (s.name ?? MAIN) === chosen);
  const canMove = place ? canTakeCompany(place) : !own;
  const onlyFiles = own && chosen === (db.server ?? MAIN);
  const oldCopies = own ? db.oldCopies ?? [] : [];

  const run = async (work: () => Promise<CompanyDatabase>) => {
    setBusy(true);
    try {
      onChanged(await work());
    } catch {
      // the toast says why
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const title = own ? "Move to another server" : "Move to own database";
  return (
    <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div data-overlay-panel className={`${CARD} max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto p-5`} role="dialog" aria-labelledby="move-company-title">
        <div className="flex items-center justify-between">
          <h3 id="move-company-title" className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
            <Database className="h-4 w-4 text-cyan-600" />{t(title)}: {tenantName}
          </h3>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>

        {own && <p className="text-xs text-slate-600 dark:text-gray-300">{t("Its database is on:")} <b>{placeName(db.server, db.serverCountry)}</b></p>}
        {(own ? places.length > 0 : places.length > 1) && (
          <div>
            <label className={LABEL} htmlFor="move-server">{t("Move to")}</label>
            <select id="move-server" className={INPUT} value={chosen} onChange={(e) => setTarget(e.target.value)}>
              {places.map((s) => (
                <option key={s.name ?? MAIN} value={s.name ?? MAIN} disabled={!canTakeCompany(s)}>
                  {placeName(s.name, s.country)}{canTakeCompany(s) ? "" : ` · ${t("can't be reached now")}`}
                </option>
              ))}
            </select>
            {place?.slow && (
              <p className="mt-1 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {t("This server is far away: the company's pages will be slow.")} ({place.milliseconds} ms)
              </p>
            )}
            {place?.name && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
                {t("Another server holds the business records and custom field values in a database of the company's own. Users, sign-in and the audit log stay on the main server.")}{" "}
                {t(place.files === "OK" ? "Its stored files are kept there too." : place.files === "UNREACHABLE" ? "The folder for stored files there can't be reached now." : "Its stored files stay on the main server.")}
              </p>
            )}
          </div>
        )}

        {onlyFiles && places.length > 0 && (
          <p className="text-xs text-slate-600 dark:text-gray-300">{t("Its database is there already: only its stored files are moved.")}</p>
        )}
        {(!own || places.length > 0) && (
          <ul className="list-disc space-y-1.5 ps-5 text-xs text-slate-600 dark:text-gray-300">
            <li>{t("For a few minutes the company's people can look at everything but not change anything, and its scheduled jobs wait.")}</li>
            {own ? (
              <>
                <li>{t("Every table is copied, counted and compared. Any difference stops the move and the company carries on where it is.")}</li>
                <li>{t("The old copy stays on the server it left for 30 days, then is deleted.")}</li>
              </>
            ) : (
              <>
                <li>{t("Its data is copied into a database of its own and every table is counted and compared. Any difference stops the move: the new database is removed and the company carries on in the shared database as before.")}</li>
                <li>{t("Its old rows stay in the shared database for 30 days, then are deleted.")}</li>
              </>
            )}
            <li>{t("Do it at a quiet hour for the company.")}</li>
          </ul>
        )}
        {db?.error && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-500/10 dark:text-amber-200">
            {t("Last time:")} {db.error}
          </p>
        )}

        {oldCopies.length > 0 && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-gray-700">
            <p className="font-semibold text-slate-700 dark:text-gray-200">{t("Old copy of its data")}</p>
            {oldCopies.map((c) => (
              <p key={c.shared ? "shared" : c.files ? "files" : "database"} className="text-slate-600 dark:text-gray-300">
                {c.shared ? t("Rows in the shared database") : placeName(c.server, c.serverCountry)}{c.files ? ` · ${t("Stored files")}` : ""} · {t("deleted by itself after")} {formatDate(`${c.deleteAfter}Z`)}
              </p>
            ))}
            {confirming ? (
              <div className="space-y-2">
                <p className="text-red-700 dark:text-red-300">
                  {t("Delete the old copy now? This can't be undone. Check first that the company works well where it is now.")}
                </p>
                <div className="flex gap-2">
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setConfirming(false)}>{t("Keep it")}</button>
                  <button type="button" className={`${SECONDARY_BUTTON} !text-red-700 dark:!text-red-300`} disabled={busy} onClick={() => run(() => companyDatabasesApi.deleteOldCopies(tenantId))}>
                    {t(busy ? "Deleting..." : "Delete the old copy")}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setConfirming(true)}>
                <Trash2 className="h-4 w-4" />{t("Delete the old copy now")}
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t(own && !places.length ? "Close" : "Cancel")}</button>
          {(!own || places.length > 0) && (
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !canMove}
              onClick={() => run(() => companyDatabasesApi.move(tenantId, chosen || null))}>{t(busy ? "Starting..." : "Move now")}</button>
          )}
        </div>
      </div>
    </div>
  );
}