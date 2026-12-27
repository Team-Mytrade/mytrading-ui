import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Download, Printer, RefreshCw, Sparkles } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { usePermissions } from "../../access/usePermissions";
import { companyFinancialYearStart } from "../../company/companyApi";
import { formatDateTime, formatMoney, formatNumber } from "../../company/format";
import { ToasterService } from "../../Services/ToasterService";
import { type Language, language as screenLanguage, t, useLanguage } from "../../i18n/i18n";
import { printPdfBlob } from "../../utils/pdfDocument";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INVOICE_API, apiError, saveBlob } from "./invoiceShared";
import {
  BALANCE_NAMES, FIGURE_NAMES, Pack, PackFigure, PackWords, changeText, figureText, goodNews, monthsBefore, packFileName, packMonth, packPdf, packRemarks,
} from "./managementPackFile";
import { TrendChart } from "./ProfitTrend";
import type { TrendPoint } from "./trendFigures";

interface Draft {
  text: string;
  // Numbers in it that aren't in the books' figures
  check: string[];
}

const API = `${INVOICE_API}/management-pack`;
const MAX = 4000;
const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const AMBER = "rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-300";
const MUTED = "text-xs text-slate-500 dark:text-gray-400";
const LINK = "font-semibold text-cyan-700 hover:underline dark:text-cyan-300";
const HEAD = "px-3 py-2 text-end text-[11px] font-semibold text-slate-500 dark:text-gray-400";
const CELL = "whitespace-nowrap px-3 py-2 text-end tabular-nums";
const ROW = "border-t border-slate-100 text-slate-700 dark:border-gray-800 dark:text-gray-200";
// These calls say on the page what happened: no general message besides (AuthContext)
const QUIET = { quiet: true } as object;
const LANGUAGES: { value: Language; label: string }[] = [{ value: "en", label: "English" }, { value: "ar", label: "العربية" }];
const NONE: Record<Language, string> = { en: "", ar: "" };

const lastMonth = () => {
  const now = new Date();
  return monthsBefore(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`, 1);
};

/** The minus stays before its figure on Arabic screens too. */
const Num = ({ children }: { children: string }) => <bdi dir="ltr">{children}</bdi>;

/**
 * The monthly management pack (reports.board-pack): an ended month's figures, twelve-month charts and commentary for the owners, printed
 * in English or Arabic. The figures come from the books; AI can write the commentary's first version, a person corrects and saves it.
 */
export default function ManagementPack() {
  const lang = useLanguage();
  const { canExport } = usePermissions();
  const [params, setParams] = useSearchParams();
  const asked = params.get("month") ?? "";
  const month = /^\d{4}-\d{2}$/.test(asked) ? asked : lastMonth();
  const [pack, setPack] = useState<Pack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [packLanguage, setPackLanguage] = useState<Language>(screenLanguage() === "ar" ? "ar" : "en");
  const [texts, setTexts] = useState<Record<Language, string>>(NONE);
  const [asking, setAsking] = useState(false);
  const [happened, setHappened] = useState("");
  const [same, setSame] = useState(true);
  const [busy, setBusy] = useState<"writing" | "saving" | "printing" | null>(null);
  const [wordsError, setWordsError] = useState<string | null>(null);
  const [made, setMade] = useState<{ language: Language; check: string[]; before: string } | null>(null);
  const turn = useRef(0);

  const savedOf = (l: Language): PackWords | undefined => pack?.words.find((w) => w.language === l);
  const unsavedIn = (l: Language) => !!pack && texts[l].trim() !== (savedOf(l)?.words ?? "").trim();
  const unsaved = unsavedIn("en") || unsavedIn("ar");
  const saved = savedOf(packLanguage);
  const other: Language = packLanguage === "en" ? "ar" : "en";
  const otherSaved = !!savedOf(other)?.words;
  const text = texts[packLanguage];

  const load = useCallback(async (wanted: string) => {
    const mine = ++turn.current;
    setLoading(true);
    setError(null);
    try {
      const { data } = await axios.get<Pack>(API, { params: { month: wanted, yearStart: companyFinancialYearStart() }, ...QUIET });
      if (mine !== turn.current) return;
      setPack(data);
      const of = (l: Language) => data.words.find((w) => w.language === l)?.words ?? "";
      setTexts({ en: of("en"), ar: of("ar") });
      setMade(null);
      setAsking(false);
      setHappened("");
      setWordsError(null);
    } catch (err) {
      if (mine !== turn.current) return;
      setPack(null);
      setError(t(apiError(err, "The management pack couldn't be made")));
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(month);
    return () => {
      turn.current += 1;
    };
  }, [load, month]);

  const setText = (value: string) => setTexts((all) => ({ ...all, [packLanguage]: value }));

  const write = async () => {
    const mine = turn.current;
    setBusy("writing");
    setWordsError(null);
    try {
      const { data } = await axios.post<Draft>(`${API}/${month}/draft`,
        { language: packLanguage, happened: happened.trim() || null, sameAsSaved: otherSaved && same, yearStart: companyFinancialYearStart() }, QUIET);
      if (mine !== turn.current) return;
      setMade({ language: packLanguage, check: data.check ?? [], before: text });
      setText(data.text);
      setAsking(false);
    } catch (err) {
      if (mine === turn.current) setWordsError(t(apiError(err, "The commentary couldn't be written")));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    const mine = turn.current;
    setBusy("saving");
    setWordsError(null);
    try {
      const { data } = await axios.put<PackWords>(`${API}/${month}/words/${packLanguage}`, { words: text, version: saved?.version ?? null }, QUIET);
      if (mine !== turn.current) return;
      setPack((was) => was && { ...was, words: [...was.words.filter((w) => w.language !== packLanguage), ...(data.words ? [data] : [])] });
      setText(data.words ?? "");
      setMade(null);
      ToasterService.success(t("Commentary saved"));
    } catch (err) {
      if (mine === turn.current) setWordsError(t(apiError(err, "The commentary couldn't be saved")));
    } finally {
      setBusy(null);
    }
  };

  const print = async (download: boolean) => {
    if (!pack) return;
    setBusy("printing");
    try {
      const blob = await packPdf(pack, packLanguage, saved?.words ?? "");
      if (download) saveBlob(blob, packFileName(pack, packLanguage));
      else printPdfBlob(blob);
    } catch {
      ToasterService.error(t("The PDF couldn't be made"));
    } finally {
      setBusy(null);
    }
  };

  const shown = pack?.visible && !pack.empty ? pack : null;
  const points: TrendPoint[] = (shown?.trend ?? []).map((m) => {
    const share = (part: number) => (Number(m.sales) > 0 ? Math.round((Number(part) / Number(m.sales)) * 1000) / 10 : null);
    return {
      axis: packMonth(m.month, lang, "short"), name: packMonth(m.month, lang), dates: "", part: null,
      revenue: Number(m.sales), gross: Number(m.grossProfit), net: Number(m.netProfit), grossPercent: share(m.grossProfit), netPercent: share(m.netProfit),
    };
  });

  return (
    <>
      <PageMeta title={t("Management Pack")} description="The month's figures, charts and commentary for the owners, in English or Arabic" />
      <PageBreadcrumb pageTitle="Management Pack" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex flex-wrap items-end justify-between gap-3 p-4`}>
          <div className="min-w-0 max-w-xl">
            <h2 className={CARD_TITLE}>{t("{month} on two pages", { month: packMonth(month, lang) })}</h2>
            <p className={MUTED}>{t("The month's key figures, charts and commentary for the owners and directors. Check the figures, write the commentary, then print it.")}</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("Month")}
              <input type="month" className={`${INPUT} mt-1 block font-normal`} value={month} max={lastMonth()} disabled={unsaved || busy !== null} data-pack-month
                title={unsaved ? t("Save or undo the commentary first") : undefined} onChange={(e) => e.target.value && setParams({ month: e.target.value }, { replace: true })} />
            </label>
            <div className="text-xs font-semibold text-slate-600 dark:text-gray-300">
              {t("Print in")}
              <span className="mt-1 flex gap-1" role="group" aria-label={t("Print in")}>
                {LANGUAGES.map((l) => (
                  <button key={l.value} type="button" aria-pressed={l.value === packLanguage} disabled={busy !== null} data-pack-language={l.value}
                    onClick={() => { setPackLanguage(l.value); setWordsError(null); setAsking(false); }}
                    className={`h-9 rounded-md px-3 text-xs font-semibold ring-1 ${l.value === packLanguage ? "bg-cyan-600 text-white ring-cyan-600" : "bg-white ring-slate-200 hover:bg-slate-50 dark:bg-gray-900 dark:ring-gray-700"}`}>
                    {l.label}
                  </button>
                ))}
              </span>
            </div>
            <button type="button" className={SECONDARY_BUTTON} disabled={loading || unsaved || busy !== null} onClick={() => void load(month)}><RefreshCw className="h-4 w-4" /> {t("Refresh")}</button>
            {canExport && shown && (
              <>
                <button type="button" className={SECONDARY_BUTTON} disabled={loading || busy !== null || unsavedIn(packLanguage)} onClick={() => void print(true)} data-pack-pdf><Download className="h-4 w-4" /> {t("PDF")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={loading || busy !== null || unsavedIn(packLanguage)} onClick={() => void print(false)} data-pack-print><Printer className="h-4 w-4" /> {t("Print")}</button>
              </>
            )}
          </div>
        </div>

        {error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
        {loading && !pack && <p className={MUTED}>{t("Working it out…")}</p>}
        {pack && !pack.visible && <p className={AMBER}>{t("The management pack is about the whole company, and you work in some of its branches.")}</p>}
        {pack?.visible && pack.empty && <p className={AMBER} data-pack-empty>{t("Nothing is in the profit and loss for {month}. Choose another month.", { month: packMonth(pack.month, lang) })}</p>}

        {shown && (
          <div className={`space-y-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            {(shown.openSteps.length > 0 || shown.missing.length > 0) && (
              <div className={AMBER} data-pack-remarks>
                {packRemarks({ ...shown, overdue: null }, lang).map((remark) => <p key={remark}>{remark}</p>)}
                {shown.openSteps.length > 0 && <Link className={LINK} to={`/monthClose?month=${shown.month}`}>{t("Open Month Close")}</Link>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {shown.figures.map((f) => <Tile key={f.key} figure={f} currency={shown.currency} lang={lang} />)}
            </div>

            <section className={`${CARD} space-y-3 p-4`} data-pack-words>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className={CARD_TITLE}>{t(packLanguage === "ar" ? "Commentary in Arabic" : "Commentary in English")}</h3>
                  <p className={MUTED}>
                    {saved?.by ? t("Saved by {name} on {date}", { name: saved.by, date: formatDateTime(saved.at ?? "") }) : t("None yet: the pack prints without it. Each language has its own.")}
                  </p>
                </div>
                {!asking && (
                  <span className="flex flex-wrap gap-2">
                    {shown.monthNotes && !text.trim() && (
                      <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={() => setText((shown.monthNotes ?? "").slice(0, MAX))}>{t("Use the Month Close notes")}</button>
                    )}
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={() => setAsking(true)} data-pack-ai><Sparkles className="h-4 w-4" /> {t("Write with AI")}</button>
                  </span>
                )}
              </div>

              {asking && (
                <div className="space-y-2 rounded-lg border border-cyan-100 bg-cyan-50/50 p-3 dark:border-cyan-900 dark:bg-cyan-950/20">
                  {otherSaved && (
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-gray-200">
                      <input type="checkbox" checked={same} disabled={busy !== null} onChange={(e) => setSame(e.target.checked)} data-pack-same />
                      {t(other === "en" ? "Say the same as the saved English commentary" : "Say the same as the saved Arabic commentary")}
                    </label>
                  )}
                  <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
                    {t("What happened this month (optional)")}
                    <textarea className={`${INPUT} mt-1 w-full font-normal`} rows={2} dir="auto" maxLength={1000} value={happened} disabled={busy !== null}
                      placeholder={t("e.g. moved to the new warehouse on 10 November")} onChange={(e) => setHappened(e.target.value)} />
                  </label>
                  <p className={MUTED}>{t("The month's totals, account names and closing steps go to the AI; the names of customers, products and vendors don't.")}</p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={() => setAsking(false)}>{t("Cancel")}</button>
                    <button type="button" className={PRIMARY_BUTTON} disabled={busy !== null} onClick={() => void write()} data-pack-write>
                      <Sparkles className="h-4 w-4" /> {t(busy === "writing" ? "Writing…" : "Write the commentary")}
                    </button>
                  </div>
                </div>
              )}

              {wordsError && <p className="text-xs text-rose-700 dark:text-rose-300" role="alert" data-pack-error>{wordsError}</p>}
              {made?.language === packLanguage && busy === null && (
                <div className="space-y-2" data-pack-made>
                  <p className={MUTED}>
                    {t("Written by AI from the figures on this page. Read and correct it, then save.")}{" "}
                    {made.before.trim() && <button type="button" className={LINK} onClick={() => { setText(made.before); setMade(null); }}>{t("Put my text back")}</button>}
                  </p>
                  {made.check.length > 0 && <p className={AMBER} data-pack-check>{t("Check these numbers: they aren't in the books' figures:")} <bdi>{made.check.join(" · ")}</bdi></p>}
                </div>
              )}

              <textarea className={`${INPUT} w-full`} dir={packLanguage === "ar" ? "rtl" : "ltr"} lang={packLanguage} rows={text ? Math.min(18, Math.max(6, text.split("\n").length + 2)) : 4} maxLength={MAX}
                value={text} disabled={busy !== null} aria-label={t(packLanguage === "ar" ? "Commentary in Arabic" : "Commentary in English")} onChange={(e) => setText(e.target.value)} data-pack-text />
              <div className="flex flex-wrap items-center justify-end gap-3">
                {unsavedIn(other) && <span className="text-xs text-amber-700 dark:text-amber-300">{t(other === "en" ? "The English commentary isn't saved yet" : "The Arabic commentary isn't saved yet")}</span>}
                {unsavedIn(packLanguage) && (
                  <>
                    <span className="text-xs text-amber-700 dark:text-amber-300" data-pack-unsaved>{t("Not saved yet: save it before printing")}</span>
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={() => { setText(saved?.words ?? ""); setMade(null); }}>{t("Undo")}</button>
                  </>
                )}
                <button type="button" className={PRIMARY_BUTTON} disabled={busy !== null || !unsavedIn(packLanguage)} onClick={() => void save()} data-pack-save>{t(busy === "saving" ? "Saving…" : "Save commentary")}</button>
              </div>
            </section>

            <KeyFigures pack={shown} lang={lang} />

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
              <TrendChart title="Revenue and profit" points={points} series={["revenue", "gross", "net"]} value={(v) => formatMoney(v, { currency: shown.currency, whole: true })} tick={(v) => formatMoney(v, { currency: shown.currency, compact: true })} />
              <TrendChart title="Margins" points={points} series={["grossPercent", "netPercent"]} value={(v) => `${formatNumber(v, 1, 1)}%`} tick={(v) => `${v}%`} percent connect />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Table name="Money at the end of the month" head={["", "Month end", "A month before", "Change"]} empty="Nothing to show"
                rows={shown.balances.map((b) => [t(BALANCE_NAMES[b.key] ?? b.key), formatNumber(b.now, 0), formatNumber(b.lastMonth, 0), changeText(null, b.now, b.lastMonth, lang) || "—"])}
                foot={shown.overdue && (
                  <p className={MUTED} data-pack-overdue>
                    {packRemarks({ ...shown, openSteps: [], missing: [] }, lang)[0]}{" "}
                    {t("Customers owe {late}, of it {old} more than 90 days late. We are late paying vendors {owed}.", {
                      late: formatNumber(shown.overdue.receivable, 0), old: formatNumber(shown.overdue.receivableOver90, 0), owed: formatNumber(shown.overdue.payable, 0),
                    })}
                  </p>
                )} />
              <Table name="Largest expenses" head={["", packMonth(shown.month, lang, "short"), "Last month", "Change"]} empty="Nothing to show"
                rows={shown.expenses.map((e) => [e.name, formatNumber(e.now, 0), formatNumber(e.lastMonth, 0), changeText(null, e.now, e.lastMonth, lang) || "—"])} />
              <Table name="Largest customers" head={["", "Sales before tax", "Share"]} empty="Nothing to show"
                rows={shown.customers.map((r) => [r.name, formatNumber(r.amount, 0), r.share === null ? "—" : `${formatNumber(r.share, 1, 1)}%`])} />
              <Table name="Best-selling products" head={["", "Sales before tax", "Share"]} empty="Nothing to show"
                rows={shown.products.map((r) => [r.name, formatNumber(r.amount, 0), r.share === null ? "—" : `${formatNumber(r.share, 1, 1)}%`])} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

const Tile = ({ figure: f, currency, lang }: { figure: PackFigure; currency: string; lang: Language }) => {
  const change = changeText(f.key, f.now, f.lastMonth, lang);
  const good = goodNews(f.key, f.now, f.lastMonth);
  return (
    <div className={`${CARD} p-4`} data-pack-tile={f.key}>
      <p className={MUTED}>{t(FIGURE_NAMES[f.key])}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
        <Num>{f.key === "GROSS_MARGIN" || f.now === null ? figureText(f.key, f.now) : formatMoney(f.now, { currency, compact: true })}</Num>
      </p>
      <p className={`mt-1 text-xs ${!change || good === null ? "text-slate-500 dark:text-gray-400" : good ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
        {change ? t("{change} on last month", { change: `\u2066${change}\u2069` }) : "—"}
      </p>
    </div>
  );
};

const KeyFigures = ({ pack, lang }: { pack: Pack; lang: Language }) => {
  const budget = pack.figures.some((f) => f.budget !== null);
  const then = (f: PackFigure, value: number | null) => {
    const change = changeText(f.key, f.now, value, lang);
    return (
      <td className={CELL}>
        <Num>{figureText(f.key, value)}</Num>
        {change && <span className="block text-[11px] text-slate-500 dark:text-gray-400"><Num>{change}</Num></span>}
      </td>
    );
  };
  return (
    <section className={CARD} data-pack-figures>
      <div className="flex flex-wrap items-baseline justify-between gap-2 p-4 pb-2">
        <h3 className={CARD_TITLE}>{t("Key figures")}</h3>
        <p className={MUTED}>{t("Amounts in {currency}", { currency: pack.currency })} · {t("Year to date from {month}", { month: packMonth(pack.yearFrom, lang) })}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={`${HEAD} text-start`} aria-label={t("Figure")} />
              <th className={HEAD}>{packMonth(pack.month, lang)}</th>
              <th className={HEAD}>{t("Last month")}</th>
              <th className={HEAD}>{t("Same month last year")}</th>
              {budget && <th className={HEAD}>{t("Budget")}</th>}
              <th className={HEAD}>{t("Year to date")}</th>
              <th className={HEAD}>{t("Same months last year")}</th>
            </tr>
          </thead>
          <tbody>
            {pack.figures.map((f) => (
              <tr key={f.key} className={ROW}>
                <th scope="row" className="whitespace-nowrap px-3 py-2 text-start font-medium">{t(FIGURE_NAMES[f.key])}</th>
                <td className={`${CELL} font-semibold`}><Num>{figureText(f.key, f.now)}</Num></td>
                {then(f, f.lastMonth)}
                {then(f, f.lastYear)}
                {budget && then(f, f.budget)}
                <td className={CELL}><Num>{figureText(f.key, f.yearToDate)}</Num></td>
                <td className={CELL}><Num>{figureText(f.key, f.yearToDateLastYear)}</Num></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const Table = ({ name, head, rows, empty, foot }: { name: string; head: string[]; rows: string[][]; empty: string; foot?: React.ReactNode }) => (
  <section className={`${CARD} p-4`}>
    <h3 className={CARD_TITLE}>{t(name)}</h3>
    {rows.length === 0 ? <p className={`mt-2 ${MUTED}`}>{t(empty)}</p> : (
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr>{head.map((h, i) => <th key={i} className={i ? HEAD : `${HEAD} text-start`}>{h && t(h)}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, n) => (
              <tr key={n} className={ROW}>
                {row.map((cell, i) => i === 0 ? <th key={i} scope="row" className="px-3 py-2 text-start font-normal" dir="auto">{cell}</th> : <td key={i} className={CELL}><Num>{cell}</Num></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
    {foot && <div className="mt-3">{foot}</div>}
  </section>
);
