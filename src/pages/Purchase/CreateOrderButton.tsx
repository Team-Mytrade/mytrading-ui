import { useNavigate } from "react-router-dom";
import { ShoppingCartIcon } from "@heroicons/react/24/outline";
import { usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";
import { APP_ROUTES } from "../../utils/appRoutes";

/** Opens a new purchase order filled in from an approved requisition. */
export default function CreateOrderButton({ requisitionId }: { requisitionId: number | string }) {
  const navigate = useNavigate();
  const { canCreate } = usePermissions("PURCHASE");
  if (!canCreate) return null;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        navigate(APP_ROUTES.purchaseOrders, { state: { prefillRequisitionId: requisitionId } });
      }}
      title={t("Create Purchase Order")}
      aria-label={t("Create Purchase Order")}
      className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-cyan-50 hover:text-cyan-600 dark:text-gray-500 dark:hover:bg-cyan-950/40 dark:hover:text-cyan-400"
    >
      <ShoppingCartIcon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
