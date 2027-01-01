import { useCallback, useEffect, useRef, useState } from "react";
import axios, { AxiosRequestConfig } from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { Sparkles } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import { ToasterService } from "../../Services/ToasterService";
import { askConfirm } from "../../Services/dialogs";
import { usePermissions } from "../../access/usePermissions";
import { formatDate, formatNumber } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { Article, ARTICLES_API as API, CATEGORY, helpTr as tr } from "./helpArticles";
import LoadProblem from "../../components/common/LoadProblem";
import DictateButton from "../../voice/DictateButton";

/**
 * CRM → Knowledge base: what the company knows about problems it has solved before, for its own staff. Published articles show
 * on tickets like them (TicketArticles). With the smart check service.knowledge-articles on, problems solved three times or more
 * without an article come first, and AI drafts one from those tickets when asked; a person reads, saves and publishes it.
 */

interface Solved { id: number; ticketNumber: string; subject: string; customerName: string | null; solvedAt: string | null; resolution: string }
interface Group { subject: string; category: string | null; productName: string | null; count: number; customers: number; ticketIds: number[]; tickets: Solved[] }
interface Suggestions { on: boolean; more: number; groups: Group[] }
interface AiDraft { title: string; problem: string; answer: string; note: string; check: string[]; read: number }
interface Form { id: number | null; title: string; problem: string; answer: string; category: string; productName: string; published: boolean; ticketIds: number[] | null }

// These calls say themselves how they went
const QUIET = { quiet: true } as AxiosRequestConfig;
const MAX = 10000;
const HIDDEN = "knowledgeBase.notNeeded";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const NOTE = "text-xs text-slate-500 dark:text-gray-400";
const LINK = "font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
const EMPTY: Form = { id: null, title: "", problem: "", answer: "", category: "", productName: "", published: false, ticketIds: null };

// "Not needed", on this device: comes back once three more were solved
const oldest = (g: Group) => String(Math.min(...g.ticketIds));
const readHidden = (): Record<string, number> => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? "{}");
    return kept && typeof kept === "object" && !Array.isArray(kept) ? (kept as Record<string, number>) : {};
  } catch {
    return {};
  }
};

export default function KnowledgeBase() {
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const [params] = useSearchParams();
  const wanted = Number(params.get("open")) || null;
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [found, setFound] = useState<Suggestions | null>(null);
  const [hidden, setHidden] = useState(readHidden);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<number | null>(wanted);
  const [looking, setLooking] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [ai, setAi] = useState<AiDraft | null>(null);
  const [drafting, setDrafting] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLFormElement>(null);

  const load = useCallback(() => Promise.all([
    axios.get<Article[]>(API).then((r) => { setArticles(r.data ?? []); setFailed(null); }, (e) => setFailed(apiError(e, tr("The articles could not be loaded")))),
    axios.get<Suggestions>(`${API}/suggestions`).then((r) => setFound(r.data), () => setFound(null)),
  ]), []);
  useEffect(() => { load(); }, [load]);
  const loaded = articles !== null;
  useEffect(() => {
    if (loaded && wanted) document.getElementById(`article-${wanted}`)?.scrollIntoView({ block: "start" });
  }, [loaded, wanted]);
  const formFor = form ? `${form.id ?? "new"}|${form.ticketIds?.[0] ?? ""}` : null;
  useEffect(() => {
    if (formFor) box.current?.scrollIntoView({ block: "start" });
  }, [formFor]);

  // What is typed already isn't lost without asking
  const start = async (next: Form, draft: AiDraft | null = null) => {
    if (form && (form.title.trim() || form.answer.trim()) && !(await askConfirm(tr("Leave the article you are writing? What you typed is lost."), tr("Leave it")))) return;
    setForm(next);
    setAi(draft);
  };
  const from = (g: Group): Form => ({ ...EMPTY, title: g.subject.slice(0, 200), answer: g.tickets[0]?.resolution ?? "", category: g.category ?? "", productName: g.productName ?? "", ticketIds: g.ticketIds });
  const draft = async (g: Group) => {
    setDrafting(oldest(g));
    try {
      const { data } = await axios.post<AiDraft>(`${API}/draft`, { ticketIds: g.ticketIds, language: language() }, QUIET);
      await start({ ...from(g), title: data.title, problem: data.problem, answer: data.answer }, data);
    } catch (e) {
      ToasterService.error(t(apiError(e, tr("The article could not be drafted"))));
    } finally {
      setDrafting(null);
    }
  };
  const notNeeded = (g: Group) => {
    const next = { ...readHidden(), [oldest(g)]: g.count };
    try {
      localStorage.setItem(HIDDEN, JSON.stringify(next));
    } catch {
      // Until the page is opened again
    }
    setHidden(next);
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    const body = { title: form.title.trim(), problem: form.problem, answer: form.answer, category: form.category || null, productName: form.productName, status: form.published ? "PUBLISHED" : "DRAFT", ticketIds: form.ticketIds };
    try {
      const { data } = form.id == null ? await axios.post<Article>(API, body, QUIET) : await axios.put<Article>(`${API}/${form.id}`, body, QUIET);
      ToasterService.success(tr(form.published ? "Article published" : "Draft kept"));
      setForm(null);
      setAi(null);
      setSearch("");
      setOpen(data.id);
      await load();
    } catch (e) {
      ToasterService.error(t(apiError(e, tr("The article was not saved"))));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (a: Article) => {
    if (!(await askConfirm(tr("Delete this article? It no longer shows on tickets."), t("Delete")))) return;
    try {
      await axios.delete(`${API}/${a.id}`, QUIET);
      ToasterService.success(tr("Article deleted"));
      if (form?.id === a.id) setForm(null);
      await load();
    } catch (e) {
      ToasterService.error(t(apiError(e, tr("The article was not deleted"))));
    }
  };

  const groups = (found?.on ? found.groups : []).filter((g) => !(hidden[oldest(g)] && g.count < hidden[oldest(g)] + 3));
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (articles ?? []).filter((a) => {
    const text = [a.title, a.problem, a.answer, a.productName, a.category && t(CATEGORY[a.category] ?? a.category)].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const kind = (category: string | null, product: string | null) => [category && t(CATEGORY[category] ?? category), product].filter(Boolean).join(" · ");
  const tooLong = !!form && (form.answer.length > MAX || form.problem.length > MAX);

  return (
    <>
      <PageMeta title={t("Knowledge base")} description="Problems the company has solved before, and what solves them" />
      <PageBreadcrumb pageTitle="Knowledge base"
        actions={canCreate ? <AddButton label={tr("New article")} onClick={() => start(EMPTY)} /> : undefined} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="article-search">{tr("Search the articles")}</label>
          <input id="article-search" type="search" dir="auto" className={`${INPUT} max-w-md flex-1`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr("Search the articles")} />
        </div>

        {form && (
          <form ref={box} className={`${CARD} space-y-3 p-4`} onSubmit={(e) => { e.preventDefault(); save(); }} data-article-form>
            <h2 className={CARD_TITLE}>{tr(form.id == null ? "New article" : "Change the article")}</h2>
            {ai && (
              <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200" role="status">
                <p>{tr("Drafted by AI from {n} solved tickets. Check it against them before you publish it.", { n: formatNumber(ai.read) })}</p>
                {ai.note && <p dir="auto">{ai.note}</p>}
                {ai.check.length > 0 && <p>{tr("These numbers aren't in the tickets:")} <bdi>{ai.check.join(" · ")}</bdi></p>}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <label className={LABEL} htmlFor="article-title">{t("Title")}</label>
                <DictateButton onReset={null} value={form.title} maxLength={200} onChange={(text) => setForm((f) => (f ? { ...f, title: text } : f))} className="mb-1" />
              </div>
              <input id="article-title" dir="auto" className={INPUT} maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={tr("The problem, as a customer would say it")} />
            </div>
            <div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <label className={LABEL} htmlFor="article-problem">{tr("How it shows")}</label>
                <DictateButton value={form.problem} onChange={(text) => setForm((f) => (f ? { ...f, problem: text } : f))} className="mb-1" />
              </div>
              <textarea id="article-problem" dir="auto" rows={3} className={INPUT} value={form.problem} onChange={(e) => setForm({ ...form, problem: e.target.value })} />
              <p className={`mt-1 ${NOTE}`}>{tr("Use the customers' own words: tickets with the same words find the article.")}</p>
            </div>
            <div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <label className={LABEL} htmlFor="article-answer">{tr("What solves it")}</label>
                <DictateButton value={form.answer} maxLength={MAX} onChange={(text) => setForm((f) => (f ? { ...f, answer: text } : f))} className="mb-1" />
              </div>
              <textarea id="article-answer" dir="auto" rows={8} className={INPUT} value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} />
              <p className={`mt-1 ${NOTE}`}>{tr("Leave out customers' names and what was agreed with one of them.")}</p>
              {tooLong && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{tr("Up to {n} characters", { n: formatNumber(MAX) })}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL} htmlFor="article-category">{t("Category")}</label>
                <select id="article-category" className={INPUT} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="">{tr("Any")}</option>
                  {Object.entries(CATEGORY).map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL} htmlFor="article-product">{t("Product")}</label>
                <input id="article-product" dir="auto" className={INPUT} maxLength={200} value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> {tr("Published: shows on tickets like it")}
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={() => { setForm(null); setAi(null); }}>{t("Cancel")}</button>
              <button type="submit" className={PRIMARY_BUTTON} disabled={saving || !form.title.trim() || !form.answer.trim() || tooLong}>{t("Save")}</button>
            </div>
          </form>
        )}

        {canCreate && groups.length > 0 && (
          <section className={`${CARD} p-4`} data-smart-check="knowledge-articles" aria-label={tr("Solved again and again, without an article")}>
            <h2 className={CARD_TITLE}>{tr("Solved again and again, without an article")}</h2>
            <p className={NOTE}>{tr("From tickets of the last 12 months that share the same words. Draft with AI sends what was reported, answered and done; names, phone numbers, email addresses and serial numbers on the ticket are taken out first.")}</p>
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
              {groups.map((g) => {
                const key = oldest(g);
                return (
                  <li key={key} className="space-y-1 break-words py-3" data-group={key}>
                    <p className="text-sm font-medium text-slate-900 dark:text-white"><bdi>{g.subject}</bdi></p>
                    <p className={NOTE}>
                      {tr("Tickets: {n}", { n: formatNumber(g.count) })}{g.customers > 0 && <> · {tr("Customers: {n}", { n: formatNumber(g.customers) })}</>}{kind(g.category, g.productName) && <> · <bdi>{kind(g.category, g.productName)}</bdi></>}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <button type="button" className={`inline-flex items-center gap-1 ${LINK}`} disabled={drafting !== null || saving} onClick={() => draft(g)}><Sparkles className="h-3.5 w-3.5" />{tr(drafting === key ? "Drafting…" : "Draft with AI")}</button>
                      <button type="button" className={LINK} disabled={drafting !== null || saving} onClick={() => start(from(g))}>{tr("Write it myself")}</button>
                      <button type="button" className={LINK} aria-expanded={looking === key} onClick={() => setLooking(looking === key ? null : key)}>{tr(looking === key ? "Hide the tickets" : "Show the tickets")}</button>
                      <button type="button" className={LINK} disabled={drafting !== null} onClick={() => notNeeded(g)}>{tr("Not needed")}</button>
                    </p>
                    {looking === key && (
                      <ul className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-[#222222] dark:text-gray-300">
                        {g.tickets.map((x) => (
                          <li key={x.id}>
                            <Link className={LINK} to={`/tickets?show=${x.id}`}>{x.ticketNumber}</Link> <bdi>{x.subject}</bdi>{x.customerName && <> · <bdi>{x.customerName}</bdi></>}{x.solvedAt && <> · {formatDate(x.solvedAt.slice(0, 10))}</>}
                            <span className="line-clamp-3 whitespace-pre-wrap" dir="auto">{x.resolution}</span>
                          </li>
                        ))}
                        {g.count > g.tickets.length && <li>{tr("And more: {n}", { n: formatNumber(g.count - g.tickets.length) })}</li>}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            {(found?.more ?? 0) > 0 && <p className={NOTE}>{tr("More such problems: {n}", { n: formatNumber(found?.more ?? 0) })}</p>}
          </section>
        )}

        <section className={CARD}>
          <h2 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{tr("Articles")}</h2>
          {failed ? <LoadProblem message={failed} onRetry={load} />
            : !articles ? <p className="p-4 text-sm text-slate-400">{t("Loading...")}</p>
              : shown.length === 0 ? <p className="p-4 text-sm text-slate-500 dark:text-gray-400">{tr(articles.length ? "No article has all these words." : "No articles yet. Write down what solves a problem you see often, and it shows on the next ticket like it.")}</p> : (
                <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                  {shown.map((a) => (
                    <li key={a.id} id={`article-${a.id}`} className="break-words px-4 py-3">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button type="button" aria-expanded={open === a.id} className="text-start text-sm font-semibold text-slate-900 hover:underline dark:text-white" onClick={() => setOpen(open === a.id ? null : a.id)}><bdi>{a.title}</bdi></button>
                        {a.status === "DRAFT" && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-[#222222] dark:text-gray-300">{t("Draft")}</span>}
                        <span className={NOTE}>{kind(a.category, a.productName) && <><bdi>{kind(a.category, a.productName)}</bdi> · </>}{t("Updated")} {formatDate(a.updatedDate.slice(0, 10))}{(a.changedBy || a.writtenBy) && <> · <bdi>{a.changedBy || a.writtenBy}</bdi></>}</span>
                        <span className="ms-auto flex gap-3 text-xs">
                          {canUpdate && <button type="button" className={LINK} disabled={saving} onClick={() => start({ id: a.id, title: a.title, problem: a.problem ?? "", answer: a.answer, category: a.category ?? "", productName: a.productName ?? "", published: a.status === "PUBLISHED", ticketIds: null })}>{t("Edit")}</button>}
                          {canDelete && <button type="button" className={LINK} disabled={saving} onClick={() => remove(a)}>{t("Delete")}</button>}
                        </span>
                      </div>
                      {open === a.id && (
                        <div className="mt-2 max-w-4xl space-y-2 text-sm text-slate-700 dark:text-gray-200">
                          {a.problem && <div><h3 className={LABEL}>{tr("How it shows")}</h3><p className="whitespace-pre-wrap" dir="auto">{a.problem}</p></div>}
                          <div><h3 className={LABEL}>{tr("What solves it")}</h3><p className="whitespace-pre-wrap" dir="auto">{a.answer}</p></div>
                          {a.ticketCount > 0 && (
                            <p className={NOTE}>
                              {tr("Written from solved tickets:")} {a.tickets.map((x) => <span key={x.id}><Link className={LINK} to={`/tickets?show=${x.id}`}>{x.ticketNumber}</Link> </span>)}
                              {a.ticketCount > a.tickets.length && tr("(not open to you: {n})", { n: formatNumber(a.ticketCount - a.tickets.length) })}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
        </section>
      </div>
    </>
  );
}
