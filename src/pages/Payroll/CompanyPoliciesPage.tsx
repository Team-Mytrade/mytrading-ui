import { useCallback, useContext, useEffect, useRef, useState } from "react";
import axios, { AxiosRequestConfig } from "axios";
import { Plus, Sparkles } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { askConfirm } from "../../Services/dialogs";
import { AuthContext } from "../../context/AuthContext";
import { pageDenied } from "../../access/access";
import { formatDate } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "./hrmsUi";
import MyOwnRecords, { OwnRecord } from "./MyOwnRecords";
import LoadProblem from "../../components/common/LoadProblem";

const API = "/v1/api/payroll/policies";
const PATH = "/company-policies";
const MAX_QUESTION = 500;
const MAX_BODY = 50000;
// These calls say themselves how they went
const QUIET = { quiet: true } as AxiosRequestConfig;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

interface Policy { id: number; title: string; body: string; published: boolean; changedBy: string | null; changedAt: string }
interface PolicyList { canEdit: boolean; policies: Policy[]; whyNot: string | null }
interface Answer { answer: string | null; quotes: { policyId: number; title: string; text: string }[]; records: OwnRecord[]; check: string[] }
interface Draft { id: number | null; title: string; body: string; published: boolean }

/**
 * Company Policies (hr.policy-questions): every employee reads the published HR policies and asks about them; the answer
 * quotes the policy, and their own leave, pay or loans show beside it from their records. HR approvers write the policies.
 */
export default function CompanyPoliciesPage() {
  const { access } = useContext(AuthContext);
  const [data, setData] = useState<PolicyList | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [answered, setAnswered] = useState<{ no: number; question: string; answer: Answer } | null>(null);
  const form = useRef<HTMLDivElement>(null);

  const load = useCallback(() => axios.get<PolicyList>(API).then((r) => {
    setData({ canEdit: !!r.data?.canEdit, policies: r.data?.policies ?? [], whyNot: r.data?.whyNot ?? null });
    setFailed(null);
  }, (e) => setFailed(apiError(e, t("The policies couldn't be loaded")))), []);
  useEffect(() => {
    load();
  }, [load]);
  const editing = draft?.id;
  useEffect(() => {
    if (editing !== undefined) form.current?.scrollIntoView({ block: "nearest" });
  }, [editing]);

  const may = (action: "CREATE" | "UPDATE" | "DELETE") => !!data?.canEdit && !pageDenied(access, PATH, action);
  const attendance = access.superAdmin || access.tenantModules.includes("ATTENDANCE");

  const ask = async () => {
    const asked = question.trim();
    if (!asked) return;
    setAsking(true);
    setAskError(null);
    try {
      const r = await axios.post<Answer>(`${API}/ask`, { question: asked, lang: language() }, QUIET);
      setAnswered((before) => ({ no: (before?.no ?? 0) + 1, question: asked, answer: { answer: r.data.answer, quotes: r.data.quotes ?? [], records: r.data.records ?? [], check: r.data.check ?? [] } }));
    } catch (e) {
      setAskError(t(apiError(e, "The question couldn't be answered")));
    } finally {
      setAsking(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const body = { title: draft.title.trim(), body: draft.body, published: draft.published };
    try {
      if (draft.id == null) await axios.post(API, body, QUIET);
      else await axios.put(`${API}/${draft.id}`, body, QUIET);
      ToasterService.success(t(draft.published ? "Policy published" : "Draft kept"));
      setDraft(null);
      await load();
    } catch (e) {
      ToasterService.error(t(apiError(e, "The policy was not saved")));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (p: Policy) => {
    if (!(await askConfirm(t("Delete this policy? Employees can't read it any more."), t("Delete")))) return;
    try {
      await axios.delete(`${API}/${p.id}`, QUIET);
      ToasterService.success(t("Policy deleted"));
      if (draft?.id === p.id) setDraft(null);
      await load();
    } catch (e) {
      ToasterService.error(t(apiError(e, "The policy was not deleted")));
    }
  };

  const shown = (r: OwnRecord) => !!access.employeeId && (attendance || (r !== "LEAVE" && r !== "HOLIDAYS"));
  const a = answered?.answer;
  const own = a?.records.filter(shown) ?? [];
  const show = (id: number) => {
    setOpen(id);
    window.setTimeout(() => document.getElementById(`policy-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  return (
    <>
      <PageMeta title={t("Company Policies")} description="The company's HR policies, and answers to questions about them" />
      <PageBreadcrumb pageTitle={t("Company Policies")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        {data && (data.canEdit || data.policies.length > 0) && (
          <section className={`${CARD} space-y-2 p-4`}>
            <h2 className={CARD_TITLE}>{t("Ask about the policies")}</h2>
            {data.whyNot ? <p className="text-sm text-slate-500 dark:text-gray-400">{t(data.whyNot)}</p> : (
              <>
                <label className="sr-only" htmlFor="policy-question">{t("Your question")}</label>
                <textarea id="policy-question" dir="auto" rows={2} maxLength={MAX_QUESTION} className={INPUT} value={question} disabled={asking}
                  placeholder={t("For example: How many leave days can I carry over to next year?")} onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (!asking) ask();
                    }
                  }} />
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={PRIMARY_BUTTON} disabled={asking || !question.trim()} onClick={ask}><Sparkles className="h-4 w-4" /> {t(asking ? "Reading the policies…" : "Ask")}</button>
                  <p className="flex-1 text-xs text-slate-500 dark:text-gray-400">{t("Your question and the policies go to the AI, not your name or anything from your records. Don't write private details in it.")}</p>
                </div>
              </>
            )}
            {askError && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{askError}</p>}
          </section>
        )}

        {answered && a && !asking && (
          <div key={answered.no} className="space-y-4" aria-live="polite">
            <section className={`${CARD} space-y-3 p-4`} data-policy-answer>
              <p className="text-sm font-semibold text-slate-900 dark:text-white" dir="auto">{answered.question}</p>
              {a.answer ? (
                <>
                  <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-gray-200" dir="auto">{a.answer}</p>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-gray-400">{t("From the policies")}</p>
                    {a.quotes.map((q, i) => (
                      <blockquote key={i} className="border-s-2 border-cyan-500 ps-3 text-sm text-slate-600 dark:text-gray-300">
                        <span dir="auto" className="block">{q.text}</span>
                        <button type="button" className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => show(q.policyId)}><bdi>{q.title}</bdi></button>
                      </blockquote>
                    ))}
                  </div>
                  {a.check.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{t("Check these numbers: they aren't in the policies:")} <bdi>{a.check.join(" · ")}</bdi></p>}
                  <p className="text-xs text-slate-500 dark:text-gray-400">{t("Written by AI. The policy itself counts; HR decides.")}</p>
                </>
              ) : <p className="text-sm text-slate-700 dark:text-gray-200">{t(own.length > 0 ? "The policies don't clearly say. Your own records below may help; otherwise ask HR." : "The policies don't clearly say. Ask HR.")}</p>}
            </section>
            {own.length > 0 && (
              <>
                <MyOwnRecords records={own} employeeId={access.employeeId ?? 0} attendance={attendance} />
                <p className="text-xs text-slate-500 dark:text-gray-400">{t("Straight from your records; only you see this here. It was not sent to the AI.")}</p>
              </>
            )}
          </div>
        )}

        {draft && (
          <div ref={form} className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{t(draft.id == null ? "Add a policy" : "Edit the policy")}</h2>
            <div>
              <label className={LABEL} htmlFor="policy-title">{t("Policy title")}</label>
              <input id="policy-title" dir="auto" className={INPUT} maxLength={150} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="policy-body">{t("Policy text")}</label>
              <textarea id="policy-body" dir="auto" rows={14} className={INPUT} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              <p className={`mt-1 text-xs ${draft.body.length > MAX_BODY ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-gray-400"}`}>
                {t("Paste it from your handbook. Every employee can read a published policy, so leave out anything confidential.")} <bdi dir="ltr">{draft.body.length.toLocaleString("en")} / {MAX_BODY.toLocaleString("en")}</bdi>
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} /> {t("Published: employees can read it and ask about it")}
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => setDraft(null)}>{t("Cancel")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={saving || !draft.title.trim() || !draft.body.trim() || draft.body.length > MAX_BODY} onClick={save}>{t("Save")}</button>
            </div>
          </div>
        )}

        <section className={CARD}>
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{t("All policies")}</h2>
            {may("CREATE") && !draft && (
              <button type="button" className={PRIMARY_BUTTON} onClick={() => setDraft({ id: null, title: "", body: "", published: false })}><Plus className="h-4 w-4" /> {t("Add a policy")}</button>
            )}
          </div>
          {failed ? <LoadProblem message={failed} onRetry={load} />
            : !data ? <p className="p-4 text-sm text-slate-400">{t("Loading...")}</p>
              : data.policies.length === 0 ? <p className="p-4 text-sm text-slate-500 dark:text-gray-400">{t(data.canEdit ? "No policies yet. Add your leave, attendance, travel or expense policy, and employees can read it and ask about it here." : "HR hasn't published any policies yet.")}</p> : (
                <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                  {data.policies.map((p) => (
                    <li key={p.id} id={`policy-${p.id}`} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" aria-expanded={open === p.id} className="text-start text-sm font-semibold text-slate-900 hover:underline dark:text-white" onClick={() => setOpen(open === p.id ? null : p.id)}>
                          <bdi>{p.title}</bdi>
                        </button>
                        {!p.published && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-[#222222] dark:text-gray-300">{t("Draft")}</span>}
                        <span className="text-xs text-slate-500 dark:text-gray-400">{t("Updated")} {formatDate(p.changedAt.slice(0, 10))}{p.changedBy ? ` · ${p.changedBy}` : ""}</span>
                        <span className="ms-auto flex gap-2">
                          {may("UPDATE") && <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => setDraft({ id: p.id, title: p.title, body: p.body, published: p.published })}>{t("Edit")}</button>}
                          {may("DELETE") && <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => remove(p)}>{t("Delete")}</button>}
                        </span>
                      </div>
                      {open === p.id && <p className="mt-2 max-w-4xl whitespace-pre-wrap text-sm text-slate-700 dark:text-gray-200" dir="auto">{p.body}</p>}
                    </li>
                  ))}
                </ul>
              )}
        </section>
      </div>
    </>
  );
}