import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowDownIcon, ArrowUpIcon, PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import {
  CUSTOM_FIELDS_API, CUSTOM_RECORDS, CustomField, CustomFieldType, CustomRecord, FIELD_TYPES, fieldLabel, forgetCustomFields, tc,
} from "../../customfields/customFields";
import { askConfirm } from "../../Services/dialogs";
import LoadProblem from "../../components/common/LoadProblem";

// Settings → Custom fields (COM-5, backlog 7.1.8): company administrators.

const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

interface Draft {
  id: number | null;
  label: string;
  labelAr: string;
  type: CustomFieldType;
  choices: string;
  helpText: string;
  required: boolean;
  active: boolean;
}

const EMPTY: Draft = { id: null, label: "", labelAr: "", type: "TEXT", choices: "", helpText: "", required: false, active: true };

export default function CustomFieldsManager() {
  const [record, setRecord] = useState<CustomRecord>("CUSTOMER");
  const [fields, setFields] = useState<CustomField[] | null | "failed">(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    axios.get<CustomField[]>(CUSTOM_FIELDS_API).then((r) => setFields(Array.isArray(r.data) ? r.data : [])).catch(() => setFields("failed"));
  }, []);
  useEffect(() => load(), [load]);

  const all = Array.isArray(fields) ? fields : [];
  const shown = all.filter((f) => f.recordType === record);
  const changed = (list?: CustomField[]) => {
    forgetCustomFields();
    if (list) setFields(list);
    else load();
  };

  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      ToasterService.error(tc(failed), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const save = () => run(async () => {
    if (!draft) return;
    const body = {
      recordType: record, label: draft.label, labelAr: draft.labelAr, type: draft.type, helpText: draft.helpText,
      choices: draft.choices.split("\n"), required: draft.required, active: draft.active,
    };
    if (draft.id) await axios.put(`${CUSTOM_FIELDS_API}/${draft.id}`, body);
    else await axios.post(CUSTOM_FIELDS_API, body);
    ToasterService.success(tc("Field saved."));
    setDraft(null);
    changed();
  }, "The field could not be saved");

  const move = (f: CustomField, by: number) => run(async () => {
    changed((await axios.put<CustomField[]>(`${CUSTOM_FIELDS_API}/${f.id}/move`, null, { params: { by } })).data);
  }, "The field could not be saved");

  const remove = async (f: CustomField) => {
    if (!await askConfirm(tc("Remove the field {name}?", { name: f.label }), "Remove")) return;
    void run(async () => {
      await axios.delete(`${CUSTOM_FIELDS_API}/${f.id}`);
      ToasterService.success(tc("Field removed."));
      changed();
    }, "The field could not be removed");
  };

  const kind = (type: CustomFieldType) => tc(FIELD_TYPES.find((x) => x.type === type)?.label ?? type);

  return (
    <>
      <PageMeta title={tc("Custom fields")} description="The company's own fields on its records" />
      <PageBreadcrumb pageTitle="Custom fields" />
      <div className="w-full space-y-4 py-4">
        <div className="space-y-1">
          <p className="max-w-3xl text-sm text-slate-600 dark:text-gray-300">{tc("Your own fields on customers, documents and products. People fill them in on the record's details, and the report builder can show, filter and group by them.")}</p>
          <p className="max-w-3xl text-xs text-amber-700 dark:text-amber-300">{tc("Not for personal details such as ID numbers or addresses: privacy requests don't cover these fields.")}</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-[14rem_1fr]">
          <nav aria-label={tc("Records")} className={`${CARD} h-fit p-2`}>
            {CUSTOM_RECORDS.map((r) => {
              const count = all.filter((f) => f.recordType === r.record && f.active).length;
              return (
                <button key={r.record} type="button" aria-current={record === r.record ? "true" : undefined}
                  onClick={() => { setRecord(r.record); setDraft(null); }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-sm ${record === r.record ? "bg-cyan-50 font-semibold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "text-slate-700 hover:bg-slate-50 dark:text-gray-200 dark:hover:bg-[#222]"}`}>
                  <span>{tc(r.label)}</span>
                  {count > 0 && <span className="text-xs text-slate-500">{count}</span>}
                </button>
              );
            })}
          </nav>
          <section className={`${CARD} space-y-3 p-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{tc(CUSTOM_RECORDS.find((r) => r.record === record)!.label)}</h2>
              {!draft && <button type="button" className={PRIMARY_BUTTON} disabled={!Array.isArray(fields)} onClick={() => setDraft({ ...EMPTY })}><PlusIcon className="h-4 w-4" /> {tc("Add field")}</button>}
            </div>
            {fields === null ? <p className="text-sm text-slate-400">{tc("Loading…")}</p>
              : fields === "failed" ? <LoadProblem message={tc("The custom fields could not be loaded.")} onRetry={load} />
                : shown.length === 0 && !draft ? <p className="text-sm text-slate-500">{tc("No fields on these records yet.")}</p> : (
                  <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                    {shown.map((f, i) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <p className={`text-sm font-medium ${f.active ? "text-slate-800 dark:text-gray-100" : "text-slate-400 line-through"}`}>
                            {fieldLabel(f)}{f.labelAr && fieldLabel(f) !== f.labelAr ? <span className="font-normal text-slate-500"> · <bdi>{f.labelAr}</bdi></span> : null}
                          </p>
                          <p className="text-xs text-slate-500">
                            {[kind(f.type), f.type === "CHOICE" ? f.choices.join(", ") : null, f.required ? tc("Required") : null, f.active ? null : tc("Switched off")].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <span className="flex gap-1">
                          <button type="button" className={ROW_ICON_BUTTON} disabled={busy || i === 0} aria-label={tc("Move up")} title={tc("Move up")} onClick={() => void move(f, -1)}><ArrowUpIcon className="h-4 w-4" /></button>
                          <button type="button" className={ROW_ICON_BUTTON} disabled={busy || i === shown.length - 1} aria-label={tc("Move down")} title={tc("Move down")} onClick={() => void move(f, 1)}><ArrowDownIcon className="h-4 w-4" /></button>
                          <button type="button" className={ROW_ICON_BUTTON} disabled={busy} aria-label={tc("Edit")} title={tc("Edit")}
                            onClick={() => setDraft({ id: f.id, label: f.label, labelAr: f.labelAr ?? "", type: f.type, choices: f.choices.join("\n"), helpText: f.helpText ?? "", required: f.required, active: f.active })}>
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button type="button" className={ROW_ICON_BUTTON_DANGER} disabled={busy} aria-label={tc("Remove")} title={tc("Remove")} onClick={() => remove(f)}><TrashIcon className="h-4 w-4" /></button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
            {draft && (
              <form className="grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-2 dark:border-gray-800" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <h3 className="text-sm font-semibold text-slate-900 md:col-span-2 dark:text-white">{tc(draft.id ? "Edit field" : "Add field")}</h3>
                <div><label className={LABEL} htmlFor="cfm-label">{tc("Name")}</label><input id="cfm-label" className={INPUT} maxLength={80} value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></div>
                <div><label className={LABEL} htmlFor="cfm-label-ar">{tc("Name in Arabic")}</label><input id="cfm-label-ar" dir="rtl" className={INPUT} maxLength={80} value={draft.labelAr} onChange={(e) => setDraft({ ...draft, labelAr: e.target.value })} /></div>
                <div><label className={LABEL} htmlFor="cfm-type">{tc("Holds")}</label>
                  <select id="cfm-type" className={INPUT} value={draft.type} disabled={draft.id !== null} onChange={(e) => setDraft({ ...draft, type: e.target.value as CustomFieldType })}>
                    {FIELD_TYPES.map((x) => <option key={x.type} value={x.type}>{tc(x.label)}</option>)}
                  </select></div>
                <div><label className={LABEL} htmlFor="cfm-help">{tc("Hint under the field")}</label><input id="cfm-help" className={INPUT} maxLength={200} value={draft.helpText} onChange={(e) => setDraft({ ...draft, helpText: e.target.value })} /></div>
                {draft.type === "CHOICE" && (
                  <div className="md:col-span-2"><label className={LABEL} htmlFor="cfm-choices">{tc("Choices, one per line")}</label>
                    <textarea id="cfm-choices" rows={4} className={INPUT} value={draft.choices} onChange={(e) => setDraft({ ...draft, choices: e.target.value })} /></div>
                )}
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200"><input type="checkbox" checked={draft.required} onChange={(e) => setDraft({ ...draft, required: e.target.checked })} /> {tc("Must be filled in")}</label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> {tc("In use")}</label>
                <div className="flex justify-end gap-2 md:col-span-2">
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{tc("Cancel")}</button>
                  <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !draft.label.trim()}>{tc("Save")}</button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
