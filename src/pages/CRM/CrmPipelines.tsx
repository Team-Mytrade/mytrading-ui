import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { DEAL_STAGE_OPTIONS, fieldErrorOf } from "./crmShared";
import { CUSTOM_PREFIX, FIELD_LABELS, PIPELINES_API, Pipeline, PipelineStage, Pipelines, isOpenMeaning, usePipelines } from "./pipelines";
import { fieldLabel, useCustomFields } from "../../customfields/customFields";
import { askConfirm } from "../../Services/dialogs";

// CRM Settings → Pipelines (backlog 8.6.2): the company's pipelines and their stages, for CRM admins. Each stage stands
// for one of the fixed stages (reports, credit checks and stock holds go by that), may have its own probability, and
// may need things of a deal before it moves there.

const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "h-8 rounded-lg border border-gray-300 bg-white px-2 text-xs text-gray-800 outline-none focus:border-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const meaningName = (meaning: string) => t(String(DEAL_STAGE_OPTIONS.find((o) => o.id === meaning)?.name ?? meaning));

interface Draft {
  id: number | null;
  isNew: boolean;
  name: string;
  isDefault: boolean;
  stages: (PipelineStage & { key: string })[];
}

let seq = 0;
const draftOf = (p: Pipeline, isNew = false): Draft => ({
  id: p.id,
  isNew,
  name: p.name,
  isDefault: p.isDefault,
  stages: p.stages.map((s) => ({ ...s, key: `k${++seq}` })),
});

const NEW_PIPELINE: Pipeline = {
  id: null,
  name: "",
  isDefault: false,
  stages: [
    { id: null, name: "New", meaning: "PROSPECTING", requiredFields: [] },
    { id: null, name: "Proposal", meaning: "NEGOTIATION", requiredFields: [] },
    { id: null, name: "Won", meaning: "WON", requiredFields: [] },
    { id: null, name: "Lost", meaning: "LOST", requiredFields: [] },
  ],
};

export default function CrmPipelines() {
  const { data, setData } = usePipelines();
  // The company's own deal fields (Settings → Custom fields) a stage can ask for too
  const dealFields = useCustomFields("DEAL");
  const [chosen, setChosen] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const list = data?.pipelines ?? [];
  const current = chosen === "new" ? null : list.find((p) => p.id === chosen) ?? list.find((p) => p.isDefault) ?? list[0];

  useEffect(() => {
    if (chosen === "new") {
      setDraft(draftOf(NEW_PIPELINE, true));
    } else if (current) {
      setDraft(draftOf(current));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, data]);

  if (!data || !data.canChange || !draft) return null;

  const setStage = (key: string, patch: Partial<PipelineStage>) =>
    setDraft((d) => d && { ...d, stages: d.stages.map((s) => (s.key === key ? { ...s, ...patch } : s)) });
  const move = (index: number, by: number) =>
    setDraft((d) => {
      if (!d) return d;
      const stages = [...d.stages];
      const [s] = stages.splice(index, 1);
      stages.splice(index + by, 0, s);
      return { ...d, stages };
    });
  const remove = (key: string) => setDraft((d) => d && { ...d, stages: d.stages.filter((s) => s.key !== key) });
  // A new open stage goes before Won and Lost
  const add = () =>
    setDraft((d) => {
      if (!d) return d;
      const at = d.stages.findIndex((s) => !isOpenMeaning(s.meaning));
      const last = d.stages.filter((s) => isOpenMeaning(s.meaning)).pop();
      const stage = { id: null, name: "", meaning: last?.meaning ?? "PROSPECTING", requiredFields: [], key: `k${++seq}` };
      const stages = [...d.stages];
      stages.splice(at < 0 ? stages.length : at, 0, stage);
      return { ...d, stages };
    });
  const toggleField = (key: string, field: string) =>
    setDraft((d) => d && {
      ...d,
      stages: d.stages.map((s) => s.key !== key ? s : {
        ...s,
        requiredFields: s.requiredFields.includes(field) ? s.requiredFields.filter((f) => f !== field) : [...s.requiredFields, field],
      }),
    });

  const failed = (err: unknown, fallback: string) => {
    const message = apiError(err, fallback);
    ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
  };

  const save = async () => {
    const body = {
      name: draft.name,
      isDefault: draft.isDefault,
      stages: draft.stages.map((s) => ({
        id: s.id,
        name: s.name,
        meaning: s.meaning,
        probability: s.probability == null || String(s.probability) === "" ? null : Number(s.probability),
        requiredFields: s.requiredFields,
      })),
    };
    try {
      setBusy(true);
      const res = draft.isNew
        ? await axios.post<Pipelines>(PIPELINES_API, body)
        : await axios.put<Pipelines>(`${PIPELINES_API}/${draft.id ?? "default"}`, body);
      setData(res.data);
      if (draft.isNew) {
        const made = res.data.pipelines.find((p) => p.name.toLowerCase() === draft.name.trim().toLowerCase());
        setChosen(made?.id ?? null);
      }
      ToasterService.success(t("Pipeline saved"));
    } catch (err) {
      failed(err, "The pipeline could not be saved");
    } finally {
      setBusy(false);
    }
  };

  const destroy = async () => {
    if (draft.id == null || !await askConfirm(t('Delete pipeline "{name}"?', { name: draft.name }), "Delete")) return;
    try {
      setBusy(true);
      const res = await axios.delete<Pipelines>(`${PIPELINES_API}/${draft.id}`);
      setData(res.data);
      setChosen(null);
      ToasterService.success(t("Pipeline deleted"));
    } catch (err) {
      failed(err, "The pipeline could not be deleted");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-pipelines className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Pipelines")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("Your own sales pipelines and stages. Each stage stands for one of the fixed stages, which reports, credit checks and stock holds go by.")}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="tablist" aria-label={t("Pipelines")}>
        {list.map((p) => {
          const on = chosen !== "new" && current?.id === p.id;
          return (
            <button key={p.id ?? "standard"} type="button" role="tab" aria-selected={on} onClick={() => setChosen(p.id)}
              className={`h-8 rounded-lg border px-3 text-xs font-semibold ${on ? "border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"}`}>
              {p.name}{p.isDefault ? ` · ${t("default")}` : ""}
            </button>
          );
        })}
        <button type="button" onClick={() => setChosen("new")} aria-selected={chosen === "new"} role="tab"
          className={`inline-flex h-8 items-center gap-1 rounded-lg border border-dashed px-3 text-xs font-semibold ${chosen === "new" ? "border-cyan-500 text-cyan-800" : "border-gray-300 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"}`}>
          <PlusIcon className="h-3.5 w-3.5" /> {t("New pipeline")}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block">
          <span className={LABEL}>{t("Pipeline name")}</span>
          <input className={`w-64 ${INPUT}`} value={draft.name} disabled={busy} maxLength={100} data-pipeline-name
            onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <label className="flex h-8 items-center gap-2 text-xs text-gray-700 dark:text-gray-200">
          <input type="checkbox" checked={draft.isDefault} disabled={busy || (!draft.isNew && !!current?.isDefault)}
            onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })} />
          {t("Default for new deals")}
        </label>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-xs">
          <thead>
            <tr className="text-start text-slate-500">
              <th className="w-16 py-1 text-start font-semibold" />
              <th className="py-1 text-start font-semibold">{t("Stage")}</th>
              <th className="py-1 text-start font-semibold">{t("Stands for")}</th>
              <th className="py-1 text-start font-semibold">{t("Probability %")}</th>
              <th className="py-1 text-start font-semibold">{t("A deal needs, to move here")}</th>
              <th className="w-10 py-1" />
            </tr>
          </thead>
          <tbody>
            {draft.stages.map((s, i) => {
              const open = isOpenMeaning(s.meaning);
              return (
                <tr key={s.key} className="border-t border-gray-100 align-top dark:border-gray-800" data-stage-row>
                  <td className="py-1.5">
                    <div className="flex gap-0.5">
                      <button type="button" aria-label={t("Move up")} disabled={busy || i === 0} onClick={() => move(i, -1)}
                        className="rounded p-1 text-slate-500 hover:bg-gray-100 disabled:opacity-30"><ArrowUpIcon className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label={t("Move down")} disabled={busy || i === draft.stages.length - 1} onClick={() => move(i, 1)}
                        className="rounded p-1 text-slate-500 hover:bg-gray-100 disabled:opacity-30"><ArrowDownIcon className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                  <td className="py-1.5 pe-2">
                    <input className={`w-40 ${INPUT}`} value={s.name} maxLength={60} disabled={busy} aria-label={t("Stage name")}
                      onChange={(e) => setStage(s.key, { name: e.target.value })} />
                    {s.deals != null && s.deals > 0 && (
                      <div className="mt-0.5 text-[11px] text-slate-500">{t("{count} deal(s)", { count: String(s.deals) })}</div>
                    )}
                  </td>
                  <td className="py-1.5 pe-2">
                    <select className={`w-32 ${INPUT}`} value={s.meaning} disabled={busy || (s.deals ?? 0) > 0} aria-label={t("Stands for")}
                      onChange={(e) => setStage(s.key, { meaning: e.target.value })}>
                      {DEAL_STAGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{meaningName(String(o.id))}</option>)}
                    </select>
                  </td>
                  <td className="py-1.5 pe-2">
                    {open ? (
                      <input type="number" min={0} max={100} className={`w-20 ${INPUT}`} disabled={busy} aria-label={t("Probability %")}
                        placeholder={t("Default")} value={s.probability ?? ""}
                        onChange={(e) => setStage(s.key, { probability: e.target.value === "" ? null : Number(e.target.value) })} />
                    ) : (
                      <span className="inline-block pt-2 text-slate-500">{s.meaning === "WON" ? "100" : "0"}</span>
                    )}
                  </td>
                  <td className="py-1.5 pe-2">
                    <div className="flex flex-wrap gap-1">
                      {[
                        ...data.fields.map((f) => ({ key: f, label: t(FIELD_LABELS[f] ?? f), own: false })),
                        ...dealFields.map((f) => ({ key: `${CUSTOM_PREFIX}${f.id}`, label: fieldLabel(f), own: true })),
                      ].map(({ key: f, label, own }) => (
                        <label key={f} data-own-field={own || undefined} className={`flex h-6 cursor-pointer items-center gap-1 rounded border px-1.5 text-[11px] ${own ? "border-dashed " : ""}${s.requiredFields.includes(f) ? "border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300"}`}>
                          <input type="checkbox" className="h-3 w-3" checked={s.requiredFields.includes(f)} disabled={busy} onChange={() => toggleField(s.key, f)} />
                          {label}
                        </label>
                      ))}
                    </div>
                  </td>
                  <td className="py-1.5">
                    <button type="button" aria-label={t("Remove stage")} disabled={busy || (s.deals ?? 0) > 0} onClick={() => remove(s.key)}
                      title={(s.deals ?? 0) > 0 ? t("Move its deals to another stage first") : undefined}
                      className="rounded p-1 text-rose-500 hover:bg-rose-50 disabled:opacity-30"><TrashIcon className="h-4 w-4" /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={add} disabled={busy}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">
          <PlusIcon className="h-3.5 w-3.5" /> {t("Add stage")}
        </button>
        <button type="button" onClick={save} disabled={busy} data-save-pipeline
          className="h-8 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
          {t(busy ? "Saving…" : "Save")}
        </button>
        {!draft.isNew && draft.id != null && !draft.isDefault && (
          <button type="button" onClick={destroy} disabled={busy}
            className="h-8 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50">
            {t("Delete pipeline")}
          </button>
        )}
      </div>
      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
        {t("Open stages come first, in the order Prospecting, Qualified, Negotiation (any number of each), then one Won and one Lost. Moving a deal forward needs what the stages on the way need; Lost needs only its own. An empty probability uses the stage's default from above. A quotation made from an early deal moves it to the first Negotiation stage.")}
      </p>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {t("The dashed choices are your own deal fields (Settings → Custom fields). Someone moving a deal fills in the empty ones first.")}
      </p>
    </section>
  );
}
