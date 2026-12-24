import { Fragment, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";
import { AlertTriangle, Download, FileText, Save } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { usePermissions } from "../../access/usePermissions";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { apiError, apiFieldErrors } from "../../utils/apiError";
import { formatMoney, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON, TOOL_BUTTON } from "./hrmsUi";
import MonthSwitcher from "../../components/common/MonthSwitcher";
import { WpsAgentCard, WpsOverview, WpsRunFiles } from "./WpsAgent";
import QatarBankInput from "./QatarBankInput";
import { defaultPayrollCountry } from "./gulfPayroll";

const API = "/v1/api/payroll/gulf";

interface Settings {
  uaeEmployerId: string | null;
  uaeAgentRoutingCode: string | null;
  uaeEmployerReference: string | null;
  saEstablishmentNumber: string | null;
  saGosiNumber: string | null;
  qaEstablishmentId: string | null;
  qaPayerEstablishmentId: string | null;
  qaPayerQid: string | null;
  qaBankShortName: string | null;
  qaIban: string | null;
}

interface RunFiles {
  batchReference: string;
  month: string;
  uaeEmployees: number;
  uaeTotal: number;
  wpsProblems: string[];
  saudiEmployees: number;
  saudiTotal: number;
  mudadProblems: string[];
  qatarEmployees: number;
  qatarTotal: number;
  qatarProblems: string[];
  qatarWarnings: string[];
}

type FileKind = "wps" | "mudad" | "qatar-wps";
const FILE_TYPES: Record<FileKind, string> = {
  wps: "text/plain",
  mudad: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "qatar-wps": "text/csv;charset=utf-8",
};

// The countries this page pays in, with the scheme and ID their pension and social insurance contributions go by
const SCHEMES = {
  SA: { button: "Saudi Arabia (GOSI)", id: "ID / Iqama", file: "GOSI" },
  AE: { button: "UAE (GPSSA / ADPF)", id: "Emirates ID", file: "GPSSA" },
  QA: { button: "Qatar (GRSIA)", id: "Qatar ID", file: "GRSIA" },
} as const;
type SchemeCountry = keyof typeof SCHEMES;

interface ContributionRow {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  nationality: string | null;
  idNumber: string | null;
  insuranceNumber: string | null;
  scheme: string;
  currency: string;
  wage: number;
  parts: Record<string, number>;
  employee: number;
  employer: number;
  approximate: boolean;
}

interface ContributionReport {
  month: string;
  countryCode: string;
  rows: ContributionRow[];
  totals: Record<string, number>;
}

const EMPTY: Settings = {
  uaeEmployerId: "", uaeAgentRoutingCode: "", uaeEmployerReference: "", saEstablishmentNumber: "", saGosiNumber: "",
  qaEstablishmentId: "", qaPayerEstablishmentId: "", qaPayerQid: "", qaBankShortName: "", qaIban: "",
};
const INPUT = "h-8 w-full rounded-lg border border-gray-300 px-2.5 text-xs dark:border-gray-700 dark:bg-[#222222] dark:text-white";

// Errors of a file download arrive as a Blob; read the server's message out of it
const downloadError = async (error: unknown, fallback: string) => {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text());
      return body.message || body.error || fallback;
    } catch {
      return fallback;
    }
  }
  return apiError(error, fallback);
};

const save = (data: BlobPart, name: string, type: string) => {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/** UAE and Qatar WPS salary files and Saudi Mudad files per payroll run, the month's GOSI / GPSSA / GRSIA contributions, and the company's registrations. */
export default function GulfPayFilesPage() {
  const { canUpdate, canExport, canApprove } = usePermissions();
  const { access } = useContext(AuthContext);
  // A Super Admin working across all tenants has no company here: registrations and pay files belong to one
  const platformWide = access.superAdmin && !getSelectedTenant();
  // ?month=2026-11 from an alert or the filings desk
  const [params] = useSearchParams();
  const [month, setMonth] = useState(() => {
    const asked = params.get("month") ?? "";
    const now = todayIso().slice(0, 7);
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= now ? asked : now;
  });
  const [settings, setSettings] = useState<Settings>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [runs, setRuns] = useState<RunFiles[]>([]);
  // The company's own country, until another is picked; its profile may arrive after the page
  const own = defaultPayrollCountry();
  const [picked, setPicked] = useState<SchemeCountry | null>(null);
  const country = picked ?? (own in SCHEMES ? own as SchemeCountry : "SA");
  const [report, setReport] = useState<ContributionReport | null>(null);
  const [busy, setBusy] = useState("");
  const [wps, setWps] = useState<WpsOverview | null>(null);

  useEffect(() => {
    if (platformWide) return;
    axios.get<Settings>(`${API}/settings`).then((r) => setSettings({ ...EMPTY, ...r.data }), () => undefined);
  }, [platformWide]);

  const loadRuns = useCallback(() => {
    if (platformWide) return;
    axios.get<RunFiles[]>(`${API}/runs`, { params: { month } })
      .then((r) => setRuns(r.data), (e) => ToasterService.error(apiError(e, "The payroll runs could not be loaded")));
  }, [month, platformWide]);
  useEffect(loadRuns, [loadRuns]);

  const loadWps = useCallback(() => {
    if (platformWide) return;
    // Without it the page still makes the files
    axios.get<WpsOverview>(`${API}/wps-agent`, { params: { month } }).then((r) => setWps(r.data), () => setWps(null));
  }, [month, platformWide]);
  useEffect(loadWps, [loadWps]);

  useEffect(() => {
    if (platformWide) return;
    axios.get<ContributionReport>(`${API}/contributions`, { params: { month, country } })
      .then((r) => setReport(r.data), (e) => ToasterService.error(apiError(e, "The contributions could not be loaded")));
  }, [month, country, platformWide]);

  const saveSettings = async () => {
    setSaving(true);
    setErrors({});
    try {
      const { data } = await axios.put<Settings>(`${API}/settings`, settings);
      setSettings({ ...EMPTY, ...data });
      ToasterService.success("Registrations saved");
      loadRuns();
    } catch (error) {
      setErrors(apiFieldErrors(error));
      ToasterService.error(apiError(error, "The registrations were not saved"));
    } finally {
      setSaving(false);
    }
  };

  const download = async (kind: FileKind, run: RunFiles) => {
    setBusy(`${kind}-${run.batchReference}`);
    try {
      const response = await axios.get(`${API}/${kind}/${run.batchReference}`, { responseType: "blob" });
      const name = /filename="?([^";]+)"?/.exec(String(response.headers["content-disposition"] ?? ""))?.[1]
        ?? { wps: `${run.batchReference}.SIF`, mudad: `mudad_${run.batchReference}.xlsx`, "qatar-wps": `SIF_${run.batchReference}.csv` }[kind];
      save(response.data, name, FILE_TYPES[kind]);
    } catch (error) {
      ToasterService.error(await downloadError(error, "The file could not be made"));
    } finally {
      setBusy("");
    }
  };

  const downloadWps = async (path: string, name: string) => {
    try {
      const response = await axios.get(`${API}${path}`, { responseType: "blob" });
      save(response.data, name, "application/octet-stream");
    } catch (error) {
      ToasterService.error(await downloadError(error, "The file could not be downloaded"));
    }
  };

  // Employee shares, then the employer's
  const partNames = Array.from(new Set((report?.rows ?? []).flatMap((row) => Object.keys(row.parts))))
    .sort((a, b) => Number(a.includes("(employer)")) - Number(b.includes("(employer)")) || a.localeCompare(b));
  const exportContributions = () => {
    if (!report?.rows.length) return ToasterService.warning("Nothing to export");
    const sheet = XLSX.utils.json_to_sheet(report.rows.map((row) => ({
      "Employee code": row.employeeCode,
      Employee: row.employeeName,
      Nationality: row.nationality ?? "",
      [SCHEMES[country].id]: row.idNumber ?? "",
      ...(country === "SA" ? { "GOSI number": row.insuranceNumber ?? "" } : {}),
      Scheme: row.scheme,
      "Contribution wage": Number(row.wage),
      ...Object.fromEntries(partNames.map((part) => [part, Number(row.parts[part] ?? 0)])),
      "Employee total": Number(row.employee),
      "Employer total": Number(row.employer),
      Currency: row.currency,
    })));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, SCHEMES[country].file);
    XLSX.writeFile(book, `${SCHEMES[country].file}_contributions_${month}.xlsx`);
  };

  const field = (key: keyof Settings, label: string, hint?: string) => (
    <div>
      <label className="mb-0.5 block text-xs font-semibold text-gray-700 dark:text-gray-300">{t(label)}</label>
      <input value={settings[key] ?? ""} disabled={!canUpdate} dir="ltr" aria-label={t(label)}
        onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.value }))}
        className={`${INPUT} ${errors[key] ? "border-red-500" : ""}`} />
      {errors[key] ? <p className="mt-0.5 text-[10px] text-red-600">{t(errors[key])}</p>
        : hint && <p className="mt-0.5 text-[10px] text-gray-500">{t(hint)}</p>}
    </div>
  );

  const problems = (list: string[]) => list.length > 0 && (
    <ul className="mt-1 space-y-0.5 text-[10px] text-amber-700">
      {list.map((p) => <li key={p} className="flex gap-1"><AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />{p}</li>)}
    </ul>
  );

  const registrations: Record<SchemeCountry, ReactNode> = {
    AE: (
      <>
        {field("uaeEmployerId", "UAE: MOHRE establishment ID", "13 digits; names the WPS file")}
        {field("uaeAgentRoutingCode", "UAE: WPS agent routing code", "The bank or exchange house that pays the salaries, 9 digits")}
        {field("uaeEmployerReference", "UAE: reference on the file (optional)")}
      </>
    ),
    SA: (
      <>
        {field("saEstablishmentNumber", "KSA: labour office establishment number", "e.g. 1-1234567, for Mudad")}
        {field("saGosiNumber", "KSA: GOSI establishment number")}
      </>
    ),
    QA: (
      <>
        {field("qaEstablishmentId", "Qatar: establishment ID", "On the computer card, 7 or 8 digits; names the salary file")}
        <div>
          <label htmlFor="company-bank-short-name" className="mb-0.5 block text-xs font-semibold text-gray-700 dark:text-gray-300">{t("Qatar: bank that pays the salaries")}</label>
          <QatarBankInput id="company-bank-short-name" value={settings.qaBankShortName ?? ""} disabled={!canUpdate}
            onChange={(value) => setSettings((s) => ({ ...s, qaBankShortName: value }))}
            className={`${INPUT} ${errors.qaBankShortName ? "border-red-500" : ""}`} />
          {errors.qaBankShortName ? <p className="mt-0.5 text-[10px] text-red-600">{t(errors.qaBankShortName)}</p>
            : <p className="mt-0.5 text-[10px] text-gray-500">{t("Its short name in WPS, e.g. QNB")}</p>}
        </div>
        {field("qaIban", "Qatar: IBAN the salaries are paid from", "As registered with the bank for WPS")}
        {field("qaPayerEstablishmentId", "Qatar: payer's establishment ID (optional)", "Only when another company pays the salaries")}
        {field("qaPayerQid", "Qatar: payer's Qatar ID (optional)", "Only when a person's own account pays them")}
      </>
    ),
  };
  // The company's own country first
  const countries = (["AE", "SA", "QA"] as SchemeCountry[]).sort((a, b) => Number(b === own) - Number(a === own));
  // The UAE agent's server means nothing to a company that pays nobody there
  const paysInUae = own === "AE" || Boolean(settings.uaeEmployerId) || wps?.connection.connected || (wps?.unread.length ?? 0) > 0
    || runs.some((run) => run.uaeEmployees > 0);

  return (
    <>
      <PageMeta title={t("Gulf Pay Files")} description="UAE and Qatar WPS salary files, Saudi Mudad files and GOSI / GPSSA / GRSIA contributions" />
      <PageBreadcrumb
        pageTitle="Gulf Pay Files"
        actions={<MonthSwitcher value={month} onChange={setMonth} max={todayIso().slice(0, 7)} ariaLabel={t("Payroll month")} />}
      />
      {platformWide ? (
        <div className={PAGE_BODY}>
          <section className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
            <h3 className={CARD_TITLE}>{t("Pick a company")}</h3>
            <p className="mt-2">{t("Gulf pay files and company registrations belong to one company. Choose it in \"Working in\" at the top to see and edit them.")}</p>
          </section>
        </div>
      ) : (
      <div className={`${PAGE_BODY} space-y-4`}>
        <section className={`${CARD} p-4`}>
          <h3 className={CARD_TITLE}>{t("Company registrations")}</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map((code) => <Fragment key={code}>{registrations[code]}</Fragment>)}
          </div>
          {canUpdate && (
            <div className="mt-3 flex justify-end">
              <button type="button" onClick={saveSettings} disabled={saving} className={PRIMARY_BUTTON}>
                <Save className="h-4 w-4" />{t(saving ? "Saving..." : "Save")}
              </button>
            </div>
          )}
        </section>

        <section className={`${CARD} p-4`}>
          <h3 className={CARD_TITLE}>{t("Salary files by payroll run")}</h3>
          {runs.length === 0 ? (
            <p className="mt-2 text-xs text-gray-500">{t("No payroll has been run for this month yet.")}</p>
          ) : (
            <div className="mt-3 space-y-3">
              {runs.map((run) => (
                <div key={run.batchReference} className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-3 md:grid-cols-[180px_repeat(auto-fit,minmax(260px,1fr))] dark:border-[#2a2a2a]">
                  <div className="text-xs font-semibold text-gray-900 dark:text-white" dir="ltr">{run.batchReference}</div>
                  {run.uaeEmployees + run.saudiEmployees + run.qatarEmployees === 0 && (
                    <div className="text-xs text-gray-500">{t("Nobody in this run is paid in the UAE, Saudi Arabia or Qatar.")}</div>
                  )}
                  {run.uaeEmployees > 0 && <div className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("UAE (WPS)")}: {run.uaeEmployees} · <span dir="ltr">{formatMoney(run.uaeTotal, { currency: "AED" })}</span></span>
                      {canExport && (
                        <button type="button" className={TOOL_BUTTON} disabled={run.wpsProblems.length > 0 || busy !== ""}
                          onClick={() => download("wps", run)}>
                          <FileText className="h-3.5 w-3.5" />{t("WPS file (SIF)")}
                        </button>
                      )}
                    </div>
                    {problems(run.wpsProblems)}
                    {wps && (
                      <WpsRunFiles run={run} files={wps.files.filter((f) => f.batchReference === run.batchReference)} connection={wps.connection}
                        canSend={canApprove} canExport={canExport} onDownload={downloadWps} onChanged={() => { loadRuns(); loadWps(); }} />
                    )}
                  </div>}
                  {run.saudiEmployees > 0 && <div className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("Saudi Arabia (Mudad)")}: {run.saudiEmployees} · <span dir="ltr">{formatMoney(run.saudiTotal, { currency: "SAR" })}</span></span>
                      {canExport && (
                        <button type="button" className={TOOL_BUTTON} disabled={run.mudadProblems.length > 0 || busy !== ""}
                          onClick={() => download("mudad", run)}>
                          <Download className="h-3.5 w-3.5" />{t("Mudad file")}
                        </button>
                      )}
                    </div>
                    {problems(run.mudadProblems)}
                  </div>}
                  {run.qatarEmployees > 0 && <div className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span>{t("Qatar (WPS)")}: {run.qatarEmployees} · <span dir="ltr">{formatMoney(run.qatarTotal, { currency: "QAR" })}</span></span>
                      {canExport && (
                        <button type="button" className={TOOL_BUTTON} disabled={run.qatarProblems.length > 0 || busy !== ""}
                          onClick={() => download("qatar-wps", run)}>
                          <FileText className="h-3.5 w-3.5" />{t("WPS file (CSV)")}
                        </button>
                      )}
                    </div>
                    {problems(run.qatarProblems)}
                    {problems(run.qatarWarnings)}
                  </div>}
                </div>
              ))}
              {runs.some((run) => run.saudiEmployees > 0) && (
                <p className="text-[10px] text-gray-500">
                  {t("The Mudad workbook follows the usual payroll upload columns; check them against your Mudad template.")}
                </p>
              )}
              {runs.some((run) => run.qatarEmployees > 0) && (
                <p className="text-[10px] text-gray-500">
                  {t("Qatar: a month's wages fall due on the 1st of the next month and must be paid through WPS within seven days. Send the file to the bank as it is: saving it in Excel changes the account numbers.")}
                </p>
              )}
            </div>
          )}
        </section>

        {wps && paysInUae && <WpsAgentCard overview={wps} canExport={canExport} onDownload={downloadWps} onChanged={loadWps} />}

        <section className={`${CARD} p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={CARD_TITLE}>{t("Pension and social insurance")}</h3>
            <div className="flex items-center gap-2">
              {countries.map((code) => (
                <button key={code} type="button" onClick={() => setPicked(code)}
                  className={country === code ? PRIMARY_BUTTON.replace("px-4 py-2 text-sm", "px-3 py-1 text-xs") : SECONDARY_BUTTON.replace("px-4 py-2 text-sm", "px-3 py-1 text-xs")}>
                  {t(SCHEMES[code].button)}
                </button>
              ))}
              {canExport && (
                <button type="button" onClick={exportContributions} className={TOOL_BUTTON}>
                  <Download className="h-3.5 w-3.5" />{t("Export Excel")}
                </button>
              )}
            </div>
          </div>
          {!report?.rows.length ? (
            <p className="mt-2 text-xs text-gray-500">{t("No contributions for this month.")}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-start text-[10px] uppercase tracking-wide text-gray-500 dark:border-[#2a2a2a]">
                    <th className="py-2 text-start">{t("Employee")}</th>
                    <th className="py-2 text-start">{t(SCHEMES[country].id)}</th>
                    <th className="py-2 text-end">{t("Contribution wage")}</th>
                    {partNames.map((part) => <th key={part} className="py-2 text-end">{t(part)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.employeeId} className="border-b border-gray-100 dark:border-[#2a2a2a]">
                      <td className="py-2">
                        <div className="font-semibold text-gray-900 dark:text-white">{row.employeeName}</div>
                        <div className="text-[10px] text-gray-500">{row.employeeCode} · {row.scheme}{row.approximate ? ` · ${t("Approximate")}` : ""}</div>
                      </td>
                      <td className="py-2" dir="ltr">{row.idNumber ?? "—"}</td>
                      <td className="py-2 text-end" dir="ltr">{formatMoney(row.wage, { currency: row.currency })}</td>
                      {partNames.map((part) => (
                        <td key={part} className="py-2 text-end" dir="ltr">{row.parts[part] != null ? formatMoney(row.parts[part], { currency: row.currency }) : "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="py-2" colSpan={3}>{t("Total")}</td>
                    {partNames.map((part) => (
                      <td key={part} className="py-2 text-end" dir="ltr">
                        {formatMoney(report.totals[part] ?? 0, { currency: report.rows[0]?.currency })}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      </div>
      )}
    </>
  );
}
