import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { DEAL_STAGE_OPTIONS } from "./crmShared";

// Sales pipelines with the company's own stages (backlog 8.6.2). Each stage stands for one of the five fixed stages
// (its meaning), which stays the deal's `stage`; the deal also carries the pipeline and stage it is in. Until a CRM
// admin first changes them the company has the standard pipeline (no ids) and deals carry none.

export const PIPELINES_API = "/v1/api/crm/pipelines";

export interface PipelineStage {
  id: number | null;
  name: string;
  meaning: string;
  probability?: number | null;
  requiredFields: string[];
  // How many deals are in it (CRM admins only)
  deals?: number | null;
}

export interface Pipeline {
  id: number | null;
  name: string;
  isDefault: boolean;
  stages: PipelineStage[];
}

export interface Pipelines {
  pipelines: Pipeline[];
  stored: boolean;
  canChange: boolean;
  fields: string[];
}

export const MEANINGS = ["PROSPECTING", "QUALIFIED", "NEGOTIATION", "WON", "LOST"];

// What a stage can ask of a deal before it moves there
export const FIELD_LABELS: Record<string, string> = {
  AMOUNT: "Deal value",
  CLOSE_DATE: "Expected close date",
  CUSTOMER: "A customer (not only a lead)",
  PRODUCTS: "Products",
  QUOTATION: "A quotation",
  OWNER: "An owner",
};

// Used when the pipelines can't be read: the five fixed stages
export const STANDARD: Pipeline = {
  id: null,
  name: "Sales",
  isDefault: true,
  stages: DEAL_STAGE_OPTIONS.map((o) => ({ id: null, name: String(o.name), meaning: String(o.id), requiredFields: [] })),
};

export function usePipelines() {
  const [data, setData] = useState<Pipelines | null>(null);
  const reload = useCallback(() => {
    axios
      .get<Pipelines>(PIPELINES_API)
      .then((res) => Array.isArray(res.data?.pipelines) && res.data.pipelines.length > 0 && setData(res.data))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, setData, reload, list: data?.pipelines ?? [STANDARD] };
}

export const isOpenMeaning = (meaning: string) => meaning !== "WON" && meaning !== "LOST";

export const defaultPipeline = (list: Pipeline[]) => list.find((p) => p.isDefault) ?? list[0] ?? STANDARD;

/** The pipeline a deal is in: its own, else the default. */
export const pipelineOf = (list: Pipeline[], deal: { pipelineId?: number | null }) =>
  list.find((p) => p.id != null && p.id === deal.pipelineId) ?? defaultPipeline(list);

/** A stage's key in selects and board columns: its id, else (standard pipeline) its meaning. */
export const stageKey = (s: PipelineStage) => (s.id != null ? `id:${s.id}` : s.meaning);

/**
 * The stage a deal is in: by id, else the first standing for its stage, else (a meaning the pipeline skips) the last
 * open stage before it — the same rule as the service.
 */
export function stageOf(pipeline: Pipeline, deal: { stage?: string | null; pipelineStageId?: number | null }): PipelineStage {
  const meaning = (deal.stage || "PROSPECTING").toUpperCase();
  const byId = deal.pipelineStageId != null ? pipeline.stages.find((s) => s.id === deal.pipelineStageId) : undefined;
  if (byId && byId.meaning === meaning) return byId;
  const same = pipeline.stages.find((s) => s.meaning === meaning);
  if (same) return same;
  const open = pipeline.stages.filter((s) => isOpenMeaning(s.meaning));
  const before = open.filter((s) => MEANINGS.indexOf(s.meaning) <= MEANINGS.indexOf(meaning));
  return before[before.length - 1] ?? open[0] ?? pipeline.stages[0];
}

export const stageByKey = (pipeline: Pipeline, key: string) => pipeline.stages.find((s) => stageKey(s) === key);

// A deal custom field a stage asks for (step 2): CF:<the field's number>
export const CUSTOM_PREFIX = "CF:";

export const customFieldIdOf = (key: string): number | null => {
  const m = /^CF:(\d+)$/i.exec(key.trim());
  return m ? Number(m[1]) : null;
};

/**
 * What a deal needs to move to the stage: its own, and (moving forward) those of the open stages before it in the
 * pipeline, so skipping a stage doesn't skip its rules; Lost only its own — the same rule as the service.
 */
export function neededFields(pipeline: Pipeline, target: PipelineStage): string[] {
  if (target.meaning === "LOST") return [...target.requiredFields];
  const needed: string[] = [];
  for (const s of pipeline.stages) {
    if (s.meaning !== "LOST") s.requiredFields.forEach((f) => !needed.includes(f) && needed.push(f));
    if (stageKey(s) === stageKey(target)) break;
  }
  return needed;
}
