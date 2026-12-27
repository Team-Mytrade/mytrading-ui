import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { language, t } from "../../i18n/i18n";
import { CustomField, CustomFieldType, fieldLabel, shownValue as ownValue } from "../../customfields/customFields";
import { CONTACT_ROLE_OPTIONS, LEAD_STATUS_OPTIONS, apiError, fieldErrorOf } from "./crmShared";

// Makes one lead or contact out of several (backlog 8.4.12 / D3): side by side, which one to keep and whose values.

/** How many become one at a time (the service's limit too). */
export const MERGE_MAX = 10;

export type MergeKind = "leads" | "contacts";

interface Side {
  id: number;
  values: Record<string, string | null>;
  tasks: number;
  interactions: number;
  deals: number;
  notes: number;
  documents: number;
  customer: string | null;
}

// One of the company's own fields (COM-5); its values are under "own:" and its number
interface OwnField {
  id: number;
  label: string;
  labelAr: string | null;
  type: CustomFieldType;
}

interface Comparison {
  fields: string[];
  own?: OwnField[];
  sides: Side[];
  problem: string | null;
}

const LABELS: Record<string, string> = {
  name: "Name", companyName: "Company", jobTitle: "Job title", taxNumber: "Tax number", email: "Email", phone: "Phone", status: "Status", owner: "Owner", source: "Source",
  country: "Country", city: "City", interest: "Interest", expectedValue: "Expected value", fullName: "Full Name", designation: "Designation", role: "Role",
};

const shownValue = (field: string, value: string | null) => {
  if (value === null || value === "") return "—";
  const options = field === "status" ? LEAD_STATUS_OPTIONS : field === "role" ? CONTACT_ROLE_OPTIONS : [];
  const option = options.find((o) => o.id === value);
  return option ? t(String(option.name)) : value;
};

// This file's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "The company's own fields can't be read just now. Try again in a moment.": "تتعذّر قراءة حقول الشركة الخاصة الآن. حاول مرة أخرى بعد قليل.",
  "The company's own fields can't be carried over just now, so nothing was merged. Try again in a moment.":
    "يتعذّر نقل حقول الشركة الخاصة الآن، لذلك لم يُدمج شيء. حاول مرة أخرى بعد قليل.",
};
const tm = (text: string) => (language() === "ar" && AR[text]) || t(text);

const messageOf = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};

const history = (side: Side) => side.tasks + side.interactions + side.deals + side.notes + side.documents;

export function CrmMergeDialog({ kind, ids, onClose, onDone }: { kind: MergeKind; ids: number[]; onClose: () => void; onDone: () => void }) {
  const [data, setData] = useState<Comparison | null | "failed">(null);
  const [keep, setKeep] = useState(0);
  // Only what was clicked: the rest follows the one that is kept
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    setData(null);
    setChosen({});
    axios.get<Comparison>(`/v1/api/crm/duplicates/${kind}/compare`, { params: { ids: key } })
      .then((res) => {
        if (!live) return;
        setData(res.data);
        // Kept unless another is picked: the one that is a customer, else the one with the most behind it, else the first
        const best = [...res.data.sides].sort((a, b) => Number(!!b.customer) - Number(!!a.customer) || history(b) - history(a) || a.id - b.id)[0];
        setKeep(best.id);
      })
      .catch((err) => {
        if (!live) return;
        ToasterService.error(tm(messageOf(err, "The records could not be compared")));
        setData("failed");
      });
    return () => {
      live = false;
    };
  }, [kind, key]);

  const sides = data && data !== "failed" ? data.sides : [];
  const own = new Map((data && data !== "failed" ? data.own ?? [] : []).map((f) => [`own:${f.id}`, f]));
  const fields = data && data !== "failed" ? [...data.fields, ...own.keys()] : [];
  const labelOf = (field: string) => {
    const f = own.get(field);
    return f ? fieldLabel(f) : t(LABELS[field] ?? field);
  };
  const textOf = (field: string, value: string | null) => {
    const f = own.get(field);
    return f && value ? ownValue(f as CustomField, value) : shownValue(field, value);
  };
  const valueOf = (id: number, field: string) => sides.find((s) => s.id === id)?.values[field] || null;
  const taken = (field: string) => chosen[field] ?? (valueOf(keep, field) !== null ? keep : sides.find((s) => s.values[field])?.id ?? keep);
  const kept = sides.find((s) => s.id === keep);
  const nameOf = (side?: Side) => side?.values.name ?? side?.values.fullName ?? "";
  const merge = async () => {
    if (!data || data === "failed") return;
    try {
      setSaving(true);
      const take = Object.fromEntries(fields.map((field) => [field, taken(field)]));
      await axios.post(`/v1/api/crm/duplicates/${kind}/merge`, { keepId: keep, ids, take });
      ToasterService.success(t("Merged into {name}", { name: valueOf(taken("name"), "name") ?? valueOf(taken("fullName"), "fullName") ?? "" }));
      onDone();
    } catch (err) {
      ToasterService.error(tm(messageOf(err, "They could not be merged, so nothing was changed")));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby="crm-merge-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 id="crm-merge-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">{t(kind === "leads" ? "Merge leads" : "Merge contacts")}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
          {data === null && <p className="text-sm text-gray-400">{t("Loading…")}</p>}
          {data === "failed" && <p className="text-sm text-gray-500">{t("The records could not be compared")}</p>}
          {data && data !== "failed" && (
            <>
              {data.problem && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100" data-problem>{t(data.problem)}</p>}
              <table className="w-full border-collapse text-sm text-gray-800 dark:text-gray-200">
                <thead>
                  <tr>
                    <th className="w-36 p-2 text-start text-xs font-semibold text-gray-500">{t("Keep")}</th>
                    {sides.map((side) => (
                      <th key={side.id} className={`p-2 text-start align-top ${side.id === keep ? "bg-cyan-50 dark:bg-cyan-950/30" : ""}`}>
                        <label className="flex items-center gap-2 font-semibold">
                          <input type="radio" name="merge-keep" className="h-4 w-4 border-gray-300 text-cyan-600" checked={side.id === keep} onChange={() => setKeep(side.id)} />
                          <bdi>{nameOf(side)}</bdi>
                        </label>
                        {side.customer && <span className="mt-1 block text-xs font-normal text-gray-500">{kind === "leads" ? t("Customer: {name}", { name: side.customer }) : side.customer}</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields.filter((field) => sides.some((s) => s.values[field])).map((field) => {
                    const alike = new Set(sides.map((s) => s.values[field] || "")).size === 1;
                    return (
                      <tr key={field} className="border-t border-gray-100 dark:border-gray-800" data-field={field}>
                        <td className="p-2 text-xs font-semibold text-gray-500">{labelOf(field)}</td>
                        {sides.map((side) => (
                          <td key={side.id} className={`p-2 align-top ${side.id === keep ? "bg-cyan-50 dark:bg-cyan-950/30" : ""}`}>
                            {alike || !side.values[field] ? (
                              <span className={side.values[field] ? "" : "text-gray-400"}>{textOf(field, side.values[field])}</span>
                            ) : (
                              <label className="flex cursor-pointer items-start gap-2">
                                <input type="radio" name={`merge-${field}`} className="mt-0.5 h-4 w-4 border-gray-300 text-cyan-600" checked={taken(field) === side.id}
                                  onChange={() => setChosen({ ...chosen, [field]: side.id })} />
                                <bdi className="min-w-0 break-words">{textOf(field, side.values[field])}</bdi>
                              </label>
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr className="border-t border-gray-100 dark:border-gray-800" data-field="history">
                    <td className="p-2 text-xs font-semibold text-gray-500">{t("What hangs on it")}</td>
                    {sides.map((side) => (
                      <td key={side.id} className={`p-2 text-xs text-gray-600 dark:text-gray-300 ${side.id === keep ? "bg-cyan-50 dark:bg-cyan-950/30" : ""}`}>
                        {([["Tasks", side.tasks], ["Interactions", side.interactions], ["Deals", side.deals], ["Notes", side.notes], ["Documents", side.documents]] as const)
                          .filter(([, count]) => count > 0).map(([label, count]) => `${t(label)}: ${count}`).join(" · ") || "—"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
              {!data.problem && (
                <p className="text-xs text-slate-500" data-warning>
                  {t(kind === "leads"
                    ? "{name} is kept. The tasks, interactions, deals, notes and documents of the others move to it, their notes field is added, and they are removed. This cannot be undone."
                    : "{name} is kept. The tasks and interactions of the others move to it, and they are removed. This cannot be undone.", { name: nameOf(kept) })}
                </p>
              )}
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">
          <button type="button" onClick={onClose} disabled={saving} className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">{t("Cancel")}</button>
          <button type="button" onClick={merge} disabled={saving || !data || data === "failed" || !!data.problem}
            className="h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? t("Saving…") : t("Merge {count} into one", { count: String(ids.length) })}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
