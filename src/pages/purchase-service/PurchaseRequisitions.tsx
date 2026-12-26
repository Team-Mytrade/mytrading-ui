import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckBadgeIcon } from "@heroicons/react/24/outline";
import PurchaseResourcePage, { PurchaseResourceConfig } from "../Purchase/PurchaseResourcePage";
import { purchaseRequisitionConfig } from "../Purchase/purchaseResourceConfigs";
import { usePermissions } from "../../access/usePermissions";
import RequisitionAutoApprove, { RequisitionByRule, requisitionRuleLabel } from "./RequisitionAutoApprove";

export default function PurchaseRequisitions() {
  const navigate = useNavigate();
  const location = useLocation();
  const { canApprove } = usePermissions("PURCHASE");
  // Short path P1: small requisitions approved by rule
  const [showRule, setShowRule] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ requisitionId: string | number }>;
      const requisitionId = ce.detail?.requisitionId;
      if (!requisitionId) return;

      navigate("/purchase-service/orders", {
        state: { prefillRequisitionId: requisitionId },
      });
    };

    document.addEventListener("purchase:convert-requisition", handler);
    return () =>
      document.removeEventListener("purchase:convert-requisition", handler);
  }, [navigate]);

  const config = useMemo<PurchaseResourceConfig>(() => ({
    ...purchaseRequisitionConfig,
    renderHeaderActions: () => (
      <button type="button" onClick={() => setShowRule(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50">
        <CheckBadgeIcon className="h-4 w-4 text-cyan-600" /> {requisitionRuleLabel()}
      </button>
    ),
    columns: purchaseRequisitionConfig.columns.map((column) => column.key !== "status" ? column : {
      ...column,
      render: (row) => (
        <div className="flex flex-col items-start gap-1 [&>span:last-child]:whitespace-nowrap">
          {column.render?.(row)}
          <RequisitionByRule approvedBy={row.approvedBy} />
        </div>
      ),
    }),
  }), []);

  return (
    <>
      <PurchaseResourcePage config={config} />
      {showRule && (
        <RequisitionAutoApprove open canChange={canApprove} onClose={() => setShowRule(false)}
          onOpenRequisition={(id, number) => {
            setShowRule(false);
            navigate(`${location.pathname}?requisitionId=${id}&requisitionNumber=${encodeURIComponent(number)}`);
          }} />
      )}
    </>
  );
}
