import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { formatDate } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "./crmShared";
import { HEALTH_STATUSES } from "./healthShared";

// Segments by rules (backlog 8.6.8 step 1): a segment is a fixed list of customers (as before) or rules over customers or
// leads, worked out each time it is opened. The rule editor for the segment form, and the members list.

export const SEGMENTS_API = "/v1/api/crm/segments";

export interface Rule { field: string; test: string; value?: string | null }
export interface RulesValue { kind: "STATIC" | "RULES"; audience: "CUSTOMERS" | "LEADS"; matchAll: boolean; rules: Rule[] }
interface FieldChoice { key: string; label: string; kind: "TEXT" | "CHOICE" | "NUMBER" | "YES_NO" | "SEGMENT"; tests: string[]; choices: string[] }
interface Fields { customers: FieldChoice[]; leads: FieldChoice[]; segments: { id: number; name: string; code?: string }[] }
export interface Member {
  id: number; name: string; detail?: string | null; type?: string | null; city?: string | null; country?: string | null;
  health?: string | null; lastPurchase?: string | null; status?: string | null; source?: string | null; owner?: string | null;
}
export interface Members { kind: string; audience: string; total: number; members: Member[]; cut: boolean }

const TEST_LABELS: Record<string, string> = {
  IS: "is", IS_NOT: "is not", CONTAINS: "contains", IS_EMPTY: "is empty", MORE: "more than", LESS: "less than", YES: "yes", NO: "no",
};
const LEAD_STATUS: Record<string, string> = { NEW: "New", CONTACTED: "Contacted", QUALIFIED: "Qualified", DISQUALIFIED: "Disqualified", CONVERTED: "Converted" };
const healthLabel = (v: string) => t(HEALTH_STATUSES[v]?.label ?? v);
const choiceLabel = (field: string, v: string) => (field === "HEALTH" ? healthLabel(v) : t(LEAD_STATUS[v] ?? v));

const INPUT = "h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white";

/** Reads the rules a segment keeps (JSON) for the form. */
export const rulesOf = (s: { kind?: string; audience?: string; matchAll?: boolean; rules?: string | null }): RulesValue => {
  let rules: Rule[] = [];
  try {
    rules = s.rules ? JSON.parse(s.rules) : [];
  } catch {
    rules = [];
  }
  return { kind: s.kind === "RULES" ? "RULES" : "STATIC", audience: s.audience === "LEADS" ? "LEADS" : "CUSTOMERS", matchAll: s.matchAll !== false, rules };
};

/** What the service takes: the rules as JSON. */
export const rulesBody = (v: RulesValue) => ({ kind: v.kind, audience: v.audience, matchAll: v.matchAll, rules: v.kind === "RULES" ? JSON.stringify(v.rules) : null });

export function RulesEditor({ value, onChange, fixedKind, segmentId }: { value: RulesValue; onChange: (v: RulesValue) => void; fixedKind: boolean; segmentId?: number | null }) {
  const [fields, setFields] = useState<Fields | null>(null);
  const [preview, setPreview] = useState<Members | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get<Fields>(`${SEGMENTS_API}/fields`).then((r) => setFields(r.data)).catch(() => setFields({ customers: [], leads: [], segments: [] }));
  }, []);

  const list = (value.audience === "LEADS" ? fields?.leads : fields?.customers) ?? [];
  const set = (patch: Partial<RulesValue>) => {
    setPreview(null);
    onChange({ ...value, ...patch });
  };
  const setRule = (i: number, patch: Partial<Rule>) => set({ rules: value.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const addRule = () => {
    const f = list[0];
    if (f) set({ rules: [...value.rules, { field: f.key, test: f.tests[0], value: "" }] });
  };

  const run = async () => {
    setBusy(true);
    setPreviewError(null);
    try {
      const { data } = await axios.post<Members>(`${SEGMENTS_API}/preview`, { id: segmentId ?? null, ...rulesBody(value) }, { quiet: true } as object);
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setPreviewError(apiError(err, "The rules couldn't be tried"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3" data-segment-rules>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">{t("Who is in it")}</span>
          <select className={INPUT} value={value.kind} disabled={fixedKind} onChange={(e) => set({ kind: e.target.value as RulesValue["kind"], rules: [] })} data-segment-kind>
            <option value="STATIC">{t("Customers you add by hand")}</option>
            <option value="RULES">{t("Worked out from rules")}</option>
          </select>
        </label>
        {value.kind === "RULES" && (
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">{t("Of")}</span>
            <select className={INPUT} value={value.audience} disabled={fixedKind} onChange={(e) => set({ audience: e.target.value as RulesValue["audience"], rules: [] })} data-segment-audience>
              <option value="CUSTOMERS">{t("Customers")}</option>
              <option value="LEADS">{t("Leads")}</option>
            </select>
          </label>
        )}
      </div>
      {value.kind === "RULES" && (
        <>
          <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <span>{t("Matching")}</span>
            <select className={`${INPUT} w-auto`} value={value.matchAll ? "ALL" : "ANY"} onChange={(e) => set({ matchAll: e.target.value === "ALL" })} data-segment-match>
              <option value="ALL">{t("all of the rules")}</option>
              <option value="ANY">{t("any of the rules")}</option>
            </select>
          </div>
          <div className="space-y-2">
            {value.rules.map((r, i) => {
              const f = list.find((x) => x.key === r.field) ?? list[0];
              if (!f) return null;
              const needsValue = r.test !== "IS_EMPTY" && f.kind !== "YES_NO";
              return (
                <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2" data-segment-rule>
                  <select className={INPUT} value={f.key} onChange={(e) => { const nf = list.find((x) => x.key === e.target.value)!; setRule(i, { field: nf.key, test: nf.tests[0], value: "" }); }}>
                    {list.map((x) => <option key={x.key} value={x.key}>{t(x.label)}</option>)}
                  </select>
                  <select className={`${INPUT} w-auto`} value={r.test} onChange={(e) => setRule(i, { test: e.target.value })}>
                    {f.tests.map((x) => <option key={x} value={x}>{t(TEST_LABELS[x] ?? x)}</option>)}
                  </select>
                  {!needsValue ? <span /> : f.kind === "CHOICE" ? (
                    <select className={INPUT} value={r.value ?? ""} onChange={(e) => setRule(i, { value: e.target.value })}>
                      <option value="">{t("Choose…")}</option>
                      {f.choices.map((c) => <option key={c} value={c}>{choiceLabel(f.key, c)}</option>)}
                    </select>
                  ) : f.kind === "SEGMENT" ? (
                    <select className={INPUT} value={r.value ?? ""} onChange={(e) => setRule(i, { value: e.target.value })}>
                      <option value="">{t("Choose…")}</option>
                      {(fields?.segments ?? []).map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
                    </select>
                  ) : (
                    <input className={INPUT} dir="auto" inputMode={f.kind === "NUMBER" ? "decimal" : undefined} value={r.value ?? ""}
                      placeholder={f.kind === "TEXT" ? t("e.g. Dubai, Sharjah") : ""} onChange={(e) => setRule(i, { value: e.target.value })} />
                  )}
                  <button type="button" aria-label={t("Remove")} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" onClick={() => set({ rules: value.rules.filter((_, j) => j !== i) })}>
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={addRule} disabled={value.rules.length >= 12} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50" data-segment-add-rule>
              <PlusIcon className="h-4 w-4" />{t("Add a rule")}
            </button>
            <button type="button" onClick={run} disabled={busy || value.rules.length === 0} className="inline-flex h-8 items-center rounded-lg border border-cyan-200 px-3 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 disabled:opacity-50" data-segment-preview>
              {busy ? t("Looking…") : t("Who is in it now?")}
            </button>
            {preview && (
              <span className="text-xs text-gray-600 dark:text-gray-300" data-segment-preview-result>
                {t("{count} now", { count: String(preview.total) })}{preview.members.length > 0 ? `: ${preview.members.slice(0, 5).map((m) => m.name).join(", ")}${preview.total > 5 ? "…" : ""}` : ""}
              </span>
            )}
            {previewError && <span className="text-xs text-rose-700">{previewError}</span>}
          </div>
          <p className="text-xs text-gray-500">{t("Rule segments are worked out each time they are opened: customers or leads join and leave as their details change. Customers who never bought don't match purchase rules; use Health is No sales for them.")}</p>
        </>
      )}
    </div>
  );
}

/** The members of a segment, worked out now for a rule segment. */
export function MembersDialog({ segment, onClose, onOpen }: { segment: { id: number; name: string; audience?: string }; onClose: () => void; onOpen: (m: Member, leads: boolean) => void }) {
  const [data, setData] = useState<Members | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    axios.get<Members>(`${SEGMENTS_API}/${segment.id}/members`).then((r) => setData(r.data)).catch((err) => setError(apiError(err, "The members couldn't be read")));
  }, [segment.id]);
  const leads = (data?.audience ?? segment.audience) === "LEADS";
  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div data-segment-members className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl dark:bg-gray-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <div>
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{segment.name}</h3>
            <p className="text-xs text-slate-500">{data ? t(leads ? "{count} leads now" : "{count} customers now", { count: String(data.total) }) : t("Loading…")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto p-4">
          {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {data && data.members.length === 0 && <p className="text-sm text-slate-500">{t("Nobody matches the rules now.")}</p>}
          {data && data.members.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs text-slate-500">
                  <th className="pb-2 text-start">{t("Name")}</th>
                  <th className="pb-2 text-start">{t(leads ? "Company" : "Code")}</th>
                  <th className="pb-2 text-start">{t("City")}</th>
                  <th className="pb-2 text-start">{t(leads ? "Status" : "Health")}</th>
                  <th className="pb-2 text-start">{t(leads ? "Source" : "Last bought")}</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.id} className="border-t border-gray-100 dark:border-gray-800">
                    <td className="py-1.5"><button type="button" className="font-medium text-cyan-700 hover:underline" onClick={() => onOpen(m, leads)}>{m.name}</button></td>
                    <td className="py-1.5 text-slate-600">{m.detail ?? ""}</td>
                    <td className="py-1.5 text-slate-600">{[m.city, m.country].filter(Boolean).join(", ")}</td>
                    <td className="py-1.5 text-slate-600">{leads ? t(LEAD_STATUS[m.status ?? ""] ?? m.status ?? "") : m.health ? healthLabel(m.health) : ""}</td>
                    <td className="py-1.5 text-slate-600">{leads ? m.source ?? "" : m.lastPurchase ? formatDate(m.lastPurchase) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data?.cut && <p className="mt-2 text-xs text-slate-500">{t("The first {count} are shown.", { count: String(data.members.length) })}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
