import { useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";
import { CUSTOM_FIELDS_API, CustomField, CustomValues, fieldLabel } from "../../customfields/customFields";
import { CustomFieldInput } from "../../customfields/CustomFieldsPanel";
import { Pipeline, PipelineStage, customFieldIdOf, neededFields } from "./pipelines";

// Backlog 8.6.2 step 2: before a deal moves to a stage that asks for the company's own deal fields (COM-5), the ones
// still empty are filled in here and sent with the move. The CRM checks them again and saves them with the deal.

export interface FieldsAsk {
  dealName: string;
  stageName: string;
  // The stage's empty fields, then the company's required ones still empty (saving fields needs those too)
  fields: CustomField[];
}

/** What to ask before the move; null when the deal has all the stage needs. */
export async function fieldsToAsk(
  pipeline: Pipeline,
  target: PipelineStage,
  deal: { id?: number | null; dealName?: string | null },
  fields: CustomField[]
): Promise<FieldsAsk | null> {
  const ids = neededFields(pipeline, target).map(customFieldIdOf).filter((id): id is number => id != null);
  const wanted = fields.filter((f) => ids.includes(f.id));
  if (wanted.length === 0) return null;
  let values: CustomValues = {};
  if (deal.id) {
    try {
      const { data } = await axios.get<CustomValues>(`${CUSTOM_FIELDS_API}/values/DEAL/${deal.id}`, { quiet: true, skipSessionExpiredHandling: true } as object);
      values = data ?? {};
    } catch {
      // Not readable: they are all asked for; the service checks anyway
    }
  }
  const empty = (f: CustomField) => !(values[f.id] ?? "").trim();
  const missing = wanted.filter(empty);
  if (missing.length === 0) return null;
  const required = fields.filter((f) => f.required && empty(f) && !missing.includes(f));
  return { dealName: deal.dealName || "", stageName: target.name, fields: [...missing, ...required] };
}

const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

/** Mount it only while asking, so each ask starts empty. */
export function StageFieldsDialog({ ask, onCancel, onDone }: { ask: FieldsAsk; onCancel: () => void; onDone: (values: CustomValues) => void }) {
  const [draft, setDraft] = useState<CustomValues>({});
  const filled = ask.fields.every((f) => (draft[f.id] ?? "").trim());
  return createPortal(
    <div data-overlay-dim data-overlay data-stage-fields className="fixed inset-0 z-[70] flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
      <div data-overlay-panel className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-auto">
        <div data-overlay-header className="flex items-start justify-between gap-3 p-5 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{t("Fill in before moving to {stage}", { stage: ask.stageName })}</h3>
            {ask.dealName && <p className="text-xs text-gray-500 mt-0.5">{ask.dealName}</p>}
          </div>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}>
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <form
          className="p-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (filled) onDone(Object.fromEntries(ask.fields.map((f) => [f.id, (draft[f.id] ?? "").trim()])));
          }}
        >
          <p className="mb-4 text-sm text-gray-600">{t("This stage needs these fields of the deal. They are saved with the move.")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {ask.fields.map((f) => (
              <div key={f.id} className={f.type === "LONG_TEXT" ? "sm:col-span-2" : ""}>
                <label className={LABEL} htmlFor={`cf-${f.id}`}>{fieldLabel(f)}<span className="text-rose-600"> *</span></label>
                <CustomFieldInput field={f} value={draft[f.id] ?? ""} onChange={(v) => setDraft((d) => ({ ...d, [f.id]: v }))} />
                {f.helpText && <p className="mt-1 text-xs text-slate-500">{f.helpText}</p>}
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onCancel} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200">
              {t("Cancel")}
            </button>
            <button type="submit" disabled={!filled} data-stage-fields-save
              className="px-4 py-2 bg-cyan-600 text-white rounded-lg text-sm font-medium hover:bg-cyan-700 shadow-sm disabled:opacity-60">
              {t("Save and move")}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
