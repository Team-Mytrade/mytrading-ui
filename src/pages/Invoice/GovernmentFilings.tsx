import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, Bell, BellOff, CheckCircle2, CircleDashed, Clock, Copy, ExternalLink, Landmark, PlugZap, RefreshCw, Settings2, Undo2, X,
} from "lucide-react";
import { formatDate, formatDateTime, formatMoney, monthNames } from "../../company/format";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { INVOICE_API, apiError, todayInput } from "./invoiceShared";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import TaxNotices from "./TaxNotices";

type FilingStatus = "FILED" | "OPEN" | "LATE" | "DUE_SOON" | "TO_FILE";

interface FilingRow {
  kind: string;
  name: string;
  country: string;
  area: "TAX" | "PAYROLL";
  periodStart: string;
  periodEnd: string;
  dueOn: string;
  status: FilingStatus;
  daysLeft: number | null;
  filedOn: string | null;
  reference: string | null;
  amountPaid: number | null;
  paymentReference: string | null;
  note: string | null;
  filedBy: string | null;
  filedAt: string | null;
  reopenedBy: string | null;
  reopenReason: string | null;
  derived: boolean;
  canMark: boolean;
  hasFigures: boolean;
  what: string;
  portal: string;
  portalUrl: string | null;
  page: string;
}

interface Connection {
  code: string;
  name: string;
  country: string;
  connected: boolean;
  mode: string | null;
  waiting: number;
  failed: number;
  page: string;
}

interface KindView {
  code: string;
  name: string;
  country: string;
  area: "TAX" | "PAYROLL";
  on: boolean;
  monthly: boolean;
  dueDay: number;
  defaultDueDay: number;
  portal: string;
  canChange: boolean;
}

interface Desk {
  country: string | null;
  vatPeriod: string;
  filings: FilingRow[];
  connections: Connection[];
  kinds: KindView[];
  remind: boolean;
  canChangeSettings: boolean;
}

interface Box {
  taxableAmount: number;
  vatAmount: number;
  documents: number;
}

interface VatFigures {
  standardRatedSales: Box;
  zeroRatedSales: Box;
  exemptSales: Box;
  reverseChargeSales: Box;
  creditNotes: Box;
  standardRatedPurchases: Box;
  reverseChargePurchases: Box;
  outputVat: number;
  inputVat: number;
  netVatDue: number;
}

const API = `${INVOICE_API}/government-filings`;
const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "block text-xs font-semibold text-slate-600 dark:text-gray-300";

const STATUS: Record<FilingStatus, { label: string; icon: typeof CheckCircle2; tone: string }> = {
  FILED: { label: "Filed", icon: CheckCircle2, tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-300" },
  LATE: { label: "Late", icon: AlertTriangle, tone: "text-rose-700 bg-rose-50 dark:bg-rose-900/20 dark:text-rose-300" },
  DUE_SOON: { label: "Due soon", icon: Clock, tone: "text-amber-700 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-300" },
  TO_FILE: { label: "To file", icon: CircleDashed, tone: "text-cyan-700 bg-cyan-50 dark:bg-cyan-900/20 dark:text-cyan-300" },
  OPEN: { label: "Period running", icon: CircleDashed, tone: "text-slate-600 bg-slate-100 dark:bg-gray-800 dark:text-gray-300" },
};

const COUNTRY: Record<string, string> = { AE: "UAE", SA: "Saudi Arabia", BH: "Bahrain", OM: "Oman", IN: "India" };

/** Where each filing's figures or file are: the page's name for the link. */
const PAGE_NAME: Record<string, string> = {
  "/vatReturn": "VAT Return",
  "/corporateTax": "Corporate Tax (UAE)",
  "/gulfPayFiles": "Gulf Pay Files",
  "/reports/gst-returns": "GST Returns",
  "/tds": "TDS on payments",
  "/tcs": "TCS on sales",
  "/taxDeductions": "Tax Deductions",
  "/statutoryCompliances": "Statutory Compliances",
  "/zatca": "ZATCA e-invoicing",
  "/uae-einvoicing": "UAE e-invoicing",
  "/india-einvoicing": "India e-invoicing",
  "/eway-bills": "E-way bills",
};

const MODE: Record<string, string> = { LIVE: "Live", TEST: "Test", MOCK: "Practice (nothing sent)", UNKNOWN: "Couldn't be read" };

type View = "todo" | "filed" | "all";

const keyOf = (row: Pick<FilingRow, "kind" | "periodStart">) => `${row.kind}:${row.periodStart}`;

/** "March 2026", "Jan–Mar 2026", else the two days. */
const periodLabel = (from: string, to: string) => {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const lastDay = new Date(ty, tm, 0).getDate();
  const wholeMonths = fd === 1 && td === lastDay;
  const months = (ty - fy) * 12 + (tm - fm);
  const short = monthNames("short");
  if (wholeMonths && months === 0) return `${monthNames("long")[fm - 1]} ${fy}`;
  if (wholeMonths && months === 2) return fy === ty ? `${short[fm - 1]}–${short[tm - 1]} ${ty}` : `${short[fm - 1]} ${fy}–${short[tm - 1]} ${ty}`;
  return `${formatDate(from)} – ${formatDate(to)}`;
};

const dueText = (row: FilingRow) => {
  if (row.status === "FILED" || row.daysLeft == null) return "";
  if (row.daysLeft < 0) return t("{count} days late", { count: -row.daysLeft });
  if (row.daysLeft === 0) return t("Due today");
  return t("in {count} days", { count: row.daysLeft });
};

const copy = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value);
    ToasterService.success(t("Copied"));
  } catch {
    ToasterService.error(t("Could not copy"));
  }
};

/**
 * Government filings (LEAD-20 step 1): every return and payroll filing the company's country asks for, with its period,
 * due day, what to file and on which portal, the figures or file one click away, and who marked it filed with the
 * portal's reference. Also shows each e-invoicing connection and what is waiting there.
 */
export default function GovernmentFilings() {
  const [params, setParams] = useSearchParams();
  const [desk, setDesk] = useState<Desk | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<View>("todo");
  const [selected, setSelected] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get<Desk>(API);
      setDesk(data);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not load the filings"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The bell reminder opens the filing it is about
  const asked = params.get("open");
  useEffect(() => {
    if (asked && desk) {
      setSelected(asked);
      const row = desk.filings.find((f) => keyOf(f) === asked);
      if (row?.status === "FILED") setView("all");
    }
  }, [asked, desk]);

  const rows = useMemo(() => {
    const all = desk?.filings ?? [];
    if (view === "filed") return [...all].filter((f) => f.status === "FILED").reverse();
    if (view === "todo") return all.filter((f) => f.status !== "FILED");
    return all;
  }, [desk, view]);

  const late = desk?.filings.filter((f) => f.status === "LATE").length ?? 0;
  const soon = desk?.filings.filter((f) => f.status === "DUE_SOON").length ?? 0;
  const next = desk?.filings.find((f) => f.status !== "FILED" && f.status !== "LATE");
  const current = desk?.filings.find((f) => keyOf(f) === selected) ?? null;

  const replace = (row: FilingRow) => {
    setDesk((d) => (d ? { ...d, filings: d.filings.map((f) => (keyOf(f) === keyOf(row) ? row : f)) } : d));
  };

  const close = () => {
    setSelected(null);
    if (asked) {
      params.delete("open");
      setParams(params, { replace: true });
    }
  };

  return (
    <>
      <PageMeta title={t("Government filings")} description="Every return and payroll filing the company makes, when it is due and what was filed" />
      <PageBreadcrumb pageTitle="Government filings" />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex flex-wrap items-end justify-between gap-3 p-4`}>
          <div className="max-w-3xl">
            <h2 className={CARD_TITLE}>{t("What the company files, and when")}</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t("Each filing shows its due day, what to file and on which portal, and the figures or file to use. File it on the portal, then mark it filed here with the portal's reference.")}
            </p>
            {desk && (
              <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                {desk.country ? t("Country: {country}", { country: t(COUNTRY[desk.country] ?? desk.country) }) : t("No country on the company profile yet")}
                {desk.vatPeriod && desk.vatPeriod !== "NONE" ? ` · ${t("VAT / GST filed")} ${desk.vatPeriod === "MONTHLY" ? t("monthly") : t("quarterly")}` : ""}
                {" · "}
                {desk.remind ? t("Reminders on") : t("Reminders off")}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            {desk?.canChangeSettings && (
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setSettingsOpen(true)}>
                <Settings2 className="h-4 w-4" /> {t("Choose filings")}
              </button>
            )}
            <button type="button" className={SECONDARY_BUTTON} disabled={loading} onClick={() => void load()}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {t("Refresh")}
            </button>
          </div>
        </div>

        {desk && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{t("Late")}</div>
              <div className={`mt-1 text-lg font-semibold ${late > 0 ? "text-rose-600" : "text-emerald-600"}`}>{late}</div>
            </div>
            <div className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{t("Due in the next 7 days")}</div>
              <div className={`mt-1 text-lg font-semibold ${soon > 0 ? "text-amber-600" : "text-slate-800 dark:text-white"}`}>{soon}</div>
            </div>
            <div className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{t("Next due")}</div>
              <div className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-white">
                {next ? `${t(next.name)} · ${formatDate(next.dueOn)}` : t("Nothing")}
              </div>
            </div>
          </div>
        )}

        {desk && <TaxNotices />}

        {desk && desk.connections.length > 0 && (
          <div className={`${CARD} p-4`}>
            <h3 className={`${CARD_TITLE} flex items-center gap-2`}><PlugZap className="h-4 w-4" /> {t("Connections")}</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {desk.connections.map((c) => (
                <Link key={c.code} to={c.page} data-connection={c.code}
                  className="rounded-lg border border-slate-200 p-3 hover:border-cyan-400 dark:border-gray-700">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800 dark:text-white">{t(c.name)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.connected
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300"}`}>
                      {c.connected ? t("Connected") : t("Not connected")}
                    </span>
                  </div>
                  {c.mode && <div className="mt-1 text-xs text-slate-500">{t(MODE[c.mode] ?? c.mode)}</div>}
                  <div className="mt-2 flex gap-4 text-xs">
                    <span className={c.waiting > 0 ? "font-semibold text-amber-700" : "text-slate-500"}>{t("Waiting")}: {c.waiting}</span>
                    <span className={c.failed > 0 ? "font-semibold text-rose-700" : "text-slate-500"}>{t("Refused")}: {c.failed}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {desk && (
          <div className={CARD}>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3 dark:border-gray-800">
              {(["todo", "filed", "all"] as View[]).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)}
                  className={`filter-button rounded-full px-3 py-1 text-xs font-semibold ${view === v
                    ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-gray-800 dark:text-gray-300"}`}>
                  {v === "todo" ? t("To file") : v === "filed" ? t("Filed") : t("All")}
                </button>
              ))}
              <span className="ms-auto text-xs text-slate-500">{t("The last 12 months and the next 2")}</span>
            </div>
            {desk.kinds.every((k) => !k.on) ? (
              <p className="p-6 text-sm text-slate-500">
                {desk.country
                  ? t("No filings are chosen for this company. Choose filings adds them.")
                  : t("Set the company's country on the company profile; its filings then show here.")}
              </p>
            ) : rows.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">{view === "todo" ? t("Nothing to file. Everything due is marked filed.") : t("Nothing here yet.")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 text-start font-semibold">{t("Filing")}</th>
                      <th className="px-4 py-2 text-start font-semibold">{t("Period")}</th>
                      <th className="px-4 py-2 text-start font-semibold">{t("Due")}</th>
                      <th className="px-4 py-2 text-start font-semibold">{t("Status")}</th>
                      <th className="px-4 py-2 text-start font-semibold">{t("Reference")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {rows.map((row) => {
                      const s = STATUS[row.status];
                      const Icon = s.icon;
                      return (
                        <tr key={keyOf(row)} data-filing={keyOf(row)} onClick={() => setSelected(keyOf(row))}
                          className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-gray-800/50 ${selected === keyOf(row) ? "bg-cyan-50/60 dark:bg-cyan-900/10" : ""}`}>
                          <td className="px-4 py-2">
                            <div className="font-medium text-slate-800 dark:text-white">{t(row.name)}</div>
                            <div className="text-xs text-slate-500">{t(COUNTRY[row.country] ?? row.country)} · {row.area === "TAX" ? t("Tax") : t("Payroll")}</div>
                          </td>
                          <td className="px-4 py-2 text-slate-700 dark:text-gray-200">{periodLabel(row.periodStart, row.periodEnd)}</td>
                          <td className="px-4 py-2">
                            <div className="text-slate-700 dark:text-gray-200">{formatDate(row.dueOn)}</div>
                            <div className={`text-xs ${row.status === "LATE" ? "text-rose-600" : "text-slate-500"}`}>{dueText(row)}</div>
                          </td>
                          <td className="px-4 py-2">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${s.tone}`}>
                              <Icon className="h-3.5 w-3.5" /> {t(s.label)}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-xs text-slate-600 dark:text-gray-300">
                            {row.reference ? <>{row.reference}{row.filedOn ? <div className="text-slate-500">{formatDate(row.filedOn)}</div> : null}</> : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {current && <FilingDrawer row={current} onClose={close} onSaved={replace} />}
      {settingsOpen && desk && (
        <SettingsDialog desk={desk} onClose={() => setSettingsOpen(false)} onSaved={(d) => { setDesk(d); setSettingsOpen(false); }} />
      )}
    </>
  );
}

/** One filing: what to file and where, its figures, marked filed or opened again. */
function FilingDrawer({ row, onClose, onSaved }: { row: FilingRow; onClose: () => void; onSaved: (row: FilingRow) => void }) {
  const [figures, setFigures] = useState<VatFigures | null>(null);
  const [figuresError, setFiguresError] = useState<string | null>(null);
  const [filedOn, setFiledOn] = useState(todayInput());
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [note, setNote] = useState("");
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `${API}/${row.kind}/${row.periodStart}`;

  useEffect(() => {
    setFigures(null);
    setFiguresError(null);
    setReopening(false);
    setReference("");
    setAmount("");
    setPaymentReference("");
    setNote("");
    setFiledOn(todayInput());
    if (!row.hasFigures) return;
    axios.get<VatFigures>(`${url}/figures`)
      .then(({ data }) => {
        setFigures(data);
        if (data.netVatDue > 0) setAmount(String(data.netVatDue));
      })
      .catch((err) => setFiguresError(apiError(err, "Could not work out the figures")));
  }, [url, row.hasFigures]);

  const markFiled = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<FilingRow>(`${url}/filed`, {
        filedOn, reference: reference.trim(), amountPaid: amount.trim() === "" ? null : Number(amount),
        paymentReference: paymentReference.trim() || null, note: note.trim() || null,
      });
      ToasterService.success(t("{name} marked filed", { name: t(row.name) }));
      onSaved(data);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<FilingRow>(`${url}/reopen`, { reason: reason.trim() });
      ToasterService.success(t("Opened again"));
      setReopening(false);
      setReason("");
      onSaved(data);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const boxes: { label: string; box?: Box; vat: boolean; negative?: boolean }[] = figures ? [
    { label: "Standard-rated supplies", box: figures.standardRatedSales, vat: true },
    { label: "Zero-rated supplies", box: figures.zeroRatedSales, vat: false },
    { label: "Exempt supplies", box: figures.exemptSales, vat: false },
    { label: "Supplies under reverse charge", box: figures.reverseChargeSales, vat: false },
    { label: "Credit notes issued", box: figures.creditNotes, vat: true, negative: true },
    { label: "Standard-rated expenses", box: figures.standardRatedPurchases, vat: true },
    { label: "Imports and services under reverse charge", box: figures.reverseChargePurchases, vat: true },
  ] : [];
  const s = STATUS[row.status];

  return (
    <div className="fixed inset-0 z-[99999] flex justify-end bg-black/30" onClick={onClose}>
      <aside className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-xl dark:bg-[#191919]" onClick={(e) => e.stopPropagation()} data-drawer>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t(row.name)}</h3>
            <div className="text-xs text-slate-500">
              {periodLabel(row.periodStart, row.periodEnd)} · {t("Due {date}", { date: formatDate(row.dueOn) })} · {t(s.label)}
              {dueText(row) ? ` (${dueText(row)})` : ""}
            </div>
          </div>
          <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" onClick={onClose} aria-label={t("Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-gray-800/60 dark:text-gray-200">
          <p>{t(row.what)}</p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium">
            {row.portalUrl ? (
              <a href={row.portalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-700 hover:underline">
                <Landmark className="h-3.5 w-3.5" /> {t("Open {portal}", { portal: t(row.portal) })} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-gray-300"><Landmark className="h-3.5 w-3.5" /> {t(row.portal)}</span>
            )}
            <Link to={row.page} className="inline-flex items-center gap-1 text-cyan-700 hover:underline">
              {t("Go to")} {t(PAGE_NAME[row.page] ?? "the page")} <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {row.hasFigures && (
          <div className="mt-4">
            <h4 className={CARD_TITLE}>{t("Figures for the return")}</h4>
            {figuresError && <p className="mt-1 text-xs text-rose-600">{figuresError}</p>}
            {!figures && !figuresError && <p className="mt-1 text-xs text-slate-500">{t("Working out the figures…")}</p>}
            {figures && (
              <table className="mt-2 w-full text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="py-1 text-start font-semibold">{t("Box")}</th>
                    <th className="py-1 text-end font-semibold">{t("Amount")}</th>
                    <th className="py-1 text-end font-semibold">{t("VAT")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-gray-800 dark:text-gray-200">
                  {boxes.map((b) => (
                    <tr key={b.label}>
                      <td className="py-1.5 pe-2">{t(b.label)}</td>
                      <td className="py-1.5 text-end"><CopyAmount value={b.box?.taxableAmount ?? 0} negative={b.negative} /></td>
                      <td className="py-1.5 text-end">{b.vat ? <CopyAmount value={b.box?.vatAmount ?? 0} negative={b.negative} /> : "—"}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-1.5">{t("Output VAT")}</td>
                    <td />
                    <td className="py-1.5 text-end"><CopyAmount value={figures.outputVat} /></td>
                  </tr>
                  <tr className="font-semibold">
                    <td className="py-1.5">{t("Input VAT")}</td>
                    <td />
                    <td className="py-1.5 text-end"><CopyAmount value={figures.inputVat} /></td>
                  </tr>
                  <tr className="font-semibold">
                    <td className="py-1.5">{figures.netVatDue >= 0 ? t("Net VAT to pay") : t("Net VAT to reclaim")}</td>
                    <td />
                    <td className="py-1.5 text-end"><CopyAmount value={Math.abs(figures.netVatDue)} /></td>
                  </tr>
                </tbody>
              </table>
            )}
            <p className="mt-1 text-[11px] text-slate-500">{t("From the books today. Check them on the VAT Return page before filing.")}</p>
          </div>
        )}

        {row.status === "FILED" ? (
          <div className="mt-4 rounded-lg border border-emerald-200 p-3 text-sm dark:border-emerald-900/40" data-filed>
            <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> {t("Filed on {date}", { date: formatDate(row.filedOn) })}
            </div>
            <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-gray-200">
              <dt className="text-slate-500">{t("Reference")}</dt><dd>{row.reference ?? "—"}</dd>
              {row.amountPaid != null && (<><dt className="text-slate-500">{t("Paid")}</dt><dd>{formatMoney(row.amountPaid)}</dd></>)}
              {row.paymentReference && (<><dt className="text-slate-500">{t("Payment reference")}</dt><dd>{row.paymentReference}</dd></>)}
              {row.note && (<><dt className="text-slate-500">{t("Note")}</dt><dd>{row.note}</dd></>)}
              {row.filedBy && (<><dt className="text-slate-500">{t("Marked by")}</dt><dd>{row.filedBy}{row.filedAt ? ` · ${formatDateTime(row.filedAt)}` : ""}</dd></>)}
            </dl>
            {row.derived && <p className="mt-2 text-xs text-slate-500">{t("Marked filed on its own page.")}</p>}
            {row.canMark && !reopening && (
              <button type="button" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:underline dark:text-gray-300"
                onClick={() => setReopening(true)}>
                <Undo2 className="h-3.5 w-3.5" /> {t("Marked by mistake? Open it again")}
              </button>
            )}
            {reopening && (
              <div className="mt-3 space-y-2">
                <input className={`${INPUT} w-full`} maxLength={300} value={reason} autoFocus
                  placeholder={t("Why it is opened again")} onChange={(e) => setReason(e.target.value)} />
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setReopening(false)}>{t("Cancel")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || !reason.trim()} onClick={() => void reopen()}>{t("Open again")}</button>
                </div>
              </div>
            )}
          </div>
        ) : row.derived ? (
          <p className="mt-4 text-xs text-slate-500">{t("Mark it filed on its own page; it shows as filed here then.")}</p>
        ) : row.canMark ? (
          <div className="mt-4 space-y-3" data-mark>
            <h4 className={CARD_TITLE}>{t("Mark it filed")}</h4>
            {row.reopenReason && (
              <p className="text-xs text-amber-700">{t("Opened again by {name}: {reason}", { name: row.reopenedBy ?? "", reason: row.reopenReason })}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>
                {t("Filed on")} *
                <input type="date" className={`${INPUT} mt-1 w-full`} value={filedOn} max={todayInput()} onChange={(e) => setFiledOn(e.target.value)} />
              </label>
              <label className={LABEL}>
                {t("Portal reference")} *
                <input className={`${INPUT} mt-1 w-full`} maxLength={100} value={reference} placeholder={t("Acknowledgement or receipt number")}
                  onChange={(e) => setReference(e.target.value)} />
              </label>
              <label className={LABEL}>
                {t("Amount paid")}
                <input type="number" min={0} step="0.01" className={`${INPUT} mt-1 w-full`} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <label className={LABEL}>
                {t("Payment reference")}
                <input className={`${INPUT} mt-1 w-full`} maxLength={100} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} />
              </label>
            </div>
            <label className={LABEL}>
              {t("Note")}
              <input className={`${INPUT} mt-1 w-full`} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="flex justify-end">
              <button type="button" className={PRIMARY_BUTTON} disabled={busy || !reference.trim() || !filedOn} onClick={() => void markFiled()}>
                <CheckCircle2 className="h-4 w-4" /> {t("Mark filed")}
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-500">
            {row.area === "TAX" ? t("A finance approver marks it filed.") : t("An HR approver marks it filed.")}
          </p>
        )}
      </aside>
    </div>
  );
}

/** An amount with a copy button, to paste into the portal. */
function CopyAmount({ value, negative }: { value: number; negative?: boolean }) {
  const shown = `${negative && value ? "−" : ""}${formatMoney(value)}`;
  return (
    <span className="inline-flex items-center gap-1">
      {shown}
      <button type="button" className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-cyan-700 dark:hover:bg-gray-800"
        title={t("Copy")} aria-label={t("Copy")} onClick={() => void copy(Number(value ?? 0).toFixed(2))}>
        <Copy className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

/** Which filings the company makes, the monthly ones' own due day, and reminders. */
function SettingsDialog({ desk, onClose, onSaved }: { desk: Desk; onClose: () => void; onSaved: (desk: Desk) => void }) {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(desk.kinds.map((k) => [k.code, k.on])));
  const [days, setDays] = useState<Record<string, string>>(() => Object.fromEntries(desk.kinds.map((k) => [k.code, String(k.dueDay)])));
  const [remind, setRemind] = useState(desk.remind);
  const [busy, setBusy] = useState(false);

  // The company's own country first
  const countries = useMemo(() => {
    const list = [...new Set(desk.kinds.map((k) => k.country))];
    return list.sort((a, b) => (a === desk.country ? -1 : b === desk.country ? 1 : 0));
  }, [desk]);

  const save = async () => {
    setBusy(true);
    try {
      const dueDays: Record<string, number> = {};
      for (const k of desk.kinds) {
        const day = Number(days[k.code]);
        if (k.monthly && k.canChange && day && day !== k.dueDay) dueDays[k.code] = day;
      }
      // Only the reader's own area's filings are listed; the server keeps the other area's as they are
      const kinds = desk.kinds.filter((k) => on[k.code]).map((k) => k.code);
      const { data } = await axios.put<Desk>(`${API}/settings`, { kinds, dueDays, remind });
      ToasterService.success(t("Saved"));
      onSaved(data);
    } catch (err) {
      ToasterService.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div className={`${CARD} max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5`} onClick={(e) => e.stopPropagation()} data-settings>
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t("Choose filings")}</h3>
            <p className="text-xs text-slate-500">{t("Tick the filings the company makes. A branch in another country can add that country's filings.")}</p>
          </div>
          <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" onClick={onClose} aria-label={t("Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 space-y-4">
          {countries.map((country) => (
            <div key={country}>
              <div className="text-xs font-semibold uppercase text-slate-500">{t(COUNTRY[country] ?? country)}</div>
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
                {desk.kinds.filter((k) => k.country === country).map((k) => (
                  <li key={k.code} className="flex flex-wrap items-center gap-3 py-2" data-kind={k.code}>
                    <label className="flex min-w-[240px] flex-1 items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
                      <input type="checkbox" checked={!!on[k.code]} disabled={!k.canChange}
                        onChange={(e) => setOn((o) => ({ ...o, [k.code]: e.target.checked }))} />
                      {t(k.name)}
                      <span className="text-xs text-slate-500">· {t(k.portal)}</span>
                    </label>
                    {k.monthly && (
                      <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-gray-300">
                        {t("Due on day")}
                        <input type="number" min={1} max={31} className={`${INPUT} w-20 py-1`} value={days[k.code] ?? ""} disabled={!k.canChange}
                          onChange={(e) => setDays((d) => ({ ...d, [k.code]: e.target.value }))} />
                        {Number(days[k.code]) !== k.defaultDueDay && <span className="text-slate-400">({t("standard {day}", { day: k.defaultDueDay })})</span>}
                      </label>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
            <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} />
            {remind ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            {t("Remind 7 and 2 days before, on the day and once late")}
          </label>
          {desk.kinds.some((k) => !k.canChange) && (
            <p className="text-xs text-slate-500">{t("Tax filings are chosen by a finance administrator, payroll filings by an HR administrator.")}</p>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Cancel")}</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void save()}>{t("Save")}</button>
        </div>
      </div>
    </div>
  );
}
