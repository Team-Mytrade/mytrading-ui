import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney, formatNumber } from "../../company/format";
import { COVERS, COVER_HINT, CargoPolicy, ShipmentCover, WHO_INSURES, cargoApi, coverLabel } from "../../purchase/cargoInsuranceApi";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { ShipmentClaims } from "./CargoClaimsTab";
import { askConfirm, askText } from "../../Services/dialogs";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

/**
 * Cargo insurance on an inbound shipment (backlog 10.22): who carries the risk under its incoterm, quotes from every
 * active insurer, the cover taken, and its premium into stock cost once the goods are in.
 */
export default function CargoInsuranceSection({ shipmentId, shipmentStatus }: { shipmentId: number; shipmentStatus: string }) {
  const navigate = useNavigate();
  const { canCreate, canUpdate, canApprove } = usePermissions("PURCHASE");
  const [cover, setCover] = useState<ShipmentCover | null>(null);
  const [failed, setFailed] = useState(false);
  const [askCover, setAskCover] = useState("");
  const [sumInsured, setSumInsured] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    cargoApi.forShipment(shipmentId).then((c) => { setCover(c); setFailed(false); }).catch(() => setFailed(true));
  }, [shipmentId]);
  useEffect(() => { load(); }, [load, shipmentStatus]);

  const act = async (work: () => Promise<ShipmentCover>, failedText: string, done?: string) => {
    setBusy(true);
    try {
      setCover(await work());
      if (done) ToasterService.success(t(done));
    } catch (err) {
      ToasterService.error(t(failedText), t(errorText(err, "")));
    } finally {
      setBusy(false);
    }
  };

  if (failed) return null;
  if (!cover) return null;
  const currency = cover.currency ?? companyCurrency();
  const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(v, { currency }));
  const policy = cover.policy;
  const buyerRisk = cover.whoInsures === "BUYER";

  const getQuotes = () => act(() => cargoApi.quote(shipmentId, { cover: askCover || null, sumInsured: sumInsured.trim() ? Number(sumInsured) : null }),
    "Quotes could not be asked for");
  const take = async (q: CargoPolicy) => {
    let number: string | undefined;
    if (!q.fromInsurerSystem) {
      const typed = await askText(t("The policy or certificate number {insurer} gave you", { insurer: q.insurerName }));
      if (!typed || !typed.trim()) return;
      number = typed.trim();
    }
    act(() => cargoApi.bind(q.id, number), "The cover could not be taken", "The shipment is insured");
  };
  const cancel = async () => {
    if (!policy) return;
    const reason = await askText(t("Why is policy {number} cancelled?", { number: policy.policyNumber ?? "" }));
    if (reason && reason.trim()) act(() => cargoApi.cancel(policy.id, reason.trim()), "The policy could not be cancelled", "Policy cancelled");
  };
  const postPremium = async () => {
    if (!policy) return;
    if (!await askConfirm(t("Put the premium {amount} into the cost of the goods received, billed by {insurer}?", { amount: money(policy.premium), insurer: policy.insurerName }))) return;
    act(() => cargoApi.postPremium(policy.id), "The premium could not be posted", "Premium put into stock cost");
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-gray-700" data-cargo-cover={policy ? "INSURED" : "NONE"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-white">
          {policy ? <ShieldCheck className="h-4 w-4 text-emerald-600" /> : <ShieldAlert className={`h-4 w-4 ${buyerRisk ? "text-amber-600" : "text-slate-400"}`} />}
          {t("Cargo insurance")}
          {policy ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{t("Insured")}</span>
            : buyerRisk ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">{t("Not insured")}</span> : null}
        </h3>
        <button type="button" className="text-xs font-medium text-cyan-700 hover:underline" onClick={() => navigate("/purchase-service/cargo-insurance")}>{t("Cargo Insurance")}</button>
      </div>
      <p className={`text-xs ${buyerRisk && !policy ? "font-medium text-amber-800" : "text-slate-600 dark:text-gray-300"}`} data-cargo-who={cover.whoInsures}>
        {t(WHO_INSURES[cover.whoInsures], { incoterm: cover.incoterm ?? "" })}
      </p>

      {policy ? (
        <div className="space-y-2" data-cargo-policy>
          <div className="grid gap-3 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4 dark:text-gray-200">
            <div><span className={LABEL}>{t("Policy")}</span><b dir="ltr">{policy.policyNumber}</b> · {policy.insurerName}</div>
            <div><span className={LABEL}>{t("Cover")}</span>{coverLabel(policy.cover)} · {t(COVER_HINT[policy.cover] ?? "")}</div>
            <div><span className={LABEL}>{t("Sum insured")}</span>{money(policy.sumInsured)}</div>
            <div><span className={LABEL}>{t("Premium")}</span>{money(policy.premium)}{policy.deductibleAmount != null && <span className="block text-xs text-slate-500">{t("Deductible {amount} per loss", { amount: money(policy.deductibleAmount) })}</span>}</div>
          </div>
          <ShipmentClaims shipmentId={shipmentId} canOpen={canCreate && !["BOOKED", "CANCELLED"].includes(cover.shipmentStatus)} />
          {policy.landedCostNumber ? (
            <p className="text-xs text-slate-600 dark:text-gray-300" data-cargo-premium-posted>
              {t("The premium is in stock cost: {number}", { number: policy.landedCostNumber })}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {canApprove && (
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={postPremium} data-cargo-post-premium>{t("Put the premium into stock cost")}</button>
              )}
              {canUpdate && cover.shipmentStatus === "BOOKED" && (
                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={cancel} data-cargo-cancel>{t("Cancel the policy")}</button>
              )}
            </div>
          )}
        </div>
      ) : cover.canQuote && canCreate ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className={LABEL}>{t("Cover")}</span>
              <select className={INPUT} value={askCover} onChange={(e) => setAskCover(e.target.value)} data-cargo-ask-cover>
                <option value="">{t("Each insurer's usual cover")}</option>
                {COVERS.map((c) => <option key={c} value={c}>{coverLabel(c)} · {t(COVER_HINT[c])}</option>)}
              </select>
            </label>
            <label>
              <span className={LABEL}>{t("Sum insured")} ({currency})</span>
              <input className={INPUT} inputMode="decimal" value={sumInsured} onChange={(e) => setSumInsured(e.target.value)} dir="ltr"
                placeholder={cover.suggestedSumInsured == null ? "" : formatNumber(cover.suggestedSumInsured, 2)} data-cargo-sum-insured />
              <span className="mt-1 block text-[11px] text-slate-500">
                {cover.goodsValue != null && t("Goods {value} + {uplift}%", { value: money(cover.goodsValue), uplift: formatNumber(cover.upliftPercent, 2) })}
              </span>
            </label>
            <div className="flex items-start pt-5">
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={getQuotes} data-cargo-get-quotes>{t("Get quotes")}</button>
            </div>
          </div>
          {cover.quotes.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-gray-700">
              <table className="w-full" data-cargo-quotes>
                <thead className="bg-slate-50 dark:bg-white/5">
                  <tr>
                    <th className={TH}>{t("Insurer")}</th>
                    <th className={TH}>{t("Cover")}</th>
                    <th className={TH}>{t("Premium")}</th>
                    <th className={TH}>{t("Deductible")}</th>
                    <th className={TH}>{t("Valid until")}</th>
                    <th className={TH} />
                  </tr>
                </thead>
                <tbody>
                  {cover.quotes.map((q, i) => (
                    <tr key={q.id} className="border-t border-slate-100 dark:border-gray-800" data-cargo-quote={q.status}>
                      <td className={TD}>
                        {q.insurerName}
                        {q.message && <span className={`block text-xs ${q.status === "REFUSED" ? "text-amber-700" : "text-slate-500"}`}>{t(q.message)}</span>}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>{q.status === "REFUSED" ? "—" : coverLabel(q.cover)}</td>
                      <td className={TD}>
                        {q.status === "REFUSED" ? t("Refused") : <>{money(q.premium)}{q.ratePercent != null && <span className="block text-xs text-slate-500" dir="ltr">{formatNumber(q.ratePercent, 4)}%</span>}</>}
                        {i === 0 && q.status === "QUOTED" && <span className="ms-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">{t("Cheapest")}</span>}
                      </td>
                      <td className={TD}>{q.deductibleAmount == null ? "—" : money(q.deductibleAmount)}</td>
                      <td className={TD}>{formatDate(q.validUntil)}</td>
                      <td className={TD}>
                        {q.status === "QUOTED" && (
                          <button type="button" className={`${SECONDARY_BUTTON} whitespace-nowrap`} disabled={busy} onClick={() => take(q)} data-cargo-take>{t("Take this cover")}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-500">{cover.canQuote ? t("Purchasing staff can get quotes for it.") : t("Cover is bought before the goods arrive.")}</p>
      )}
    </section>
  );
}
