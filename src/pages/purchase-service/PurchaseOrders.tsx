import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { CheckBadgeIcon, DocumentCheckIcon } from "@heroicons/react/24/outline";
import { todayIso } from "../../company/format";
import PurchaseResourcePage from "../Purchase/PurchaseResourcePage";
import { linesFromRequisition, purchaseOrderConfig } from "../Purchase/configs/purchaseOrder";
import { PURCHASE, dateOnly } from "../Purchase/configs/shared";
import type { PurchaseRecord, PurchaseResourceConfig } from "../Purchase/resource/types";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import OrderFromRequisition, { ApprovedByRule, FromRequisitionResult, fromRequisitionLabel, fromRequisitionMessage } from "./OrderFromRequisition";
import { PieChart } from "lucide-react";
import { t } from "../../i18n/i18n";
import { SpendAnalysisDialog, findingCount, sa, useSpendAnalysis } from "./spendAnalysis";
import PoLateRisk from "../../smartchecks/PoLateRisk";
import VendorConfirmationReader, { readConfirmationLabel } from "./VendorConfirmationReader";

/** PRs in these statuses cannot be turned into a purchase order. */
const PR_CLOSED_STATUSES = ["REJECTED", "CANCELLED", "CLOSED", "ORDERED", "CONVERTED"];

type RequisitionDetail = {
  id?: string | number;
  requisitionNumber?: string;
  status?: string;
  notes?: string;
  requiredByDate?: string;
  items?: { productId?: string | number }[];
};

/** Products' standard costs, the default price when a requisition has no estimate. Empty if unreadable: prices can be typed. */
const loadProducts = async (items: RequisitionDetail["items"] = []): Promise<Record<string, PurchaseRecord>> => {
  const productIds = items.map((item) => Number(item.productId)).filter((id) => id > 0);
  if (!productIds.length) return {};
  try {
    const { data } = await axios.post<PurchaseRecord[]>("/v1/api/common/products/batch", { productIds });
    return Object.fromEntries((Array.isArray(data) ? data : []).map((product) => [String(product.id), product]));
  } catch (error) {
    console.warn("Could not load product costs for the PO", error);
    return {};
  }
};

/**
 * Purchase Orders are created only from a requisition (the "Create PO" icon on the PR list),
 * so this page has no "Add" button. When opened from a PR, the create form opens pre-filled.
 */
export default function PurchaseOrders() {
  const location = useLocation();
  const navigate = useNavigate();
  const { canApprove, canUpdate } = usePermissions("PURCHASE");
  // Short path P2: the rule that approves an order with its requisition
  const [showRule, setShowRule] = useState(false);
  // purchase.confirmations: a vendor's confirmation or shipping notice read with AI onto its order
  const [showConfirmation, setShowConfirmation] = useState(false);
  // Smart check purchase.spend-analysis: the button shows only while it is on
  const spend = useSpendAnalysis();
  const [showSpend, setShowSpend] = useState(false);

  const [config, setConfig] = useState<PurchaseResourceConfig>(purchaseOrderConfig);

  useEffect(() => {
    const prefillId = (location.state as { prefillRequisitionId?: string | number } | null)
      ?.prefillRequisitionId;
    if (prefillId === undefined || prefillId === null || prefillId === "") return;

    let cancelled = false;

    (async () => {
      try {
        const { data } = await axios.get<RequisitionDetail>(
          `${PURCHASE}/purchase-requisitions/${prefillId}`
        );
        if (cancelled) return;

        if (PR_CLOSED_STATUSES.includes(String(data.status || "").toUpperCase())) {
          ToasterService.error(t("Requisition {name} is {status}; a PO cannot be created from it.", { name: data.requisitionNumber || prefillId, status: t(String(data.status)) }));
          return;
        }

        const products = await loadProducts(data.items);
        if (cancelled) return;
        const items = linesFromRequisition(data.items, (id) => products[id]);
        if (!items.length) {
          ToasterService.error("This requisition has no items, so a PO cannot be created from it.");
          return;
        }

        const requiredBy = dateOnly(data.requiredByDate);
        setConfig({
          ...purchaseOrderConfig,
          initialFormState: {
            ...purchaseOrderConfig.initialFormState,
            purchaseRequisitionId: data.id,
            orderDate: todayIso(),
            // When the goods are needed, unless that has passed
            expectedDeliveryDate: requiredBy >= todayIso() ? requiredBy : "",
            notes: data.notes ?? "",
            items,
          },
          formSubtitle: t("Creating a purchase order from {name}.", { name: String(data.requisitionNumber || `#${data.id}`) }),
          autoOpenCreate: true,
          autoOpenCreateKey: `po-from-pr-${data.id}`,
        });

        ToasterService.success("Requisition loaded into new PO");
      } catch (error) {
        console.error("Failed to load requisition for PO conversion", error);
        ToasterService.error("Failed to load requisition");
      } finally {
        // Clear the router state so a page refresh doesn't load the requisition again.
        if (!cancelled) navigate(location.pathname, { replace: true, state: null });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [location, navigate]);

  const shown = useMemo<PurchaseResourceConfig>(() => ({
    ...config,
    renderAboveList: () => <PoLateRisk />,
    renderHeaderActions: () => (
      <>
        {spend && (
          <button type="button" onClick={() => setShowSpend(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <PieChart className="h-4 w-4 text-cyan-600" /> {sa("Spend analysis")}
            {findingCount(spend) > 0 && <span className="rounded-full bg-rose-100 px-1.5 text-[11px] font-semibold text-rose-700">{findingCount(spend)}</span>}
          </button>
        )}
        {canUpdate && (
          <button type="button" onClick={() => setShowConfirmation(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <DocumentCheckIcon className="h-4 w-4 text-cyan-600" /> {readConfirmationLabel()}
          </button>
        )}
        <button type="button" onClick={() => setShowRule(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50">
          <CheckBadgeIcon className="h-4 w-4 text-cyan-600" /> {fromRequisitionLabel()}
        </button>
      </>
    ),
    columns: config.columns.map((column) => column.key !== "status" ? column : {
      ...column,
      render: (row) => (
        <div className="flex flex-col items-start gap-1 [&>span:last-child]:whitespace-nowrap">
          {column.render?.(row)}
          <ApprovedByRule approvedBy={row.approvedBy} />
        </div>
      ),
    }),
    afterSubmit: async (context) => {
      await config.afterSubmit?.(context);
      const result = context.isCreate ? fromRequisitionMessage(context.savedRow.fromRequisition as FromRequisitionResult | undefined) : null;
      if (result) ToasterService.info(result.title, result.text);
    },
  }), [config, spend, canUpdate]);

  return (
    <>
      <PurchaseResourcePage config={shown} />
      {spend && <SpendAnalysisDialog analysis={spend} open={showSpend} onClose={() => setShowSpend(false)} />}
      {canUpdate && <VendorConfirmationReader isOpen={showConfirmation} onClose={() => setShowConfirmation(false)} />}
      {showRule && (
        <OrderFromRequisition open canChange={canApprove} onClose={() => setShowRule(false)}
          onOpenOrder={(id, number) => {
            setShowRule(false);
            navigate(`${location.pathname}?purchaseOrderId=${id}&poNumber=${encodeURIComponent(number)}`);
          }} />
      )}
    </>
  );
}
