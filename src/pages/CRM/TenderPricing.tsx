import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { exportListingPdf } from "../../components/common/export";
import { ToasterService } from "../../Services/ToasterService";
import { formatAmount, formatDate, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError, fieldErrorOf } from "./crmShared";
import { askConfirm } from "../../Services/dialogs";
import BoqPricingAdvice, { BoqSuggestion, adviceNote } from "../../smartchecks/BoqPricingAdvice";
import { st } from "../../smartchecks/smartCheckWords";
import { Choice, Landed, choicesOf, halfKnown, landedLabel, lowestOf } from "../../smartchecks/landedCost";

// Pricing a tender's BOQ and its bid bond (backlog 8.7.3 step 2). Each line has a cost (stock average, last purchase, a
// vendor's quote, or typed), the tender's overheads and a markup. Costs come from the server only for people with
// finance or sales-approver rights; others see the prices. The sums below are the server's (TenderPrices.java), so the
// page can show them while typing; keep the two alike.

const API = "/v1/api/crm/tenders";
const QUIET = { quiet: true } as object;
const CELL = "h-8 w-full rounded border border-gray-200 bg-white px-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white";
// The app pads every select; in a small one Arabic letters would be cut off
const PICK = `${CELL} !py-0 !leading-7`;
const INPUT = "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200";
const SMALL = "h-8 rounded-lg border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200";
const PRIMARY = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

export interface PricedTender {
  id: number; tenderNumber: string; reference?: string | null; title: string; clientName: string; status: string; submissionAt: string;
  validityDays?: number | null; bondAmount?: number | null; currencyCode?: string | null;
}
export interface BoqLine { id?: number; section?: string | null; itemCode?: string | null; description: string; unit?: string | null; quantity: number | string; productId?: number | null; productName?: string | null }
interface LinePrice {
  id: number; unitCost: number | null; costSource: string | null; costNote: string | null; markupPercent: number | null; priceTyped: boolean; unitPrice: number | null; total: number | null;
}
export interface Pricing {
  canSeeCost: boolean; currency: string | null; decimals: number; overheadPercent: number | null; overheadAmount: number | null; markupPercent: number | null;
  bidTotal: number | null; unpriced: number; lines: LinePrice[];
}
interface CostOption {
  source: string; unitCost: number | null; originalCost: number; originalCurrency: string | null; unit: string | null; vendorName: string | null; reference: string | null;
  date: string | null; validUntil: string | null; free: number | null; landed?: Landed | null;
}
interface Costs { stockKnown: boolean; purchaseKnown: boolean; products: { productId: number; options: CostOption[] }[] }
interface Row { id: number; cost: string; source: string; note: string; markup: string; price: string }

// The shared PDF prints an empty cell as "-"
const BLANK = " ";
const str = (v: number | null | undefined) => (v == null ? "" : String(v));
const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const roundTo = (v: number, decimals: number) => Math.round((v + Number.EPSILON * Math.sign(v)) * 10 ** decimals) / 10 ** decimals;
const SOURCES: Record<string, string> = { STOCK: "Average stock cost", PURCHASE: "Last purchase", RFQ: "Vendor quote", MANUAL: "Typed" };

/** Units written differently but meaning the same: "nos", "pcs" and "each" are pieces; "meters" and "m" are metres. */
const SAME_UNIT: [RegExp, string][] = [
  [/^(nos?|numbers?|pcs?|pieces?|ea|each|units?|عدد|قطعة|قطع)$/, "piece"], [/^(m|mtrs?|meters?|metres?|lm|rm|متر)$/, "metre"], [/^(kgs?|kilograms?|كجم|كغ)$/, "kg"],
  [/^(l|ltrs?|lit(er|re)s?|لتر)$/, "litre"], [/^(box(es)?|صندوق)$/, "box"], [/^(sets?|طقم)$/, "set"], [/^(rolls?|لفة)$/, "roll"], [/^(m2|sqm|sq\.? ?m|م2)$/, "sqm"],
];
const unitKey = (unit: string) => {
  const u = unit.trim().toLowerCase().replace(/\.$/, "");
  return SAME_UNIT.find(([re]) => re.test(u))?.[1] ?? u;
};

const rowOf = (l: LinePrice): Row => ({
  id: l.id, cost: str(l.unitCost), source: l.costSource ?? "MANUAL", note: l.costNote ?? "", markup: str(l.markupPercent), price: l.priceTyped ? str(l.unitPrice) : "",
});
const noteOf = (o: CostOption) => [o.reference, o.vendorName, o.date].filter(Boolean).join(" · ").slice(0, 150);

/** The server's sums while typing: the priced lines, cost, overheads, bid and profit. */
function work(rows: Row[], quantityOf: (id: number) => number, overheadPercent: string, overheadAmount: string, markup: string, decimals: number) {
  const cost = rows.reduce((sum, r) => sum + (num(r.cost) ?? 0) * quantityOf(r.id), 0);
  const rate = (num(overheadPercent) ?? 0) / 100 + (cost > 0 ? (num(overheadAmount) ?? 0) / cost : 0);
  let bid = 0, costedBid = 0, pricedCost = 0, unpriced = 0, uncosted = 0;
  const lines = rows.map((r) => {
    const unitCost = num(r.cost);
    const worked = unitCost == null ? null : roundTo(unitCost * (1 + rate) * (1 + (num(r.markup) ?? num(markup) ?? 0) / 100), decimals);
    const unitPrice = num(r.price) ?? worked;
    const total = unitPrice == null ? null : roundTo(unitPrice * quantityOf(r.id), decimals);
    if (unitCost == null) uncosted++;
    if (total == null) unpriced++;
    else {
      bid += total;
      if (unitCost != null) { costedBid += total; pricedCost += unitCost * quantityOf(r.id); }
    }
    return { worked, unitPrice, total };
  });
  const profit = costedBid - pricedCost * (1 + rate);
  return { lines, cost, overheads: cost * rate, bid: unpriced === rows.length ? null : bid, profit, margin: costedBid > 0 ? (profit / costedBid) * 100 : null, unpriced, uncosted };
}

export function PricingTab({ tender, lines, canUpdate, baseUnits, onSaved, onDirty }: {
  tender: PricedTender; lines: BoqLine[]; canUpdate: boolean; baseUnits: Map<number, string>; onSaved: () => void; onDirty: (dirty: boolean) => void;
}) {
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [costs, setCosts] = useState<Costs | null>(null);
  const [failed, setFailed] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [overheadPercent, setOverheadPercent] = useState("");
  const [overheadAmount, setOverheadAmount] = useState("");
  const [markup, setMarkup] = useState("");
  const [fill, setFill] = useState("LOWEST");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const boq = useMemo(() => new Map(lines.filter((l) => l.id != null).map((l) => [l.id as number, l])), [lines]);

  const show = useCallback((p: Pricing) => {
    setPricing(p);
    setRows(p.lines.map(rowOf));
    setOverheadPercent(str(p.overheadPercent));
    setOverheadAmount(str(p.overheadAmount));
    setMarkup(str(p.markupPercent));
    setDirty(false);
  }, []);
  useEffect(() => {
    let gone = false;
    axios.get<Pricing>(`${API}/${tender.id}/pricing`, QUIET).then((r) => { if (!gone) show(r.data); })
      .catch((err) => { if (!gone) setFailed(apiError(err, "The prices could not be loaded")); });
    return () => { gone = true; };
  }, [tender.id, lines, show]);
  const canEdit = !!pricing?.canSeeCost && canUpdate && tender.status === "PREPARING";
  useEffect(() => {
    if (!canEdit) return;
    let gone = false;
    axios.get<Costs>(`${API}/${tender.id}/pricing/costs`, QUIET).then((r) => { if (!gone) setCosts(r.data); })
      .catch(() => { if (!gone) setCosts({ stockKnown: false, purchaseKnown: false, products: [] }); });
    return () => { gone = true; };
  }, [tender.id, lines, canEdit]);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);

  if (failed) return <p className="py-6 text-center text-sm text-rose-600">{t(failed)}</p>;
  if (!pricing) return <p className="py-6 text-center text-sm text-slate-500">{t("Loading…")}</p>;
  if (pricing.lines.length === 0) return <p className="py-6 text-center text-sm text-slate-500">{t("Add the BOQ first, then price it here.")}</p>;

  const amount = (v: number | null | undefined) => (v == null ? "—" : formatAmount(v, pricing.currency));
  const quantityOf = (id: number) => Number(boq.get(id)?.quantity ?? 0);
  const sums = work(rows, quantityOf, overheadPercent, overheadAmount, markup, pricing.decimals);
  const optionsOf = (id: number) => costs?.products.find((p) => p.productId === boq.get(id)?.productId)?.options ?? [];
  const setRow = (id: number, p: Partial<Row>) => { setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r))); setDirty(true); };
  const withChoice = (r: Row, c: Choice<CostOption>): Row => ({
    ...r, cost: str(c.cost), source: c.option.source, note: [noteOf(c.option), c.landed ? landedLabel(c) : null].filter(Boolean).join(" · ").slice(0, 200),
  });
  const fillEmpty = () => {
    let filled = 0;
    const next = rows.map((r) => {
      if (r.cost !== "") return r;
      const lowest = lowestOf(optionsOf(r.id).filter((o) => fill === "LOWEST" || o.source === fill));
      if (!lowest) return r;
      filled++;
      return withChoice(r, lowest);
    });
    if (filled === 0) { ToasterService.error(t("No costs were found for the lines without one. Match them to our products in the BOQ first.")); return; }
    setRows(next);
    setDirty(true);
    ToasterService.success(t("{count} costs filled; check them and save", { count: String(filled) }));
  };
  // Smart check project.boq-pricing: only lines still without a cost, and a line's markup only where none is typed
  const takeAdvice = (found: BoqSuggestion[]) => {
    const byLine = new Map(found.map((s) => [s.lineId, s]));
    let filled = 0;
    const next = rows.map((r) => {
      const s = byLine.get(r.id);
      if (!s || r.cost !== "") return r;
      filled++;
      return { ...r, cost: str(s.unitCost), source: "MANUAL", note: adviceNote(s), markup: r.markup === "" && s.markup != null ? str(s.markup) : r.markup };
    });
    if (filled === 0) { ToasterService.error(st("Every suggested line already has a cost")); return; }
    setRows(next);
    setDirty(true);
    ToasterService.success(t("{count} costs filled; check them and save", { count: String(filled) }));
  };
  const save = async () => {
    try {
      setBusy(true);
      const body = {
        overheadPercent: num(overheadPercent), overheadAmount: num(overheadAmount), markupPercent: num(markup),
        lines: rows.map((r) => ({ id: r.id, unitCost: num(r.cost), costSource: r.source, costNote: r.note || null, markupPercent: num(r.markup), unitPrice: num(r.price) })),
      };
      const res = await axios.put<Pricing>(`${API}/${tender.id}/pricing`, body, QUIET);
      show(res.data);
      ToasterService.success(t("Prices saved"));
      onSaved();
    } catch (err) {
      const message = apiError(err, "The prices could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };

  // ── the priced BOQ for the client: no costs in it, and as saved ──
  const sheet = pricing.lines.map((p) => ({ ...p, line: boq.get(p.id) }));
  const fileName = `${tender.tenderNumber}-priced-boq`;
  const exportExcel = () => {
    const table: (string | number)[][] = [
      [`${tender.tenderNumber} · ${tender.title}`],
      [tender.clientName, tender.reference ?? ""],
      [],
      ["Section", "Item", "Description", "Unit", "Quantity"].map((h) => t(h)).concat([`${t("Unit price")} (${pricing.currency ?? ""})`, `${t("Total")} (${pricing.currency ?? ""})`]),
      ...sheet.map((r) => [r.line?.section ?? "", r.line?.itemCode ?? "", r.line?.description ?? "", r.line?.unit ?? "", Number(r.line?.quantity ?? 0), r.unitPrice ?? "", r.total ?? ""]),
      ["", "", "", "", "", t("Total"), pricing.bidTotal ?? ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet(table);
    ws["!cols"] = [18, 10, 60, 8, 12, 16, 18].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "BOQ");
    XLSX.writeFile(wb, `${fileName}.xlsx`);
  };
  const exportPdf = async () => {
    try {
      setBusy(true);
      type P = { section: string; item: string; description: string; unit: string; quantity: string; price: string; total: string };
      await exportListingPdf<P>({
        title: t("Priced bill of quantities"),
        // No metadata row: the shared PDF prints a date range with it, which a bid doesn't have
        subtitle: [tender.tenderNumber, tender.reference, tender.title, tender.clientName].filter(Boolean).join(" · "),
        data: [
          ...sheet.map((r) => ({
            section: r.line?.section || BLANK, item: r.line?.itemCode || BLANK, description: r.line?.description ?? "", unit: r.line?.unit || BLANK,
            quantity: Number(r.line?.quantity ?? 0).toLocaleString("en-US"), price: r.unitPrice == null ? BLANK : amount(r.unitPrice), total: r.total == null ? BLANK : amount(r.total),
          })),
          { section: BLANK, item: BLANK, description: t("Total"), unit: BLANK, quantity: BLANK, price: BLANK, total: `${amount(pricing.bidTotal)} ${pricing.currency ?? ""}` },
        ],
        columns: [
          { header: t("Section"), key: "section", align: "left" }, { header: t("Item"), key: "item", align: "left" }, { header: t("Description"), key: "description", align: "left" }, { header: t("Unit"), key: "unit", align: "left" },
          { header: t("Quantity"), key: "quantity", align: "right" }, { header: `${t("Unit price")} (${pricing.currency ?? ""})`, key: "price", align: "right" }, { header: t("Total"), key: "total", align: "right" },
        ],
        reportLabel: t("Tender"),
        fileName: `${fileName}.pdf`,
        includeSerialNumber: false,
      });
    } catch {
      ToasterService.error(t("The PDF could not be made"));
    } finally {
      setBusy(false);
    }
  };
  const takeOut = async (make: () => void) => {
    if (pricing.unpriced > 0 && !await askConfirm(t("{count} lines have no price and stay blank. Export anyway?", { count: String(pricing.unpriced) }))) return;
    make();
  };

  const stat = (label: string, value: React.ReactNode, mark: string, tone = "") => (
    <div className="rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800">
      <div className="text-xs text-slate-500">{t(label)}</div>
      <div className={`text-sm font-semibold ${tone || "text-gray-900 dark:text-white"}`} data-tender-sum={mark}>{value}</div>
    </div>
  );
  return (
    <div className="space-y-3" data-tender-pricing>
      {pricing.canSeeCost && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block"><span className={LABEL}>{t("Overheads (% of cost)")}</span>
            <input type="number" min={0} step="0.01" className={INPUT} disabled={!canEdit} value={overheadPercent} onChange={(e) => { setOverheadPercent(e.target.value); setDirty(true); }} data-tender-overhead-percent /></label>
          <label className="block"><span className={LABEL}>{t("Fixed overheads")} {pricing.currency ? `(${pricing.currency})` : ""}</span>
            <input type="number" min={0} step="0.01" className={INPUT} disabled={!canEdit} value={overheadAmount} onChange={(e) => { setOverheadAmount(e.target.value); setDirty(true); }} data-tender-overhead-amount />
            <span className="mt-1 block text-xs text-slate-500">{t("Site office, insurance, bond charges: shared over the lines by cost")}</span></label>
          <label className="block"><span className={LABEL}>{t("Markup (%)")}</span>
            <input type="number" step="0.01" className={INPUT} disabled={!canEdit} value={markup} onChange={(e) => { setMarkup(e.target.value); setDirty(true); }} data-tender-markup />
            <span className="mt-1 block text-xs text-slate-500">{t("On cost and overheads; a line can have its own")}</span></label>
        </div>
      )}
      <div className={`grid grid-cols-2 gap-2 ${pricing.canSeeCost ? "sm:grid-cols-4" : ""}`}>
        {pricing.canSeeCost && stat("Cost", amount(sums.cost), "cost")}
        {pricing.canSeeCost && stat("Overheads", amount(sums.overheads), "overheads")}
        {stat("Our bid", `${amount(pricing.canSeeCost ? sums.bid : pricing.bidTotal)} ${pricing.currency ?? ""}`, "bid")}
        {pricing.canSeeCost && stat("Profit", sums.margin == null ? "—" : <span dir="ltr">{amount(sums.profit)} ({sums.margin.toFixed(1)}%)</span>, "profit", sums.profit < 0 ? "text-rose-600" : "text-emerald-700")}
      </div>
      {(sums.unpriced > 0 || (pricing.canSeeCost && sums.uncosted > 0)) && (
        <p className="text-xs font-medium text-amber-700" data-tender-unpriced>
          {[pricing.canSeeCost ? sums.unpriced : pricing.unpriced].filter((n) => n > 0).map((n) => t("{count} lines have no price", { count: String(n) }))
            .concat(pricing.canSeeCost && sums.uncosted > 0 ? [t("{count} lines have no cost, so the profit leaves them out", { count: String(sums.uncosted) })] : []).join(" · ")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (<>
          <select aria-label={t("Fill empty costs from")} className={`${PICK} !w-auto`} value={fill} onChange={(e) => setFill(e.target.value)} data-tender-fill-from>
            <option value="LOWEST">{t("The lowest cost found")}</option>
            <option value="RFQ">{t("Vendor quote")}</option>
            <option value="PURCHASE">{t("Last purchase")}</option>
            <option value="STOCK">{t("Average stock cost")}</option>
          </select>
          <button type="button" className={SMALL} disabled={!costs} onClick={fillEmpty} data-tender-fill>{t("Fill empty costs")}</button>
        </>)}
        <span className="flex-1" />
        <button type="button" className={SMALL} disabled={dirty || busy || pricing.bidTotal == null} onClick={() => takeOut(exportExcel)} data-tender-export-excel>{t("Priced BOQ (Excel)")}</button>
        <button type="button" className={SMALL} disabled={dirty || busy || pricing.bidTotal == null} onClick={() => takeOut(() => { exportPdf(); })} data-tender-export-pdf>{t("Priced BOQ (PDF)")}</button>
      </div>
      {canEdit && (
        <BoqPricingAdvice tenderId={tender.id} version={pricing.lines.map((l) => `${l.id}:${l.unitCost ?? ""}`).join(",")} describe={(id) => boq.get(id)?.description ?? ""}
          onUse={takeAdvice} onUseMarkup={(m) => { setMarkup(String(m)); setDirty(true); }} />
      )}
      {costs && (!costs.stockKnown || !costs.purchaseKnown) && (
        <p className="text-xs text-amber-700">{t(!costs.stockKnown && !costs.purchaseKnown ? "Stock costs and purchase prices can't be read just now; type the costs or try again later."
          : !costs.stockKnown ? "Stock costs can't be read just now." : "Purchase prices and quotes can't be read just now.")}</p>
      )}
      <div className="overflow-x-auto">
        <table className={`w-full table-fixed text-sm ${pricing.canSeeCost ? "min-w-[880px]" : "min-w-[640px]"}`} data-tender-prices>
          <thead>
            <tr className="text-start text-xs text-slate-500">
              <th className="w-8 py-1 text-start">#</th><th className="text-start">{t("Description")}</th><th className="w-24 text-start">{t("Quantity")}</th>
              {pricing.canSeeCost && (<><th className="w-24 text-start">{t("Unit cost")}</th><th className="w-52 text-start">{t("Cost from")}</th><th className="w-24 text-start">{t("Markup (%)")}</th></>)}
              <th className="w-28 text-start">{t("Unit price")}</th><th className="w-28 text-end">{t("Total")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const line = boq.get(r.id);
              const s = sums.lines[i];
              const choices = choicesOf(optionsOf(r.id));
              // The price of a purchase or quote from abroad, taken as it is
              const plain = canEdit && r.cost !== "" ? choices.find((c) => !c.landed && c.option.landed && c.option.source === r.source && noteOf(c.option) === r.note) : undefined;
              const full = plain ? choices.find((c) => c.landed && c.option === plain.option) : undefined;
              const base = line?.productId ? baseUnits.get(line.productId) : undefined;
              const otherUnit = r.cost !== "" && r.source !== "MANUAL" && !!base && !!line?.unit && unitKey(base) !== unitKey(line.unit);
              return (
                <tr key={r.id} className="border-t border-gray-100 align-top dark:border-gray-800" data-tender-price-line>
                  <td className="py-1 text-xs text-slate-500">{i + 1}</td>
                  <td className="py-1 pe-2">
                    <div>{line?.itemCode ? <bdi className="mx-1 inline-block text-xs text-slate-500">{line.itemCode}</bdi> : null}<bdi>{line?.description}</bdi></div>
                    {line?.productName && <div className="text-xs text-slate-500">{line.productName}</div>}
                  </td>
                  <td className="py-1 pe-2">{quantityOf(r.id).toLocaleString()} {line?.unit ?? ""}</td>
                  {pricing.canSeeCost && (<>
                    <td className="pe-1">{canEdit
                      ? <input aria-label={t("Unit cost")} type="number" min={0} step="any" className={CELL} value={r.cost} onChange={(e) => setRow(r.id, { cost: e.target.value, source: "MANUAL", note: "" })} data-tender-cost />
                      : <span className="inline-block py-1">{r.cost === "" ? "—" : amount(num(r.cost))}</span>}</td>
                    <td className="pe-1">
                      {canEdit && choices.length > 0 ? (
                        <select aria-label={t("Cost from")} className={PICK} value="" data-tender-cost-from
                          onChange={(e) => { const c = choices[Number(e.target.value)]; if (c?.cost != null) { setRows(rows.map((x) => (x.id === r.id ? withChoice(x, c) : x))); setDirty(true); } }}>
                          <option value="">{r.cost === "" ? t("Choose a cost…") : t(SOURCES[r.source] ?? "Typed")}</option>
                          {choices.map((c, n) => { const o = c.option; return (
                            <option key={n} value={n} disabled={c.cost == null}>
                              {[c.cost == null ? `${formatAmount(o.originalCost, o.originalCurrency)} ${o.originalCurrency ?? ""} (${t("no exchange rate")})` : amount(c.cost), landedLabel(c), t(SOURCES[o.source] ?? o.source),
                                o.vendorName, o.date ? formatDate(o.date) : null, o.free != null ? t("{count} in stock", { count: o.free.toLocaleString() }) : null].filter(Boolean).join(" · ")}
                            </option>
                          ); })}
                        </select>
                      ) : <span className="inline-block py-1 text-xs text-slate-600">{r.cost === "" ? (canEdit && line?.productId && costs ? t("No cost found; type it") : canEdit && !line?.productId ? t("Not matched to a product") : "—") : t(SOURCES[r.source] ?? "Typed")}</span>}
                      {r.note && <div className="text-xs text-slate-500" dir="auto">{r.note}</div>}
                      {full && (
                        <div className="text-xs font-medium text-amber-700 dark:text-amber-300" data-tender-landed>
                          {st("Without freight and duty; about {amount} in your store.", { amount: amount(full.cost) })}{" "}
                          <button type="button" className="text-cyan-700 underline dark:text-cyan-400" onClick={() => { setRows(rows.map((x) => (x.id === r.id ? withChoice(x, full) : x))); setDirty(true); }}>{st("Use that")}</button>
                        </div>
                      )}
                      {plain && halfKnown(plain.option) && <div className="text-xs font-medium text-amber-700 dark:text-amber-300" data-tender-landed-unknown>{st("Without freight and duty, which aren't known for this vendor. Type the cost with them in it.")}</div>}
                      {otherUnit && <div className="text-xs font-medium text-amber-700" data-tender-other-unit>{t("This cost is per {unit}, not per {other}", { unit: base, other: line?.unit ?? "" })}</div>}
                    </td>
                    <td className="pe-1">{canEdit
                      ? <input aria-label={t("Markup (%)")} type="number" step="0.01" className={CELL} value={r.markup} placeholder={markup || "0"} onChange={(e) => setRow(r.id, { markup: e.target.value })} data-tender-line-markup />
                      : <span className="inline-block py-1">{r.markup || markup || "0"}</span>}</td>
                  </>)}
                  <td className="pe-1">{canEdit ? (<>
                    <input aria-label={t("Unit price")} type="number" min={0} step="any" className={CELL} value={r.price} placeholder={s.worked == null ? "" : s.worked.toFixed(pricing.decimals)} onChange={(e) => setRow(r.id, { price: e.target.value })} data-tender-price />
                    {r.price !== "" && <button type="button" className="text-xs text-cyan-700 hover:underline" onClick={() => setRow(r.id, { price: "" })}>{t(s.worked == null ? "Clear the typed price" : "Use the worked-out price")}</button>}
                  </>) : <span className="inline-block py-1">{amount(pricing.lines[i]?.unitPrice)}</span>}</td>
                  <td className="py-1 text-end font-medium" data-tender-line-total>{amount(canEdit ? s.total : pricing.lines[i]?.total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!pricing.canSeeCost && <p className="text-xs text-slate-500">{t("Costs and margins show to finance and sales approvers.")}</p>}
      {canEdit && dirty && (
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={() => show(pricing)}>{t("Undo changes")}</button>
          <button type="button" className={PRIMARY} disabled={busy} onClick={save} data-tender-save-prices>{t("Save the prices")}</button>
        </div>
      )}
    </div>
  );
}

interface Bond { id: number; guaranteeNumber: string; status: string; currency: string; amount: number; issueDate: string | null; expiryDate: string | null; bankReference: string | null; closedOn: string | null }
interface BondView { known: boolean; bond: Bond | null }
const BOND: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: "Waiting for finance to issue it", tone: "text-amber-700" },
  ISSUED: { label: "Issued by the bank", tone: "text-cyan-700" },
  RELEASED: { label: "Returned", tone: "text-emerald-700" },
  CLAIMED: { label: "Claimed by the client", tone: "text-rose-700" },
  CANCELLED: { label: "Cancelled", tone: "text-gray-600" },
};
const daysAfter = (day: string, days: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** The bid bond: asking drafts a bank guarantee in finance, which issues it (FIN-5). */
export function BondPanel({ tender, canUpdate }: { tender: PricedTender; canUpdate: boolean }) {
  const [view, setView] = useState<BondView | null>(null);
  const [asking, setAsking] = useState<{ amount: string; issueDate: string; expiryDate: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    axios.get<BondView>(`${API}/${tender.id}/bond`, QUIET).then((r) => { if (!gone) setView(r.data); }).catch(() => { if (!gone) setView({ known: false, bond: null }); });
    return () => { gone = true; };
  }, [tender.id, tender.status]);
  if (!view) return null;
  const bond = view.bond;
  const preparing = tender.status === "PREPARING";
  const waiting = bond && (bond.status === "DRAFT" || bond.status === "ISSUED");
  const canAsk = canUpdate && preparing && view.known && !waiting;
  if (!bond && !canAsk && view.known) return null;
  const ask = async () => {
    if (!asking) return;
    try {
      setBusy(true);
      const res = await axios.post<BondView>(`${API}/${tender.id}/bond`, { amount: num(asking.amount), issueDate: asking.issueDate || null, expiryDate: asking.expiryDate || null }, QUIET);
      setView(res.data);
      setAsking(null);
      ToasterService.success(t("Finance has been asked for the bid bond"));
    } catch (err) {
      const message = apiError(err, "The bid bond could not be asked for");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  const due = tender.submissionAt.slice(0, 10);
  return (
    <div className="space-y-2 rounded-lg border border-gray-100 p-3 text-sm dark:border-gray-800" data-tender-bond>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-gray-900 dark:text-white">{t("Bid bond")}</span>
        {!view.known && <span className="text-xs text-amber-700">{t("Finance can't be reached just now, so the bond isn't shown.")}</span>}
        {bond && (<>
          <span>{bond.guaranteeNumber}</span>
          <span className={`text-xs font-semibold ${BOND[bond.status]?.tone ?? ""}`} data-tender-bond-state={bond.status}>{t(BOND[bond.status]?.label ?? bond.status)}</span>
          <span className="text-slate-600">{formatAmount(bond.amount, bond.currency)} {bond.currency}</span>
          {bond.expiryDate && <span className="text-xs text-slate-500">{t("Valid until {date}", { date: formatDate(bond.expiryDate) })}</span>}
          {bond.bankReference && <span className="text-xs text-slate-500">{bond.bankReference}</span>}
        </>)}
        {canAsk && !asking && (
          <button type="button" className={SMALL} data-tender-ask-bond onClick={() => {
            const today = todayIso();
            setAsking({ amount: str(tender.bondAmount), issueDate: today, expiryDate: daysAfter(due, tender.validityDays ?? 90) });
          }}>{t(bond ? "Ask for another bond" : "Ask finance for the bond")}</button>
        )}
      </div>
      {bond?.status === "ISSUED" && bond.expiryDate && tender.status === "SUBMITTED" && tender.validityDays && bond.expiryDate < daysAfter(due, tender.validityDays) && (
        <p className="text-xs text-amber-700">{t("The bond ends before the bid does; ask finance to extend it.")}</p>
      )}
      {waiting && ["LOST", "NO_BID", "CANCELLED"].includes(tender.status) && (
        <p className="text-xs font-medium text-amber-700" data-tender-bond-open>{t(bond.status === "DRAFT" ? "The tender is closed: tell finance the bond isn't needed." : "The tender is closed: get the bond back from the client, so finance can release the margin.")}</p>
      )}
      {asking && (
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <label className="block"><span className={LABEL}>{t("Amount")} {tender.currencyCode ? `(${tender.currencyCode})` : ""}</span>
            <input type="number" min={0} step="0.01" className={INPUT} value={asking.amount} onChange={(e) => setAsking({ ...asking, amount: e.target.value })} data-tender-bond-amount /></label>
          <label className="block"><span className={LABEL}>{t("From")}</span>
            <input type="date" className={INPUT} value={asking.issueDate} onChange={(e) => setAsking({ ...asking, issueDate: e.target.value })} /></label>
          <label className="block"><span className={LABEL}>{t("Until")}</span>
            <input type="date" className={INPUT} value={asking.expiryDate} onChange={(e) => setAsking({ ...asking, expiryDate: e.target.value })} /></label>
          <div className="flex gap-2">
            <button type="button" className={PRIMARY} disabled={busy} onClick={ask} data-tender-send-bond>{t("Ask finance")}</button>
            <button type="button" className={BUTTON} onClick={() => setAsking(null)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
