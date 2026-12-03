import React, { useState } from "react";
import * as XLSX from "xlsx";
import { ArrowDownTrayIcon, ArrowUpTrayIcon, CheckCircleIcon, ExclamationTriangleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { importApi, ImportProblem, ImportResult, ImportType } from "../../dataImport/importApi";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "./hrmsUi";
import { t } from "../../i18n/i18n";

// The employees import in common-service (docs/BULK-EMPLOYEE-UPLOAD-DESIGN.md)
const EMPLOYEES: ImportType = {
  type: "employees", title: "Employees", description: "", allowed: true, permission: "HRM:CREATE", columns: [],
  base: "/v1/api/common/import",
};

const saveBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

/**
 * Bulk add employees: download the template, upload it to check every row (nothing is saved), then add them all.
 * Employees, salaries and logins are saved together or not at all; the invites go out once everything is saved.
 */
const BulkEmployeeUploadDialog: React.FC<{ open: boolean; onClose: () => void; onAdded: () => void }> = ({ open, onClose, onAdded }) => {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<"template" | "check" | "add" | null>(null);

  if (!open) return null;

  const reset = () => {
    setFile(null);
    setResult(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const downloadTemplate = async () => {
    setBusy("template");
    try {
      saveBlob(await importApi.template(EMPLOYEES), "employees_template.xlsx");
    } catch (err) {
      ToasterService.error(apiError(err, t("The template could not be downloaded.")));
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    if (!file) return;
    setBusy("check");
    try {
      // The dialog shows the outcome itself (a check saves nothing)
      setResult(await importApi.check(EMPLOYEES, file, true));
    } catch (err) {
      ToasterService.error(apiError(err, t("The file could not be checked.")));
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (!file || !result) return;
    setBusy("add");
    try {
      const done = await importApi.run(EMPLOYEES, file, true);
      if (done.imported) {
        ToasterService.success((done.done ?? [])[0] ?? t("Employees added"), (done.done ?? []).slice(1).join(". "));
        onAdded();
        close();
      } else {
        // A step failed (e.g. a login): nothing was added; the problems say which row
        setResult(done);
      }
    } catch (err) {
      ToasterService.error(apiError(err, t("The employees were not added.")));
    } finally {
      setBusy(null);
    }
  };

  // The uploaded file again, with each row's problems in a last "Problems" column, to fix and upload again
  const downloadProblems = async () => {
    if (!file || !result) return;
    // Every cell as it was typed: a CSV isn't guessed into numbers, and dates stay dates (not Excel's day numbers)
    const csv = /\.csv$/i.test(file.name);
    const book = XLSX.read(await file.arrayBuffer(), { cellDates: true, raw: csv });
    const sheet = book.Sheets[book.SheetNames.includes("Data") ? "Data" : book.SheetNames[0]];
    const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const rows = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, { header: 1, defval: "", raw: true })
      .map((r) => r.map((v) => (v instanceof Date ? day(v) : v)));
    const byRow = new Map<number, string[]>();
    result.problems.forEach((p) => byRow.set(p.row, [...(byRow.get(p.row) ?? []), `${p.column ? `${p.column}: ` : ""}${p.message}`]));
    const out = rows.map((r, i) => (i === 0 ? [...r, "Problems"] : [...r, (byRow.get(i + 1) ?? []).join(" | ")]));
    const general = byRow.get(0);
    if (general) out.push([], [general.join(" | ")]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(out), "Data");
    XLSX.writeFile(wb, `${file.name.replace(/\.(xlsx|xls|csv)$/i, "")}_problems.xlsx`);
  };

  // Problems grouped by row (row 0 is the file as a whole)
  const grouped = new Map<number, ImportProblem[]>();
  (result?.problems ?? []).forEach((p) => grouped.set(p.row, [...(grouped.get(p.row) ?? []), p]));
  const rowName = (row: number) => {
    const r = result?.preview?.[row - 2];
    const first = r?.["First name"] ?? "";
    const last = r?.["Last name"] ?? "";
    return `${first} ${last}`.trim();
  };
  const ready = !!result && result.problemCount === 0 && !result.imported;

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true"
      aria-label={t("Bulk add employees")}>
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl dark:bg-[#191919]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-gray-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t("Bulk add employees")}</h3>
          <button type="button" onClick={close} aria-label={t("Close")} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#222222]">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700 dark:text-gray-300">
          <ol className="space-y-3">
            <li>
              <p className="font-semibold text-slate-900 dark:text-white">1. {t("Download the template")}</p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t("One row per new employee. Required columns are marked * and yellow; the Help sheet explains each column. Departments, designations and choices have drop-downs.")}
              </p>
              <button type="button" onClick={downloadTemplate} disabled={busy !== null} className={`${SECONDARY_BUTTON} mt-2`}>
                <ArrowDownTrayIcon className="h-4 w-4" /> {t("Download template")}
              </button>
            </li>
            <li>
              <p className="font-semibold text-slate-900 dark:text-white">2. {t("Upload the filled file to check it")}</p>
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("Every row is checked and nothing is saved yet.")}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input type="file" accept=".xlsx,.xls,.csv" aria-label={t("Employees file")}
                  onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }}
                  className="text-xs file:mr-3 file:rounded-md file:border-0 file:bg-cyan-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-cyan-700" />
                <button type="button" onClick={check} disabled={!file || busy !== null} className={SECONDARY_BUTTON}>
                  <ArrowUpTrayIcon className="h-4 w-4" /> {busy === "check" ? t("Checking…") : t("Check file")}
                </button>
              </div>
            </li>
          </ol>

          {result && result.problemCount > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-transparent">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-400">
                  <ExclamationTriangleIcon className="h-4 w-4" />
                  {result.problemCount} {result.problemCount === 1 ? t("problem") : t("problems")} · {t("nothing was added")}
                </p>
                <button type="button" onClick={downloadProblems} className="text-xs font-semibold text-rose-700 underline dark:text-rose-400">
                  {t("Download the file with its problems")}
                </button>
              </div>
              <ul className="max-h-64 space-y-1.5 overflow-y-auto text-xs">
                {[...grouped.entries()].sort((a, b) => a[0] - b[0]).map(([row, list]) => (
                  <li key={row}>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {row === 0 ? t("The file") : `${t("Row")} ${row}${rowName(row) ? ` (${rowName(row)})` : ""}`}
                    </span>
                    <ul className="ms-4 list-disc">
                      {list.map((p, i) => <li key={i}>{p.column ? <b>{p.column}: </b> : null}{p.message}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-600 dark:text-gray-400">{t("Fix the rows and upload the file again.")}</p>
            </div>
          )}

          {ready && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-transparent">
              <p className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircleIcon className="h-4 w-4" />
                {result!.rows} {result!.rows === 1 ? t("employee is ready to add") : t("employees are ready to add")}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="py-1 pe-3">{t("Employee")}</th>
                      <th className="py-1 pe-3">{t("Department")}</th>
                      <th className="py-1 pe-3">{t("Designation")}</th>
                      <th className="py-1 pe-3">{t("Location")}</th>
                      <th className="py-1 text-right">{t("Yearly CTC")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result!.preview.map((r, i) => (
                      <tr key={i} className="border-t border-emerald-100 dark:border-gray-800">
                        <td className="py-1 pe-3">{`${r["First name"] ?? ""} ${r["Last name"] ?? ""}`.trim()}</td>
                        <td className="py-1 pe-3">{r["Department"]}</td>
                        <td className="py-1 pe-3">{r["Designation"]}</td>
                        <td className="py-1 pe-3">{r["Location"]}</td>
                        <td className="py-1 text-right">{r["Yearly CTC"] ?? "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {result!.rows > result!.preview.length && (
                  <p className="mt-1 text-[11px] text-slate-500">{t("and")} {result!.rows - result!.preview.length} {t("more")}</p>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-gray-400">
                {t("All are added with a login and their salary, or none is. Each gets an email to set their password once everything is saved.")}
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-gray-800">
          <button type="button" onClick={close} className={SECONDARY_BUTTON}>{t("Cancel")}</button>
          <button type="button" onClick={add} disabled={!ready || busy !== null} className={PRIMARY_BUTTON}>
            {busy === "add" ? t("Adding…") : ready ? `${t("Add")} ${result!.rows} ${result!.rows === 1 ? t("employee") : t("employees")}` : t("Add employees")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BulkEmployeeUploadDialog;
