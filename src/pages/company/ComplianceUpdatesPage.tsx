import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
import { CheckCircleIcon, ScaleIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, formatDateTime, todayIso } from "../../company/format";
import { t, useLanguage } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import LoadProblem from "../../components/common/LoadProblem";

// Settings → Compliance updates (LEAD-19 step 1): the tax, e-invoicing and payroll rule changes for the company, from the
// rule book shipped with each release. Company administrators see every change; approvers see their area's. Step 2: changes
// not started yet under Coming up, and a data check that counts what is still to fix. Step 3: Rules in force, the values the
// company's tax and payroll calculations use, from the services that use them.

const API = "/v1/api/user/compliance/updates";
const RULES_API = "/v1/api/user/compliance/rules";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

type Text = { en: string; ar: string };
type Status = "TODO" | "COMING" | "DONE" | "EARLIER";
type Change = {
  id: string; release: string; area: string; startsOn: string; title: Text; whatChanged: Text; whatToDo: Text; page: string | null;
  law: string | null; checkedOn: string | null; status: Status; started: boolean; raisedAt: string | null; doneAt: string | null;
  doneByName: string | null; note: string | null; canMark: boolean;
  checkLabel: Text | null; checkPage: string | null; checkCount: number | null; checkAnswered: boolean;
};
type Page = { country: string | null; changes: Change[]; supportedCountry: boolean };
type Rule = { area: string; name: string; value: string; since: string | null; source: "MYTRADE" | "SETTINGS"; page: string | null };
type Rules = { country: string | null; rules: Rule[]; unanswered: string[] };
type Tab = Status | "RULES";

const AREAS: Record<string, string> = {
  VAT: "VAT", E_INVOICING: "E-invoicing", CORPORATE_TAX: "Corporate Tax", GST: "GST", TDS: "TDS / TCS", PAYROLL: "Payroll",
};
const TABS: [Status, string][] = [["TODO", "To do"], ["COMING", "Coming up"], ["DONE", "Done"], ["EARLIER", "Earlier changes"]];

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

function LeftToFix({ change }: { change: Change }) {
  const lang = useLanguage();
  if (!change.checkLabel || change.status === "DONE") return null;
  const label = lang === "ar" && change.checkLabel.ar ? change.checkLabel.ar : change.checkLabel.en;
  if (!change.checkAnswered) {
    return <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">{t("Could not count {what} just now.", { what: label })}</p>;
  }
  const count = change.checkCount ?? 0;
  return (
    <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${count > 0 ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"}`}>
      <span>{count > 0 ? t("Still to fix: {count} {what}", { count: String(count), what: label }) : t("Nothing left to fix: no {what}", { what: label })}</span>
      {count > 0 && change.checkPage && <Link to={change.checkPage} className="text-xs font-semibold underline">{t("Fix them")}</Link>}
    </div>
  );
}

function ChangeCard({ change, highlighted, onChanged }: { change: Change; highlighted: boolean; onChanged: () => void }) {
  const lang = useLanguage();
  const say = (x: Text) => (lang === "ar" && x.ar ? x.ar : x.en);
  const [marking, setMarking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const days = daysBetween(todayIso(), change.startsOn);
  const when = days > 0 ? t("Starts on {date} (in {count} days)", { date: formatDate(change.startsOn), count: String(days) })
    : days === 0 ? t("Starts today") : t("In force since {date}", { date: formatDate(change.startsOn) });
  const send = async (path: "done" | "reopen") => {
    try {
      setBusy(true);
      await axios.post(`${API}/${encodeURIComponent(change.id)}/${path}`, path === "done" ? { note } : undefined);
      onChanged();
      setMarking(false);
      setNote("");
      ToasterService.success(t(path === "done" ? "Marked done" : "Marked not done"));
    } catch (err) {
      ToasterService.error(t(apiError(err, "The change could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <article id={`change-${change.id}`} className={`${CARD} ${highlighted ? "ring-2 ring-cyan-500" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-cyan-50 px-2 py-0.5 font-semibold text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">{t(AREAS[change.area] ?? change.area)}</span>
        <span className={days > 0 ? "font-medium text-amber-700 dark:text-amber-300" : "text-slate-500 dark:text-gray-400"}>{when}</span>
      </div>
      <h3 className="mt-2 text-base font-semibold text-slate-800 dark:text-white">{say(change.title)}</h3>
      <dl className="mt-3 space-y-3 text-sm">
        <div>
          <dt className="text-xs font-semibold text-slate-500 dark:text-gray-400">{t("What changed")}</dt>
          <dd className="mt-0.5 text-slate-700 dark:text-gray-200">{say(change.whatChanged)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-slate-500 dark:text-gray-400">{t("What to do")}</dt>
          <dd className="mt-0.5 text-slate-700 dark:text-gray-200">{say(change.whatToDo)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
        {change.law && <><bdi>{change.law}</bdi> · </>}
        {change.checkedOn ? t("Checked against the law on {date}", { date: formatDate(change.checkedOn) }) : t("Not yet checked against the law by a person: confirm with your adviser")}
      </p>
      <LeftToFix change={change} />
      {change.status === "DONE" && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
          <CheckCircleIcon className="me-1 inline h-4 w-4" />
          {t("Done by {name} on {date}", { name: change.doneByName ?? "", date: change.doneAt ? formatDateTime(change.doneAt) : "" })}
          {change.note && <p className="mt-1 whitespace-pre-line text-emerald-900 dark:text-emerald-100"><bdi>{change.note}</bdi></p>}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {change.page && (
          <Link to={change.page} className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200">
            {t("Open the page")}
          </Link>
        )}
        {change.status !== "DONE" && change.canMark && !marking && (
          <button type="button" onClick={() => setMarking(true)} className="inline-flex h-9 items-center rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700">
            {t("Mark done")}
          </button>
        )}
        {change.status === "DONE" && change.canMark && (
          <button type="button" disabled={busy} onClick={() => send("reopen")} className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200">
            {t("Mark not done")}
          </button>
        )}
      </div>
      {marking && (
        <div className="mt-3 space-y-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300">{t("What you did (optional)")}</span>
            <textarea className={INPUT} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => send("done")} className="h-9 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-50">{t(busy ? "Saving…" : "Mark done")}</button>
            <button type="button" disabled={busy} onClick={() => setMarking(false)} className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200">{t("Cancel")}</button>
          </div>
        </div>
      )}
    </article>
  );
}

const SERVICE_NAMES: Record<string, string> = { invoice: "Finance", payroll: "Payroll" };

function RulesInForce() {
  const [rules, setRules] = useState<Rules | null | "failed">(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    axios.get<Rules>(RULES_API).then((res) => live && setRules(res.data)).catch(() => live && setRules("failed"));
    return () => {
      live = false;
    };
  }, [again]);
  if (rules === null) return <section className={CARD}><p className="text-sm text-gray-500">{t("Loading…")}</p></section>;
  if (rules === "failed") return <section className={CARD}><LoadProblem message="The rules could not be loaded." onRetry={() => setAgain((n) => n + 1)} /></section>;
  const areas = [...new Set(rules.rules.map((r) => r.area))];
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
        {t("The values MyTrade's tax and payroll calculations use for your company. Built in: they change with MyTrade releases. Your settings: you can change them on their page.")}
      </p>
      {rules.unanswered.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          {t("Not shown just now: {what}. Try again shortly.", { what: rules.unanswered.map((s) => t(SERVICE_NAMES[s] ?? s)).join(", ") })}
        </p>
      )}
      {areas.length === 0 && <section className={CARD}><p className="text-sm text-gray-500">{t("No rules to show for your company.")}</p></section>}
      {areas.map((area) => (
        <section key={area} className={CARD}>
          <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-white">{t(AREAS[area] ?? area)}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-start text-xs text-slate-500 dark:border-gray-700 dark:text-gray-400">
                  <th className="py-2 pe-3 text-start font-semibold">{t("Rule")}</th>
                  <th className="py-2 pe-3 text-start font-semibold">{t("Value")}</th>
                  <th className="py-2 pe-3 text-start font-semibold">{t("Since")}</th>
                  <th className="py-2 text-start font-semibold">{t("Comes from")}</th>
                </tr>
              </thead>
              <tbody>
                {rules.rules.filter((r) => r.area === area).map((r) => (
                  <tr key={r.name} className="border-b border-gray-100 align-top last:border-0 dark:border-gray-800">
                    <td className="py-2 pe-3 font-medium text-slate-800 dark:text-gray-100">
                      {r.page ? <Link to={r.page} className="hover:underline"><bdi>{r.name}</bdi></Link> : <bdi>{r.name}</bdi>}
                    </td>
                    <td className="py-2 pe-3 text-slate-700 dark:text-gray-200"><bdi>{r.value}</bdi></td>
                    <td className="whitespace-nowrap py-2 pe-3 text-slate-500 dark:text-gray-400">{r.since ? formatDate(r.since) : "—"}</td>
                    <td className="whitespace-nowrap py-2 text-xs">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${r.source === "SETTINGS" ? "bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300" : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-gray-300"}`}>
                        {t(r.source === "SETTINGS" ? "Your settings" : "Built into MyTrade")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

export default function ComplianceUpdatesPage() {
  const location = useLocation();
  const show = useMemo(() => new URLSearchParams(location.search).get("show"), [location.search]);
  const [page, setPage] = useState<Page | null | "failed">(null);
  const [tab, setTab] = useState<Tab>("TODO");

  const load = useCallback(() => {
    let live = true;
    axios.get<Page>(API).then((res) => live && setPage(res.data)).catch(() => live && setPage("failed"));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => load(), [load]);
  // A bell alert's link opens its change: on its tab, scrolled to and outlined
  useEffect(() => {
    if (!show || !page || page === "failed") return;
    const found = page.changes.find((c) => c.id === show);
    if (!found) return;
    setTab(found.status);
    window.setTimeout(() => document.getElementById(`change-${show}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  }, [show, page]);

  const changes = page && page !== "failed" ? page.changes : [];
  const counts = (s: Status) => changes.filter((c) => c.status === s).length;
  const shown = changes.filter((c) => c.status === tab)
    .sort((a, b) => (tab === "TODO" || tab === "COMING" ? a.startsOn.localeCompare(b.startsOn) : b.startsOn.localeCompare(a.startsOn)));

  return (
    <>
      <PageMeta title={t("Compliance updates")} description="Tax, e-invoicing and payroll rule changes for your company" />
      <PageBreadcrumb pageTitle="Compliance updates" />
      <div className="w-full space-y-4 px-3 py-4">
        <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
          {t("Tax, e-invoicing and payroll rules change. Each MyTrade release brings the changes for your country; you get a bell alert for each new one. Read what to do, do it, and mark it done so everyone knows it was dealt with.")}
        </p>
        {page === "failed" && <section className={CARD}><LoadProblem message="The changes could not be loaded." onRetry={load} /></section>}
        {page && page !== "failed" && !page.supportedCountry && (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            {t("Rule changes are kept for India, the UAE, Saudi Arabia and the other Gulf countries. Set your company's country in Company Settings to see them.")}
          </section>
        )}
        {page && page !== "failed" && page.supportedCountry && (
          <>
            <div role="tablist" className="flex flex-wrap gap-2">
              {[...TABS, ["RULES", "Rules in force"] as [Tab, string]].map(([s, label]) => (
                <button key={s} role="tab" type="button" aria-selected={tab === s} onClick={() => setTab(s)}
                  className={`filter-button h-9 rounded-lg px-3 text-xs font-semibold ${tab === s ? "bg-cyan-600 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200"}`}>
                  {t(label)}{s !== "RULES" && ` (${counts(s as Status)})`}
                </button>
              ))}
            </div>
            {tab === "RULES" ? <RulesInForce /> : shown.length === 0 ? (
              <section className={`${CARD} flex flex-col items-center py-8`}>
                <ScaleIcon className="mb-2 h-10 w-10 text-gray-300" />
                <p className="text-sm text-gray-500">{t(tab === "TODO" ? "Nothing to do: you are up to date." : tab === "COMING" ? "No changes coming up." : tab === "DONE" ? "Nothing marked done yet." : "No earlier changes.")}</p>
              </section>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {shown.map((c) => <ChangeCard key={c.id} change={c} highlighted={c.id === show} onChanged={load} />)}
              </div>
            )}
          </>
        )}
        {page === null && <section className={CARD}><p className="text-sm text-gray-500">{t("Loading…")}</p></section>}
      </div>
    </>
  );
}
