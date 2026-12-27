import { FormEvent, useEffect, useState } from "react";
import axios from "axios";
import { formatDate, formatNumber, todayIso } from "../company/format";
import { FloatingInput } from "../components/inputfeild/FloatingInput";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { language, t } from "../i18n/i18n";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";

/**
 * Service tickets: the parts used on a ticket, and under the list what the next 90 days will probably need of each part
 * against the free stock (smart check service.parts-forecast). Nothing is ordered and no stock moves here.
 */

const API = "/v1/api/crm/tickets";

interface Part { id: number; productId: number; productCode: string | null; productName: string; quantity: number; usedOn: string; byName: string | null }
interface Parts { on: boolean; parts: Part[] }
interface Machine { name: string; used: number; units: number | null; unitsBefore: number | null }
interface Row {
  productId: number; code: string | null; name: string; state: "OK" | "FEW" | "EARLY"; used: number; tickets: number; expected: number | null; keep: number | null;
  free: number | null; missing: number | null; machines: Machine[];
}
interface Forecast { on: boolean; days: number; early: boolean; rows: Row[]; unread: string[] }
interface Product { id: number; productCode?: string | null; productName?: string | null; serviceItem?: boolean | null; active?: boolean | null }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Parts used": "قطع الغيار المستخدمة",
  "No parts noted on this ticket.": "لا قطع مسجلة على هذه التذكرة.",
  "Add a part": "أضف قطعة",
  "Part": "القطعة",
  "Quantity": "الكمية",
  "Used on": "تاريخ الاستخدام",
  "Choose a part from the list.": "اختر قطعة من القائمة.",
  "Take off": "إزالة",
  "The parts couldn't be loaded": "تعذّر تحميل القطع",
  "The part couldn't be saved": "تعذّر حفظ القطعة",
  "In the product's own unit. This doesn't take anything out of stock: invoice the part or move the stock as usual.": "بوحدة المنتج الأساسية. لا يُخصم شيء من المخزون هنا: أصدر فاتورة بالقطعة أو سجّل حركة المخزون كالمعتاد.",
  "Spare parts forecast": "توقع قطع الغيار",
  "No parts noted yet: add them on the tickets where they are used.": "لا قطع مسجلة بعد: أضفها على التذاكر التي تُستخدم فيها.",
  "Parts are noted for {days} days so far. A forecast needs {least}.": "القطع مسجلة منذ {days} يومًا حتى الآن. ويحتاج التوقع إلى {least} يومًا.",
  "Parts that may run short in the next 90 days: {n}": "قطع قد تنقص خلال 90 يومًا القادمة: {n}",
  "Enough of every part for the next 90 days.": "كل القطع كافية لـ 90 يومًا القادمة.",
  "No part was used on enough tickets yet.": "لم تُستخدم أي قطعة على عدد كافٍ من التذاكر بعد.",
  "The stock couldn't be read, so what is missing isn't known.": "تعذّرت قراءة المخزون، فلا يُعرف ما ينقص.",
  "{n} missing": "ينقص {n}",
  "Expected in 90 days: about {expected}. Keep {keep} to be safe.": "المتوقع خلال 90 يومًا: نحو {expected}. احتفظ بـ {keep} للأمان.",
  "Free stock: {free}.": "المخزون المتاح: {free}.",
  "Free stock not known.": "المخزون المتاح غير معروف.",
  "Used so far: {used}, on {tickets} tickets in {days} days.": "المستخدم حتى الآن: {used}، على {tickets} من التذاكر خلال {days} يومًا.",
  "Too few tickets for a forecast.": "تذاكر قليلة لا تكفي للتوقع.",
  "Used on: {names}": "استُخدمت في: {names}",
  "{name} ({units} with customers, {before} before)": "{name} (لدى العملاء {units}، وسابقًا {before})",
  "The units sold couldn't all be read, so the forecast doesn't count more or fewer units with customers.": "تعذّرت قراءة كل الوحدات المباعة، لذلك لا يراعي التوقع زيادة الوحدات لدى العملاء أو نقصانها.",
  "By fixed rules from the parts noted on all your tickets and the serial numbers sold in the last 5 years. Order the parts as usual.": "بقواعد ثابتة من القطع المسجلة على كل تذاكركم والأرقام التسلسلية المباعة في آخر 5 سنوات. واطلب القطع كالمعتاد.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const LINK = "text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
const labelOf = (p: Product) => [p.productCode, p.productName].filter(Boolean).join(" · ") || `#${p.id}`;
const isolate = (text: string) => `\u2068${text}\u2069`;

/** On a ticket. onChanged: the forecast under the list reads again. */
export function TicketParts({ ticketId, canCreate, canUpdate, onChanged }: { ticketId: number; canCreate: boolean; canUpdate: boolean; onChanged: () => void }) {
  const first = useCheck<Parts>(`${API}/${ticketId}/parts`);
  const [now, setNow] = useState<{ ticketId: number; view: Parts } | null>(null);
  const [form, setForm] = useState<{ part: string; quantity: string; usedOn: string } | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [busy, setBusy] = useState(false);
  const view = now?.ticketId === ticketId ? now.view : first;
  if (!view?.on) return null;

  const start = () => {
    setForm({ part: "", quantity: "1", usedOn: todayIso() });
    if (products) return;
    axios.get<Product[]>("/v1/api/common/products").then((r) => setProducts((r.data || []).filter((p) => p.active !== false && !p.serviceItem)))
      .catch((e) => ToasterService.error(apiError(e, tr("The parts couldn't be loaded"))));
  };
  const send = async (call: () => Promise<{ data: Parts }>) => {
    setBusy(true);
    try {
      setNow({ ticketId, view: (await call()).data });
      onChanged();
      return true;
    } catch (e) {
      ToasterService.error(apiError(e, tr("The part couldn't be saved")));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || busy) return;
    const chosen = products?.find((p) => labelOf(p) === form.part);
    if (!chosen) {
      ToasterService.error(tr("Choose a part from the list."));
      return;
    }
    if (await send(() => axios.post<Parts>(`${API}/${ticketId}/parts`, { productId: chosen.id, quantity: Number(form.quantity), usedOn: form.usedOn }))) setForm(null);
  };

  return (
    <section data-ticket-parts className="rounded-lg border border-gray-200 p-3 dark:border-gray-700" aria-label={tr("Parts used")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-600 dark:text-gray-300">{tr("Parts used")}</h4>
        {canCreate && !form && <button type="button" data-add-part className={LINK} onClick={start}>{tr("Add a part")}</button>}
      </div>
      {view.parts.length === 0 && !form && <p className={`mt-1 ${NOTE}`}>{tr("No parts noted on this ticket.")}</p>}
      <ul className="mt-1 space-y-0.5">
        {view.parts.map((p) => (
          <li key={p.id} data-part={p.productId} className="text-sm text-gray-800 dark:text-gray-100">
            {formatNumber(p.quantity, 3)} × <bdi>{p.productName}</bdi>
            <span className={NOTE}> · {formatDate(p.usedOn)}{p.byName && <> · <bdi>{p.byName}</bdi></>}</span>
            {canUpdate && <> · <button type="button" disabled={busy} className={LINK} onClick={() => send(() => axios.put<Parts>(`${API}/${ticketId}/parts/${p.id}`, { quantity: 0 }))}>{tr("Take off")}</button></>}
          </li>
        ))}
      </ul>
      {form && (
        <form onSubmit={save} className="mt-2">
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-3">
            <div>
              <FloatingInput label={tr("Part")} name="ticketPart" required list="ticket-part-products" autoComplete="off" value={form.part} onChange={(e) => setForm({ ...form, part: e.target.value })} />
              <datalist id="ticket-part-products">{(products ?? []).map((p) => <option key={p.id} value={labelOf(p)} />)}</datalist>
            </div>
            <FloatingInput label={tr("Quantity")} name="ticketPartQuantity" type="number" required min="0.001" step="any" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <FloatingInput label={tr("Used on")} name="ticketPartDay" type="date" required max={todayIso()} value={form.usedOn} onChange={(e) => setForm({ ...form, usedOn: e.target.value })} />
          </div>
          <p className={NOTE}>{tr("In the product's own unit. This doesn't take anything out of stock: invoice the part or move the stock as usual.")}</p>
          <div className="mt-2 flex justify-end gap-3">
            <button type="button" className={LINK} onClick={() => setForm(null)}>{t("Cancel")}</button>
            <button type="submit" disabled={busy || !products} className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-50">{t("Save")}</button>
          </div>
        </form>
      )}
    </section>
  );
}

const machineText = (m: Machine) => (m.units !== null && m.unitsBefore !== null && m.units > 0
  ? tr("{name} ({units} with customers, {before} before)", { name: isolate(m.name), units: formatNumber(m.units, 0), before: formatNumber(m.unitsBefore, 0) }) : isolate(m.name));

/** Under the list. version: changes when a ticket's parts do. */
export default function PartsForecast({ version }: { version: number }) {
  const [view, setView] = useState<Forecast | null>(null);
  useEffect(() => {
    let current = true;
    axios.get<Forecast>(`${API}/parts-forecast`).then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [version]);
  if (!view?.on) return null;

  const short = view.rows.filter((r) => (r.missing ?? 0) > 0).length;
  const known = view.rows.some((r) => r.state === "OK");
  const summary = view.rows.length === 0 ? tr("No parts noted yet: add them on the tickets where they are used.")
    : view.early ? tr("Parts are noted for {days} days so far. A forecast needs {least}.", { days: view.days, least: 60 })
      : short > 0 ? tr("Parts that may run short in the next 90 days: {n}", { n: short })
        : !known ? tr("No part was used on enough tickets yet.")
          : view.unread.includes("STOCK") ? tr("The stock couldn't be read, so what is missing isn't known.") : tr("Enough of every part for the next 90 days.");
  return (
    <FoldBox name="parts-forecast" title={tr("Spare parts forecast")} summary={summary} warn={short > 0}>
      <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {view.rows.map((r) => (
          <li key={r.productId} data-part={r.productId} data-state={r.state} className="space-y-0.5 py-2 text-xs text-slate-600 dark:text-gray-300">
            <p>
              <Name>{r.name}</Name>{r.code && <> · <bdi>{r.code}</bdi></>}
              {(r.missing ?? 0) > 0 && <span className={WARN}> · {tr("{n} missing", { n: formatNumber(r.missing, 0) })}</span>}
            </p>
            {r.state === "OK" && r.expected !== null && r.keep !== null && (
              <p>
                <span className="font-medium text-slate-800 dark:text-white">{tr("Expected in 90 days: about {expected}. Keep {keep} to be safe.", { expected: formatNumber(r.expected, 1), keep: formatNumber(r.keep, 0) })}</span>
                {" "}{r.free === null ? tr("Free stock not known.") : tr("Free stock: {free}.", { free: formatNumber(r.free, 3) })}
              </p>
            )}
            <p className={NOTE}>
              {tr("Used so far: {used}, on {tickets} tickets in {days} days.", { used: formatNumber(r.used, 3), tickets: r.tickets, days: view.days })}
              {r.state === "FEW" && <> {tr("Too few tickets for a forecast.")}</>}
              {r.machines.length > 0 && <> {tr("Used on: {names}", { names: r.machines.map(machineText).join(language() === "ar" ? "، " : ", ") })}</>}
            </p>
          </li>
        ))}
      </ul>
      {view.unread.includes("UNITS") && <p className={`mt-2 ${NOTE}`}>{tr("The units sold couldn't all be read, so the forecast doesn't count more or fewer units with customers.")}</p>}
      <p className={`mt-2 ${NOTE}`}>{tr("By fixed rules from the parts noted on all your tickets and the serial numbers sold in the last 5 years. Order the parts as usual.")}</p>
    </FoldBox>
  );
}
