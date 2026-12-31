import { useEffect, useState } from "react";
import axios from "axios";
import { BookCheck, ChevronDown, FileSpreadsheet, Pencil, RotateCcw } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { formatAmount, formatDate, todayIso } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { apiError, saveBlob } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import CorporateTaxBooks from "./CorporateTaxBooks";
import { CT_API, CtBooks, QUIET, percentText, periodText } from "./corporateTaxShared";
import { CELL, INPUT, LABEL, NOTE, PLAIN, TD, TH, num, shownNumber } from "./corporateTaxUi";
import type { GroupPeriod } from "./CorporateTaxGroup";

/* ================= The tax group in the books (LEAD-30 step 3) ================= */

type Method = "INCOME" | "ALONE" | "PARENT" | "OWN";

interface GroupBooks {
  returnId: number;
  payable: number | null;
  books: CtBooks;
  method: Method;
  shares: { company: string; name: string; parent: boolean; share: number; posted: number; toPost: number }[];
  entries: {
    id: number; company: string; name: string; date: string; amount: number; parentEntry: string | null; companyEntry: string | null;
    status: "POSTING" | "POSTED" | "CANCELLED"; undoneOn: string | null; undoneReason: string | null;
  }[];
  sharesDate: string;
}

const METHODS: Record<Method, { label: string; hint: string }> = {
  INCOME: { label: "By each company's part of the income", hint: "A company with a loss carries nothing and gets nothing for it." },
  ALONE: { label: "By what each would pay alone", hint: "What the group saves is shared in the same proportion." },
  PARENT: { label: "The parent carries it all", hint: "Nothing is posted in the other companies." },
  OWN: { label: "As agreed: enter the amounts", hint: "A negative amount pays a company for a loss the others used. The parent carries the rest." },
};

const some = (v: number) => Math.abs(Number(v)) > 0.004;
const Money = ({ value }: { value: number }) => <bdi dir="ltr">{formatAmount(value)}</bdi>;
const PANEL = "space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-gray-700 dark:bg-[#1c1c1c]";

/** The group's tax in the parent's books, and what each company carries of it. */
export const GroupBooksCards: React.FC<{ view: GroupPeriod; canEdit: boolean }> = ({ view, canEdit }) => {
  const id = view.groupReturn?.id;
  const base = `${CT_API}/group/returns/${id}`;
  const [books, setBooks] = useState<GroupBooks | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const payable = view.figures?.payable;

  useEffect(() => {
    if (!id) return;
    let current = true;
    setProblem("");
    axios.get<GroupBooks>(`${CT_API}/group/returns/${id}/books`, QUIET)
      .then(({ data }) => current && setBooks(data))
      .catch((err) => current && setProblem(apiError(err, t("The entries in the books could not be read"))));
    return () => { current = false; };
  }, [id, payable, view.groupReturn?.status]);

  const run = async (work: () => Promise<{ data: GroupBooks }>, failed: string, done?: () => void) => {
    try {
      setBusy(true);
      const { data } = await work();
      setBooks(data);
      done?.();
    } catch (err) {
      ToasterService.error(t(failed), apiError(err, ""));
      // Some companies' shares may be posted already
      if (failed === "The shares could not be posted") axios.get<GroupBooks>(`${base}/books`, QUIET).then(({ data }) => setBooks(data)).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  if (!id) return null;
  if (problem) return <p className={NOTE}>{problem}</p>;
  if (!books) return <p className="text-sm text-slate-500">{t("Reading the entries…")}</p>;
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
      <CorporateTaxBooks view={{ id, periodStart: view.from, result: { payable: books.payable ?? books.books.posted } }} books={books.books} canEdit={canEdit} busy={busy} run={run} base={`${base}/books`} />
      <Shares view={view} books={books} canEdit={canEdit} busy={busy} run={run} base={base} />
    </div>
  );
};

type Run = (work: () => Promise<{ data: GroupBooks }>, failed: string, done?: () => void) => void;

const Shares: React.FC<{ view: GroupPeriod; books: GroupBooks; canEdit: boolean; busy: boolean; run: Run; base: string }> = ({ view, books, canEdit, busy, run, base }) => {
  const [form, setForm] = useState<{ method: Method; amounts: Record<string, string> } | null>(null);
  const [posting, setPosting] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<{ id: number; reason: string } | null>(null);
  const others = books.shares.filter((s) => !s.parent);
  const toPost = others.some((s) => some(s.toPost));
  const whole = !some(books.books.toPost);
  // Of the companies in it now: one that left only has its old share taken back
  const members = view.members.filter((m) => !m.parent);
  const left = Number(books.payable ?? 0) - (form ? members.reduce((n, m) => n + (Number(form.amounts[m.tenantId]) || 0), 0) : 0);

  return (
    <div className={`${CARD} space-y-3 p-4 xl:col-span-2`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className={CARD_TITLE}>{t("What each company carries (AED)")}</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{t(METHODS[books.method].label)}. {t(METHODS[books.method].hint)}</p>
        </div>
        {canEdit && !form && books.payable !== null && (
          <button type="button" className={SECONDARY_BUTTON} disabled={busy}
            onClick={() => setForm({ method: books.method, amounts: Object.fromEntries(others.map((s) => [s.company, shownNumber(s.share)])) })}><Pencil className="h-4 w-4" /> {t("Divide it otherwise")}</button>
        )}
      </div>

      {form && (
        <div className={PANEL}>
          <label className="block max-w-md"><span className={LABEL}>{t("How the tax is divided")}</span>
            <select className={`${INPUT} pe-8`} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as Method })}>
              {(Object.keys(METHODS) as Method[]).map((m) => <option key={m} value={m}>{t(METHODS[m].label)}</option>)}
            </select></label>
          {form.method === "OWN" && (
            <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
              {members.map((m) => (
                <label key={m.tenantId}><span className={LABEL}>{m.name}</span>
                  <input type="number" className={INPUT} value={form.amounts[m.tenantId] ?? ""} onChange={(e) => setForm({ ...form, amounts: { ...form.amounts, [m.tenantId]: e.target.value } })} /></label>
              ))}
              <p className="pb-2 text-sm text-slate-600 dark:text-gray-300">{t("The parent carries {amount}", { amount: `⁦${formatAmount(left)}⁩` })}</p>
            </div>
          )}
          <p className="text-xs text-slate-500 dark:text-gray-400">{t(METHODS[form.method].hint)} {t("The law sets no way: it is for the companies to agree, and to keep in writing.")}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy}
              onClick={() => run(() => axios.put(`${base}/shares`, { method: form.method, amounts: form.method === "OWN" ? Object.fromEntries(members.map((m) => [m.tenantId, num(form.amounts[m.tenantId] ?? "")])) : null }, QUIET),
                "The shares could not be saved", () => setForm(null))}>{busy ? t("Saving…") : t("Save")}</button>
          </div>
        </div>
      )}

      {books.shares.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr><th className={TH}>{t("Company")}</th>{["Share", "In the books", "To post"].map((h) => <th key={h} className={`${TH} text-end`}>{t(h)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {books.shares.map((s) => (
                <tr key={s.company}>
                  <td className={TD}>{s.name}{s.parent && <span className="block text-[11px] text-slate-400">{t("Parent company, which owes and pays the whole tax")}</span>}</td>
                  {[s.share, s.posted, s.toPost].map((v, i) => <td key={i} className={`${CELL} text-end tabular-nums ${Number(v) < 0 ? "text-rose-600" : PLAIN}`}><Money value={v} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canEdit && toPost && posting === null && (whole
        ? <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setPosting(books.sharesDate)}><BookCheck className="h-4 w-4" /> {t("Post the shares")}</button>
        : <p className={NOTE}>{t("Post the group's tax in the parent's books first; then its shares.")}</p>)}
      {canEdit && posting !== null && (
        <div className={PANEL}>
          <label className="block max-w-xs"><span className={LABEL}>{t("Date of the entries")}</span><input type="date" className={INPUT} min={view.from} max={todayIso()} value={posting} onChange={(e) => setPosting(e.target.value)} /></label>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("Posted in both books at once: Corporate Tax moves from the parent to the company, which then owes it to the parent. When it pays, enter a settlement under Consolidated Statements, Journals. Income before tax and the return stay the same.")}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setPosting(null)}>{t("Cancel")}</button>
            <button type="button" className={PRIMARY_BUTTON} disabled={busy || !posting} onClick={() => run(() => axios.post(`${base}/shares/post`, { date: posting || null }, QUIET), "The shares could not be posted", () => setPosting(null))}>{t("Post")}</button>
          </div>
        </div>
      )}

      {books.entries.map((e) => {
        const gone = e.status === "CANCELLED";
        return (
          <div key={e.id} className="border-t border-slate-100 pt-2 text-sm dark:border-gray-800">
            <div className="flex items-start justify-between gap-2">
              <span className={gone ? "text-slate-400 line-through" : "text-slate-700 dark:text-gray-200"}>
                {e.name} · {formatDate(e.date)}
                <span className="block text-xs text-slate-500 dark:text-gray-400">{e.status === "POSTING" ? t("Stopped halfway: take it back, then post again") : <bdi dir="ltr">{[e.parentEntry, e.companyEntry].filter(Boolean).join(" · ")}</bdi>}</span>
              </span>
              <span className="whitespace-nowrap tabular-nums text-slate-800 dark:text-gray-100"><bdi dir="ltr" className={gone ? "text-slate-400 line-through" : ""}>{formatAmount(e.amount)}</bdi>
                {canEdit && !gone && (
                  <button type="button" className="ms-2 align-middle text-slate-400 hover:text-rose-600" title={t("Take back")} aria-label={`${t("Take back")} ${e.name} ${formatAmount(e.amount)}`} onClick={() => setUndoing({ id: e.id, reason: "" })}>
                    <RotateCcw className="inline h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            </div>
            {gone && <p className="text-xs text-slate-500 dark:text-gray-400">{t("Taken back: {reason}", { reason: e.undoneReason ?? "" })}</p>}
            {undoing?.id === e.id && canEdit && !gone && (
              <div className={`mt-2 ${PANEL}`}>
                <label className="block"><span className={LABEL}>{t("Why it is taken back")}</span><input className={INPUT} maxLength={255} value={undoing.reason} onChange={(x) => setUndoing({ ...undoing, reason: x.target.value })} /></label>
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setUndoing(null)}>{t("Cancel")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || !undoing.reason.trim()} onClick={() => run(() => axios.post(`${base}/shares/${e.id}/undo`, { reason: undoing.reason }, QUIET), "It could not be taken back", () => setUndoing(null))}>{t("Take back")}</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

/* ================= For the auditor ================= */

export const GroupAuditorCard: React.FC<{ view: GroupPeriod }> = ({ view }) => {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    try {
      setBusy(true);
      const { data } = await axios.get(`${CT_API}/group/aggregated`, { params: { start: view.from }, responseType: "blob", ...QUIET });
      saveBlob(data, `tax-group-aggregated-${view.to}.xlsx`);
    } catch (err) {
      // A failed file request has its error as a file too
      const its = err as { response?: { data?: unknown } };
      const text = its.response?.data instanceof Blob ? await its.response.data.text().catch(() => "") : "";
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* not an answer of the service */ }
      ToasterService.error(t("The Excel file could not be made"), apiError(body ? { response: { ...its.response, data: body } } : err, ""));
    } finally {
      setBusy(false);
    }
  };
  if (!view.figures) return null;
  return (
    <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}>
      <div className="min-w-0 max-w-3xl">
        <h2 className={CARD_TITLE}>{t("Aggregated figures for the auditor")}</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
          {t("Every tax group needs audited aggregated statements, within nine months of the period's end. The file adds the companies' books up line by line before Corporate Tax, without what they owe and sold each other, beside the period before. Its first sheet lists what is left to complete by hand.")}
        </p>
      </div>
      <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={download}><FileSpreadsheet className="h-4 w-4" /> {busy ? t("Making the file…") : t("Excel")}</button>
    </div>
  );
};

/* ================= The top-up tax ================= */

interface TopUp {
  from: string;
  to: string;
  verdict: "BEFORE" | "FAR" | "RATE" | "NEAR" | "ONLY_UAE" | "IN";
  years: { from: string; to: string; fromBooks: number | null; used: number | null; euros: number | null; problem: string | null }[];
  entered: { eurRate: number | null; outsideUae: boolean | null; revenues: (number | null)[]; payroll: number | null; tangibleAssets: number | null };
  payrollInBooks: number | null;
  tangibleInBooks: number | null;
  estimate: {
    profit: number; coveredTax: number; effectiveRate: number | null; payroll: number; payrollRate: number; tangibleAssets: number; tangibleRate: number; carveOut: number;
    excess: number; topUpRate: number; tax: number;
  } | null;
}

const VERDICTS: Record<TopUp["verdict"], string> = {
  BEFORE: "The top-up tax counts for years that begin on 1 January 2025 or later.",
  FAR: "The group is far below the EUR 750 million line: the top-up tax doesn't concern it in this period.",
  RATE: "The revenue is large enough to look closer: enter what one euro is worth.",
  NEAR: "The group is near the line. Ask a tax adviser, and keep the figures below ready.",
  ONLY_UAE: "The group is large, but one with nothing outside the UAE isn't a multinational group: the top-up tax doesn't concern it as long as that stays so.",
  IN: "The group is over the line in two of the four years: the top-up tax probably concerns it in this period. Ask a tax adviser.",
};

type TopUpForm = { eurRate: string; outsideUae: string; revenues: string[]; payroll: string; tangibleAssets: string };

/** Closed until asked for: it reads four years of every company's books. */
export const TopUpCard: React.FC<{ view: GroupPeriod; canEdit: boolean }> = ({ view, canEdit }) => {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<TopUp | null>(null);
  const [problem, setProblem] = useState("");
  const [form, setForm] = useState<TopUpForm | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || data) return;
    let current = true;
    axios.get<TopUp>(`${CT_API}/group/top-up`, { params: { start: view.from }, ...QUIET })
      .then((r) => current && setData(r.data))
      .catch((err) => current && setProblem(apiError(err, t("The figures could not be read"))));
    return () => { current = false; };
  }, [open, data, view.from]);

  const text = (v: number | null) => (v === null ? "" : String(v));
  const edit = () => data && setForm({
    eurRate: text(data.entered.eurRate), outsideUae: data.entered.outsideUae === null ? "" : String(data.entered.outsideUae), revenues: data.entered.revenues.map(text),
    payroll: text(data.entered.payroll), tangibleAssets: text(data.entered.tangibleAssets),
  });
  const save = async () => {
    if (!form) return;
    try {
      setBusy(true);
      const r = await axios.put<TopUp>(`${CT_API}/group/top-up`, {
        eurRate: num(form.eurRate), outsideUae: form.outsideUae === "" ? null : form.outsideUae === "true", revenues: form.revenues.map(num), payroll: num(form.payroll), tangibleAssets: num(form.tangibleAssets),
      }, { params: { start: view.from }, ...QUIET });
      setData(r.data);
      setForm(null);
    } catch (err) {
      ToasterService.error(t("The figures could not be saved"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };
  const e = data?.estimate;
  const input = (label: string, value: string, change: (v: string) => void, placeholder?: number | null) => (
    <label key={label}><span className={LABEL}>{label}</span>
      <input type="number" min={0} className={INPUT} value={value} placeholder={placeholder ? formatAmount(placeholder) : undefined} onChange={(x) => change(x.target.value)} /></label>
  );

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <button type="button" className="flex w-full items-center justify-between gap-3 text-start" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><span className={`block ${CARD_TITLE}`}>{t("Top-up tax for large multinational groups")}</span>
          <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{t("15% for groups with EUR 750 million of revenue in at least two of the four years before, and business outside the UAE too")}</span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && problem && <p className={NOTE}>{problem}</p>}
      {open && !data && !problem && <p className="text-sm text-slate-500">{t("Reading four years of the companies' books…")}</p>}
      {open && data && (
        <>
          <p className={["NEAR", "IN", "RATE"].includes(data.verdict) ? NOTE : "text-sm text-slate-700 dark:text-gray-200"}>{t(VERDICTS[data.verdict])}</p>
          {form ? (
            <div className={PANEL}>
              <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-4">
                {data.years.map((y, i) => input(t("Revenue {period}", { period: periodText({ periodStart: y.from, periodEnd: y.to }) }), form.revenues[i],
                  (v) => setForm({ ...form, revenues: form.revenues.map((r, n) => (n === i ? v : r)) }), y.fromBooks))}
                {input(t("AED for one euro"), form.eurRate, (v) => setForm({ ...form, eurRate: v }))}
                <label><span className={LABEL}>{t("Company or branch outside the UAE")}</span>
                  <select className={`${INPUT} pe-8`} value={form.outsideUae} onChange={(x) => setForm({ ...form, outsideUae: x.target.value })}>
                    <option value="">–</option><option value="true">{t("Yes")}</option><option value="false">{t("No")}</option>
                  </select></label>
                {input(t("Payroll of the period (AED)"), form.payroll, (v) => setForm({ ...form, payroll: v }), data.payrollInBooks)}
                {input(t("Tangible assets, average (AED)"), form.tangibleAssets, (v) => setForm({ ...form, tangibleAssets: v }), data.tangibleInBooks)}
              </div>
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("What is left empty comes from the books. The euro is worth its average of the December before the year.")}</p>
              <div className="flex justify-end gap-2">
                <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{busy ? t("Saving…") : t("Save")}</button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]"><tr><th className={TH}>{t("Year before")}</th><th className={`${TH} text-end`}>{t("Revenue of the whole group (AED)")}</th><th className={`${TH} text-end`}>{t("In euros")}</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {data.years.map((y, i) => (
                    <tr key={y.from}>
                      <td className={TD}>{periodText({ periodStart: y.from, periodEnd: y.to })}{y.problem && <span className="block text-[11px] text-slate-400">{y.problem}</span>}</td>
                      <td className={`${TD} text-end tabular-nums`}>{y.used === null ? t("None in the books") : <Money value={y.used} />}{data.entered.revenues[i] !== null && <span className="block text-[11px] text-slate-400">{t("Entered")}</span>}</td>
                      <td className={`${TD} text-end tabular-nums`}>{y.euros === null ? "–" : <Money value={y.euros} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {e && !form && (
            <div className="grid grid-cols-1 gap-x-8 text-sm md:grid-cols-2">
              {([["Profit of the tax group before Corporate Tax", e.profit], ["Its Corporate Tax", e.coveredTax], ["Left out for payroll", e.payroll, e.payrollRate], ["Left out for tangible assets", e.tangibleAssets, e.tangibleRate],
                ["Profit the top-up tax is on", e.excess], ["Top-up tax, estimate", e.tax]] as [string, number, number?][]).map(([label, value, rate]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-t border-slate-100 py-1.5 dark:border-gray-800">
                  <span className="text-slate-500 dark:text-gray-400">{t(label)}</span>
                  <bdi dir="ltr" className="tabular-nums text-slate-800 dark:text-gray-100">{rate === undefined ? formatAmount(value) : `${formatAmount(value)} × ${percentText(Number(rate))}`}</bdi>
                </div>
              ))}
              <p className="mt-2 text-xs text-slate-500 md:col-span-2 dark:text-gray-400">
                {t("Tax paid is {rate} of the profit; the top-up brings it to 15%. Only a first look: the adjustments of profit and tax, the exceptions and other companies in the UAE aren't in it, and the return is a separate one.",
                  { rate: e.effectiveRate === null ? "–" : `⁦${percentText(Number(e.effectiveRate))}⁩` })}
              </p>
            </div>
          )}
          {canEdit && !form && data.verdict !== "BEFORE" && <button type="button" className={SECONDARY_BUTTON} onClick={edit}><Pencil className="h-4 w-4" /> {t("Enter the figures")}</button>}
        </>
      )}
    </div>
  );
};
