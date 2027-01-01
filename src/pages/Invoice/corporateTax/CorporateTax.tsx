import { useCallback, useContext, useEffect, useState } from "react";
import { AddButton } from "../../../components/common/AddButton";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { Plus, X } from "lucide-react";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import { ToasterService } from "../../../Services/ToasterService";
import { AuthContext } from "../../../context/AuthContext";
import { hasPermission, pageDenied } from "../../../access/access";
import { useCompany } from "../../../company/companyApi";
import { findCountry } from "../../../company/regional";
import { formatAmount, formatDate, todayIso } from "../../../company/format";
import { addDays, periodFor } from "../../../company/periods";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { apiError } from "../invoiceShared";
import { t } from "../../../i18n/i18n";
import { CT_API, CtReturn, CtReturnRow, CtSettings, QUIET, ZONE_STATUS_LABELS, periodText } from "./corporateTaxShared";
import { INPUT, LABEL, TD, TH } from "./corporateTaxUi";
import CorporateTaxAccounts from "./CorporateTaxAccounts";
import CorporateTaxReturn from "./CorporateTaxReturn";
import CorporateTaxSettings from "./CorporateTaxSettings";
import CorporateTaxGroup, { TaxGroupSetup } from "./CorporateTaxGroup";

type Tab = "returns" | "accounts" | "group" | "settings";
const TABS: { id: Tab; label: string }[] = [
  { id: "returns", label: "Returns" },
  { id: "accounts", label: "Account treatment" },
  { id: "group", label: "Tax group" },
  { id: "settings", label: "Settings" },
];

/** A twelve-month period from its first day. */
const yearFrom = (start: string) => {
  const [y, m, d] = start.split("-").map(Number);
  const next = new Date(y + 1, m - 1, d);
  return addDays(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`, -1);
};

/** Filed, and its payments don't cover it by now. */
const unpaid = (r: CtReturnRow) => r.status === "FILED" && r.payable - r.paid > 0.004 && r.dueDate < todayIso();
/** What the books have of the return's tax, in a few words. */
const paidText = (r: CtReturnRow) =>
  r.payable > 0.004 && r.payable - r.paid <= 0.004 ? t("Paid")
    : r.status === "FILED" && r.payable > 0.004 ? t("{amount} still to pay", { amount: formatAmount(r.payable - r.paid) })
      : r.posted > 0.004 ? t("{amount} posted", { amount: formatAmount(r.posted) }) : "";

/** Invoice → Corporate Tax (TAX-2): the UAE Corporate Tax returns, worked out from the books. */
export default function CorporateTax() {
  const { access } = useContext(AuthContext);
  const { company } = useCompany();
  const canEdit = (access.superAdmin || hasPermission(access, "INVOICE:ADMIN")) && !pageDenied(access, "/corporateTax", "UPDATE");
  // Shows other companies' figures: the parent of a group of companies only, and an approver there
  const seesGroup = access.superAdmin || hasPermission(access, "INVOICE:APPROVE");
  const [group, setGroup] = useState<TaxGroupSetup | null>(null);
  const tabs = TABS.filter((x) => x.id !== "group" || group?.role === "PARENT");
  // The tax group the company is in: the parent files for it then
  const [inGroup, setInGroup] = useState<{ parentName: string; parent: boolean; from: string; until: string | null } | null>(null);
  const [params, setParams] = useSearchParams();
  const tab: Tab = tabs.find((x) => x.id === params.get("tab"))?.id ?? "returns";
  const openId = Number(params.get("return")) || null;
  const [rows, setRows] = useState<CtReturnRow[] | null>(null);
  const [settings, setSettings] = useState<CtSettings | null>(null);
  const [problem, setProblem] = useState("");
  const [draft, setDraft] = useState<{ from: string; to: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    Promise.all([axios.get<CtReturnRow[]>(`${CT_API}/returns`), axios.get<CtSettings>(`${CT_API}/settings`)])
      .then(([list, s]) => {
        setRows(Array.isArray(list.data) ? list.data : []);
        setSettings(s.data);
        setProblem("");
      })
      .catch((err) => {
        setRows([]);
        setProblem(apiError(err, t("The Corporate Tax returns could not be loaded")));
      });
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (seesGroup) axios.get<TaxGroupSetup>(`${CT_API}/group`).then(({ data }) => setGroup(data)).catch(() => setGroup(null));
  }, [seesGroup]);
  useEffect(() => {
    axios.get(`${CT_API}/in-group`, QUIET).then(({ data }) => setInGroup(data?.from ? data : null)).catch(() => setInGroup(null));
  }, [group]);

  const go = (next: Record<string, string>) => setParams(next, { replace: false });

  const startNew = () => {
    const last = rows?.[0]?.periodEnd;
    const from = last ? addDays(last, 1) : settings?.firstPeriodStart || periodFor("last-year").from;
    setDraft({ from, to: yearFrom(from) });
  };
  const create = async () => {
    if (!draft) return;
    try {
      setBusy(true);
      const { data } = await axios.post<CtReturn>(`${CT_API}/returns`, { periodStart: draft.from || null, periodEnd: draft.to || null }, QUIET);
      setDraft(null);
      load();
      go({ return: String(data.id) });
    } catch (err) {
      ToasterService.error(t("The return could not be started"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const abroad = company && findCountry(company.country)?.isoCode !== "AE";
  const otherCurrency = settings?.currency && settings.currency !== "AED";

  return (
    <>
      <PageMeta title={t("Corporate Tax")} description="UAE Corporate Tax returns from the books" />
      <PageBreadcrumb pageTitle="Corporate Tax"
        actions={!openId && !["accounts", "group", "settings"].includes(tab) && canEdit && !draft && !otherCurrency
          ? <AddButton permission={null} disabled={!rows || !!problem} label={t("New return")} onClick={startNew} /> : undefined} />
      <div className={`${PAGE_BODY} space-y-4`}>
        {problem && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{problem}</p>}
        {(abroad || otherCurrency) && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {otherCurrency
              ? t("UAE Corporate Tax is worked out in AED; the company's books are in {currency}.", { currency: settings?.currency ?? "" })
              : t("These are the United Arab Emirates' Corporate Tax returns; the company is in another country.")}
          </p>
        )}

        {!openId && (
          <div className="flex flex-wrap gap-2">
            {tabs.map((x) => (
              <button key={x.id} type="button" onClick={() => go(x.id === "returns" ? {} : { tab: x.id })}
                className={`filter-button rounded-full border px-3 py-1 text-xs font-medium transition ${tab === x.id ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                {t(x.label)}
              </button>
            ))}
          </div>
        )}

        {inGroup && (openId || tab === "returns") && (
          <p className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-900">
            {inGroup.until
              ? t("This company was in the tax group of {parent} from {from} until {until}.", { parent: inGroup.parentName, from: formatDate(inGroup.from), until: formatDate(addDays(inGroup.until, -1)) })
              : t("This company is in the tax group of {parent} from {from}.", { parent: inGroup.parentName, from: formatDate(inGroup.from) })}{" "}
            {t("For those periods the parent files one return for all. A return here isn't filed then: its adjustments and credits go into the group's return.")}
          </p>
        )}

        {openId ? (
          <CorporateTaxReturn key={openId} id={openId} canEdit={canEdit} onBack={() => { load(); go({}); }} onChanged={load} />
        ) : tab === "accounts" ? (
          <CorporateTaxAccounts canEdit={canEdit} freeZone={!!settings?.freeZonePerson} />
        ) : tab === "group" ? (
          group && <CorporateTaxGroup setup={group} canEdit={canEdit} onSaved={setGroup} />
        ) : tab === "settings" ? (
          settings && <CorporateTaxSettings settings={settings} canEdit={canEdit} onSaved={(s) => { setSettings(s); load(); }} />
        ) : (
          <>
            {draft && (
              <div className={`${CARD} space-y-3 p-4`}>
                <div className="flex items-center justify-between">
                  <h2 className={CARD_TITLE}>{t("New return")}</h2>
                  <button type="button" className={ROW_ICON_BUTTON} onClick={() => setDraft(null)} aria-label={t("Close")}><X className="h-4 w-4" /></button>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                  <label><span className={LABEL}>{t("First day of the tax period")}</span>
                    <input type="date" className={INPUT} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
                  <label><span className={LABEL}>{t("Last day")}</span>
                    <input type="date" className={INPUT} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
                </div>
                <p className="text-xs text-slate-500 dark:text-gray-400">{t("The tax period is the company's financial year: usually twelve months, at most eighteen. Corporate Tax applies to periods starting on or after 1 June 2023.")}</p>
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setDraft(null)}>{t("Cancel")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || !draft.from || !draft.to} onClick={create}>{t("Start the return")}</button>
                </div>
              </div>
            )}
            <div className={`${CARD} overflow-hidden`}>
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
                <h2 className={CARD_TITLE}>{t("Corporate Tax returns")}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                  <thead className="bg-slate-50 dark:bg-[#222222]">
                    <tr>
                      <th className={TH}>{t("Tax period")}</th><th className={`${TH} text-end`}>{t("Taxable income (AED)")}</th><th className={`${TH} text-end`}>{t("Tax payable (AED)")}</th>
                      <th className={TH}>{t("Return and payment due")}</th><th className={TH}>{t("Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {rows === null ? (
                      <tr><td className={TD} colSpan={5}>{t("Loading…")}</td></tr>
                    ) : rows.length === 0 ? (
                      <tr><td className={TD} colSpan={5}>{t("No returns yet. Say how the accounts are treated, then start the return of the first tax period.")}</td></tr>
                    ) : rows.map((r) => (
                      <tr key={r.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#222]" onClick={() => go({ return: String(r.id) })}>
                        <td className={TD}><button type="button" className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400">{periodText(r)}</button></td>
                        <td className={`${TD} text-end tabular-nums`}><bdi dir="ltr">{formatAmount(r.taxableIncome)}</bdi>
                          {r.freeZone && <span className="block text-[11px] text-slate-400">{t(ZONE_STATUS_LABELS[r.freeZone])}</span>}</td>
                        <td className={`${TD} text-end font-semibold tabular-nums`}><bdi dir="ltr">{formatAmount(r.payable)}</bdi>
                          {r.reliefApplied && <span className="block text-[11px] font-normal text-slate-400">{t("Small Business Relief")}</span>}
                          {paidText(r) && <span className={`block text-[11px] font-normal ${unpaid(r) ? "text-rose-600" : "text-slate-400"}`}>{paidText(r)}</span>}</td>
                        <td className={TD}>{formatDate(r.dueDate)}{r.overdue && <span className="block text-[11px] font-semibold text-rose-600">{t("Overdue")}</span>}</td>
                        <td className={TD}>
                          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.status === "FILED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{t(r.status === "FILED" ? "Filed" : "Draft")}</span>
                          {r.filedOn && <span className="block text-[11px] text-slate-400">{formatDate(r.filedOn)}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t("Worked out from the books under Federal Decree-Law 47 of 2022, for the company's accountant or tax agent to check before filing in EmaraTax. A company in a free zone says so in the settings.")}
            </p>
          </>
        )}
      </div>
    </>
  );
}
