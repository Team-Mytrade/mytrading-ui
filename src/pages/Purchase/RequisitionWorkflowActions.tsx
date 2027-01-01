import { RowAction } from "../../components/common/RowAction";
import { useContext, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
<<<<<<< Updated upstream
import { EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import CloseButton from "../../components/common/CloseButton";
=======
import { CheckCircleIcon, NoSymbolIcon, PaperAirplaneIcon, XCircleIcon } from "@heroicons/react/24/outline";
>>>>>>> Stashed changes
import { ToasterService } from "../../Services/ToasterService";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { AuthContext } from "../../context/AuthContext";
import { usePermissions } from "../../access/usePermissions";
import { RequisitionItemsTable } from "./RequisitionItems";
import { submittedMessage } from "../purchase-service/RequisitionAutoApprove";

const BASE = "/v1/api/purchase/purchase-requisitions";

type ActionKey = "submit" | "approve" | "reject" | "cancel";

// When each requisition was submitted here: Approve then appears about where Submit was, so a double-click on
// Submit must not approve. Outside the component, whose row is drawn again when the list reloads.
const submittedAt = new Map<string, number>();
const DOUBLE_CLICK_MS = 1500;

type Action = {
  key: ActionKey;
  label: string;
  /** The message when done, with {name} for the requisition. */
  done: string;
  icon: ComponentType<{ className?: string }>;
  tone: "next" | "good" | "bad" | "plain";
};

/**
 * Requisition status flow: DRAFT -> Submit -> SUBMITTED -> Approve / Reject (approvers),
 * Cancel before approval. The server enforces the same rules, including that nobody
 * approves their own requisition.
 *
 * Icons per row:
 *   DRAFT      Submit, Cancel requisition
 *   SUBMITTED  Approve, Reject, Cancel requisition
 *   others     nothing here (Create PO for APPROVED comes from the page config)
 */
export default function RequisitionWorkflowActions({
  row,
  refreshRows,
}: {
  row: { id?: unknown; userId?: unknown; status?: unknown; requisitionNumber?: unknown; items?: unknown };
  refreshRows: () => Promise<void>;
}) {
  // Submit and cancel are POSTs (PURCHASE:CREATE); approve and reject need PURCHASE:APPROVE
  const { canCreate, canApprove } = usePermissions("PURCHASE");
  const { access } = useContext(AuthContext);
  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(false);
  const [confirm, setConfirm] = useState<ActionKey | null>(null);
  const [reason, setReason] = useState("");

  const status = String(row.status ?? "").toUpperCase();
  const prName = String(row.requisitionNumber || t("this requisition"));

  // The requester is an employee; nobody approves their own (the server refuses it)
  const isOwn = access.employeeId != null && Number(row.userId) === access.employeeId;
  const waiting = status === "SUBMITTED" || status === "IN_REVIEW";

  const actions: Action[] = [];
  if (status === "DRAFT" && canCreate) {
    actions.push({ key: "submit", label: "Submit", done: "{name} submitted for approval", icon: PaperAirplaneIcon, tone: "next" });
  }
  if (waiting && canApprove && !isOwn) {
    actions.push({ key: "approve", label: "Approve", done: "{name} approved", icon: CheckCircleIcon, tone: "good" });
    actions.push({ key: "reject", label: "Reject", done: "{name} rejected", icon: XCircleIcon, tone: "bad" });
  }
  if (canCreate && (status === "DRAFT" || status === "SUBMITTED")) {
    actions.push({ key: "cancel", label: "Cancel requisition", done: "{name} cancelled", icon: NoSymbolIcon, tone: "plain" });
  }

  const run = async (key: ActionKey, reasonText?: string) => {
    const action = actions.find((item) => item.key === key);
    if (!action) return;
    setBusy(true);
    try {
      const { data: saved } = await axios.post(`${BASE}/${row.id}/${key}`, null, {
        params: reasonText ? { reason: reasonText } : undefined,
      });
      if (key === "submit") submittedAt.set(String(row.id), Date.now());
      // A rule may approve a small one at once, or say why an approver has to (short path P1)
      const byRule = key === "submit" ? submittedMessage(prName, saved?.byRule) : null;
      if (!byRule) ToasterService.success(t(action.done, { name: prName }));
      else if (byRule.done) ToasterService.success(byRule.title, byRule.text, 5000);
      else ToasterService.info(byRule.title, byRule.text, 5000);
      setConfirm(null);
      setReason("");
      await refreshRows();
      if (key === "submit") submittedAt.set(String(row.id), Date.now());
    } catch (err) {
      ToasterService.error(apiError(err, t("{name} could not be updated", { name: prName })));
    } finally {
      setBusy(false);
    }
  };

  // Submit runs straight away; Approve is confirmed, and Reject and Cancel ask for a reason.
  const onAction = (key: ActionKey) => {
    if ((key === "approve" || key === "reject") && Date.now() - (submittedAt.get(String(row.id)) ?? 0) < DOUBLE_CLICK_MS) return;
    if (key === "reject" || key === "cancel") {
      setReason("");
      setConfirm(key);
      return;
    }
    if (key === "approve") return setApproving(true);
    run(key);
  };

  const showOwn = isOwn && waiting && canApprove;
  if (!actions.length && !showOwn) return null;

  const isReject = confirm === "reject";
  const reasonMissing = isReject && !reason.trim();

  return (
    <>
      {showOwn && <span className="whitespace-nowrap text-[11px] text-slate-400 dark:text-gray-500">{t("Your own request")}</span>}
      {createPortal(
        <ConfirmDialog
          isOpen={approving}
          variant="success"
          title={t("Approve {name}?", { name: prName })}
          message="It can then be ordered."
          confirmLabel="Approve"
          onConfirm={() => {
            setApproving(false);
            void run("approve");
          }}
          onCancel={() => setApproving(false)}
        >
          <div className="mt-3"><RequisitionItemsTable items={row.items} compact /></div>
        </ConfirmDialog>,
        document.body
      )}
      {actions.map((action) => (
        <RowAction key={action.key} icon={action.icon} tone={action.tone} label={t(action.label)} disabled={busy} onClick={() => onAction(action.key)} />
      ))}

      {/* Confirm Cancel / Reject (Reject needs a reason) */}
      {confirm &&
        createPortal(
          <div data-overlay-dim data-overlay
            className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onMouseDown={() => !busy && setConfirm(null)}
          >
            <div data-overlay-panel
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-2xl bg-white p-5 text-left shadow-2xl dark:bg-gray-900"
              onMouseDown={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  {t(isReject ? "Reject {name}?" : "Cancel {name}?", { name: prName })}
                </h3>
                <CloseButton onClick={() => setConfirm(null)} disabled={busy} />
              </div>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {t(isReject
                  ? "The requester will see this reason."
                  : "A cancelled requisition can't be submitted or turned into a purchase order.")}
              </p>
              {isReject && <div className="mt-3"><RequisitionItemsTable items={row.items} compact /></div>}

              <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t(isReject ? "Reason" : "Reason (optional)")}
                {isReject && <span className="text-red-500"> *</span>}
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  autoFocus
                  className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  placeholder={t(isReject ? "e.g. Budget not available this month" : "")}
                />
              </label>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirm(null)}
                  disabled={busy}
                  className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  {t("Keep it")}
                </button>
                <button
                  type="button"
                  onClick={() => run(confirm, reason.trim() || undefined)}
                  disabled={busy || reasonMissing}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t(busy ? "Please wait..." : isReject ? "Reject" : "Cancel requisition")}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
