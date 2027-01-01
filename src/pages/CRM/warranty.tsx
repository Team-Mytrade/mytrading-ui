import { useEffect, useState } from "react";
import axios from "axios";
import { TrashIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { fieldErrorOf } from "./crmShared";

// Warranty on service tickets (backlog 8.6.4 step 2): the serial's own warranty dates (inventory) win; else the invoice
// that sold the serial plus the company's warranty term (CRM Settings → Warranty terms). A ticket keeps what was found
// when its serial was given.

export const WARRANTY_API = "/v1/api/crm/warranty";
const PRODUCTS_API = "/v1/api/common/products";

export interface WarrantyCheck {
  serial: string; status: string; from?: string | null; until?: string | null; source?: string | null; months?: number | null; note?: string | null;
  invoiceId?: number | null; invoiceNumber?: string | null; invoiceDate?: string | null; customerId?: number | null; customerName?: string | null;
  productId?: number | null; productName?: string | null; otherCustomer: boolean; unavailable: string[];
}

const COVERAGE: Record<string, { label: string; tone: string }> = {
  WARRANTY: { label: "In warranty", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  EXPIRED: { label: "Out of warranty", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  UNKNOWN: { label: "Warranty not known", tone: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" },
  // 8.6.4 step 3: not in warranty, but a maintenance contract covers it
  AMC: { label: "Under maintenance contract", tone: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300" },
};

export function CoverageBadge({ coverage, until }: { coverage?: string | null; until?: string | null }) {
  if (!coverage) return null;
  const c = COVERAGE[coverage] ?? COVERAGE.UNKNOWN;
  return (
    <span data-coverage={coverage} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${c.tone}`}>
      {t(c.label)}{until ? ` · ${coverage === "EXPIRED" ? t("ended {date}", { date: formatDate(until) }) : t("until {date}", { date: formatDate(until) })}` : ""}
    </span>
  );
}

/** How the warranty was worked out, in a line or two. */
export function WarrantyWhy({ check }: { check: WarrantyCheck }) {
  const lines: string[] = [];
  if (check.source === "SERIAL") {
    lines.push(check.from
      ? t("From the serial's own warranty dates: {from} to {until}.", { from: formatDate(check.from), until: formatDate(check.until ?? "") })
      : t("From the serial's own warranty date: until {until}.", { until: formatDate(check.until ?? "") }));
  } else if (check.source === "INVOICE") {
    lines.push(t("{months} months from invoice {invoice} of {date}.", { months: String(check.months ?? ""), invoice: check.invoiceNumber ?? "", date: formatDate(check.invoiceDate ?? "") }));
  } else if (check.invoiceNumber) {
    lines.push(t("Sold on invoice {invoice} of {date}, but there is no warranty term for this product. Add one in CRM Settings → Warranty terms.",
      { invoice: check.invoiceNumber, date: formatDate(check.invoiceDate ?? "") }));
  } else {
    lines.push(t("No invoice sold this serial and it has no warranty dates of its own."));
  }
  if (check.note) lines.push(check.note);
  return (
    <div data-warranty-why className="space-y-1 text-xs text-slate-600 dark:text-gray-300">
      {lines.map((l, i) => <p key={i}>{l}</p>)}
      {check.otherCustomer && (
        <p data-warranty-other className="font-semibold text-amber-700">{t("This serial was sold to {customer}, not to this ticket's customer.", { customer: check.customerName ?? "?" })}</p>
      )}
      {check.unavailable.length > 0 && <p className="text-amber-700">{t("Some of it couldn't be read just now; try again later.")}</p>}
    </div>
  );
}

/** The warranty of a ticket's serial, read again now (it may have changed since the ticket was opened). */
export function TicketWarranty({ serial, productId, customerId }: { serial: string; productId?: number | null; customerId?: number | null }) {
  const [check, setCheck] = useState<WarrantyCheck | null>(null);
  useEffect(() => {
    let live = true;
    setCheck(null);
    axios.get<WarrantyCheck>(`${WARRANTY_API}/check`, { params: { serial, productId: productId ?? undefined, customerId: customerId ?? undefined } })
      .then((res) => live && setCheck(res.data)).catch(() => undefined);
    return () => { live = false; };
  }, [serial, productId, customerId]);
  if (!check) return null;
  return (
    <div data-ticket-warranty className="rounded-lg border border-gray-100 p-3 dark:border-gray-800">
      <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-gray-300">
        {t("Warranty")} <CoverageBadge coverage={check.status} until={check.until} />
      </div>
      <WarrantyWhy check={check} />
    </div>
  );
}

// ── CRM Settings → Warranty terms ──

interface Term { id?: number; productId?: number | null; productName?: string | null; months: number; note?: string | null }
interface Terms { terms: Term[]; canChange: boolean }
interface Row { productId: string; months: string; note: string }
interface Product { id: number; productName: string; active?: boolean }

const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800 outline-none focus:border-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const rowOf = (x: Term): Row => ({ productId: x.productId ? String(x.productId) : "", months: String(x.months), note: x.note ?? "" });

export function WarrantyTermsSettings() {
  const [data, setData] = useState<Terms | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const show = (d: Terms) => { setData(d); setRows(d.terms.map(rowOf)); };
  useEffect(() => {
    axios.get<Terms>(`${WARRANTY_API}/terms`).then((res) => res.data && show(res.data)).catch(() => undefined);
    axios.get<Product[]>(PRODUCTS_API).then((res) => setProducts((Array.isArray(res.data) ? res.data : []).filter((p) => p.active !== false))).catch(() => undefined);
  }, []);
  if (!data) return null;

  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const nameOf = (id: string) => products.find((p) => String(p.id) === id)?.productName
    ?? data.terms.find((x) => String(x.productId) === id)?.productName ?? null;
  const save = async () => {
    try {
      setBusy(true);
      const res = await axios.put<Terms>(`${WARRANTY_API}/terms`, rows.map((r) => ({
        productId: r.productId ? Number(r.productId) : null, productName: r.productId ? nameOf(r.productId) : null,
        months: Number(r.months) || null, note: r.note || null,
      })));
      show(res.data);
      ToasterService.success(t("Warranty terms saved"));
    } catch (err) {
      const message = apiError(err, "The warranty terms could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  const changed = JSON.stringify(rows) !== JSON.stringify(data.terms.map(rowOf));
  const hasGeneral = rows.some((r) => !r.productId);

  return (
    <section data-warranty-settings className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Warranty terms")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("How many months your warranty runs from the invoice date, for all products or for one. A serial with its own warranty dates in inventory uses those instead. A ticket with a serial number shows whether it is in warranty.")}
      </p>
      {rows.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="pb-1 pe-2 text-start font-semibold">{t("Product")}</th>
                <th className="pb-1 pe-2 text-start font-semibold">{t("Months")}</th>
                <th className="pb-1 pe-2 text-start font-semibold">{t("What it covers")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} data-warranty-row>
                  <td className="py-1 pe-2">
                    <select aria-label={t("Product")} className={`w-56 ${INPUT}`} value={r.productId} disabled={!data.canChange} onChange={(e) => set(i, { productId: e.target.value })}>
                      <option value="">{t("All other products")}</option>
                      {r.productId && !products.some((p) => String(p.id) === r.productId) && <option value={r.productId}>{nameOf(r.productId) ?? r.productId}</option>}
                      {products.map((p) => <option key={p.id} value={String(p.id)}>{p.productName}</option>)}
                    </select>
                  </td>
                  <td className="py-1 pe-2">
                    <input aria-label={t("Months")} type="number" min={1} max={240} className={`w-20 ${INPUT}`} value={r.months} disabled={!data.canChange}
                      onChange={(e) => set(i, { months: e.target.value })} />
                  </td>
                  <td className="py-1 pe-2">
                    <input aria-label={t("What it covers")} maxLength={300} className={`w-full ${INPUT}`} value={r.note} disabled={!data.canChange}
                      onChange={(e) => set(i, { note: e.target.value })} />
                  </td>
                  <td className="py-1">
                    {data.canChange && (
                      <button type="button" aria-label={t("Remove")} className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.canChange && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" data-warranty-add onClick={() => setRows([...rows, { productId: hasGeneral && products[0] ? String(products[0].id) : "", months: "12", note: "" }])}
            className="h-9 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">
            {t("Add a term")}
          </button>
          <button type="button" disabled={busy || !changed} onClick={save} data-warranty-save
            className="h-9 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
            {t(busy ? "Saving…" : "Save")}
          </button>
        </div>
      )}
    </section>
  );
}
