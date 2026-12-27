import { formatDate, formatMoney } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

interface Sold { productId: number; code: string | null; name: string | null; lastDate: string | null; lastOrder: string | null; lastPrice: number | null; times: number }
interface Similar { productId: number; code: string | null; name: string | null; categoryName: string | null }
interface Suggestion {
  vendorId: number; code: string | null; name: string | null; sold: Sold[]; similar: Similar[];
  score: number | null; grade: string | null; receipts: number; onTimePercent: number | null; lastBought: string | null;
}
interface View { on: boolean; vendors: Suggestion[] }

const item = (p: { code: string | null; name: string | null }) => p.code || p.name || "";

/**
 * Smart check purchase.vendor-suggestion: on an RFQ being made, vendors to ask, from your own purchase orders: who sold
 * these products, then who sold similar ones (same category), better scorecards first. Add puts one on the RFQ.
 */
export default function VendorSuggestion({ productIds, vendorIds, onAdd }: {
  productIds: number[]; vendorIds: number[]; onAdd: (vendorId: number) => void;
}) {
  const products = [...new Set(productIds.filter((id) => id > 0))].sort((a, b) => a - b);
  const url = products.length ? `/v1/api/purchase/vendor-suggestion?productIds=${products.join(",")}${vendorIds.length ? `&vendorIds=${vendorIds.join(",")}` : ""}` : null;
  const view = useCheck<View>(url);
  if (!view?.on || !view.vendors?.length) return null;
  const money = (v: number | null) => (v == null ? "" : formatMoney(Number(v)));
  return (
    <div className="mt-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-950 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-cyan-100"
      data-smart-check="vendor-suggestion">
      <p className="font-semibold">{st("Vendors you could ask")}</p>
      <ul className="mt-1 space-y-1.5">
        {view.vendors.map((v) => (
          <li key={v.vendorId} data-vendor={v.vendorId} className="flex flex-wrap items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="font-medium">{v.name || v.code}</span>
              {v.grade && <> · {st("grade {grade} ({score}/100)", { grade: v.grade, score: v.score ?? "" })}</>}
              {v.sold.length > 0 && (
                <span className="block">
                  {st("Sold you {items}", {
                    items: v.sold.map((s) => s.lastPrice != null
                      ? st("{item} (last {price} on {date})", { item: item(s), price: money(s.lastPrice), date: s.lastDate ? formatDate(s.lastDate) : "" })
                      : item(s)).join("; "),
                  })}
                </span>
              )}
              {v.similar.length > 0 && (
                <span className="block opacity-80">
                  {st("Sold you other items in {category}, similar to {items}", {
                    category: [...new Set(v.similar.map((s) => s.categoryName).filter(Boolean))].join(", "),
                    items: v.similar.map(item).join(", "),
                  })}
                </span>
              )}
            </span>
            <button type="button" onClick={() => onAdd(v.vendorId)}
              className="shrink-0 rounded-md border border-cyan-300 bg-white px-2 py-0.5 font-medium text-cyan-800 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-[#1b1b1b] dark:text-cyan-200">
              {st("Add")}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1 opacity-80">{st("From your purchase orders of the last two years. Prices per base unit in your currency. Vendors graded D or inactive aren't suggested.")}</p>
    </div>
  );
}
