import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowDownTrayIcon, DocumentTextIcon, PrinterIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import { ToasterService } from "../../../Services/ToasterService";
import { companyFinancialYearStart } from "../../../company/companyApi";
import { formatMonth, formatNumber, todayIso } from "../../../company/format";
import { t, useLanguage } from "../../../i18n/i18n";
import { printPdfBlob } from "../../../utils/pdfDocument";
import { Field, FilterBar, SelectField, TotalCard, useCanExport, useSyncedParams } from "./reportKit";
import { CO2_API, Co2StatementData, co2Error, co2Text, kmText, tc, unitText } from "./fuelCo2Shared";
import { coverage, downloadStatementExcel, downloadStatementPdf, fuelLines, keyFigures, method, percentText, shown, statementOf, statementPdf,
  yearDates } from "./co2StatementFile";
import LoadProblem from "../../../components/common/LoadProblem";

const YEARS = 5;
const MODULES = ["DELIVERY"];
const TH = "px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500";
const TD = "px-3 py-1.5 text-sm text-slate-700";
const BUTTON =
  "inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

/** The first days of the last years that have started, the latest first. */
const yearStarts = (month: number): string[] => {
  const today = todayIso();
  const mm = String(month).padStart(2, "0");
  const latest = Number(today.slice(0, 4)) - (today.slice(5, 7) < mm ? 1 : 0);
  return Array.from({ length: YEARS }, (_, i) => `${latest - i}-${mm}-01`);
};
const yearLabel = (from: string) => {
  const year = Number(from.slice(0, 4));
  if (from.slice(5, 7) === "01") return String(year);
  const last = String(Number(from.slice(5, 7)) - 1).padStart(2, "0");
  return `${formatMonth(from.slice(0, 7))} – ${formatMonth(`${year + 1}-${last}`)}`;
};

/**
 * The yearly CO2 statement (LEAD-17 step 3): one page for the company or one customer, beside the year before, with the
 * method, the factors and what is left out. Made to be sent: the PDF and Excel say the same as the page.
 */
const Co2Statement: React.FC = () => {
  useLanguage();
  const canExport = useCanExport(MODULES);
  const [params, setParams] = useSearchParams();
  const startMonth = companyFinancialYearStart();
  const financial = yearStarts(startMonth);
  const calendar = startMonth === 1 ? [] : yearStarts(1);
  const [from, setFrom] = useState(() => {
    const asked = params.get("from") ?? "";
    return /^\d{4}-(0[1-9]|1[0-2])-01$/.test(asked) && asked <= todayIso() ? asked : financial[0];
  });
  const [customerId, setCustomerId] = useState(() => (/^\d+$/.test(params.get("customerId") ?? "") ? params.get("customerId")! : ""));
  const [statement, setStatement] = useState<Co2StatementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);
  const [again, setAgain] = useState(0);
  useSyncedParams(setParams, { from, customerId });

  useEffect(() => {
    const mine = ++asked.current;
    setLoading(true);
    axios
      .get<Co2StatementData>(`${CO2_API}/statement`, { params: { from, customerId: customerId || undefined }, skipSessionExpiredHandling: true } as object)
      .then(({ data }) => {
        if (mine !== asked.current) return;
        setStatement(data);
        setError(null);
      })
      .catch((err) => {
        if (mine !== asked.current) return;
        setStatement(null);
        setError(co2Error(err?.response?.data?.message) ?? tc("Could not load the CO2 statement"));
      })
      .finally(() => {
        if (mine === asked.current) setLoading(false);
      });
  }, [from, customerId, again]);

  // The customer asked for stays in the list in a year without deliveries to them
  const customers = useMemo(() => {
    const list = (statement?.customers ?? []).map((c) => ({ value: String(c.id), label: c.name }));
    return customerId && !list.some((c) => c.value === customerId)
      ? [{ value: customerId, label: statement && String(statement.customerId) === customerId ? statementOf(statement) : `#${customerId}` }, ...list] : list;
  }, [statement, customerId]);
  const others = [...financial, ...calendar].includes(from) ? [] : [from];

  const run = async (work: (s: Co2StatementData) => unknown) => {
    if (!statement) return;
    setBusy(true);
    try {
      await work(statement);
    } catch {
      ToasterService.error(tc("The statement could not be made"));
    } finally {
      setBusy(false);
    }
  };

  const s = statement;
  const summary = s?.year.summary;
  const figures = s ? keyFigures(s) : [];
  const co2 = figures.find((f) => f.key === "co2");
  const perDelivery = figures.find((f) => f.key === "perDelivery");
  const empty = !!s && s.year.summary.trips === 0;
  const off = loading || busy || !s || empty;
  // Isolated (LRI … PDI), so the sign stays in front of the number in an Arabic sentence
  const against = (percent?: number | null) => (percent == null ? undefined : tc("{percent} against the year before", { percent: `\u2066${percentText(percent)}\u2069` }));
  const options = (list: string[]) => list.map((y) => <option key={y} value={y}>{yearLabel(y)}</option>);

  return (
    <>
      <PageMeta title={tc("CO2 Statement")} description="The deliveries' CO2 of a year, for the company or one customer" />
      <PageBreadcrumb pageTitle={tc("CO2 Statement")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={canExport && (
            <>
              <button type="button" className={BUTTON} disabled={off} onClick={() => run(downloadStatementExcel)}><ArrowDownTrayIcon className="h-4 w-4" />{t("Excel")}</button>
              <button type="button" className={BUTTON} disabled={off} onClick={() => run(downloadStatementPdf)}><DocumentTextIcon className="h-4 w-4" />{t("PDF")}</button>
              <button type="button" className={BUTTON} disabled={off} onClick={() => run(async (x) => printPdfBlob(await statementPdf(x)))}><PrinterIcon className="h-4 w-4" />{t("Print")}</button>
            </>
          )}
        >
          <Field label={tc("Year")}>
            <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
              value={from} onChange={(e) => setFrom(e.target.value)}>
              {options(others)}
              {calendar.length === 0 ? options(financial) : (
                <>
                  <optgroup label={tc("Financial year")}>{options(financial)}</optgroup>
                  <optgroup label={tc("Calendar year")}>{options(calendar)}</optgroup>
                </>
              )}
            </select>
          </Field>
          <SelectField label={tc("Customer")} value={customerId} options={customers} allLabel={tc("Whole company")} onChange={setCustomerId} />
        </FilterBar>

        {error && <LoadProblem message={error} onRetry={() => setAgain((n) => n + 1)} size="page" card />}
        {!s && loading && <p className="py-10 text-center text-sm text-slate-500">{tc("Loading…")}</p>}

        {s && (
          <div className={`space-y-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{statementOf(s)}</h2>
              <p className="text-sm text-slate-500">{tc(s.soFar ? "This year so far" : "This year")}: {yearDates(s.year)}</p>
            </div>

            {empty && <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{tc("No trips recorded in this year")}</p>}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <TotalCard label={tc("Total CO2")} tone="cyan" value={co2Text(co2?.now)} hint={against(co2?.percent)} />
              <TotalCard label={tc("CO2 / delivery")} value={co2Text(summary?.kgPerDelivery)} hint={against(perDelivery?.percent)} />
              <TotalCard label={tc("Distance")} value={kmText(summary?.km ?? 0)} hint={`${tc("Trips")}: ${summary?.trips ?? 0}`} />
              <TotalCard label={tc("Deliveries")} value={formatNumber(summary?.deliveries ?? 0, 0)} />
            </div>

            <Card title={tc("Key figures")}>
              <thead>
                <tr className="border-b border-slate-200">
                  <th className={`${TH} text-start`} />
                  <th className={`${TH} text-end`}>{yearDates(s.year)}</th>
                  <th className={`${TH} text-end`}>{s.before ? yearDates(s.before) : tc("Year before")}</th>
                  <th className={`${TH} text-end`}>{tc("Change")}</th>
                </tr>
              </thead>
              <tbody>
                {figures.map((f) => (
                  <tr key={f.key} className="border-b border-slate-100 last:border-0">
                    <td className={`${TD} ${f.key === "co2" ? "font-semibold" : ""}`}>{f.label}</td>
                    <td className={`${TD} text-end font-semibold`}>{shown(f.now, f.decimals)}</td>
                    <td className={`${TD} text-end`}>{shown(f.before, f.decimals)}</td>
                    <td className={`${TD} text-end`}>
                      <span dir="ltr" className={!f.lessIsBetter || !f.percent ? "" : f.percent < 0 ? "font-medium text-green-700" : "font-medium text-amber-700"}>{percentText(f.percent)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Card>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card title={tc("CO2 by month")}>
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className={`${TH} text-start`}>{tc("Month")}</th>
                    <th className={`${TH} text-end`}>{tc("CO2 (kg)")}</th>
                    <th className={`${TH} text-end`}>{tc("Deliveries")}</th>
                    <th className={`${TH} text-end`}>{tc("CO2 (kg)")} · {tc("Year before")}</th>
                    <th className={`${TH} text-end`}>{tc("Deliveries")} · {tc("Year before")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.months.map((m) => (
                    <tr key={m.month} className="border-b border-slate-100 last:border-0">
                      <td className={TD}>{formatMonth(m.month)}</td>
                      <td className={`${TD} text-end font-semibold`}>{shown(m.kgCo2, 1)}</td>
                      <td className={`${TD} text-end`}>{formatNumber(m.deliveries, 0)}</td>
                      <td className={`${TD} text-end`}>{shown(s.before && m.kgCo2Before, 1)}</td>
                      <td className={`${TD} text-end`}>{s.before ? formatNumber(m.deliveriesBefore, 0) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </Card>

              <div className="space-y-4">
                {s.year.fuels.length > 0 && (
                  <Card title={tc("Fuels and factors")}>
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className={`${TH} text-start`}>{tc("Fuel type")}</th>
                        <th className={`${TH} text-end`}>{tc("Fuel used")}</th>
                        <th className={`${TH} text-end`}>{tc("Factor (kg CO2 per unit)")}</th>
                        <th className={`${TH} text-end`}>{tc("CO2 (kg)")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fuelLines(s).map((f) => (
                        <tr key={f.fuelType} className="border-b border-slate-100 align-top last:border-0">
                          <td className={TD}>{f.name}<span className="block text-xs text-slate-500">{f.source}</span></td>
                          <td className={`${TD} whitespace-nowrap text-end`}>{shown(f.fuel, 1)} {unitText(f.unit)}</td>
                          <td className={`${TD} text-end`}>{f.factor == null ? "—" : formatNumber(f.factor, 4)}</td>
                          <td className={`${TD} text-end font-semibold`}>{shown(f.kgCo2, 1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Card>
                )}
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="text-sm font-semibold text-slate-800">{tc("What the figures cover")}</h3>
                  <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-slate-700">{coverage(s).map((line) => <li key={line}>{line}</li>)}</ul>
                </section>
              </div>
            </div>

            <section className="text-xs text-slate-500">
              <h3 className="font-semibold">{tc("Method")}</h3>
              {method().map((line) => <p key={line} className="mt-1">{line}</p>)}
              <p className="mt-1"><Link to="/reports/fuel-co2" className="text-cyan-700 hover:underline">{tc("See the Fuel and CO2 report for one period, by vehicle, driver and route.")}</Link></p>
            </section>
          </div>
        )}
      </div>
    </>
  );
};

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="mb-2 text-sm font-semibold text-slate-800">{title}</h3>
    <div className="overflow-x-auto"><table className="w-full">{children}</table></div>
  </section>
);

export default Co2Statement;
