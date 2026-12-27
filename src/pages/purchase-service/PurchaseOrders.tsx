import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { CheckBadgeIcon, DocumentCheckIcon } from "@heroicons/react/24/outline";
import PurchaseResourcePage, { PurchaseResourceConfig } from "../Purchase/PurchaseResourcePage";
import { purchaseOrderConfig } from "../Purchase/purchaseResourceConfigs";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import OrderFromRequisition, { ApprovedByRule, FromRequisitionResult, fromRequisitionLabel, fromRequisitionMessage } from "./OrderFromRequisition";
import { PieChart } from "lucide-react";
import { t } from "../../i18n/i18n";
import { SpendAnalysisDialog, findingCount, sa, useSpendAnalysis } from "./spendAnalysis";
import PoLateRisk from "../../smartchecks/PoLateRisk";
import VendorConfirmationReader, { readConfirmationLabel } from "./VendorConfirmationReader";

const PURCHASE = "/v1/api/purchase";

/** PRs in these statuses cannot be turned into a purchase order. */
const PR_CLOSED_STATUSES = ["REJECTED", "CANCELLED", "CLOSED", "ORDERED", "CONVERTED"];

/** Item shape returned by GET /purchase-requisitions/{id}. */
type RequisitionItem = {
  id?: string | number;
  productId?: string | number;
  productCode?: string;
  productName?: string;
  quantity?: number;
  unitOfMeasure?: string;
  estimatedUnitCost?: number;
  remarks?: string;
};

type RequisitionDetail = {
  id?: string | number;
  requisitionNumber?: string;
  status?: string;
  notes?: string;
  requiredByDate?: string;
  items?: RequisitionItem[];
};

/** Today's date as YYYY-MM-DD in local time (toISOString() uses UTC). */
const todayLocal = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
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

        // Standard cost of each product, used as the default unit price when the PR has no estimate.
        const productIds = (data.items || []).map((item) => Number(item.productId)).filter((id) => id > 0);
        const standardCost: Record<string, number> = {};
        if (productIds.length) {
          try {
            const { data: products } = await axios.post<{ id: number; standardCost?: number }[]>(
              "/v1/api/common/products/batch",
              { productIds }
            );
            (Array.isArray(products) ? products : []).forEach((product) => {
              standardCost[String(product.id)] = Number(product.standardCost) || 0;
            });
          } catch (error) {
            // Not critical: prices can still be typed in.
            console.warn("Could not load product costs for the PO", error);
          }
          if (cancelled) return;
        }

        const items = (Array.isArray(data.items) ? data.items : []).map((item, index) => ({
          // New PO lines get a temporary id, so the PR line id is never sent as a PO line id.
          id: `prefill-${index}`,
          productId: item.productId ?? "",
          productName: item.productName ?? "",
          quantity: item.quantity ?? 1,
          // Quantity requested in the PR; the PO line may not order more than this.
          prQuantity: item.quantity ?? 0,
          // PR estimate if given, otherwise the product's standard cost; the buyer can change it.
          unitPrice: Number(item.estimatedUnitCost) || standardCost[String(item.productId)] || 0,
          discountAmount: 0,
          taxAmount: 0,
          unitOfMeasure: item.unitOfMeasure ?? "PIECES",
          remarks: item.remarks ?? "",
        }));

        if (!items.length) {
          ToasterService.error("This requisition has no items, so a PO cannot be created from it.");
          return;
        }

        setConfig({
          ...purchaseOrderConfig,
          initialFormState: {
            ...purchaseOrderConfig.initialFormState,
            purchaseRequisitionId: data.id,
            orderDate: todayLocal(),
            // The PR's "required by" date is when the goods are needed, so it becomes the
            // expected delivery date (unless it is already in the past).
            expectedDeliveryDate:
              data.requiredByDate && String(data.requiredByDate).slice(0, 10) >= todayLocal()
                ? String(data.requiredByDate).slice(0, 10)
                : "",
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
