import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckBadgeIcon } from "@heroicons/react/24/outline";
import PurchaseResourcePage from "../Purchase/PurchaseResourcePage";
import type { PurchaseResourceConfig } from "../Purchase/resource/types";
import { purchaseRequisitionConfig } from "../Purchase/configs/requisition";
import { useCurrentEmployee } from "../../access/useCurrentEmployee";
import { usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";
import RequisitionAutoApprove, { RequisitionByRule, requisitionRuleLabel } from "./RequisitionAutoApprove";

export default function PurchaseRequisitions() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasEmployee } = useCurrentEmployee();
  const { canApprove } = usePermissions("PURCHASE");
  // Short path P1: small requisitions approved by rule
  const [showRule, setShowRule] = useState(false);

  const config = useMemo<PurchaseResourceConfig>(() => ({
    ...purchaseRequisitionConfig,
    fields: purchaseRequisitionConfig.fields.map((field) => field.name !== "userId" ? field : {
      ...field,
      validate: (value, form) => !value && !hasEmployee
        ? t("Choose the requester: your account has no employee record")
        : field.validate?.(value, form) ?? null,
    }),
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
  }), [hasEmployee]);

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
