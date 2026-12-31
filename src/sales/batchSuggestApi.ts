// INV-3 (backlog 9.1.4): the first-expiring batches a dispatch or till sale would take (sales asks inventory).
import axios from "axios";
import { language, t } from "../i18n/i18n";

export interface BatchPick { batchNumber: string; expiryDate: string | null; daysLeft: number | null; available: number; take: number }
export interface LineBatches { salesOrderItemId: number; productId: number; quantity: number; picks: BatchPick[]; shortBy: number; batchTracked: boolean }

const AR: Record<string, string> = {
  "Batches": "الدفعات",
  "expires in {days} days": "تنتهي خلال {days} يومًا",
  "expires today": "تنتهي اليوم",
  "no expiry": "بلا انتهاء",
  "{count} more than the unexpired batches hold": "{count} أكثر مما في الدفعات غير المنتهية",
  "Minimum shelf life (days)": "الحد الأدنى لمدة الصلاحية (أيام)",
  "Blank: any batch that hasn't expired can go to this customer.": "فارغ: يمكن إرسال أي دفعة لم تنتهِ إلى هذا العميل.",
  "Only batches with at least {days} days left before they expire are dispatched to this customer.": "لا تُرسَل إلى هذا العميل إلا الدفعات التي بقي على انتهائها {days} يومًا على الأقل.",
  "Batch {number}: the only one here": "الدفعة {number}: الوحيدة هنا",
  "Batch {number} has only {count} here.": "في الدفعة {number} هنا {count} فقط.",
  "Change": "تغيير",
  "Enter 0 to 3650 days": "أدخل من 0 إلى 3650 يومًا",
};

/** The text in the screen language (this file's Arabic first, then the shared dictionary). */
export const tb = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** "B-1 × 30 (expires in 9 days)" */
export const pickLabel = (p: BatchPick) =>
  `${p.batchNumber} × ${p.take} (${p.daysLeft == null ? tb("no expiry") : p.daysLeft <= 0 ? tb("expires today") : tb("expires in {days} days", { days: p.daysLeft })})`;

// Suggesting saves nothing: no "Saved successfully" (AuthContext)
const SUGGEST_ONLY = { quiet: true } as object;

export const batchApi = {
  /** An order's lines to dispatch, quantities in their own units, from the warehouse it was confirmed for. */
  forOrder: (orderId: number, lines: { salesOrderItemId: number; quantity: number }[]) =>
    axios.post<LineBatches[]>(`/v1/api/sales/batch-suggestions/orders/${orderId}`, lines, SUGGEST_ONLY).then((r) => r.data),
  /**
   * The first-expiring batch base pieces of a product would come from in a warehouse (null when none / not reachable).
   * only: it is the one batch there and the company uses it without choosing (short path I1).
   */
  first: async (warehouseId: number, productId: number, pieces: number, customerId?: number | null): Promise<{ number: string; available: number; only: boolean } | null> => {
    try {
      const { data } = await axios.post<{ picks?: BatchPick[]; only?: string | null }[]>("/v1/api/sales/batch-suggestions",
        { warehouseId, customerId: customerId ?? null, lines: [{ productId, quantity: Math.max(1, Math.ceil(pieces)) }] }, SUGGEST_ONLY);
      const pick = data?.[0]?.picks?.[0];
      return pick ? { number: pick.batchNumber, available: pick.available, only: data[0].only === pick.batchNumber } : null;
    } catch {
      return null;
    }
  },
};
