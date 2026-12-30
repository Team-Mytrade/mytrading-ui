import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Ban, Check, Copy, Eye, Pencil, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { CheckBadgeIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney, todayIso } from "../../company/format";
import { currencies } from "../../company/regional";
import { t } from "../../i18n/i18n";
import {
  CALL_OFF_TEXTS, ContractState, RATE_CONTRACT_BASE, RateContract, rateContractApi, td,
} from "../../purchase/rateContractApi";
import ShortPathDialog, { ShortPathRun, ShortPathSettings } from "../../shortpaths/ShortPathDialog";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { ApprovedByRule } from "./OrderFromRequisition";
import { askConfirm, askText } from "../../Services/dialogs";
import { SparklesIcon } from "@heroicons/react/24/outline";
import ContractReaderDialog, { ContractReading, readContractLabel } from "./ContractReaderDialog";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const TABLE = "min-w-full divide-y divide-slate-100 dark:divide-gray-800";
const HEAD = "bg-slate-50 dark:bg-[#222222]";
const ROWS = "divide-y divide-slate-100 dark:divide-gray-800";

interface Vendor { id: number; name?: string; vendorCode?: string; active?: boolean; currency?: string; paymentTerms?: string }
interface Product {
  id: number; productCode?: string; productName?: string; active?: boolean; uom?: string; standardCost?: number; purchaseUnit?: string | null;
  units?: { unitCode: string; factor: number }[] | null;
}
// hint: what the vendor's contract called the product, when it was filled from a reading (purchase.contract-reading)
type LineRow = { key: string; productId: string; unit: string; quantity: string; unitPrice: string; hint?: string };
type Form = {
  id: number | null; number: string; title: string; vendorReference: string; vendorId: string; currency: string; validFrom: string; validTo: string;
  maxValue: string; paymentTerms: string; notes: string; lines: LineRow[];
  // Days' notice before the last day, kept for the reminders; readFrom: the file or text it was read from
  noticeDays: string; savedNotice: number | null; readFrom?: string;
};
type OrderForm = { expectedDeliveryDate: string; shippingAddress: string; notes: string; quantities: Record<number, string> };
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; contractNumber: string | null }

let seq = 0;
const lineRow = (row: Partial<LineRow> = {}): LineRow => ({ key: `c${seq++}`, productId: "", unit: "", quantity: "", unitPrice: "", ...row });
const asArray = <T,>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : Array.isArray((data as { content?: T[] })?.content) ? (data as { content: T[] }).content : [];

const STATES: Record<ContractState, { label: string; tone: string }> = {
  WAITING: { label: "Waiting for approval", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  FIRST_APPROVED: { label: "1 of 2 approved", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  NOT_STARTED: { label: "Not started", tone: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300" },
  ACTIVE: { label: "Active", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  EXPIRED: { label: "Expired", tone: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300" },
  ENDED: { label: "Ended", tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" },
};
const State = ({ value }: { value: ContractState }) => (
  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATES[value].tone}`}>{td(STATES[value].label)}</span>
);
// The dialog's own settings are all it has
const NOTHING = () => undefined;

/**
 * Rate contracts: prices agreed with a vendor for a time, approved once. Orders are placed on them here, at their prices;
 * the rule "Approve with contract" (short path P4) can approve the ones that stay within the contract.
 */
export default function RateContractsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const linked = Number(params.get("contractId")) || null;
  const currencyList = useMemo(() => currencies(), []);
  const { canCreate, canUpdate, canDelete, canApprove } = usePermissions("PURCHASE");
  const [contracts, setContracts] = useState<RateContract[] | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [shown, setShown] = useState<RateContract | null>(null);
  const [ordering, setOrdering] = useState<OrderForm | null>(null);
  const [showRule, setShowRule] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    rateContractApi.list().then(setContracts).catch((err) => {
      setContracts([]);
      ToasterService.error(td("The rate contracts could not be loaded"), errorText(err, t("Please try again.")));
    });
  }, []);

  useEffect(() => {
    load();
    axios.get("/v1/api/common/vendors").then((r) => setVendors(asArray<Vendor>(r.data))).catch(() => undefined);
    axios.get("/v1/api/common/products").then((r) => setProducts(asArray<Product>(r.data))).catch(() => undefined);
  }, [load]);

  const show = useCallback((contract: RateContract | null) => {
    setForm(null);
    setOrdering(null);
    setShown(contract);
  }, []);
  const open = useCallback((id: number) => rateContractApi.get(id).then(show)
    .catch((err) => ToasterService.error(td("The contract could not be read"), errorText(err, t("Please try again.")))), [show]);

  // Opened from an alert; the address then goes back to the page's own
  useEffect(() => {
    if (!linked) return;
    void open(linked);
    setParams({}, { replace: true });
  }, [linked, open, setParams]);

  const start = (from?: RateContract, copy = false) => {
    show(null);
    setForm(from ? {
      id: copy ? null : from.id, number: copy ? "" : from.contractNumber, title: from.title ?? "", vendorReference: copy ? "" : from.vendorReference ?? "",
      vendorId: String(from.vendorId), currency: from.currency, validFrom: copy ? todayIso() : from.validFrom, validTo: copy ? "" : from.validTo,
      maxValue: from.maxValue == null ? "" : String(from.maxValue), paymentTerms: from.paymentTerms ?? "", notes: from.notes ?? "",
      lines: from.lines.map((l) => lineRow({ productId: String(l.productId), unit: l.unitOfMeasure ?? "", quantity: String(l.quantity), unitPrice: String(l.unitPrice) })),
      noticeDays: from.noticeDays == null ? "" : String(from.noticeDays), savedNotice: copy ? null : from.noticeDays ?? null,
    } : {
      id: null, number: "", title: "", vendorReference: "", vendorId: "", currency: companyCurrency(), validFrom: todayIso(), validTo: "", maxValue: "",
      paymentTerms: "", notes: "", lines: [lineRow()], noticeDays: "", savedNotice: null,
    });
  };

  // The vendor's contract read with AI: the form filled with it, to check and save (purchase.contract-reading)
  const fromReading = (r: ContractReading) => {
    const p = r.checked.proposal;
    show(null);
    const vendor = p.vendor ? vendors.find((v) => v.id === p.vendor!.id) : undefined;
    setForm({
      id: null, number: "", title: p.title ?? "", vendorReference: p.vendorReference ?? "", vendorId: p.vendor ? String(p.vendor.id) : "",
      currency: p.currency ?? (vendor?.currency?.trim().toUpperCase() || companyCurrency()), validFrom: p.validFrom ?? "", validTo: p.validTo ?? "",
      maxValue: p.maxValue == null ? "" : String(p.maxValue), paymentTerms: p.paymentTerms ?? vendor?.paymentTerms ?? "", notes: p.notes ?? "",
      noticeDays: p.noticeDays == null ? "" : String(p.noticeDays), savedNotice: null, readFrom: r.source === "Pasted text" ? td("the pasted text") : r.source,
      lines: p.lines.length ? p.lines.map((l) => {
        const item = l.productId == null ? undefined : product(String(l.productId));
        const units = [item?.purchaseUnit, item?.uom, ...(item?.units ?? []).map((u) => u.unitCode)].filter((u): u is string => !!u);
        const unit = units.find((u) => u.toUpperCase() === (l.unit ?? "").trim().toUpperCase()) ?? item?.purchaseUnit ?? item?.uom ?? "";
        return lineRow({
          productId: l.productId == null ? "" : String(l.productId), unit, quantity: l.quantity == null ? "" : String(Math.ceil(l.quantity)),
          unitPrice: l.unitPrice == null ? "" : String(l.unitPrice), hint: [l.productCode, l.description].filter(Boolean).join(" · ") || undefined,
        });
      }) : [lineRow()],
    });
  };

  const product = (id: string) => products.find((p) => String(p.id) === id);
  const setLine = (key: string, patch: Partial<LineRow>) =>
    setForm((f) => (f ? { ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) } : f));
  const chooseVendor = (id: string) => {
    const vendor = vendors.find((v) => String(v.id) === id);
    setForm((f) => (f ? { ...f, vendorId: id, currency: vendor?.currency?.trim().toUpperCase() || f.currency, paymentTerms: f.paymentTerms || vendor?.paymentTerms || "" } : f));
  };

  // Runs an action and shows the contract as it is after it
  const act = async (action: () => Promise<RateContract>, failure: string): Promise<RateContract | null> => {
    setBusy(true);
    try {
      const next = await action();
      show(next);
      load();
      return next;
    } catch (err) {
      ToasterService.error(td(failure), errorText(err, t("Please try again.")));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!form) return;
    if (!form.vendorId) return ToasterService.error(td("Choose the vendor"));
    if (!form.validFrom || !form.validTo) return ToasterService.error(td("Enter the contract's first and last day."));
    if (form.validTo < form.validFrom) return ToasterService.error(t("The last day can't be before the first day."));
    if (!form.lines.length || form.lines.some((l) => !l.productId || !(Number(l.quantity) > 0) || !(Number(l.unitPrice) > 0))) {
      return ToasterService.error(td("Each line needs a product, a quantity and a price above zero."));
    }
    const days = Number(form.noticeDays);
    if (form.noticeDays.trim() !== "" && !(Number.isInteger(days) && days >= 0 && days <= 365)) return ToasterService.error(td("Enter the notice in days, 0 to 365."));
    const saved = await act(() => rateContractApi.save(form.id, {
      title: form.title.trim() || null, vendorReference: form.vendorReference.trim() || null, vendorId: Number(form.vendorId), currency: form.currency || null,
      validFrom: form.validFrom, validTo: form.validTo, maxValue: form.maxValue === "" ? null : Number(form.maxValue),
      paymentTerms: form.paymentTerms.trim() || null, notes: form.notes.trim() || null,
      lines: form.lines.map((l) => ({ productId: Number(l.productId), unitOfMeasure: l.unit || null, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) })),
    }), "The contract could not be saved");
    if (!saved) return;
    ToasterService.success(td("Contract saved: it waits for its approval."));
    // The notice, kept apart for the reminders before the contract ends
    const notice = form.noticeDays.trim() === "" ? null : Number(form.noticeDays);
    if (notice !== (saved.noticeDays ?? null)) await keepNotice(saved, notice);
  };

  const keepNotice = async (c: RateContract, days: number | null) => {
    try {
      const kept = await rateContractApi.notice(c.id, days);
      setShown((s) => (s && s.id === c.id ? { ...s, noticeDays: kept.noticeDays } : s));
    } catch (err) {
      ToasterService.error(td("The notice could not be kept"), errorText(err, t("Please try again.")));
    }
  };

  const changeNotice = async (c: RateContract) => {
    const answer = await askText(td("Days' notice the vendor must be given before {number} ends (empty: none)", { number: c.contractNumber }),
      c.noticeDays == null ? "" : String(c.noticeDays));
    if (answer == null) return;
    const days = answer.trim() === "" ? null : Number(answer.trim());
    if (days != null && !(Number.isInteger(days) && days >= 0 && days <= 365)) return ToasterService.error(td("Enter the notice in days, 0 to 365."));
    await keepNotice(c, days);
  };

  const approve = async (c: RateContract) => {
    if (!await askConfirm(td("Approve {number} with {vendor}, up to {amount}? It can't be changed after that.",
      { number: c.contractNumber, vendor: c.vendorName ?? "", amount: formatMoney(c.value, { currency: c.currency }) }))) return;
    const next = await act(() => rateContractApi.approve(c.id), "The contract could not be approved");
    if (next) ToasterService.success(td(next.state === "FIRST_APPROVED" ? "First approval given: a second person must approve it." : "The contract is approved: orders can be placed on it."));
  };

  const end = async (c: RateContract) => {
    const reason = await askText(td("Why is {number} ended? No more orders can be placed on it.", { number: c.contractNumber }));
    if (reason?.trim()) await act(() => rateContractApi.end(c.id, reason.trim()), "The contract could not be ended");
  };

  const remove = async (c: RateContract) => {
    if (!await askConfirm(td("Delete {number}?", { number: c.contractNumber }), "Delete")) return;
    setBusy(true);
    try {
      await rateContractApi.remove(c.id);
      show(null);
      load();
    } catch (err) {
      ToasterService.error(td("The contract could not be deleted"), errorText(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const place = async (c: RateContract, order: OrderForm) => {
    const lines = c.lines.map((l) => ({ contractLineId: l.id, quantity: Number(order.quantities[l.id]) || 0 })).filter((l) => l.quantity !== 0);
    if (lines.some((l) => l.quantity < 0)) return ToasterService.error(t("Can't be negative"));
    if (!lines.length) return ToasterService.error(td("Enter the quantity of at least one product."));
    setBusy(true);
    try {
      const placed = await rateContractApi.order(c.id, {
        expectedDeliveryDate: order.expectedDeliveryDate || null, shippingAddress: order.shippingAddress.trim() || null, notes: order.notes.trim() || null, lines,
      });
      const rule = placed.fromContract;
      ToasterService.success(td("Order {number} is placed", { number: placed.poNumber }), !rule ? td("It waits for its approval.")
        : rule.outcome === "DONE" ? td("It stays within its contract, so it is approved and can go to the vendor.")
          : td("It waits for an approver: {reason}", { reason: td(rule.reason ?? "") }));
      await open(c.id);
      load();
    } catch (err) {
      ToasterService.error(td("The order could not be placed"), errorText(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  const openOrder = (id: number, number: string | null) => navigate(`/purchase-service/orders?purchaseOrderId=${id}&poNumber=${encodeURIComponent(number ?? "")}`);
  const cell = (value: number, currency: string) => <td className={`${TD} whitespace-nowrap text-end`}>{formatMoney(value, { currency })}</td>;
  const left = (c: RateContract, id: number) => { const l = c.lines.find((x) => x.id === id); return l ? Math.max(0, l.quantity - l.ordered) : 0; };
  const ordered = (c: RateContract, o: OrderForm) => c.lines.reduce((sum, l) => sum + (Number(o.quantities[l.id]) || 0) * l.unitPrice, 0);
  const waiting = shown && (shown.state === "WAITING" || shown.state === "FIRST_APPROVED");

  return (
    <>
      <PageMeta title={td("Rate Contracts")} description="Prices agreed with vendors for a time, and the orders placed on them" />
      <PageBreadcrumb pageTitle="Rate Contracts" />
      <div className={`${PAGE_BODY} space-y-4`}>
        {!form && !shown && (
          <div className={`${CARD} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
              <div>
                <h2 className={CARD_TITLE}>{td("Rate Contracts")}</h2>
                <p className="text-xs text-slate-500">{td("Prices agreed with a vendor for a time. Approved once; then order on it without agreeing the price again.")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={SECONDARY_BUTTON} onClick={() => setShowRule(true)}>
                  <CheckBadgeIcon className="h-4 w-4 text-cyan-600" /> {td("Approve with contract")}
                </button>
                {canCreate && (
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setReading(true)}>
                    <SparklesIcon className="h-4 w-4 text-cyan-600" /> {readContractLabel()}
                  </button>
                )}
                {canCreate && <button type="button" className={PRIMARY_BUTTON} onClick={() => start()}><Plus className="h-4 w-4" /> {td("New contract")}</button>}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead className={HEAD}>
                  <tr>
                    <th className={TH}>{td("Contract")}</th>
                    <th className={TH}>{td("Vendor")}</th>
                    <th className={TH}>{td("Subject")}</th>
                    <th className={TH}>{td("Dates")}</th>
                    <th className={`${TH} text-end`}>{td("Value")}</th>
                    <th className={`${TH} text-end`}>{td("Ordered")}</th>
                    <th className={TH}>{td("Status")}</th>
                    <th className={TH} aria-label={td("Actions")} />
                  </tr>
                </thead>
                <tbody className={ROWS}>
                  {!contracts?.length ? (
                    <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-400">{td(contracts === null ? "Loading..." : "No rate contracts yet.")}</td></tr>
                  ) : contracts.map((c) => (
                    <tr key={c.id}>
                      <td className={`${TD} whitespace-nowrap font-medium`}>{c.contractNumber}</td>
                      <td className={TD}>{c.vendorName}</td>
                      <td className={TD}>{c.title ?? "—"}</td>
                      <td className={`${TD} whitespace-nowrap`}>{formatDate(c.validFrom)} – {formatDate(c.validTo)}</td>
                      {cell(c.value, c.currency)}
                      {cell(c.ordered, c.currency)}
                      <td className={TD}><State value={c.state} /></td>
                      <td className={`${TD} text-end`}>
                        <button type="button" className={ROW_ICON_BUTTON} title={td("Open")} aria-label={`${td("Open")} ${c.contractNumber}`} onClick={() => void open(c.id)}><Eye className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {form && (
          <div className={`${CARD} space-y-4 p-4`}>
            <h2 className={CARD_TITLE}>{form.id ? `${td("Edit contract")} ${form.number}` : td("New contract")}</h2>
            {form.readFrom && (
              <p className="flex items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-800" data-read-from>
                <SparklesIcon className="h-4 w-4 flex-none" />
                {td("Filled from {source}. Check the vendor, the dates and each product and price against the contract before saving.", { source: form.readFrom })}
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={LABEL} htmlFor="rc-vendor">{td("Vendor")}</label>
                <select id="rc-vendor" className={INPUT} value={form.vendorId} onChange={(e) => chooseVendor(e.target.value)}>
                  <option value="">—</option>
                  {vendors.filter((v) => v.active !== false || String(v.id) === form.vendorId).map((v) => <option key={v.id} value={String(v.id)}>{v.name || v.vendorCode}</option>)}
                </select>
              </div>
              <div><label className={LABEL} htmlFor="rc-title">{td("Subject")}</label><input id="rc-title" className={INPUT} maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="rc-ref">{td("Vendor's contract no.")}</label><input id="rc-ref" className={INPUT} maxLength={100} value={form.vendorReference} onChange={(e) => setForm({ ...form, vendorReference: e.target.value })} /></div>
              <div>
                <label className={LABEL} htmlFor="rc-cur">{td("Currency")}</label>
                <select id="rc-cur" className={INPUT} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                  {!currencyList.some((c) => c.code === form.currency) && <option value={form.currency}>{form.currency}</option>}
                  {currencyList.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
                </select>
              </div>
              <div><label className={LABEL} htmlFor="rc-from">{td("First day")}</label><input id="rc-from" type="date" className={INPUT} value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="rc-to">{td("Last day")}</label><input id="rc-to" type="date" className={INPUT} min={form.validFrom} value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="rc-max">{td("Most to order in all, without tax (optional)")}</label><input id="rc-max" type="number" min="0" step="any" className={INPUT} value={form.maxValue} onChange={(e) => setForm({ ...form, maxValue: e.target.value })} /></div>
              <div><label className={LABEL} htmlFor="rc-terms">{td("Payment terms")}</label><input id="rc-terms" className={INPUT} maxLength={100} value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} /></div>
              <div>
                <label className={LABEL} htmlFor="rc-notice">{td("Days' notice before it ends (optional)")}</label>
                <input id="rc-notice" type="number" min="0" max="365" step="1" className={INPUT} value={form.noticeDays} onChange={(e) => setForm({ ...form, noticeDays: e.target.value })} />
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className={CARD_TITLE}>{td("Products and prices")}</span>
                <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm({ ...form, lines: [...form.lines, lineRow()] })}><Plus className="h-4 w-4" /> {td("Add product")}</button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
                <table className={TABLE}>
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>{td("Product")}</th>
                      <th className={`${TH} w-36`}>{td("Unit")}</th>
                      <th className={`${TH} w-36`}>{td("Most to order")}</th>
                      <th className={`${TH} w-40`}>{td("Agreed price")}</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody className={ROWS}>
                    {form.lines.map((l) => {
                      const p = product(l.productId);
                      const units = [...new Set([p?.uom, ...(p?.units ?? []).map((u) => u.unitCode), l.unit].filter((u): u is string => !!u))];
                      return (
                        <tr key={l.key}>
                          <td className={TD}>
                            <select className={`${INPUT} min-w-48`} value={l.productId} aria-label={td("Product")}
                              onChange={(e) => { const next = product(e.target.value); setLine(l.key, { productId: e.target.value, unit: next?.purchaseUnit || next?.uom || "" }); }}>
                              <option value="">—</option>
                              {products.filter((x) => x.active !== false || String(x.id) === l.productId).map((x) => (
                                <option key={x.id} value={String(x.id)}>{`${x.productCode ?? ""} ${x.productName ?? ""}`.trim()}</option>
                              ))}
                            </select>
                            {l.hint && (
                              <span className={`mt-1 block text-xs ${l.productId ? "text-slate-400" : "text-amber-700"}`} dir="auto">
                                {td("On the contract: {text}", { text: l.hint })}
                              </span>
                            )}
                          </td>
                          <td className={TD}>
                            <select className={`${INPUT} min-w-24`} value={l.unit} aria-label={td("Unit")} onChange={(e) => setLine(l.key, { unit: e.target.value })}>
                              {units.length === 0 && <option value="">—</option>}
                              {units.map((u) => <option key={u} value={u}>{u}</option>)}
                            </select>
                          </td>
                          <td className={TD}><input type="number" min="1" step="1" className={`${INPUT} min-w-24`} value={l.quantity} aria-label={td("Most to order")} onChange={(e) => setLine(l.key, { quantity: e.target.value })} /></td>
                          <td className={TD}><input type="number" min="0" step="any" className={`${INPUT} min-w-24`} value={l.unitPrice} aria-label={td("Agreed price")} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} /></td>
                          <td className={TD}>
                            <button type="button" className={ROW_ICON_BUTTON_DANGER} title={td("Remove")} aria-label={td("Remove")} onClick={() => setForm({ ...form, lines: form.lines.filter((x) => x.key !== l.key) })}><Trash2 className="h-4 w-4" /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div><label className={LABEL} htmlFor="rc-notes">{td("Notes")}</label><textarea id="rc-notes" rows={2} maxLength={1000} className={INPUT} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setForm(null)}>{td("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void save()}>{td("Save")}</button>
            </div>
          </div>
        )}

        {shown && !form && (
          <>
            <div className={`${CARD} space-y-3 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`${CARD_TITLE} flex items-center gap-2`}>{shown.contractNumber} <State value={shown.state} /></h2>
                <div className="flex flex-wrap gap-2">
                  {shown.state === "ACTIVE" && canCreate && !ordering && (
                    <button type="button" className={PRIMARY_BUTTON} onClick={() => setOrdering({ expectedDeliveryDate: "", shippingAddress: "", notes: "", quantities: {} })}><ShoppingCart className="h-4 w-4" /> {td("Order on it")}</button>
                  )}
                  {waiting && canApprove && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void approve(shown)}><Check className="h-4 w-4" /> {td("Approve")}</button>}
                  {waiting && canUpdate && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => start(shown)}><Pencil className="h-4 w-4" /> {td("Edit")}</button>}
                  {waiting && canDelete && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void remove(shown)}><Trash2 className="h-4 w-4" /> {td("Delete")}</button>}
                  {!waiting && canCreate && <button type="button" className={SECONDARY_BUTTON} onClick={() => start(shown, true)}><Copy className="h-4 w-4" /> {td("Copy")}</button>}
                  {(shown.state === "ACTIVE" || shown.state === "NOT_STARTED") && canApprove && (
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void end(shown)}><Ban className="h-4 w-4" /> {td("End contract")}</button>
                  )}
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => show(null)}>{td("Back to the list")}</button>
                </div>
              </div>
              <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4 dark:text-gray-200">
                <div><span className={LABEL}>{td("Vendor")}</span>{shown.vendorName}</div>
                <div><span className={LABEL}>{td("Subject")}</span>{shown.title ?? "—"}</div>
                <div><span className={LABEL}>{td("Dates")}</span>{formatDate(shown.validFrom)} – {formatDate(shown.validTo)}</div>
                <div><span className={LABEL}>{td("Vendor's contract no.")}</span>{shown.vendorReference ?? "—"}</div>
                <div><span className={LABEL}>{td("Value")} ({td("Without tax")})</span>{formatMoney(shown.value, { currency: shown.currency })}</div>
                <div><span className={LABEL}>{td("Ordered")}</span>{formatMoney(shown.ordered, { currency: shown.currency })}</div>
                <div><span className={LABEL}>{td("Left")}</span>{formatMoney(Math.max(0, shown.value - shown.ordered), { currency: shown.currency })}</div>
                <div><span className={LABEL}>{td("Payment terms")}</span>{shown.paymentTerms ?? "—"}</div>
                <div data-notice>
                  <span className={LABEL}>{td("Notice")}</span>
                  {shown.noticeDays == null ? "—" : td("{n} days: tell the vendor by {date}", {
                    n: shown.noticeDays, date: formatDate(new Date(Date.parse(shown.validTo) - shown.noticeDays * 86_400_000).toISOString().slice(0, 10)),
                  })}
                  {canUpdate && shown.state !== "ENDED" && (
                    <button type="button" className="ms-2 text-xs text-cyan-700 underline decoration-dotted" onClick={() => void changeNotice(shown)}>{td("Change")}</button>
                  )}
                </div>
                {shown.notes && <div className="sm:col-span-2 lg:col-span-4"><span className={LABEL}>{td("Notes")}</span><div className="whitespace-pre-line" dir="auto">{shown.notes}</div></div>}
              </div>
              <p className="text-xs text-slate-500">
                {[shown.createdByName && td("Prepared by {name}", { name: shown.createdByName }),
                  shown.firstApprovedByName && td("First approved by {name}", { name: shown.firstApprovedByName }),
                  shown.approvedByName && `${td("Approved by {name}", { name: shown.approvedByName })}${shown.approvedAt ? ` · ${formatDate(shown.approvedAt)}` : ""}`,
                  shown.endedByName && td("Ended by {name}: {reason}", { name: shown.endedByName, reason: shown.endReason ?? "" })].filter(Boolean).join(" · ")}
              </p>
            </div>

            <div className={`${CARD} overflow-hidden`}>
              <h3 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{td("Products and prices")}</h3>
              <div className="overflow-x-auto">
                <table className={TABLE}>
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>{td("Product")}</th>
                      <th className={TH}>{td("Unit")}</th>
                      <th className={`${TH} text-end`}>{td("Agreed price")}</th>
                      <th className={`${TH} text-end`}>{td("Most to order")}</th>
                      <th className={`${TH} text-end`}>{td("Ordered")}</th>
                      <th className={`${TH} text-end`}>{td("Left")}</th>
                      {ordering && <th className={`${TH} w-32`}>{td("Order now")}</th>}
                    </tr>
                  </thead>
                  <tbody className={ROWS}>
                    {shown.lines.map((l) => (
                      <tr key={l.id}>
                        <td className={TD}><span className="font-medium">{l.productCode}</span> {l.productName}</td>
                        <td className={TD}>{l.unitOfMeasure ?? "—"}</td>
                        {cell(l.unitPrice, shown.currency)}
                        <td className={`${TD} text-end`}>{l.quantity}</td>
                        <td className={`${TD} text-end`}>{l.ordered}</td>
                        <td className={`${TD} text-end`}>{left(shown, l.id)}</td>
                        {ordering && (
                          <td className={TD}>
                            <input type="number" min="0" step="1" className={`${INPUT} min-w-24`} aria-label={`${td("Order now")} ${l.productName ?? ""}`} value={ordering.quantities[l.id] ?? ""}
                              onChange={(e) => setOrdering({ ...ordering, quantities: { ...ordering.quantities, [l.id]: e.target.value } })} />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {ordering && (
                <div className="space-y-3 border-t border-slate-100 p-4 dark:border-gray-800">
                  <div className="grid gap-3 md:grid-cols-3">
                    <div><label className={LABEL} htmlFor="rco-date">{td("Expected delivery")}</label><input id="rco-date" type="date" min={todayIso()} className={INPUT} value={ordering.expectedDeliveryDate} onChange={(e) => setOrdering({ ...ordering, expectedDeliveryDate: e.target.value })} /></div>
                    <div><label className={LABEL} htmlFor="rco-ship">{td("Shipping address")}</label><input id="rco-ship" maxLength={1000} className={INPUT} value={ordering.shippingAddress} onChange={(e) => setOrdering({ ...ordering, shippingAddress: e.target.value })} /></div>
                    <div><label className={LABEL} htmlFor="rco-notes">{td("Notes")}</label><input id="rco-notes" maxLength={2000} className={INPUT} value={ordering.notes} onChange={(e) => setOrdering({ ...ordering, notes: e.target.value })} /></div>
                  </div>
                  {(shown.lines.some((l) => Number(ordering.quantities[l.id]) > left(shown, l.id)) || shown.ordered + ordered(shown, ordering) > shown.value) && (
                    <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{td("More than the contract has left: an approver decides about this order.")}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-end gap-3">
                    <span className="text-sm text-slate-700 dark:text-gray-200">{td("Total")} ({td("Without tax")}): <strong>{formatMoney(ordered(shown, ordering), { currency: shown.currency })}</strong></span>
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setOrdering(null)}>{td("Close")}</button>
                    <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void place(shown, ordering)}>{td("Place the order")}</button>
                  </div>
                </div>
              )}
            </div>

            <div className={`${CARD} overflow-hidden`}>
              <h3 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{td("Orders on this contract")}</h3>
              {shown.orders.length === 0 ? <p className="px-4 py-6 text-center text-sm text-slate-400">{td("No orders on it yet.")}</p> : (
                <div className="overflow-x-auto">
                  <table className={TABLE}>
                    <thead className={HEAD}><tr><th className={TH}>{td("Order")}</th><th className={TH}>{td("Date")}</th><th className={TH}>{td("Status")}</th><th className={`${TH} text-end`}>{td("Total")}</th></tr></thead>
                    <tbody className={ROWS}>
                      {shown.orders.map((o) => (
                        <tr key={o.id}>
                          <td className={TD}><button type="button" className="font-medium text-cyan-700 hover:underline" onClick={() => openOrder(o.id, o.poNumber)}>{o.poNumber}</button></td>
                          <td className={`${TD} whitespace-nowrap`}>{formatDate(o.orderDate)}</td>
                          <td className={TD}>
                            <span className="inline-flex flex-wrap items-center gap-2">
                              {o.status === "PARTIALLY_RECEIVED" ? td("Partially received") : o.status !== "DRAFT" ? t(o.status.charAt(0) + o.status.slice(1).toLowerCase()) : o.approvalStatus === "REJECTED" ? t("Rejected") : td("Waiting for approval")}
                              <ApprovedByRule approvedBy={o.approvedBy} />
                            </span>
                          </td>
                          {cell(o.totalAmount, shown.currency)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <ContractReaderDialog isOpen={reading} onClose={() => setReading(false)} onUse={fromReading} />
      {showRule && (
        <ShortPathDialog<ShortPathSettings, Run> open canChange={canApprove} onClose={() => setShowRule(false)} api={`${RATE_CONTRACT_BASE}/call-off`} texts={CALL_OFF_TEXTS} td={td}
          onSettings={NOTHING} extra={() => <span />} extraBody={() => ({})}
          describe={(r) => ({ source: r.sourceNumber, document: td("Open the order"), notes: [r.contractNumber && td("Contract {number}", { number: r.contractNumber })] })}
          onOpenDocument={(r) => openOrder(r.sourceId, r.sourceNumber)} />
      )}
    </>
  );
}
