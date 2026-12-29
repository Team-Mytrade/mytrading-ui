import { useState } from "react";
import { formatAmount, formatNumber, moneyDecimals } from "../../company/format";
import { t } from "../../i18n/i18n";
import { answerAll, exactQuantity, quotedPrice, quotedQuantity, toShow, totals, type UnitRow } from "./tenderUnits";

// CRM → Tenders, won: the BOQ lines whose unit isn't the one we sell in, before they go to the quotation. Converted ones
// are shown, the others asked ("How many m² in 1 BOX?"). The value of each line stays as awarded.

const INPUT = "h-8 rounded-lg border bg-white px-2 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:bg-gray-900 dark:text-white";
const NORMAL = "border-gray-300 dark:border-gray-700";
const TO_FILL = "border-amber-400";
const apart = (text: string) => `\u2068${text}\u2069`;

export default function AwardUnits({ rows, currency, onChange, onGo, onClose }: {
  rows: UnitRow[]; currency: string; onChange: (rows: UnitRow[]) => void; onGo: () => void; onClose: () => void;
}) {
  // Kept from the start: a line answered stays in its place
  const [shown] = useState(() => new Set(rows.filter(toShow).map((r) => r.line.id)));
  const open = rows.filter((r) => quotedQuantity(r) == null).length;
  const sum = totals(rows, moneyDecimals(currency));
  const set = (one: UnitRow, patch: Partial<UnitRow>) => onChange(rows.map((r) => (r === one ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900" data-tender-units>
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{t("Units for the quotation")}</p>
        <p className="text-xs text-slate-500">{t("These lines aren't in a unit you sell in as they are. The value of each line stays as awarded, so its price follows the quantity.")}</p>
      </div>
      <ul className="max-h-96 divide-y divide-gray-100 overflow-y-auto dark:divide-gray-800">
        {rows.filter((r) => shown.has(r.line.id)).map((r) => {
          const { fit, line } = r;
          const quantity = quotedQuantity(r);
          const exact = exactQuantity(r);
          const price = quotedPrice(r);
          const asks = fit?.state === "ASK";
          return (
            <li key={line.id} className="space-y-1 py-2 text-sm" data-tender-unit-line={fit?.state ?? "NONE"}>
              <div className="font-medium text-gray-900 dark:text-white" dir="auto">{line.itemCode ? `${line.itemCode} · ` : ""}{line.description}</div>
              {(asks || !fit) && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-gray-300">
                  {fit
                    ? <span>{t(fit.measured ? "You sell it in {unit}. How many {asked} in 1 {unit}?" : "You sell it in {unit}. How many {unit} in 1 {asked}?", { unit: r.unitCode ?? "", asked: apart(fit.asked) })}</span>
                    : <span>{t("The BOQ gives no unit. {quantity} of which unit?", { quantity: formatNumber(line.quantity, 3) })}</span>}
                  {fit && <input type="number" min="0" step="any" className={`${INPUT} w-24 ${quantity == null ? TO_FILL : NORMAL}`} value={r.answer}
                    aria-label={t("Answer")} onChange={(e) => onChange(answerAll(rows, r, e.target.value))} data-tender-unit-answer />}
                  {fit && <label className="flex items-center gap-1">{t("or the quantity")}
                    <input type="number" min="0" step="any" className={`${INPUT} w-24 ${NORMAL}`} value={r.typed} onChange={(e) => set(r, { typed: e.target.value, answer: "" })} data-tender-unit-quantity /></label>}
                  {r.units.length > 1 && (
                    <select className={`${INPUT} ${NORMAL}`} aria-label={t("Unit")} value={r.unitCode ?? ""} onChange={(e) => set(r, { unitCode: e.target.value, answer: "", typed: "" })} data-tender-unit-pick>
                      {r.units.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  )}
                </div>
              )}
              {quantity != null && (
                <div className="text-xs text-slate-500" data-tender-unit-worked>
                  {fit && <bdi>{formatNumber(line.quantity, 3)} {line.unit} = {formatNumber(exact ?? quantity, 3)} {r.unitCode}</bdi>}
                  {!fit && <bdi>{formatNumber(quantity, 3)} {r.unitCode}</bdi>}
                  {exact != null && Math.abs(exact - quantity) > 0.0005 && <> · {t("rounded to {quantity}", { quantity: formatNumber(quantity, 3) })}</>}
                  {price != null && <> · <bdi>{formatNumber(price, 3)} {currency} / {r.unitCode}</bdi></>}
                </div>
              )}
              {asks && fit.measured && fit.name && <div className="text-xs text-slate-400">{t("Asked every time? Add {unit} to this product's units.", { unit: fit.name })}</div>}
            </li>
          );
        })}
      </ul>
      {open === 0 && sum.awarded !== sum.quoted && (
        <p className="text-xs text-slate-600 dark:text-gray-300" data-tender-unit-total>
          {t("The quotation comes to {quoted} instead of {awarded}, because prices keep three decimals.", { quoted: apart(`${formatAmount(sum.quoted, currency)} ${currency}`), awarded: apart(`${formatAmount(sum.awarded, currency)} ${currency}`) })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50" disabled={open > 0} onClick={onGo} data-tender-units-go>{t("Open the quotation")}</button>
        <button type="button" className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" onClick={onClose}>{t("Cancel")}</button>
        {open > 0 && <span className="text-xs text-amber-700 dark:text-amber-300" data-tender-units-open>{t("Lines still to answer: {count}", { count: String(open) })}</span>}
      </div>
    </div>
  );
}
