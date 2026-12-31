import { type CSSProperties, useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { AuthContext } from "../context/AuthContext";
import { hasPermission, pageDenied } from "../access/access";
import { DrawerFields, DrawerSection } from "../components/common/DrawerParts";
import { fieldsPerRow } from "../components/common/fieldsPerRow";
import "../styles/RecordDetailDrawer.css";
import { ToasterService } from "../Services/ToasterService";
import { errorText } from "../access/accessApi";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { CUSTOM_FIELDS_API, CUSTOM_RECORDS, CustomField, CustomRecord, CustomValues, fieldLabel, shownValue, tc, useCustomFields } from "./customFields";

const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

function Input({ field, value, onChange }: { field: CustomField; value: string; onChange: (value: string) => void }) {
  const id = `cf-${field.id}`;
  if (field.type === "LONG_TEXT") return <textarea id={id} rows={3} maxLength={2000} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} />;
  if (field.type === "YES_NO" || field.type === "CHOICE") {
    const choices = field.type === "YES_NO" ? ["true", "false"] : field.choices.includes(value) || !value ? field.choices : [...field.choices, value];
    return (
      <select id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {choices.map((c) => <option key={c} value={c}>{field.type === "YES_NO" ? shownValue(field, c) : c}</option>)}
      </select>
    );
  }
  return <input id={id} type={field.type === "DATE" ? "date" : field.type === "NUMBER" ? "number" : "text"} step="any" maxLength={250} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/** One field's input, as on a record's details (8.6.2: what a deal's stage asks for, filled in before the move). */
export const CustomFieldInput = Input;

/** A record's custom fields in its details, with Edit by the person's rights; nothing when the record has none. */
export default function CustomFieldsPanel({ record, id }: { record: CustomRecord; id?: number | string | null }) {
  const fields = useCustomFields(record);
  const { access } = useContext(AuthContext);
  const [values, setValues] = useState<CustomValues | null | "failed">(null);
  const [draft, setDraft] = useState<CustomValues | null>(null);
  const [busy, setBusy] = useState(false);
  const at = CUSTOM_RECORDS.find((r) => r.record === record)!;
  const number = Number(id);
  const wanted = fields.length > 0 && Number.isInteger(number) && number > 0 && hasPermission(access, `${at.module}:VIEW`);

  const load = useCallback(() => {
    let live = true;
    setValues(null);
    setDraft(null);
    if (wanted) {
      axios.get<CustomValues>(`${CUSTOM_FIELDS_API}/values/${record}/${number}`, { skipSessionExpiredHandling: true } as object)
        .then((r) => live && setValues(r.data ?? {}))
        .catch(() => live && setValues("failed"));
    }
    return () => {
      live = false;
    };
  }, [wanted, record, number]);
  useEffect(() => load(), [load]);

  if (!wanted) return null;
  const may = (action: string) => hasPermission(access, `${at.module}:${action}`) && !pageDenied(access, at.page, action);
  const now = values !== null && values !== "failed" ? values : {};
  const filled = fields.filter((f) => now[f.id]);
  const missing = fields.filter((f) => f.required && !now[f.id]);
  // As in a record's details: small values share their rows, long texts come last on a row each
  const isLong = (f: CustomField) => f.type === "LONG_TEXT" || now[f.id].length > 120;
  const small = filled.filter((f) => !isLong(f));
  const perRow = fieldsPerRow(small.length, Math.max(1, Math.min(5, Math.floor((window.innerWidth - 90) / 210))));
  const canEdit = may("UPDATE") || (may("CREATE") && Object.keys(now).length === 0);

  const save = async () => {
    if (!draft) return;
    // Only what was changed is sent: a colleague's change to another field stays
    const changed = Object.fromEntries(fields.filter((f) => (draft[f.id] ?? "") !== (now[f.id] ?? "")).map((f) => [f.id, draft[f.id] ?? ""]));
    setBusy(true);
    try {
      const { data } = await axios.put<CustomValues>(`${CUSTOM_FIELDS_API}/values/${record}/${number}`, { values: changed });
      setValues(data ?? {});
      setDraft(null);
      ToasterService.success(tc("Custom fields saved."));
    } catch (err) {
      ToasterService.error(tc("The custom fields could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DrawerSection title={tc("Custom fields")} onClick={(e) => e.stopPropagation()} aside={values !== null && values !== "failed" && !draft && canEdit && (
      <button type="button" className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setDraft({ ...now })}>{tc(filled.length ? "Edit" : "Fill in")}</button>
    )}>
      {values === null ? <p className="text-xs text-slate-400">{tc("Loading…")}</p>
        : values === "failed" ? <p className="text-xs text-slate-500">{tc("The custom fields could not be loaded.")}</p>
          : draft ? (
            <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void save(); }}>
              <DrawerFields>
                {fields.map((f) => (
                  <div key={f.id} className={f.type === "LONG_TEXT" ? "md:col-span-2" : ""}>
                    <label className={LABEL} htmlFor={`cf-${f.id}`}>{fieldLabel(f)}{f.required && <span className="text-rose-600"> *</span>}</label>
                    <Input field={f} value={draft[f.id] ?? ""} onChange={(v) => setDraft({ ...draft, [f.id]: v })} />
                    {f.helpText && <p className="mt-1 text-xs text-slate-500">{f.helpText}</p>}
                  </div>
                ))}
              </DrawerFields>
              <div className="flex justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{tc("Cancel")}</button>
                <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>{tc("Save")}</button>
              </div>
            </form>
          ) : (
            <>
              {missing.length > 0 && <p className="mb-3 text-xs text-amber-700 dark:text-amber-300">{tc("Still to fill in: {names}", { names: missing.map(fieldLabel).join(", ") })}</p>}
              {filled.length === 0 ? <p className="text-xs text-slate-500">{tc("Nothing filled in yet.")}</p> : (
                <dl className="record-detail-drawer__details">
                  {[...small, ...filled.filter(isLong)].map((f, index) => (
                    <div key={f.id} className="record-detail-drawer__field" style={{ "--per-row": perRow[index] ?? 1 } as CSSProperties}>
                      <dt>{fieldLabel(f)}</dt>
                      <dd dir="auto" className="whitespace-pre-wrap">{shownValue(f, now[f.id])}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
          )}
    </DrawerSection>
  );
}
