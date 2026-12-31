import { useCallback, useEffect, useMemo, useState } from "react";
import { MinusIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_LABEL, PHONE_PRIMARY } from "../../../components/phone/PhoneUi";
import { formatNumber, todayIso } from "../../../company/format";
import type { PackOrder, PackOrderLine, PackProduct, PackWarehouse } from "../../../offline/packs";
import { Queued, queueReceipt } from "../../../offline/outbox";
import { newReference, readStored, writeStored } from "../../../offline/sendOnce";
import { CameraScanButton } from "../../../scan/CameraScan";
import { matchScan, useBarcodeScanner } from "../../../scan/scan";
import { t } from "../../../i18n/i18n";
import RejectReason from "../RejectReason";
import PhotoCount from "./PhotoCount";
import { buildLines, emptyEntry, emptyReceive, leftOf, LineEntry, piecesOf, quantityWarning, ReceiveDraft, receiveDraftKey, tracking } from "./receiveRules";

const LAST_WAREHOUSE = "receive.warehouse";

/** Receiving one purchase order: scan or enter what came; what's entered stays on the device until it's saved. */
export default function ReceiveOrder({ order, products, warehouses, owner, queued, onSaved }: {
  order: PackOrder; products: PackProduct[]; warehouses: PackWarehouse[]; owner: string; queued: Queued[]; onSaved: () => void;
}) {
  const key = receiveDraftKey(owner, order.id);
  const [draft, setDraft] = useState<ReceiveDraft>(() => {
    const last = readStored<string>(LAST_WAREHOUSE) ?? "";
    return readStored<ReceiveDraft>(key) ?? emptyReceive(warehouses.some((w) => String(w.id) === last) ? last : warehouses.length === 1 ? String(warehouses[0].id) : "");
  });
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  useEffect(() => {
    writeStored(key, Object.keys(draft.lines).length || draft.remarks ? draft : null);
    setProblem(null);
  }, [draft, key]);

  const entryOf = (line: PackOrderLine) => draft.lines[line.id] ?? emptyEntry();
  const setEntry = useCallback((line: PackOrderLine, change: (e: LineEntry) => LineEntry) =>
    setDraft((d) => ({ ...d, lines: { ...d.lines, [line.id]: change(d.lines[line.id] ?? emptyEntry()) } })), []);

  // A scan adds one of what was scanned to its order line: a carton's barcode a carton, on a line in pieces its pieces
  const scan = useCallback((raw: string) => {
    const scanned = raw.trim();
    if (!scanned) return;
    const onOrder = new Set(order.lines.map((l) => l.productId));
    const found = matchScan(products.filter((p) => onOrder.has(p.id)), scanned);
    if (!found) {
      // Read after the draft's own reset, which clears the problem
      window.setTimeout(() => setProblem(t("{code} isn't on this order.", { code: scanned })), 0);
      return;
    }
    const stepOf = (l: PackOrderLine) => found.factor / (Number(l.unitFactor) || 1);
    const candidates = order.lines.filter((l) => l.productId === found.product.id && Number.isInteger(stepOf(l)));
    setDraft((d) => {
      const takes = (l: PackOrderLine) => (Number(d.lines[l.id]?.received) || 0) + stepOf(l) <= leftOf(order, l, queued);
      const line = candidates.find((l) => stepOf(l) === 1 && takes(l)) ?? candidates.find(takes);
      if (!line) {
        window.setTimeout(() => setProblem(candidates.length === 0
          ? t("{name} is ordered by the {unit}: scan that barcode, or type the quantity.", { name: found.product.productName ?? scanned, unit: order.lines.find((l) => l.productId === found.product.id)?.unitOfMeasure ?? "" })
          : t("{name}: everything still to come is already received.", { name: found.product.productName ?? scanned })), 0);
        return d;
      }
      const entry = d.lines[line.id] ?? emptyEntry();
      return { ...d, lines: { ...d.lines, [line.id]: { ...entry, received: String((Number(entry.received) || 0) + stepOf(line)) } } };
    });
  }, [order, products, queued]);
  const snapshot = useCallback(() => {
    const before = draft;
    return () => setDraft(before);
  }, [draft]);
  useBarcodeScanner(scan, !busy, snapshot);

  // Smart check inventory.photo-receiving: what was counted on a photo is added to what is entered, like scans
  const addCounted = (counted: Map<number, number>) => setDraft((d) => {
    const lines = { ...d.lines };
    counted.forEach((quantity, id) => {
      const entry = lines[id] ?? emptyEntry();
      lines[id] = { ...entry, received: String((Number(entry.received) || 0) + quantity) };
    });
    return { ...d, lines };
  });

  const save = async () => {
    if (busy) return;
    if (!draft.warehouseId) return setProblem(t("Choose the warehouse the goods came into."));
    const built = buildLines(order, draft, byId, queued);
    if ("problem" in built) return setProblem(built.problem);
    setBusy(true);
    try {
      await queueReceipt({
        reference: newReference(), owner, poNumber: order.poNumber, vendorName: order.vendorName, at: Date.now(),
        body: { purchaseOrderId: order.id, warehouseId: Number(draft.warehouseId), receiptDate: todayIso(), remarks: draft.remarks.trim() || null, items: built.lines },
      });
      writeStored(LAST_WAREHOUSE, draft.warehouseId);
      writeStored(key, null);
      onSaved();
    } catch {
      setProblem(t("This device couldn't keep the receipt (a private window, or no space left). Use Goods Receipts instead."));
      setBusy(false);
    }
  };

  const shown = order.lines.map((line) => ({ line, left: leftOf(order, line, queued) })).filter(({ line, left }) => left > 0 || !!draft.lines[line.id]);
  const entered = order.lines.filter((l) => Number(draft.lines[l.id]?.received) > 0).length;
  const small = "w-full rounded-xl border border-slate-300 px-2 py-2 text-base dark:border-gray-700 dark:bg-gray-800";

  return (
    <div className={`space-y-4 ${problem ? "pb-48" : "pb-28"}`}>
      <div className={`${PHONE_CARD} space-y-3`}>
        <div>
          <label className={PHONE_LABEL} htmlFor="receive-warehouse">{t("Into warehouse")} *</label>
          <select id="receive-warehouse" value={draft.warehouseId} onChange={(e) => setDraft((d) => ({ ...d, warehouseId: e.target.value }))} className={PHONE_INPUT}>
            <option value="">{t("Choose the warehouse")}</option>
            {warehouses.map((w) => <option key={w.id} value={String(w.id)}>{w.code} · {w.name}</option>)}
          </select>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); scan(code); setCode(""); }}>
          <label className={PHONE_LABEL} htmlFor="receive-scan">{t("Scan or type a barcode or product code")}</label>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input id="receive-scan" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" className={PHONE_INPUT} />
            <CameraScanButton onScan={scan} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-medium dark:border-gray-700" />
          </div>
        </form>
      </div>

      {shown.length > 0 && (
        <PhotoCount orderId={order.id} onAdd={addCounted} lines={order.lines.map((l) => ({
          id: l.id, name: l.productName || l.productCode || `#${l.productId}`, code: l.productCode ?? "", unit: l.unitOfMeasure ?? "", factor: Number(l.unitFactor) || 1,
          left: Math.max(0, leftOf(order, l, queued) - (Number(draft.lines[l.id]?.received) || 0)),
        }))} />
      )}
      {shown.length === 0 && <Notice tone="slate">{t("Everything on this order is received, or waits to be sent.")}</Notice>}
      {shown.map(({ line, left }) => {
        const entry = entryOf(line);
        const rules = tracking(byId.get(line.productId));
        const pieces = piecesOf(line, entry);
        const warning = quantityWarning(entry, left);
        const step = (by: number) => setEntry(line, (e) => ({ ...e, received: String(Math.max(0, (Number(e.received) || 0) + by)) }));
        return (
          <div key={line.id} className={PHONE_CARD} data-line={line.id}>
            <p className="font-semibold">{line.productName || line.productCode}</p>
            <p className="text-xs text-slate-500">{line.productCode} · {t(line.onlyOrdered ? "{count} ordered" : "{count} to come", { count: formatNumber(left, 3) })} {line.unitOfMeasure}{Number(line.unitFactor) > 1 ? ` (${formatNumber(line.unitFactor, 4)})` : ""}</p>
            <div className="mt-3 flex items-end gap-2">
              <button type="button" aria-label={t("One less")} onClick={() => step(-1)} className="rounded-xl border border-slate-300 p-2.5 dark:border-gray-700"><MinusIcon className="h-5 w-5" /></button>
              <label className="flex-1 text-xs text-slate-500">
                {t("Received")}
                <input type="number" inputMode="numeric" min={0} value={entry.received} aria-invalid={!!warning} onChange={(e) => setEntry(line, (x) => ({ ...x, received: e.target.value }))} className={`${small} text-center`} />
              </label>
              <button type="button" aria-label={t("One more")} onClick={() => step(1)} className="rounded-xl border border-slate-300 p-2.5 dark:border-gray-700"><PlusIcon className="h-5 w-5" /></button>
              <label className="w-24 text-xs text-slate-500">
                {t("Rejected")}
                <input type="number" inputMode="numeric" min={0} value={entry.rejected} onChange={(e) => setEntry(line, (x) => ({ ...x, rejected: e.target.value }))} className={`${small} text-center`} />
              </label>
            </div>
            {warning && <p role="alert" className="mt-2 text-sm font-medium text-rose-700 dark:text-rose-400">{warning}</p>}
            {Number(entry.rejected) > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <RejectReason value={entry.rejectReason} className={small} labelClassName="text-xs text-slate-500" onChange={(rejectReason) => setEntry(line, (x) => ({ ...x, rejectReason }))} />
              </div>
            )}
            {rules.batch && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="col-span-2 text-xs text-slate-500">
                  {t("Batch number")} *
                  <input value={entry.batchNumber} maxLength={100} autoComplete="off" onChange={(e) => setEntry(line, (x) => ({ ...x, batchNumber: e.target.value }))} className={small} />
                </label>
                <label className="text-xs text-slate-500">
                  {t("Manufacturing date")}
                  <input type="date" value={entry.manufacturingDate} onChange={(e) => setEntry(line, (x) => ({ ...x, manufacturingDate: e.target.value }))} className={small} />
                </label>
                <label className="text-xs text-slate-500">
                  {t("Expiry date")}{rules.expiry ? " *" : ""}
                  <input type="date" value={entry.expiryDate} onChange={(e) => setEntry(line, (x) => ({ ...x, expiryDate: e.target.value }))} className={small} />
                </label>
              </div>
            )}
            {rules.serial && <Serials values={entry.serials} wanted={pieces} onChange={(serials) => setEntry(line, (x) => ({ ...x, serials }))} />}
          </div>
        );
      })}

      <div className={PHONE_CARD}>
        <label className={PHONE_LABEL} htmlFor="receive-remarks">{t("Vendor's delivery note or a remark (optional)")}</label>
        <input id="receive-remarks" value={draft.remarks} maxLength={500} onChange={(e) => setDraft((d) => ({ ...d, remarks: e.target.value }))} className={PHONE_INPUT} />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
        {/* In the bar itself, so the bar can't cover it */}
        {problem && <div role="alert" className="mx-auto mb-3 max-w-xl"><Notice tone="red">{problem}</Notice></div>}
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-gray-300">{t("{count} item(s) received", { count: entered })}</p>
          <button type="button" className={`${PHONE_PRIMARY} !w-auto px-5`} disabled={busy || entered === 0} onClick={save}>{busy ? t("Saving…") : t("Save receipt")}</button>
        </div>
      </div>
    </div>
  );
}

/** Serial numbers scanned or typed one after the other. */
function Serials({ values, wanted, onChange }: { values: string[]; wanted: number; onChange: (values: string[]) => void }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const serial = raw.trim().toUpperCase();
    setText("");
    if (serial && !values.includes(serial)) onChange([...values, serial]);
  };
  return (
    <div className="mt-3">
      <p className={`text-xs ${values.length === wanted ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500"}`}>{t("Serial numbers")} * · {t("{count} of {wanted}", { count: values.length, wanted })}</p>
      <form className="mt-1 grid grid-cols-[1fr_auto] gap-2" onSubmit={(e) => { e.preventDefault(); add(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" aria-label={t("Serial number")} className={PHONE_INPUT} />
        <CameraScanButton onScan={add} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-medium dark:border-gray-700" />
      </form>
      <ul className="mt-2 flex flex-wrap gap-2">
        {values.map((v) => (
          <li key={v} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-sm dark:bg-gray-800">
            {v}
            <button type="button" aria-label={t("Remove")} onClick={() => onChange(values.filter((x) => x !== v))} className="text-slate-400 hover:text-rose-600"><TrashIcon className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
