import { useMemo, useState } from "react";
import { SparklesIcon } from "@heroicons/react/24/outline";
import PurchaseResourcePage from "../Purchase/PurchaseResourcePage";
import type { PurchaseResourceConfig } from "../Purchase/resource/types";
import { goodsReceiptNoteConfig } from "../Purchase/configs/goodsReceipt";
import { usePermissions } from "../../access/usePermissions";
import { tellRejectedReturn } from "./RejectedReturns";
import DeliveryNoteReader, { DeliveryNoteDraft } from "./DeliveryNoteReader";
import { todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";

export default function GoodsReceiptNotes() {
  const { canCreate } = usePermissions("PURCHASE");
  const [reading, setReading] = useState(false);
  // 10.8 LEAD-9 step 3: a delivery note read with AI opens the receipt form filled in (nothing saved until it's saved)
  const [fromNote, setFromNote] = useState<{ key: string; draft: DeliveryNoteDraft } | null>(null);

  const config = useMemo<PurchaseResourceConfig>(() => ({
    ...goodsReceiptNoteConfig,
    // Short path P7: what the rule did with the rejected goods
    afterSubmit: ({ savedRow }) => tellRejectedReturn(savedRow.rejectedReturn),
    renderHeaderActions: canCreate
      ? () => (
          <button type="button" onClick={() => setReading(true)}
            className="mr-2 inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 py-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50">
            <SparklesIcon className="h-4 w-4" /> {t("Read delivery note")}
          </button>
        )
      : undefined,
    ...(fromNote
      ? {
          autoOpenCreate: true,
          autoOpenCreateKey: fromNote.key,
          initialCreateState: {
            purchaseOrderId: String(fromNote.draft.purchaseOrderId),
            receiptDate: todayIso(),
            remarks: fromNote.draft.remarks,
            items: [],
            deliveryNoteItems: fromNote.draft.items,
          },
        }
      : {}),
  }), [canCreate, fromNote]);

  return (
    <>
      <PurchaseResourcePage config={config} />
      <DeliveryNoteReader
        isOpen={reading}
        onClose={() => setReading(false)}
        onOpen={(draft) => {
          setReading(false);
          setFromNote({ key: `delivery-note-${Date.now()}`, draft });
        }}
      />
    </>
  );
}
