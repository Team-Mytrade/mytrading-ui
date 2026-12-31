import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { companyCurrency, currencyChoices, formatDate } from "../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";
import { useTextMatch } from "../../names/arabicNames";
import { askConfirm } from "../../Services/dialogs";
import PromoPlanCard from "../../smartchecks/PromoPlan";

// Sales → Price Lists → Trade schemes (backlog 9.2.6 SAL-1): free goods (buy X get Y) and slab discounts by quantity or
// value, for all customers or some, over a period. Quotations and orders take them when saved.

const API = "/v1/api/sales/schemes";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

interface Product { id: number; productCode?: string; productName?: string; active?: boolean }
interface Customer { id: number; customerCode?: string; customerName?: string }
interface Slab { fromAmount: number; discountPercent: number }
export interface Scheme {
  id: number; code: string; name: string; kind: "FREE_GOODS" | "SLAB_DISCOUNT" | "PERIOD_REBATE"; validFrom: string | null; validTo: string | null;
  active: boolean; allCustomers: boolean; customerIds: number[]; notes: string | null; buyProductId: number | null;
  buyQuantity: number | null; freeProductId: number | null; freeQuantity: number | null; repeatFree: boolean;
  basis: "QUANTITY" | "VALUE" | null; currencyCode: string | null; productIds: number[]; slabs: Slab[]; summary: string;
}

type Form = {
  id: number | null; code: string; name: string; kind: "FREE_GOODS" | "SLAB_DISCOUNT" | "PERIOD_REBATE"; validFrom: string; validTo: string; active: boolean;
  allCustomers: boolean; customerIds: number[]; notes: string; buyProductId: string; buyQuantity: string; freeProductId: string;
  freeQuantity: string; repeatFree: boolean; basis: "QUANTITY" | "VALUE"; currencyCode: string; productIds: number[];
  slabs: { fromAmount: string; discountPercent: string }[];
};

const empty = (): Form => ({
  id: null, code: "", name: "", kind: "FREE_GOODS", validFrom: "", validTo: "", active: true, allCustomers: true, customerIds: [], notes: "",
  buyProductId: "", buyQuantity: "10", freeProductId: "", freeQuantity: "1", repeatFree: true, basis: "QUANTITY",
  currencyCode: companyCurrency(), productIds: [], slabs: [{ fromAmount: "", discountPercent: "" }],
});

const fromScheme = (s: Scheme): Form => ({
  id: s.id, code: s.code, name: s.name, kind: s.kind, validFrom: s.validFrom ?? "", validTo: s.validTo ?? "", active: s.active,
  allCustomers: s.allCustomers, customerIds: [...s.customerIds], notes: s.notes ?? "", buyProductId: s.buyProductId ? String(s.buyProductId) : "",
  buyQuantity: s.buyQuantity != null ? String(s.buyQuantity) : "", freeProductId: s.freeProductId ? String(s.freeProductId) : "",
  freeQuantity: s.freeQuantity != null ? String(s.freeQuantity) : "", repeatFree: s.repeatFree, basis: s.basis ?? "QUANTITY",
  currencyCode: s.currencyCode ?? companyCurrency(), productIds: [...s.productIds],
  slabs: s.slabs.length ? s.slabs.map((x) => ({ fromAmount: String(x.fromAmount), discountPercent: String(x.discountPercent) })) : [{ fromAmount: "", discountPercent: "" }],
});

/** What the form sends when saved (and to the scheme plan, edition.promo-plan). */
const bodyOf = (form: Form) => ({
  code: form.code, name: form.name, kind: form.kind, validFrom: form.validFrom || null, validTo: form.validTo || null, active: form.active,
  allCustomers: form.allCustomers, customerIds: form.allCustomers ? [] : form.customerIds, notes: form.notes || null,
  buyProductId: form.buyProductId ? Number(form.buyProductId) : null, buyQuantity: form.buyQuantity === "" ? null : Number(form.buyQuantity),
  freeProductId: form.freeProductId ? Number(form.freeProductId) : null, freeQuantity: form.freeQuantity === "" ? null : Number(form.freeQuantity),
  repeatFree: form.repeatFree, basis: form.basis, currencyCode: form.basis === "VALUE" ? form.currencyCode : null, productIds: form.productIds,
  slabs: form.slabs.filter((x) => x.fromAmount !== "" || x.discountPercent !== "")
    .map((x) => ({ fromAmount: Number(x.fromAmount), discountPercent: Number(x.discountPercent) })),
});

/** The schemes list and its form. products / customers: as the page loaded them. */
export default function TradeSchemesPanel({ products, customers, canCreate, canUpdate, canDelete }: {
  products: Product[]; customers: Customer[]; canCreate: boolean; canUpdate: boolean; canDelete: boolean;
}) {
  const [schemes, setSchemes] = useState<Scheme[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const matchesCustomer = useTextMatch(customerSearch);

  const load = useCallback(() => {
    axios.get<Scheme[]>(API).then((r) => setSchemes(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setSchemes([]);
      ToasterService.error(t("Trade schemes could not be loaded"), errorText(err, "Is the sales service running?"));
    });
  }, []);
  useEffect(load, [load]);

  const productLabel = (id: number | null | undefined) => {
    const p = products.find((x) => x.id === id);
    return p ? `${p.productCode ?? ""} ${p.productName ?? ""}`.trim() : id ? `#${id}` : "—";
  };
  const activeProducts = products.filter((p) => p.active !== false);
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  const save = async () => {
    if (!form) return;
    const body = bodyOf(form);
    try {
      setSaving(true);
      await (form.id ? axios.put(`${API}/${form.id}`, body) : axios.post(API, body));
      ToasterService.success(t("Trade scheme saved"));
      setForm(null);
      load();
    } catch (err) {
      ToasterService.error(t("The trade scheme could not be saved"), errorText(err, ""));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: Scheme) => {
    if (!await askConfirm(t("Delete trade scheme {code}? Documents that used it keep their lines.", { code: s.code }), "Delete")) return;
    try {
      await axios.delete(`${API}/${s.id}`);
      load();
    } catch (err) {
      ToasterService.error(t("The trade scheme could not be deleted"), errorText(err, ""));
    }
  };

  if (form) {
    const free = form.kind === "FREE_GOODS";
    const shownCustomers = customers.filter((c) => matchesCustomer(`${c.customerName ?? ""} ${c.customerCode ?? ""}`));
    return (
      <div className={`${CARD} space-y-4 p-4`} data-scheme-form>
        <div className="flex items-center justify-between">
          <h2 className={CARD_TITLE}>{t(form.id ? "Edit trade scheme" : "New trade scheme")}</h2>
          <button type="button" className={ROW_ICON_BUTTON} onClick={() => setForm(null)} aria-label={t("Close")}><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <label><span className={LABEL}>{t("Code")}</span><input className={INPUT} value={form.code} maxLength={40} placeholder="BUY10GET1" onChange={(e) => set({ code: e.target.value.toUpperCase() })} /></label>
          <label className="md:col-span-2"><span className={LABEL}>{t("Name")}</span><input className={INPUT} value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} /></label>
          <label><span className={LABEL}>{t("Kind")}</span>
            <select className={INPUT} value={form.kind} onChange={(e) => set({ kind: e.target.value as Form["kind"] })}>
              <option value="FREE_GOODS">{t("Free goods (buy X get Y)")}</option>
              <option value="SLAB_DISCOUNT">{t("Slab discount")}</option>
              <option value="PERIOD_REBATE">{t("Period rebate (target over the period)")}</option>
            </select>
          </label>
          <label><span className={LABEL}>{t("From")}</span><input type="date" className={INPUT} value={form.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></label>
          <label><span className={LABEL}>{t("To")}</span><input type="date" className={INPUT} value={form.validTo} onChange={(e) => set({ validTo: e.target.value })} /></label>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} /> {t("Active")}</label>
        </div>

        {free ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <label className="md:col-span-2"><span className={LABEL}>{t("Buy product")}</span>
              <select className={INPUT} value={form.buyProductId} onChange={(e) => set({ buyProductId: e.target.value })}>
                <option value="">{t("Choose…")}</option>
                {activeProducts.map((p) => <option key={p.id} value={p.id}>{productLabel(p.id)}</option>)}
              </select>
            </label>
            <label><span className={LABEL}>{t("For every (quantity)")}</span><input type="number" min={0} className={INPUT} value={form.buyQuantity} onChange={(e) => set({ buyQuantity: e.target.value })} /></label>
            <label><span className={LABEL}>{t("Free quantity")}</span><input type="number" min={0} className={INPUT} value={form.freeQuantity} onChange={(e) => set({ freeQuantity: e.target.value })} /></label>
            <label className="md:col-span-2"><span className={LABEL}>{t("Free product (empty = the same)")}</span>
              <select className={INPUT} value={form.freeProductId} onChange={(e) => set({ freeProductId: e.target.value })}>
                <option value="">{t("The same product")}</option>
                {activeProducts.map((p) => <option key={p.id} value={p.id}>{productLabel(p.id)}</option>)}
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm md:col-span-2">
              <input type="checkbox" checked={form.repeatFree} onChange={(e) => set({ repeatFree: e.target.checked })} />
              {t("Repeat for every multiple (25 bought = 2 free)")}
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <label><span className={LABEL}>{t("Slabs by")}</span>
                <select className={INPUT} value={form.basis} onChange={(e) => set({ basis: e.target.value as Form["basis"] })}>
                  <option value="QUANTITY">{t("Quantity (base units)")}</option>
                  <option value="VALUE">{t("Value")}</option>
                </select>
              </label>
              {form.basis === "VALUE" && (
                <label><span className={LABEL}>{t("Currency")}</span>
                  <select className={INPUT} value={form.currencyCode} onChange={(e) => set({ currencyCode: e.target.value })}>
                    {currencyChoices(form.currencyCode).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              )}
              <label className="md:col-span-2"><span className={LABEL}>{t("Products (none = all)")}</span>
                <select multiple className={`${INPUT} h-24`} value={form.productIds.map(String)}
                  onChange={(e) => set({ productIds: Array.from(e.target.selectedOptions).map((o) => Number(o.value)) })}>
                  {activeProducts.map((p) => <option key={p.id} value={p.id}>{productLabel(p.id)}</option>)}
                </select>
              </label>
            </div>
            <table className="sales-action-table min-w-[360px]">
              <thead><tr>
                <th className={TH}>{t(form.kind === "PERIOD_REBATE" ? (form.basis === "VALUE" ? "Target value" : "Target quantity") : form.basis === "VALUE" ? "From value" : "From quantity")}</th>
                <th className={TH}>{t(form.kind === "PERIOD_REBATE" ? "Rebate %" : "Discount %")}</th><th />
              </tr></thead>
              <tbody>
                {form.slabs.map((x, i) => (
                  <tr key={i}>
                    <td className="px-1 py-1"><input type="number" min={0} className={INPUT} value={x.fromAmount}
                      onChange={(e) => set({ slabs: form.slabs.map((y, j) => (j === i ? { ...y, fromAmount: e.target.value } : y)) })} /></td>
                    <td className="px-1 py-1"><input type="number" min={0} max={99.99} className={INPUT} value={x.discountPercent}
                      onChange={(e) => set({ slabs: form.slabs.map((y, j) => (j === i ? { ...y, discountPercent: e.target.value } : y)) })} /></td>
                    <td className="px-1 py-1"><button type="button" className={`${ROW_ICON_BUTTON_DANGER} sales-delete-action`} title={t("Remove")} aria-label={t("Remove")}
                      onClick={() => set({ slabs: form.slabs.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" className={SECONDARY_BUTTON} onClick={() => set({ slabs: [...form.slabs, { fromAmount: "", discountPercent: "" }] })}>
              <Plus className="h-4 w-4" /> {t(form.kind === "PERIOD_REBATE" ? "Add target" : "Add slab")}
            </button>
            {form.kind === "PERIOD_REBATE" && (
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t("A customer reaching a target over the whole period (From – To, both needed) earns its % back on what it bought of these products, before VAT and less returns. Finance accrues it month by month and settles it by credit note after the period.")}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allCustomers} onChange={(e) => set({ allCustomers: e.target.checked })} /> {t("All customers")}</label>
          {!form.allCustomers && (
            <div className="rounded-lg border border-slate-200 p-2 dark:border-gray-700">
              <input className={`${INPUT} mb-2`} placeholder={t("Search customers")} value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
              <div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
                {shownCustomers.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                    <input type="checkbox" checked={form.customerIds.includes(c.id)}
                      onChange={(e) => set({ customerIds: e.target.checked ? [...form.customerIds, c.id] : form.customerIds.filter((id) => id !== c.id) })} />
                    {c.customerName || c.customerCode || `#${c.id}`}
                  </label>
                ))}
              </div>
            </div>
          )}
          <label className="block"><span className={LABEL}>{t("Notes")}</span><input className={INPUT} value={form.notes} maxLength={500} onChange={(e) => set({ notes: e.target.value })} /></label>
        </div>
        {/* What it is likely to do (smart check edition.promo-plan; shows nothing while it is off) */}
        <PromoPlanCard body={bodyOf(form)} productLabel={productLabel} />
        <div className="flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm(null)}>{t("Cancel")}</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={saving} onClick={save}>{saving ? t("Saving…") : t("Save")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`${CARD} overflow-hidden`} data-trade-schemes>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className={CARD_TITLE}>{t("Trade schemes")}</h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t("Free goods and slab discounts, put on quotations and sales orders as they are saved. A discount typed on a line stays; free goods come as lines of their own at no price.")}
          </p>
        </div>
        {canCreate && <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm(empty())}><Plus className="h-4 w-4" /> {t("New scheme")}</button>}
      </div>
      <div className="overflow-x-auto">
        <table className="sales-action-table min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{t("Code")}</th><th className={TH}>{t("Name")}</th><th className={TH}>{t("Scheme")}</th>
              <th className={TH}>{t("Period")}</th><th className={TH}>{t("Customers")}</th><th className={TH} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {schemes === null ? (
              <tr><td className={TD} colSpan={6}>{t("Loading…")}</td></tr>
            ) : schemes.length === 0 ? (
              <tr><td className={TD} colSpan={6}>{t("No trade schemes yet.")}</td></tr>
            ) : schemes.map((s) => (
              <tr key={s.id} className={s.active ? "" : "opacity-60"}>
                <td className={`${TD} font-semibold`}>{s.code}{!s.active && <span className="ms-2 text-[11px] font-normal">{t("off")}</span>}</td>
                <td className={TD}>{s.name}</td>
                <td className={TD}>
                  {s.kind === "PERIOD_REBATE" && <span className="me-1 rounded bg-violet-50 px-1.5 py-px text-[10px] font-semibold text-violet-700">{t("Rebate")}</span>}
                  {s.kind === "FREE_GOODS"
                    ? t("Buy {buy} of {product}, get {free} free{other}", { buy: String(s.buyQuantity), product: productLabel(s.buyProductId), free: String(s.freeQuantity),
                      other: s.freeProductId && s.freeProductId !== s.buyProductId ? ` (${productLabel(s.freeProductId)})` : "" })
                    : s.summary}
                </td>
                <td className={TD}>{s.validFrom ? formatDate(s.validFrom) : "…"} – {s.validTo ? formatDate(s.validTo) : "…"}</td>
                <td className={TD}>{s.allCustomers ? t("All") : t("{count} customers", { count: String(s.customerIds.length) })}</td>
                <td className={`${TD} text-end`}>
                  {canUpdate && <button type="button" className={ROW_ICON_BUTTON} title={t("Edit")} aria-label={t("Edit")} onClick={() => setForm(fromScheme(s))}><Pencil className="h-4 w-4" /></button>}
                  {canDelete && <button type="button" className={`${ROW_ICON_BUTTON_DANGER} sales-delete-action`} title={t("Delete")} aria-label={t("Delete")} onClick={() => remove(s)}><Trash2 className="h-4 w-4" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
