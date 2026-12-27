import { formatDate, formatNumber } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

type Code = "PICKED_NOT_SHIPPED" | "RECEIVED_JUST_BEFORE" | "RECEIPT_NOT_IN_STOCK" | "ISSUED_JUST_BEFORE" | "OTHER_UNIT" | "MIXED_UP";
interface Reason { code: Code; quantity: number; fits: boolean; reference: string | null; date: string | null; productId: number | null; name: string | null; factor: number | null }
interface Answer { difference: number; reasons: Reason[]; explained: boolean }
interface View { on: boolean; counted: boolean; purchaseKnown: boolean; catalogueKnown: boolean; answer: Answer | null }

const n = (v: number) => `\u2066${formatNumber(v, 0)}\u2069`;

function say(r: Reason): string {
  const q = { n: n(r.quantity), ref: r.reference ?? "", date: r.date ? formatDate(r.date) : "" };
  switch (r.code) {
    case "PICKED_NOT_SHIPPED": return st("{n} picked for dispatches not shipped yet ({ref}): off the shelf, still in stock", q);
    case "RECEIVED_JUST_BEFORE": return st("{n} received on {ref} ({date}), booked just before the count: maybe not on the shelf yet", q);
    case "RECEIPT_NOT_IN_STOCK": return st("{n} on goods receipts not in stock yet ({ref}): on the shelf, not on the books", q);
    case "ISSUED_JUST_BEFORE": return st("{n} issued on {ref} ({date}), booked just before the count: maybe still on the shelf", q);
    case "OTHER_UNIT": return st("Counted in {ref} of {factor}? The count times {factor} is what the books have", { ref: r.reference ?? "", factor: r.factor ?? "" });
    case "MIXED_UP": return st("Mixed up with {name}? It was counted with the opposite difference ({date})", { name: r.name || `#${r.productId}`, date: q.date });
    default: return "";
  }
}

/** Smart check inventory.count-explain, for approvers deciding on a cycle count's difference. */
export default function CountExplain({ listId, itemId, version }: { listId: number; itemId: number; version: string }) {
  const view = useCheck<View>(`/v1/api/inventory/cycle-counts/${listId}/items/${itemId}/explain?v=${encodeURIComponent(version)}`);
  const a = view?.answer;
  if (!view?.on || !view.counted || !a) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800/50" data-smart-check="count-explain" data-explained={a.explained}>
      <p className="font-semibold text-slate-800 dark:text-white">{st("What may explain the difference")}</p>
      {a.reasons.length === 0
        ? <p className="mt-1 text-slate-600 dark:text-gray-300">{st("Nothing found that explains it: count again, or look for loss or damage.")}</p>
        : (
          <ul className="mt-1 space-y-1">
            {a.reasons.map((r, i) => (
              <li key={i} className="flex gap-2" data-reason={r.code}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.fits ? "bg-emerald-500" : "bg-amber-400"}`} aria-hidden />
                <span>{say(r)}{!r.fits && <span className="text-xs text-slate-500 dark:text-gray-400"> · {st("part of it")}</span>}</span>
              </li>
            ))}
          </ul>
        )}
      {(!view.purchaseKnown || !view.catalogueKnown) && (
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{st(!view.purchaseKnown ? "Goods receipts couldn't be checked just now." : "Product units couldn't be checked just now.")}</p>
      )}
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{st("Green: covers the whole difference (within one piece or 5%). Check before approving; nothing is changed here.")}</p>
    </div>
  );
}
