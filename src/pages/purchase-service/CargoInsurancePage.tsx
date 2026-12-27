import { useCallback, useContext, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Pencil, Plus, Trash2 } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { formatDate, formatMoney, formatNumber } from "../../company/format";
import { COVERS, COVER_HINT, CargoInsurer, CargoPolicy, cargoApi, coverLabel } from "../../purchase/cargoInsuranceApi";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import CargoClaimsTab from "./CargoClaimsTab";
import { askConfirm } from "../../Services/dialogs";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

interface Named { id: number; name?: string; vendorCode?: string; active?: boolean }
const asArray = <T,>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : Array.isArray((data as { content?: T[] })?.content) ? (data as { content: T[] }).content : [];

type InsurerForm = {
  id: number | null; vendorId: string; connection: "MANUAL" | "API"; ratePercent: string; minimumPremium: string; deductiblePercent: string;
  defaultCover: string; active: boolean; notes: string;
};
const blankInsurer = (): InsurerForm => ({ id: null, vendorId: "", connection: "MANUAL", ratePercent: "", minimumPremium: "", deductiblePercent: "", defaultCover: "ICC_A", active: true, notes: "" });
const num = (v: string) => (v.trim() === "" ? null : Number(v));
const STATUS_TONE: Record<string, string> = { BOUND: "bg-emerald-50 text-emerald-700", CANCELLED: "bg-slate-100 text-slate-600" };
const STATUS_LABEL: Record<string, string> = { BOUND: "In force", CANCELLED: "Cancelled" };
type Tab = "policies" | "claims" | "insurers";

/**
 * Purchase → Cargo Insurance (backlog 10.22 step 1): the register of policies taken on inbound shipments, and the
 * insurers the company buys from with their terms, and how much above the goods' value is insured.
 */
export default function CargoInsurancePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { access } = useContext(AuthContext);
  // Insurers and the uplift are the administrators' call (the server checks PURCHASE:ADMIN too)
  const canAdmin = !!access?.superAdmin || hasPermission(access, "PURCHASE:ADMIN");
  const urlTab = params.get("tab");
  const [tab, setTab] = useState<Tab>(urlTab === "insurers" || urlTab === "claims" ? urlTab : "policies");
  useEffect(() => { if (urlTab === "claims" || urlTab === "insurers") setTab(urlTab); }, [urlTab]);
  const [policies, setPolicies] = useState<CargoPolicy[] | null>(null);
  const [insurers, setInsurers] = useState<CargoInsurer[]>([]);
  const [vendors, setVendors] = useState<Named[]>([]);
  const [uplift, setUplift] = useState("");
  const [form, setForm] = useState<InsurerForm | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    cargoApi.policies().then(setPolicies).catch((err) => {
      setPolicies([]);
      ToasterService.error(t("Cargo policies could not be loaded"), t(errorText(err, "Is the purchase service running?")));
    });
    cargoApi.insurers().then(setInsurers).catch(() => setInsurers([]));
    cargoApi.settings().then((s) => setUplift(String(s.upliftPercent))).catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    axios.get("/v1/api/common/vendors").then((r) => setVendors(asArray<Named>(r.data))).catch(() => undefined);
  }, [load]);

  const switchTab = (next: Tab) => {
    setTab(next);
    setParams(next === "policies" ? {} : { tab: next }, { replace: true });
  };

  const run = async (work: () => Promise<unknown>, failed: string, done: string) => {
    setBusy(true);
    try {
      await work();
      ToasterService.success(t(done));
      load();
      return true;
    } catch (err) {
      ToasterService.error(t(failed), t(errorText(err, "")));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveInsurer = async () => {
    if (!form) return;
    const ok = await run(() => cargoApi.saveInsurer(form.id, {
      vendorId: Number(form.vendorId) || undefined, connection: form.connection, ratePercent: num(form.ratePercent), minimumPremium: num(form.minimumPremium),
      deductiblePercent: num(form.deductiblePercent), defaultCover: form.defaultCover, active: form.active, notes: form.notes.trim() || null,
    }), "The insurer could not be saved", "Insurer saved");
    if (ok) setForm(null);
  };
  const removeInsurer = async (i: CargoInsurer) => {
    if (!await askConfirm(t("Remove {name} as a cargo insurer?", { name: i.vendorName }), "Remove")) return;
    run(() => cargoApi.deleteInsurer(i.id), "The insurer could not be removed", "Insurer removed");
  };
  const saveUplift = () => run(() => cargoApi.saveSettings({ upliftPercent: Number(uplift) }), "The setting could not be saved", "Saved");

  const money = (v: number | null | undefined, currency: string | null) => (v == null ? "—" : formatMoney(v, currency ? { currency } : {}));

  return (
    <>
      <PageMeta title={t("Cargo Insurance")} description={t("Cargo insurance on inbound shipments")} />
      <PageBreadcrumb pageTitle={t("Cargo Insurance")} />
      <div className={PAGE_BODY}>
        <div className="flex gap-2">
          <button type="button" className={tab === "policies" ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={() => switchTab("policies")}>{t("Policies")}</button>
          <button type="button" className={tab === "claims" ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={() => switchTab("claims")} data-cargo-tab-claims>{t("Claims")}</button>
          <button type="button" className={tab === "insurers" ? PRIMARY_BUTTON : SECONDARY_BUTTON} onClick={() => switchTab("insurers")} data-cargo-tab-insurers>{t("Insurers and settings")}</button>
        </div>

        {tab === "claims" ? <CargoClaimsTab /> : tab === "policies" ? (
          <div className={CARD}>
            <div className="border-b border-slate-100 p-4 dark:border-gray-800">
              <h2 className={CARD_TITLE}>{t("Policies")}</h2>
              <p className="mt-1 text-xs text-slate-500">{t("Quotes are asked for and cover taken on each inbound shipment.")}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full" data-cargo-policies>
                <thead className="bg-slate-50 dark:bg-white/5">
                  <tr>
                    <th className={TH}>{t("Shipment")}</th>
                    <th className={TH}>{t("Policy")}</th>
                    <th className={TH}>{t("Cover")}</th>
                    <th className={TH}>{t("Sum insured")}</th>
                    <th className={TH}>{t("Premium")}</th>
                    <th className={TH}>{t("In stock cost")}</th>
                    <th className={TH}>{t("Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {policies === null ? (
                    <tr><td className={TD} colSpan={7}>{t("Loading…")}</td></tr>
                  ) : policies.length === 0 ? (
                    <tr><td className={TD} colSpan={7}>{t("No shipment is insured yet.")}</td></tr>
                  ) : policies.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100 dark:border-gray-800">
                      <td className={TD}>
                        <button type="button" className="whitespace-nowrap font-medium text-cyan-700 hover:underline" onClick={() => navigate(`/purchase-service/shipments?id=${p.shipmentId}`)}>{p.shipmentNumber}</button>
                      </td>
                      <td className={TD}><span dir="ltr">{p.policyNumber}</span><span className="block text-xs text-slate-500">{p.insurerName} · {formatDate(p.boundAt)}</span></td>
                      <td className={`${TD} whitespace-nowrap`}>{coverLabel(p.cover)}</td>
                      <td className={TD}>{money(p.sumInsured, p.currency)}</td>
                      <td className={TD}>{money(p.premium, p.currency)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{p.landedCostNumber ?? "—"}</td>
                      <td className={TD}>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[p.status] ?? ""}`}>{t(STATUS_LABEL[p.status] ?? p.status)}</span>
                        {p.cancelReason && <span className="block text-xs text-slate-500">{p.cancelReason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className={`${CARD} space-y-3 p-4`}>
              <h2 className={CARD_TITLE}>{t("Sum insured")}</h2>
              <p className="text-xs text-slate-500">{t("Goods are insured for their order value plus this much, to cover freight and costs (CIF + 10% is the custom).")}</p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="w-40">
                  <span className={LABEL}>{t("Above the goods' value (%)")}</span>
                  <input className={INPUT} inputMode="decimal" dir="ltr" value={uplift} disabled={!canAdmin} onChange={(e) => setUplift(e.target.value)} data-cargo-uplift />
                </label>
                {canAdmin && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={saveUplift}>{t("Save")}</button>}
              </div>
            </div>

            <div className={CARD}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 dark:border-gray-800">
                <h2 className={CARD_TITLE}>{t("Insurers")}</h2>
                {canAdmin && !form && (
                  <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm(blankInsurer())} data-cargo-add-insurer><Plus className="h-4 w-4" /> {t("Add an insurer")}</button>
                )}
              </div>
              {form && (
                <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800" data-cargo-insurer-form>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label>
                      <span className={LABEL}>{t("Insurer (a vendor)")}</span>
                      <select className={INPUT} value={form.vendorId} onChange={(e) => setForm({ ...form, vendorId: e.target.value })}>
                        <option value="">{t("Choose…")}</option>
                        {vendors.filter((v) => v.active !== false).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </select>
                    </label>
                    <label>
                      <span className={LABEL}>{t("How it quotes")}</span>
                      <select className={INPUT} value={form.connection} onChange={(e) => setForm({ ...form, connection: e.target.value as "MANUAL" | "API" })}>
                        <option value="MANUAL">{t("From its terms below")}</option>
                        <option value="API">{t("Its own system (test insurer for now)")}</option>
                      </select>
                    </label>
                    <label>
                      <span className={LABEL}>{t("Usual cover")}</span>
                      <select className={INPUT} value={form.defaultCover} onChange={(e) => setForm({ ...form, defaultCover: e.target.value })}>
                        {COVERS.map((c) => <option key={c} value={c}>{coverLabel(c)} · {t(COVER_HINT[c])}</option>)}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 pt-5 text-sm text-slate-700 dark:text-gray-200">
                      <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> {t("Asked for quotes")}
                    </label>
                    <label>
                      <span className={LABEL}>{t("Premium rate (% of sum insured)")}</span>
                      <input className={INPUT} inputMode="decimal" dir="ltr" value={form.ratePercent} onChange={(e) => setForm({ ...form, ratePercent: e.target.value })} />
                    </label>
                    <label>
                      <span className={LABEL}>{t("Minimum premium (in the shipment's currency)")}</span>
                      <input className={INPUT} inputMode="decimal" dir="ltr" value={form.minimumPremium} onChange={(e) => setForm({ ...form, minimumPremium: e.target.value })} />
                    </label>
                    <label>
                      <span className={LABEL}>{t("Deductible (% of sum insured)")}</span>
                      <input className={INPUT} inputMode="decimal" dir="ltr" value={form.deductiblePercent} onChange={(e) => setForm({ ...form, deductiblePercent: e.target.value })} />
                    </label>
                    <label>
                      <span className={LABEL}>{t("Notes")}</span>
                      <input className={INPUT} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveInsurer} data-cargo-save-insurer>{t("Save")}</button>
                    <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
                  </div>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full" data-cargo-insurers>
                  <thead className="bg-slate-50 dark:bg-white/5">
                    <tr>
                      <th className={TH}>{t("Insurer")}</th>
                      <th className={TH}>{t("How it quotes")}</th>
                      <th className={TH}>{t("Premium rate")}</th>
                      <th className={TH}>{t("Minimum premium")}</th>
                      <th className={TH}>{t("Deductible")}</th>
                      <th className={TH}>{t("Usual cover")}</th>
                      <th className={TH} />
                    </tr>
                  </thead>
                  <tbody>
                    {insurers.length === 0 ? (
                      <tr><td className={TD} colSpan={7}>{t("No insurer yet. Add the insurers you buy cargo cover from; they are vendors, so premiums are billed by them.")}</td></tr>
                    ) : insurers.map((i) => (
                      <tr key={i.id} className={`border-t border-slate-100 dark:border-gray-800 ${i.active ? "" : "opacity-60"}`}>
                        <td className={TD}>{i.vendorName}{!i.active && <span className="block text-xs text-slate-500">{t("Not asked for quotes")}</span>}</td>
                        <td className={TD}>{t(i.connection === "API" ? "Its own system" : "From its terms")}</td>
                        <td className={TD} dir="ltr">{i.ratePercent == null ? "—" : `${formatNumber(i.ratePercent, 4)}%`}</td>
                        {/* In the shipment's currency, like the premium it is compared with */}
                        <td className={TD} dir="ltr">{i.minimumPremium == null ? "—" : formatNumber(i.minimumPremium, 2)}</td>
                        <td className={TD} dir="ltr">{i.deductiblePercent == null ? "—" : `${formatNumber(i.deductiblePercent, 3)}%`}</td>
                        <td className={`${TD} whitespace-nowrap`}>{coverLabel(i.defaultCover)}</td>
                        <td className={`${TD} whitespace-nowrap text-end`}>
                          {canAdmin && (
                            <>
                              <button type="button" className={ROW_ICON_BUTTON} title={t("Edit")} aria-label={t("Edit")} onClick={() => setForm({
                                id: i.id, vendorId: String(i.vendorId), connection: i.connection, ratePercent: i.ratePercent == null ? "" : String(i.ratePercent),
                                minimumPremium: i.minimumPremium == null ? "" : String(i.minimumPremium), deductiblePercent: i.deductiblePercent == null ? "" : String(i.deductiblePercent),
                                defaultCover: i.defaultCover, active: i.active, notes: i.notes ?? "",
                              })}><Pencil className="h-4 w-4" /></button>
                              <button type="button" className={ROW_ICON_BUTTON_DANGER} title={t("Remove")} aria-label={t("Remove")} onClick={() => removeInsurer(i)}><Trash2 className="h-4 w-4" /></button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
