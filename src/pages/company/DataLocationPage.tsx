import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import axios from "axios";
import { AlertTriangle, CheckCircle2, Clock, MapPin, RefreshCw } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { errorText } from "../../access/accessApi";
import { formatDate, formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { OUTSIDE_SERVICE_LABELS } from "./outsideServiceLabels";
import { t } from "../../i18n/i18n";
import LoadProblem from "../../components/common/LoadProblem";

interface Place { main: boolean; country: string | null }
interface DataPlaces {
  ownDatabase: boolean;
  movingTo: Place | null;
  items: { kind: string; place: Place; central: boolean }[];
  /** deleteAfter and occurredAt: UTC, without an offset. */
  oldCopies: { files: boolean; place: Place; deleteAfter: string }[];
  outside: { service: string; allowed: boolean }[];
  ai: boolean;
  history: { action: string; occurredAt: string; summary: string | null }[];
}

const KINDS: Record<string, { label: string; what: string }> = {
  RECORDS: {
    label: "Business records",
    what: "Customers, vendors, products, sales, purchases, stock, invoices, accounts, employees, payroll, attendance and messages",
  },
  CUSTOM_FIELD_VALUES: { label: "Custom field values", what: "What people enter in the fields your company added" },
  FILES: { label: "Stored files", what: "Documents, photos, proofs of delivery, invoice PDFs, payslips and product pictures" },
  EXPORTS: { label: "Company data exports", what: "The ZIP files made in Company Settings" },
  PEOPLE: { label: "Users and sign-in", what: "Names, emails, roles, sign-in history and saved views" },
  AUDIT_LOG: { label: "Audit log", what: "Who did what, with values before and after a change" },
  COMPANY_DETAILS: { label: "Company details", what: "Address, tax numbers, branches, logo, document templates and settings" },
  LOGS: { label: "Technical logs", what: "For finding faults: user names, record numbers and page addresses, kept for about two weeks" },
};

const EVENTS: Record<string, string> = {
  COMPANY_DATA_MOVED: "Data moved",
  COMPANY_DATA_MOVE_STOPPED: "Move stopped",
  COMPANY_OLD_COPY_DELETED: "Old copy deleted",
};

/** "Saudi Arabia", "India (main server)", or only which server when the platform hasn't set its country. */
const placeText = (place: Place): string => {
  if (!place.country) return place.main ? t("Main server") : t("Another server, country not set");
  return place.main ? t("{country} (main server)", { country: t(place.country) }) : t(place.country);
};

/**
 * Settings → Data location (company administrators, data residency step 4): where each kind of the company's data is
 * kept, what stays central, what goes to services outside MyTrade, and copies a move left behind. Read-only.
 */
export default function DataLocationPage() {
  const [data, setData] = useState<DataPlaces | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData((await axios.get<DataPlaces>("/v1/api/user/company/data-places")).data);
      setError(null);
    } catch (err) {
      setError(errorText(err, t("Where your data is kept could not be loaded.")));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = (central: boolean) => (data?.items ?? []).filter((item) => item.central === central).map((item) => (
    <li key={item.kind} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5">
      <span className="min-w-0 flex-1 basis-56">
        <span className="block text-sm font-medium text-slate-800 dark:text-gray-100">{t(KINDS[item.kind]?.label ?? item.kind)}</span>
        {KINDS[item.kind] && <span className="block text-[11px] text-slate-500 dark:text-gray-400">{t(KINDS[item.kind].what)}</span>}
      </span>
      <span className="inline-flex items-center gap-1 text-sm text-slate-700 dark:text-gray-200">
        <MapPin className={`h-3.5 w-3.5 ${item.place.main ? "text-slate-400" : "text-cyan-600"}`} />{placeText(item.place)}
      </span>
    </li>
  ));

  const allowed = (data?.outside ?? []).filter((s) => s.allowed);
  const off = (data?.outside ?? []).filter((s) => !s.allowed);
  const names = (list: DataPlaces["outside"]) => list.map((s) => t(OUTSIDE_SERVICE_LABELS[s.service] ?? s.service)).join(", ");

  const oldCopyText = (copy: DataPlaces["oldCopies"][number]): string => {
    const values = { place: placeText(copy.place), date: formatDate(`${copy.deleteAfter}Z`) };
    if (new Date(`${copy.deleteAfter}Z`) <= new Date()) {
      return t(copy.files ? "Files still in: {place}. They are deleted tonight." : "Records still in: {place}. They are deleted tonight.", values);
    }
    return t(copy.files ? "Files from before the move, in: {place}. Deleted after {date}."
      : "Records from before the move, in: {place}. Deleted after {date}.", values);
  };

  return (
    <>
      <PageMeta title={t("Data location")} description="Where your company's data is kept" />
      <PageBreadcrumb
        pageTitle="Data location"
        actions={
          <button type="button" className={`${SECONDARY_BUTTON} inline-flex items-center gap-1.5`} onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />{t("Refresh")}
          </button>
        }
      />

      <div className={PAGE_BODY}>
        {error && !data && <LoadProblem message={error} onRetry={load} size="page" card />}
        {error && data && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
          </div>
        )}
        {data?.movingTo && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900 dark:border-cyan-900/50 dark:bg-cyan-500/10 dark:text-cyan-200">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {t("Your data is being moved to: {place}. Until that is finished it stays where this page says, and nobody can change it.",
                { place: placeText(data.movingTo) })}
            </span>
          </div>
        )}

        {data && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className={`${CARD} p-4`}>
              <h3 className={`${CARD_TITLE} mb-1`}>{t("Your business data")}</h3>
              <p className="text-[11px] text-slate-500 dark:text-gray-400">
                {t(data.ownDatabase ? "Your company has a database of its own."
                  : "Kept in a database that several companies share; each sees only its own data.")}
              </p>
              <ul className="divide-y divide-slate-100 dark:divide-gray-800">{rows(false)}</ul>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-gray-400">{t("To have it kept in another country, contact your provider.")}</p>
            </section>

            <section className={`${CARD} p-4`}>
              <h3 className={`${CARD_TITLE} mb-1`}>{t("Always on the main server")}</h3>
              <p className="text-[11px] text-slate-500 dark:text-gray-400">
                {t("The same for every company, whatever country its business data is in.")}
              </p>
              <ul className="divide-y divide-slate-100 dark:divide-gray-800">{rows(true)}</ul>
            </section>

            <section className={`${CARD} p-4`}>
              <h3 className={`${CARD_TITLE} mb-2`}>{t("Sent outside MyTrade")}</h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-gray-200">
                <li>{t("Email always goes through a mail provider, and e-invoices and tax returns to the government portals you set up.")}</li>
                <li>{t(data.ai ? "AI is on: what it is asked to read goes to Anthropic (Claude)." : "AI is off: nothing goes to it.")}</li>
                {allowed.length > 0 && <li>{t("Allowed, and used only if set up: {services}.", { services: names(allowed) })}</li>}
                {off.length > 0 && <li>{t("Switched off: {services}.", { services: names(off) })}</li>}
              </ul>
              <Link to="/company-settings" className="mt-2 inline-block text-xs text-cyan-700 hover:underline dark:text-cyan-300">
                {t("Change in Company Settings")}
              </Link>
            </section>

            <section className={`${CARD} p-4`}>
              <h3 className={`${CARD_TITLE} mb-2`}>{t("Copies and backups")}</h3>
              {data.oldCopies.length === 0 ? (
                <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />{t("No old copy from a move is left on a server.")}
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-gray-200">
                  {data.oldCopies.map((copy, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" /><span>{oldCopyText(copy)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11px] text-slate-500 dark:text-gray-400">
                {t("Each server has its own backups. Backups made before a move still hold your data until they expire. Your provider can tell you where they are and how long they are kept.")}
              </p>

              {data.history.length > 0 && (
                <>
                  <h4 className="mb-1 mt-4 text-xs font-semibold text-slate-700 dark:text-gray-200">{t("Moves so far")}</h4>
                  <ul className="space-y-1.5">
                    {data.history.map((event, i) => (
                      <li key={i} className="text-xs text-slate-700 dark:text-gray-200">
                        <span className="text-slate-500 dark:text-gray-400">{formatDateTime(`${event.occurredAt}Z`)}</span>
                        {" · "}{t(EVENTS[event.action] ?? event.action)}
                        {event.summary && <span className="block text-[11px] text-slate-500 dark:text-gray-400" dir="auto">{event.summary}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
